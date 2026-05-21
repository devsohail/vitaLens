# Changes Log (VitalLens)

This file records every change made.

## 2026-05-16

- Updated `frontend/src/types/Index.ts` CatalogKey to match `frontend/src/catalog/definitions.ts`.
- Updated `frontend/src/components/CatalogRenderer.tsx` to use shared `ComponentCall` types from `frontend/src/types`.
# Changes Log (VitalLens)

This file records every change made to the project.

---

## 2026-05-16 (session 1)

- Created initial project structure with backend (FastAPI + LangGraph) and
  frontend (React + Vite + Supabase auth).
- Added `supabase_schema.sql` with RLS policies.
- Added `pyproject.toml` for UV-based dependency management.

---

## 2026-05-18 (session 2 — bug fixes, white page / 404)

### Root causes diagnosed
1. `lib/supabase.ts` threw at module load when `.env` was missing →
   crashed the entire React module graph → white page with no error shown.
2. `types/index.ts` redefined `CatalogKey` independently from
   `catalog/definitions.ts` → duplicate type definition, potential mismatch.
3. `useConversations.ts` auto-fetched on mount without waiting for auth
   → race condition, 401 before JWT was ready → empty sidebar.
4. `database.py` passed `"now()"` as a string literal to Supabase update
   calls → Supabase stored it as a literal string, not a timestamp.
5. `main.py` imported `json` inside the async generator on every iteration.
6. `App.tsx` called `createConversation()` then immediately `sendMessage()`
   but React state hadn't updated `activeId` yet → second call saw null.
7. `database.py` used `.single()` in `get_messages` ownership check →
   throws an exception if zero rows instead of returning empty data.

### Files changed

**`frontend/src/lib/supabase.ts`**
- Guard missing env vars with `console.error` + placeholder client instead
  of throwing at module load. Export `isSupabaseConfigured` flag.

**`frontend/src/types/index.ts`**
- Removed standalone `CatalogKey` type definition.
- Now re-exports `CatalogKey` from `../catalog/definitions` to keep a
  single source of truth. All other types (`ComponentCall`, `ChatMessage`,
  `SseEvent`) remain here.

**`frontend/src/context/AuthContext.tsx`**
- Added `.catch()` on `getSession()` in case Supabase is misconfigured.
- Added `isConfigured` boolean to context (sourced from `isSupabaseConfigured`).

**`frontend/src/hooks/useConversations.ts`**
- Removed auto-fetch on mount (`useEffect` with `[]`).
- Exposed explicit `fetchConversations()` function instead.
- `App.tsx` calls it inside a `useEffect` that depends on `[user]`,
  guaranteeing the JWT is available before the first API call.

**`frontend/src/App.tsx`**
- Added `useEffect([user])` to call `fetchConversations()` after auth resolves.
- Fixed `handleSend` race: when creating a new conversation and immediately
  sending, uses `setTimeout` to let React state settle before `sendMessage`.
- Added `<MissingEnvPage />` render path when `isConfigured` is false.

**`frontend/src/pages/MissingEnvPage.tsx`** *(new file)*
- Friendly error page shown when `.env` vars are missing, with exact
  instructions. Replaces the cryptic white page.

**`backend/database.py`**
- Replaced `"now()"` string literals with `datetime.now(timezone.utc).isoformat()`
  via a `_now()` helper. This produces a proper ISO timestamp Supabase accepts.
- Replaced `.single()` in `get_messages` ownership check with plain `.execute()`
  to avoid exceptions on zero rows.
- Added `_now()` to `update_conversation_title` and `save_memory`.

**`backend/main.py`**
- Moved `import json` to top-level (was inside the async generator).
- Added try/except around `get_messages` in `fetch_messages` route to
  return HTTP 404 instead of a 500 on ownership violations.
- General cleanup of `generate()` function in `/api/chat`.

---

## 2026-05-18 (session 3 — Router Refactoring, Type Checking & Asset Caching)

### Key Actions & Refactors
1. **Separated Routing Concerns**: Refactored the backend architecture to completely extract route handler logic out of the main app driver `backend/main.py`.
2. **Created Clean Sub-Routers**: 
   - Moved all `/api` and `/health` route definitions into a new routes module: `backend/routes/api.py`.
   - Updated `backend/routes/root.py` to elegantly serve the React production bundle `index.html` at the default `/` path, providing an exquisite fallback UI with direct links to the dev server in case it isn't compiled.
3. **Unified Entry Point**: Replaced all direct routes in `backend/main.py` with `app.include_router()` calls, enabling modular router inclusion and making `main.py` purely a configurations driver.
4. **Mounted Static Assets**: Enabled FastAPI to serve Vite-compiled production static files directly from `frontend/dist/assets` under the `/assets` route prefix, creating a single, cohesive server runtime experience.
5. **Fixed TypeScript Casing & Duplicate Blockers**:
   - Cleaned up confusing root-level duplicates: removed unused `src/useConversations.ts` and `src/useVitalStream.ts` that were throwing compiler path warnings.
   - Cleaned up duplicate components: removed unused `src/components/LoginPage.tsx` and `src/components/AuthContext.tsx`.
   - Renamed crucial files to enforce standardized strict casing: `Chatwindow.tsx` -> `ChatWindow.tsx`, `Useconversations.ts` -> `useConversations.ts`, `Usevitalstream.ts` -> `useVitalStream.ts`, `Index.ts` -> `index.ts`.
6. **Vite TypeScript Environment Hydration**: Added standard `frontend/tsconfig.json` and resolved Vite env variables compilation issues by integrating `vite/client` typings.
7. **Production Compiled Verification**: Verified compile health with `npm run build`, resulting in 100% success without a single warning or error.
8. **Vite API Reverse Proxy Configuration**: Created `frontend/vite.config.ts` to configure a reverse proxy pointing `/api` to `http://127.0.0.1:8000`, resolving 404s when calling the API from the frontend dev server.
9. **Supabase Base URL Corrections**: Replaced misconfigured `VITE_SUPABASE_URL` and `SUPABASE_URL` values in all three `.env` files, removing the incorrect `/rest/v1/` suffixes to enable correct GoTrue signup and sign-in.
10. **Rich Audio Speech-to-Text (STT) Integration**: Added native, high-performance Web Speech API transcription inside `frontend/src/components/ChatWindow.tsx` with a premium, pulsing, glowing-red recording microphone state and animations.
11. **Tool Component Translation**: Populated `TOOL_TO_COMPONENT` in `backend/agent.py` to map Python function names (e.g., `render_bar_chart`) into correct React component catalog names (e.g., `BarChart`), resolving frontend component lookup errors.
12. **Graceful React Catalog Bounds**: Added defensive registration and schema boundary checks inside `frontend/src/components/CatalogRenderer.tsx` so any invalid component names safely show an inline card instead of crashing React.
13. **Conversational Agent Prompts**: Rewrote `BASE_SYSTEM_PROMPT` in `backend/agent.py` to instruct the agent to converse first, propose visual components naturally, and only activate rendering tools once explicitly confirmed by the user.