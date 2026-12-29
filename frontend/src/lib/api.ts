export const API_URL = (import.meta.env.VITE_API_URL as string | undefined) || 'http://localhost:5000/api/v1';
export const TOKEN_KEY = 'bizagent_token';
export class ApiError extends Error { code: string; status: number;
  constructor(message: string, code = 'ERROR', status = 0) { super(message); this.code = code; this.status = status; } }

function headers(json = true): HeadersInit {
  const h: Record<string, string> = {};
  if (json) h['Content-Type'] = 'application/json';
  const t = localStorage.getItem(TOKEN_KEY);
  if (t) h.Authorization = `Bearer ${t}`;
  return h;
}
async function parseError(res: Response): Promise<never> {
  let msg = `Request failed (${res.status})`; let code = 'ERROR';
  try { const b = await res.json(); msg = b?.error?.message || b?.message || msg; code = b?.error?.code || code; } catch { /* keep */ }
  if (res.status === 401) { localStorage.removeItem(TOKEN_KEY); }
  throw new ApiError(msg, code, res.status);
}
export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; params?: Record<string, string | undefined> } = {}): Promise<T> {
  const qs = opts.params ? '?' + new URLSearchParams(Object.entries(opts.params).filter(([, v]) => v) as [string, string][]).toString() : '';
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}${qs}`, { method: opts.method || 'GET', headers: headers(), body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined });
  } catch { throw new ApiError('Cannot reach the BizAgent backend. Check that it is running and VITE_API_URL is correct.', 'NETWORK_ERROR', 0); }
  if (!res.ok) return parseError(res);
  if (res.status === 204) return undefined as T;
  return res.json();
}
export async function apiForm<T = any>(path: string, form: FormData): Promise<T> {
  let res: Response;
  try { res = await fetch(`${API_URL}${path}`, { method: 'POST', headers: headers(false), body: form }); }
  catch { throw new ApiError('Cannot reach the BizAgent backend.', 'NETWORK_ERROR', 0); }
  if (!res.ok) return parseError(res);
  return res.json();
}
export async function apiDownload(path: string, opts: { method?: string; body?: unknown; filename: string }): Promise<void> {
  let res: Response;
  try { res = await fetch(`${API_URL}${path}`, { method: opts.method || 'GET', headers: headers(), body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined }); }
  catch { throw new ApiError('Cannot reach the BizAgent backend.', 'NETWORK_ERROR', 0); }
  if (!res.ok) return parseError(res);
  const blob = await res.blob();
  const cd = res.headers.get('content-disposition') || '';
  const m = cd.match(/filename="?([^";]+)"?/);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = m?.[1] || opts.filename; a.click();
  URL.revokeObjectURL(url);
}
export const rangeParams = (r: { from: string; to: string }) => ({ from: r.from || undefined, to: r.to || undefined });
