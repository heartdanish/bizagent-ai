"""Pydantic request/response schemas mirroring docs/API_CONTRACT.md.

Snapshot sub-objects are intentionally permissive (dicts / lists of dicts):
the backend owns the data model, this service only reads the snapshot it
is given and must tolerate missing optional sections.
"""
from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


# ---------------------------------------------------------------- snapshot
class Snapshot(BaseModel):
    period: Any = None
    kpis: dict[str, Any] = Field(default_factory=dict)
    previousKpis: dict[str, Any] = Field(default_factory=dict)
    revenueTrend: list[dict[str, Any]] = Field(default_factory=list)
    salesByCategory: list[dict[str, Any]] = Field(default_factory=list)
    products: list[dict[str, Any]] = Field(default_factory=list)
    customers: dict[str, Any] = Field(default_factory=dict)
    financial: dict[str, Any] = Field(default_factory=dict)
    inventory: dict[str, Any] = Field(default_factory=dict)
    returns: Any = None

    model_config = {"extra": "allow"}


class OrchestrateRequest(BaseModel):
    question: str = Field(min_length=1)
    snapshot: Snapshot = Field(default_factory=Snapshot)


class AgentRun(BaseModel):
    agent: str
    task: str
    status: str  # completed | failed
    durationMs: float
    inputSummary: str
    outputSummary: str
    error: str | None = None


class Chart(BaseModel):
    type: str
    title: str
    data: Any


class OrchestrateResponse(BaseModel):
    answer: str
    facts: list[str]
    predictions: list[str]
    recommendations: list[str]
    agentsUsed: list[str]
    evidence: dict[str, Any]
    charts: list[Chart]
    period: Any = None
    assumptions: list[str]
    runs: list[AgentRun]


class AgentInfo(BaseModel):
    name: str
    responsibility: str
    tools: list[str]


class AgentsResponse(BaseModel):
    agents: list[AgentInfo]


# --------------------------------------------------------------------- ML
class DailyPoint(BaseModel):
    date: str
    revenue: float

    model_config = {"extra": "allow"}


class ForecastRequest(BaseModel):
    daily: list[DailyPoint]
    horizonDays: int = Field(default=30, ge=1, le=365)


class ForecastResponse(BaseModel):
    model: str
    version: str
    metrics: dict[str, float | None]
    history: list[dict[str, Any]]
    forecast: list[dict[str, Any]]
    note: str


class ChurnRequest(BaseModel):
    customers: list[dict[str, Any]]


class ChurnResponse(BaseModel):
    model: str
    version: str
    metrics: dict[str, float | None]
    atRisk: list[dict[str, Any]]
    labelSource: str
    note: str


class AnomalyRequest(BaseModel):
    daily: list[DailyPoint]


class AnomalyResponse(BaseModel):
    model: str
    version: str
    anomalies: list[dict[str, Any]]
    note: str


class DemandRequest(BaseModel):
    products: list[dict[str, Any]]
    horizonDays: int = Field(default=30, ge=1, le=365)


class DemandResponse(BaseModel):
    model: str
    version: str
    predictions: list[dict[str, Any]]
    # Alias of predictions for callers expecting a `demand` key.
    demand: list[dict[str, Any]]
    note: str
