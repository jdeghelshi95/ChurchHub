import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Card, Empty, PageHeader } from '@/components/ui/Card';
import { Select } from '@/components/ui/Field';
import { GroupTag } from '@/components/RoleTag';
import { dayName, today, weekday } from '@/lib/dates';
import { GROUPS, groupOf } from '@/lib/roles';
import type { Person } from '@/lib/types';
import { useLeaderData } from '../LeaderContext';
import { MonthSelect, PersonChip } from '../components/common';

/** Who can serve each date, who is off, and who offered extra days. */
export function AvailabilityPage() {
  const { data, sel, month } = useLeaderData();
  const now = today();
  const up = (data.months[month]?.services || []).filter((s) => s.date >= now);
  const [picked, setPicked] = useState('');
  const s = up.find((x) => x.date === picked) || up[0];

  const byDate = (source: Record<string, Record<string, 1>>) => {
    const out: Record<string, Person[]> = {};
    for (const p of data.people) for (const d of Object.keys(source?.[p.id] || {})) if (d >= now) (out[d] ||= []).push(p);
    return out;
  };
  const off = byDate(data.off), extra = byDate(data.on);
  const groups = s ? GROUPS.filter((g) => Object.keys(s.slots).some((r) => groupOf(r) === g)) : [];
  const serving = s ? Object.values(s.slots) : [];

  return (
    <>
      <PageHeader title="Availability" description="Who can serve each date, who is off, and who offered extra days." />
      <Card title="Who can serve" description="A green name picked that weekday or offered the date. A red name marked it can’t serve. A filled green name is already scheduled that day.">
        <div className="mb-4 grid gap-2 sm:grid-cols-2">
          <MonthSelect />
          <Select aria-label="Service date" value={s?.date || ''} onChange={(e) => setPicked(e.target.value)}>
            {up.map((x) => <option key={x.date} value={x.date}>{dayName(x.date)}</option>)}
          </Select>
        </div>
        {!s ? <Empty>No upcoming services in this month.</Empty> : (
          <div className="divide-y divide-gray-100 dark:divide-white/5">
            {groups.map((g) => {
              const ps = data.people.filter((p) => p.roles[g]);
              const no = ps.filter((p) => sel.saidNo(p.id, s.date));
              const ok = ps.filter((p) => !no.includes(p) && sel.picked(p, g, s.date));
              const rest = ps.length - no.length - ok.length;
              return (
                <div key={g} className="grid gap-2 py-3 first:pt-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <GroupTag group={g} />
                    <span className="text-xs text-gray-500">{ok.length} available · {no.length} can’t{rest ? ` · ${rest} didn’t pick ${weekday(s.date)}s` : ''}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ok.map((p) => <PersonChip key={p.id} person={p} tone={serving.includes(p.id) ? 'b' : 'g'} suffix={sel.offered(p.id, s.date) ? ' (offered)' : ''} />)}
                    {no.map((p) => <PersonChip key={p.id} person={p} tone="r" />)}
                    {!ok.length && !no.length && <span className="text-xs text-gray-500">Nobody picked this day.</span>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
      <DateList title="Who’s off" description="Every upcoming date someone marked can’t serve, set by them or by an admin. Create and fill skips them, and they are never picked for a swap." dates={off} tone="r" word="off" empty="Nobody has marked a day off yet." />
      <DateList title="Extra days offered" description="Days outside someone’s usual schedule that they offered to serve. They count as available for swaps and Create and fill." dates={extra} tone="g" word="offered" empty="Nobody has offered an extra day yet." />
    </>
  );
}

function DateList({ title, description, dates, tone, word, empty }: { title: string; description: string; dates: Record<string, Person[]>; tone: 'r' | 'g'; word: string; empty: string }) {
  const keys = Object.keys(dates).sort();
  return (
    <Card title={title} description={description}>
      <div className="divide-y divide-gray-100 dark:divide-white/5">
        {keys.map((d) => (
          <div key={d} className="grid gap-2 py-3 first:pt-0">
            <div className="flex items-center justify-between gap-2"><span className="font-medium text-gray-900 dark:text-white">{dayName(d)}</span><Badge tone={tone} dot>{dates[d].length} {word}</Badge></div>
            <div className="flex flex-wrap gap-1.5">{dates[d].map((p) => <PersonChip key={p.id} person={p} tone={tone} />)}</div>
          </div>
        ))}
        {!keys.length && <Empty>{empty}</Empty>}
      </div>
    </Card>
  );
}
