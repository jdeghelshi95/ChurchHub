import type { ComponentType, SVGProps } from 'react';
import { Link, useLocation } from 'react-router';
import { Menu, MenuButton, MenuItem, MenuItems, Popover, PopoverButton, PopoverPanel } from '@headlessui/react';
import { BellIcon, FaceSmileIcon, HeartIcon, HomeIcon, UserCircleIcon } from '@heroicons/react/24/outline';
import { FaceSmileIcon as FaceSmileSolid, HeartIcon as HeartSolid, HomeIcon as HomeSolid, UserCircleIcon as UserCircleSolid } from '@heroicons/react/24/solid';
import { BrandMark } from '@/components/Logo';
import { cn } from '@/lib/cn';
import { t } from '@/lib/strings';
import { memberToken } from '@/lib/storage';
import { useMember } from '@/features/member/MemberContext';
import { memberApi } from '@/features/member/memberApi';
import { hasSiteNav } from '@/components/SiteNav';

type Icon = ComponentType<SVGProps<SVGSVGElement>>;
/** The main sections, defined once and used by both the top bar and the bottom tabs. */
export const navItems: { label: string; to: string; icon: Icon; solid: Icon; also?: string[] }[] = [
  { label: t.home, to: '/', icon: HomeIcon, solid: HomeSolid, also: ['/events', '/roll', '/leading'] },
  { label: t.giving, to: '/giving', icon: HeartIcon, solid: HeartSolid, also: ['/finance'] },
  { label: t.kids, to: '/parent', icon: FaceSmileIcon, solid: FaceSmileSolid },
  { label: t.profile, to: '/profile', icon: UserCircleIcon, solid: UserCircleSolid },
];
const activeOn = (item: (typeof navItems)[number], pathname: string) => (item.to === '/' ? pathname === '/' : pathname === item.to || pathname.startsWith(item.to + '/')) || !!item.also?.some((p) => pathname === p || pathname.startsWith(p + '/'));

/** Whether this page sits inside the member shell: signed in, and not a dashboard, a station or the sign-in page. */
export function useShell() {
  const { pathname } = useLocation();
  const { token } = useMember();
  return !!(token || memberToken.get()) && hasSiteNav(pathname) && !['/signin', '/start', '/churches', '/owner'].some((p) => pathname.startsWith(p));
}

/** The bar across the top of every signed-in page: the church, the main sections (on wider screens), the bell and your menu. */
export function TopNav() {
  const { pathname } = useLocation();
  const { data, token, signOut, patch } = useMember();
  if (!useShell()) return null;
  const church = data?.churchHome?.church.name || 'ChurchOps';
  const notes = data?.notifications || [];
  const unread = notes.filter((n) => n.unread).length;
  const initials = (data?.me.name || '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '·';
  const menu = [{ label: t.profile, to: '/profile' }, ...(data?.access ? [{ label: t.admin, to: '/leader' }] : [])];
  const ring = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600';
  return (
    <header className="pt-safe sticky top-0 z-40 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-gray-900/85 print:hidden">
      <div className="mx-auto flex h-(--nav-h) max-w-7xl items-center gap-4 px-4 sm:px-6 lg:px-8">
        <Link to="/" className={cn('flex min-w-0 items-center gap-2.5 rounded-lg', ring)}>
          <BrandMark className="size-9 shrink-0" />
          <span className="truncate text-base font-semibold tracking-tight text-gray-900 dark:text-white">{church}</span>
        </Link>
        <nav aria-label="Primary" className="ml-4 hidden items-center gap-1 md:flex">
          {navItems.map((item) => {
            const on = activeOn(item, pathname);
            return <Link key={item.to} to={item.to} aria-current={on ? 'page' : undefined} className={cn('rounded-full px-3.5 py-2 text-sm font-semibold transition', ring, on ? 'bg-accent-50 text-accent-700 dark:bg-accent-400/15 dark:text-accent-300' : 'text-gray-600 hover:bg-gray-900/5 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-white/10 dark:hover:text-white')}>{item.label}</Link>;
          })}
          {data?.access && <Link to="/leader" className={cn('rounded-full px-3.5 py-2 text-sm font-semibold text-gray-600 transition hover:bg-gray-900/5 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-white/10 dark:hover:text-white', ring)}>{t.admin}</Link>}
        </nav>
        <div className="ml-auto flex items-center gap-1.5">
          <Popover className="relative">
            <PopoverButton aria-label={unread ? `${t.notifications} (${unread})` : t.notifications} className={cn('relative grid size-11 place-items-center rounded-full text-gray-600 hover:bg-gray-900/5 dark:text-gray-300 dark:hover:bg-white/10', ring)}>
              <BellIcon aria-hidden="true" className="size-6" />
              {unread > 0 && <span aria-hidden="true" className="absolute top-2 right-2 grid min-w-4.5 place-items-center rounded-full bg-rose-500 px-1 text-[0.65rem] font-bold text-white ring-2 ring-white dark:ring-gray-900">{unread}</span>}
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
          <Menu as="div" className="relative">
            <MenuButton aria-label={t.openMenu} className={cn('grid size-10 place-items-center rounded-full bg-accent-600 text-sm font-semibold text-white', ring)}>{initials}</MenuButton>
            <MenuItems transition anchor={{ to: 'bottom end', gap: 8 }} className="z-50 w-52 rounded-2xl bg-white p-1.5 shadow-lg ring-1 ring-gray-900/10 transition focus:outline-none data-closed:scale-95 data-closed:opacity-0 dark:bg-gray-800 dark:ring-white/10">
              {data && <p className="truncate px-3 py-2 text-sm font-semibold text-gray-900 dark:text-white">{data.me.name}</p>}
              {menu.map((m) => <MenuItem key={m.to}><Link to={m.to} className="block rounded-lg px-3 py-2 text-sm text-gray-700 data-focus:bg-gray-100 dark:text-gray-200 dark:data-focus:bg-white/10">{m.label}</Link></MenuItem>)}
              <MenuItem><button type="button" onClick={() => signOut()} className="block w-full rounded-lg px-3 py-2 text-left text-sm text-gray-700 data-focus:bg-gray-100 dark:text-gray-200 dark:data-focus:bg-white/10">{t.signOut}</button></MenuItem>
            </MenuItems>
          </Menu>
        </div>
      </div>
    </header>
  );
}

/** The four tabs along the bottom on phones, with room left so the bar never covers the end of a page. */
export function BottomNav() {
  const { pathname } = useLocation();
  if (!useShell()) return null;
  return (
    <>
      <div aria-hidden="true" className="h-[calc(var(--tabbar-h)+env(safe-area-inset-bottom))] md:hidden print:hidden" />
      <nav aria-label="Primary" className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 bg-white/95 backdrop-blur-xl md:hidden dark:border-white/10 dark:bg-gray-900/95 print:hidden">
        <ul className="mx-auto grid h-(--tabbar-h) max-w-md grid-cols-4">
          {navItems.map((item) => {
            const on = activeOn(item, pathname);
            const I = on ? item.solid : item.icon;
            return (
              <li key={item.to} className="grid">
                <Link to={item.to} aria-current={on ? 'page' : undefined} className={cn('flex min-h-11 flex-col items-center justify-center gap-0.5 text-xs font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-600', on ? 'text-accent-600 dark:text-accent-300' : 'text-gray-500 dark:text-gray-400')}>
                  <I aria-hidden="true" className="size-6" />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
