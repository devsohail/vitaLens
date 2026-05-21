/**
 * components/CatalogRenderer.tsx
 *
 * Teaching note:
 *   This is the "runtime resolver" — given a component name and raw props
 *   from the SSE stream, it:
 *     1. Looks up the Zod schema from catalogDefinitions
 *     2. Validates the props (catches bad LLM output gracefully)
 *     3. Looks up the renderer from RENDERERS
 *     4. Renders the component with validated props
 *
 *   If the component is still "pending" (TOOL_CALL_START received but
 *   TOOL_CALL_END not yet), it shows a skeleton loader.
 *
 *   This replaces the children() resolver in CopilotKit's createCatalog().
 */

import React from "react";
import { catalogDefinitions, type CatalogKey } from "../catalog/definitions";
import { RENDERERS } from "../catalog/renderers";
import type { ComponentCall } from "../types";

interface CatalogRendererProps {
  call: ComponentCall;
}

export function CatalogRenderer({ call }: CatalogRendererProps) {
  const { componentName, props, status } = call;

  // Show skeleton while waiting for TOOL_CALL_ARGS
  if (status === "pending") {
    return <SkeletonCard />;
  }

  // Validate props against the Zod schema
  const definition = catalogDefinitions[componentName as CatalogKey];
  if (!definition) {
    return (
      <ErrorCard
        name={componentName}
        error={`Component "${componentName}" is not registered in the frontend catalog definitions.`}
      />
    );
  }

  const parsed = definition.schema.safeParse(props);

  if (!parsed.success) {
    return (
      <ErrorCard
        name={componentName}
        error={parsed.error.errors.map((e) => `${e.path.join(".")}: ${e.message}`).join(", ")}
      />
    );
  }

  // Render the component — cast is safe because we validated above
  const renderer = RENDERERS[componentName as CatalogKey] as (props: unknown) => React.ReactElement;
  if (!renderer) {
    return (
      <ErrorCard
        name={componentName}
        error={`No React renderer found for component "${componentName}".`}
      />
    );
  }

  return (
    <div style={{
      borderRadius: 12,
      border: "1px solid #e5e7eb",
      padding: 16,
      background: "#fff",
      boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
      marginTop: 8,
    }}>
      <div style={{ fontSize: "0.65rem", fontWeight: 600, color: "#9ca3af", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>
        {componentName}
      </div>
      {renderer(parsed.data)}
    </div>
  );
}

function SkeletonCard() {
  return (
    <div style={{ borderRadius: 12, border: "1px solid #f3f4f6", padding: 16, background: "#fafafa", marginTop: 8 }}>
      <div style={{ height: 12, background: "#e5e7eb", borderRadius: 4, width: "40%", marginBottom: 8, animation: "pulse 1.5s infinite" }} />
      <div style={{ height: 120, background: "#e5e7eb", borderRadius: 8, animation: "pulse 1.5s infinite" }} />
      <style>{`@keyframes pulse { 0%,100%{opacity:1} 50%{opacity:.5} }`}</style>
    </div>
  );
}

function ErrorCard({ name, error }: { name: string; error: string }) {
  return (
    <div style={{ borderRadius: 12, border: "1px solid #fee2e2", padding: 16, background: "#fff5f5", marginTop: 8 }}>
      <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "#dc2626", marginBottom: 4 }}>
        Failed to render {name}
      </div>
      <div style={{ fontSize: "0.7rem", color: "#9ca3af", fontFamily: "monospace" }}>{error}</div>
    </div>
  );
}
