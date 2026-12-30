# BizAgent AI — Internal API Contract (shared by frontend, backend, ai-service)

Base: backend `/api/v1`. All responses JSON unless file download. Errors: `{ error: { code, message, details? } }`.
Auth: `Authorization: Bearer <JWT>`. Roles: `super_admin | business_owner | business_analyst | viewer`.
Every business record carries `organizationId` and `source: "demo" | "imported" | "manual"`; demo data is labelled and never mixed silently (overview returns `dataSource` summary).

## Finance definitions (single source of truth, backend/src/services/finance.ts + ai-service mirror)
- Gross revenue = sum(order_items.lineTotal) for orders with status `completed`.
- Discounts = sum(orders.discount) for completed orders.
- Returns value = sum(returns.amount) for returns with status `completed`.
- Net revenue = gross - discounts - returns value.
- COGS = sum(order_items.quantity * unitCost) for completed orders - sum(returned qty * product cost) for completed returns.
- Gross profit = net revenue - COGS. Gross margin % = gross profit / net revenue * 100.
- Net profit = gross profit - expenses, ONLY when expense records exist in period; otherwise null with note.
- AOV = net revenue / completed orders. Return rate = completed returns count / completed orders * 100.

## Endpoints
Auth: POST /auth/register {name,email,password,organizationName}; POST /auth/login {email,password};
POST /auth/demo {} (one-click demo sign-in; server creates demo org/user internally, no password ever returned/printed);
POST /auth/forgot-password {email}; POST /auth/reset-password {token,password}; GET /auth/me; POST /auth/logout.
All auth success: { token, user:{id,name,email,role,organizationId}, organization:{id,name} } (me: {user,organization}).

Analytics (query: from,to ISO dates optional):
GET /analytics/overview -> { period, kpis:{grossRevenue,netRevenue,totalOrders,totalCustomers,totalProducts,grossProfit,grossMarginPct,netProfit,aov,returnRate,inventoryUnits,lowStockCount}, previous:{...same kpis}, deltasPct:{...}, revenueTrend:[{date,revenue,orders}], salesByCategory:[{category,revenue,units}], topProducts:[...], lowProducts:[...], recentOrders:[...], alerts:[...], health:{score,summary,factors:[{label,status,detail}]}, dataSource:{demoRecords,importedRecords,label} }
GET /analytics/sales -> { period, totals, daily:[{date,revenue,orders}], weekly, monthly, byCategory, byChannel, byCity, returns:{count,amount,rate,byReason}, comparison:{current,previous,deltaPct} }
GET /analytics/products -> { products:[{id,sku,name,category,price,cost,stock,unitsSold,revenue,profit,returnRate,status}], summary:{bestSellers,slowMoving,lossMaking,highReturns,attention} } (arrays of product rows)
GET /analytics/customers -> { summary:{total,repeatCustomers,repeatRate,avgFrequency,avgLifetimeValue}, segments:[{segment,count,revenue}], rfm:[{customerId,name,recencyDays,frequency,monetary,rScore,fScore,mScore,segment,churnRisk}], churnRisk:[...top], retention:[{month,activeCustomers,repeatCustomers}] }
GET /analytics/financial -> { period, revenue:{gross,discounts,returns,net}, cogs, grossProfit, grossMarginPct, expenses:{total,byCategory:[{category,amount}]}, netProfit (null if no expenses), netMarginPct, trend:[{date,revenue,grossProfit,expenses}], comparison }

Datasets:
GET /datasets -> { datasets:[{id,type,fileName,rowCount,importedCount,duplicateCount,errorCount,qualityScore,source,status,createdAt}] }
POST /datasets/preview (multipart: file, type) -> { type, columns:[], sampleRows:[{}], rowCount, missingByColumn:{}, duplicateRows, quality:{score,explanation:[string]}, suggestedMapping:{internalField: columnName} }
POST /datasets/import (multipart: file, type, mapping JSON string) -> { dataset, imported, duplicatesSkipped, errors:[{row,message}] }
DELETE /datasets/:id -> rollback: removes records created by that import. GET /datasets/:id/download -> CSV of imported records.
Dataset types: sales(orders), products, customers, orders, inventory, returns, expenses.
Internal fields per type documented in backend/src/services/importSchemas.ts and mirrored in frontend mapping UI.

Assistant / agents:
POST /assistant/query {question} -> { answer, facts:[string], predictions:[string], recommendations:[string], agentsUsed:[string], evidence:{...}, charts:[{type,title,data}], period, assumptions:[string], runId }
  Backend builds an org-scoped data snapshot and calls ai-service POST /agents/orchestrate; records agent_runs from the response; if ai-service unreachable -> 503 {error:{code:"AI_SERVICE_UNAVAILABLE"}} (never fake an answer).
GET /agents/runs -> { runs:[{id,agent,task,status,durationMs,inputSummary,outputSummary,error,createdAt}] }
GET /agents -> { agents:[{name,responsibility,tools:[]}] }

Predictions:
POST /predictions/forecast {horizonDays} -> ai-service result { model, version, metrics:{mae,rmse,mape}, history:[{date,revenue}], forecast:[{date,predicted,lower,upper}], note }
POST /predictions/churn {} -> { model, metrics:{precision,recall,f1,rocAuc}, atRisk:[{customerId,name,probability}] }
POST /predictions/anomalies {} -> { anomalies:[{date,revenue,score,reason}] }
GET /predictions -> history list.

Recommendations: GET /recommendations; POST /recommendations/generate; PATCH /recommendations/:id {status}
  Item: {id,title,problem,evidence:[string],action,expectedImpact,priority,confidence,metrics:{},status,createdAt}
Alerts: GET /alerts; POST /alerts/evaluate; PATCH /alerts/:id {status}; GET /alerts/thresholds; PUT /alerts/thresholds {revenueDeclinePct,lowStockUnits,returnRatePct,churnRiskPct}
Reports: GET /reports; POST /reports {type,format,from,to} -> file download (pdf|csv|xlsx), also records report row.
Team: GET /team; POST /team {name,email,role,password?} (owner/admin only; if no password, server generates one-time invite token, never returned in plain list); PATCH /team/:id {role}; DELETE /team/:id.
Settings: GET /settings; PUT /settings {organizationName,industry,currency,ai:{provider,model}}; GET /audit-logs.
Health: GET /health -> {status:"ok",version}.

## ai-service (FastAPI, default :8000)
GET /health; GET /agents; POST /agents/orchestrate {question, snapshot} -> as assistant response + runs:[{agent,task,status,durationMs,inputSummary,outputSummary,error}]
POST /ml/forecast {daily:[{date,revenue}], horizonDays}; POST /ml/churn {customers:[features]}; POST /ml/anomalies {daily}; POST /ml/demand {products:[{sku,unitsSold,stock,trendPct}]}
Snapshot shape: { period, kpis, previousKpis, revenueTrend, salesByCategory, products, customers:{summary,segments,churnRisk}, financial, inventory:{lowStock,overstock}, returns }
Numbers in agent output MUST come from snapshot/tool calculations only. Optional LLM (env LLM_PROVIDER=ollama|openrouter|openai-compatible, LLM_BASE_URL, LLM_MODEL, LLM_API_KEY) may only rephrase the evidence-grounded draft; numeric tokens are validated against evidence and the draft is used if validation fails.
