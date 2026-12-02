import { Card, Empty } from '@/components/ui/Card';
import { useLeaderData } from '../LeaderContext';

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
/** Turns an action name like "setMilestone" into words. */
const words = (a: string) => a.replace(/([A-Z])/g, ' $1').toLowerCase();

/** The audit trail: the most recent changes admins and finance admins made, newest first. */
export function ActivityPage() {
  const { data } = useLeaderData();
  const rows = data.audit || [];
  const nameOf = (id: string) => data.people.find((p) => p.id === id)?.name || '';
  return (
    <Card title="Activity log" description="Every change made by an admin or finance admin: who did it, what, and when. The latest 100 are shown.">
      {rows.length === 0 ? <Empty>Nothing yet.</Empty> : (
        <ul className="divide-y divide-gray-100 dark:divide-white/5">
          {rows.map((r, i) => {
            const about = r.entity === 'person' ? nameOf(r.id) : '';
            const extra = Object.entries(r.detail).filter(([k]) => !['personId', 'month'].includes(k)).map(([k, v]) => `${k}: ${String(v)}`).join(' · ');
            return (
              <li key={i} className="py-2.5 text-sm">
                <p className="text-gray-900 dark:text-white"><span className="font-semibold">{r.by || 'Admin'}</span> {words(r.action)}{about ? ` · ${about}` : ''}</p>
                <p className="text-xs text-gray-500 dark:text-gray-400">{when(r.at)}{extra ? ` · ${extra}` : ''}</p>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
