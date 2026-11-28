import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { bandRequest, type Song } from './BandContext';

export const songMeta = (s: Song) => [s.artist, s.key && 'Key ' + s.key, s.bpm && s.bpm + ' bpm'].filter(Boolean).join(' · ');

/** A song's chart, links and video guide. Used in the song list and inside a setlist. */
export function SongLinks({ song }: { song: Song }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const openChart = async () => {
    setBusy(true);
    try {
      const f = await bandRequest<{ data: string; type: string }>({ action: 'file', id: song.chart!.fileId });
      const bytes = Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: f.type }));
      window.open(url, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      toast((e as Error).message);
    }
    setBusy(false);
  };
  const link = 'text-sm font-semibold text-accent-600 hover:underline dark:text-accent-400';
  if (!song.chart && !song.chartLink && !song.tabLink && !song.video) return null;
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-3">
        {song.chart && <Button size="sm" disabled={busy} onClick={openChart}>Open chart</Button>}
        {song.chartLink && <a className={link} href={song.chartLink} target="_blank" rel="noopener noreferrer">Chart link</a>}
        {song.tabLink && <a className={link} href={song.tabLink} target="_blank" rel="noopener noreferrer">Tabs</a>}
      </div>
      {song.video && (
        <details>
          <summary className="cursor-pointer text-sm font-semibold text-accent-600">Video guide</summary>
          <iframe className="mt-2 aspect-video w-full rounded-xl bg-black" src={`https://www.youtube-nocookie.com/embed/${song.video}`} title={song.title} loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
        </details>
      )}
    </div>
  );
}
