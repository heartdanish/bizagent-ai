# BizAgent AI — Research Experiment Plan

Research question: does coordinated multi-agent analysis produce more accurate,
better-grounded business answers than a traditional dashboard or a single-agent
assistant, and at what cost in latency and reliability?

No superiority is claimed in advance. This plan defines how the team will measure it.

## Conditions compared

1. **Dashboard baseline** — analyst answers using only the analytics pages
   (overview, sales, product, customer, financial) and a stopwatch.
2. **Single-agent** — one generalist agent with access to all analytical tools,
   no orchestration or strategy ranking.
3. **Multi-agent (BizAgent)** — orchestrator + specialized agents + strategy ranker,
   as implemented in `ai-service/`.

## Task set

24 business questions across the 12 objective questions in the project spec
(top products, declining sales cause, return rates, margin, stockouts, churn,
valuable customers, forecast, decisions, financial impact, attention areas),
each instantiated on two datasets: the labelled demonstration dataset and one
imported real dataset (e.g. a public e-commerce dataset), with ground-truth
answers computed directly from the data by script before any condition runs.

## Metrics

| Metric | Definition | Instrument |
|---|---|---|
| Numerical accuracy | % of numeric claims matching ground truth within 0.5% | claim extraction + checker script |
| Answer correctness | rubric score 0–2 per question, two independent raters | scoring sheet, Cohen's kappa reported |
| Recommendation relevance | rubric 0–2 (evidence cited, action feasible, priority sane) | scoring sheet |
| Forecasting error | MAE / RMSE / MAPE on held-out last 30 days | `ai-service` evaluation endpoint |
| Response latency | seconds from question to complete answer | agent_runs durationMs |
| Token / API cost | tokens per answer when an LLM is enabled; 0 in template mode | provider usage log |
| Agent reliability | % of runs completing without error or grounding-validation fallback | agent_runs status |

## Protocol

- Same questions, same datasets, same ground truth for all three conditions.
- Order counterbalanced across raters; raters blind to condition where feasible.
- Report means with 95% confidence intervals; paired comparisons per question
  (Wilcoxon signed-rank for rubric scores, paired t or bootstrap for accuracy).
- Publish failures: questions where multi-agent grounding validation rejected an
  LLM rephrase, routing chose the wrong agents, or forecasts missed badly.

## Threats to validity (state in the paper)

- Demonstration data is synthetic; conclusions need the imported real dataset too.
- Proxy churn labels (recency-derived) limit churn-model claims until labelled
  churn data is available.
- Single organization, single sector; generalization is future work.
