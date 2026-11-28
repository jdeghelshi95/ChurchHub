import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card, Empty, PageHeader } from '@/components/ui/Card';
import { Select } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import { dayName, today } from '@/lib/dates';
import { useLeaderData } from '../LeaderContext';
import { REMINDER_FONTS, drawReminder } from './drawReminder';

/** A picture of one service's lineup to share in a group chat. */
export function ReminderPage() {
  const { sel } = useLeaderData();
  const toast = useToast();
  const now = today();
  const dates = sel.allServices().filter((s) => s.date >= now).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 10);
  const [date, setDate] = useState(dates[0]?.date || '');
  const s = dates.find((x) => x.date === date) || dates[0];
  const canvas = useRef<HTMLCanvasElement>(null);
  const [blob, setBlob] = useState<Blob | null>(null);

  useEffect(() => {
    if (!s || !canvas.current) return;
    const c = canvas.current;
    const paint = () => {
      drawReminder(c, s, (r) => {
        const id = s.slots[r];
        const gone = !!id && sel.answerOf(id, s.date, r)?.a === 'no';
        return { name: !id ? 'Open' : gone ? 'Needs cover' : sel.nameOf(id), missing: !id || gone };
      });
      c.toBlob((b) => setBlob(b), 'image/png');
    };
    paint();
    // Redraw once the fonts have loaded, so the picture uses them.
    Promise.all(REMINDER_FONTS.map((f) => document.fonts?.load(f))).then(paint, () => {});
  }, [s, sel]);

  if (!s) return <Card><Empty>No upcoming services yet. Add a month on the Schedule page first.</Empty></Card>;
  const file = () => new File([blob!], `team-${s.date}.png`, { type: 'image/png' });
  const canShare = typeof navigator.canShare === 'function' && navigator.canShare({ files: [new File(['x'], 'x.png', { type: 'image/png' })] });
  const ready = (fn: () => void) => () => (blob ? fn() : toast('The image is still loading. Try again.'));

  return (
    <>
      <PageHeader title="Reminder image" description="Starts on today, or the next service if there’s none today. Anyone who said they can’t serve shows as Needs cover instead of their name." />
      <Card>
        <Select aria-label="Service date" value={s.date} onChange={(e) => setDate(e.target.value)}>
          {dates.map((x) => <option key={x.date} value={x.date}>{x.date === now ? 'Today, ' : ''}{dayName(x.date)}</option>)}
        </Select>
        <canvas ref={canvas} role="img" aria-label={`Schedule picture for ${dayName(s.date)}`} className="mx-auto mt-4 block h-auto w-full max-w-md rounded-2xl shadow-lg ring-1 ring-gray-900/10" />
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {canShare && <Button variant="primary" onClick={ready(async () => { try { await navigator.share({ files: [file()] }); } catch (e) { if ((e as Error).name !== 'AbortError') toast('Sharing didn’t work. Try Save image.'); } })}>Share</Button>}
          <Button variant={canShare ? 'secondary' : 'primary'} onClick={ready(() => {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob!);
            a.download = file().name;
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 5000);
          })}>Save image</Button>
          {'ClipboardItem' in window && <Button onClick={ready(async () => {
            try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob! })]); toast('Copied. Paste it into your message.'); } catch { toast('Copying was blocked by this browser. Try Save image.'); }
          })}>Copy image</Button>}
        </div>
      </Card>
    </>
  );
}
