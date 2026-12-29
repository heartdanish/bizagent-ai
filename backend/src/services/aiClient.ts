import { env } from '../config/env';
import { ApiError } from '../utils/errors';
/** Calls ai-service; on any failure throws 503 AI_SERVICE_UNAVAILABLE — never fabricates an answer. */
export async function callAiService(path: string, body: unknown): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), env.aiTimeoutMs);
  try {
    const res = await fetch(`${env.aiServiceUrl}${path}`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body), signal: controller.signal,
    });
    if (!res.ok) throw new ApiError(503, 'AI_SERVICE_UNAVAILABLE', `AI service returned ${res.status}`);
    return await res.json();
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(503, 'AI_SERVICE_UNAVAILABLE', 'AI service is unreachable. Start the ai-service and retry.');
  } finally { clearTimeout(timer); }
}
export const AGENTS = [
  { name: 'Sales Agent', responsibility: 'Revenue, orders, channels and sales trends', tools: ['sales analytics', 'revenue trend'] },
  { name: 'Inventory Agent', responsibility: 'Stock levels, low stock and overstock', tools: ['inventory analytics'] },
  { name: 'Customer Agent', responsibility: 'Segments, RFM and churn risk', tools: ['RFM', 'churn model'] },
  { name: 'Financial Agent', responsibility: 'Margins, expenses and profit', tools: ['financial analytics'] },
  { name: 'Predictive Agent', responsibility: 'Forecasts, anomalies and demand', tools: ['forecast model', 'anomaly detection'] },
  { name: 'Strategy Agent', responsibility: 'Evidence-based recommendations', tools: ['recommendation engine'] },
  { name: 'Orchestrator', responsibility: 'Routes questions to agents and merges evidence-grounded answers', tools: ['agent routing'] },
];
