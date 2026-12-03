import { useState, type ComponentType, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ArrowPathIcon, ChevronDoubleLeftIcon, ChevronDoubleRightIcon } from '@heroicons/react/24/outline';
import type { TeamId } from '@/lib/roles';
import { cn } from '@/lib/cn';
import { storage } from '@/lib/storage';
import { isOpen } from '@/lib/workspaces';
import { useWorkspace } from './layout/AppShell';
import { ThemePicker } from './ThemePicker';

/** A group of dashboard pages. count shows a badge, like waiting requests or unread messages. */
export type ShellSection = { label: string; icon?: ComponentType<{ className?: string }>; pages: { path: string; label: string; count?: number }[] };

/**
 * The frame around every dashboard page. The top bar (shared with the rest of the app) carries the workspace's
 * tabs; this adds a slim sidebar with the current tab's sub-pages when it has any, a small heading row with
 * refresh and theme, and the page itself.
 */
export function AppShell({
  eyebrow, title, base, nav, onRefresh, saveTheme, children, wide = true,
}: {
  ministry?: TeamId;
  eyebrow: ReactNode;
  title: ReactNode;
  canSwitch?: boolean;
  /** The path the nav's page paths are relative to, like /kids. Used for the badges on sidebar links. */
  base?: string;
  nav?: ShellSection[];
  onRefresh?: () => void;
  onSignOut?: () => void;
  saveTheme?: (t: string) => Promise<unknown>;
  children: ReactNode;
  wide?: boolean;
}) {
  const { tab, pathname, search } = useWorkspace();
  const [closed, setClosed] = useState(() => storage.get('sidebar') === 'closed');
  const toggle = () => { storage.set('sidebar', closed ? 'open' : 'closed'); setClosed(!closed); };
  const groups = (tab?.sub || []).filter((g) => g.pages.length);
  const has = groups.reduce((n, g) => n + g.pages.length, 0) > 1;
  const count = (to: string) => nav?.flatMap((s) => s.pages).find((p) => `${base}/${p.path}` === to)?.count || 0;
  const iconBtn = 'grid size-9 place-items-center rounded-full text-gray-500 transition hover:bg-gray-900/5 hover:text-gray-900 active:scale-95 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white';
  const page = pathname.split('/')[2] || '';

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-var(--nav-h))] max-w-[96rem]">
      {has && (
        <aside className={cn('sticky top-(--nav-h) hidden h-[calc(100dvh-var(--nav-h))] shrink-0 overflow-y-auto border-r border-gray-200 py-5 transition-[width] lg:block dark:border-white/10 print:hidden', closed ? 'w-12 px-1.5' : 'w-52 px-3')}>
          <button type="button" onClick={toggle} aria-label={closed ? 'Open the sidebar' : 'Collapse the sidebar'} aria-expanded={!closed} className={cn(iconBtn, !closed && 'ml-auto')}>
            {closed ? <ChevronDoubleRightIcon aria-hidden="true" className="size-4" /> : <ChevronDoubleLeftIcon aria-hidden="true" className="size-4" />}
          </button>
          {!closed && (
            <nav aria-label={`${tab!.label} pages`} className="mt-1 grid gap-5">
              {groups.map((g, i) => (
                <div key={g.heading || i}>
                  <p className="px-2 text-xs font-semibold tracking-wide text-gray-400 uppercase dark:text-gray-500">{g.heading || tab!.label}</p>
                  <ul className="mt-1.5 grid gap-0.5">
                    {g.pages.map((p) => {
                      const on = isOpen(p.to, pathname, search);
                      const n = count(p.to);
                      return (
                        <li key={p.to}>
                          <Link to={p.to} aria-current={on ? 'page' : undefined} className={cn('flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium', on ? 'bg-gray-900/5 text-accent-700 dark:bg-white/10 dark:text-white' : 'text-gray-700 hover:bg-gray-900/5 dark:text-gray-300 dark:hover:bg-white/5')}>
                            <span className="min-w-0 flex-1 truncate">{p.label}</span>
                            {n > 0 && <span aria-label={`${n} new`} className="rounded-full bg-rose-500 px-1.5 text-xs font-semibold text-white">{n}</span>}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </nav>
          )}
        </aside>
      )}
      <main key={page} className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
        <div className={cn('stagger mx-auto grid min-w-0 gap-5', wide ? 'max-w-6xl' : 'max-w-3xl')}>
          <div className="flex items-center gap-2 print:hidden">
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-gray-500 dark:text-gray-400">{eyebrow}</p>
              <p className="truncate text-base font-semibold tracking-tight text-gray-900 dark:text-white">{title}</p>
            </div>
            <ThemePicker save={saveTheme} />
            {onRefresh && <button type="button" aria-label="Refresh" title="Refresh" onClick={onRefresh} className={iconBtn}><ArrowPathIcon className="size-5" /></button>}
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
