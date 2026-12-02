import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Card, Empty } from '@/components/ui/Card';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { useLeaderData } from '../LeaderContext';

const day = (iso: string) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '—');

/** Cells: who leads and belongs to each, their weekly reports, and the sermon cell leaders prepare from. */
export function CellsPage() {
  const { data, act } = useLeaderData();
  const b = data.cells;
  const [cell, setCell] = useState({ name: '', meets: '' });
  const [add, setAdd] = useState<Record<string, { id: string; role: string }>>({});
  const current = b?.sermons.find((s) => s.weekOf === b.week);
  const [s, setS] = useState({ title: current?.title || '', scripture: current?.scripture || '', video: current?.video || '', study: current?.study || '' });
  if (!b) return <Empty>Only an admin can manage cells.</Empty>;
  const create = async (e: FormEvent) => { e.preventDefault(); if (await act({ action: 'saveCell', ...cell }, 'Cell added.')) setCell({ name: '', meets: '' }); };
  const inCell = new Set(b.cells.flatMap((c) => c.people.map((p) => p.id)));
  return (
    <div className="grid gap-6">
      <Card title="This week’s sermon" description={`Week of ${day(b.week)}. Cell leaders see this on their Leadership Panel.`}>
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); act({ action: 'saveSermon', ...s }, 'Sermon posted for cell leaders.'); }}>
          <Field label="Title" htmlFor="sm-title"><Input id="sm-title" required maxLength={120} value={s.title} onChange={(e) => setS({ ...s, title: e.target.value })} /></Field>
          <Field label="Scripture" htmlFor="sm-scripture"><Input id="sm-scripture" maxLength={200} placeholder="John 15:1-8" value={s.scripture} onChange={(e) => setS({ ...s, scripture: e.target.value })} /></Field>
          <div className="sm:col-span-2"><Field label="Video link" htmlFor="sm-video"><Input id="sm-video" type="url" maxLength={300} placeholder="https://" value={s.video} onChange={(e) => setS({ ...s, video: e.target.value })} /></Field></div>
          <div className="sm:col-span-2"><Field label="Study guide and questions" htmlFor="sm-study"><Textarea id="sm-study" maxLength={8000} value={s.study} onChange={(e) => setS({ ...s, study: e.target.value })} /></Field></div>
          <div className="sm:col-span-2"><Button type="submit" variant="primary">{current ? 'Update sermon' : 'Post sermon'}</Button></div>
        </form>
      </Card>

      <Card title="Cells" description="A cell’s leaders see its members on their Leadership Panel, send the weekly report, and are told when a member goes Absent.">
        <form onSubmit={create} className="mb-6 flex flex-wrap items-end gap-3">
          <div className="w-56"><Field label="New cell" htmlFor="cl-name"><Input id="cl-name" required maxLength={60} placeholder="North Plainfield" value={cell.name} onChange={(e) => setCell({ ...cell, name: e.target.value })} /></Field></div>
          <div className="w-72"><Field label="Meets" htmlFor="cl-meets"><Input id="cl-meets" maxLength={120} placeholder="Thursdays 7pm" value={cell.meets} onChange={(e) => setCell({ ...cell, meets: e.target.value })} /></Field></div>
          <Button type="submit" variant="primary">Add cell</Button>
        </form>
        {b.cells.length === 0 ? <Empty>No cells yet.</Empty> : (
          <ul className="grid gap-4 lg:grid-cols-2">
            {b.cells.map((c) => {
              const a = add[c.id] || { id: '', role: 'member' };
              const reports = b.reports.filter((r) => r.cellId === c.id).slice(0, 4);
              return (
                <li key={c.id} className="rounded-xl p-4 ring-1 ring-gray-900/10 dark:ring-white/10">
                  <div className="flex items-start justify-between gap-2">
                    <div><p className="font-semibold text-gray-900 dark:text-white">{c.name}</p><p className="text-sm text-gray-500 dark:text-gray-400">{c.meets || 'No meeting time set'} · {c.people.length} people</p></div>
                    <Button variant="link" onClick={() => { if (confirm(`Remove ${c.name} and its reports?`)) act({ action: 'removeCell', id: c.id }, 'Cell removed.'); }}>Remove</Button>
                  </div>
                  <ul className="mt-3 grid gap-1.5">
                    {c.people.map((p) => (
                      <li key={p.id} className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                        <span className="min-w-0 flex-1 truncate">{p.name}</span>
                        <Select className="w-28" aria-label={`${p.name} in ${c.name}`} value={p.leader ? 'leader' : 'member'} onChange={(e) => act({ action: 'cellMember', cellId: c.id, personId: p.id, role: e.target.value }, e.target.value ? 'Saved.' : 'Taken out of the cell.')}>
                          <option value="leader">Leader</option><option value="member">Member</option><option value="">Remove</option>
                        </Select>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Select className="w-48" aria-label={`Add someone to ${c.name}`} value={a.id} onChange={(e) => setAdd({ ...add, [c.id]: { ...a, id: e.target.value } })}>
                      <option value="">Add someone…</option>
                      {data.people.filter((p) => !c.people.some((x) => x.id === p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}{inCell.has(p.id) ? ' (in a cell)' : ''}</option>)}
                    </Select>
                    <Select className="w-28" aria-label="As" value={a.role} onChange={(e) => setAdd({ ...add, [c.id]: { ...a, role: e.target.value } })}><option value="member">Member</option><option value="leader">Leader</option></Select>
                    <Button disabled={!a.id} onClick={async () => { if (await act({ action: 'cellMember', cellId: c.id, personId: a.id, role: a.role }, 'Added to the cell.')) setAdd({ ...add, [c.id]: { id: '', role: 'member' } }); }}>Add</Button>
                  </div>
                  {reports.length > 0 && <ul className="mt-3 grid gap-1 text-xs text-gray-500 dark:text-gray-400">{reports.map((r) => <li key={r.weekOf}>{day(r.weekOf)}: {r.present} of {r.total} came · {r.guests} guest{r.guests === 1 ? '' : 's'}{r.offering ? ` · $${r.offering.toFixed(2)}` : ''}{r.notes ? ` · ${r.notes}` : ''}</li>)}</ul>}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
