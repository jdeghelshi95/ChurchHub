import { Link, useNavigate, useParams } from 'react-router';
import { Badge, TONE_DOT } from '@/components/ui/Badge';
import { Card, Empty, PageHeader } from '@/components/ui/Card';
import { Select } from '@/components/ui/Field';
import { Stat, StatGrid } from '@/components/ui/Stat';
import { GroupTag, RoleTag } from '@/components/RoleTag';
import { DAY_SHORT, dayName, monthName, today } from '@/lib/dates';
import { cn } from '@/lib/cn';
import type { Mark } from '@/lib/types';
import { useLeaderData } from '../LeaderContext';
import { MARKS } from '../selectors';

const ORDER: (Mark | '')[] = ['P', 'T', 'M', 'E', ''];

/** One volunteer's roles, attendance chart, and every date they were scheduled. */
export function ProfilePage() {
  const { data, sel } = useLeaderData();
  const { id } = useParams();
  const go = useNavigate();
  const p = sel.person(id || '') || data.people[0];
  if (!p) return <Card><Empty>No volunteers yet.</Empty></Card>;

  const now = today();
  const all = sel.historyOf(p.id);
  const past = all.filter((x) => x.date <= now && (x.s || x.date < now));
  const next = all.filter((x) => !past.includes(x)).reverse();
  const n: Record<Mark | '', number> = { P: 0, T: 0, M: 0, E: 0, '': 0 };
  for (const x of past) n[x.s]++;
  const served = n.P + n.T, counted = served + n.M;
  const byMonth: Record<string, Record<Mark | '', number>> = {};
  for (const x of past) (byMonth[x.date.slice(0, 7)] ||= { P: 0, T: 0, M: 0, E: 0, '': 0 })[x.s]++;
  const months = Object.keys(byMonth).sort();
  const tot = (m: string) => Object.values(byMonth[m]).reduce((a, b) => a + b, 0);
  const max = Math.max(1, ...months.map(tot));

  return (
    <>
      <PageHeader title={p.name} description="Their roles, how often they showed up, and every date they were scheduled." actions={<Link to={`/leader/volunteers/${p.id}`} className="rounded-xl px-3 py-2 text-sm font-semibold text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-white/5">Edit this volunteer</Link>} />
      <Card>
        <Select aria-label="Volunteer" value={p.id} onChange={(e) => go(`/leader/profiles/${e.target.value}`)}>
          {data.people.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </Select>
        <div className="mt-4 grid gap-2">
          {Object.entries(p.roles).map(([g, bits]) => (
            <div key={g} className="flex flex-wrap items-center gap-2"><GroupTag group={g} /><span className="text-sm text-gray-500">{DAY_SHORT.filter((_, i) => bits[i] === '1').join(', ') || 'No days picked'}</span></div>
          ))}
          {!Object.keys(p.roles).length && <Empty>No roles yet.</Empty>}
        </div>
      </Card>
      <StatGrid>
        <Stat label="Times served" value={served} />
        <Stat label="Missed" value={n.M} />
        <Stat label="Tardy" value={n.T} />
        <Stat label="Showed up" value={counted ? Math.round((served / counted) * 100) : null} suffix="%" />
      </StatGrid>
      <Card title="Attendance chart" description={months.length ? `Dates scheduled each month, split by how they went.${n.E ? ` ${n.E} excused.` : ''}${n[''] ? ` ${n['']} not marked yet.` : ''}` : undefined}>
        {months.length ? (
          <>
            <div className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">{ORDER.filter((k) => n[k]).map((k) => <span key={k} className="inline-flex items-center gap-1.5"><span className={cn('size-2.5 rounded-sm', TONE_DOT[MARKS[k].tone])} />{MARKS[k].label}</span>)}</div>
            <div className="grid gap-2">
              {months.map((m) => {
                const label = ORDER.filter((k) => byMonth[m][k]).map((k) => `${byMonth[m][k]} ${MARKS[k].label.toLowerCase()}`).join(', ');
                return (
                  <div key={m} className="grid grid-cols-[2.5rem_minmax(0,1fr)_2rem] items-center gap-2" title={`${monthName(m)}: ${label}`}>
                    <span className="text-xs text-gray-500">{monthName(m).slice(0, 3)}</span>
                    <div role="img" aria-label={`${monthName(m)}: ${label}`} className="flex h-5 gap-0.5" style={{ width: `${(tot(m) / max) * 100}%` }}>
                      {ORDER.filter((k) => byMonth[m][k]).map((k) => <span key={k} className={cn('min-w-1.5 rounded', TONE_DOT[MARKS[k].tone])} style={{ flex: `${byMonth[m][k]} 0 0` }} />)}
                    </div>
                    <b className="text-right text-sm tabular-nums">{tot(m)}</b>
                  </div>
                );
              })}
            </div>
          </>
        ) : <Empty>Nothing to chart yet. This fills in after their first scheduled date.</Empty>}
      </Card>
      <HistoryCard title="Every date so far" rows={past.map((x) => ({ ...x, badge: <Badge tone={MARKS[x.s].tone} dot>{MARKS[x.s].label}</Badge>, when: `${dayName(x.date)}, ${x.date.slice(0, 4)}` }))} empty="No past dates yet." />
      <HistoryCard title="Coming up" rows={next.map((x) => {
        const s = sel.serviceOn(x.date);
        const st = s ? sel.slotStatus(s, x.role) : { tone: 'n' as const, label: '' };
        return { ...x, badge: <Badge tone={st.tone} dot>{st.label}</Badge>, when: dayName(x.date) };
      })} empty="Not on any upcoming dates." />
    </>
  );
}

function HistoryCard({ title, rows, empty }: { title: string; rows: { date: string; role: string; when: string; badge: React.ReactNode }[]; empty: string }) {
  return (
    <Card title={title} aside={<span className="text-sm text-gray-500">{rows.length} scheduled</span>}>
      <ul className="divide-y divide-gray-100 dark:divide-white/5">
        {rows.map((x) => (
          <li key={x.date + x.role} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
            <span className="min-w-0 flex-1 text-sm text-gray-900 dark:text-white">{x.when}</span>
            <RoleTag role={x.role} />
            {x.badge}
          </li>
        ))}
      </ul>
      {!rows.length && <Empty>{empty}</Empty>}
    </Card>
  );
}
