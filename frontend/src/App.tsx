/**
 * App.tsx — Root layout.
 *
 * Teaching note — The auth → fetch lifecycle:
 *   1. AuthProvider resolves loading (checks localStorage for session)
 *   2. App sees user !== null → calls fetchConversations() via useEffect
 *   3. Conversations load → sidebar populates
 *
 *   We don't fetch conversations until we KNOW the user is logged in.
 *   This avoids the 401 race condition.
 */

import React, { useEffect } from "react";
import { useAuth } from "./context/AuthContext";
import { LoginPage } from "./pages/LoginPage";
import { MissingEnvPage } from "./pages/MissingEnvPage";
import { Sidebar } from "./components/Sidebar";
import { ChatWindow } from "./components/ChatWindow";
import { useConversations } from "./hooks/useConversations";
import { useVitalStream } from "./hooks/useVitalStream";

export default function App() {
  const { user, loading, signOut, isConfigured } = useAuth();
  const {
    conversations, activeId, setActiveId,
    fetchConversations, createConversation,
    deleteConversation, refreshTitles,
  } = useConversations();

  const { messages, isStreaming, error, sendMessage } = useVitalStream(activeId);

  // Fetch conversations once user is confirmed logged in
  useEffect(() => {
    if (user) {
      fetchConversations();
    }
  }, [user]);

  // Loading splash
  if (loading) {
    return (
      <div style={{ height: "100vh", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "system-ui", color: "#9ca3af", fontSize: "0.9rem" }}>
        🫀 Loading VitalLens…
      </div>
    );
  }

  // Show helpful page if .env is not set up
  if (!isConfigured) return <MissingEnvPage />;

  if (!user) return <LoginPage />;

  const handleNew = async () => {
    await createConversation();
  };

  const handleSend = async (text: string) => {
    // Ensure we have an active conversation before sending
    let convId = activeId;
    if (!convId) {
      convId = await createConversation();
      // createConversation sets activeId in state, but useVitalStream
      // needs the id NOW — we pass it directly via a small workaround:
      // sendMessage checks activeConversationId from its closure, which
      // will be the old value. So we trigger via setTimeout after state settles.
      setTimeout(() => sendMessage(text), 50);
      setTimeout(refreshTitles, 1000);
      return;
    }
    await sendMessage(text);
    setTimeout(refreshTitles, 800);
  };

  return (
    <div style={{
      display: "flex",
      height: "100vh",
      background: "#f9fafb",
      fontFamily: "system-ui, -apple-system, sans-serif",
      overflow: "hidden",
    }}>
      <Sidebar
        user={user}
        conversations={conversations}
        activeId={activeId}
        onSelect={setActiveId}
        onNew={handleNew}
        onDelete={deleteConversation}
        onSignOut={signOut}
      />

      {/* Main area */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
        {/* Header */}
        <div style={{
          padding: "13px 24px",
          borderBottom: "1px solid #e5e7eb",
          background: "#fff",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexShrink: 0,
        }}>
          <div>
            <div style={{ fontWeight: 600, fontSize: "0.9rem", color: "#111827" }}>
              {conversations.find((c) => c.id === activeId)?.title ?? "VitalLens"}
            </div>
            <div style={{ fontSize: "0.72rem", color: "#9ca3af", marginTop: 1 }}>
              Powered by Ollama · LangGraph · FastAPI
            </div>
          </div>
          {isStreaming && (
            <span style={{ fontSize: "0.72rem", color: "#10b981", fontWeight: 500 }}>
              ● analyzing…
            </span>
          )}
        </div>

        {/* Chat */}
        <div style={{ flex: 1, overflow: "hidden" }}>
          {activeId ? (
            <ChatWindow
              messages={messages}
              isStreaming={isStreaming}
              error={error}
              onSend={handleSend}
            />
          ) : (
            <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: "#9ca3af", fontSize: "0.875rem" }}>
              <div style={{ textAlign: "center" }}>
                <div style={{ fontSize: "2rem", marginBottom: 10 }}>💬</div>
                Select a conversation or{" "}
                <button
                  onClick={handleNew}
                  style={{ background: "none", border: "none", color: "#3b82f6", cursor: "pointer", fontWeight: 600, fontSize: "inherit" }}
                >
                  start a new one
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}