import { useState } from 'react';
import { Combobox, ComboboxButton, ComboboxInput, ComboboxOption, ComboboxOptions } from '@headlessui/react';
import { ChevronDownIcon } from '@heroicons/react/20/solid';
import { cn } from '@/lib/cn';

/** How someone fits a slot, shown as a coloured dot: available, last resort, can't serve, or not choosable. */
export type Fit = 'good' | 'maybe' | 'no' | 'off';
export type PickOption = { id: string; name: string; note?: string; fit?: Fit; disabled?: boolean };
export type PickGroup = { label: string; options: PickOption[] };

const DOT: Record<Fit, string> = { good: 'bg-green-400 dark:bg-green-500', maybe: 'bg-amber-400', no: 'bg-rose-500', off: 'bg-gray-200 dark:bg-white/20' };

/**
 * Chooses a person by typing part of their name (the Tailwind UI combobox). People come in groups, best fit
 * first, with a coloured dot for how well they fit; people who can't be chosen are shown with the reason.
 * The empty choice ("Open") leaves the slot unfilled.
 */
export function PersonPicker({ label, value, onChange, groups, emptyLabel = 'Open', className }: {
  label: string; value: string; onChange: (id: string) => void; groups: PickGroup[]; emptyLabel?: string; className?: string;
}) {
  const [query, setQuery] = useState('');
  const all = groups.flatMap((g) => g.options);
  const selected = all.find((o) => o.id === value) || null;
  const q = query.trim().toLowerCase();
  const shown = groups.map((g) => ({ ...g, options: q ? g.options.filter((o) => o.name.toLowerCase().includes(q)) : g.options })).filter((g) => g.options.length);
  const optionClass = 'cursor-default px-3 py-2 text-gray-900 select-none data-disabled:opacity-50 data-focus:bg-accent-600 data-focus:text-white data-focus:outline-hidden dark:text-gray-300 dark:data-focus:bg-accent-500';

  return (
    <Combobox value={selected} by="id" onChange={(o: PickOption | null) => { setQuery(''); onChange(o?.id || ''); }} immediate>
      <div className={cn('relative', className)}>
        <ComboboxInput aria-label={label} placeholder={emptyLabel}
          className="block min-h-10 w-full rounded-md bg-white py-1.5 pr-10 pl-3 text-base text-gray-900 outline-1 -outline-offset-1 outline-gray-300 placeholder:text-gray-500 focus:outline-2 focus:-outline-offset-2 focus:outline-accent-600 sm:text-sm/6 dark:bg-white/5 dark:text-white dark:outline-white/10 dark:placeholder:text-gray-400 dark:focus:outline-accent-500"
          onChange={(e) => setQuery(e.target.value)} onBlur={() => setQuery('')} displayValue={(o: PickOption | null) => o?.name || ''} />
        <ComboboxButton aria-label={`Show choices for ${label}`} className="absolute inset-y-0 right-0 flex items-center rounded-r-md px-2 focus:outline-hidden">
          <ChevronDownIcon className="size-5 text-gray-400" aria-hidden="true" />
        </ComboboxButton>
        <ComboboxOptions transition anchor="bottom start"
          className="z-50 mt-1 max-h-72 w-(--input-width) min-w-64 overflow-auto rounded-md bg-white py-1 text-base shadow-lg outline outline-black/5 [--anchor-gap:4px] data-leave:transition data-leave:duration-100 data-leave:ease-in data-closed:data-leave:opacity-0 sm:text-sm dark:bg-gray-800 dark:shadow-none dark:-outline-offset-1 dark:outline-white/10">
          {!q && <ComboboxOption value={null} className={optionClass}><span className="ml-5 italic">{emptyLabel}</span></ComboboxOption>}
          {shown.map((g) => (
            <div key={g.label}>
              <p className="px-3 pt-2 pb-1 text-xs font-semibold text-gray-500 dark:text-gray-400">{g.label}</p>
              {g.options.map((o) => (
                <ComboboxOption key={o.id} value={o} disabled={o.disabled} className={optionClass}>
                  <div className="flex items-center">
                    <span className={cn('inline-block size-2 shrink-0 rounded-full', DOT[o.fit || 'good'])} aria-hidden="true" />
                    <span className="ml-3 block truncate">{o.name}</span>
                    {o.note && <span className="ml-auto pl-3 text-xs whitespace-nowrap opacity-70">{o.note}</span>}
                  </div>
                </ComboboxOption>
              ))}
            </div>
          ))}
          {q && !shown.length && <p className="px-3 py-2 text-sm text-gray-500">Nobody matches “{query}”.</p>}
        </ComboboxOptions>
      </div>
    </Combobox>
  );
}
