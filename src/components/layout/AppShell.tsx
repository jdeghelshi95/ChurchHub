import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { Combobox, ComboboxInput, ComboboxOption, ComboboxOptions, Dialog, DialogBackdrop, DialogPanel, DialogTitle, Menu, MenuButton, MenuItem, MenuItems, CloseButton, Popover, PopoverButton, PopoverGroup, PopoverPanel } from '@headlessui/react';
import { BellIcon, CheckIcon, MagnifyingGlassIcon, Squares2X2Icon, XMarkIcon } from '@heroicons/react/24/outline';
import { ChevronDownIcon } from '@heroicons/react/20/solid';
import { BrandMark } from '@/components/Logo';
import { ThemePicker } from '@/components/ThemePicker';
import { AppIcon } from '@/components/ui/AppIcon';
import { cn } from '@/lib/cn';
import { t } from '@/lib/strings';
import { leaderCode, memberToken } from '@/lib/storage';
import { signOutEverywhere } from '@/lib/session';
import { isOpen, lastWorkspace, locate, workspacesFor, type Workspace, type WsTab } from '@/lib/workspaces';
import { useTabCounts } from '@/lib/tabCounts';
import type { Tint } from '@/components/ui/AppIcon';
import { useMember } from '@/features/member/MemberContext';
import { memberApi } from '@/features/member/memberApi';

// The workspace used last time, read before this visit starts changing it.
const cameFrom = lastWorkspace.get();
const DASHBOARDS = ['/leader', '/kids', '/band', '/diaconado'];
const under = (pathname: string, bases: string[]) => bases.some((p) => pathname === p || pathname.startsWith(p + '/'));
/** True on the ministry dashboards, which add a sidebar for the current tab's sub-pages. */
export const isDashboard = (pathname: string) => under(pathname, DASHBOARDS);

/** Whether this page sits inside the app shell: signed in, and not a full-screen station or a sign-in page. */
export function useShell() {
  const { pathname } = useLocation();
  const { token } = useMember();
  if (pathname.startsWith('/station/') || under(pathname, ['/signin', '/start', '/churches', '/owner', '/terms', '/privacy', '/sms'])) return false;
  return !!(token || memberToken.get()) || (isDashboard(pathname) && !!leaderCode.get());
}

/** The workspaces this person has, and the workspace and tab the open page belongs to. */
export function useWorkspace() {
  const { pathname, search } = useLocation();
  const { data } = useMember();
  const staffOnly = !memberToken.get() && !!leaderCode.get();
  const list = useMemo(() => workspacesFor(data, staffOnly), [data, staffOnly]);
  const at = locate(list, pathname, search);
  const ws = at?.ws || list.find((w) => w.id === lastWorkspace.get()) || list[0];
  useEffect(() => { if (at) lastWorkspace.set(at.ws.id); }, [at?.ws.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return { list, ws, tab: at?.tab as WsTab | undefined, pathname, search };
}

// The tab bar takes a light wash of the view's colour, with a line of it along the bottom, so you can tell
// which ministry you're in without reading.
const WASH: Record<Tint, string> = {
  indigo: 'bg-indigo-50/70 shadow-[inset_0_-2px_0] shadow-indigo-400/60 dark:bg-indigo-400/10', blue: 'bg-sky-50/70 shadow-[inset_0_-2px_0] shadow-sky-400/60 dark:bg-sky-400/10',
  purple: 'bg-violet-50/70 shadow-[inset_0_-2px_0] shadow-violet-400/60 dark:bg-violet-400/10', pink: 'bg-pink-50/70 shadow-[inset_0_-2px_0] shadow-pink-400/60 dark:bg-pink-400/10',
  red: 'bg-rose-50/70 shadow-[inset_0_-2px_0] shadow-rose-400/60 dark:bg-rose-400/10', orange: 'bg-amber-50/70 shadow-[inset_0_-2px_0] shadow-amber-400/60 dark:bg-amber-400/10',
  green: 'bg-emerald-50/70 shadow-[inset_0_-2px_0] shadow-emerald-400/60 dark:bg-emerald-400/10', teal: 'bg-teal-50/70 shadow-[inset_0_-2px_0] shadow-teal-400/60 dark:bg-teal-400/10',
  gray: 'bg-gray-100/70 shadow-[inset_0_-2px_0] shadow-gray-400/60 dark:bg-white/5',
};

const ring = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600';
const iconBtn = cn('relative grid size-10 shrink-0 place-items-center rounded-full text-gray-600 hover:bg-gray-900/5 dark:text-gray-300 dark:hover:bg-white/10', ring);

/**
 * The bar across the top of every signed-in page: the church, the active workspace's tabs, search, the bell,
 * the workspace switcher and your menu. Below it on smaller screens, the current tab's sub-pages.
 */
export function TopNav() {
  const { data, token, patch } = useMember();
  const shell = useShell();
  const { list, ws, tab, pathname, search } = useWorkspace();
  const go = useNavigate();
  const waiting = useTabCounts();
  const [switching, setSwitching] = useState(false);
  const [finding, setFinding] = useState(false);
  // Keep the team you're in in sight when the row of team icons scrolls sideways.
  const strip = useRef<HTMLElement>(null);
  useEffect(() => {
    strip.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [ws.id, tab?.to]);
  // Cmd/Ctrl+K opens search from anywhere.
  useEffect(() => {
    if (!shell) return;
    const key = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setFinding(true); } };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [shell]);
  // Opening the app fresh goes back to the workspace used last.
  useEffect(() => {
    if (!shell || !data) return;
    let first = false;
    try { first = !sessionStorage.getItem('opened'); sessionStorage.setItem('opened', '1'); } catch { /* private window */ }
    const last = list.find((w) => w.id === cameFrom);
    if (first && pathname === '/' && !search && last && last.id !== 'my') go(last.tabs[0].to, { replace: true });
  }, [shell, !!data]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!shell) return null;

  const church = data?.churchHome?.church.name || 'ChurchOps';
  const notes = data?.notifications || [];
  const unread = notes.filter((n) => n.unread).length;
  const initials = (data?.me.name || '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '·';
  const menu = [{ label: 'My Profile', to: '/profile' }, { label: t.giving, to: '/giving' }, ...(data?.access === 'admin' ? [{ label: t.settings, to: '/leader/church' }] : [])];
  const signOut = () => { signOutEverywhere(); location.assign('/'); };
  // Where you are, in a few words: the open page of the open tab.
  return (
    <header className="pt-safe sticky top-0 z-40 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-gray-900/85 print:hidden">
      <div className="mx-auto flex h-16 max-w-[96rem] items-center gap-2 px-4 sm:gap-3 sm:px-6 lg:px-8">
        <Link to="/" className={cn('min-w-0 shrink items-center gap-2.5 rounded-lg', list.length > 1 ? 'hidden md:flex' : 'flex', ring)}>
          <BrandMark className="size-9 shrink-0" />
          <span className="hidden truncate text-base font-semibold tracking-tight text-gray-900 sm:max-w-44 md:block dark:text-white">{church}</span>
        </Link>
        {/* Phones: one icon per team, with the one you're in marked. Tapping one pops up that team's pages. */}
        <div className="flex min-w-0 flex-1 items-center md:hidden">
          <PopoverGroup as="nav" ref={strip} aria-label="Teams" className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-2 pr-1 [scrollbar-width:none]">
            {list.map((w) => {
              const on = w.id === ws.id;
              return (
                <Popover key={w.id}>
                  <PopoverButton aria-label={on ? `${w.name} menu (you’re here)` : `${w.name} menu`} aria-current={on ? 'true' : undefined} title={w.name}
                    className={cn('relative grid size-11 shrink-0 place-items-center rounded-2xl transition data-open:bg-gray-900/10 data-open:opacity-100 dark:data-open:bg-white/15', ring, on ? 'bg-gray-900/5 after:absolute after:inset-x-2.5 after:-bottom-1.5 after:h-1 after:rounded-full after:bg-accent-600 dark:bg-white/10 dark:after:bg-accent-400' : 'opacity-60')}>
                    <AppIcon icon={w.icon} tint={w.tint} className={on ? 'size-9' : 'size-8'} />
                  </PopoverButton>
                  {/* The team's own menu pops up under its icon. */}
                  <PopoverPanel transition anchor={{ to: 'bottom start', gap: 12, padding: 12 }} className="z-50 max-h-[calc(100dvh-6rem)] w-72 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-3xl bg-white p-2 shadow-xl ring-1 ring-gray-900/10 transition data-closed:translate-y-1 data-closed:opacity-0 data-enter:duration-150 data-leave:duration-100 dark:bg-gray-800 dark:ring-white/10">
                    <nav aria-label={`${w.name} pages`}>
                      <p className="flex items-center gap-2.5 px-2 pt-1.5 pb-2 text-sm font-semibold text-gray-900 dark:text-white"><AppIcon icon={w.icon} tint={w.tint} className="size-7" />{w.name}</p>
                      {w.tabs.map((x) => {
                        const pages = x.sub?.flatMap((g) => g.pages) || [];
                        const item = (to: string, label: string, here: boolean, n = 0) => (
                          <CloseButton as={Link} key={to} to={to} onClick={() => lastWorkspace.set(w.id)} aria-current={here ? 'page' : undefined} className={cn('flex min-h-11 items-center gap-3 rounded-2xl px-3 text-base font-semibold', ring, here ? 'bg-accent-50 text-accent-700 dark:bg-accent-400/15 dark:text-accent-300' : 'text-gray-900 dark:text-white')}>
                            <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', here ? 'bg-accent-600 dark:bg-accent-300' : 'bg-gray-300 dark:bg-white/20')} />
                            <span className="min-w-0 flex-1 truncate">{label}</span>
                            {n > 0 && <span aria-label={`${n} waiting`} className="rounded-full bg-rose-500 px-1.5 py-px text-xs font-semibold text-white">{n}</span>}
                          </CloseButton>
                        );
                        if (pages.length < 2) return item(x.to, x.label, on && x === tab, x.count);
                        return (
                          <div key={x.to}>
                            <p className="px-3 pt-3 pb-1 text-xs font-semibold tracking-wide text-gray-500 uppercase dark:text-gray-400">{x.label}</p>
                            {pages.map((pg) => item(pg.to, pg.label, on && isOpen(pg.to, pathname, search), waiting[pg.to]))}
                          </div>
                        );
                      })}
                    </nav>
                  </PopoverPanel>
                </Popover>
              );
            })}
          </PopoverGroup>
          <button type="button" onClick={() => setSwitching(true)} aria-haspopup="dialog" aria-label="All views, search and colour" className={iconBtn}><Squares2X2Icon aria-hidden="true" className="size-6" /></button>
        </div>
        <div className="flex shrink-0 items-center gap-1 md:ml-auto">
          <button type="button" onClick={() => setFinding(true)} aria-label="Search (Ctrl+K)" className={cn(iconBtn, 'max-md:hidden xl:flex xl:w-auto xl:gap-2 xl:rounded-full xl:bg-gray-900/5 xl:px-3 xl:text-sm xl:text-gray-500 dark:xl:bg-white/10 dark:xl:text-gray-400')}>
            <MagnifyingGlassIcon aria-hidden="true" className="size-5" /><span className="hidden xl:flex xl:items-center xl:gap-2">Search<kbd className="rounded bg-white px-1.5 text-xs font-medium text-gray-500 ring-1 ring-gray-900/10 dark:bg-white/10 dark:text-gray-300 dark:ring-white/10">⌘K</kbd></span>
          </button>
          <div className="max-md:hidden"><ThemePicker save={token ? (theme) => memberApi.setTheme(token, theme) : undefined} /></div>
          {data && (
            <Popover className="relative">
              <PopoverButton aria-label={unread ? `${t.notifications} (${unread})` : t.notifications} className={iconBtn}>
                <BellIcon aria-hidden="true" className="size-6" />
                {unread > 0 && <span aria-hidden="true" className="absolute top-1.5 right-1.5 grid min-w-4.5 place-items-center rounded-full bg-rose-500 px-1 text-[0.65rem] font-bold text-white ring-2 ring-white dark:ring-gray-900">{unread}</span>}
              </PopoverButton>
              <PopoverPanel transition anchor={{ to: 'bottom end', gap: 8 }} className="z-50 w-80 max-w-[calc(100vw-2rem)] rounded-2xl bg-white p-4 shadow-lg ring-1 ring-gray-900/10 transition data-closed:translate-y-1 data-closed:opacity-0 dark:bg-gray-800 dark:ring-white/10">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-gray-900 dark:text-white">{t.notifications}</p>
                  {unread > 0 && token && <button type="button" className="text-xs font-semibold text-accent-600 dark:text-accent-300" onClick={async () => patch(await memberApi.readNotifications(token))}>{t.markRead}</button>}
                </div>
                {notes.length === 0 ? <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">{t.noNotifications}</p> : (
                  <ul className="mt-2 grid max-h-80 gap-2 overflow-y-auto">
                    {notes.map((n) => <li key={n.id} className={cn('flex gap-2 text-sm', n.unread ? 'font-medium text-gray-900 dark:text-white' : 'text-gray-500 dark:text-gray-400')}><span aria-hidden="true" className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.unread ? 'bg-rose-500' : 'bg-gray-300 dark:bg-white/20')} />{n.body}</li>)}
                  </ul>
                )}
              </PopoverPanel>
            </Popover>
          )}
          {/* The view you're in: its icon and name. With more than one view, it opens the switcher. */}
          {(() => {
            const inner = (
              <>
                <span className="relative"><AppIcon icon={ws.icon} tint={ws.tint} className="size-8" /><span aria-hidden="true" className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-gray-900" /></span>
                <span className="hidden sm:block">{ws.name}</span>
              </>
            );
            const look = 'hidden h-10 shrink-0 items-center gap-2 rounded-full pr-2.5 pl-1 text-sm font-semibold text-gray-700 md:flex dark:text-gray-200';
            return list.length > 1 ? (
              <button type="button" onClick={() => setSwitching(true)} aria-label={`Switch workspace. Now in ${ws.name}`} aria-haspopup="dialog" className={cn(look, 'hover:bg-gray-900/5 dark:hover:bg-white/10', ring)}>
                {inner}<ChevronDownIcon aria-hidden="true" className="hidden size-4 opacity-60 sm:block" />
              </button>
            ) : <span title={ws.name} className={look}><span className="sr-only">You’re in </span>{inner}</span>;
          })()}
          <Menu as="div" className="relative">
            <MenuButton aria-label={t.openMenu} className={cn('grid size-10 place-items-center rounded-full bg-accent-600 text-sm font-semibold text-white', ring)}>{initials}</MenuButton>
            <MenuItems transition anchor={{ to: 'bottom end', gap: 8 }} className="z-50 w-52 rounded-2xl bg-white p-1.5 shadow-lg ring-1 ring-gray-900/10 transition focus:outline-none data-closed:scale-95 data-closed:opacity-0 dark:bg-gray-800 dark:ring-white/10">
              {data && <p className="truncate px-3 py-2 text-sm font-semibold text-gray-900 dark:text-white">{data.me.name}</p>}
              {data && menu.map((m) => <MenuItem key={m.to}><Link to={m.to} className="block rounded-lg px-3 py-2 text-sm text-gray-700 data-focus:bg-gray-100 dark:text-gray-200 dark:data-focus:bg-white/10">{m.label}</Link></MenuItem>)}
              <MenuItem><button type="button" onClick={signOut} className="block w-full rounded-lg px-3 py-2 text-left text-sm text-gray-700 data-focus:bg-gray-100 dark:text-gray-200 dark:data-focus:bg-white/10">{t.signOut}</button></MenuItem>
            </MenuItems>
          </Menu>
        </div>
      </div>
      {/* The view's own bar: its tabs and their menus stay in reach on every page. Phones use the bottom tabs. */}
      <div className={cn('hidden border-t border-gray-100 md:block dark:border-white/5', WASH[ws.tint])}>
        <PopoverGroup as="nav" aria-label="Primary" className="mx-auto flex h-12 max-w-[96rem] items-center gap-0.5 overflow-x-auto px-3 [scrollbar-width:none] sm:px-5 lg:px-7">
          {ws.tabs.map((x) => {
            const on = x === tab;
            const look = cn('rounded-full px-3 py-2 text-sm font-semibold whitespace-nowrap transition', ring, on ? 'bg-accent-50 text-accent-700 dark:bg-accent-400/15 dark:text-accent-300' : 'text-gray-600 hover:bg-gray-900/5 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-white/10 dark:hover:text-white');
            const pages = x.sub?.flatMap((g) => g.pages) || [];
            const count = x.count || pages.reduce((n, pg) => n + (waiting[pg.to] || 0), 0);
            const dot = count ? <span aria-label={`${count} waiting`} className="ml-1.5 rounded-full bg-rose-500 px-1.5 py-px text-xs font-semibold text-white">{count}</span> : null;
            if (pages.length < 2) return <Link key={x.to} to={x.to} aria-current={on ? 'page' : undefined} className={cn(look, 'flex items-center')}>{x.label}{dot}</Link>;
            // A tab with pages under it opens a menu of them.
            return (
              <Popover key={x.to} className="relative">
                <PopoverButton aria-current={on ? 'page' : undefined} className={cn(look, 'group flex items-center gap-1 data-open:bg-gray-900/5 dark:data-open:bg-white/10')}>
                  {x.label}{dot}{on && (() => { const here = pages.find((pg) => isOpen(pg.to, pathname, search)); return here && here.label !== x.label ? <span className="font-medium opacity-70">· {here.label}</span> : null; })()}<ChevronDownIcon aria-hidden="true" className="size-4 opacity-60 transition group-data-open:rotate-180" />
                </PopoverButton>
                <PopoverPanel transition anchor={{ to: 'bottom start', gap: 10 }} className="z-50 w-80 max-w-[calc(100vw-2rem)] rounded-3xl bg-white p-2 shadow-lg ring-1 ring-gray-900/10 transition data-closed:translate-y-1 data-closed:opacity-0 data-enter:duration-150 data-leave:duration-100 dark:bg-gray-800 dark:ring-white/10">
                  {pages.map((pg) => {
                    const here = isOpen(pg.to, pathname, search);
                    return (
                      <CloseButton as={Link} key={pg.to} to={pg.to} aria-current={here ? 'page' : undefined} className={cn('flex items-start gap-3 rounded-2xl px-3 py-2.5 hover:bg-gray-50 dark:hover:bg-white/5', ring, here && 'bg-accent-50 dark:bg-accent-400/10')}>
                        <span aria-hidden="true" className={cn('mt-1.5 size-2 shrink-0 rounded-full', here ? 'bg-accent-600 dark:bg-accent-300' : 'bg-gray-300 dark:bg-white/20')} />
                        <span className="min-w-0">
                          <span className={cn('block text-sm font-semibold', here ? 'text-accent-700 dark:text-accent-300' : 'text-gray-900 dark:text-white')}>{pg.label}{!!waiting[pg.to] && <span aria-label={`${waiting[pg.to]} waiting`} className="ml-1.5 rounded-full bg-rose-500 px-1.5 py-px text-xs font-semibold text-white">{waiting[pg.to]}</span>}</span>
                          {pg.about && <span className="mt-0.5 block text-sm text-gray-600 dark:text-gray-400">{pg.about}</span>}
                        </span>
                      </CloseButton>
                    );
                  })}
                </PopoverPanel>
              </Popover>
            );
          })}
        </PopoverGroup>
      </div>
      <Switcher open={switching} close={() => setSwitching(false)} list={list} active={ws} tab={tab} waiting={waiting} onSearch={() => { setSwitching(false); setFinding(true); }} saveTheme={token ? (theme) => memberApi.setTheme(token, theme) : undefined} />
      <Search open={finding} close={() => setFinding(false)} list={list} />
    </header>
  );
}

/** The workspace tiles: a panel under the grid button on wide screens, a full-screen sheet on phones. */
function Switcher({ open, close, list, active, tab, waiting, onSearch, saveTheme }: { open: boolean; close: () => void; list: Workspace[]; active: Workspace; tab?: WsTab; waiting: Record<string, number>; onSearch: () => void; saveTheme?: (theme: string) => Promise<unknown> }) {
  const go = useNavigate();
  const { pathname, search } = useLocation();
  const row = (to: string, label: string, on: boolean, n = 0, nested = false) => (
    <Link key={to} to={to} onClick={close} aria-current={on ? 'page' : undefined} className={cn('flex min-h-11 items-center gap-3 rounded-xl px-3 text-base', ring, nested ? 'ml-4 font-medium' : 'font-semibold', on ? 'bg-accent-50 text-accent-700 dark:bg-accent-400/15 dark:text-accent-300' : 'text-gray-900 dark:text-white')}>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {n > 0 && <span aria-label={`${n} waiting`} className="rounded-full bg-rose-500 px-1.5 py-px text-xs font-semibold text-white">{n}</span>}
    </Link>
  );
  const pick = (w: Workspace) => { lastWorkspace.set(w.id); close(); go(w.tabs[0].to); };
  return (
    <Dialog open={open} onClose={close} className="relative z-50">
      <DialogBackdrop className="fixed inset-0 bg-gray-900/40" />
      <div className="fixed inset-0 flex justify-end sm:items-start sm:p-4 sm:pt-18">
        <DialogPanel className="pop-in pt-safe pb-safe w-full overflow-y-auto bg-white p-5 shadow-2xl sm:max-h-[calc(100dvh-6rem)] sm:w-[30rem] sm:rounded-3xl sm:p-5 sm:ring-1 sm:ring-gray-900/10 dark:bg-gray-900 dark:sm:ring-white/10">
          <div className="flex items-center justify-between">
            <DialogTitle className="text-lg font-semibold text-gray-900 dark:text-white"><span className="md:hidden">Menu</span><span className="max-md:hidden">Workspaces</span></DialogTitle>
            <div className="flex items-center gap-1">
              <button type="button" onClick={onSearch} aria-label="Search" className={cn(iconBtn, 'md:hidden')}><MagnifyingGlassIcon aria-hidden="true" className="size-5" /></button>
              <div className="md:hidden"><ThemePicker save={saveTheme} /></div>
              <button type="button" onClick={close} aria-label="Close" className={iconBtn}><XMarkIcon aria-hidden="true" className="size-6" /></button>
            </div>
          </div>
          {/* Phones: every page of the view you're in, in one list. */}
          <nav aria-label={`${active.name} pages`} className="mt-3 md:hidden">
            <div className="flex items-center gap-2.5 px-1 pb-2">
              <AppIcon icon={active.icon} tint={active.tint} className="size-8" />
              <h3 className="text-sm font-semibold text-gray-900 dark:text-white">{active.name}</h3>
            </div>
            <div className="grid gap-0.5">
              {active.tabs.map((x) => {
                const pages = x.sub?.flatMap((g) => g.pages) || [];
                if (pages.length < 2) return row(x.to, x.label, x === tab, x.count);
                return (
                  <div key={x.to} className="grid gap-0.5">
                    <p className="px-3 pt-3 pb-1 text-xs font-semibold tracking-wide text-gray-500 uppercase dark:text-gray-400">{x.label}</p>
                    {pages.map((pg) => row(pg.to, pg.label, isOpen(pg.to, pathname, search), waiting[pg.to], true))}
                  </div>
                );
              })}
            </div>
            {list.length > 1 && <p className="mt-5 border-t border-gray-200 px-1 pt-4 text-sm font-semibold text-gray-900 dark:border-white/10 dark:text-white">Switch view</p>}
          </nav>
          {(['My Church', 'Ministries'] as const).map((group) => {
            const tiles = list.filter((w) => w.group === group);
            if (!tiles.length || list.length < 2) return null;
            return (
              <section key={group} className="mt-4">
                <h3 className="text-xs font-semibold tracking-wide text-gray-500 uppercase dark:text-gray-400">{group}</h3>
                <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                  {tiles.map((w) => {
                    const on = w.id === active.id;
                    return (
                      <li key={w.id} className="grid">
                        <button type="button" onClick={() => pick(w)} aria-current={on ? 'true' : undefined}
                          className={cn('relative flex items-start gap-3 rounded-2xl p-3 text-left transition', ring, on ? 'bg-emerald-50 outline-2 -outline-offset-2 outline-emerald-500 dark:bg-emerald-400/10' : 'ring-1 ring-gray-900/10 hover:bg-gray-50 dark:ring-white/10 dark:hover:bg-white/5')}>
                          <AppIcon icon={w.icon} tint={w.tint} className="size-11" />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1.5 text-sm font-semibold text-gray-900 dark:text-white">{on && <span aria-hidden="true" className="size-2 rounded-full bg-emerald-500" />}{w.name}{on && <span className="sr-only"> (active)</span>}</span>
                            <span className="mt-0.5 block text-xs/5 text-gray-500 dark:text-gray-400">{w.about}</span>
                            {!on && w.badge && <span className="mt-1.5 inline-block rounded-full bg-gray-900 px-2 py-0.5 text-xs font-semibold text-white dark:bg-white dark:text-gray-900">{w.badge}</span>}
                          </span>
                          {on && <CheckIcon aria-hidden="true" className="size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </DialogPanel>
      </div>
    </Dialog>
  );
}

/** Jump to any page in any of your workspaces by typing part of its name. */
function Search({ open, close, list }: { open: boolean; close: () => void; list: Workspace[] }) {
  const go = useNavigate();
  const [q, setQ] = useState('');
  const pages = useMemo(() => {
    const seen = new Set<string>();
    return list.flatMap((w) => w.tabs.flatMap((x) => [{ label: x.label, to: x.to, where: w.name }, ...(x.sub || []).flatMap((s) => s.pages.map((p) => ({ label: p.label, to: p.to, where: `${w.name} · ${x.label}` })))]))
      .filter((p) => (seen.has(p.to) ? false : (seen.add(p.to), true)));
  }, [list]);
  const term = q.trim().toLowerCase();
  const found = term ? pages.filter((p) => `${p.label} ${p.where}`.toLowerCase().includes(term)) : pages;
  const done = () => { setQ(''); close(); };
  return (
    <Dialog open={open} onClose={done} className="relative z-50">
      <DialogBackdrop className="fixed inset-0 bg-gray-900/40" />
      <div className="fixed inset-0 overflow-y-auto p-4 sm:p-6 md:pt-24">
        <DialogPanel className="pop-in mx-auto max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-gray-900/10 dark:bg-gray-900 dark:ring-white/10">
          <Combobox<(typeof pages)[number] | null> value={null} onChange={(p) => { if (p) { done(); go(p.to); } }}>
            <div className="grid grid-cols-1 border-b border-gray-100 dark:border-white/10">
              <ComboboxInput autoFocus aria-label="Search pages" placeholder="Search pages…" autoComplete="off" className="col-start-1 row-start-1 h-12 w-full bg-transparent pr-4 pl-11 text-base text-gray-900 outline-hidden placeholder:text-gray-400 dark:text-white" value={q} onChange={(e) => setQ(e.target.value)} />
              <MagnifyingGlassIcon aria-hidden="true" className="pointer-events-none col-start-1 row-start-1 ml-4 size-5 self-center text-gray-400" />
            </div>
            <ComboboxOptions static className="max-h-80 overflow-y-auto p-2 text-sm">
              {found.length === 0 && <li className="px-3 py-6 text-center text-gray-500 dark:text-gray-400">Nothing by that name.</li>}
              {found.map((p) => (
                <ComboboxOption key={p.to} value={p} className="flex cursor-default items-center justify-between gap-3 rounded-lg px-3 py-2 text-gray-900 select-none data-focus:bg-accent-600 data-focus:text-white dark:text-gray-200">
                  <span className="truncate font-medium">{p.label}</span><span className="shrink-0 text-xs opacity-70">{p.where}</span>
                </ComboboxOption>
              ))}
            </ComboboxOptions>
          </Combobox>
        </DialogPanel>
      </div>
    </Dialog>
  );
}

/** Phones used to have tabs along the bottom. Everything is in the top bar's menu now, so this draws nothing. */
export function BottomNav() {
  return null;
}
