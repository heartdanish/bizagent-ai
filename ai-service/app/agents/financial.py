"""Financial agent: margin, COGS, expenses, profit (contract definitions)."""
from __future__ import annotations

from typing import Any

from ..tools import analytics as t
from .base import AgentResult, BaseAgent, Recommendation


class FinancialAgent(BaseAgent):
    name = "financial"
    responsibility = ("Analyse gross/net revenue, COGS, gross margin, "
                      "expenses and profit using the contract finance definitions.")
    tools = ["financial_summary", "kpi_delta", "loss_making"]

    def run(self, snapshot: dict[str, Any], question: str,
            prior: list[AgentResult] | None = None) -> AgentResult:
        result = AgentResult(agent=self.name)
        fin = t.financial_summary(snapshot)
        margin_delta = t.kpi_delta(snapshot, "grossMarginPct")
        loss = t.loss_making(snapshot)
        result.evidence = {"financial": fin, "grossMargin": margin_delta,
                           "lossMaking": loss, "lossMakingCount": len(loss)}

        if fin["netRevenue"] is not None:
            parts = [f"Net revenue is {t.fmt(fin['netRevenue'])}"]
            if fin["grossRevenue"] is not None:
                parts.append(f"from gross revenue {t.fmt(fin['grossRevenue'])}")
            if fin["discounts"] is not None:
                parts.append(f"less discounts {t.fmt(fin['discounts'])}")
            if fin["returnsValue"] is not None:
                parts.append(f"less returns {t.fmt(fin['returnsValue'])}")
            result.facts.append(", ".join(parts) + ".")
        if fin["grossProfit"] is not None:
            fact = f"Gross profit is {t.fmt(fin['grossProfit'])}"
            if fin["cogs"] is not None:
                fact += f" after COGS of {t.fmt(fin['cogs'])}"
            if fin["grossMarginPct"] is not None:
                fact += f", a gross margin of {t.fmt(fin['grossMarginPct'])}%"
            result.facts.append(fact + ".")
        if fin["expensesTotal"] is not None:
            fact = f"Expenses total {t.fmt(fin['expensesTotal'])}"
            if fin["expensesByCategory"]:
                top = fin["expensesByCategory"][0]
                fact += f", largest category {top['category']} at {t.fmt(top['amount'])}"
            result.facts.append(fact + ".")
            if fin["netProfit"] is not None:
                result.facts.append(
                    f"Net profit is {t.fmt(fin['netProfit'])}"
                    + (f" ({t.fmt(fin['netMarginPct'])}% net margin)"
                       if fin["netMarginPct"] is not None else "") + ".")
        elif fin["netRevenue"] is not None or fin["grossProfit"] is not None:
            result.facts.append(
                "No expense records are in the snapshot for this period, so "
                "net profit cannot be calculated and is reported as null.")
            result.assumptions.append(
                "Net profit is null when no expense records exist (contract rule).")
        if loss:
            result.facts.append(
                f"{t.fmt(float(len(loss)))} product(s) are priced below cost, "
                f"led by {loss[0]['name']} losing {t.fmt(loss[0]['lossPerUnit'])} per unit.")
        if not result.facts:
            result.facts.append("The snapshot contains no financial figures for this period.")

        if loss:
            result.recommendations.append(Recommendation(
                title="Fix below-cost pricing",
                problem=f"{len(loss)} product(s) priced below cost.",
                evidence=[f"{loss[0]['name']} loses {t.fmt(loss[0]['lossPerUnit'])} per unit."],
                action="Raise price, renegotiate cost, or delist below-cost products.",
                expected_impact="Stops guaranteed loss on every sale.",
                priority="high", confidence=0.95,
                metrics={"lossMakingCount": len(loss)}))
        margin = fin["grossMarginPct"]
        if margin is not None and margin < 15:
            result.recommendations.append(Recommendation(
                title="Improve gross margin",
                problem=f"Gross margin is {t.fmt(margin)}%.",
                evidence=[f"Gross margin {t.fmt(margin)}% in snapshot."],
                action=("Review discounting and supplier costs on the "
                        "highest-volume products first."),
                expected_impact="More gross profit from the same revenue.",
                priority="high" if margin < 5 else "medium", confidence=0.8,
                metrics={"grossMarginPct": margin}))
        if fin["expensesTotal"] is None and fin["netRevenue"] is not None:
            result.recommendations.append(Recommendation(
                title="Record expenses to unlock net profit",
                problem="No expense records in the snapshot, so net profit is null.",
                evidence=["Expenses total is absent from the snapshot."],
                action="Import or enter expense records for the period.",
                expected_impact="Enables true net-profit reporting.",
                priority="medium", confidence=0.9, metrics={}))

        chart_data = [{"label": k, "value": fin[k]} for k in
                      ("grossRevenue", "netRevenue", "cogs", "grossProfit",
                       "expensesTotal", "netProfit") if fin[k] is not None]
        if chart_data:
            result.charts.append({"type": "bar", "title": "Financial summary",
                                  "data": chart_data})
        return result
