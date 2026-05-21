/**
 * catalog/definitions.ts — Component catalog schemas.
 *
 * Teaching note:
 *   This is the CONTRACT between the agent and the frontend.
 *   Each entry defines:
 *     - A component name (the agent references this string)
 *     - A Zod schema for its props (validated before rendering)
 *
 *   The agent in tools.py emits these component names in TOOL_CALL events.
 *   The renderer in renderers.tsx maps each name to a React component.
 *   Zod validates the props at runtime — if the LLM hallucinates a wrong
 *   prop type, we catch it here instead of crashing the renderer.
 *
 *   We kept the same structure as the course's demonstrationCatalog,
 *   but removed the CopilotKit import. The registry lives in our own
 *   CatalogRegistry class (see hooks/useAgentStream.ts).
 */

import { z } from "zod";

export const catalogDefinitions = {
  BarChart: {
    description: "Bar chart for comparative numerical data across categories.",
    schema: z.object({
      data: z.array(z.object({ label: z.string(), value: z.number() })),
      color: z.string().optional(),
    }),
  },

  DataTable: {
    description: "Tabular data with column headers and rows.",
    schema: z.object({
      columns: z.array(z.object({ key: z.string(), label: z.string() })),
      rows: z.array(z.record(z.unknown())),
    }),
  },

  Metric: {
    description: "A KPI card with label, value, and optional trend.",
    schema: z.object({
      label: z.string(),
      value: z.string(),
      trend: z.enum(["up", "down", "neutral"]).optional(),
      trendValue: z.string().optional(),
    }),
  },

  PieChart: {
    description: "Pie or donut chart for proportional breakdowns.",
    schema: z.object({
      data: z.array(
        z.object({
          label: z.string(),
          value: z.number(),
          color: z.string().optional(),
        })
      ),
      innerRadius: z.number().optional(),
    }),
  },

  Badge: {
    description: "Inline status badge or tag.",
    schema: z.object({
      text: z.string(),
      variant: z.enum(["success", "warning", "error", "info", "neutral"]).optional(),
    }),
  },

  DashboardCard: {
    description: "Card container with title and optional subtitle.",
    schema: z.object({
      title: z.string(),
      subtitle: z.string().optional(),
    }),
  },
} as const;

export type CatalogKey = keyof typeof catalogDefinitions;
export type CatalogProps<K extends CatalogKey> = z.infer<
  (typeof catalogDefinitions)[K]["schema"]
>;
