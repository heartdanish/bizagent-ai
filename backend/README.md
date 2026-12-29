# BizAgent AI — Backend

Node + Express + TypeScript + Mongoose API implementing `../docs/API_CONTRACT.md` exactly
(finance definitions, endpoints, response shapes). Base path `/api/v1`, Swagger UI at `/api/docs`,
health at `/api/v1/health`.

## Run
```bash
cp .env.example .env   # set MONGODB_URI and a long random JWT_SECRET
npm install
npm run dev            # tsx watch (development)
npm run build && npm start
npm run seed           # requires MONGODB_URI; creates/reuses demo org + labelled demo data
```
One-click demo: `POST /api/v1/auth/demo` creates/reuses the demo org, seeds demo data if empty,
and returns a JWT. The internal demo password is random, hashed, and never printed/returned/logged.

## Test / checks
```bash
npm test          # vitest: finance reconciliation on generated demo data, import, RBAC/auth,
                  # integration (org isolation, demo, reports, 503) on mongodb-memory-server
npm run typecheck # tsc --noEmit
npm run lint
```

## Layout
- `src/config` env + DB connection
- `src/models` Mongoose models (17 collections; every business collection has indexed
  `organizationId`, `source: demo|imported|manual`, `datasetId` for import rollback)
- `src/middleware` auth (JWT), rbac, error, validate (zod), audit
- `src/services` finance (single source of truth), analytics, import (+ importSchemas),
  seed (`generateDemoData()`, mulberry32 seed 42), alerts, recommendations, reports, aiClient
- `src/routes` auth, analytics, datasets, assistant/agents/predictions, insights
  (recommendations/alerts/reports), team/settings/audit-logs
- `src/docs/openapi.ts` hand-written OpenAPI spec served at `/api/docs`

## Notes
- Org isolation: `organizationId` comes only from the JWT and is applied to every query.
- Roles: `super_admin`, `business_owner`, `business_analyst`, `viewer` (read-only;
  analyst cannot manage team/settings).
- Net profit is `null` (with a note) when no expense records exist in the period.
- Assistant/predictions proxy the ai-service (`AI_SERVICE_URL`); unreachable ai-service
  returns `503 AI_SERVICE_UNAVAILABLE` — answers are never fabricated.
- Imported file content is untrusted data only: sanitized, formula-injection guarded,
  never executed and never treated as instructions.
- Password reset: hashed token with 1-hour expiry; email is sent only when SMTP env is set,
  otherwise the endpoint returns a generic message.
