import type { ComponentType, ReactNode } from 'react';
import { ArrowPathIcon } from '@heroicons/react/24/outline';
import type { TeamId } from '@/lib/roles';
import { cn } from '@/lib/cn';
import { useWorkspace } from './layout/AppShell';
import { ThemePicker } from './ThemePicker';
import { useMember } from '@/features/member/MemberContext';
import { memberApi } from '@/features/member/memberApi';

/** A group of dashboard pages. count shows a badge, like waiting requests or unread messages. */
export type ShellSection = { label: string; icon?: ComponentType<{ className?: string }>; pages: { path: string; label: string; count?: number }[] };

/**
 * The frame around every dashboard page. The top bar (shared with the rest of the app) carries the workspace's
 * tabs and their menus; this adds a small heading row with refresh and theme, and the page itself.
 */
export function AppShell({
  eyebrow, title, onRefresh, saveTheme, children, wide = true,
}: {
  ministry?: TeamId;
  eyebrow?: ReactNode;
  /** The bold line of the heading. Left out, it's the name of the view that's open. */
  title?: ReactNode;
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
  const { pathname, ws } = useWorkspace();
  const iconBtn = 'grid size-9 place-items-center rounded-full text-gray-500 transition hover:bg-gray-900/5 hover:text-gray-900 active:scale-95 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white';
  const page = pathname.split('/')[2] || '';

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-var(--nav-h))] max-w-[96rem]">
      <main key={page} className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
        <div className={cn('stagger mx-auto grid min-w-0 gap-5', wide ? 'max-w-6xl' : 'max-w-3xl')}>
          <div className="flex items-center gap-2 print:hidden">
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-gray-500 dark:text-gray-400">{eyebrow}</p>
              <p className="truncate text-base font-semibold tracking-tight text-gray-900 dark:text-white">{title ?? ws.name}</p>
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

/**
 * The same frame for pages outside the dashboards (Home, My Profile, Giving, the calendar, cell pages…), so
 * every view has the heading row with the theme and refresh buttons and the same page width.
 */
export function PageFrame({ children }: { children: ReactNode }) {
  const { data, token, reload } = useMember();
  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const church = data?.churchHome?.church.name;
  return (
    <AppShell eyebrow={`${hello}${church ? ` · ${church}` : ''}`} onRefresh={token ? () => { void reload(); } : undefined} saveTheme={token ? (t) => memberApi.setTheme(token, t) : undefined}>
      {children}
    </AppShell>
  );
}
