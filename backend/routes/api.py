"""
api.py — API routes for VitalLens FastAPI.

Routes:
  GET  /health                                  — health check (no auth)
  GET  /api/conversations                       — list user's conversations
  POST /api/conversations                       — create new conversation
  PATCH /api/conversations/{id}                 — rename conversation
  DELETE /api/conversations/{id}               — delete conversation
  GET  /api/conversations/{id}/messages         — load message history
  POST /api/chat                                — stream agent response (SSE)
  GET  /api/memory                              — read user health profile
"""

import json
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel
from fastapi.responses import StreamingResponse

from agent import run_agent
from database import (
    verify_jwt,
    list_conversations, create_conversation,
    update_conversation_title, delete_conversation,
    get_messages, save_message,
    load_memory,
)

router = APIRouter()
bearer_scheme = HTTPBearer()


# ── Auth dependency ───────────────────────────────────────────────────

def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
) -> str:
    """Verify JWT, return user_id. Raises 401 on failure."""
    try:
        return verify_jwt(credentials.credentials)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        )


# ── Request models ────────────────────────────────────────────────────

class MessageIn(BaseModel):
    role: str
    content: str

class ChatRequest(BaseModel):
    conversation_id: str
    messages: list[MessageIn]

class CreateConversationRequest(BaseModel):
    title: str = "New conversation"

class RenameRequest(BaseModel):
    title: str


# ── Health check ──────────────────────────────────────────────────────

@router.get("/health")
async def health():
    return {"status": "ok", "app": "VitalLens", "version": "1.0.0"}


# ── Conversations ─────────────────────────────────────────────────────

@router.get("/api/conversations")
async def get_conversations(user_id: str = Depends(get_current_user)):
    return list_conversations(user_id)


@router.post("/api/conversations", status_code=201)
async def new_conversation(
    body: CreateConversationRequest,
    user_id: str = Depends(get_current_user),
):
    return create_conversation(user_id, body.title)


@router.patch("/api/conversations/{conversation_id}")
async def rename_conversation(
    conversation_id: str,
    body: RenameRequest,
    user_id: str = Depends(get_current_user),
):
    update_conversation_title(conversation_id, user_id, body.title)
    return {"ok": True}


@router.delete("/api/conversations/{conversation_id}", status_code=204)
async def remove_conversation(
    conversation_id: str,
    user_id: str = Depends(get_current_user),
):
    delete_conversation(conversation_id, user_id)


# ── Messages ──────────────────────────────────────────────────────────

@router.get("/api/conversations/{conversation_id}/messages")
async def fetch_messages(
    conversation_id: str,
    user_id: str = Depends(get_current_user),
):
    try:
        return get_messages(conversation_id, user_id)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


# ── Chat (SSE) ────────────────────────────────────────────────────────

@router.post("/api/chat")
async def chat(
    request: ChatRequest,
    user_id: str = Depends(get_current_user),
):
    """
    Streams agent events (AG-UI protocol) back to the browser.
    Also persists the user message immediately and the assistant
    message once RUN_FINISHED is received.
    """
    messages = [m.model_dump() for m in request.messages]
    conversation_id = request.conversation_id

    # Persist user message immediately
    last_user = next((m for m in reversed(messages) if m["role"] == "user"), None)
    if last_user:
        try:
            save_message(conversation_id, "user", last_user["content"])
            # Auto-title from first message
            existing = get_messages(conversation_id, user_id)
            if len(existing) <= 1:
                title = last_user["content"][:50].strip()
                if len(last_user["content"]) > 50:
                    title += "…"
                update_conversation_title(conversation_id, user_id, title)
        except Exception:
            pass  # Never block streaming for persistence errors

    # Accumulate assistant response for persistence
    assistant_text = ""
    assistant_components: list[dict] = []
    pending_calls: dict[str, dict] = {}

    async def generate():
        nonlocal assistant_text, assistant_components

        async for event_str in run_agent(messages, user_id):
            yield event_str

            # Parse event to build assistant message for DB
            try:
                line = event_str.strip()
                if not line.startswith("data: "):
                    continue
                evt = json.loads(line[6:])
                etype = evt.get("type")

                if etype == "TEXT_CHUNK":
                    assistant_text += evt.get("delta", "")
                elif etype == "TOOL_CALL_START":
                    pending_calls[evt["callId"]] = {
                        "name": evt["toolName"], "args": {}
                    }
                elif etype == "TOOL_CALL_ARGS":
                    cid = evt["callId"]
                    if cid in pending_calls:
                        pending_calls[cid]["args"] = evt.get("args", {})
                elif etype == "TOOL_CALL_END":
                    cid = evt["callId"]
                    if cid in pending_calls:
                        call = pending_calls.pop(cid)
                        assistant_components.append({
                            "callId": cid,
                            "componentName": call["name"],
                            "props": call["args"],
                            "status": "ready",
                        })
                elif etype == "RUN_FINISHED":
                    try:
                        save_message(
                            conversation_id, "assistant",
                            assistant_text, assistant_components,
                        )
                    except Exception:
                        pass
            except Exception:
                pass  # Parsing errors must never break the SSE stream

    return StreamingResponse(generate(), media_type="text/event-stream")


# ── Memory ────────────────────────────────────────────────────────────

@router.get("/api/memory")
async def get_memory(user_id: str = Depends(get_current_user)):
    return load_memory(user_id)
