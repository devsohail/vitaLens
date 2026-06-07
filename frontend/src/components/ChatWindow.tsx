import React, { useEffect, useRef, useState } from "react";
import type { ChatMessage } from "../types";
import { CatalogRenderer } from "./CatalogRenderer";

const SUGGESTIONS = [
  "I slept 6.5 hours, woke up groggy",
  "Ran 4km this morning in 28 minutes",
  "Had oatmeal for breakfast, salad for lunch, pizza for dinner",
  "Did a 45-min gym session, mostly chest and arms",
  "Track my daily meditation habit — day 5 today",
  "My weight is 73.5kg, down from 75kg last month",
  "How am I doing overall today?",
];

interface Props {
  messages: ChatMessage[];
  isStreaming: boolean;
  error: string | null;
  onSend: (text: string) => void;
}

export function ChatWindow({ messages, isStreaming, error, onSend }: Props) {
  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<any>(null);
  const initialInputRef = useRef("");

  // Check if Speech Recognition is supported in the browser
  const isSpeechSupported = typeof window !== "undefined" &&
    (!!(window as any).SpeechRecognition || !!(window as any).webkitSpeechRecognition);

  const toggleListening = () => {
    if (!isSpeechSupported) return;

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
    } else {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      const rec = new SpeechRecognition();
      rec.continuous = false; // continuous=false is more reliable across browsers for single-turn text input
      rec.interimResults = true;
      rec.lang = "en-US";

      initialInputRef.current = input;

      rec.onresult = (event: any) => {
        let sessionTranscript = "";
        for (let i = 0; i < event.results.length; i++) {
          sessionTranscript += event.results[i][0].transcript;
        }
        
        console.log("Speech results received:", event.results, "Transcript:", sessionTranscript);
        
        const prev = initialInputRef.current;
        const cleanPrev = prev.trim();
        const prefix = cleanPrev === "" ? "" : prev.endsWith(" ") ? "" : " ";
        setInput(prev + prefix + sessionTranscript);
      };

      rec.onerror = (e: any) => {
        console.error("Speech recognition error:", e);
        if (e.error === "not-allowed") {
          alert("Microphone permission denied. Please allow microphone access in your browser settings (click the mic icon in your URL bar) and check your macOS System Settings -> Privacy & Security -> Microphone.");
        } else if (e.error === "no-speech") {
          // Silent catch for quiet room
        } else {
          alert(`Speech recognition error: ${e.error}`);
        }
        setIsListening(false);
      };

      rec.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = rec;
      rec.start();
      setIsListening(true);
    }
  };

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = () => {
    if (!input.trim() || isStreaming) return;
    onSend(input);
    setInput("");
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      {/* Messages */}
      <div style={{ flex: 1, overflowY: "auto", padding: "24px 28px", display: "flex", flexDirection: "column", gap: 20 }}>
        {messages.length === 0 && (
          <EmptyState onSuggest={(s) => { onSend(s); }} />
        )}
        {messages.map((msg) => <MessageBubble key={msg.id} message={msg} />)}
        {isStreaming && messages.at(-1)?.content === "" && messages.at(-1)?.components.length === 0 && (
          <TypingDots />
        )}
        {error && (
          <div style={{ background: "#fff5f5", border: "1px solid #fecaca", borderRadius: 10, padding: 12, color: "#dc2626", fontSize: "0.8rem" }}>
            ⚠ {error}
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div style={{ padding: "12px 20px 16px", borderTop: "1px solid #f3f4f6", background: "#fff" }}>
        <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
            placeholder="Describe your day — sleep, workouts, meals, habits…"
            disabled={isStreaming}
            rows={1}
            style={{
              flex: 1,
              padding: "10px 14px",
              borderRadius: 12,
              border: "1px solid #e5e7eb",
              fontSize: "0.875rem",
              resize: "none",
              outline: "none",
              color: "#111827",
              lineHeight: 1.5,
              fontFamily: "inherit",
              background: isStreaming ? "#f9fafb" : "#fff",
            }}
          />
          {isSpeechSupported && (
            <button
              onClick={toggleListening}
              type="button"
              title={isListening ? "Stop listening" : "Start speaking"}
              style={{
                width: 42,
                height: 42,
                borderRadius: 12,
                border: isListening ? "none" : "1px solid #e5e7eb",
                background: isListening ? "#ef4444" : "#f3f4f6",
                color: isListening ? "#fff" : "#374151",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
                transition: "all 0.2s",
                animation: isListening ? "vl-pulse 1.5s infinite" : "none",
              }}
            >
              {isListening ? (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="4" y="4" width="16" height="16" rx="2" fill="currentColor" />
                </svg>
              ) : (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                  <path d="M19 10v1a7 7 0 0 1-14 0v-1" />
                  <line x1="12" x2="12" y1="19" y2="22" />
                </svg>
              )}
            </button>
          )}
          <button
            onClick={handleSend}
            disabled={isStreaming || !input.trim()}
            style={{
              padding: "10px 20px",
              borderRadius: 12,
              border: "none",
              background: (isStreaming || !input.trim()) ? "#e5e7eb" : "#111827",
              color: (isStreaming || !input.trim()) ? "#9ca3af" : "#fff",
              fontSize: "0.875rem",
              fontWeight: 600,
              cursor: (isStreaming || !input.trim()) ? "not-allowed" : "pointer",
              flexShrink: 0,
              height: 42,
            }}
          >
            {isStreaming ? "…" : "Send"}
          </button>
        </div>
      </div>
    </div>
  );
}

function EmptyState({ onSuggest }: { onSuggest: (s: string) => void }) {
  return (
    <div style={{ textAlign: "center", paddingTop: 40 }}>
      <div style={{ fontSize: "2.5rem", marginBottom: 12 }}>🫀</div>
      <div style={{ fontSize: "1rem", fontWeight: 600, color: "#111827", marginBottom: 6 }}>
        Log your day in plain English
      </div>
      <div style={{ fontSize: "0.82rem", color: "#9ca3af", marginBottom: 28 }}>
        No forms. Just describe what happened and VitalLens visualizes it.
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center", maxWidth: 520, margin: "0 auto" }}>
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            onClick={() => onSuggest(s)}
            style={{
              padding: "7px 14px",
              borderRadius: 20,
              border: "1px solid #e5e7eb",
              background: "#f9fafb",
              color: "#374151",
              fontSize: "0.78rem",
              cursor: "pointer",
              transition: "all 0.15s",
            }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "#f3f4f6"; (e.currentTarget as HTMLButtonElement).style.borderColor = "#d1d5db"; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "#f9fafb"; (e.currentTarget as HTMLButtonElement).style.borderColor = "#e5e7eb"; }}
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}

function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";
  
  let displayContent = message.content;
  if (!isUser && displayContent) {
    // Hide hallucinated raw JSON tool calls from the LLM display.
    // This regex hides any line containing `{"name":` to prevent it from cluttering the UI.
    displayContent = displayContent.replace(/\{"name":.*/g, "").trim();
  }

  return (
    <div style={{ display: "flex", justifyContent: isUser ? "flex-end" : "flex-start" }}>
      <div style={{ maxWidth: "86%", display: "flex", flexDirection: "column", gap: 4 }}>
        {(displayContent || isUser) && (
          <div style={{
            padding: "10px 14px",
            borderRadius: isUser ? "14px 14px 4px 14px" : "4px 14px 14px 14px",
            background: isUser ? "#111827" : "#f9fafb",
            color: isUser ? "#fff" : "#111827",
            fontSize: "0.875rem",
            lineHeight: 1.6,
            border: isUser ? "none" : "1px solid #f3f4f6",
            whiteSpace: "pre-wrap",
          }}>
            {displayContent || <span style={{ color: "#9ca3af" }}>…</span>}
          </div>
        )}
        {message.components.map((c) => (
          <CatalogRenderer key={c.callId} call={c} />
        ))}
      </div>
    </div>
  );
}

function TypingDots() {
  return (
    <div style={{ display: "flex", justifyContent: "flex-start" }}>
      <div style={{ padding: "10px 14px", borderRadius: "4px 14px 14px 14px", background: "#f9fafb", border: "1px solid #f3f4f6" }}>
        <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
          {[0, 1, 2].map((i) => (
            <span key={i} style={{
              width: 6, height: 6, borderRadius: "50%", background: "#d1d5db",
              display: "inline-block",
              animation: `vl-bounce 1s ${i * 0.15}s infinite`,
            }} />
          ))}
        </div>
        <style>{`
          @keyframes vl-bounce{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
          @keyframes vl-pulse{
            0% { transform: scale(1); box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.7); }
            70% { transform: scale(1.05); box-shadow: 0 0 0 8px rgba(239, 68, 68, 0); }
            100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(239, 68, 68, 0); }
          }
        `}</style>
      </div>
    </div>
  );
}