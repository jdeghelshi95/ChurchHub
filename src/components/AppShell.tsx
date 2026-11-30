import { useState, type ComponentType, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router';
import { Combobox, ComboboxInput, ComboboxOption, ComboboxOptions, Dialog, DialogBackdrop, DialogPanel, TransitionChild } from '@headlessui/react';
import { ArrowPathIcon, ArrowRightStartOnRectangleIcon, Bars3Icon, HomeIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { MagnifyingGlassIcon } from '@heroicons/react/20/solid';
import { TEAMS, type TeamId } from '@/lib/roles';
import { cn } from '@/lib/cn';
import { MINISTRY_PATH } from './MinistrySwitcher';
import { ThemePicker } from './ThemePicker';
import { ChurchIcon, TeamIcon } from './ui/icons';

/** A group of dashboard pages. count shows a badge, like waiting requests or unread messages. */
export type ShellSection = { label: string; icon?: ComponentType<{ className?: string }>; pages: { path: string; label: string; count?: number }[] };

/**
 * The frame around every dashboard, from the Tailwind UI sidebar layout: a sidebar with each section's pages
 * and the ministries (a slide-out drawer on phones), a sticky bar with page search, theme, refresh and sign
 * out, and the page itself.
 */
export function AppShell({
  ministry, eyebrow, title, canSwitch, base, nav, onRefresh, onSignOut, saveTheme, children, wide = true,
}: {
  /** The ministry this dashboard belongs to, for the ministry list. */
  ministry?: TeamId;
  eyebrow: ReactNode;
  title: ReactNode;
  /** Admins move between ministries; everyone else gets a link back to their own schedule. */
  canSwitch?: boolean;
  /** The path the nav's page paths are relative to, like /kids. */
  base?: string;
  nav?: ShellSection[];
  onRefresh?: () => void;
  onSignOut: () => void;
  saveTheme?: (t: string) => Promise<unknown>;
  children: ReactNode;
  wide?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const page = base ? pathname.slice(base.length + 1).split('/')[0] : '';
  const current = nav?.flatMap((s) => s.pages).find((p) => p.path === page);
  const iconBtn = 'grid size-10 place-items-center rounded-full text-gray-500 transition hover:bg-gray-900/5 hover:text-gray-900 active:scale-95 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white';

  const sidebar = (
    <div className="flex grow flex-col gap-y-5 overflow-y-auto border-r border-gray-200 bg-white px-6 pb-4 dark:border-white/10 dark:bg-gray-900">
      <div className="flex h-16 shrink-0 items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-linear-to-br from-accent-400 via-accent-600 to-accent-800 text-white shadow-md shadow-accent-500/30"><ChurchIcon className="size-5" /></span>
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-gray-500 dark:text-gray-400">{eyebrow}</p>
          <p className="truncate text-base font-semibold tracking-tight text-gray-900 dark:text-white">{title}</p>
        </div>
      </div>
      <nav aria-label="Sections" className="flex flex-1 flex-col">
        <ul role="list" className="flex flex-1 flex-col gap-y-7">
          {nav && base && nav.map((section) => (
            <li key={section.label}>
              {nav.length > 1 && (
                <div className="flex items-center gap-2 text-xs/6 font-semibold text-gray-400 dark:text-gray-500">
                  {section.icon && <section.icon className="size-4" />}{section.label}
                </div>
              )}
              <ul role="list" className="-mx-2 mt-1 space-y-1">
                {section.pages.map((p) => (
                  <li key={p.path}>
                    <NavLink to={`${base}/${p.path}`} onClick={() => setOpen(false)}
                      className={({ isActive }) => cn('group flex gap-x-3 rounded-md p-2 pl-3 text-sm/6 font-semibold',
                        isActive ? 'bg-gray-50 text-accent-600 dark:bg-white/5 dark:text-white' : 'text-gray-700 hover:bg-gray-50 hover:text-accent-600 dark:text-gray-300 dark:hover:bg-white/5 dark:hover:text-white')}>
                      {p.label}
                      {p.count ? (
                        <span aria-label={`${p.count} new`} className="ml-auto w-9 min-w-max rounded-full bg-white px-2.5 py-0.5 text-center text-xs/5 font-medium whitespace-nowrap text-gray-600 outline-1 -outline-offset-1 outline-gray-200 dark:bg-gray-900 dark:text-gray-400 dark:outline-white/10">{p.count}</span>
                      ) : null}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </li>
          ))}
          <li>
            <div className="text-xs/6 font-semibold text-gray-400 dark:text-gray-500">{canSwitch ? 'Your ministries' : 'You'}</div>
            <ul role="list" className="-mx-2 mt-2 space-y-1">
              {canSwitch ? TEAMS.map((t) => {
                const on = t.id === ministry;
                return (
                  <li key={t.id}>
                    <Link to={MINISTRY_PATH[t.id as TeamId]} onClick={() => setOpen(false)} aria-current={on ? 'page' : undefined}
                      className={cn('group flex gap-x-3 rounded-md p-2 text-sm/6 font-semibold', on ? 'bg-gray-50 text-accent-600 dark:bg-white/5 dark:text-white' : 'text-gray-700 hover:bg-gray-50 hover:text-accent-600 dark:text-gray-400 dark:hover:bg-white/5 dark:hover:text-white')}>
                      <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-lg border bg-white dark:bg-white/5', on ? 'border-accent-600 text-accent-600 dark:border-white/20 dark:text-white' : 'border-gray-200 text-gray-400 group-hover:border-accent-600 group-hover:text-accent-600 dark:border-white/10 dark:group-hover:border-white/20 dark:group-hover:text-white')}>
                        <TeamIcon team={t.id as TeamId} className="size-3.5" />
                      </span>
                      <span className="truncate">{t.name}</span>
                    </Link>
                  </li>
                );
              }) : (
                <li>
                  <Link to="/" className="group flex gap-x-3 rounded-md p-2 text-sm/6 font-semibold text-gray-700 hover:bg-gray-50 hover:text-accent-600 dark:text-gray-400 dark:hover:bg-white/5 dark:hover:text-white">
                    <HomeIcon aria-hidden="true" className="size-6 shrink-0 text-gray-400 group-hover:text-accent-600 dark:group-hover:text-white" />My schedule
                  </Link>
                </li>
              )}
            </ul>
          </li>
          <li className="-mx-6 mt-auto">
            <button type="button" onClick={onSignOut} className="flex w-full items-center gap-x-4 px-6 py-3 text-sm/6 font-semibold text-gray-900 hover:bg-gray-50 dark:text-white dark:hover:bg-white/5">
              <ArrowRightStartOnRectangleIcon aria-hidden="true" className="size-6 text-gray-400" />Sign out
            </button>
          </li>
        </ul>
      </nav>
    </div>
  );

  return (
    <div className="min-h-dvh">
      <Dialog open={open} onClose={setOpen} className="relative z-50 lg:hidden">
        <DialogBackdrop transition className="fixed inset-0 bg-gray-900/80 transition-opacity duration-300 ease-linear data-closed:opacity-0" />
        <div className="fixed inset-0 flex">
          <DialogPanel transition className="relative mr-16 flex w-full max-w-xs flex-1 transform transition duration-300 ease-in-out data-closed:-translate-x-full">
            <TransitionChild>
              <div className="absolute top-0 left-full flex w-16 justify-center pt-5 duration-300 ease-in-out data-closed:opacity-0">
                <button type="button" onClick={() => setOpen(false)} className="-m-2.5 p-2.5">
                  <span className="sr-only">Close menu</span>
                  <XMarkIcon aria-hidden="true" className="size-6 text-white" />
                </button>
              </div>
            </TransitionChild>
            {sidebar}
          </DialogPanel>
        </div>
      </Dialog>

      <div className="hidden print:hidden lg:fixed lg:inset-y-0 lg:z-50 lg:flex lg:w-72 lg:flex-col">{sidebar}</div>

      <div className="lg:pl-72">
        <div className="sticky top-0 z-40 flex h-16 shrink-0 items-center gap-x-3 border-b border-gray-200 bg-white/85 px-4 backdrop-blur-xl sm:gap-x-4 sm:px-6 lg:px-8 print:hidden dark:border-white/10 dark:bg-gray-900/85">
          <button type="button" onClick={() => setOpen(true)} className="-m-2.5 p-2.5 text-gray-700 lg:hidden dark:text-gray-300">
            <span className="sr-only">Open menu</span>
            <Bars3Icon aria-hidden="true" className="size-6" />
          </button>
          <p className="min-w-0 flex-1 truncate text-sm/6 font-semibold text-gray-900 lg:hidden dark:text-white">{current?.label || title}</p>
          {nav && base ? <PageSearch nav={nav} base={base} /> : <div className="hidden flex-1 lg:block" />}
          <ThemePicker save={saveTheme} />
          {onRefresh && <button type="button" aria-label="Refresh" title="Refresh" onClick={onRefresh} className={iconBtn}><ArrowPathIcon className="size-5" /></button>}
          <button type="button" aria-label="Sign out" title="Sign out" onClick={onSignOut} className={iconBtn}><ArrowRightStartOnRectangleIcon className="size-5" /></button>
        </div>
        <main key={page} className="px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className={cn('stagger mx-auto grid min-w-0 gap-5', wide ? 'max-w-6xl' : 'max-w-3xl')}>{children}</div>
        </main>
      </div>
    </div>
  );
}

/** Jump to any page in this dashboard by typing part of its name. */
function PageSearch({ nav, base }: { nav: ShellSection[]; base: string }) {
  const go = useNavigate();
  const [q, setQ] = useState('');
  const pages = nav.flatMap((s) => s.pages.map((p) => ({ ...p, section: s.label })));
  const found = q ? pages.filter((p) => `${p.label} ${p.section}`.toLowerCase().includes(q.toLowerCase())) : pages;
  return (
    <Combobox<(typeof pages)[number] | null> value={null} onChange={(p) => { if (p) { setQ(''); go(`${base}/${p.path}`); } }}>
      <div className="relative hidden flex-1 self-stretch lg:grid lg:grid-cols-1">
        <ComboboxInput aria-label="Jump to a page" placeholder="Jump to a page…" autoComplete="off"
          className="col-start-1 row-start-1 block size-full bg-transparent pl-8 text-base text-gray-900 outline-hidden placeholder:text-gray-400 sm:text-sm/6 dark:text-white dark:placeholder:text-gray-500"
          value={q} onChange={(e) => setQ(e.target.value)} />
        <MagnifyingGlassIcon aria-hidden="true" className="pointer-events-none col-start-1 row-start-1 size-5 self-center text-gray-400 dark:text-gray-500" />
        <ComboboxOptions transition className="absolute top-14 left-0 z-10 max-h-80 w-full max-w-md overflow-auto rounded-md bg-white py-1 text-sm shadow-lg outline outline-black/5 data-leave:transition data-leave:duration-100 data-leave:ease-in data-closed:data-leave:opacity-0 empty:invisible dark:bg-gray-800 dark:shadow-none dark:-outline-offset-1 dark:outline-white/10">
          {found.map((p) => (
            <ComboboxOption key={p.path} value={p} className="flex cursor-default items-center justify-between gap-3 px-3 py-2 text-gray-900 select-none data-focus:bg-accent-600 data-focus:text-white data-focus:outline-hidden dark:text-gray-300 dark:data-focus:bg-accent-500">
              <span className="truncate font-medium">{p.label}</span>
              <span className="shrink-0 text-xs opacity-70">{p.section}</span>
            </ComboboxOption>
          ))}
        </ComboboxOptions>
      </div>
    </Combobox>
  );
}
