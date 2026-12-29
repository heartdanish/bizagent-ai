import { useState } from 'react';
export interface Range { from: string; to: string }
export function useRange() { return useState<Range>({ from: '', to: '' }); }
export const presetRange = (days: number): Range => {
  const to = new Date(); const from = new Date(); from.setDate(to.getDate() - days + 1);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  return { from: iso(from), to: iso(to) };
};
