# BizAgent AI — Architecture

BizAgent AI is a multi-agent generative-AI business intelligence and decision-support
platform. Three independently deployable layers communicate through documented HTTP APIs
(see `docs/API_CONTRACT.md`).

```
┌────────────────────────────┐   REST /api/v1    ┌────────────────────────────┐
│  Presentation layer        │ ────────────────▶ │  Application layer         │
│  React + TypeScript + Vite │                   │  Node + Express + TS       │
│  Tailwind, Recharts,       │ ◀──────────────── │  JWT auth, RBAC, org       │
│  TanStack Query            │      JSON         │  isolation, import engine, │
└────────────────────────────┘                   │  analytics, reports, audit │
                                                 └──────┬──────────────┬──────┘
                                          Mongoose    │              │  HTTP snapshot
                                                 ┌────▼─────┐  ┌─────▼──────────────────┐
                                                 │ MongoDB  │  │  Intelligence layer    │
                                                 │ (Atlas)  │  │  Python FastAPI        │
                                                 └──────────┘  │  7 agents, ML models,  │
                                                               │  optional LLM rephrase │
                                                               └────────────────────────┘
```

## Layers

1. **Presentation** (`frontend/`) — authentication, dashboard, data workspace,
   analytics pages, AI assistant, agent operations, recommendations, alerts,
   reports, administration. Light enterprise theme by default, dark mode optional.
2. **Application** (`backend/`) — authentication/authorization, dataset import with
   column mapping and data-quality scoring, analytics orchestration, report
   generation, alert evaluation, audit logging. Owns all persistence.
3. **Intelligence** (`ai-service/`) — statistical analysis, ML (forecasting, churn,
   anomaly, demand), and the seven-agent orchestration. Stateless: the backend sends
   an organization-scoped data snapshot; the service returns structured findings and
   per-agent run records, which the backend persists.

## Multi-agent system

| Agent | Responsibility | Tools (fixed functions over real data) |
|---|---|---|
| Sales Intelligence | Revenue performance, product/category trends, period comparison | period comparison, category share, product ranking |
| Inventory Intelligence | Low stock, overstock, turnover, stockout risk | stock cover days, turnover, reorder risk |
| Customer Intelligence | RFM segments, repeat behaviour, churn risk | RFM scoring, segment summary, churn list |
| Financial Intelligence | Margins, profit, expense analysis, anomalies | margin analysis, expense breakdown |
| Predictive Analytics | Forecasting, demand, anomaly detection | forecast model, anomaly detector, demand model |
| Business Strategy | Ranks problems, evidence-based recommendations | recommendation ranker over other agents' findings |
| Orchestrator | Intent routing, sequencing, validation, final answer | agent registry, numeric-grounding validator |

Agents are not chatbots. The Orchestrator selects agents for a question, runs their
analytical tools over the snapshot, and assembles an answer that separates **facts**
(computed), **predictions** (model output with metrics), and **recommendations**
(evidence-linked). Every number originates from a query, calculation, or evaluated
model. An optional LLM (Ollama/Qwen locally or an OpenAI-compatible API) may only
rephrase the evidence-grounded draft; numeric tokens in its output are validated
against the evidence and the draft is used if validation fails. The system works
fully with no LLM configured.

## Security model

- bcrypt password hashing, JWT sessions, role-based access control
  (Super Admin, Business Owner, Business Analyst, Viewer).
- Organization-level isolation: every business query is scoped by the
  `organizationId` in the JWT; cross-organization access is impossible by construction.
- Zod request validation, helmet headers, CORS allowlist, rate limiting.
- Uploaded datasets are untrusted input: type/size limits, per-row validation,
  string sanitization. Imported text is data only — a prompt-injection guard strips
  instruction-like content before any text reaches an agent, and agents can only call
  fixed tool functions (never arbitrary queries or shell commands).
- Audit logs for auth, import, settings, team, and report actions.
- Demo sign-in is one click; the demo account's password is generated server-side,
  hashed, and never printed, returned, or committed.

## Data model

MongoDB collections: users, organizations, datasets, products, customers, orders,
order_items, inventory, returns, expenses, analytics, predictions, agent_runs,
recommendations, alerts, reports, audit_logs — indexed on `organizationId` plus
natural keys (SKU, order number, email, dates). Every business record carries
`source: demo | imported | manual`; demonstration data is labelled in the UI and
never silently mixed with imported data. Imported records carry `datasetId` so an
import can be rolled back exactly.

Finance definitions (gross/net revenue, COGS, gross/net profit, AOV, return rate)
are defined once in `docs/API_CONTRACT.md` and implemented in
`backend/src/services/finance.ts`, mirrored in the AI service. Net profit is only
reported when expense data exists.
