import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '../../lib/utils';
type Variant = 'default' | 'outline' | 'ghost' | 'destructive' | 'secondary';
interface Props extends ButtonHTMLAttributes<HTMLButtonElement> { variant?: Variant; size?: 'sm' | 'default' }
const variants: Record<Variant, string> = {
  default: 'bg-[#0F766E] text-white hover:bg-[#115E59] disabled:opacity-50',
  outline: 'border bg-white hover:bg-[#F1F3F1] text-[#1C2321] dark:bg-transparent dark:text-inherit dark:hover:bg-white/5 disabled:opacity-50',
  ghost: 'hover:bg-[#EEF1EE] dark:hover:bg-white/5 disabled:opacity-50',
  destructive: 'bg-[#B42318] text-white hover:bg-[#912018] disabled:opacity-50',
  secondary: 'bg-[#E6F2F0] text-[#115E59] hover:bg-[#D7EAE6] disabled:opacity-50',
};
export const Button = forwardRef<HTMLButtonElement, Props>(({ variant = 'default', size = 'default', className, type = 'button', ...p }, ref) => (
  <button ref={ref} type={type} className={cn('inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-[#0F766E]/40', size === 'sm' ? 'h-8 px-2.5 text-[13px]' : 'h-9 px-3.5 text-sm', variants[variant], className)} {...p} />
));
Button.displayName = 'Button';
