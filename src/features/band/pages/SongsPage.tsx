import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Card, Empty, PageHeader } from '@/components/ui/Card';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
import { Field, Input, Textarea } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import { useBand, type Song } from '../BandContext';
import { SongLinks, songMeta } from '../SongLinks';

const BLANK: Partial<Song> = { title: '', artist: '', key: '', bpm: '', chartLink: '', tabLink: '', video: '', notes: '' };

/** The song library: key, tempo, links, video guides and uploaded charts. */
export function SongsPage() {
  const { data, act } = useBand();
  const toast = useToast();
  const [editing, setEditing] = useState<Partial<Song>>(BLANK);
  const set = (k: keyof Song) => (e: { target: { value: string } }) => setEditing({ ...editing, [k]: e.target.value });
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await act({ action: 'saveSong', song: editing }, 'Song saved.')) setEditing(BLANK);
  };
  const upload = (songId: string, file: File | undefined) => {
    if (!file) return;
    if (file.size > 3_000_000) return toast('That file is too large. Keep charts under 3 MB.');
    const r = new FileReader();
    r.onload = () => act({ action: 'uploadChart', songId, name: file.name, type: file.type, data: String(r.result).split(',')[1] }, 'Chart uploaded.');
    r.readAsDataURL(file);
  };
  const field = (k: keyof Song, label: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Field label={label} htmlFor={'s-' + k}><Input id={'s-' + k} value={(editing[k] as string) || ''} onChange={set(k)} {...extra} /></Field>
  );

  return (
    <>
      <PageHeader title="Songs and charts" description={`${data.songs.length} song${data.songs.length === 1 ? '' : 's'}`} />
      {data.editor && (
        <Card title={editing.id ? `Edit ${editing.title}` : 'Add a song'} description="After saving, use Upload chart on the song to attach a PDF or picture.">
          <form className="grid gap-4" onSubmit={save}>
            <div className="grid gap-4 sm:grid-cols-2">{field('title', 'Title', { maxLength: 100, required: true })}{field('artist', 'Artist', { maxLength: 80 })}</div>
            <div className="grid grid-cols-2 gap-4">{field('key', 'Key', { maxLength: 12, placeholder: 'G' })}{field('bpm', 'Tempo (bpm)', { maxLength: 8, inputMode: 'numeric' })}</div>
            <div className="grid gap-4 sm:grid-cols-3">{field('chartLink', 'Chart link', { placeholder: 'https://', maxLength: 300 })}{field('tabLink', 'Tabs link', { placeholder: 'https://', maxLength: 300 })}{field('video', 'YouTube video guide', { placeholder: 'YouTube link', maxLength: 300 })}</div>
            <Field label="Notes" htmlFor="s-notes"><Textarea id="s-notes" maxLength={1000} placeholder="Arrangement, who leads, capo and so on" value={editing.notes || ''} onChange={set('notes')} /></Field>
            <div className="flex gap-2"><Button variant="primary" type="submit">Save song</Button>{editing.id && <Button onClick={() => setEditing(BLANK)}>Cancel</Button>}</div>
          </form>
        </Card>
      )}
      <Card>
        <ul className="divide-y divide-gray-100 dark:divide-white/5">
          {data.songs.map((s) => (
            <li key={s.id} className="grid gap-2 py-4 first:pt-0 last:pb-0">
              <div className="flex items-start justify-between gap-3">
                <div><p className="font-semibold">{s.title}</p><p className="text-xs text-gray-500">{songMeta(s)}</p></div>
                {data.editor && <Button size="sm" onClick={() => { setEditing(s); scrollTo({ top: 0, behavior: 'smooth' }); }}>Edit</Button>}
              </div>
              {s.notes && <p className="text-sm text-gray-700 dark:text-gray-300">{s.notes}</p>}
              <SongLinks song={s} />
              {data.editor && (
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <label className="cursor-pointer font-semibold text-accent-600 hover:underline">
                    {s.chart ? 'Replace chart' : 'Upload chart'}
                    <input type="file" accept="application/pdf,image/png,image/jpeg" className="sr-only" onChange={(e) => upload(s.id, e.target.files?.[0])} />
                  </label>
                  {s.chart && <><span className="text-gray-500">{s.chart.name}</span><ConfirmButton variant="link" className="text-rose-600" confirmLabel="Tap again to remove" onConfirm={() => act({ action: 'removeChart', songId: s.id }, 'Chart removed.')}>Remove chart</ConfirmButton></>}
                  <ConfirmButton variant="link" className="ml-auto text-rose-600" confirmLabel="Tap again to delete" onConfirm={() => act({ action: 'removeSong', id: s.id }, 'Song deleted.')}>Delete song</ConfirmButton>
                </div>
              )}
            </li>
          ))}
        </ul>
        {!data.songs.length && <Empty>No songs yet.</Empty>}
      </Card>
    </>
  );
}
