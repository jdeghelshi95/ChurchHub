import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Card, Empty } from '@/components/ui/Card';
import { Field, Input, Select } from '@/components/ui/Field';
import { cn } from '@/lib/cn';
import { useLeaderData } from '../LeaderContext';

const day = (iso: string) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '—');
const METHODS = [['called', 'Called'], ['texted', 'Texted'], ['visited', 'Visited'], ['other', 'Other']] as const;
export const TONE_DOT = { green: 'bg-emerald-500', yellow: 'bg-amber-400', red: 'bg-rose-500', '': 'bg-gray-300 dark:bg-white/20' } as const;

/** Who needs a call: anyone on Watch (2 missed) or Absent (3 in a row, or 4 of the last 6), with notes and their leaders. */
export function FollowUpPage() {
  const { data, act } = useLeaderData();
  const c = data.care;
  const [note, setNote] = useState<Record<string, { method: string; note: string }>>({});
  const [rules, setRules] = useState(c?.rules || { weeks: 8, green: 75, yellow: 50 });
  if (!c) return <Empty>Only an admin can see follow-up.</Empty>;
  const list = data.people.filter((p) => c.standing[p.id] && c.standing[p.id].state !== 'ok')
    .sort((a, b) => c.standing[b.id].missed - c.standing[a.id].missed || a.name.localeCompare(b.name));
  const nameOf = (id: string) => data.people.find((p) => p.id === id)?.name || 'Someone';
  const save = async (e: FormEvent) => { e.preventDefault(); await act({ action: 'setAttendanceRules', ...rules }, 'Attendance colours saved.'); };
  return (
    <div className="grid gap-6">
      <Card title="Follow-up" description="Watch means 2 services missed in a row. Absent means 3 in a row, or 4 of the last 6. Excused services don't count, and coming back clears it. Assigned leaders are told in the app and by email when someone becomes Absent.">
        {list.length === 0 ? <Empty>Nobody needs follow-up right now.</Empty> : (
          <ul className="grid gap-4">
            {list.map((p) => {
              const s = c.standing[p.id];
              const n = note[p.id] || { method: 'called', note: '' };
              const leaders = c.leaders[p.id] || [];
              return (
                <li key={p.id} className={cn('rounded-xl p-4 ring-1', s.state === 'absent' ? 'ring-rose-300 dark:ring-rose-400/40' : 'ring-amber-300 dark:ring-amber-400/40')}>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold', s.state === 'absent' ? 'bg-rose-100 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300')}>{s.state === 'absent' ? 'Absent' : 'Watch'}</span>
                    <p className="font-semibold text-gray-900 dark:text-white">{p.name}</p>
                    <p className="text-sm text-gray-500 dark:text-gray-400">Missed {s.missed} in a row · last attended {day(s.last)}{p.phone ? ` · ${p.phone}` : ''}</p>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                    <span className="font-medium">Leaders:</span>
                    {leaders.length === 0 && <span className="text-gray-500 dark:text-gray-400">none assigned (pastors are told)</span>}
                    {leaders.map((l) => (
                      <span key={l} className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2.5 py-0.5 dark:bg-white/10">{nameOf(l)}
                        <button type="button" aria-label={`Remove ${nameOf(l)} as leader for ${p.name}`} className="text-gray-400 hover:text-rose-600" onClick={() => act({ action: 'assignLeader', personId: p.id, leaderId: l, on: false }, 'Leader removed.')}>×</button>
                      </span>
                    ))}
                    <Select className="w-48" aria-label={`Assign a leader to ${p.name}`} value="" onChange={(e) => e.target.value && act({ action: 'assignLeader', personId: p.id, leaderId: e.target.value }, `${nameOf(e.target.value)} now looks after ${p.name}.`)}>
                      <option value="">Assign a leader…</option>
                      {data.people.filter((x) => x.id !== p.id && !leaders.includes(x.id)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                    </Select>
                  </div>
                  <ul className="mt-3 grid gap-1.5">
                    {(c.notes[p.id] || []).slice(0, 5).map((x) => (
                      <li key={x.id} className="text-sm text-gray-700 dark:text-gray-300"><span className="font-medium">{day(x.date)} · {METHODS.find((m) => m[0] === x.method)?.[1]}{x.author ? ` · ${x.author}` : ''}</span>{x.note ? ` — ${x.note}` : ''}</li>
                    ))}
                    {(c.history[p.id] || []).slice(0, 3).map((h, i) => <li key={i} className="text-xs text-gray-500 dark:text-gray-400">Earlier: missed {h.missed} service{h.missed === 1 ? '' : 's'}, returned {day(h.returned)}</li>)}
                  </ul>
                  <form className="mt-3 flex flex-wrap gap-2" onSubmit={async (e) => { e.preventDefault(); if (await act({ action: 'addNote', personId: p.id, ...n }, 'Note added.')) setNote({ ...note, [p.id]: { method: n.method, note: '' } }); }}>
                    <Select className="w-32" aria-label={`How you reached ${p.name}`} value={n.method} onChange={(e) => setNote({ ...note, [p.id]: { ...n, method: e.target.value } })}>{METHODS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</Select>
                    <Input className="w-64 flex-1" maxLength={1000} placeholder="What happened?" aria-label={`Follow-up note for ${p.name}`} value={n.note} onChange={(e) => setNote({ ...note, [p.id]: { ...n, note: e.target.value } })} />
                    <Button type="submit">Add note</Button>
                  </form>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card title="Attendance colours" description="Each member's colour comes from the share of services they attended over a recent window.">
        <form onSubmit={save} className="grid gap-4 sm:grid-cols-4">
          <Field label="Weeks to look back" htmlFor="ar-weeks"><Input id="ar-weeks" type="number" min={2} max={52} value={rules.weeks} onChange={(e) => setRules({ ...rules, weeks: Number(e.target.value) })} /></Field>
          <Field label={<span className="inline-flex items-center gap-2"><span className={cn('size-2.5 rounded-full', TONE_DOT.green)} />Green at or above %</span>} htmlFor="ar-green"><Input id="ar-green" type="number" min={1} max={100} value={rules.green} onChange={(e) => setRules({ ...rules, green: Number(e.target.value) })} /></Field>
          <Field label={<span className="inline-flex items-center gap-2"><span className={cn('size-2.5 rounded-full', TONE_DOT.yellow)} />Yellow at or above %</span>} htmlFor="ar-yellow"><Input id="ar-yellow" type="number" min={0} max={100} value={rules.yellow} onChange={(e) => setRules({ ...rules, yellow: Number(e.target.value) })} /></Field>
          <div className="self-end"><Button type="submit" variant="primary">Save</Button></div>
        </form>
        <p className="mt-3 inline-flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400"><span className={cn('size-2.5 rounded-full', TONE_DOT.red)} />Red is anything below yellow.</p>
      </Card>
    </div>
  );
}
