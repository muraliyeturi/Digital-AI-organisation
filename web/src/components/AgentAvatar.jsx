import { cn } from '@/lib/utils';

const AGENT_KEYS = ['ceo', 'lead', 'architect', 'ux', 'frontend', 'backend', 'qa', 'security', 'finance', 'support'];
const STATUS = { busy: 'bg-emerald-500 animate-pulse', paused: 'bg-rose-500', idle: 'bg-slate-300' };

/** Illustrated, human-looking agent avatar (static SVGs from scripts/gen-avatars.mjs). */
export default function AgentAvatar({ agent, size = 40, status, className }) {
  const known = AGENT_KEYS.includes(agent);
  return (
    <span className={cn('relative inline-block shrink-0', className)} style={{ width: size, height: size }}>
      {known ? <img src={`/avatars/${agent}.svg`} alt="" className="h-full w-full rounded-full ring-2 ring-white" loading="lazy" />
        : <span className="grid h-full w-full place-items-center rounded-full bg-slate-200 text-xs font-semibold text-slate-600">{String(agent || '?')[0].toUpperCase()}</span>}
      {status && <span className={cn('absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-white', STATUS[status])} />}
    </span>
  );
}
