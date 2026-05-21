"""
stream.py — AG-UI protocol event emitters.

Teaching note:
  The AG-UI protocol defines a small set of typed events sent over SSE.
  The frontend listens for these events and reacts to each type:
    - TEXT_CHUNK      → append text to the chat bubble
    - TOOL_CALL       → render a catalog component
    - TOOL_CALL_END   → component is fully hydrated
    - RUN_FINISHED    → the agent is done

  We format each as:  data: <json>\n\n
  That's the SSE spec. The browser's EventSource API parses it automatically.
"""

import json
import uuid
from typing import Any


def _event(payload: dict) -> str:
    """Serialize one SSE data frame."""
    return f"data: {json.dumps(payload)}\n\n"


def text_chunk(text: str, message_id: str) -> str:
    """Streaming text token — appended to the current assistant bubble."""
    return _event({
        "type": "TEXT_CHUNK",
        "messageId": message_id,
        "delta": text,
    })


def tool_call_start(tool_name: str, call_id: str | None = None) -> str:
    """
    Agent is about to render a catalog component.
    tool_name maps directly to a key in our catalog (e.g. 'BarChart').
    """
    return _event({
        "type": "TOOL_CALL_START",
        "callId": call_id or str(uuid.uuid4()),
        "toolName": tool_name,
    })


def tool_call_args(call_id: str, args: dict[str, Any]) -> str:
    """
    The full props for the component. The frontend passes these directly
    to the matching renderer in catalog/renderers.tsx.
    """
    return _event({
        "type": "TOOL_CALL_ARGS",
        "callId": call_id,
        "args": args,
    })


def tool_call_end(call_id: str) -> str:
    """Signal that this component is fully ready to render."""
    return _event({
        "type": "TOOL_CALL_END",
        "callId": call_id,
    })


def run_finished() -> str:
    """The agent has completed its turn."""
    return _event({"type": "RUN_FINISHED"})


def run_error(message: str) -> str:
    """Something went wrong — surface a readable error in the UI."""
    return _event({"type": "RUN_ERROR", "message": message})
