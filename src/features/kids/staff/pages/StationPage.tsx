import { useEffect } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, Empty, PageHeader } from '@/components/ui/Card';
import { CheckIcon, PrinterIcon } from '@/components/ui/icons';
import { cn } from '@/lib/cn';
import { useKids } from '../KidsContext';

/**
 * Leave this page open on the computer connected to the label printer. When a family checks in,
 * on their phone or at the desk, their labels and pickup pass print here on their own.
 */
export function StationPage() {
  const { data, station, setStation, queue, printWaiting, reprint, setFast } = useKids();
  const q = queue();
  const waiting = q.filter((x) => x.waiting.length), done = q.filter((x) => x.printed.length);
  const names = (list: typeof q[number]['waiting']) => list.map((e) => e.name).join(', ');

  // While the station runs, check for new check-ins every few seconds and print anything waiting.
  useEffect(() => { setFast(station); return () => setFast(false); }, [station, setFast]);
  useEffect(() => { if (station && waiting.length) printWaiting(); }, [station, data, waiting.length, printWaiting]);

  return (
    <>
      <PageHeader title="Print station" description="Keep this tab in front; it pauses while the page is hidden." />
      <Card className={cn(station && 'ring-2 ring-emerald-500')} title="Automatic printing" aside={station ? <Badge tone="g" icon={<CheckIcon className="size-3" />}>On</Badge> : <Badge tone="y" dot>Off</Badge>}>
        <p className="text-sm text-gray-600 dark:text-gray-300">When a family checks in, their labels and pickup pass print here by themselves.</p>
        <Button variant={station ? 'secondary' : 'primary'} className="mt-4" onClick={() => setStation(!station)}><PrinterIcon className="size-4.5" />{station ? 'Stop the print station' : 'Start the print station'}</Button>
        {station && <p className="mt-3 text-sm text-gray-500">{waiting.length ? 'Printing…' : 'Waiting for the next check-in.'}</p>}
      </Card>
      <Card title="Waiting to print" aside={<span className="text-sm text-gray-500">{waiting.length}</span>}>
        <ul className="divide-y divide-gray-100 dark:divide-white/5">
          {waiting.map((x) => (
            <li key={x.f.id} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1"><p className="font-medium">{x.f.parent}</p><p className="text-xs text-gray-500">Code {x.f.code} · {names(x.waiting)}</p></div>
              {!station && <Button size="sm" onClick={() => printWaiting(x.f.id)}>Print now</Button>}
            </li>
          ))}
        </ul>
        {!waiting.length && <Empty>Nothing is waiting.</Empty>}
      </Card>
      <Card title="Printed today" aside={<span className="text-sm text-gray-500">{done.length}</span>}>
        <ul className="divide-y divide-gray-100 dark:divide-white/5">
          {done.map((x) => (
            <li key={x.f.id} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1"><p className="font-medium">{x.f.parent}</p><p className="text-xs text-gray-500">Code {x.f.code} · {names(x.printed)}</p></div>
              <Button size="sm" onClick={() => reprint(x.f.id)}>Print again</Button>
            </li>
          ))}
        </ul>
        {!done.length && <Empty>Nothing has printed yet.</Empty>}
      </Card>
      <Card title="Printing without a pop-up">
        <p className="text-sm text-gray-600 dark:text-gray-300">Browsers ask before each print unless told otherwise. On the station computer, set the label printer as the default printer and open Chrome with kiosk printing turned on (the <b>--kiosk-printing</b> option on its shortcut). Labels then print with no window to click.</p>
      </Card>
    </>
  );
}
