import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { cn } from '../../lib/utils';
export function Alert({ tone = 'info', title, children, className }: { tone?: 'info' | 'error' | 'success' | 'warning'; title?: string; children?: React.ReactNode; className?: string }) {
  const styles = {
    info: 'border-[#C9DDD9] bg-[#EFF6F4] text-[#134E4A]',
    error: 'border-[#F0C6C2] bg-[#FDF1F0] text-[#7A271A]',
    success: 'border-[#BFE0C9] bg-[#EEF7F0] text-[#14532D]',
    warning: 'border-[#F0DCB4] bg-[#FEF8EC] text-[#7A4A08]',
  }[tone];
  const Icon = tone === 'success' ? CheckCircle2 : tone === 'info' ? Info : AlertTriangle;
  return (
    <div className={cn('flex gap-2 rounded-md border px-3 py-2.5 text-sm dark:bg-transparent', styles, className)} role="alert">
      <Icon size={16} className="mt-0.5 shrink-0" />
      <div>{title && <p className="font-medium">{title}</p>}{children && <div className="text-[13px]">{children}</div>}</div>
    </div>
  );
}
