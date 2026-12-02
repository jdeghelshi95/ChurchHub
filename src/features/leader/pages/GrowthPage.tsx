import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Card, Empty } from '@/components/ui/Card';
import { Field, Input, Select } from '@/components/ui/Field';
import { cn } from '@/lib/cn';
import { retreatDates } from '@/features/member/components/GrowthCards';
import { useLeaderData } from '../LeaderContext';

const STEPS = [['baptism', 'Baptism'], ['encounter', 'Encounter'], ['leadership_class', 'Leadership Class']] as const;
const BLANK = { name: '', startsOn: '', endsOn: '', location: '', capacity: '' };

/** Everyone's growth steps, and the Encounter retreats: create one, see who signed up, mark who came. */
export function GrowthPage() {
  const { data, act } = useLeaderData();
  const g = data.growth;
  const [q, setQ] = useState('');
  const [f, setF] = useState(BLANK);
  const [add, setAdd] = useState<Record<string, string>>({});
  if (!g) return <Empty>Only an admin can see growth steps.</Empty>;
  const nameOf = (id: string) => data.people.find((p) => p.id === id)?.name || 'Someone';
  const lastOf = (p: (typeof data.people)[number]) => p.last ?? p.name.split(' ').slice(1).join(' ');
  const people = data.people.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => lastOf(a).localeCompare(lastOf(b)) || a.name.localeCompare(b.name));
  const create = async (e: FormEvent) => {
    e.preventDefault();
    if (await act({ action: 'saveEncounter', ...f, endsOn: f.endsOn || f.startsOn, capacity: Number(f.capacity) || 0 }, 'Retreat added.')) setF(BLANK);
  };
  const set = (k: keyof typeof BLANK) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <div className="grid gap-6">
      <Card title="Encounter retreats" description="Members sign up from their profile. After the retreat, tick who came: that completes their Encounter step.">
        <form onSubmit={create} className="mb-6 grid gap-3 sm:grid-cols-6">
          <div className="sm:col-span-2"><Field label="Name" htmlFor="en-name"><Input id="en-name" required maxLength={80} placeholder="Spring Encounter" value={f.name} onChange={set('name')} /></Field></div>
          <div><Field label="Starts" htmlFor="en-start"><Input id="en-start" type="date" required value={f.startsOn} onChange={set('startsOn')} /></Field></div>
          <div><Field label="Ends" htmlFor="en-end"><Input id="en-end" type="date" min={f.startsOn} value={f.endsOn} onChange={set('endsOn')} /></Field></div>
          <div><Field label="Location" htmlFor="en-loc"><Input id="en-loc" maxLength={120} value={f.location} onChange={set('location')} /></Field></div>
          <div><Field label="Places" htmlFor="en-cap"><Input id="en-cap" type="number" min={0} placeholder="No limit" value={f.capacity} onChange={set('capacity')} /></Field></div>
          <div className="sm:col-span-6"><Button type="submit" variant="primary">Add retreat</Button></div>
        </form>
        {g.encounters.length === 0 ? <Empty>No retreats yet.</Empty> : (
          <ul className="grid gap-4">
            {g.encounters.map((e) => (
              <li key={e.id} className="rounded-xl p-4 ring-1 ring-gray-900/10 dark:ring-white/10">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-gray-900 dark:text-white">{e.name}</p>
                    <p className="text-sm text-gray-500 dark:text-gray-400">{retreatDates(e)}{e.location ? ` · ${e.location}` : ''} · {e.taken}{e.capacity ? ` of ${e.capacity}` : ''} signed up</p>
                  </div>
                  <Button variant="link" onClick={() => { if (confirm(`Remove ${e.name} and its sign-ups?`)) act({ action: 'removeEncounter', id: e.id }, 'Retreat removed.'); }}>Remove</Button>
                </div>
                <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
                  {e.people.map((p) => (
                    <li key={p.id} className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                      <label className="inline-flex min-w-0 flex-1 items-center gap-2">
                        <input type="checkbox" className="size-4 rounded border-gray-300 text-accent-600" checked={p.attended} aria-label={`${nameOf(p.id)} attended ${e.name}`}
                          onChange={() => act({ action: 'encounterAttended', personId: p.id, event: e.id, attended: !p.attended }, p.attended ? 'Unmarked.' : `${nameOf(p.id)} completed Encounter.`)} />
                        <span className="truncate">{nameOf(p.id)}</span>
                      </label>
                      <button type="button" className="text-xs text-gray-400 hover:text-rose-600" aria-label={`Take ${nameOf(p.id)} off ${e.name}`} onClick={() => act({ action: 'encounterPerson', personId: p.id, event: e.id, going: false }, 'Taken off the list.')}>Remove</button>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex gap-2">
                  <Select className="w-56" aria-label={`Add someone to ${e.name}`} value={add[e.id] || ''} onChange={(ev) => setAdd({ ...add, [e.id]: ev.target.value })}>
                    <option value="">Add someone…</option>
                    {data.people.filter((p) => !e.people.some((x) => x.id === p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </Select>
                  <Button disabled={!add[e.id]} onClick={async () => { if (await act({ action: 'encounterPerson', personId: add[e.id], event: e.id, going: true }, 'Signed up.')) setAdd({ ...add, [e.id]: '' }); }}>Sign up</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Growth path" description="Baptism → Encounter → Leadership Class → Serve → Lead a cell. Pick each person's status; Serve and Lead a cell fill in by themselves."
        aside={<Input className="w-56" type="search" placeholder="Search by name" aria-label="Search people" value={q} onChange={(e) => setQ(e.target.value)} />}>
        <div className="-mx-4 overflow-x-auto sm:-mx-6">
          <table className="min-w-full divide-y divide-gray-200 dark:divide-white/10">
            <thead>
              <tr>{['Name', ...STEPS.map((s) => s[1]), 'Serve', 'Lead a cell'].map((h) => <th key={h} scope="col" className="px-3 py-3 text-left text-sm font-semibold whitespace-nowrap text-gray-900 first:pl-4 sm:first:pl-6 dark:text-white">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-white/5">
              {people.map((p) => (
                <tr key={p.id}>
                  <td className="py-3 pr-3 pl-4 text-sm font-medium whitespace-nowrap text-gray-900 sm:pl-6 dark:text-white">{p.name}</td>
                  {STEPS.map(([kind, label]) => {
                    const status = g.marks[p.id]?.[kind]?.status || '';
                    return (
                      <td key={kind} className="px-3 py-2">
                        <Select className={cn('w-36', status === 'completed' && 'font-semibold text-accent-700 dark:text-accent-300')} aria-label={`${label} for ${p.name}`} value={status}
                          onChange={(e) => act({ action: 'setMilestone', personId: p.id, kind, status: e.target.value, date: e.target.value === 'completed' ? new Date().toLocaleDateString('en-CA') : '' }, `${label} updated for ${p.name}.`)}>
                          <option value="">Not yet</option>
                          <option value="registered">Signed up</option>
                          <option value="completed">Completed</option>
                        </Select>
                      </td>
                    );
                  })}
                  <td className="px-3 py-3 text-sm text-gray-700 dark:text-gray-300">{g.serving.includes(p.id) ? '✓' : '—'}</td>
                  <td className="px-3 py-3 text-sm text-gray-700 dark:text-gray-300">{g.cellLeaders.includes(p.id) ? '✓' : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
