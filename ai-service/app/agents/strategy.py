"""Strategy agent: ranks recommendations from the other agents by
priority and confidence, deduplicates, and adds a fallback only when no
agent produced one. It invents no numbers of its own."""
from __future__ import annotations

from typing import Any

from .base import AgentResult, BaseAgent, Recommendation

_PRIORITY_WEIGHT = {"high": 3, "medium": 2, "low": 1}


def rank_recommendations(recs: list[Recommendation]) -> list[Recommendation]:
    seen: set[str] = set()
    unique: list[Recommendation] = []
    for rec in recs:
        key = rec.title.strip().lower()
        if key in seen:
            continue
        seen.add(key)
        unique.append(rec)
    return sorted(
        unique,
        key=lambda r: (_PRIORITY_WEIGHT.get(r.priority, 0), r.confidence),
        reverse=True)


class StrategyAgent(BaseAgent):
    name = "strategy"
    responsibility = ("Rank and deduplicate recommendations from the other "
                      "agents into a prioritised action list.")
    tools = ["rank_recommendations"]

    def run(self, snapshot: dict[str, Any], question: str,
            prior: list[AgentResult] | None = None) -> AgentResult:
        result = AgentResult(agent=self.name)
        collected: list[Recommendation] = []
        for prior_result in prior or []:
            collected.extend(prior_result.recommendations)
        ranked = rank_recommendations(collected)

        if not ranked:
            has_data = bool(snapshot.get("kpis") or snapshot.get("products")
                            or snapshot.get("revenueTrend"))
            if has_data:
                ranked = [Recommendation(
                    title="Keep monitoring the key indicators",
                    problem="No urgent issue crossed the agents' evidence thresholds in this snapshot.",
                    evidence=["No high/medium-priority finding was produced from the snapshot."],
                    action=("Re-run this analysis after the next import and "
                            "watch revenue, margin, returns and low stock."),
                    expected_impact="Early warning if a metric starts deteriorating.",
                    priority="low", confidence=0.6, metrics={})]
            else:
                ranked = [Recommendation(
                    title="Import business data first",
                    problem="The snapshot contains no sales, product, or revenue data to analyse.",
                    evidence=["Snapshot sections are empty."],
                    action=("Import orders, products and customers, then ask "
                            "the question again."),
                    expected_impact="Enables evidence-based analysis instead of guesswork.",
                    priority="high", confidence=0.95, metrics={})]

        result.recommendations = ranked
        result.evidence = {
            "rankedRecommendations": [r.as_dict() for r in ranked],
            "recommendationCount": len(ranked),
        }
        if ranked:
            result.facts.append(
                f"The highest-priority action is: {ranked[0].title}.")
        return result
