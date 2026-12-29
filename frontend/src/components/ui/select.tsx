import { forwardRef, type SelectHTMLAttributes } from 'react';
import { cn } from '../../lib/utils';
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(({ className, children, ...p }, ref) => (
  <select ref={ref} className={cn('h-9 rounded-md border bg-white px-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F766E]/40 disabled:opacity-50 dark:bg-[#1B201F]', className)} {...p}>{children}</select>
));
Select.displayName = 'Select';
