import { forwardRef, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { cn } from '../../lib/utils';
const cls = 'w-full h-9 rounded-md border bg-white px-2.5 text-sm placeholder:text-[#8A948F] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/40 focus:border-[#0F766E] disabled:opacity-50 dark:bg-[#1B201F]';
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => (
  <input ref={ref} className={cn(cls, className)} {...p} />
));
Input.displayName = 'Input';
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => (
  <textarea ref={ref} className={cn(cls, 'h-auto py-2', className)} {...p} />
));
Textarea.displayName = 'Textarea';
export function Label({ children, htmlFor }: { children: React.ReactNode; htmlFor?: string }) {
  return <label htmlFor={htmlFor} className="block text-[13px] font-medium mb-1">{children}</label>;
}
export function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-[12px] text-[#B42318] mt-1">{message}</p> : null;
}
