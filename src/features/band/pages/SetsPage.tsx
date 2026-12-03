import { TeamNeeds } from '@/features/calendar/TeamNeeds';
import { useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, Empty, PageHeader } from '@/components/ui/Card';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
import { Input, Select } from '@/components/ui/Field';
import { ChevronDownIcon, XIcon } from '@/components/ui/icons';
import { useToast } from '@/components/ui/Toast';
import { dayName } from '@/lib/dates';
import { useBand, type BandSet } from '../BandContext';
import { SongLinks, songMeta } from '../SongLinks';

/** Upcoming services with their setlist and who's playing. Leaders edit each one. */
export function SetsPage() {
  const { data, act } = useBand();
  const [open, setOpen] = useState<string | null>(null);
  const [nw, setNw] = useState({ date: '', title: '' });
  const upcoming = data.sets.filter((s) => s.date >= data.today);
  const past = data.sets.filter((s) => s.date < data.today).reverse().slice(0, 8);
  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (await act({ action: 'saveSet', set: nw }, 'Service added. Tap Edit to choose songs and players.')) setNw({ date: '', title: '' });
  };
  return (
    <>
      <TeamNeeds team="band" />
      <PageHeader title="Schedule and setlists" description="What we’re playing at each service, and who’s on." />
      {data.editor && (
        <Card title="Add a service">
          <form className="grid gap-2 sm:grid-cols-[auto_1fr_auto]" onSubmit={add}>
            <Input type="date" aria-label="Service date" required value={nw.date} onChange={(e) => setNw({ ...nw, date: e.target.value })} />
            <Input aria-label="Service name" placeholder="Name (optional), like Sunday AM" maxLength={80} value={nw.title} onChange={(e) => setNw({ ...nw, title: e.target.value })} />
            <Button variant="primary" type="submit">Add service</Button>
          </form>
        </Card>
      )}
      {upcoming.map((s) => <SetCard key={s.id} set={s} editing={open === s.id} onToggle={() => setOpen(open === s.id ? null : s.id)} />)}
      {!upcoming.length && <Card><Empty>No upcoming services yet.</Empty></Card>}
      {past.length > 0 && (
        <Card title="Past services">
          <ul className="divide-y divide-gray-100 dark:divide-white/5">
            {past.map((s) => <li key={s.id} className="flex justify-between gap-3 py-2 text-sm"><span>{dayName(s.date)}{s.title ? ` · ${s.title}` : ''}</span><span className="text-gray-500">{s.songs.length} song{s.songs.length === 1 ? '' : 's'}</span></li>)}
          </ul>
        </Card>
      )}
    </>
  );
}

function SetCard({ set: s, editing, onToggle }: { set: BandSet; editing: boolean; onToggle: () => void }) {
  const { data, act } = useBand();
  const toast = useToast();
  const songOf = (id: string) => data.songs.find((x) => x.id === id);
  const memberName = (id: string) => data.members.find((m) => m.id === id)?.name || 'Former member';
  const addable = data.songs.filter((x) => !s.songs.includes(x.id));
  const players = data.members.filter((m) => !s.players.some((p) => p.id === m.id));
  const [song, setSong] = useState('');
  const [player, setPlayer] = useState('');
  const setSongs = (songs: string[]) => act({ action: 'setSongs', setId: s.id, songs });
  const setPlayers = (list: BandSet['players']) => act({ action: 'setPlayers', setId: s.id, players: list });

  return (
    <Card title={dayName(s.date)} description={s.title || undefined} aside={data.editor ? <Button size="sm" onClick={onToggle}>{editing ? 'Done' : 'Edit'}</Button> : undefined}>
      {s.notes && <p className="mb-3 text-sm">{s.notes}</p>}
      <h3 className="text-sm font-semibold text-gray-500">Setlist</h3>
      <ol className="mt-2 grid gap-3">
        {s.songs.map((id, i) => {
          const x = songOf(id);
          if (!x) return null;
          return (
            <li key={id} className="grid gap-2 rounded-xl bg-gray-50 p-3 dark:bg-white/5">
              <div className="flex items-start justify-between gap-3">
                <div><p className="font-semibold">{i + 1}. {x.title}</p><p className="text-xs text-gray-500">{songMeta(x)}</p></div>
                {editing && (
                  <div className="flex items-center gap-1">
                    <button type="button" aria-label={`Move ${x.title} up`} disabled={!i} onClick={() => { const l = [...s.songs]; [l[i - 1], l[i]] = [l[i], l[i - 1]]; setSongs(l); }} className="grid size-8 place-items-center rounded-full hover:bg-gray-200 disabled:opacity-30 dark:hover:bg-white/10"><ChevronDownIcon className="size-4 rotate-180" /></button>
                    <Button variant="link" className="text-rose-600" onClick={() => setSongs(s.songs.filter((_, j) => j !== i))}>Remove</Button>
                  </div>
                )}
              </div>
              {!editing && <SongLinks song={x} />}
            </li>
          );
        })}
      </ol>
      {!s.songs.length && <Empty>No songs chosen yet.</Empty>}
      {editing && (
        <div className="mt-3 flex gap-2">
          <Select aria-label="Song to add" value={song} onChange={(e) => setSong(e.target.value)}>
            <option value="">Pick a song</option>
            {addable.map((x) => <option key={x.id} value={x.id}>{x.title}{x.key ? ` (${x.key})` : ''}</option>)}
          </Select>
          <Button onClick={() => (song ? setSongs([...s.songs, song]).then(() => setSong('')) : toast(data.songs.length ? 'Pick a song first.' : 'Add songs on the Songs and charts page first.'))}>Add song</Button>
        </div>
      )}
      <h3 className="mt-5 text-sm font-semibold text-gray-500">Who’s playing</h3>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {s.players.map((p, i) => (
          <Badge key={p.id} tone="g" className="text-[13px]">
            {memberName(p.id)}{p.part ? ` · ${p.part}` : ''}
            {editing && <button type="button" aria-label={`Remove ${memberName(p.id)}`} onClick={() => setPlayers(s.players.filter((_, j) => j !== i))} className="-mr-1 ml-0.5 rounded-full p-0.5 hover:bg-emerald-200"><XIcon className="size-3" /></button>}
          </Badge>
        ))}
        {!s.players.length && <span className="text-sm text-gray-500">Nobody scheduled yet.</span>}
      </div>
      {editing && (
        <>
          <div className="mt-3 flex gap-2">
            <Select aria-label="Band member" value={player} onChange={(e) => setPlayer(e.target.value)}>
              <option value="">Pick a member</option>
              {players.map((m) => {
                const away = data.busy[s.date]?.[m.id];
                return <option key={m.id} value={m.id} disabled={!!away}>{m.name}{away ? ` (${away})` : m.part ? ` · ${m.part}` : ''}</option>;
              })}
            </Select>
            <Button onClick={() => {
              const m = data.members.find((x) => x.id === player);
              if (!m) return toast(data.members.length ? 'Pick a member first.' : 'Add band members on the Members page first.');
              setPlayers([...s.players, { id: m.id, part: m.part }]).then(() => setPlayer(''));
            }}>Add</Button>
          </div>
          <ConfirmButton variant="link" className="mt-4 text-rose-600" confirmLabel="Tap again to delete" onConfirm={() => act({ action: 'removeSet', id: s.id }, 'Service deleted.')}>Delete this service</ConfirmButton>
        </>
      )}
    </Card>
  );
}
