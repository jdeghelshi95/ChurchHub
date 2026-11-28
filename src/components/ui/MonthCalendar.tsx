import type { ReactNode } from 'react';
import { addMonths, monthGrid, monthName, monthOnly, thisMonth } from '@/lib/dates';
import { ChevronLeftIcon, ChevronRightIcon } from './icons';

/** Previous / next month buttons, plus a Today button when another month is showing. */
export function MonthNav({ month, onChange, compact }: { month: string; onChange: (m: string) => void; compact?: boolean }) {
  const btn = 'grid size-8 place-items-center rounded-full text-gray-600 transition hover:bg-white hover:shadow-sm active:scale-90 dark:text-gray-300 dark:hover:bg-white/10';
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className={compact ? 'text-base font-semibold text-gray-900 dark:text-white' : 'text-2xl font-semibold tracking-tight text-gray-900 dark:text-white'}>
        {compact ? monthName(month) : <>{monthOnly(month)} <span className="text-rose-500">{month.slice(0, 4)}</span></>}
      </h2>
      <div className="flex items-center rounded-full bg-gray-100 p-0.5 dark:bg-white/10">
        {month !== thisMonth() && (
          <button type="button" onClick={() => onChange(thisMonth())} className="rounded-full px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-white hover:shadow-sm dark:text-gray-200 dark:hover:bg-white/10">
            Today
          </button>
        )}
        <button type="button" aria-label="Previous month" onClick={() => onChange(addMonths(month, -1))} className={btn}><ChevronLeftIcon className="size-4" /></button>
        <button type="button" aria-label="Next month" onClick={() => onChange(addMonths(month, 1))} className={btn}><ChevronRightIcon className="size-4" /></button>
      </div>
    </div>
  );
}

/** A month laid out Sunday to Saturday. renderDay draws each date's cell. */
export function MonthGrid({ month, renderDay, weekdays = 'narrow' }: { month: string; renderDay: (date: string) => ReactNode; weekdays?: 'narrow' | 'short' }) {
  const names = weekdays === 'narrow' ? ['S', 'M', 'T', 'W', 'T', 'F', 'S'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return (
    <div className="grid grid-cols-7 text-center">
      {names.map((w, i) => <span key={i} className="pb-2 text-[11px] font-semibold tracking-wide text-gray-400">{w}</span>)}
      {monthGrid(month).map((d, i) => (d ? <div key={d} className="min-w-0">{renderDay(d)}</div> : <span key={'b' + i} />))}
    </div>
  );
}

/** A small key explaining calendar colours. */
export function Legend({ items }: { items: { swatch: ReactNode; label: ReactNode }[] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-gray-500 dark:text-gray-400">
      {items.map((it, i) => <span key={i} className="inline-flex items-center gap-1.5">{it.swatch}{it.label}</span>)}
    </div>
  );
}
