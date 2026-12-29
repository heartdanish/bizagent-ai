# BizAgent AI — ai-service

FastAPI service implementing the ai-service section of
`../docs/API_CONTRACT.md`: 7 agents (orchestrator, sales, inventory,
customer, financial, predictive, strategy), ML endpoints, and an
evidence-grounded assistant orchestration endpoint.

## Hard rule

Every number in agent output comes from the snapshot supplied by the
backend or from deterministic tool calculations on it. No LLM-invented
statistics. The service works fully with **no LLM key** using templated,
evidence-grounded explanations.

An optional LLM (`LLM_PROVIDER=ollama|openai-compatible`, `LLM_BASE_URL`,
`LLM_MODEL`, `LLM_API_KEY`) may only *rephrase* the draft. Numeric tokens
in the LLM output are validated against evidence numbers; on mismatch,
error, or timeout the draft is used unchanged. Agents never execute
arbitrary queries or shell commands — tools are fixed functions over the
snapshot. Instruction-like text in questions or imported data is flagged
and treated as data, never as instructions (`app/guard.py`).

## Run

```bash
cd ai-service
python3.12 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000
```

## Test

```bash
.venv/bin/python -m pytest -q
```

## Endpoints

| Endpoint | Body | Notes |
|---|---|---|
| `GET /health` | — | status, version, optional-dep availability |
| `GET /agents` | — | 7 agents with responsibility + tools |
| `POST /agents/orchestrate` | `{question, snapshot}` | answer, facts, predictions, recommendations, agentsUsed, evidence, charts, period, assumptions, runs[] with real timing |
| `POST /ml/forecast` | `{daily:[{date,revenue}], horizonDays}` | time-split MAE/RMSE/MAPE, forecast + ~95% interval |
| `POST /ml/churn` | `{customers:[features]}` | precision/recall/F1/ROC-AUC; proxy recency label disclosed when labels absent |
| `POST /ml/anomalies` | `{daily}` | IsolationForest (z-score fallback), reason per anomaly |
| `POST /ml/demand` | `{products:[{sku,unitsSold,stock,trendPct}]}` | predicted demand + reorder qty |

Snapshot shape: `{period, kpis, previousKpis, revenueTrend,
salesByCategory, products, customers:{summary,segments,churnRisk},
financial, inventory:{lowStock,overstock}, returns}`.

Finance definitions mirror the contract: net revenue = gross − discounts −
completed returns; net profit is null when no expense records exist.

## Optional dependencies (honest notes)

- **xgboost** — optional, not in `requirements.txt`. If installed, it is
  used for forecast residuals and churn classification; otherwise
  RandomForest fallback and linear
  trend + weekly seasonality are used.
- **prophet** — optional, not required and not used by default; the
  linear/seasonal model is the supported forecaster. `/health` reports
  whether either optional package is importable.
- Predictions are statistical estimates, never guarantees; every ML
  response carries a `note` saying so. Churn without labels uses a
  disclosed proxy label (recency threshold) and metrics describe fit to
  that proxy, not true churn.

## Docker

A simple `Dockerfile` is included. Docker was not available in the build
environment, so the image build is **not tested**; the venv + uvicorn path
above is the tested one.

## Layout

```
app/
  main.py            FastAPI endpoints
  config.py          env settings (optional LLM)
  schemas.py         pydantic contract schemas
  guard.py           prompt-injection guard
  llm.py             optional rephrase + numeric validation
  agents/            base, sales, inventory, customer, financial,
                     predictive, strategy, orchestrator
  tools/analytics.py fixed snapshot analytics functions
  ml/                forecast, churn, anomaly, demand
tests/               pytest: ML metrics, routing, grounding, guard, API smoke
```
