"""
tools.py — Declarative UI tools for the LangGraph agent.

Teaching note:
  A LangChain @tool is a Python function the LLM can decide to call.
  The LLM sees:
    - The function name  (maps to a catalog component)
    - The docstring      (tells the LLM WHEN to use it)
    - The typed args     (Pydantic schema → JSON Schema → LLM prompt)

  We do NOT execute these functions in the usual sense.
  Instead, when the agent fires a tool call, agent.py detects it and
  emits TOOL_CALL_ARGS over SSE. The React renderer picks it up.

  This is Declarative Gen UI:
    Agent decides WHICH component + WHAT data.
    You decide HOW it looks (the renderers in catalog/renderers.tsx).
"""

from langchain_core.tools import tool
from pydantic import BaseModel, Field


# ── Argument schemas (Pydantic → clean JSON Schema for the LLM) ──────


class BarChartArgs(BaseModel):
    data: list[dict] = Field(
        description="Array of {label: string, value: number} objects"
    )
    color: str | None = Field(default=None, description="Hex color for bars, e.g. #3b82f6")


class DataTableArgs(BaseModel):
    columns: list[dict] = Field(
        description="Array of {key: string, label: string} column definitions"
    )
    rows: list[dict] = Field(
        description="Array of row objects matching the column keys"
    )


class MetricArgs(BaseModel):
    label: str = Field(description="Metric name, e.g. 'Monthly Revenue'")
    value: str = Field(description="Formatted value, e.g. '$42,000' or '1,234'")
    trend: str | None = Field(default=None, description="'up', 'down', or 'neutral'")
    trend_value: str | None = Field(default=None, description="e.g. '+12%' or '-3%'")


class PieChartArgs(BaseModel):
    data: list[dict] = Field(
        description="Array of {label: string, value: number, color?: string}"
    )
    inner_radius: int | None = Field(default=40, description="Donut hole radius, 0 for solid pie")


class BadgeArgs(BaseModel):
    text: str = Field(description="Short label text")
    variant: str | None = Field(
        default="neutral",
        description="One of: success, warning, error, info, neutral"
    )


class DashboardCardArgs(BaseModel):
    title: str = Field(description="Card heading")
    subtitle: str | None = Field(default=None, description="Optional subheading")
    child_component: str | None = Field(
        default=None,
        description="Name of a nested component to render inside the card (e.g. 'BarChart')"
    )
    child_args: dict | None = Field(
        default=None,
        description="Props for the child component"
    )


# ── Tool definitions ──────────────────────────────────────────────────


@tool(args_schema=BarChartArgs)
def render_bar_chart(data: list[dict], color: str | None = None) -> dict:
    """
    Render a bar chart. Use when the user asks to visualize
    comparative numerical data across categories (e.g. sales by month,
    scores by subject, population by city).
    Returns the component spec — do not call this for side effects.
    """
    return {"component": "BarChart", "props": {"data": data, "color": color}}


@tool(args_schema=DataTableArgs)
def render_data_table(columns: list[dict], rows: list[dict]) -> dict:
    """
    Render a data table. Use when the user asks to display structured
    tabular data (e.g. a list of students, product inventory, schedule).
    """
    return {"component": "DataTable", "props": {"columns": columns, "rows": rows}}


@tool(args_schema=MetricArgs)
def render_metric(
    label: str,
    value: str,
    trend: str | None = None,
    trend_value: str | None = None
) -> dict:
    """
    Render a KPI metric card with an optional trend indicator.
    Use for single important numbers (e.g. total users, revenue, score).
    """
    return {
        "component": "Metric",
        "props": {"label": label, "value": value, "trend": trend, "trendValue": trend_value}
    }


@tool(args_schema=PieChartArgs)
def render_pie_chart(data: list[dict], inner_radius: int | None = 40) -> dict:
    """
    Render a pie or donut chart. Use for showing proportional breakdown
    (e.g. budget allocation, market share, grade distribution).
    """
    return {
        "component": "PieChart",
        "props": {"data": data, "innerRadius": inner_radius}
    }


@tool(args_schema=BadgeArgs)
def render_badge(text: str, variant: str | None = "neutral") -> dict:
    """
    Render a status badge. Use for inline labels, statuses, or tags
    (e.g. 'Passing', 'Overdue', 'Active').
    """
    return {"component": "Badge", "props": {"text": text, "variant": variant}}


# ── Tool registry — imported by agent.py ─────────────────────────────

UI_TOOLS = [
    render_bar_chart,
    render_data_table,
    render_metric,
    render_pie_chart,
    render_badge,
]
