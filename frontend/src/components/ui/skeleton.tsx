import { cn } from '../../lib/utils';
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded bg-[#E8EBE8] dark:bg-white/10', className)} />;
}
export function PageSkeleton() {
  return (
    <div className="space-y-4" aria-label="Loading">
      <Skeleton className="h-6 w-56" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>
      <Skeleton className="h-64" /><Skeleton className="h-40" />
    </div>
  );
}
