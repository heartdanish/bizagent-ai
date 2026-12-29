"""Base agent types. Agents read the snapshot via fixed tools only."""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass
class Recommendation:
    title: str
    problem: str
    evidence: list[str]
    action: str
    expected_impact: str
    priority: str  # high | medium | low
    confidence: float  # 0..1, reflects evidence strength in snapshot
    metrics: dict[str, Any] = field(default_factory=dict)

    def as_dict(self) -> dict[str, Any]:
        return {
            "title": self.title, "problem": self.problem,
            "evidence": self.evidence, "action": self.action,
            "expectedImpact": self.expected_impact,
            "priority": self.priority, "confidence": self.confidence,
            "metrics": self.metrics,
        }

    def as_string(self) -> str:
        return f"{self.title}: {self.action}"


@dataclass
class AgentResult:
    agent: str
    facts: list[str] = field(default_factory=list)
    predictions: list[str] = field(default_factory=list)
    recommendations: list[Recommendation] = field(default_factory=list)
    evidence: dict[str, Any] = field(default_factory=dict)
    charts: list[dict[str, Any]] = field(default_factory=list)
    assumptions: list[str] = field(default_factory=list)

    def output_summary(self) -> str:
        return (f"{len(self.facts)} fact(s), {len(self.predictions)} prediction(s), "
                f"{len(self.recommendations)} recommendation(s)")


class BaseAgent:
    name: str = "base"
    responsibility: str = ""
    tools: list[str] = []

    def info(self) -> dict[str, Any]:
        return {"name": self.name, "responsibility": self.responsibility,
                "tools": list(self.tools)}

    def run(self, snapshot: dict[str, Any], question: str,
            prior: list[AgentResult] | None = None) -> AgentResult:
        raise NotImplementedError
