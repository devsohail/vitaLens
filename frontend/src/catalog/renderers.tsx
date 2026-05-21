/**
 * catalog/renderers.tsx — React renderers for each catalog component.
 *
 * Teaching note — The Registry Pattern:
 *   Instead of CopilotKit's createCatalog(), we use a plain object map:
 *     RENDERERS["BarChart"] = (props) => <BarChartComponent {...props} />
 *
 *   CatalogRenderer (in components/CatalogRenderer.tsx) looks up the
 *   component name from the TOOL_CALL event, validates props with Zod,
 *   then calls the renderer. If validation fails, it shows an error card
 *   instead of crashing.
 *
 *   This pattern is identical in concept to createCatalog() — we're just
 *   not hiding it behind a library function, so you can see every part.
 */

import React from "react";
import {
  BarChart as RechartsBar,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
  PieChart as RechartsPie,
  Pie,
  Cell,
} from "recharts";
import type { CatalogKey, CatalogProps } from "./definitions";


// ── Individual component implementations ─────────────────────────────
// These are identical to the course's renderers — we kept the same
// styling so you can compare directly.

function BarChartRenderer({ data, color }: CatalogProps<"BarChart">) {
  return (
    <div style={{ width: "100%", height: 220 }}>
      <ResponsiveContainer>
        <RechartsBar data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#6b7280" }} />
          <YAxis tick={{ fontSize: 11, fill: "#6b7280" }} />
          <Tooltip />
          <Bar dataKey="value" fill={color ?? "#3b82f6"} radius={[4, 4, 0, 0]} />
        </RechartsBar>
      </ResponsiveContainer>
    </div>
  );
}

function DataTableRenderer({ columns, rows }: CatalogProps<"DataTable">) {
  return (
    <div style={{ overflowX: "auto", width: "100%" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.8rem" }}>
        <thead>
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                style={{
                  textAlign: "left",
                  padding: "8px 12px",
                  borderBottom: "2px solid #e5e7eb",
                  color: "#6b7280",
                  fontWeight: 600,
                  fontSize: "0.7rem",
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                }}
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} style={{ borderBottom: "1px solid #f3f4f6" }}>
              {columns.map((col) => (
                <td key={col.key} style={{ padding: "8px 12px", color: "#374151" }}>
                  {String(row[col.key] ?? "")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MetricRenderer({ label, value, trend, trendValue }: CatalogProps<"Metric">) {
  const trendColors = { up: "#059669", down: "#dc2626", neutral: "#6b7280" };
  const trendIcons = { up: "↑", down: "↓", neutral: "→" };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
      <span style={{ fontSize: "0.7rem", color: "#6b7280", fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.05em" }}>
        {label}
      </span>
      <div style={{ display: "flex", alignItems: "baseline", gap: "8px" }}>
        <span style={{ fontSize: "1.5rem", fontWeight: 700, color: "#111827", letterSpacing: "-0.02em" }}>
          {value}
        </span>
        {trend && trendValue && (
          <span style={{ fontSize: "0.8rem", fontWeight: 500, color: trendColors[trend] }}>
            {trendIcons[trend]} {trendValue}
          </span>
        )}
      </div>
    </div>
  );
}

const PIE_COLORS = ["#3b82f6", "#8b5cf6", "#ec4899", "#f59e0b", "#10b981", "#6366f1"];

function PieChartRenderer({ data, innerRadius }: CatalogProps<"PieChart">) {
  return (
    <div style={{ width: "100%", height: 200 }}>
      <ResponsiveContainer>
        <RechartsPie>
          <Pie
            data={data}
            dataKey="value"
            nameKey="label"
            cx="50%"
            cy="50%"
            innerRadius={innerRadius ?? 40}
            outerRadius={80}
            paddingAngle={2}
          >
            {data.map((entry, i) => (
              <Cell key={i} fill={entry.color ?? PIE_COLORS[i % PIE_COLORS.length]} />
            ))}
          </Pie>
          <Tooltip />
        </RechartsPie>
      </ResponsiveContainer>
    </div>
  );
}

function BadgeRenderer({ text, variant }: CatalogProps<"Badge">) {
  const styles: Record<string, { bg: string; color: string }> = {
    success: { bg: "#dcfce7", color: "#166534" },
    warning: { bg: "#fef3c7", color: "#92400e" },
    error:   { bg: "#fee2e2", color: "#991b1b" },
    info:    { bg: "#dbeafe", color: "#1e40af" },
    neutral: { bg: "#f3f4f6", color: "#374151" },
  };
  const s = styles[variant ?? "neutral"];
  return (
    <span style={{ display: "inline-block", padding: "2px 10px", borderRadius: "9999px", fontSize: "0.7rem", fontWeight: 500, background: s.bg, color: s.color }}>
      {text}
    </span>
  );
}

function DashboardCardRenderer({ title, subtitle, children }: CatalogProps<"DashboardCard"> & { children?: React.ReactNode }) {
  return (
    <div style={{ background: "#fff", borderRadius: 12, border: "1px solid #e5e7eb", padding: 20, boxShadow: "0 1px 3px rgba(0,0,0,0.04)", display: "flex", flexDirection: "column", gap: 12 }}>
      <div>
        <div style={{ fontWeight: 600, fontSize: "0.9rem", color: "#111827" }}>{title}</div>
        {subtitle && <div style={{ fontSize: "0.75rem", color: "#6b7280", marginTop: 2 }}>{subtitle}</div>}
      </div>
      {children}
    </div>
  );
}


// ── Registry ──────────────────────────────────────────────────────────
// Maps component name → renderer function.
// This is what CatalogRenderer.tsx uses to look up the right component.

export const RENDERERS: {
  [K in CatalogKey]: (props: CatalogProps<K>) => React.ReactElement;
} = {
  BarChart:      (props) => <BarChartRenderer {...props} />,
  DataTable:     (props) => <DataTableRenderer {...props} />,
  Metric:        (props) => <MetricRenderer {...props} />,
  PieChart:      (props) => <PieChartRenderer {...props} />,
  Badge:         (props) => <BadgeRenderer {...props} />,
  DashboardCard: (props) => <DashboardCardRenderer {...props} />,
};
