"""Sales agent: revenue, orders, AOV, category mix, returns."""
from __future__ import annotations

from typing import Any

from ..tools import analytics as t
from .base import AgentResult, BaseAgent, Recommendation


class SalesAgent(BaseAgent):
    name = "sales"
    responsibility = ("Analyse revenue, order volume, average order value, "
                      "category mix and returns from the snapshot.")
    tools = ["kpi_delta", "revenue_series", "trend_halves",
             "category_breakdown", "returns_summary"]

    def run(self, snapshot: dict[str, Any], question: str,
            prior: list[AgentResult] | None = None) -> AgentResult:
        result = AgentResult(agent=self.name)
        rev = t.kpi_delta(snapshot, "netRevenue")
        gross = t.kpi_delta(snapshot, "grossRevenue")
        orders = t.kpi_delta(snapshot, "totalOrders")
        aov = t.kpi(snapshot, "aov")
        series = t.revenue_series(snapshot)
        halves = t.trend_halves(series)
        categories = t.category_breakdown(snapshot)
        returns = t.returns_summary(snapshot)
        result.evidence = {
            "netRevenue": rev, "grossRevenue": gross, "totalOrders": orders,
            "aov": t.round2(aov), "trendHalves": halves,
            "categories": categories, "returns": returns,
            "revenueTrendPoints": len(series),
        }

        if rev["current"] is not None:
            fact = f"Net revenue is {t.fmt(rev['current'])} in the period"
            if rev["deltaPct"] is not None:
                fact += (f", {t.fmt_pct(rev['deltaPct'])} versus the previous "
                         f"period ({t.fmt(rev['previous'])})")
            result.facts.append(fact + ".")
        if orders["current"] is not None:
            fact = f"Completed orders total {t.fmt(orders['current'])}"
            if orders["deltaPct"] is not None:
                fact += f" ({t.fmt_pct(orders['deltaPct'])} versus previous period)"
            if aov is not None:
                fact += f", with average order value {t.fmt(aov)}"
            result.facts.append(fact + ".")
        if halves["deltaPct"] is not None:
            direction = "rose" if halves["deltaPct"] > 0 else "fell" if halves["deltaPct"] < 0 else "was flat"
            result.facts.append(
                f"Within the period, average daily revenue {direction} from "
                f"{t.fmt(halves['firstHalfAvg'])} in the first half to "
                f"{t.fmt(halves['secondHalfAvg'])} in the second half "
                f"({t.fmt_pct(halves['deltaPct'])}).")
        if categories:
            top = categories[0]
            result.facts.append(
                f"The largest category is {top['category']} with revenue "
                f"{t.fmt(top['revenue'])}"
                + (f" ({t.fmt(top['sharePct'])}% of categorised revenue)"
                   if top["sharePct"] is not None else "") + ".")
        if returns["ratePct"] is not None:
            result.facts.append(
                f"Return rate is {t.fmt(returns['ratePct'])}%"
                + (f" ({t.fmt(returns['count'])} completed returns worth "
                   f"{t.fmt(returns['amount'])})"
                   if returns["count"] is not None and returns["amount"] is not None
                   else "") + ".")
        if not result.facts:
            result.facts.append("The snapshot contains no sales figures for this period.")

        # Recommendations, each tied to a computed fact above.
        if rev["deltaPct"] is not None and rev["deltaPct"] <= -10:
            result.recommendations.append(Recommendation(
                title="Investigate the revenue decline",
                problem=f"Net revenue fell {t.fmt_pct(rev['deltaPct'])} versus the previous period.",
                evidence=[result.facts[0]],
                action=("Compare category and channel mix against the previous "
                        "period and check stock-outs on top sellers before "
                        "changing prices."),
                expected_impact="Identifies whether the drop is demand, mix, or availability driven.",
                priority="high", confidence=0.85,
                metrics={"netRevenueDeltaPct": rev["deltaPct"]}))
        if returns["ratePct"] is not None and returns["ratePct"] >= 10:
            result.recommendations.append(Recommendation(
                title="Reduce the return rate",
                problem=f"Return rate is {t.fmt(returns['ratePct'])}%.",
                evidence=[f"Return rate {t.fmt(returns['ratePct'])}% in snapshot."],
                action=("Review return reasons for the highest-return products "
                        "and fix listing, sizing, or quality issues at source."),
                expected_impact="Fewer refunds and lower reverse-logistics cost.",
                priority="high" if returns["ratePct"] >= 20 else "medium",
                confidence=0.8, metrics={"returnRatePct": returns["ratePct"]}))
        if categories and (categories[0]["sharePct"] or 0) >= 60:
            result.recommendations.append(Recommendation(
                title="Reduce category concentration",
                problem=(f"{categories[0]['category']} contributes "
                         f"{t.fmt(categories[0]['sharePct'])}% of categorised revenue."),
                evidence=[f"Top category share {t.fmt(categories[0]['sharePct'])}%."],
                action="Grow the next-largest categories so one category cannot dominate results.",
                expected_impact="More resilient revenue mix.",
                priority="medium", confidence=0.7,
                metrics={"topCategorySharePct": categories[0]["sharePct"]}))

        if series:
            result.charts.append({"type": "line", "title": "Daily revenue",
                                  "data": series})
        if categories:
            result.charts.append({"type": "bar", "title": "Revenue by category",
                                  "data": categories})
        return result
