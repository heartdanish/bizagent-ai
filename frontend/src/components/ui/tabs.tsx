import { cn } from '../../lib/utils';
export function Tabs({ tabs, value, onChange }: { tabs: { value: string; label: string }[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1 border-b">
      {tabs.map((t) => (
        <button key={t.value} onClick={() => onChange(t.value)}
          className={cn('px-3 py-2 text-sm -mb-px border-b-2', value === t.value ? 'border-[#0F766E] text-[#0F766E] font-medium' : 'border-transparent text-[#66706A] hover:text-[#1C2321] dark:hover:text-white')}>
          {t.label}
        </button>
      ))}
    </div>
  );
}
