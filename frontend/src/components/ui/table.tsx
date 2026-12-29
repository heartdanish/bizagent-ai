import { cn } from '../../lib/utils';
export function Table({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className="overflow-x-auto"><table className={cn('w-full text-sm', className)}>{children}</table></div>;
}
export function THead({ children }: { children: React.ReactNode }) {
  return <thead className="border-b bg-[#F6F7F5] dark:bg-white/5"><tr>{children}</tr></thead>;
}
export function Th({ children, className, onClick }: { children?: React.ReactNode; className?: string; onClick?: () => void }) {
  return <th onClick={onClick} className={cn('text-left font-medium text-[12px] uppercase tracking-wide text-[#66706A] px-3 py-2 whitespace-nowrap', onClick && 'cursor-pointer select-none hover:text-[#1C2321]', className)}>{children}</th>;
}
export function Td({ children, className }: { children?: React.ReactNode; className?: string }) {
  return <td className={cn('px-3 py-2 align-top', className)}>{children}</td>;
}
export function Tr({ children, className }: { children: React.ReactNode; className?: string }) {
  return <tr className={cn('border-b last:border-0 hover:bg-[#F8F9F7] dark:hover:bg-white/5', className)}>{children}</tr>;
}
