/**
 * hooks/useConversations.ts — Conversation list management.
 *
 * Teaching note:
 *   This hook does NOT fetch on mount automatically.
 *   Instead it exposes a `fetchConversations()` function that App.tsx
 *   calls once after confirming the user is logged in. This prevents
 *   a race condition where the hook fires before the JWT is ready,
 *   gets a 401, and leaves the sidebar empty.
 */

import { useState, useCallback } from "react";
import { getAuthHeader } from "../lib/supabase";

export interface Conversation {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export function useConversations() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchConversations = useCallback(async () => {
    setLoading(true);
    try {
      const headers = await getAuthHeader();
      const res = await fetch("/api/conversations", { headers });
      if (res.ok) {
        const data: Conversation[] = await res.json();
        setConversations(data);
        // Auto-select most recent conversation
        if (data.length > 0) {
          setActiveId((prev) => prev ?? data[0].id);
        }
      }
    } catch (e) {
      console.error("Failed to fetch conversations:", e);
    } finally {
      setLoading(false);
    }
  }, []);

  const createConversation = useCallback(async (): Promise<string> => {
    const headers = await getAuthHeader();
    const res = await fetch("/api/conversations", {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ title: "New conversation" }),
    });
    const conv: Conversation = await res.json();
    setConversations((prev) => [conv, ...prev]);
    setActiveId(conv.id);
    return conv.id;
  }, []);

  const deleteConversation = useCallback(async (id: string) => {
    const headers = await getAuthHeader();
    await fetch(`/api/conversations/${id}`, { method: "DELETE", headers });
    setConversations((prev) => prev.filter((c) => c.id !== id));
    setActiveId((prev) => (prev === id ? null : prev));
  }, []);

  const refreshTitles = useCallback(async () => {
    const headers = await getAuthHeader();
    const res = await fetch("/api/conversations", { headers });
    if (res.ok) setConversations(await res.json());
  }, []);

  return {
    conversations,
    activeId,
    setActiveId,
    loading,
    fetchConversations,
    createConversation,
    deleteConversation,
    refreshTitles,
  };
}