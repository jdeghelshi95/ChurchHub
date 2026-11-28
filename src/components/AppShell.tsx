import type { ComponentType, ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import type { TeamId } from '@/lib/roles';
import { MinistrySwitcher } from './MinistrySwitcher';
import { ThemePicker } from './ThemePicker';
import { Segmented } from './ui/Segmented';
import { ChurchIcon, RefreshIcon, SignOutIcon } from './ui/icons';

export type ShellSection = { label: string; icon?: ComponentType<{ className?: string }>; pages: { path: string; label: string }[] };

/**
 * The frame around every dashboard: a sticky frosted header with the ministry switcher, theme picker,
 * refresh and sign out, an optional two-level navigation, and the page below with its entrance animation.
 */
export function AppShell({
  ministry, eyebrow, title, canSwitch, base, nav, onRefresh, onSignOut, saveTheme, children, wide = true,
}: {
  /** The ministry this dashboard belongs to, for the switcher. */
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
  const { pathname } = useLocation();
  const go = useNavigate();
  const page = base ? pathname.slice(base.length + 1).split('/')[0] : '';
  const section = nav?.find((s) => s.pages.some((p) => p.path === page)) || nav?.[0];
  const iconBtn = 'grid size-10 place-items-center rounded-full text-gray-600 transition hover:bg-gray-900/5 active:scale-95 dark:text-gray-300 dark:hover:bg-white/10';

  return (
    <div className={`mx-auto grid ${wide ? 'max-w-5xl' : 'max-w-3xl'} gap-5 px-4 pt-2 pb-16`}>
      <header className="sticky top-2 z-30 min-w-0 rounded-2xl bg-white/80 shadow-lg shadow-gray-900/5 ring-1 ring-gray-900/5 backdrop-blur-xl print:hidden dark:bg-gray-900/75 dark:shadow-black/30 dark:ring-white/10">
        <div className="flex items-center gap-2 px-3 pt-3 pb-2 sm:gap-3 sm:px-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-linear-to-br from-accent-400 via-accent-600 to-accent-800 text-white shadow-md shadow-accent-500/30"><ChurchIcon /></span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-gray-500 dark:text-gray-400">{eyebrow}</p>
            <p className="truncate text-lg font-semibold tracking-tight text-gray-900 dark:text-white">{title}</p>
          </div>
          {ministry && canSwitch ? <MinistrySwitcher active={ministry} /> : ministry && (
            <Link to="/" className="rounded-full px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-900/5 dark:text-gray-200 dark:hover:bg-white/10">My schedule</Link>
          )}
          <ThemePicker save={saveTheme} />
          {onRefresh && <button type="button" aria-label="Refresh" title="Refresh" onClick={onRefresh} className={iconBtn}><RefreshIcon /></button>}
          <button type="button" aria-label="Sign out" title="Sign out" onClick={onSignOut} className={iconBtn}><SignOutIcon /></button>
        </div>
        {nav && section && base && (
          <nav aria-label="Sections" className="grid gap-1 px-2 pb-2">
            {nav.length > 1 && (
              <Segmented
                label="Section"
                value={section.label}
                onChange={(l) => go(`${base}/${nav.find((s) => s.label === l)!.pages[0].path}`)}
                options={nav.map((s) => ({ value: s.label, label: s.label, icon: s.icon ? <s.icon className="size-4.5" /> : undefined }))}
              />
            )}
            {section.pages.length > 1 && (
              <Segmented className="mx-2 border-0" variant="underline" label="Page" value={page} onChange={(p) => go(`${base}/${p}`)} options={section.pages.map((p) => ({ value: p.path, label: p.label }))} />
            )}
          </nav>
        )}
      </header>
      <main key={page} className="stagger grid min-w-0 gap-5">{children}</main>
    </div>
  );
}
