import { cn } from '../../lib/utils';
type Tone = 'default' | 'teal' | 'amber' | 'red' | 'grey' | 'green';
const tones: Record<Tone, string> = {
  default: 'bg-[#EEF1EE] text-[#3D4742] dark:bg-white/10 dark:text-inherit',
  teal: 'bg-[#E6F2F0] text-[#115E59]',
  amber: 'bg-[#FEF3E2] text-[#92580A]',
  red: 'bg-[#FDECEA] text-[#912018]',
  grey: 'bg-[#EEF1EE] text-[#66706A] dark:bg-white/10',
  green: 'bg-[#E7F4EA] text-[#1D6B35]',
};
export function Badge({ tone = 'default', className, children }: { tone?: Tone; className?: string; children: React.ReactNode }) {
  return <span className={cn('inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap', tones[tone], className)}>{children}</span>;
}
export function statusTone(s: unknown): Tone {
  const v = String(s || '').toLowerCase();
  if (['completed', 'success', 'active', 'resolved', 'healthy', 'good', 'accepted', 'done', 'imported'].includes(v)) return 'green';
  if (['failed', 'error', 'critical', 'high', 'loss', 'churn_risk', 'overdue'].includes(v)) return 'red';
  if (['pending', 'warning', 'medium', 'low_stock', 'attention', 'open', 'running'].includes(v)) return 'amber';
  if (['demo'].includes(v)) return 'amber';
  return 'default';
}
