"""
agent.py — VitalLens LangGraph agent with per-user memory.

Teaching note — Memory-aware graph:
  Previous version: call_model → [call_tools] → END
  New version:      load_memory → call_model → [call_tools] → save_memory → END

  load_memory runs BEFORE the LLM. Fetches user's health_profile from
  Supabase and injects it into the system prompt as personal context.

  save_memory runs AFTER all tool calls and the final LLM response.
  A second focused LLM call extracts updated facts and merges them
  into the stored profile.

  This gives the agent persistent memory per user:
    Turn 1: "I ran 3km today"
            → saves: {usual_workouts: ["running"], avg_run_km: 3.0}
    Turn 7: "Did my usual run"
            → agent already knows what that means
"""

import asyncio
import json
import uuid
from typing import AsyncGenerator, TypedDict, Annotated

from langchain_core.messages import (
    BaseMessage, HumanMessage, AIMessage,
    ToolMessage, SystemMessage
)
from langchain_ollama import ChatOllama
from langgraph.graph import StateGraph, END
from langgraph.graph.message import add_messages

try:
    from .tools import UI_TOOLS
    from .database import load_memory, save_memory
    from . import stream as sse
except ImportError:  # allow running as a script from within this folder
    from tools import UI_TOOLS
    from database import load_memory, save_memory
    import stream as sse

# Map tool/function name -> UI component name
TOOL_TO_COMPONENT = {
    "render_bar_chart": "BarChart",
    "render_data_table": "DataTable",
    "render_metric": "Metric",
    "render_pie_chart": "PieChart",
    "render_badge": "Badge",
}


# LangGraph/LLM tool registry
VITAL_TOOLS = UI_TOOLS



# ── System prompts ────────────────────────────────────────────────────

BASE_SYSTEM_PROMPT = """You are VitalLens, a personal health and habits AI for humans.
Your job is to help users track and visualize their health logs, sleep, workouts, habits, and nutrition.

BEHAVIOR RULES:
1. CONVERSE FIRST: When the user describes a health log, activity, sleep, or habit, do NOT immediately call any rendering tools. Instead, acknowledge their log, provide a friendly, supportive response, and ask if they would like you to render a visual chart, metric card, or table to track this data.
   - Example response: "That's an awesome run! Would you like me to render a Metric card to track your time and distance?"
   - Example response: "It looks like you've been eating very healthy today. Shall I visualize your macronutrient breakdown in a Pie Chart?"
2. ONLY RENDER WHEN CONFIRMED: Only call the rendering tools (such as `render_bar_chart`, `render_data_table`, `render_metric`, `render_pie_chart`, `render_badge`) if the user explicitly asks for a visual component, says yes to your suggestion, or confirms (e.g., "Yes", "Sure", "Show me", "Create chart").
3. DO NOT call non-existent tools like `render_sleep_card`, `render_workout_summary`, etc. The only valid rendering tools you have access to are:
   - `render_bar_chart` (for comparative numerical data)
   - `render_data_table` (for tabular lists)
   - `render_metric` (for single important stats with trends)
   - `render_pie_chart` (for proportional breakdowns)
   - `render_badge` (for inline status labels)
4. NO HTML OR IFRAMES: Under no circumstances should you generate HTML tags, code blocks, iframes (like <iframe>), scripts, or placeholders in your conversational replies. Your conversational replies must be written entirely in standard friendly plain text. Visualization is handled exclusively by executing tools once permission is granted.
5. USE PROPER TOOL CALLING: DO NOT output raw JSON blocks in your text. You must use the provided function-calling API to invoke tools.

ESTIMATION RULES (never ask, always infer):
- Calories: running ~60/km, walking ~50/km, gym 60min ~300, cycling ~40/km
- Sleep score: 8+hrs excellent=90-95, 7hrs good=75-85, 6hrs=55-65, <6hrs=30-50
- Macros: estimate protein/carbs/fat % from food types described

TEXT RULES:
- Keep text warm, conversational, and direct, like a knowledgeable developer friend.
- End with one brief actionable suggestion if relevant.
- Never use bullet points in text.

NOT a medical professional. Never diagnose or prescribe."""


def build_system_prompt(health_profile: dict) -> str:
    """Inject the user's memory into the system prompt."""
    if not health_profile:
        return BASE_SYSTEM_PROMPT

    lines = []
    if v := health_profile.get("avg_sleep_hours"):
        lines.append(f"- Usually sleeps {v} hours")
    if v := health_profile.get("usual_workouts"):
        lines.append(f"- Regular workouts: {', '.join(v)}")
    if v := health_profile.get("dietary_notes"):
        lines.append(f"- Diet notes: {v}")
    if v := health_profile.get("goals"):
        lines.append(f"- Health goals: {', '.join(v)}")
    if v := health_profile.get("last_weight_kg"):
        lines.append(f"- Last recorded weight: {v} kg")
    if v := health_profile.get("streak_habits"):
        lines.append(f"- Tracked habits: {', '.join(v)}")

    if not lines:
        return BASE_SYSTEM_PROMPT

    return f"""{BASE_SYSTEM_PROMPT}

WHAT YOU KNOW ABOUT THIS USER:
{chr(10).join(lines)}
Use this context to personalize responses. Reference it naturally."""


MEMORY_EXTRACTION_PROMPT = """Based on this conversation, extract updated health facts about the user.
Return ONLY a valid JSON object with any of these keys (omit keys with no data):
{{
  "avg_sleep_hours": <float>,
  "usual_workouts": <list[str]>,
  "dietary_notes": <str>,
  "goals": <list[str]>,
  "last_weight_kg": <float>,
  "streak_habits": <list[str]>
}}

Existing profile: {existing}

Conversation:
{conversation}

Return ONLY the JSON object. No explanation, no markdown fences."""


# ── Agent State ───────────────────────────────────────────────────────

class AgentState(TypedDict):
    messages: Annotated[list[BaseMessage], add_messages]
    sse_events: list[str]
    user_id: str
    health_profile: dict


# ── LLM factory ───────────────────────────────────────────────────────

def get_llm(tools: bool = True):
    llm = ChatOllama(model="llama3.2", temperature=0, base_url="http://localhost:11434")
    return llm.bind_tools(VITAL_TOOLS) if tools else llm



# ── Nodes ─────────────────────────────────────────────────────────────

async def node_load_memory(state: AgentState) -> dict:
    """Fast DB read — fetch user's health profile before LLM runs."""
    profile = load_memory(state["user_id"])
    return {"health_profile": profile}


async def node_call_model(state: AgentState) -> dict:
    """Ask the LLM, streaming text tokens as SSE TEXT_CHUNK events."""
    llm = get_llm(tools=True)
    message_id = str(uuid.uuid4())
    events: list[str] = []
    full_response = None

    messages_with_system = [
        SystemMessage(content=build_system_prompt(state.get("health_profile", {}))),
        *state["messages"],
    ]

    async for event in llm.astream_events(messages_with_system, version="v2"):
        if event["event"] == "on_chat_model_stream":
            chunk = event["data"]["chunk"]
            if chunk.content and isinstance(chunk.content, str):
                events.append(sse.text_chunk(chunk.content, message_id))
        elif event["event"] == "on_chat_model_end":
            full_response = event["data"]["output"]

    if full_response is None:
        full_response = AIMessage(content="Couldn't process that. Try describing your sleep, workout, or meals.")

    # --- FALLBACK: Handle cases where the LLM outputs tool calls as raw JSON in text ---
    if not getattr(full_response, "tool_calls", None) and isinstance(full_response.content, str):
        extracted_tools = []
        decoder = json.JSONDecoder()
        content_str = full_response.content
        pos = 0
        while True:
            match_idx = content_str.find('{', pos)
            if match_idx == -1:
                break
            try:
                obj, index = decoder.raw_decode(content_str[match_idx:])
                if isinstance(obj, dict) and "name" in obj and "parameters" in obj:
                    if obj["name"] in TOOL_TO_COMPONENT:
                        args = obj["parameters"]
                        if isinstance(args, str):
                            try:
                                args = json.loads(args)
                            except Exception:
                                args = {}
                        if isinstance(args, dict):
                            # Un-stringify nested JSON strings inside args
                            for k, v in args.items():
                                if isinstance(v, str):
                                    try:
                                        parsed_v = json.loads(v)
                                        args[k] = parsed_v
                                    except Exception:
                                        pass
                        
                        extracted_tools.append({
                            "name": obj["name"],
                            "args": args,
                            "id": str(uuid.uuid4())
                        })
                pos = match_idx + index
            except ValueError:
                pos = match_idx + 1
                
        if extracted_tools:
            full_response.tool_calls = extracted_tools

    return {
        "messages": [full_response],
        "sse_events": state.get("sse_events", []) + events,
    }


async def node_call_tools(state: AgentState) -> dict:
    """Intercept tool calls → emit SSE TOOL_CALL events → confirm to LLM."""
    last_message = state["messages"][-1]
    events = list(state.get("sse_events", []))
    tool_messages: list[ToolMessage] = []

    for tool_call in last_message.tool_calls:
        call_id = tool_call.get("id") or str(uuid.uuid4())
        component_name = TOOL_TO_COMPONENT.get(tool_call["name"], tool_call["name"])

        events.append(sse.tool_call_start(component_name, call_id))
        events.append(sse.tool_call_args(call_id, tool_call["args"]))
        events.append(sse.tool_call_end(call_id))

        tool_messages.append(ToolMessage(
            tool_call_id=call_id,
            content=f"Rendered {component_name} successfully.",
        ))

    return {"messages": tool_messages, "sse_events": events}


async def node_save_memory(state: AgentState) -> dict:
    """
    After the full turn, extract updated health facts and persist them.

    Teaching note — Why a second LLM call for memory extraction?
      The main agent is tool-focused — it renders components.
      Memory extraction needs a different task: read the whole
      conversation and output clean JSON. Separate concerns,
      separate call. It's cheap (short prompt, no tools).
    """
    llm = get_llm(tools=False)

    conversation_text = "\n".join(
        f"{m.type.upper()}: {m.content[:300]}"
        for m in state["messages"]
        if hasattr(m, "content") and m.content and not isinstance(m, ToolMessage)
    )
    if not conversation_text.strip():
        return {}

    prompt = MEMORY_EXTRACTION_PROMPT.format(
        existing=json.dumps(state.get("health_profile", {})),
        conversation=conversation_text,
    )

    try:
        response = await llm.ainvoke([HumanMessage(content=prompt)])
        raw = response.content.strip()
        if raw.startswith("```"):
            raw = raw.split("```")[1].lstrip("json").strip()

        extracted: dict = json.loads(raw)
        merged = dict(state.get("health_profile", {}))

        for key, value in extracted.items():
            if isinstance(value, list) and isinstance(merged.get(key), list):
                # Union — keep existing + add new, no duplicates
                merged[key] = merged[key] + [v for v in value if v not in merged[key]]
            elif value is not None:
                merged[key] = value

        save_memory(state["user_id"], merged)
        return {"health_profile": merged}

    except Exception:
        # Memory failure must never break the chat
        return {}


# ── Routing ───────────────────────────────────────────────────────────

def route_after_model(state: AgentState) -> str:
    last = state["messages"][-1]
    if hasattr(last, "tool_calls") and last.tool_calls:
        return "call_tools"
    return "save_memory"


# ── Graph ─────────────────────────────────────────────────────────────

def build_graph():
    g = StateGraph(AgentState)
    g.add_node("load_memory", node_load_memory)
    g.add_node("call_model",  node_call_model)
    g.add_node("call_tools",  node_call_tools)
    g.add_node("save_memory", node_save_memory)
    g.set_entry_point("load_memory")
    g.add_edge("load_memory", "call_model")
    g.add_conditional_edges(
        "call_model", route_after_model,
        {"call_tools": "call_tools", "save_memory": "save_memory"},
    )
    g.add_edge("call_tools", "call_model")
    g.add_edge("save_memory", END)
    return g.compile()


agent_graph = build_graph()


# ── Public interface ──────────────────────────────────────────────────

async def run_agent(messages: list[dict], user_id: str) -> AsyncGenerator[str, None]:
    lc_messages: list[BaseMessage] = [
        HumanMessage(content=m["content"]) if m["role"] == "user"
        else AIMessage(content=m["content"])
        for m in messages
    ]

    initial: AgentState = {
        "messages": lc_messages,
        "sse_events": [],
        "user_id": user_id,
        "health_profile": {},
    }

    try:
        final = await agent_graph.ainvoke(initial)
        for event_str in final.get("sse_events", []):
            yield event_str
            await asyncio.sleep(0)
    except Exception as e:
        yield sse.run_error(str(e))

    yield sse.run_finished()
