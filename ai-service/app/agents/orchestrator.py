"""Orchestrator: intent routing, sequential agent execution with real
timing, evidence merging, templated answer, optional LLM rephrase.

Routing is keyword/intent based and deterministic. Strategy always runs
last so recommendations are ranked. Every number in the answer comes from
the snapshot or tool calculations recorded in `evidence`.
"""
from __future__ import annotations

import re
import time
from typing import Any

from ..guard import scan_snapshot_strings, scan_text
from ..llm import maybe_rephrase
from .base import AgentResult, BaseAgent
from .customer import CustomerAgent
from .financial import FinancialAgent
from .inventory import InventoryAgent
from .predictive import PredictiveAgent
from .sales import SalesAgent
from .strategy import StrategyAgent

AGENTS: dict[str, BaseAgent] = {
    agent.name: agent for agent in [
        SalesAgent(), InventoryAgent(), CustomerAgent(),
        FinancialAgent(), PredictiveAgent(), StrategyAgent(),
    ]
}
# The 7th "agent" in the product sense is the orchestrator itself.
ORCHESTRATOR_INFO = {
    "name": "orchestrator",
    "responsibility": ("Route each question to the relevant specialist "
                       "agents, run them in sequence, and assemble an "
                       "evidence-grounded answer."),
    "tools": ["route_question", "run_agents", "merge_evidence"],
}

_ROUTES: list[tuple[re.Pattern[str], list[str]]] = [
    (re.compile(r"\b(forecast|predict|projection|future|next\s+(month|week|quarter)|demand)\b", re.I),
     ["predictive", "sales"]),
    (re.compile(r"\b(stock|inventory|reorder|overstock|warehouse|units?\s+left)\b", re.I),
     ["inventory"]),
    (re.compile(r"\b(churn|retention|repeat\s+customer|customers?|segment|loyal)\b", re.I),
     ["customer"]),
    (re.compile(r"\b(profit|margin|expense|cost|cogs|loss|financial|finance)\b", re.I),
     ["financial", "sales"]),
    (re.compile(r"\b(return|refund)\b", re.I),
     ["sales", "financial"]),
    (re.compile(r"\b(product|categor(y|ies)|best\s*seller|slow\s*mov)", re.I),
     ["sales", "inventory"]),
    (re.compile(r"\b(revenue|sales|orders?|aov|decline|declining|drop|dropped|falling|growth|grow)\b", re.I),
     ["sales", "financial"]),
]
_GENERAL = ["sales", "inventory", "customer", "financial"]


def route_question(question: str) -> list[str]:
    """Select specialist agents for a question; strategy always last."""
    selected: list[str] = []
    for pattern, agents in _ROUTES:
        if pattern.search(question or ""):
            for name in agents:
                if name not in selected:
                    selected.append(name)
    if not selected:
        selected = list(_GENERAL)
    # Canonical execution order regardless of keyword order.
    order = ["sales", "inventory", "customer", "financial", "predictive"]
    selected.sort(key=lambda n: order.index(n))
    return selected + ["strategy"]


def _period_text(period: Any) -> str:
    if isinstance(period, dict):
        start = period.get("from") or period.get("start")
        end = period.get("to") or period.get("end")
        if start and end:
            return f"{start} to {end}"
        return ", ".join(f"{k}: {v}" for k, v in period.items())
    return str(period) if period else "the selected period"


def orchestrate(question: str, snapshot: dict[str, Any]) -> dict[str, Any]:
    guard = scan_text(question or "")
    cleaned_question = guard.cleaned or (question or "")
    snapshot_flags = scan_snapshot_strings(snapshot)

    agent_names = route_question(cleaned_question)
    results: list[AgentResult] = []
    runs: list[dict[str, Any]] = []
    for name in agent_names:
        agent = AGENTS[name]
        started = time.perf_counter()
        status, error, summary = "completed", None, ""
        try:
            result = agent.run(snapshot, cleaned_question, prior=results)
            results.append(result)
            summary = result.output_summary()
        except Exception as exc:  # one agent failing must not sink the answer
            status, error = "failed", f"{type(exc).__name__}: {exc}"
            summary = "agent failed; see error"
        duration_ms = round((time.perf_counter() - started) * 1000, 2)
        runs.append({
            "agent": name,
            "task": agent.responsibility,
            "status": status,
            "durationMs": duration_ms,
            "inputSummary": (f"question routed to {name}; snapshot sections: "
                             + ", ".join(sorted(k for k, v in snapshot.items() if v))),
            "outputSummary": summary,
            "error": error,
        })

    facts: list[str] = []
    predictions: list[str] = []
    charts: list[dict[str, Any]] = []
    assumptions: list[str] = [
        "All figures come from the supplied snapshot or calculations on it; "
        "no external data was used.",
        "Finance definitions follow the shared contract (net revenue = "
        "gross - discounts - completed returns; net profit only when "
        "expense records exist).",
    ]
    evidence: dict[str, Any] = {"period": snapshot.get("period")}
    strategy_result: AgentResult | None = None
    for result in results:
        if result.agent == "strategy":
            strategy_result = result
            evidence["strategy"] = result.evidence
            continue  # its fact duplicates the top recommendation
        facts.extend(result.facts)
        predictions.extend(result.predictions)
        charts.extend(result.charts)
        assumptions.extend(result.assumptions)
        evidence[result.agent] = result.evidence

    recommendations = (strategy_result.recommendations
                       if strategy_result else [])
    recommendation_strings = [r.as_string() for r in recommendations]

    if guard.flagged:
        assumptions.append(
            "Instruction-like text in the question was flagged "
            f"({', '.join(guard.flags)}) and ignored; only the business "
            "question was analysed.")
    if snapshot_flags:
        assumptions.append(
            "Instruction-like text inside snapshot data was treated as data, "
            f"not instructions (flags: {', '.join(snapshot_flags)}).")

    # Templated, evidence-grounded draft answer.
    period_text = _period_text(snapshot.get("period"))
    lines = [f"Based on the snapshot for {period_text}:"]
    lines.extend(facts[:6])
    if predictions:
        lines.append("Predictions (estimates, not guarantees): " + " ".join(predictions[:2]))
    if recommendation_strings:
        lines.append("Top recommendation: " + recommendation_strings[0])
    draft = "\n".join(lines)

    answer, llm_used, llm_reason = maybe_rephrase(draft, evidence)
    evidence["llm"] = {"used": llm_used, "reason": llm_reason}

    return {
        "answer": answer,
        "facts": facts,
        "predictions": predictions,
        "recommendations": recommendation_strings,
        "agentsUsed": [r["agent"] for r in runs if r["status"] == "completed"],
        "evidence": evidence,
        "charts": charts,
        "period": snapshot.get("period"),
        "assumptions": sorted(set(assumptions)),
        "runs": runs,
    }


def list_agents() -> list[dict[str, Any]]:
    return [ORCHESTRATOR_INFO] + [AGENTS[name].info() for name in
                                  ["sales", "inventory", "customer",
                                   "financial", "predictive", "strategy"]]
