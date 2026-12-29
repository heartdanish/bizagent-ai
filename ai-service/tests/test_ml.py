"""ML tests on synthetic series with known structure."""
from __future__ import annotations

from datetime import date, timedelta

import pytest

from app.ml.anomaly import detect_anomalies
from app.ml.churn import predict_churn
from app.ml.demand import predict_demand
from app.ml.forecast import forecast_revenue


def _series(days=60, base=1000.0, slope=20.0):
    start = date(2026, 1, 1)
    return [{"date": (start + timedelta(days=i)).isoformat(),
             "revenue": base + slope * i + (50 if i % 7 in (5, 6) else 0)}
            for i in range(days)]


def test_forecast_metrics_and_trend():
    result = forecast_revenue(_series(), horizon_days=7)
    assert result["model"]
    assert result["version"]
    metrics = result["metrics"]
    assert metrics["mae"] is not None and metrics["mae"] < 120
    assert metrics["rmse"] >= metrics["mae"]
    assert metrics["mape"] is not None and metrics["mape"] < 10
    assert len(result["forecast"]) == 7
    assert len(result["history"]) == 60
    # Known upward trend: forecast should continue above last history value.
    assert result["forecast"][0]["predicted"] > result["history"][-1]["revenue"] - 100
    assert result["forecast"][-1]["predicted"] > result["forecast"][0]["predicted"]
    for point in result["forecast"]:
        assert point["lower"] <= point["predicted"] <= point["upper"]
    assert "not a guarantee" in result["note"]


def test_forecast_insufficient_data():
    with pytest.raises(ValueError):
        forecast_revenue(_series(days=2), horizon_days=7)


def test_churn_proxy_label_is_disclosed():
    customers = (
        [{"customerId": f"active{i}", "name": f"Active {i}",
          "recencyDays": 5 + i, "frequency": 6, "monetary": 9000}
         for i in range(20)]
        + [{"customerId": f"lapsed{i}", "name": f"Lapsed {i}",
            "recencyDays": 150 + i * 3, "frequency": 1, "monetary": 800}
           for i in range(20)]
    )
    result = predict_churn(customers)
    assert result["labelSource"] == "proxy_recency_threshold"
    assert "proxy" in result["note"].lower()
    assert result["metrics"]["f1"] is not None
    assert result["metrics"]["rocAuc"] is not None
    assert result["atRisk"], "lapsed customers should be flagged"
    assert all(0.5 <= c["probability"] <= 1.0 for c in result["atRisk"])


def test_churn_with_real_labels():
    customers = (
        [{"customerId": f"a{i}", "name": "A", "recencyDays": 3 + i,
          "frequency": 8, "monetary": 12000, "churned": 0} for i in range(25)]
        + [{"customerId": f"b{i}", "name": "B", "recencyDays": 200 + i,
            "frequency": 1, "monetary": 500, "churned": 1} for i in range(25)]
    )
    result = predict_churn(customers)
    assert result["labelSource"] == "provided_labels"
    assert result["metrics"]["precision"] is not None
    assert result["version"]


def test_anomaly_detects_spike():
    daily = _series(days=40, base=5000, slope=0)
    daily[25]["revenue"] = 40000  # obvious spike
    result = detect_anomalies(daily)
    dates = [a["date"] for a in result["anomalies"]]
    assert daily[25]["date"] in dates
    spike = next(a for a in result["anomalies"] if a["date"] == daily[25]["date"])
    assert spike["revenue"] == 40000
    assert "median" in spike["reason"]


def test_demand_reorder_projection():
    result = predict_demand([
        {"sku": "A", "name": "Fast", "unitsSold": 300, "stock": 50, "trendPct": 10},
        {"sku": "B", "name": "Slow", "unitsSold": 10, "stock": 500, "trendPct": 0},
    ])
    by_sku = {p["sku"]: p for p in result["predictions"]}
    assert by_sku["A"]["predictedDemand"] == pytest.approx(330.0)
    assert by_sku["A"]["reorderQty"] == 280
    assert by_sku["B"]["reorderQty"] == 0
    assert "not guaranteed" in result["note"]
