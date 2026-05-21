/**
 * hooks/useAgentStream.ts — SSE event stream listener.
 *
 * Teaching note — How the hook works:
 *
 *   1. The user types a message and hits send.
 *   2. We POST to /api/chat with the full message history.
 *   3. FastAPI returns an SSE stream (text/event-stream).
 *   4. We read the stream chunk by chunk using the Fetch Streams API.
 *   5. Each chunk is one or more "data: {...}\n\n" lines.
 *   6. We parse each line and dispatch to the right state updater:
 *
 *        TEXT_CHUNK      → append delta to the current assistant text bubble
 *        TOOL_CALL_START → create a pending component placeholder
 *        TOOL_CALL_ARGS  → store the props for that component
 *        TOOL_CALL_END   → mark the component as ready to render
 *        RUN_FINISHED    → set isStreaming = false
 *        RUN_ERROR       → surface the error message
 *
 *   Teaching note — Message model:
 *   Each item in the `messages` array is one of:
 *     { role: "user",      content: string }
 *     { role: "assistant", content: string, components?: ComponentCall[] }
 *
 *   A ComponentCall is:
 *     { callId, componentName, props, status: "pending"|"ready" }
 *
 *   Components are attached to the assistant message they belong to.
 *   That way, text and UI components stream in the right order.
 */

import { useState, useCallback } from "react";
import { catalogDefinitions, type CatalogKey } from "../catalog/definitions";

// ── Types ─────────────────────────────────────────────────────────────

export interface ComponentCall {
  callId: string;
  componentName: CatalogKey;
  props: Record<string, unknown>;
  status: "pending" | "ready";
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  components: ComponentCall[];
}

// ── SSE event shapes (mirrors stream.py) ─────────────────────────────

type SseEvent =
  | { type: "TEXT_CHUNK";      messageId: string; delta: string }
  | { type: "TOOL_CALL_START"; callId: string; toolName: string }
  | { type: "TOOL_CALL_ARGS";  callId: string; args: Record<string, unknown> }
  | { type: "TOOL_CALL_END";   callId: string }
  | { type: "RUN_FINISHED" }
  | { type: "RUN_ERROR";       message: string };


// ── Hook ──────────────────────────────────────────────────────────────

export function useAgentStream() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendMessage = useCallback(async (userText: string) => {
    if (!userText.trim() || isStreaming) return;

    setError(null);

    // Add the user message immediately (optimistic update)
    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: userText,
      components: [],
    };

    // Create an empty assistant message that we'll stream into
    const assistantMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "assistant",
      content: "",
      components: [],
    };

    setMessages((prev) => [...prev, userMessage, assistantMessage]);
    setIsStreaming(true);

    // Build the history to send (exclude the empty assistant placeholder)
    const history = [...messages, userMessage].map((m) => ({
      role: m.role,
      content: m.content,
    }));

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history }),
      });

      if (!response.ok || !response.body) {
        throw new Error(`HTTP ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        // Split on double newline — that's the SSE event boundary
        const parts = buffer.split("\n\n");
        buffer = parts.pop() ?? "";  // keep the incomplete last chunk

        for (const part of parts) {
          // Each part may have multiple "data: ..." lines (we only send one)
          const dataLine = part.split("\n").find((l) => l.startsWith("data: "));
          if (!dataLine) continue;

          const json = dataLine.slice(6); // strip "data: "
          let event: SseEvent;
          try {
            event = JSON.parse(json);
          } catch {
            continue;
          }

          handleEvent(event, assistantMessage.id);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setIsStreaming(false);
    }
  }, [messages, isStreaming]);


  // ── Event dispatcher ────────────────────────────────────────────────

  function handleEvent(event: SseEvent, assistantId: string) {
    switch (event.type) {

      case "TEXT_CHUNK":
        // Append the delta text to the current assistant bubble
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? { ...m, content: m.content + event.delta }
              : m
          )
        );
        break;

      case "TOOL_CALL_START":
        // Validate that this component exists in our catalog
        if (!(event.toolName in catalogDefinitions)) {
          console.warn(`Unknown catalog component: ${event.toolName}`);
          break;
        }
        // Add a pending placeholder to the assistant message
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  components: [
                    ...m.components,
                    {
                      callId: event.callId,
                      componentName: event.toolName as CatalogKey,
                      props: {},
                      status: "pending" as const,
                    },
                  ],
                }
              : m
          )
        );
        break;

      case "TOOL_CALL_ARGS":
        // Hydrate the component with its props
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  components: m.components.map((c) =>
                    c.callId === event.callId
                      ? { ...c, props: event.args }
                      : c
                  ),
                }
              : m
          )
        );
        break;

      case "TOOL_CALL_END":
        // Mark as ready — the renderer will now show the real component
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  components: m.components.map((c) =>
                    c.callId === event.callId
                      ? { ...c, status: "ready" as const }
                      : c
                  ),
                }
              : m
          )
        );
        break;

      case "RUN_FINISHED":
        setIsStreaming(false);
        break;

      case "RUN_ERROR":
        setError(event.message);
        setIsStreaming(false);
        break;
    }
  }

  const clearMessages = useCallback(() => {
    setMessages([]);
    setError(null);
  }, []);

  return { messages, isStreaming, error, sendMessage, clearMessages };
}
