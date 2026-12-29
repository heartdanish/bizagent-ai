"""BizAgent AI service — FastAPI app.

Endpoints per docs/API_CONTRACT.md:
  GET  /health
  GET  /agents
  POST /agents/orchestrate {question, snapshot}
  POST /ml/forecast {daily, horizonDays}
  POST /ml/churn {customers}
  POST /ml/anomalies {daily}
  POST /ml/demand {products}
"""
from __future__ import annotations

from fastapi import FastAPI, HTTPException

from . import __version__
from .agents.orchestrator import list_agents, orchestrate
from .ml.anomaly import detect_anomalies
from .ml.churn import predict_churn
from .ml.demand import predict_demand
from .ml.forecast import HAS_PROPHET, HAS_XGBOOST, forecast_revenue
from .schemas import (
    AgentsResponse,
    AnomalyRequest,
    AnomalyResponse,
    ChurnRequest,
    ChurnResponse,
    DemandRequest,
    DemandResponse,
    ForecastRequest,
    ForecastResponse,
    OrchestrateRequest,
    OrchestrateResponse,
)

app = FastAPI(title="BizAgent AI Service", version=__version__)


@app.get("/health")
def health() -> dict:
    return {
        "status": "ok",
        "version": __version__,
        "optionalDependencies": {
            "xgboost": HAS_XGBOOST,
            "prophet": HAS_PROPHET,
        },
    }


@app.get("/agents", response_model=AgentsResponse)
def agents() -> dict:
    return {"agents": list_agents()}


@app.post("/agents/orchestrate", response_model=OrchestrateResponse)
def agents_orchestrate(request: OrchestrateRequest) -> dict:
    return orchestrate(request.question, request.snapshot.model_dump())


def _ml_or_422(fn, *args):
    try:
        return fn(*args)
    except ValueError as exc:
        raise HTTPException(
            status_code=422,
            detail={"error": {"code": "INSUFFICIENT_DATA", "message": str(exc)}},
        ) from exc


@app.post("/ml/forecast", response_model=ForecastResponse)
def ml_forecast(request: ForecastRequest) -> dict:
    daily = [p.model_dump() for p in request.daily]
    return _ml_or_422(forecast_revenue, daily, request.horizonDays)


@app.post("/ml/churn", response_model=ChurnResponse)
def ml_churn(request: ChurnRequest) -> dict:
    return _ml_or_422(predict_churn, request.customers)


@app.post("/ml/anomalies", response_model=AnomalyResponse)
def ml_anomalies(request: AnomalyRequest) -> dict:
    return detect_anomalies([p.model_dump() for p in request.daily])


@app.post("/ml/demand", response_model=DemandResponse)
def ml_demand(request: DemandRequest) -> dict:
    return predict_demand(request.products, request.horizonDays)
