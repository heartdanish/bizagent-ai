"""Customer agent: segments, repeat behaviour, churn risk."""
from __future__ import annotations

from typing import Any

from ..tools import analytics as t
from .base import AgentResult, BaseAgent, Recommendation


class CustomerAgent(BaseAgent):
    name = "customer"
    responsibility = ("Analyse customer segments, repeat purchase behaviour "
                      "and churn risk from RFM-style snapshot data.")
    tools = ["customer_summary", "customer_segments", "churn_risk_customers"]

    def run(self, snapshot: dict[str, Any], question: str,
            prior: list[AgentResult] | None = None) -> AgentResult:
        result = AgentResult(agent=self.name)
        summary = t.customer_summary(snapshot)
        segments = t.customer_segments(snapshot)
        at_risk = t.churn_risk_customers(snapshot)
        total = summary.get("total", t.round2(t.kpi(snapshot, "totalCustomers")))
        result.evidence = {"summary": summary, "segments": segments,
                           "churnRisk": at_risk, "totalCustomers": total,
                           "atRiskCount": len(at_risk)}

        if total is not None:
            result.facts.append(f"There are {t.fmt(total)} customers in the snapshot.")
        if summary.get("repeatRate") is not None:
            result.facts.append(
                f"Repeat customer rate is {t.fmt(summary['repeatRate'])}%"
                + (f" ({t.fmt(summary['repeatCustomers'])} repeat customers)"
                   if summary.get("repeatCustomers") is not None else "") + ".")
        if summary.get("avgLifetimeValue") is not None:
            result.facts.append(
                f"Average customer lifetime value is {t.fmt(summary['avgLifetimeValue'])}.")
        if segments:
            top = segments[0]
            result.facts.append(
                f"The highest-revenue segment is {top['segment']} with "
                f"{t.fmt(top['count'])} customers and revenue {t.fmt(top['revenue'])}.")
        if at_risk:
            result.facts.append(
                f"{t.fmt(float(len(at_risk)))} customer(s) are flagged at churn "
                f"risk in the snapshot; the highest-risk is {at_risk[0]['name']}"
                + (f" with recency {t.fmt(at_risk[0]['recencyDays'])} days"
                   if at_risk[0]["recencyDays"] is not None else "") + ".")
        if not result.facts:
            result.facts.append("The snapshot contains no customer figures for this period.")

        if at_risk:
            result.recommendations.append(Recommendation(
                title="Run a win-back campaign for at-risk customers",
                problem=f"{len(at_risk)} customer(s) flagged at churn risk.",
                evidence=[f"Top at-risk customer recency "
                          f"{t.fmt(at_risk[0]['recencyDays'])} days."],
                action=("Contact the at-risk list with a targeted offer or "
                        "service check-in, starting with the highest lifetime value."),
                expected_impact="Recovers customers before they lapse fully.",
                priority="high" if len(at_risk) >= 10 else "medium",
                confidence=0.75, metrics={"atRiskCount": len(at_risk)}))
        repeat_rate = summary.get("repeatRate")
        if repeat_rate is not None and repeat_rate < 25:
            result.recommendations.append(Recommendation(
                title="Improve repeat purchase rate",
                problem=f"Repeat rate is {t.fmt(repeat_rate)}%.",
                evidence=[f"Repeat rate {t.fmt(repeat_rate)}% in snapshot."],
                action=("Add post-purchase follow-up and replenishment "
                        "reminders for first-time buyers."),
                expected_impact="Higher lifetime value without extra acquisition cost.",
                priority="medium", confidence=0.7,
                metrics={"repeatRatePct": repeat_rate}))

        if segments:
            result.charts.append({"type": "bar", "title": "Revenue by customer segment",
                                  "data": segments})
        return result
