import { useState } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/20/solid';
import { Card } from '@/components/ui/Card';
import { RoleTag } from '@/components/RoleTag';
import { dayName, monthName, pickMonth, setupAt, today } from '@/lib/dates';
import type { MemberData } from '@/lib/types';

const initials = (name: string) => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

/**
 * A month calendar (the Tailwind UI calendar with a day's schedule): days with a service are marked, the days
 * you serve stand out, and picking a day lists everyone serving then, with your own roles highlighted.
 */
export function MonthAgenda({ months }: { months: MemberData['months'] }) {
  const list = [...months].sort((a, b) => a.month.localeCompare(b.month));
  const [m, setM] = useState(() => pickMonth(list.map((x) => x.month)));
  const month = list.find((x) => x.month === m) || list[0];
  const services = Object.fromEntries((month?.services || []).map((s) => [s.date, s]));
  const mine = (d: string) => Object.values(services[d]?.slots || {}).some((v) => v.me);
  const [picked, setPicked] = useState(() => (month?.services || []).map((s) => s.date).find((d) => d >= today() && mine(d)) || month?.services[0]?.date || '');
  if (!month) return null;

  // Monday-first grid for the month, padded with the days around it.
  const [y, mo] = month.month.split('-').map(Number);
  const first = new Date(Date.UTC(y, mo - 1, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const daysIn = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const cells = Array.from({ length: Math.ceil((lead + daysIn) / 7) * 7 }, (_, i) => {
    const d = new Date(Date.UTC(y, mo - 1, 1 + i - lead));
    return { date: d.toISOString().slice(0, 10), inMonth: d.getUTCMonth() === mo - 1 };
  });
  const idx = list.findIndex((x) => x.month === month.month);
  const go = (step: number) => { const next = list[idx + step]; if (next) { setM(next.month); setPicked(next.services.find((s) => Object.values(s.slots).some((v) => v.me))?.date || next.services[0]?.date || ''); } };
  const day = services[picked];
  const lineup = day ? Object.entries(day.slots).filter(([, v]) => v.name).sort(([, a], [, b]) => Number(b.me) - Number(a.me)) : [];

  return (
    <Card>
      <div className="md:grid md:grid-cols-2 md:divide-x md:divide-gray-200 dark:md:divide-white/10">
        <div className="md:pr-10">
          <div className="flex items-center">
            <h2 className="flex-auto text-sm font-semibold text-gray-900 dark:text-white">{monthName(month.month)}</h2>
            <button type="button" disabled={idx <= 0} onClick={() => go(-1)} className="-my-1.5 flex flex-none items-center justify-center p-1.5 text-gray-400 hover:text-gray-500 disabled:opacity-30 dark:hover:text-white">
              <span className="sr-only">Previous month</span><ChevronLeftIcon aria-hidden="true" className="size-5" />
            </button>
            <button type="button" disabled={idx >= list.length - 1} onClick={() => go(1)} className="-my-1.5 -mr-1.5 ml-2 flex flex-none items-center justify-center p-1.5 text-gray-400 hover:text-gray-500 disabled:opacity-30 dark:hover:text-white">
              <span className="sr-only">Next month</span><ChevronRightIcon aria-hidden="true" className="size-5" />
            </button>
          </div>
          <div className="mt-8 grid grid-cols-7 text-center text-xs/6 text-gray-500 dark:text-gray-400">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <div key={i}>{d}</div>)}</div>
          <div className="mt-2 grid grid-cols-7 text-sm">
            {cells.map((c, i) => {
              const has = !!services[c.date], serve = has && mine(c.date), sel = c.date === picked, now = c.date === today();
              return (
                <div key={c.date} className={i > 6 ? 'border-t border-gray-200 py-2 dark:border-white/10' : 'py-2'}>
                  <button type="button" disabled={!has} onClick={() => setPicked(c.date)} aria-pressed={sel} aria-label={`${dayName(c.date)}${serve ? ', you serve' : has ? ', service' : ''}`}
                    className={[
                      'relative mx-auto flex size-8 items-center justify-center rounded-full disabled:cursor-default',
                      sel ? (serve ? 'bg-accent-600 font-semibold text-white' : 'bg-gray-900 font-semibold text-white dark:bg-white dark:text-gray-900') :
                        now ? 'font-semibold text-accent-600 dark:text-accent-400' :
                          !c.inMonth ? 'text-gray-400 dark:text-gray-500' : 'text-gray-900 dark:text-white',
                      has && !sel ? 'hover:bg-gray-200 dark:hover:bg-white/10' : '',
                      serve && !sel ? 'ring-2 ring-accent-500 ring-inset' : '',
                    ].join(' ')}>
                    <time dateTime={c.date}>{Number(c.date.slice(8))}</time>
                    {has && !serve && !sel && <span aria-hidden="true" className="absolute bottom-0.5 size-1 rounded-full bg-gray-400" />}
                  </button>
                </div>
              );
            })}
          </div>
          <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500 dark:text-gray-400">
            <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded-full ring-2 ring-accent-500 ring-inset" />You serve</span>
            <span className="inline-flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-gray-400" />Service</span>
          </p>
        </div>
        <section className="mt-10 md:mt-0 md:pl-10">
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">{day ? <>Serving on <time dateTime={picked}>{dayName(picked)}</time></> : 'Pick a day'}</h2>
          {day && <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Setup {setupAt(picked)}</p>}
          <ol className="mt-4 flex flex-col gap-y-1 text-sm/6 text-gray-500 dark:text-gray-400">
            {lineup.map(([role, v]) => (
              <li key={role} className={`flex items-center gap-x-4 rounded-xl px-4 py-2 ${v.me ? 'bg-accent-50 dark:bg-accent-400/10' : 'hover:bg-gray-100 dark:hover:bg-white/5'}`}>
                <span className={`grid size-10 flex-none place-items-center rounded-full text-xs font-semibold ${v.me ? 'bg-accent-600 text-white' : 'bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300'}`}>{initials(v.name)}</span>
                <div className="min-w-0 flex-auto">
                  <p className="truncate text-gray-900 dark:text-white">{v.name}{v.me ? ' (you)' : ''}</p>
                  <RoleTag role={role} className="mt-0.5" />
                </div>
              </li>
            ))}
            {day && !lineup.length && <li className="px-4 py-2">Nobody is scheduled yet.</li>}
          </ol>
        </section>
      </div>
    </Card>
  );
}
