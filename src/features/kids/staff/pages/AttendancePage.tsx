import { Card, Empty, PageHeader } from '@/components/ui/Card';
import { dayName, shortDate } from '@/lib/dates';
import { useKids } from '../KidsContext';

/** How many children came to each service, and how often each child comes. */
export function KidsAttendancePage() {
  const { data } = useKids();
  const { attendance, families } = data;
  const kids = families.flatMap((f) => f.kids.map((k) => ({ ...k, parent: f.parent, ...(attendance.perKid[k.id] || { n: 0, last: '' }) })))
    .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  const max = Math.max(1, ...attendance.perDate.map((d) => d.count));
  return (
    <>
      <PageHeader title="Attendance" description="Check-ins at each service, and visits for each child." />
      <Card title="By service">
        <ul className="grid gap-2">
          {attendance.perDate.map((d) => (
            <li key={d.date} className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)_2.5rem] items-center gap-3 text-sm">
              <span className="truncate">{dayName(d.date)}</span>
              <span className="h-2.5 rounded-full bg-accent-500" style={{ width: `${(d.count / max) * 100}%` }} />
              <b className="text-right tabular-nums">{d.count}</b>
            </li>
          ))}
        </ul>
        {!attendance.perDate.length && <Empty>No check-ins yet.</Empty>}
      </Card>
      <Card title="By child">
        <div className="-mx-4 overflow-x-auto sm:-mx-6">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-gray-500"><th className="py-2 pl-4 sm:pl-6" /><th className="px-3 py-2">Child</th><th className="px-3 py-2 text-center">Visits</th><th className="px-3 py-2">Last here</th><th className="px-3 py-2 pr-4 sm:pr-6">Parent</th></tr></thead>
            <tbody className="divide-y divide-gray-100 dark:divide-white/5">
              {kids.map((k, i) => (
                <tr key={k.id}>
                  <td className="py-2.5 pl-4 text-right text-gray-400 tabular-nums sm:pl-6">{i + 1}</td>
                  <td className="px-3 py-2.5 font-medium whitespace-nowrap">{k.name}</td>
                  <td className="px-3 py-2.5 text-center font-semibold text-emerald-700 tabular-nums dark:text-emerald-300">{k.n}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap text-gray-500">{k.last ? shortDate(k.last) : '—'}</td>
                  <td className="px-3 py-2.5 pr-4 whitespace-nowrap sm:pr-6">{k.parent}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!kids.length && <Empty>No children registered yet.</Empty>}
      </Card>
    </>
  );
}
