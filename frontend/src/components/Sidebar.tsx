import React, { useState } from "react";
import type { Conversation } from "../hooks/useConversations";
import type { User } from "@supabase/supabase-js";

interface SidebarProps {
  user: User;
  conversations: Conversation[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
  onSignOut: () => void;
}

export function Sidebar({ user, conversations, activeId, onSelect, onNew, onDelete, onSignOut }: SidebarProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  return (
    <div style={{
      width: 260,
      background: "#111827",
      display: "flex",
      flexDirection: "column",
      height: "100%",
      flexShrink: 0,
    }}>
      {/* Logo */}
      <div style={{ padding: "20px 16px 12px", borderBottom: "1px solid #1f2937" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: "1.3rem" }}>🫀</span>
          <div>
            <div style={{ fontWeight: 700, fontSize: "0.95rem", color: "#f9fafb", letterSpacing: "-0.01em" }}>
              VitalLens
            </div>
            <div style={{ fontSize: "0.65rem", color: "#4b5563" }}>AI Health Dashboard</div>
          </div>
        </div>
      </div>

      {/* New conversation button */}
      <div style={{ padding: "12px 10px 8px" }}>
        <button onClick={onNew} style={{
          width: "100%",
          padding: "9px 12px",
          borderRadius: 8,
          border: "1px dashed #374151",
          background: "transparent",
          color: "#9ca3af",
          fontSize: "0.8rem",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          gap: 8,
          transition: "all 0.15s",
        }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.borderColor = "#6b7280"; (e.currentTarget as HTMLButtonElement).style.color = "#d1d5db"; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.borderColor = "#374151"; (e.currentTarget as HTMLButtonElement).style.color = "#9ca3af"; }}
        >
          <span style={{ fontSize: "1rem" }}>+</span> New conversation
        </button>
      </div>

      {/* Conversation list */}
      <div style={{ flex: 1, overflowY: "auto", padding: "4px 10px" }}>
        {conversations.length === 0 ? (
          <div style={{ color: "#4b5563", fontSize: "0.75rem", textAlign: "center", marginTop: 20 }}>
            No conversations yet
          </div>
        ) : (
          conversations.map((conv) => (
            <div
              key={conv.id}
              onMouseEnter={() => setHoveredId(conv.id)}
              onMouseLeave={() => setHoveredId(null)}
              style={{
                display: "flex",
                alignItems: "center",
                borderRadius: 8,
                padding: "8px 10px",
                marginBottom: 2,
                cursor: "pointer",
                background: activeId === conv.id ? "#1f2937" : hoveredId === conv.id ? "#1a2332" : "transparent",
                transition: "background 0.1s",
              }}
            >
              <div
                onClick={() => onSelect(conv.id)}
                style={{ flex: 1, minWidth: 0 }}
              >
                <div style={{
                  fontSize: "0.8rem",
                  color: activeId === conv.id ? "#f9fafb" : "#9ca3af",
                  fontWeight: activeId === conv.id ? 500 : 400,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}>
                  {conv.title}
                </div>
                <div style={{ fontSize: "0.65rem", color: "#4b5563", marginTop: 1 }}>
                  {new Date(conv.updated_at).toLocaleDateString()}
                </div>
              </div>
              {hoveredId === conv.id && (
                <button
                  onClick={(e) => { e.stopPropagation(); onDelete(conv.id); }}
                  style={{
                    background: "none", border: "none", cursor: "pointer",
                    color: "#6b7280", fontSize: "0.9rem", padding: "2px 4px",
                    borderRadius: 4, flexShrink: 0,
                  }}
                  title="Delete"
                >
                  ✕
                </button>
              )}
            </div>
          ))
        )}
      </div>

      {/* User footer */}
      <div style={{ padding: "10px 14px 14px", borderTop: "1px solid #1f2937" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {/* Avatar */}
          <div style={{
            width: 32, height: 32, borderRadius: "50%",
            background: "#3b82f6",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: "0.85rem", fontWeight: 600, color: "#fff", flexShrink: 0,
          }}>
            {(user.email ?? "U")[0].toUpperCase()}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: "0.75rem", color: "#d1d5db", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {user.email}
            </div>
          </div>
          <button
            onClick={onSignOut}
            title="Sign out"
            style={{
              background: "none", border: "none", cursor: "pointer",
              color: "#6b7280", fontSize: "0.85rem", padding: "4px",
              borderRadius: 4, flexShrink: 0,
            }}
          >
            ⏏
          </button>
        </div>
      </div>
    </div>
  );
}