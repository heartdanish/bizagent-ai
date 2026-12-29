"""Predictive agent: forecast, anomalies, demand — estimates, not guarantees."""
from __future__ import annotations

from typing import Any

from ..ml.anomaly import detect_anomalies
from ..ml.demand import predict_demand
from ..ml.forecast import forecast_revenue
from ..tools import analytics as t
from .base import AgentResult, BaseAgent, Recommendation

FORECAST_HORIZON_DAYS = 30


class PredictiveAgent(BaseAgent):
    name = "predictive"
    responsibility = ("Forecast revenue, detect revenue anomalies and "
                      "predict product demand, with model metrics and caveats.")
    tools = ["forecast_revenue", "detect_anomalies", "predict_demand"]

    def run(self, snapshot: dict[str, Any], question: str,
            prior: list[AgentResult] | None = None) -> AgentResult:
        result = AgentResult(agent=self.name)
        series = t.revenue_series(snapshot)
        products = t.product_rows(snapshot)
        result.evidence = {"revenueTrendPoints": len(series),
                           "horizonDays": FORECAST_HORIZON_DAYS}
        result.assumptions.append(
            "Predictions are statistical estimates from snapshot history, "
            "not guarantees of future results.")

        if len(series) >= 3:
            fc = forecast_revenue(series, FORECAST_HORIZON_DAYS)
            total = round(sum(p["predicted"] for p in fc["forecast"]), 2)
            lower = round(sum(p["lower"] for p in fc["forecast"]), 2)
            upper = round(sum(p["upper"] for p in fc["forecast"]), 2)
            result.evidence["forecast"] = {
                "model": fc["model"], "version": fc["version"],
                "metrics": fc["metrics"], "horizonTotal": total,
                "horizonLower": lower, "horizonUpper": upper,
                "firstForecast": fc["forecast"][0] if fc["forecast"] else None,
                "lastForecast": fc["forecast"][-1] if fc["forecast"] else None,
            }
            metrics = fc["metrics"]
            metric_text = ""
            if metrics.get("mape") is not None:
                metric_text = (f" Held-out MAPE was {t.fmt(metrics['mape'])}% "
                               f"(MAE {t.fmt(metrics['mae'])}, RMSE {t.fmt(metrics['rmse'])}).")
            result.predictions.append(
                f"Revenue for the next {t.fmt(float(FORECAST_HORIZON_DAYS))} days "
                f"is forecast at {t.fmt(total)} in total "
                f"(interval {t.fmt(lower)} to {t.fmt(upper)}).{metric_text} "
                f"This is an estimate, not a guarantee.")
            result.charts.append({"type": "line", "title": "Revenue forecast",
                                  "data": fc["forecast"]})

            anomalies = detect_anomalies(series)
            result.evidence["anomalies"] = anomalies["anomalies"]
            result.evidence["anomalyCount"] = len(anomalies["anomalies"])
            if anomalies["anomalies"]:
                first = anomalies["anomalies"][0]
                result.facts.append(
                    f"{t.fmt(float(len(anomalies['anomalies'])))} anomalous "
                    f"revenue day(s) detected; for example {first['date']} "
                    f"with revenue {t.fmt(first['revenue'])}. {first['reason']}")
                result.recommendations.append(Recommendation(
                    title="Check anomalous revenue days",
                    problem=f"{len(anomalies['anomalies'])} anomalous day(s) in daily revenue.",
                    evidence=[first["reason"]],
                    action="Verify orders, refunds and data imports for the flagged dates.",
                    expected_impact="Confirms whether spikes/dips are real or data errors.",
                    priority="medium", confidence=0.7,
                    metrics={"anomalyCount": len(anomalies["anomalies"])}))
        else:
            result.predictions.append(
                "There is not enough daily revenue history in the snapshot "
                "to produce a reliable forecast.")
            result.evidence["forecast"] = None

        if products:
            demand = predict_demand(products, FORECAST_HORIZON_DAYS)["predictions"]
            reorder = [d for d in demand if d["reorderQty"] > 0]
            result.evidence["demandReorder"] = reorder
            result.evidence["demandReorderCount"] = len(reorder)
            if reorder:
                top = reorder[0]
                result.predictions.append(
                    f"Demand projection suggests reordering "
                    f"{t.fmt(float(len(reorder)))} product(s), led by "
                    f"{top['name']} ({t.fmt(float(top['reorderQty']))} units). "
                    f"This is an estimate, not a guarantee.")
        return result
