"""FastAPI smoke tests via TestClient (no LLM key configured)."""
from __future__ import annotations

from datetime import date, timedelta

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_and_agents():
    health = client.get("/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"
    agents = client.get("/agents")
    assert agents.status_code == 200
    assert len(agents.json()["agents"]) == 7


def test_orchestrate_endpoint(snapshot):
    resp = client.post("/agents/orchestrate", json={
        "question": "Why did revenue decline?", "snapshot": snapshot})
    assert resp.status_code == 200
    body = resp.json()
    assert body["answer"]
    assert {"sales", "financial", "strategy"} <= set(body["agentsUsed"])
    assert body["runs"] and all(r["durationMs"] >= 0 for r in body["runs"])


def test_ml_endpoints(snapshot):
    daily = snapshot["revenueTrend"]
    fc = client.post("/ml/forecast", json={"daily": daily, "horizonDays": 14})
    assert fc.status_code == 200
    assert len(fc.json()["forecast"]) == 14
    assert fc.json()["metrics"]["mae"] is not None

    anomalies = client.post("/ml/anomalies", json={"daily": daily})
    assert anomalies.status_code == 200
    assert "anomalies" in anomalies.json()

    demand = client.post("/ml/demand", json={"products": snapshot["products"]})
    assert demand.status_code == 200
    assert demand.json()["predictions"]

    start = date(2026, 1, 1)
    customers = [{"customerId": f"c{i}", "name": f"C{i}",
                  "recencyDays": 10 if i % 2 else 180,
                  "frequency": 5 if i % 2 else 1,
                  "monetary": 5000 if i % 2 else 600} for i in range(40)]
    churn = client.post("/ml/churn", json={"customers": customers})
    assert churn.status_code == 200
    assert churn.json()["labelSource"] == "proxy_recency_threshold"
    assert "proxy" in churn.json()["note"].lower()
    assert start  # silence unused in case of refactor
    assert timedelta(days=1)


def test_forecast_insufficient_data_returns_422():
    resp = client.post("/ml/forecast", json={
        "daily": [{"date": "2026-01-01", "revenue": 100}], "horizonDays": 7})
    assert resp.status_code == 422
