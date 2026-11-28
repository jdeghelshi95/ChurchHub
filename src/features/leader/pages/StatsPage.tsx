import { useState } from 'react';
import { Link } from 'react-router';
import { Card, Empty, PageHeader } from '@/components/ui/Card';
import { Segmented } from '@/components/ui/Segmented';
import { Stat, StatGrid } from '@/components/ui/Stat';
import { addDays, shortDate, today } from '@/lib/dates';
import { cn } from '@/lib/cn';
import { useLeaderData } from '../LeaderContext';

type Key = 'M' | 'T' | 'P' | 'E' | 'show' | 'row';
/** Each ranking orders everyone by one number. */
const VIEWS: { key: Key; label: string; column: string; tone: string }[] = [
  { key: 'M', label: 'Most missed', column: 'Missed', tone: 'text-rose-600 bg-rose-50 dark:bg-rose-400/10 dark:text-rose-300' },
  { key: 'T', label: 'Most tardy', column: 'Tardy', tone: 'text-amber-700 bg-amber-50 dark:bg-amber-400/10 dark:text-amber-300' },
  { key: 'P', label: 'Most present', column: 'Present', tone: 'text-emerald-700 bg-emerald-50 dark:bg-emerald-400/10 dark:text-emerald-300' },
  { key: 'E', label: 'Most excused', column: 'Excused', tone: 'text-indigo-700 bg-indigo-50 dark:bg-indigo-400/10 dark:text-indigo-300' },
  { key: 'show', label: 'Best show-up rate', column: 'Show-up rate', tone: 'text-emerald-700 bg-emerald-50 dark:bg-emerald-400/10 dark:text-emerald-300' },
  { key: 'row', label: 'Misses in a row', column: 'In a row', tone: 'text-rose-600 bg-rose-50 dark:bg-rose-400/10 dark:text-rose-300' },
];

/** Attendance totals and a ranking of everyone. */
export function StatsPage() {
  const { data, sel } = useLeaderData();
  const [range, setRange] = useState<'0' | '90' | '30'>('0');
  const [view, setView] = useState<Key>('M');
  const v = VIEWS.find((x) => x.key === view)!;
  const now = today();
  const since = range === '0' ? '' : addDays(now, -Number(range));
  const streak = sel.streaks();

  const rec: Record<string, { P: number; T: number; M: number; E: number; last: string }> = {};
  for (const [k, a] of Object.entries(data.attendance)) {
    const d = k.split('|')[0];
    if (d < since || d > now) continue;
    const r = (rec[a.id] ||= { P: 0, T: 0, M: 0, E: 0, last: '' });
    r[a.s]++;
    if (a.s === 'M' && d > r.last) r.last = d;
  }
  const rows = data.people.map((p) => {
    const r = rec[p.id] || { P: 0, T: 0, M: 0, E: 0, last: '' };
    const n = r.P + r.T + r.M;
    return { p, r, n, show: n ? Math.round(((r.P + r.T) / n) * 100) : -1, row: streak[p.id] || 0 };
  });
  type Row = (typeof rows)[number];
  const val = (x: Row) => (view === 'show' ? x.show : view === 'row' ? x.row : x.r[view]);
  const fmt = (x: Row, k: Key = view) => (k === 'show' ? (x.show < 0 ? '—' : x.show + '%') : k === 'row' ? x.row : x.r[k]);
  rows.sort((a, b) => val(b) - val(a) || (view === 'show' ? b.n - a.n : 0) || b.r.M - a.r.M || a.p.name.localeCompare(b.p.name));
  const sum = (k: 'P' | 'T' | 'M') => rows.reduce((n, x) => n + x.r[k], 0);
  const total = sum('P') + sum('T') + sum('M');
  const top = rows.filter((x) => val(x) > 0).slice(0, 3);
  const cols = [v, ...VIEWS.filter((x) => x.key !== view)];

  return (
    <>
      <PageHeader title="Attendance stats" description="From the marks on the Attendance page. Show-up rate is present and tardy out of present, tardy and missed. Excused doesn’t count against anyone." />
      <Segmented label="Period" value={range} onChange={setRange} options={[{ value: '0', label: 'All time' }, { value: '90', label: 'Last 90 days' }, { value: '30', label: 'Last 30 days' }]} />
      <StatGrid>
        <Stat label="Present" value={sum('P')} />
        <Stat label="Tardy" value={sum('T')} />
        <Stat label="Missed" value={sum('M')} />
        <Stat label="Show-up rate" value={total ? Math.round(((sum('P') + sum('T')) / total) * 100) : null} suffix="%" />
      </StatGrid>
      <Card title="Rank by">
        <div className="flex flex-wrap gap-2">
          {VIEWS.map((x) => (
            <button key={x.key} type="button" aria-pressed={x.key === view} onClick={() => setView(x.key)}
              className={cn('rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 transition', x.key === view ? x.tone + ' ring-current' : 'text-gray-600 ring-gray-200 hover:bg-gray-50 dark:text-gray-300 dark:ring-white/10 dark:hover:bg-white/5')}>
              {x.label}
            </button>
          ))}
        </div>
        {top.length ? (
          <ol className="mt-4 grid gap-2 sm:grid-cols-3">
            {top.map((x, i) => (
              <li key={x.p.id} className={cn('flex items-center gap-3 rounded-xl px-3 py-2.5', v.tone)}>
                <span className="text-xl font-bold">{i + 1}</span>
                <Link to={`/leader/profiles/${x.p.id}`} className="min-w-0 flex-1 truncate font-medium hover:underline">{x.p.name}</Link>
                <span className="text-lg font-bold tabular-nums">{fmt(x)}</span>
              </li>
            ))}
          </ol>
        ) : <Empty>No {v.column.toLowerCase()} numbers {range !== '0' ? 'in this period' : 'yet'}. They fill in as marks are added on the Attendance page.</Empty>}
      </Card>
      <Card title={`Everyone, ${v.label.toLowerCase()} first`}>
        <div className="-mx-4 overflow-x-auto sm:-mx-6">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-gray-500"><th className="py-2 pr-2 pl-4 sm:pl-6" /><th className="py-2 pr-3">Name</th>{cols.map((c) => <th key={c.key} className="px-3 py-2 text-center whitespace-nowrap">{c.column}</th>)}<th className="py-2 pr-4 pl-3 whitespace-nowrap sm:pr-6">Last missed</th></tr></thead>
            <tbody className="divide-y divide-gray-100 dark:divide-white/5">
              {rows.map((x, i) => (
                <tr key={x.p.id}>
                  <td className="py-2.5 pr-2 pl-4 text-right text-gray-400 tabular-nums sm:pl-6">{i + 1}</td>
                  <td className="py-2.5 pr-3 whitespace-nowrap"><Link to={`/leader/profiles/${x.p.id}`} className="font-medium text-indigo-600 hover:underline dark:text-indigo-400">{x.p.name}</Link></td>
                  {cols.map((c, j) => <td key={c.key} className={cn('px-3 py-2.5 text-center tabular-nums', j === 0 && v.tone + ' font-semibold', c.key === 'row' && x.row >= 3 && 'font-semibold text-rose-600')}>{fmt(x, c.key)}</td>)}
                  <td className="py-2.5 pr-4 pl-3 whitespace-nowrap text-gray-500 sm:pr-6">{x.r.last ? shortDate(x.r.last) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
