import { TeamNeeds } from '@/features/calendar/TeamNeeds';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, Empty, PageHeader } from '@/components/ui/Card';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
import { Input } from '@/components/ui/Field';
import { Stat, StatGrid } from '@/components/ui/Stat';
import { ChevronDownIcon } from '@/components/ui/icons';
import { useToast } from '@/components/ui/Toast';
import { RoleTag } from '@/components/RoleTag';
import { addDays, dayName, monthName, setupAt, today, weekday } from '@/lib/dates';
import { ROLES } from '@/lib/roles';
import { memberToken } from '@/lib/storage';
import { useLeaderData } from '../LeaderContext';
import { DayMarks, MonthSelect, SlotRow, SlotSelect } from '../components/common';

/** Build, post and adjust each month's schedule. */
export function SchedulePage() {
  const { data, sel, month, isAdmin, act, setMonth } = useLeaderData();
  const toast = useToast();
  const [newMonth, setNewMonth] = useState('');
  const mo = data.months[month];
  if (!mo) return <Card><Empty>No months yet.</Empty></Card>;

  const now = today();
  const me = memberToken.personId();
  let yes = 0, no = 0, wait = 0, open = 0;
  const issues: { date: string; role: string; id: string; note?: string; wrong?: boolean }[] = [];
  for (const s of mo.services) for (const r of ROLES) {
    if (!(r in s.slots) || s.date < now) continue;
    const id = s.slots[r], a = sel.answerOf(id, s.date, r);
    if (!id) open++; else if (!a) wait++; else if (a.a === 'yes') yes++; else no++;
    if (!id || a?.a === 'no') issues.push({ date: s.date, role: r, id, note: a?.note });
    else if (sel.wrongDay(id, s.date, r)) issues.push({ date: s.date, role: r, id, note: a?.note, wrong: true });
  }
  const slotCell = (s: (typeof mo.services)[number], r: string) => (isAdmin ? <SlotSelect service={s} role={r} /> : <span className="text-sm">{sel.nameOf(s.slots[r]) || 'Open'}</span>);
  const swaps = data.swaps.filter((s) => s.date >= now).slice(0, 12);

  const share = async () => {
    const t = `The team schedule for ${monthName(month)} is up. Open ${location.origin}, sign in with your email, and tell us if you can serve each date.`;
    try { await navigator.clipboard.writeText(t); toast('Copied.'); } catch { toast(t); }
  };
  const create = () => {
    if (!newMonth) return toast('Pick a month first.');
    act({ action: 'createMonth', month: newMonth }, `${monthName(newMonth)} is filled in. Review it, then post it.`).then((ok) => ok && setMonth(newMonth));
  };

  return (
    <>
      <PageHeader title="Schedule" description="Post a month, see who replied, and change any slot." />
      <TeamNeeds team="production" />
      <Card>
        <div className="flex flex-wrap items-center gap-3">
          <MonthSelect live className="max-w-xs flex-1" />
          <Badge tone={mo.live ? 'g' : 'y'} dot>{mo.live ? 'Live' : 'Not posted'}</Badge>
        </div>
        {isAdmin && (
          <div className="mt-5 grid gap-4 border-t border-gray-100 pt-5 dark:border-white/5">
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" onClick={() => act({ action: 'setLive', month, live: !mo.live }, mo.live ? 'Taken down.' : `${monthName(month)} is live.`)}>{mo.live ? 'Take this month down' : 'Post this month'}</Button>
              {mo.live && <Button onClick={share}>Copy message for volunteers</Button>}
              <Button onClick={() => act({ action: 'fillOpen', month }, 'Filled every open slot it could. Anything still open has nobody free.')}>Fill open slots</Button>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <label className="grid flex-1 gap-1.5 text-sm font-medium text-gray-900 dark:text-white">Add a new month<Input type="month" value={newMonth} onChange={(e) => setNewMonth(e.target.value)} /></label>
              <Button onClick={create}>Create and fill</Button>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400">Create and fill only schedules people on the days they picked. If nobody who picked that day is free, it uses someone else in that role and flags them as Not their day. Fill open slots does the same for open slots in the month shown.</p>
          </div>
        )}
      </Card>

      <StatGrid>
        <Stat label="Serving" value={yes} />
        <Stat label="Can’t serve" value={no} />
        <Stat label="No reply" value={wait} />
        <Stat label="Open" value={open} />
      </StatGrid>

      {issues.length > 0 && (
        <Card title="Needs a replacement" description="Upcoming slots that are open, declined, or on a day the person didn’t pick." aside={isAdmin && mo.live ? <ConfirmButton size="sm" onConfirm={() => act({ action: 'autoFill', month }, 'Reassigned everyone it could.')}>Reassign automatically</ConfirmButton> : null}>
          <div className="divide-y divide-gray-100 dark:divide-white/5">
            {issues.map((x) => {
              const s = mo.services.find((v) => v.date === x.date)!;
              return (
                <div key={x.date + x.role} className="grid gap-2 py-3 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_16rem] sm:items-center">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2"><RoleTag role={x.role} /><span className="text-sm font-medium text-gray-900 dark:text-white">{dayName(x.date)}</span></div>
                    <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{!x.id ? 'Nobody scheduled' : x.wrong ? `${sel.nameOf(x.id)} didn’t pick ${weekday(x.date)}s` : `${sel.nameOf(x.id)} can’t serve`}</p>
                    {x.note && <p className="mt-1 text-sm text-gray-700 italic dark:text-gray-300">“{x.note}”</p>}
                  </div>
                  {slotCell(s, x.role)}
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {swaps.length > 0 && (
        <Card title="Automatic swaps" description="Who the site moved after someone couldn’t serve. Change any of these in the lineup below.">
          <ul className="divide-y divide-gray-100 dark:divide-white/5">
            {swaps.map((s, i) => (
              <li key={i} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
                <RoleTag role={s.role} />
                <span className="text-gray-600 dark:text-gray-300">{dayName(s.date)} · {sel.nameOf(s.from) || 'Former volunteer'} → {s.to ? sel.nameOf(s.to) : <span className="font-medium text-rose-600">Nobody available</span>}{s.lastResort ? ' · last resort, not their usual day' : ''}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="Lineup" description={isAdmin ? 'Change a name and only that slot changes.' : undefined}>
        <div className="divide-y divide-gray-100 dark:divide-white/5">
          {mo.services.map((s) => {
            const upcoming = s.date >= now;
            const roles = ROLES.filter((r) => r in s.slots);
            const unsure = roles.some((r) => sel.slotStatus(s, r).tone !== 'g' && sel.slotStatus(s, r).tone !== 'y');
            const marks = upcoming ? sel.dayMarks(s.date) : { ok: [], cant: [] };
            return (
              <details key={s.date} className="group py-3 first:pt-0" open={upcoming && s.date <= addDays(now, 10)}>
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 [&::-webkit-details-marker]:hidden">
                  <span className="font-semibold text-gray-900 dark:text-white">{dayName(s.date)}</span>
                  <span className="text-sm text-gray-500 dark:text-gray-400">Setup {setupAt(s.date)}</span>
                  {marks.ok.length > 0 && <Badge tone="g">{marks.ok.length} available</Badge>}
                  {marks.cant.length > 0 && <Badge tone="r">{marks.cant.length} can’t</Badge>}
                  {upcoming && unsure && <Badge tone="o" dot>Needs attention</Badge>}
                  <ChevronDownIcon className="ml-auto size-4 text-gray-400 transition group-open:rotate-180" />
                </summary>
                <div className="mt-3 grid gap-1.5">
                  {roles.map((r) => {
                    const st = sel.slotStatus(s, r);
                    return (
                      <SlotRow key={r} role={r} highlight={!!me && s.slots[r] === me} status={<Badge tone={st.tone} dot>{st.label}</Badge>}>
                        {slotCell(s, r)}
                      </SlotRow>
                    );
                  })}
                </div>
                {upcoming && <DayMarks date={s.date} />}
              </details>
            );
          })}
        </div>
      </Card>
    </>
  );
}
