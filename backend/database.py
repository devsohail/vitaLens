"""
database.py — Supabase client and all database operations.

Teaching note — Two Supabase clients:
  1. Service role client (this file, backend only).
     Bypasses RLS — we enforce isolation by always filtering on user_id.
  2. Anon client (frontend). RLS restricts it to the user's own rows.

Teaching note — updated_at:
  PostgreSQL's now() is a SQL function. When using the Supabase Python
  client, pass it as a server_default trigger (handled in schema) or
  use Python's datetime for explicit updates. We use datetime.utcnow()
  here to avoid the "now()" string literal bug.
"""

import os
from datetime import datetime, timezone
from supabase import create_client, Client
from dotenv import load_dotenv

load_dotenv()

_client: Client | None = None


def get_db() -> Client:
    """Lazy singleton — creates the Supabase client once."""
    global _client
    if _client is None:
        url = os.environ["SUPABASE_URL"]
        key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
        _client = create_client(url, key)
    return _client


def _now() -> str:
    """ISO timestamp for updated_at fields."""
    return datetime.now(timezone.utc).isoformat()


# ── Auth ──────────────────────────────────────────────────────────────

def verify_jwt(token: str) -> str:
    """
    Verify the JWT and return user_id.
    Raises ValueError on invalid/expired tokens.
    """
    db = get_db()
    response = db.auth.get_user(token)
    if not response or not response.user:
        raise ValueError("Invalid or expired token")
    return str(response.user.id)


# ── Conversations ─────────────────────────────────────────────────────

def list_conversations(user_id: str) -> list[dict]:
    db = get_db()
    result = (
        db.table("conversations")
        .select("id, title, created_at, updated_at")
        .eq("user_id", user_id)
        .order("updated_at", desc=True)
        .limit(50)
        .execute()
    )
    return result.data or []


def create_conversation(user_id: str, title: str = "New conversation") -> dict:
    db = get_db()
    result = (
        db.table("conversations")
        .insert({"user_id": user_id, "title": title})
        .execute()
    )
    return result.data[0]


def update_conversation_title(conversation_id: str, user_id: str, title: str) -> None:
    db = get_db()
    (
        db.table("conversations")
        .update({"title": title, "updated_at": _now()})
        .eq("id", conversation_id)
        .eq("user_id", user_id)
        .execute()
    )


def delete_conversation(conversation_id: str, user_id: str) -> None:
    db = get_db()
    (
        db.table("conversations")
        .delete()
        .eq("id", conversation_id)
        .eq("user_id", user_id)
        .execute()
    )


# ── Messages ──────────────────────────────────────────────────────────

def get_messages(conversation_id: str, user_id: str) -> list[dict]:
    """Load messages — verifies ownership via conversations table first."""
    db = get_db()
    conv = (
        db.table("conversations")
        .select("id")
        .eq("id", conversation_id)
        .eq("user_id", user_id)
        .execute()
    )
    if not conv.data:
        raise ValueError("Conversation not found or access denied")

    result = (
        db.table("messages")
        .select("id, role, content, components, created_at")
        .eq("conversation_id", conversation_id)
        .order("created_at", desc=False)
        .execute()
    )
    return result.data or []


def save_message(
    conversation_id: str,
    role: str,
    content: str,
    components: list[dict] | None = None,
) -> dict:
    db = get_db()
    result = (
        db.table("messages")
        .insert({
            "conversation_id": conversation_id,
            "role": role,
            "content": content,
            "components": components or [],
        })
        .execute()
    )
    # Touch updated_at so conversation floats to top of sidebar
    db.table("conversations").update({"updated_at": _now()}).eq("id", conversation_id).execute()
    return result.data[0]


# ── User Memory ───────────────────────────────────────────────────────

def load_memory(user_id: str) -> dict:
    """Returns empty dict on first visit — no row yet."""
    db = get_db()
    result = (
        db.table("user_memory")
        .select("health_profile")
        .eq("user_id", user_id)
        .execute()
    )
    if result.data:
        return result.data[0].get("health_profile") or {}
    return {}


def save_memory(user_id: str, health_profile: dict) -> None:
    """Upsert — INSERT on first call, UPDATE on subsequent calls."""
    db = get_db()
    db.table("user_memory").upsert({
        "user_id": user_id,
        "health_profile": health_profile,
        "updated_at": _now(),
    }).execute()