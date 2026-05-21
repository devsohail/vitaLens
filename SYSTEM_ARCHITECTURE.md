# System Architecture — VitalLens

> VitalLens is a FastAPI + LangGraph (agentic) backend paired with a React frontend. The agent converts natural-language health logs into **structured UI component calls** streamed back to the browser via **SSE**, while persisting conversations and user memory in **Supabase**.

---

## 1) High-level overview

### Runtime flow (chat)
```mermaid
sequenceDiagram
  participant U as User
  participant F as Frontend (React)
  participant B as Backend (FastAPI)
  participant A as Agent (LangGraph)
  participant L as LLM (Ollama)
  participant S as Supabase

  U->>F: Send message
  F->>B: POST /api/chat (Authorization + conversation/messages)
  B->>S: Save last user message (and possibly auto-title)
  B->>A: run_agent(messages, user_id)
  A->>S: load_memory(user_id)
  A->>L: call_model (stream tokens + tool calls)
  L-->>A: Tool calls decided by LLM
  A->>B: SSE events (TEXT_CHUNK / TOOL_CALL_* / RUN_FINISHED)
  B-->>F: Stream SSE frames
  F-->>U: Render text + components as they arrive
  A->>S: save_message(user/assistant + components)
  A->>L: save_memory (2nd LLM pass extracting JSON)
  A->>S: upsert user_memory.health_profile
```

### Key ideas
- **Declarative UI contract**: the LLM calls *tools* that represent UI components (charts, metrics, badges). The backend does **not** execute rendering logic; it emits tool call events.
- **SSE streaming**: users see text and component placeholders immediately.
- **Persistent memory**: `user_memory.health_profile` is loaded before the LLM runs and updated after each turn.

---

## 2) Components by layer

### 2.1 Frontend (React/TypeScript)

**Responsibilities**
- Render chat bubbles and UI components.
- Maintain message state and component call state per assistant message.
- Authenticate requests (JWT) and call the backend.
- Parse SSE protocol frames and update UI incrementally.

**Key modules**
- `frontend/src/hooks/useVitalStream.ts`
  - Auth-aware chat + persistence loader.
  - Loads saved conversation messages from:
    - `GET /api/conversations/{conversation_id}/messages`
  - Sends chat via:
    - `POST /api/chat` with `conversation_id` and message history.
  - Parses SSE events and dispatches to state updates.

- `frontend/src/hooks/useAgentStream.ts`
  - Similar SSE parsing logic, but without conversation persistence/auth.

- `frontend/src/catalog/definitions.ts`
  - The **component contract**: `catalogDefinitions` + Zod schemas.
  - Defines the set of valid component names (`CatalogKey`).

- `frontend/src/catalog/renderers.tsx`
  - Renderer registry mapping `CatalogKey` → React renderer.

- `frontend/src/components/CatalogRenderer.tsx`
  - Validates component props (via Zod) and renders the appropriate renderer.

**State model (simplified)**
- `ChatMessage`:
  - `role: "user" | "assistant"`
  - `content: string` (assistant text accumulates from `TEXT_CHUNK` events)
  - `components: ComponentCall[]`
- `ComponentCall`:
  - `callId`, `componentName`, `props`, `status: pending|ready`

---

### 2.2 Backend (FastAPI)

**Responsibilities**
- Auth: verify JWT via Supabase.
- Conversation & message CRUD.
- Chat endpoint that streams agent output using SSE.
- Persist user + assistant messages and associated component call specs.
- Provide memory retrieval endpoint.

**Key modules**
- `backend/main.py`
  - `get_current_user` dependency:
    - uses `HTTPBearer`
    - calls `backend/database.py:verify_jwt(token)`
    - raises `401` on invalid/expired tokens
  - Conversation endpoints:
    - `GET /api/conversations`
    - `POST /api/conversations`
    - `PATCH /api/conversations/{conversation_id}`
    - `DELETE /api/conversations/{conversation_id}`
    - `GET /api/conversations/{conversation_id}/messages`
  - `POST /api/chat` (SSE)
    - accepts `ChatRequest` with:
      - `conversation_id: str`
      - `messages: list[{role, content}]`
    - immediately saves the last user message
    - streams agent events using `EventSourceResponse`
    - collects streamed assistant text and component call specs for persistence

- `backend/database.py`
  - Uses **Supabase service role** client (server-side full access).
  - Enforces isolation by always filtering/attaching `user_id` in queries.
  - CRUD for conversations and messages.
  - `load_memory(user_id)` / `save_memory(user_id, health_profile)`
  - `verify_jwt(token)` uses Supabase `auth.get_user(token)`.

---

### 2.3 Agent layer (LangGraph + LLM tools)

**Responsibilities**
- Load user memory before the LLM call.
- Call the LLM in a tool-capable mode.
- Convert tool calls into a UI-oriented streaming protocol.
- After streaming, extract structured memory facts and persist updates.

**Key module**
- `backend/agent.py`

**Graph topology**
1. `load_memory` node
   - reads `user_memory.health_profile` from Supabase
   - injects into `build_system_prompt()`

2. `call_model` node
   - calls the LLM with system prompt + conversation messages
   - streams:
     - text as `TEXT_CHUNK`
     - tool calls as tool events (handled by LangGraph streaming internals)

3. `call_tools` node
   - inspects the last assistant message for `tool_calls`
   - emits SSE events in the AG-UI protocol order:
     - `TOOL_CALL_START`
     - `TOOL_CALL_ARGS`
     - `TOOL_CALL_END`
   - returns `ToolMessage` objects so the model can “continue” after tools are “rendered”

4. `save_memory` node
   - performs a **second LLM call** (tools disabled)
   - prompt asks for JSON with any of:
     - `avg_sleep_hours`, `usual_workouts`, `dietary_notes`, `goals`, `last_weight_kg`, `streak_habits`
   - merges extracted facts into existing memory
   - writes back with `save_memory(user_id, merged)`

**Tool contract**
- `backend/tools.py` defines UI tools (charts/metrics/badges/table, etc.).
- The tool return values are **component specifications** (not actual rendering).

---

## 3) Contracts (SSE + Catalog + Persistence)

### 3.1 SSE protocol contract (AG-UI)

Implemented in:
- `backend/stream.py`

Event frame format:
- `data: <json>\n\n` (SSE spec)

Event types emitted:
- `TEXT_CHUNK`
  - payload: `{ type, messageId, delta }`
- `TOOL_CALL_START`
  - payload: `{ type, callId, toolName }`
- `TOOL_CALL_ARGS`
  - payload: `{ type, callId, args }`
- `TOOL_CALL_END`
  - payload: `{ type, callId }`
- `RUN_FINISHED`
  - payload: `{ type: "RUN_FINISHED" }`
- `RUN_ERROR`
  - payload: `{ type: "RUN_ERROR", message }`

Frontend expects these types and updates UI incrementally.

---

### 3.2 Catalog contract (component registry + Zod)

Implemented in:
- `frontend/src/catalog/definitions.ts`
- `frontend/src/catalog/renderers.tsx`
- `backend/tools.py`

Rules:
- Backend emits a `toolName` string that must match a `CatalogKey`.
- Frontend validates `props` using Zod.
- Renderer registry turns `{componentName, props}` into a React element.

---

### 3.3 Persistence contract (Supabase)

Backend persists:
- `conversations`
  - created/updated by conversation routes and touched during message save
- `messages`
  - one row per user/assistant bubble
  - `components` stored as JSONB (array of tool-call specs)
- `user_memory`
  - single JSONB blob per user

Schema:
- `backend/supabase_schema.sql`

Isolation:
- RLS enabled on all tables.
- Polices restrict rows to `auth.uid()`.
- Backend uses service role, so it also filters/attaches `user_id` explicitly.

---

## 4) Security architecture

### Authentication
- FastAPI uses `HTTPBearer`.
- JWT verification:
  - `backend/database.verify_jwt(token)` → Supabase `auth.get_user()`
  - returns `user_id` (UUID).

### Authorization / data isolation
- Backend queries include `user_id` in every operation.
- Supabase RLS policies enforce row-level access using `auth.uid()`.

### SSE endpoint authorization
- `POST /api/chat` and `GET /api/conversations/.../messages` require `user_id` via `Depends(get_current_user)`.

---

## 5) Failure modes & resilience

- SSE parsing resilience
  - Frontend splits incoming stream by `\n\n` and parses each `data:` frame.
  - JSON parse failures are ignored to avoid breaking the stream.

- Agent robustness
  - `save_memory` is best-effort: exceptions are swallowed so chat still completes.
  - Streaming continues even if component parsing/persistence fails (backend parsing errors do not break the stream).

- Unknown components
  - Frontend warns and ignores unknown `toolName` values.

---

## 6) Extensibility guidelines

### Add a new visualization component
1. Add backend UI tool:
   - `backend/tools.py`: define `@tool` function + args schema
   - ensure returned component spec matches frontend expectations
2. Add frontend catalog definition:
   - `frontend/src/catalog/definitions.ts`: add entry + Zod schema
3. Add renderer mapping:
   - `frontend/src/catalog/renderers.tsx`: implement renderer and register under the new key
4. Update agent prompt rules if needed:
   - `backend/agent.py` system prompt behavior rules may need mapping for “when to render X”

### Evolve memory fields
- Memory is JSONB, so the agent can extend keys.
- Keep the memory extraction prompt in `backend/agent.py` aligned with the keys you want to track.

---

## 7) Local development notes (expected environment)

### Environment variables (Supabase)
`backend/database.py` expects:
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`

### LLM endpoint (Ollama)
`backend/agent.py` uses:
- `base_url="http://localhost:11434"`
- `model="llama3.2"`

### Ports
- Frontend dev server: `http://localhost:5173`
- Backend: depends on `uvicorn` run command

---

## 8) Source of truth (where to look)
- Backend entry & routes: `backend/main.py`
- Agent flow: `backend/agent.py`
- UI tool contract: `backend/tools.py`
- SSE protocol frames: `backend/stream.py`
- Persistence & auth: `backend/database.py`
- DB schema + RLS: `backend/supabase_schema.sql`
- Frontend SSE parsing + rendering: 
  - `frontend/src/hooks/useVitalStream.ts`
  - `frontend/src/catalog/definitions.ts`
  - `frontend/src/catalog/renderers.tsx`

