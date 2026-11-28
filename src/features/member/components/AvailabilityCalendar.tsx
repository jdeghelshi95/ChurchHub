import { useRef, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Legend, MonthGrid } from '@/components/ui/MonthCalendar';
import { Segmented } from '@/components/ui/Segmented';
import { CheckIcon, XIcon } from '@/components/ui/icons';
import { useToast } from '@/components/ui/Toast';
import { addMonths, bitOf, dayName, monthOnly, thisMonth, today } from '@/lib/dates';
import { cn } from '@/lib/cn';
import { useMember } from '../MemberContext';
import { memberApi } from '../memberApi';

/**
 * The volunteer's next three months. Their usual days show green; tapping one marks it can't serve.
 * Tapping any other service day offers it as an extra day.
 */
export function AvailabilityCalendar() {
  const { data, token, patch, reload } = useMember();
  const toast = useToast();
  const months = [0, 1, 2].map((i) => addMonths(thisMonth(), i));
  const [month, setMonth] = useState(months[0]);
  // Saves go one after another, so quick taps can't overtake each other.
  const queue = useRef(Promise.resolve());
  if (!data || !token) return null;

  const mine = new Set(data.months.flatMap((m) => m.services).filter((s) => Object.values(s.slots).some((v) => v.me)).map((s) => s.date));
  const isOpen = (d: string) => {
    const b = bitOf(d);
    return b !== undefined && d >= today() && (b !== 3 || data.canMon);
  };
  const closed = (d: string) => !!data.closeAt[d] && Date.now() >= data.closeAt[d];

  const toggle = (d: string) => {
    const off = { ...data.off }, on = { ...data.on };
    const usual = data.days[bitOf(d)!] === '1';
    if (off[d]) delete off[d];
    else if (usual) off[d] = 1;
    else if (on[d]) delete on[d];
    else on[d] = 1;
    patch({ off, on });
    queue.current = queue.current
      .then(() => memberApi.setDays(token, off, on))
      .then((r) => {
        toast(r.swapped ? 'Saved. Someone else has been asked to cover your spot.' : 'Saved.');
        if (r.swapped) reload();
      })
      .catch((e) => { toast(e.message); reload(); });
  };

  return (
    <Card title="Days I can serve" description="Tap a green day if you can’t serve it. Tap a blank service day to offer it. You can mark can’t serve until 12 hours before setup.">
      <Segmented className="mb-4" label="Month" value={month} onChange={setMonth} options={months.map((m) => ({ value: m, label: monthOnly(m) }))} />
      <MonthGrid
        month={month}
        weekdays="short"
        renderDay={(d) => {
          const n = Number(d.slice(8));
          if (!isOpen(d)) return <span className="grid min-h-13 place-items-center text-sm text-gray-300 tabular-nums dark:text-gray-600">{n}</span>;
          const o = !!data.off[d], e = !!data.on[d], usual = data.days[bitOf(d)!] === '1', shut = closed(d) && usual && !o;
          const [cls, icon, label] = o
            ? ['bg-rose-50 text-rose-700 dark:bg-rose-400/10 dark:text-rose-300', <XIcon className="size-3.5" />, 'Can’t serve']
            : shut
              ? ['bg-amber-50 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300', null, 'Closed']
              : usual || e
                ? ['bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300', <CheckIcon className="size-3.5" />, usual ? 'Can serve' : 'Offered']
                : ['text-gray-700 ring-1 ring-gray-300 ring-dashed dark:text-gray-300 dark:ring-white/15', null, 'Not my usual day'];
          return (
            <button
              type="button"
              disabled={shut}
              aria-pressed={o || e}
              aria-label={`${dayName(d)}: ${label}${mine.has(d) ? ', you are scheduled' : ''}`}
              onClick={() => toggle(d)}
              className={cn('m-0.5 grid min-h-13 w-[calc(100%-4px)] place-items-center content-center gap-0.5 rounded-xl text-sm font-semibold tabular-nums transition active:scale-95', cls, mine.has(d) && 'ring-2 ring-accent-500 dark:ring-accent-400')}
            >
              {n}
              <span className="h-3.5">{icon}</span>
            </button>
          );
        }}
      />
      <div className="mt-4">
        <Legend items={[
          { swatch: <span className="grid size-4 place-items-center rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-400/20"><CheckIcon className="size-3" /></span>, label: 'Can serve' },
          { swatch: <span className="grid size-4 place-items-center rounded bg-rose-100 text-rose-700 dark:bg-rose-400/20"><XIcon className="size-3" /></span>, label: 'Can’t serve' },
          { swatch: <span className="size-4 rounded ring-1 ring-gray-300 ring-dashed" />, label: 'Not my usual day' },
          { swatch: <span className="size-4 rounded ring-2 ring-accent-500" />, label: 'I’m scheduled' },
        ]} />
      </div>
    </Card>
  );
}
