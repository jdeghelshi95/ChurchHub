import { PageFrame } from '@/components/AppShell';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Card, Empty } from '@/components/ui/Card';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/cn';
import type { LeaderPanel, SpacesData } from '@/lib/types';
import { ReserveSpace, when } from '@/features/cells/SpacePage';
import { useMember } from './MemberContext';
import { memberApi } from './memberApi';

const day = (iso: string) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '—');
const money = (n: number) => `$${n.toFixed(2)}`;
const DOT = { green: 'bg-emerald-500', yellow: 'bg-amber-400', red: 'bg-rose-500', '': 'bg-gray-300 dark:bg-white/20' } as const;
const METHODS = [['called', 'Called'], ['texted', 'Texted'], ['visited', 'Visited'], ['other', 'Other']] as const;
type PanelCell = LeaderPanel['cells'][number];
const TITLES: Record<string, string> = { '': 'My Cell', lesson: 'Lesson Plan', reports: 'Weekly report', space: 'Reserve a Space', stats: 'Stats' };

/** The cell leader's pages: My Cell, the lesson, the weekly report, reserving a space, and stats. */
export function LeadPage() {
  const { token, signedIn } = useMember();
  const tab = useParams().tab || '';
  const [p, setP] = useState<LeaderPanel | null>(null);
  const [sp, setSp] = useState<SpacesData | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!token) return;
    memberApi.panel(token).then(setP, (e) => setError((e as Error).message));
    memberApi.spaces(token).then(setSp, () => {});
  }, [token]);
  const none = <Empty>You don’t lead a cell. Cells and their leaders are set under <Link className="font-semibold text-accent-600" to="/leader/cells">Pastoral → Cells</Link>.</Empty>;
  const body = !signedIn || !token ? <Empty>Please <Link className="font-semibold text-accent-600" to="/signin?next=/leading">sign in</Link>.</Empty>
    : error ? <Empty>{error}</Empty> : !p ? <Empty>Loading…</Empty>
    : tab === 'lesson' ? (
      <Card title="This week’s lesson" description={`Week of ${day(p.week)}`}>
        {!p.sermon ? <Empty>The lesson for this week hasn’t been posted yet.</Empty> : (
          <div className="grid gap-2">
            <p className="text-lg font-semibold text-gray-900 dark:text-white">{p.sermon.title}</p>
            {p.sermon.scripture && <p className="text-sm font-medium text-accent-700 dark:text-accent-300">{p.sermon.scripture}</p>}
            {p.sermon.video && <a className="text-sm font-semibold text-accent-600 underline dark:text-accent-300" href={p.sermon.video} target="_blank" rel="noreferrer">Watch the sermon</a>}
            {p.sermon.study && <p className="text-sm/6 whitespace-pre-wrap text-gray-700 dark:text-gray-300">{p.sermon.study}</p>}
          </div>
        )}
      </Card>
    ) : tab === 'space' ? (sp ? <ReserveSpace data={sp} onChange={setSp} /> : <Empty>Loading…</Empty>)
    : !p.cells.length ? none
    : tab === 'stats' ? <CellStats cells={p.cells} />
    : p.cells.map((c) => <CellPanel key={c.id} mode={tab === 'reports' ? 'report' : 'cell'} cell={c} week={p.week} token={token} onChange={setP} spaces={sp} />);
  return (
    <PageFrame>
      <h1 className="text-2xl/7 font-bold text-gray-900 sm:text-3xl sm:tracking-tight dark:text-white">{TITLES[tab] || 'My Cell'}</h1>
      {body}
    </PageFrame>
  );
}

/** Attendance week by week for each cell, and the offering by week and cell. */
function CellStats({ cells }: { cells: PanelCell[] }) {
  const weeks = [...new Set(cells.flatMap((c) => c.reports.map((r) => r.weekOf)))].sort();
  if (!weeks.length) return <Empty>Stats show up after the first weekly report is sent.</Empty>;
  const cellTotal = (c: PanelCell) => c.reports.reduce((n, r) => n + r.offering, 0);
  return (
    <>
      {cells.map((c) => {
        const rows = [...c.reports].reverse();
        const top = Math.max(1, ...rows.map((r) => r.present + r.guests));
        return (
          <Card key={c.id} title={`${c.name} · attendance`} description="People who came each week, with guests counted on top.">
            {!rows.length ? <Empty>No reports yet.</Empty> : (
              <ul className="grid gap-2" aria-label={`${c.name} attendance by week`}>
                {rows.map((r) => (
                  <li key={r.weekOf} className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-3 text-sm" title={`Week of ${day(r.weekOf)}: ${r.present} of ${r.total} members, ${r.guests} guest${r.guests === 1 ? '' : 's'}`}>
                    <span className="text-gray-500 dark:text-gray-400">{day(r.weekOf)}</span>
                    <span className="flex h-3 gap-0.5">
                      <span className="rounded-r bg-accent-600 dark:bg-accent-400" style={{ width: `${(r.present / top) * 100}%` }} />
                      {r.guests > 0 && <span className="rounded-r bg-accent-600/35 dark:bg-accent-400/40" style={{ width: `${(r.guests / top) * 100}%` }} />}
                    </span>
                    <span className="tabular-nums text-gray-900 dark:text-white">{r.present}{r.guests ? ` + ${r.guests}` : ''}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 flex gap-4 text-xs text-gray-500 dark:text-gray-400"><span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-accent-600 dark:bg-accent-400" />Members</span><span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-accent-600/35 dark:bg-accent-400/40" />Guests</span></p>
          </Card>
        );
      })}
      <Card title="Offering by week and cell">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-gray-500 dark:text-gray-400"><th className="py-2 pr-4 font-medium">Week of</th>{cells.map((c) => <th key={c.id} className="py-2 pr-4 text-right font-medium">{c.name}</th>)}{cells.length > 1 && <th className="py-2 text-right font-medium">Total</th>}</tr></thead>
            <tbody className="divide-y divide-gray-100 dark:divide-white/5">
              {[...weeks].reverse().map((w) => {
                const vals = cells.map((c) => c.reports.find((r) => r.weekOf === w)?.offering ?? null);
                return <tr key={w}><td className="py-2 pr-4 text-gray-700 dark:text-gray-300">{day(w)}</td>{vals.map((v, i) => <td key={cells[i].id} className="py-2 pr-4 text-right tabular-nums text-gray-900 dark:text-white">{v === null ? '—' : money(v)}</td>)}{cells.length > 1 && <td className="py-2 text-right font-semibold tabular-nums text-gray-900 dark:text-white">{money(vals.reduce<number>((n, v) => n + (v || 0), 0))}</td>}</tr>;
              })}
            </tbody>
            <tfoot><tr className="border-t border-gray-200 font-semibold dark:border-white/10"><td className="py-2 pr-4 text-gray-900 dark:text-white">Total</td>{cells.map((c) => <td key={c.id} className="py-2 pr-4 text-right tabular-nums text-gray-900 dark:text-white">{money(cellTotal(c))}</td>)}{cells.length > 1 && <td className="py-2 text-right tabular-nums text-gray-900 dark:text-white">{money(cells.reduce((n, c) => n + cellTotal(c), 0))}</td>}</tr></tfoot>
          </table>
        </div>
      </Card>
    </>
  );
}

function CellPanel({ mode, cell, week, token, onChange, spaces }: { mode: 'cell' | 'report'; cell: PanelCell; week: string; token: string; onChange: (p: LeaderPanel) => void; spaces: SpacesData | null }) {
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
  const report = mode === 'report';
  const next = spaces?.bookings.find((b) => b.cellId === cell.id);
  return (
    <Card title={cell.name} description={cell.meets || undefined}>
{!report && <>
      <dl className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[['Members', s.members], ['Average attendance', s.average ?? '—'], ['Guests (4 weeks)', s.guests], ['Need follow-up', s.needCare]].map(([label, value]) => (
          <div key={label} className="rounded-xl bg-gray-50 p-3 dark:bg-white/5"><dt className="text-xs text-gray-500 dark:text-gray-400">{label}</dt><dd className="text-xl font-semibold text-gray-900 dark:text-white">{value}</dd></div>
        ))}
      </dl>

      <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl bg-gray-50 p-4 dark:bg-white/5">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-gray-900 dark:text-white">{next ? `Meeting at ${next.room}` : 'Need a space?'}</p>
          <p className="text-xs text-gray-500 dark:text-gray-400">{next ? when(next) : 'Reserve a room at church for your cell or Bible study. It’s optional.'}</p>
        </div>
        <Link to={`/leading/space?cell=${cell.id}`} className="rounded-lg bg-accent-600 px-3 py-2 text-sm font-semibold text-white hover:bg-accent-500">{next ? 'Change or add' : 'Need a space?'}</Link>
      </div>
      </>}

      <form onSubmit={send} className="grid gap-4">
        <h3 className="text-sm font-semibold text-gray-900 dark:text-white">{report ? 'Cell report' : 'People'} · week of {day(week)} {r && <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300">Sent</span>}</h3>
        <ul className="divide-y divide-gray-100 dark:divide-white/5">
          {cell.people.map((m) => {
            const st = m.standing;
            return (
              <li key={m.id} className="py-2">
                <div className="flex items-center gap-3">
                  <label className="flex min-w-0 flex-1 items-center gap-3">
                    <input type="checkbox" hidden={!report} className="size-5 rounded border-gray-300 text-accent-600" checked={here.includes(m.id)} onChange={() => setHere(here.includes(m.id) ? here.filter((x) => x !== m.id) : [...here, m.id])} aria-label={`${m.name} came to cell`} />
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
        {report && <>
        {(r?.place || next) && <p className="text-sm text-gray-600 dark:text-gray-300">{r?.place ? `Met at ${r.place}.` : `Space reserved: ${next!.room}, ${when(next!)}.`}</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Guests" htmlFor={`g-${cell.id}`}><Input id={`g-${cell.id}`} type="number" min={0} inputMode="numeric" value={f.guests} onChange={(e) => setF({ ...f, guests: e.target.value })} /></Field>
          <Field label="Offering ($)" htmlFor={`o-${cell.id}`}><Input id={`o-${cell.id}`} type="number" min={0} step="0.01" inputMode="decimal" value={f.offering} onChange={(e) => setF({ ...f, offering: e.target.value })} /></Field>
        </div>
        <Field label="Notes and prayer requests" htmlFor={`n-${cell.id}`}><Textarea id={`n-${cell.id}`} maxLength={2000} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
        <div><Button type="submit" variant="primary" disabled={busy}>{busy ? 'Sending…' : r ? 'Update report' : 'Send report'}</Button></div>
        </>}
        {!report && <div><Link to="/leading/reports" className="text-sm font-semibold text-accent-600 dark:text-accent-300">{r ? 'This week’s report is sent. Open it →' : 'Send this week’s report →'}</Link></div>}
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

      {report && cell.reports.length > 0 && (
        <div className="mt-5">
          <h3 className="mb-2 text-sm font-semibold text-gray-900 dark:text-white">Past reports</h3>
          <ul className="grid gap-1 text-sm text-gray-700 dark:text-gray-300">{cell.reports.map((x) => <li key={x.weekOf}>{day(x.weekOf)}: {x.present} of {x.total} came · {x.guests} guest{x.guests === 1 ? '' : 's'}{x.offering ? ` · ${money(x.offering)}` : ''}{x.place ? ` · at ${x.place}` : ''}</li>)}</ul>
        </div>
      )}
    </Card>
  );
}
