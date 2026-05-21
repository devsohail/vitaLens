/**
 * hooks/useVitalStream.ts — Auth-aware SSE stream hook for VitalLens.
 *
 * Teaching note — What changed from the basic useAgentStream:
 *   1. Every request now includes Authorization: Bearer <jwt>
 *   2. It sends conversation_id alongside messages so the backend
 *      can persist the conversation to Supabase
 *   3. On mount (when activeConversationId changes), it loads the
 *      saved message history from the DB so past sessions reload
 *   4. The SSE parsing is identical — the event format didn't change
 */

import { useState, useEffect, useCallback } from "react";
import { getAuthHeader } from "../lib/supabase";
import type { ChatMessage, ComponentCall, CatalogKey, SseEvent } from "../types";

export function useVitalStream(activeConversationId: string | null) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // ── Load history when conversation changes ────────────────────────
  useEffect(() => {
    if (!activeConversationId) {
      setMessages([]);
      return;
    }

    setMessages([]);
    setError(null);

    (async () => {
      const headers = await getAuthHeader();
      const res = await fetch(
        `/api/conversations/${activeConversationId}/messages`,
        { headers }
      );
      if (!res.ok) return;

      const rows: Array<{
        id: string;
        role: string;
        content: string;
        components: ComponentCall[];
      }> = await res.json();

      setMessages(
        rows.map((r) => ({
          id: r.id,
          role: r.role as "user" | "assistant",
          content: r.content,
          components: r.components ?? [],
        }))
      );
    })();
  }, [activeConversationId]);

  // ── Send a message ────────────────────────────────────────────────
  const sendMessage = useCallback(
    async (userText: string) => {
      if (!userText.trim() || isStreaming || !activeConversationId) return;
      setError(null);

      const userMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: "user",
        content: userText,
        components: [],
      };
      const assistantMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: "",
        components: [],
      };

      setMessages((prev) => [...prev, userMsg, assistantMsg]);
      setIsStreaming(true);

      // History to send = previous messages + new user message
      const history = [...messages, userMsg].map((m) => ({
        role: m.role,
        content: m.content,
      }));

      try {
        const headers = await getAuthHeader();
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({
            conversation_id: activeConversationId,
            messages: history,
          }),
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
          const parts = buffer.split("\n\n");
          buffer = parts.pop() ?? "";

          for (const part of parts) {
            const dataLine = part.split("\n").find((l) => l.startsWith("data: "));
            if (!dataLine) continue;
            try {
              const event: SseEvent = JSON.parse(dataLine.slice(6));
              handleEvent(event, assistantMsg.id);
            } catch {
              continue;
            }
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unknown error");
      } finally {
        setIsStreaming(false);
      }
    },
    [messages, isStreaming, activeConversationId]
  );

  // ── SSE event dispatcher ──────────────────────────────────────────
  function handleEvent(event: SseEvent, assistantId: string) {
    console.log("[VitalStream] Received Event:", event);
    switch (event.type) {
      case "TEXT_CHUNK":
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, content: m.content + event.delta } : m
          )
        );
        break;

      case "TOOL_CALL_START":
        console.log("[VitalStream] TOOL_CALL_START:", event.toolName, "callId:", event.callId);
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
        console.log("[VitalStream] TOOL_CALL_ARGS for:", event.callId, "args:", event.args);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  components: m.components.map((c) =>
                    c.callId === event.callId ? { ...c, props: event.args } : c
                  ),
                }
              : m
          )
        );
        break;

      case "TOOL_CALL_END":
        console.log("[VitalStream] TOOL_CALL_END for:", event.callId);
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
        console.log("[VitalStream] RUN_FINISHED");
        setIsStreaming(false);
        break;

      case "RUN_ERROR":
        console.log("[VitalStream] RUN_ERROR:", event.message);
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