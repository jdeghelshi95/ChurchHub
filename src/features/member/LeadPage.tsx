import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Card, Empty } from '@/components/ui/Card';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/cn';
import type { LeaderPanel } from '@/lib/types';
import { useMember } from './MemberContext';
import { memberApi } from './memberApi';

const day = (iso: string) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '—');
const DOT = { green: 'bg-emerald-500', yellow: 'bg-amber-400', red: 'bg-rose-500', '': 'bg-gray-300 dark:bg-white/20' } as const;
const METHODS = [['called', 'Called'], ['texted', 'Texted'], ['visited', 'Visited'], ['other', 'Other']] as const;
type PanelCell = LeaderPanel['cells'][number];

/** The Leadership Panel: this week's sermon, each cell's people and numbers, and the weekly cell report. */
export function LeadPage() {
  const { token, signedIn } = useMember();
  const [p, setP] = useState<LeaderPanel | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { if (token) memberApi.panel(token).then(setP, (e) => setError((e as Error).message)); }, [token]);
  const body = !signedIn || !token ? <Empty>Please <Link className="font-semibold text-accent-600" to="/signin?next=/leading">sign in</Link>.</Empty>
    : error ? <Empty>{error}</Empty> : !p ? <Empty>Loading…</Empty> : (
      <>
        <Card title="This week’s sermon" description={`Week of ${day(p.week)}`}>
          {!p.sermon ? <Empty>The sermon for this week hasn’t been posted yet.</Empty> : (
            <div className="grid gap-2">
              <p className="text-lg font-semibold text-gray-900 dark:text-white">{p.sermon.title}</p>
              {p.sermon.scripture && <p className="text-sm font-medium text-accent-700 dark:text-accent-300">{p.sermon.scripture}</p>}
              {p.sermon.video && <a className="text-sm font-semibold text-accent-600 underline dark:text-accent-300" href={p.sermon.video} target="_blank" rel="noreferrer">Watch the sermon</a>}
              {p.sermon.study && <p className="text-sm/6 whitespace-pre-wrap text-gray-700 dark:text-gray-300">{p.sermon.study}</p>}
            </div>
          )}
        </Card>
        {p.cells.map((c) => <CellPanel key={c.id} cell={c} week={p.week} token={token} onChange={setP} />)}
      </>
    );
  return (
    <div className="mx-auto grid max-w-3xl gap-5 px-4 pt-4 pb-16">
      <Link to="/" className="text-sm font-semibold text-accent-600 hover:text-accent-500 dark:text-accent-300">← Home</Link>
      <h1 className="text-xl font-semibold tracking-tight text-gray-900 dark:text-white">Leadership Panel</h1>
      {body}
    </div>
  );
}

function CellPanel({ cell, week, token, onChange }: { cell: PanelCell; week: string; token: string; onChange: (p: LeaderPanel) => void }) {
  const toast = useToast();
  const r = cell.report;
  const [here, setHere] = useState<string[]>(r?.here || []);
  const [f, setF] = useState({ guests: String(r?.guests ?? ''), offering: r?.offering ? String(r.offering) : '', notes: r?.notes || '' });
  const [note, setNote] = useState<{ id: string; method: string; note: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const send = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try { onChange(await memberApi.cellReport(token, { cellId: cell.id, guests: Number(f.guests) || 0, offering: Number(f.offering) || 0, notes: f.notes, present: here })); toast('Cell report sent.'); }
    catch (err) { toast((err as Error).message); } finally { setBusy(false); }
  };
  const addNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!note) return;
    try { onChange(await memberApi.cellNote(token, note.id, note.method, note.note)); setNote(null); toast('Note added.'); } catch (err) { toast((err as Error).message); }
  };
  const s = cell.stats;
  return (
    <Card title={cell.name} description={cell.meets || undefined}>
      <dl className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[['Members', s.members], ['Average attendance', s.average ?? '—'], ['Guests (4 weeks)', s.guests], ['Need follow-up', s.needCare]].map(([label, value]) => (
          <div key={label} className="rounded-xl bg-gray-50 p-3 dark:bg-white/5"><dt className="text-xs text-gray-500 dark:text-gray-400">{label}</dt><dd className="text-xl font-semibold text-gray-900 dark:text-white">{value}</dd></div>
        ))}
      </dl>

      <form onSubmit={send} className="grid gap-4">
        <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Cell report · week of {day(week)} {r && <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300">Sent</span>}</h3>
        <ul className="divide-y divide-gray-100 dark:divide-white/5">
          {cell.people.map((m) => {
            const st = m.standing;
            return (
              <li key={m.id} className="py-2">
                <div className="flex items-center gap-3">
                  <label className="flex min-w-0 flex-1 items-center gap-3">
                    <input type="checkbox" className="size-5 rounded border-gray-300 text-accent-600" checked={here.includes(m.id)} onChange={() => setHere(here.includes(m.id) ? here.filter((x) => x !== m.id) : [...here, m.id])} aria-label={`${m.name} came to cell`} />
                    <span className={cn('size-2.5 shrink-0 rounded-full', DOT[st?.tone || ''])} role="img" aria-label={st?.tone ? `${st.tone} service attendance` : 'No service attendance yet'} />
                    <span className="min-w-0 truncate text-sm font-medium text-gray-900 dark:text-white">{m.name}{m.leader ? ' · leader' : ''}</span>
                  </label>
                  {st && st.state !== 'ok' && <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', st.state === 'absent' ? 'bg-rose-100 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300')}>{st.state === 'absent' ? 'Absent' : 'Watch'} · {st.missed}</span>}
                  <button type="button" className="text-xs font-semibold text-accent-600 dark:text-accent-300" onClick={() => setNote({ id: m.id, method: 'called', note: '' })}>Add note</button>
                </div>
                {m.notes.map((n) => <p key={n.id} className="mt-1 pl-8 text-xs text-gray-500 dark:text-gray-400">{day(n.date)} · {METHODS.find((x) => x[0] === n.method)?.[1]}{n.note ? ` — ${n.note}` : ''}</p>)}
              </li>
            );
          })}
        </ul>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Guests" htmlFor={`g-${cell.id}`}><Input id={`g-${cell.id}`} type="number" min={0} inputMode="numeric" value={f.guests} onChange={(e) => setF({ ...f, guests: e.target.value })} /></Field>
          <Field label="Offering ($)" htmlFor={`o-${cell.id}`}><Input id={`o-${cell.id}`} type="number" min={0} step="0.01" inputMode="decimal" value={f.offering} onChange={(e) => setF({ ...f, offering: e.target.value })} /></Field>
        </div>
        <Field label="Notes and prayer requests" htmlFor={`n-${cell.id}`}><Textarea id={`n-${cell.id}`} maxLength={2000} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
        <div><Button type="submit" variant="primary" disabled={busy}>{busy ? 'Sending…' : r ? 'Update report' : 'Send report'}</Button></div>
      </form>

      {note && (
        <form onSubmit={addNote} className="mt-5 grid gap-3 rounded-xl bg-gray-50 p-4 dark:bg-white/5">
          <p className="text-sm font-semibold text-gray-900 dark:text-white">Follow-up note for {cell.people.find((m) => m.id === note.id)?.name}</p>
          <div className="flex flex-wrap gap-2">
            <Select className="w-32" aria-label="How you reached out" value={note.method} onChange={(e) => setNote({ ...note, method: e.target.value })}>{METHODS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</Select>
            <Input className="w-64 flex-1" maxLength={1000} placeholder="What happened?" aria-label="Note" value={note.note} onChange={(e) => setNote({ ...note, note: e.target.value })} />
          </div>
          <div className="flex gap-2"><Button type="submit" variant="primary">Save note</Button><Button onClick={() => setNote(null)}>Cancel</Button></div>
        </form>
      )}

      {cell.reports.length > 0 && (
        <div className="mt-5">
          <h3 className="mb-2 text-sm font-semibold text-gray-900 dark:text-white">Past reports</h3>
          <ul className="grid gap-1 text-sm text-gray-700 dark:text-gray-300">{cell.reports.map((x) => <li key={x.weekOf}>{day(x.weekOf)}: {x.present} of {x.total} came · {x.guests} guest{x.guests === 1 ? '' : 's'}{x.offering ? ` · $${x.offering.toFixed(2)}` : ''}</li>)}</ul>
        </div>
      )}
    </Card>
  );
}
