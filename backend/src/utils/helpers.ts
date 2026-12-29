export const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;
export const pctChange = (cur: number, prev: number): number | null =>
  prev === 0 ? (cur === 0 ? 0 : null) : round2(((cur - prev) / Math.abs(prev)) * 100);
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Imported text is untrusted data only: strip control chars / formula-leading chars, cap length. Never executed, never treated as instructions. */
export function sanitizeString(v: unknown, max = 500): string {
  // eslint-disable-next-line no-control-regex
  let s = String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  if (/^[=+\-@|%]/.test(s)) s = `'${s}`; // spreadsheet formula-injection guard
  return s.slice(0, max);
}
export const isoDay = (d: Date): string => d.toISOString().slice(0, 10);
export function parsePeriod(fromQ?: string, toQ?: string): { from: Date; to: Date } {
  const to = toQ ? new Date(toQ) : new Date();
  const from = fromQ ? new Date(fromQ) : new Date(to.getTime() - 364 * 86400000);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) {
    throw new Error('Invalid from/to period');
  }
  // include whole end day when a bare date was supplied
  if (toQ && /^\d{4}-\d{2}-\d{2}$/.test(toQ)) to.setUTCHours(23, 59, 59, 999);
  return { from, to };
}
export const inPeriod = (d: Date | string, from: Date, to: Date): boolean => {
  const t = new Date(d).getTime(); return t >= from.getTime() && t <= to.getTime();
};
