/**
 * types/index.ts — Shared runtime types for VitalLens.
 *
 * IMPORTANT: CatalogKey is intentionally NOT defined here.
 * It is defined and exported from catalog/definitions.ts (derived
 * from the actual catalog object keys) to keep a single source of truth.
 * Import CatalogKey from "../catalog/definitions" directly.
 *
 * This file only defines the runtime message/event shapes that are
 * shared across hooks and components.
 */

import type { CatalogKey } from "../catalog/definitions";

export type { CatalogKey };

export interface ComponentCall {
  callId: string;
  componentName: CatalogKey;
  props: Record<string, unknown>;
  status: "pending" | "ready";
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  components: ComponentCall[];
}

export type SseEvent =
  | { type: "TEXT_CHUNK";      messageId: string; delta: string }
  | { type: "TOOL_CALL_START"; callId: string;    toolName: string }
  | { type: "TOOL_CALL_ARGS";  callId: string;    args: Record<string, unknown> }
  | { type: "TOOL_CALL_END";   callId: string }
  | { type: "RUN_FINISHED" }
  | { type: "RUN_ERROR";       message: string };