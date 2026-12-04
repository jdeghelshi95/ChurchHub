import { PageFrame } from '@/components/AppShell';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Card, Empty } from '@/components/ui/Card';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
import { Checkbox, ErrorText, Field, Input, Select, Switch } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import type { Booking, Room, SpacesData } from '@/lib/types';
import { useMember } from '@/features/member/MemberContext';
import { memberApi } from '@/features/member/memberApi';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const FIRST = 6 * 60, LAST = 23 * 60; // the form offers 6:00 AM to 11:00 PM
const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const clock = (t: string) => { const m = mins(t), h = Math.floor(m / 60); return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
const dowOf = (iso: string) => new Date(`${iso}T12:00:00`).getDay();
export const longDay = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
export const when = (b: Booking) => `${longDay(b.date)}, ${clock(b.start)} to ${clock(b.end)}`;

type Form = { id: string; roomId: string; date: string; start: string; end: string; cellId: string; expected: string; weekly: boolean; until: string };

/** Reserve a space for a cell meeting: only open times are offered, and the server checks every rule again. */
export function ReserveSpace({ data, onChange }: { data: SpacesData; onChange: (d: SpacesData) => void }) {
  const token = useMember().token || '';
  const toast = useToast();
  const [params] = useSearchParams();
  const rooms = data.rooms.filter((r) => r.bookable);
  const blank = (): Form => ({ id: '', roomId: rooms[0]?.id || '', date: '', start: '', end: '', cellId: data.cells.find((c) => c.id === params.get('cell'))?.id || data.cells[0]?.id || '', expected: '', weekly: false, until: '' });
  const [f, setF] = useState<Form>(blank);
  const [taken, setTaken] = useState<{ id: string; start: string; end: string }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const room = rooms.find((r) => r.id === f.roomId);
  const closed = !!f.date && data.blockedDays.includes(dowOf(f.date));
  const openDays = list(DAYS.filter((_, i) => !data.blockedDays.includes(i)).map((d) => `${d}s`));

  useEffect(() => {
    setTaken(null);
    if (!token || !f.roomId || !f.date || closed) return;
    let live = true;
    memberApi.spaceTimes(token, f.roomId, f.date).then((r) => { if (live) setTaken(r.taken); }, () => { if (live) setTaken([]); });
    return () => { live = false; };
  }, [token, f.roomId, f.date, closed, data]);

  // A half hour is open when no other reservation covers it. A reservation being changed doesn't block itself.
  const busyAt = useMemo(() => {
    const others = (taken || []).filter((t) => t.id !== f.id).map((t) => [mins(t.start), mins(t.end)]);
    return (m: number) => others.some(([a, b]) => m < b && m + 30 > a);
  }, [taken, f.id]);
  const starts = taken ? Array.from({ length: (LAST - FIRST) / 30 }, (_, i) => FIRST + i * 30).filter((m) => !busyAt(m)) : [];
  const ends = (() => {
    if (!f.start) return [];
    const out: number[] = [];
    for (let m = mins(f.start); m < mins(f.start) + data.maxMinutes && m < LAST && !busyAt(m); m += 30) out.push(m + 30);
    return out;
  })();
  useEffect(() => { if (taken && f.start && !starts.includes(mins(f.start))) setF((x) => ({ ...x, start: '', end: '' })); }, [taken]); // eslint-disable-line react-hooks/exhaustive-deps

  const over = !!room && room.capacity > 0 && Number(f.expected) > room.capacity;
  const ready = !!room && !!f.date && !closed && !!f.start && !!f.end && !!f.cellId && !over && (!f.weekly || !!f.until);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const body = { id: f.id, roomId: f.roomId, date: f.date, start: f.start, end: f.end, cellId: f.cellId, expected: Number(f.expected) || 0, weekly: f.weekly, until: f.until };
      onChange(f.id ? await memberApi.spaceEdit(token, body) : await memberApi.spaceBook(token, body));
      toast(f.id ? 'Reservation changed.' : f.weekly ? 'Reserved every week.' : 'Space reserved.');
      setF(blank());
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };
  const cancel = async (b: Booking, following = false) => {
    try { onChange(await memberApi.spaceCancel(token, b.id, following)); toast('Reservation cancelled.'); if (f.id === b.id) setF(blank()); } catch (err) { toast((err as Error).message); }
  };
  const change = (b: Booking) => { setError(''); setF({ id: b.id, roomId: b.roomId, date: b.date, start: b.start, end: b.end, cellId: b.cellId, expected: b.expected ? String(b.expected) : '', weekly: false, until: '' }); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  if (!data.cells.length) return <Empty>{data.admin ? <>There are no cells yet. Add one under <Link className="font-semibold text-accent-600" to="/leader/cells">Pastoral → Cells</Link>.</> : 'Spaces are reserved by a cell’s leader.'}</Empty>;
  if (!rooms.length) return <Empty>No spaces can be reserved right now.</Empty>;
  return (
    <>
      <Card title={f.id ? 'Change a reservation' : 'Reserve a space'} description={`For a cell meeting or Bible study, up to ${data.maxMinutes / 60} hours. Open on ${openDays}.`}>
        <form onSubmit={save} className="grid gap-4" aria-label="Reserve a space">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Space" htmlFor="sp-room" hint={room ? [room.location, room.capacity ? `Holds ${room.capacity}` : ''].filter(Boolean).join(' · ') : undefined}>
              <Select id="sp-room" value={f.roomId} onChange={(e) => setF({ ...f, roomId: e.target.value, start: '', end: '' })}>{rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select>
            </Field>
            <Field label="Date" htmlFor="sp-date">
              <Input id="sp-date" type="date" required min={data.today} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value, start: '', end: '' })} />
            </Field>
          </div>
          {closed && <ErrorText>Cells can’t reserve a space on {DAYS[dowOf(f.date)]}s. Pick one of: {openDays}.</ErrorText>}
          {!closed && f.date && taken && !starts.length && <ErrorText>{room?.name} is fully reserved that day. Try another space or day.</ErrorText>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Start" htmlFor="sp-start" hint={!f.date ? 'Pick a date first.' : !closed && !taken ? 'Checking what’s open…' : undefined}>
              <Select id="sp-start" required disabled={!starts.length} value={f.start} onChange={(e) => { const s = mins(e.target.value); setF({ ...f, start: e.target.value, end: !busyAt(s + 30) && s + 60 <= LAST && data.maxMinutes >= 60 ? hhmm(s + 60) : hhmm(s + 30) }); }}>
                <option value="">Choose a time</option>
                {starts.map((m) => <option key={m} value={hhmm(m)}>{clock(hhmm(m))}</option>)}
              </Select>
            </Field>
            <Field label="End" htmlFor="sp-end">
              <Select id="sp-end" required disabled={!ends.length} value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })}>
                {!ends.length && <option value="">—</option>}
                {ends.map((m) => <option key={m} value={hhmm(m)}>{clock(hhmm(m))}</option>)}
              </Select>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Cell" htmlFor="sp-cell">
              <Select id="sp-cell" value={f.cellId} onChange={(e) => setF({ ...f, cellId: e.target.value })}>{data.cells.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
            </Field>
            <Field label="How many people you expect" htmlFor="sp-expected">
              <Input id="sp-expected" type="number" min={0} inputMode="numeric" value={f.expected} onChange={(e) => setF({ ...f, expected: e.target.value })} />
            </Field>
          </div>
          {over && <ErrorText>{room!.name} holds {room!.capacity} people. Pick a larger space.</ErrorText>}
          {!f.id && (
            <>
              <Switch label="Repeat every week" description="Reserves the same space and time each week until the last date." checked={f.weekly} onChange={(e) => setF({ ...f, weekly: e.target.checked })} />
              {f.weekly && <Field label="Last date" htmlFor="sp-until" hint="If any week is already taken, nothing is reserved and you’ll see which week."><Input id="sp-until" type="date" required min={f.date || data.today} value={f.until} onChange={(e) => setF({ ...f, until: e.target.value })} /></Field>}
            </>
          )}
          {error && <ErrorText>{error}</ErrorText>}
          <div className="flex gap-2">
            <Button type="submit" variant="primary" disabled={!ready || busy}>{busy ? 'Saving…' : f.id ? 'Save changes' : 'Reserve'}</Button>
            {f.id && <Button onClick={() => { setF(blank()); setError(''); }}>Cancel</Button>}
          </div>
        </form>
      </Card>
      <Card title="Your reservations">
        {!data.bookings.length ? <Empty>Nothing reserved. A reservation is optional: only book when your cell needs a space at church.</Empty> : (
          <ul className="divide-y divide-gray-100 dark:divide-white/5">
            {data.bookings.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-gray-900 dark:text-white">{b.room} · {when(b)}</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">{b.cell}{b.expected ? ` · ${b.expected} expected` : ''}{b.weekly ? ' · repeats weekly' : ''}</p>
                </div>
                <Button size="sm" onClick={() => change(b)}>Change</Button>
                <ConfirmButton size="sm" onConfirm={() => cancel(b)}>Cancel</ConfirmButton>
                {b.weekly && <ConfirmButton size="sm" onConfirm={() => cancel(b, true)}>Cancel this and later weeks</ConfirmButton>}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

/** Admin → Rooms: the rooms, which days cells may reserve, and every reservation coming up. */
export function RoomsPage() {
  const { token, signedIn } = useMember();
  const toast = useToast();
  const [d, setD] = useState<SpacesData | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { if (token) memberApi.spaces(token).then(setD, (e) => setError((e as Error).message)); }, [token]);
  const run = async (p: Promise<SpacesData>, done: string) => { try { setD(await p); toast(done); } catch (e) { toast((e as Error).message); } };
  return (
    <PageFrame>
      <h1 className="text-2xl/7 font-bold text-gray-900 sm:text-3xl sm:tracking-tight dark:text-white">Rooms</h1>
      {!signedIn || !token ? <Empty>Please <Link className="font-semibold text-accent-600" to="/signin?next=/rooms">sign in</Link>.</Empty> : error ? <Empty>{error}</Empty> : !d ? <Empty>Loading…</Empty> : !d.admin ? <Empty>Only an admin can change the rooms.</Empty> : (
        <>
          <Card title="Rooms" description="Cells can reserve a room only when “Cells can reserve” is on. Services stay in the Main Auditorium.">
            <ul className="grid gap-4">
              {d.rooms.map((r) => <RoomRow key={r.id} room={r} onSave={(b) => run(memberApi.roomSave(token, b), 'Room saved.')} onRemove={() => run(memberApi.roomRemove(token, r.id), 'Room removed.')} />)}
              <RoomRow room={null} onSave={(b) => run(memberApi.roomSave(token, b), 'Room added.')} />
            </ul>
          </Card>
          <Card title="Days closed to cells" description="Cell leaders can’t reserve a space on these days.">
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {DAYS.map((name, i) => <Checkbox key={name} label={name} checked={d.blockedDays.includes(i)} onChange={(e) => run(memberApi.spaceDays(token, e.target.checked ? [...d.blockedDays, i] : d.blockedDays.filter((x) => x !== i)), 'Days saved.')} />)}
            </div>
          </Card>
          <Card title="Reservations coming up">
            {!d.all.length ? <Empty>No cell has reserved a space.</Empty> : (
              <ul className="divide-y divide-gray-100 dark:divide-white/5">
                {d.all.map((b) => (
                  <li key={b.id} className="flex flex-wrap items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-gray-900 dark:text-white">{b.room} · {when(b)}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">{b.cell}{b.expected ? ` · ${b.expected} expected` : ''}{b.weekly ? ' · repeats weekly' : ''}</p>
                    </div>
                    <ConfirmButton size="sm" onConfirm={() => run(memberApi.spaceCancel(token, b.id), 'Reservation cancelled.')}>Cancel</ConfirmButton>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </PageFrame>
  );
}

function RoomRow({ room, onSave, onRemove }: { room: Room | null; onSave: (b: Record<string, unknown>) => void; onRemove?: () => void }) {
  const start = () => ({ name: room?.name || '', location: room?.location || '', capacity: room?.capacity ? String(room.capacity) : '', bookable: room ? room.bookable : true });
  const [f, setF] = useState(start);
  useEffect(() => setF(start()), [room]); // eslint-disable-line react-hooks/exhaustive-deps
  const key = room?.id || 'new';
  const submit = (e: FormEvent) => { e.preventDefault(); onSave({ id: room?.id, name: f.name, location: f.location, capacity: Number(f.capacity) || 0, bookable: f.bookable }); if (!room) setF({ name: '', location: '', capacity: '', bookable: true }); };
  return (
    <li>
      <form onSubmit={submit} className="grid gap-3 rounded-xl bg-gray-50 p-4 dark:bg-white/5" aria-label={room ? room.name : 'Add a room'}>
        {!room && <p className="text-sm font-semibold text-gray-900 dark:text-white">Add a room</p>}
        <div className="grid gap-3 sm:grid-cols-[2fr_2fr_1fr]">
          <Field label="Name" htmlFor={`rn-${key}`}><Input id={`rn-${key}`} required maxLength={60} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Location" htmlFor={`rl-${key}`}><Input id={`rl-${key}`} maxLength={120} value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} /></Field>
          <Field label="Capacity" htmlFor={`rc-${key}`}><Input id={`rc-${key}`} type="number" min={0} inputMode="numeric" value={f.capacity} onChange={(e) => setF({ ...f, capacity: e.target.value })} /></Field>
        </div>
        <Checkbox label="Cells can reserve this room" checked={f.bookable} onChange={(e) => setF({ ...f, bookable: e.target.checked })} />
        <div className="flex gap-2">
          <Button type="submit" variant="primary" size="sm">{room ? 'Save' : 'Add room'}</Button>
          {onRemove && <ConfirmButton size="sm" onConfirm={onRemove}>Remove</ConfirmButton>}
        </div>
      </form>
    </li>
  );
}
