# BizAgent AI

**An Intelligent Multi-Agent Generative AI-Based Business Intelligence and Decision Support System.**

BizAgent AI helps business owners, managers, and analysts understand performance from
structured data: it imports business datasets, computes analytics from the actual
records, runs machine-learning models with reported evaluation metrics, and answers
natural-language business questions through seven specialized, orchestrated AI agents.
Every number in every answer comes from a database query, a validated calculation, or
an evaluated model — never from an LLM's imagination.

## What it does

- **Executive overview** — revenue, orders, customers, products, gross profit, AOV,
  return rate, inventory status, previous-period comparison, business health summary.
- **Data workspace** — CSV / XLSX / JSON import with preview, column mapping,
  validation, duplicate detection, an explained data-quality score, import history,
  and one-click rollback. Demonstration data is clearly labelled and kept separate
  from imported data.
- **Sales, product, customer, financial intelligence** — trends, category/channel/city
  breakdowns, best/slow/loss-making products, RFM segmentation, churn risk, margins,
  expenses. Net profit is only shown when expense data exists.
- **Predictive analytics** — sales forecasting (train/test split, MAE/RMSE/MAPE,
  confidence interval), churn classification (precision/recall/F1/ROC-AUC), anomaly
  detection, demand prediction. Predictions are labelled estimates, never guarantees.
- **BizAgent Assistant** — ask "Why did revenue decrease?", "Which products will run
  out of stock?", "Forecast the next 30 days." The Orchestrator routes the question to
  the right agents (Sales, Inventory, Customer, Financial, Predictive, Strategy),
  runs their analytical tools over your data, and answers with facts, predictions,
  and recommendations kept separate, plus the evidence behind them.
- **Agent Operations** — real execution records: agent, task, status, duration,
  input/output summaries, errors.
- **Recommendations & alerts** — evidence-based actions ranked by priority with
  confidence, and threshold alerts (revenue decline, low stock, returns, churn).
- **Reports** — executive, sales, inventory, customer, financial, predictive, and
  complete BI reports exported as PDF, CSV, or Excel.
- **Administration** — team management with role-based access (Super Admin, Business
  Owner, Business Analyst, Viewer), organization settings, AI provider settings,
  audit logs. Organizations are fully isolated from each other.

## Architecture

Three layers, documented in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md); the shared
API contract is [docs/API_CONTRACT.md](docs/API_CONTRACT.md) and the research
experiment plan is [docs/RESEARCH_PLAN.md](docs/RESEARCH_PLAN.md).

| Layer | Folder | Stack |
|---|---|---|
| Presentation | `frontend/` | React, TypeScript, Vite, Tailwind, Recharts, TanStack Query |
| Application | `backend/` | Node, Express, TypeScript, Mongoose, JWT + RBAC, Swagger |
| Intelligence | `ai-service/` | Python, FastAPI, pandas, scikit-learn, custom agent orchestration |

The AI service works with **no LLM key**: agents produce evidence-grounded templated
explanations. Optionally set `LLM_PROVIDER=openrouter` (OpenRouter API),
`LLM_PROVIDER=ollama` (local Qwen) or an
OpenAI-compatible API in `ai-service/.env`; the LLM may only rephrase the grounded
draft, and its numbers are validated against the evidence before use.

## Quick start

Prerequisites: Node 20+, Python 3.11+, a MongoDB database (local or Atlas free tier).

```bash
# 1. Backend
cd backend && cp .env.example .env   # set MONGODB_URI and JWT_SECRET
npm install && npm run dev           # http://localhost:5000, docs at /api/docs

# 2. AI service
cd ../ai-service && python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --port 8000     # http://localhost:8000/health

# 3. Frontend
cd ../frontend && cp .env.example .env
npm install && npm run dev           # http://localhost:5173
```

Then open the frontend and click **Explore demo workspace** — one-click sign-in to a
labelled demonstration organization (1,200+ orders, 100+ products, 300+ customers of
internally consistent synthetic data), or register your own organization and import
your data. No demo password exists to type or share; the account is created
server-side.

Optional seed CLI: `cd backend && npm run seed` (uses `MONGODB_URI`).

## Tests

```bash
cd backend && npm test        # finance reconciliation, import validation, RBAC, auth
cd ai-service && . .venv/bin/activate && pytest
cd frontend && npm run build  # type-check + production build
```

## Environment variables

See `backend/.env.example`, `frontend/.env.example`, `ai-service/.env.example`.
Key ones: `MONGODB_URI`, `JWT_SECRET`, `AI_SERVICE_URL`, `VITE_API_URL`,
`LLM_PROVIDER` / `LLM_BASE_URL` / `LLM_MODEL` / `LLM_API_KEY` (optional).

## Deployment

- **Frontend** → Vercel or Netlify (`npm run build`, output `dist/`, set `VITE_API_URL`).
- **Backend** → Render or similar (`npm run build && npm start`, set `MONGODB_URI`,
  `JWT_SECRET`, `AI_SERVICE_URL`, `CORS_ORIGIN`).
- **AI service** → Render/Railway/a VM (`uvicorn app.main:app --host 0.0.0.0 --port $PORT`).
- **Database** → MongoDB Atlas; whitelist the backend's egress IPs.

## Honest limitations

- A live deployment needs your own MongoDB Atlas connection string and hosting
  accounts; nothing here phones home.
- LLM rephrasing needs Ollama running locally or an LLM API key; without either,
  answers use the grounded template explanations (same numbers, plainer prose).
- Churn labels are derived from recency when the dataset has no churn label; the
  model response says so explicitly.
- XGBoost/Prophet are optional accelerators with scikit-learn fallbacks.
