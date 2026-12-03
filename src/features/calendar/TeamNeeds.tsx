import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Select } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/cn';
import { dayName } from '@/lib/dates';
import { clock } from '@/lib/strings';
import { memberToken } from '@/lib/storage';
import type { TeamNeed } from '@/lib/types';
import { memberApi } from '@/features/member/memberApi';

const NEED = {
  needed: { label: 'Needed', cls: 'bg-orange-100 text-orange-800 dark:bg-orange-400/20 dark:text-orange-200' },
  in_progress: { label: 'In progress', cls: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-400/20 dark:text-yellow-100' },
  filled: { label: 'Filled', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-200' },
} as const;

/** Dates that need a team, each with its status. A team's leader gets a menu to change it. */
export function NeedList({ needs, onSet }: { needs: TeamNeed[]; onSet?: (n: TeamNeed, status: string) => void }) {
  return (
    <ul className="divide-y divide-gray-100 dark:divide-white/5">
      {needs.map((n) => (
        <li key={n.key + n.team} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
          <span className="min-w-0 flex-1"><span className="font-medium text-gray-900 dark:text-white">Needed on {dayName(n.date)}</span><span className="block text-xs text-gray-500 dark:text-gray-400">{n.title}{n.start ? ` · ${clock(n.start)}` : ''} · {n.label}</span></span>
          {onSet && n.canSet ? (
            <Select className="w-36" aria-label={`${n.label} for ${dayName(n.date)}`} value={n.status} onChange={(e) => onSet(n, e.target.value)}>
              {Object.entries(NEED).map(([id, x]) => <option key={id} value={id}>{x.label}</option>)}
            </Select>
          ) : <span className={cn('rounded-full px-2.5 py-1 text-xs font-semibold', NEED[n.status].cls)}>{NEED[n.status].label}</span>}
        </li>
      ))}
    </ul>
  );
}

/** For a team's Schedule page: the dates the calendar says this team is needed. Hidden when there are none. */
export function TeamNeeds({ team }: { team: string }) {
  const toast = useToast();
  const token = memberToken.get();
  const [needs, setNeeds] = useState<TeamNeed[]>([]);
  useEffect(() => { if (token) memberApi.needs(token, team).then((r) => setNeeds(r.needs), () => {}); }, [token, team]);
  if (!token || !needs.length) return null;
  const set = async (n: TeamNeed, status: string) => { try { setNeeds((await memberApi.needSet(token, team, n.key, n.team, status)).needs); toast('Saved.'); } catch (e) { toast((e as Error).message); } };
  return <Card title="Your team is needed" description="Dates the church calendar asks for this team. You decide how many people serve; set the status as you fill it."><NeedList needs={needs} onSet={set} /></Card>;
}
