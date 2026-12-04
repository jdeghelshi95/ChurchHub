import type { ComponentType, ReactNode } from 'react';
import type { TeamId } from '@/lib/roles';
import { cn } from '@/lib/cn';
import { useWorkspace } from './layout/AppShell';

/** A group of dashboard pages. count shows a badge, like waiting requests or unread messages. */
export type ShellSection = { label: string; icon?: ComponentType<{ className?: string }>; pages: { path: string; label: string; count?: number }[] };

/**
 * The frame around every dashboard page. The top bar (shared with the rest of the app) carries the workspace's
 * tabs, their menus and the colour theme; this is the page area under them, at one shared width. The heading
 * props are still accepted so the layouts that pass them don't need to change.
 */
export function AppShell({
  children, wide = true,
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
  const { pathname } = useWorkspace();
  const page = pathname.split('/')[2] || '';

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-var(--nav-h))] max-w-[96rem]">
      <main key={page} className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
        <div className={cn('stagger mx-auto grid min-w-0 gap-5', wide ? 'max-w-6xl' : 'max-w-3xl')}>
          {children}
        </div>
      </main>
    </div>
  );
}

/** The same frame for pages outside the dashboards (Home, My Profile, Giving, the calendar, cell pages…). */
export function PageFrame({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
