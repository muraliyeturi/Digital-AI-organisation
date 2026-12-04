import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export default function StageTracker({ stages, current, status }) {
  return (
    <ol className="grid grid-cols-3 gap-2 sm:grid-cols-9">
      {stages.map((s, i) => {
        const n = i + 1;
        const done = n < current || (n === current && status === 'closed');
        const active = n === current && !done;
        return (
          <li key={s} className="flex flex-col items-center gap-1 text-center">
            <span className={cn('grid h-8 w-8 place-items-center rounded-full text-xs font-semibold',
              done ? 'bg-emerald-500 text-white' : active ? 'bg-brand-600 text-white ring-4 ring-brand-100' : 'bg-slate-100 text-slate-400')}>
              {done ? <Check size={14} /> : n}
            </span>
            <span className={cn('text-[11px] leading-tight', active ? 'font-medium text-slate-900' : 'text-slate-500')}>{s}</span>
          </li>
        );
      })}
    </ol>
  );
}
