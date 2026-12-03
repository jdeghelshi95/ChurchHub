import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Card, Empty } from '@/components/ui/Card';
import { Input, Select } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/cn';
import type { Roster } from '@/lib/types';
import { useMember } from './MemberContext';
import { memberApi } from './memberApi';

const dayName = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });

/** Taking the roll for a service: tap Present or Excused for each person, then finish. Anyone unmarked counts as missed. */
export function RollPage() {
  const { token, signedIn } = useMember();
  const toast = useToast();
  const [r, setR] = useState<Roster | null>(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  // Which of the day's services is being marked. Someone here at any of them counts as present for the day.
  const [service, setService] = useState('');
  useEffect(() => { if (token) memberApi.attLoad(token).then(setR, (e) => setError((e as Error).message)); }, [token]);
  if (!signedIn || !token) return <Shell><Empty>Please <Link className="font-semibold text-accent-600" to="/signin?next=/roll">sign in</Link> to take attendance.</Empty></Shell>;
  if (error) return <Shell><Empty>{error}</Empty></Shell>;
  if (!r) return <Shell><Empty>Loading…</Empty></Shell>;
  const run = async (p: Promise<Roster>, done?: string) => {
    try { setR(await p); if (done) toast(done); } catch (e) { toast((e as Error).message); }
  };
  const tap = (id: string, status: 'present' | 'excused', now: string) => {
    // Show the tap straight away, then save it.
    const next = now === status ? '' : status;
    setR({ ...r, people: r.people.map((p) => (p.id === id ? { ...p, status: next, service: next ? at : '' } : p)) });
    run(memberApi.attMark(token, r.date, id, next, at));
  };
  const services = r.services || [];
  const at = services.some((x) => x.id === service) ? service : services[0]?.id || '';
  const present = r.people.filter((p) => p.status === 'present').length;
  const excused = r.people.filter((p) => p.status === 'excused').length;
  const shown = r.people.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Shell>
      <Card title="Service attendance" description="Tap Present for everyone who is here, or Excused for someone with a reason. When you finish, anyone left unmarked counts as having missed the service."
        aside={<Select className="w-56" aria-label="Service date" value={r.date} onChange={(e) => run(memberApi.attLoad(token, e.target.value))}>{r.dates.map((d) => <option key={d} value={d}>{dayName(d)}</option>)}</Select>}>
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <p className="text-sm font-medium text-gray-700 dark:text-gray-300" aria-live="polite">{present} present · {excused} excused · {r.people.length - present - excused} not marked</p>
          <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold', r.closed ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300')}>{r.closed ? 'Finished' : 'In progress'}</span>
          <Button className="ml-auto" variant={r.closed ? 'secondary' : 'primary'} disabled={busy} onClick={async () => { setBusy(true); await run(memberApi.attFinish(token, r.date, !r.closed), r.closed ? 'Reopened.' : 'Attendance finished.'); setBusy(false); }}>{r.closed ? 'Reopen' : 'Finish attendance'}</Button>
        </div>
        {services.length > 1 && (
          <div className="mb-3 flex flex-wrap items-center gap-2" role="group" aria-label="Which service">
            {services.map((x) => {
              const n = r.people.filter((p) => p.status === 'present' && p.service === x.id).length;
              return <button key={x.id} type="button" aria-pressed={at === x.id} onClick={() => setService(x.id)} className={cn('rounded-full px-3 py-1.5 text-sm font-semibold ring-1', at === x.id ? 'bg-accent-600 text-white ring-accent-600' : 'text-gray-700 ring-gray-300 dark:text-gray-200 dark:ring-white/20')}>{x.name} · {n}</button>;
            })}
          </div>
        )}
        <Input type="search" placeholder="Search by name" aria-label="Search people" value={q} onChange={(e) => setQ(e.target.value)} />
        <ul className="mt-3 divide-y divide-gray-100 dark:divide-white/5">
          {shown.map((p) => (
            <li key={p.id} className="flex items-center gap-2 py-2">
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-gray-900 dark:text-white">{p.name}</span>
              <button type="button" aria-pressed={p.status === 'present'} aria-label={`${p.name} present`} onClick={() => tap(p.id, 'present', p.status)}
                className={cn('min-h-10 rounded-full px-4 text-sm font-semibold transition active:scale-95', p.status === 'present' ? 'bg-emerald-600 text-white shadow-sm' : 'bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-white/10 dark:text-gray-200')}>Present</button>
              <button type="button" aria-pressed={p.status === 'excused'} aria-label={`${p.name} excused`} onClick={() => tap(p.id, 'excused', p.status)}
                className={cn('min-h-10 rounded-full px-3 text-sm font-semibold transition active:scale-95', p.status === 'excused' ? 'bg-sky-600 text-white shadow-sm' : 'bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-white/10 dark:text-gray-200')}>Excused</button>
            </li>
          ))}
        </ul>
      </Card>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto grid max-w-3xl gap-5 px-4 pt-4 pb-16">
      <Link to="/" className="text-sm font-semibold text-accent-600 hover:text-accent-500 dark:text-accent-300">← Home</Link>
      {children}
    </div>
  );
}
