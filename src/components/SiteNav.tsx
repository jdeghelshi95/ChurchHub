import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { Dialog, DialogPanel, Popover, PopoverButton, PopoverPanel } from '@headlessui/react';
import { Bars3Icon, CalendarDaysIcon, ChartPieIcon, ChatBubbleLeftRightIcon, FingerPrintIcon, PrinterIcon, QrCodeIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { ChevronDownIcon, MagnifyingGlassIcon, PlusCircleIcon } from '@heroicons/react/20/solid';
import { Brand } from './Logo';
import { cn } from '@/lib/cn';
import { accountToken, memberToken } from '@/lib/storage';
import { parentToken, signOutEverywhere } from '@/lib/session';
import { useMember } from '@/features/member/MemberContext';

const NAV = [
  { name: 'Features', href: '/#features' },
  { name: 'How it works', href: '/#how' },
  { name: 'Pricing', href: '/#pricing' },
];
/** What the Features menu lists: each area of ChurchOps. */
const AREAS = [
  { name: 'Scheduling', description: 'Every team’s month, built in minutes', href: '/#features', icon: CalendarDaysIcon },
  { name: 'Pastoral view', description: 'Each ministry’s health on one calendar', href: '/#how', icon: ChartPieIcon },
  { name: 'Kids check-in', description: 'Phone, kiosk and desk, with pickup codes', href: '/#how', icon: QrCodeIcon },
  { name: 'Name labels', description: 'Allergies and care needs, printed for you', href: '/#how', icon: PrinterIcon },
  { name: 'Messages', description: 'Reach parents and volunteers directly', href: '/#features', icon: ChatBubbleLeftRightIcon },
  { name: 'Security', description: 'One email sign-in, every church kept apart', href: '/#features', icon: FingerPrintIcon },
];
const WAYS_IN = [
  { name: 'Find your church', to: '/signin', icon: MagnifyingGlassIcon },
  { name: 'Bring your church', to: '/start', icon: PlusCircleIcon },
];

// Dashboards have their own sidebar (with the same logo), and check-in stations fill the screen.
const OWN_SHELL = ['/leader', '/kids', '/band', '/diaconado', '/station/'];
export const hasSiteNav = (pathname: string) => !OWN_SHELL.some((p) => pathname === p || pathname.startsWith(p.endsWith('/') ? p : p + '/'));

/**
 * The ChurchOps navbar, the same on every page: the logo, what ChurchOps does, and signing in (or, once signed
 * in, your pages and signing out). On the home page it sits over the hero; elsewhere it's a bar that stays on top.
 */
export function SiteNav() {
  const { pathname } = useLocation();
  const { token } = useMember();
  const [open, setOpen] = useState(false);
  if (!hasSiteNav(pathname)) return null;
  // Signed-in members get the app shell (TopNav and BottomNav) on their own pages instead.
  if ((token || memberToken.get()) && !['/signin', '/start', '/churches', '/owner'].some((p) => pathname.startsWith(p))) return null;

  const member = !!(token || memberToken.get());
  const parent = !!parentToken.get();
  const signedIn = member || parent || !!accountToken.get();
  const overlay = pathname === '/' && !member;
  const signOut = () => { signOutEverywhere(); location.assign('/'); };
  // Signed in, the bar shows your own pages; signed out, what ChurchOps is.
  const mine = [
    ...(member ? [{ name: 'My schedule', to: '/' }] : []),
    ...(parent ? [{ name: 'Kids check-in', to: '/parent' }] : []),
    ...(!member && !parent ? [{ name: 'My church', to: '/churches' }] : []),
  ];
  const link = 'text-sm/6 font-semibold text-gray-900 hover:text-accent-600 dark:text-white dark:hover:text-accent-300';
  const current = (to: string) => (pathname === to ? 'text-accent-600 dark:text-accent-300' : '');

  return (
    <header className={cn('inset-x-0 top-0 z-40 print:hidden', overlay ? 'absolute' : 'sticky border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-gray-900/85')}>
      <nav aria-label="Global" className={cn('mx-auto flex max-w-7xl items-center justify-between px-6 lg:px-8', overlay ? 'py-6' : 'h-16')}>
        <div className="flex lg:flex-1">
          <Link to="/" className="-m-1.5 p-1.5"><Brand /></Link>
        </div>
        <div className="flex lg:hidden">
          <button type="button" onClick={() => setOpen(true)} className="-m-2.5 inline-flex items-center justify-center rounded-md p-2.5 text-gray-700 dark:text-gray-200">
            <span className="sr-only">Open main menu</span>
            <Bars3Icon aria-hidden="true" className="size-6" />
          </button>
        </div>
        <div className="hidden lg:flex lg:gap-x-12">
          {signedIn ? mine.map((m) => <Link key={m.to} to={m.to} className={cn(link, current(m.to))}>{m.name}</Link>) : (
            <>
              <Popover className="relative">
                <PopoverButton className={cn('inline-flex items-center gap-x-1', link)}>
                  <span>Features</span>
                  <ChevronDownIcon aria-hidden="true" className="size-5" />
                </PopoverButton>
                <PopoverPanel transition className="absolute left-1/2 z-10 mt-5 flex w-screen max-w-max -translate-x-1/2 bg-transparent px-4 transition data-closed:translate-y-1 data-closed:opacity-0 data-enter:duration-200 data-enter:ease-out data-leave:duration-150 data-leave:ease-in">
                  {({ close }) => (
                    <div className="w-screen max-w-md flex-auto overflow-hidden rounded-3xl bg-white text-sm/6 shadow-lg outline-1 outline-gray-900/5 dark:bg-gray-800 dark:shadow-none dark:-outline-offset-1 dark:outline-white/10">
                      <div className="p-4">
                        {AREAS.map((item) => (
                          <div key={item.name} className="group relative flex gap-x-6 rounded-lg p-4 hover:bg-gray-50 dark:hover:bg-white/5">
                            <div className="mt-1 flex size-11 flex-none items-center justify-center rounded-lg bg-gray-50 group-hover:bg-white dark:bg-gray-700/50 dark:group-hover:bg-gray-700">
                              <item.icon aria-hidden="true" className="size-6 text-gray-600 group-hover:text-accent-600 dark:text-gray-400 dark:group-hover:text-white" />
                            </div>
                            <div>
                              <a href={item.href} onClick={() => close()} className="font-semibold text-gray-900 dark:text-white">{item.name}<span className="absolute inset-0" /></a>
                              <p className="mt-1 text-gray-600 dark:text-gray-400">{item.description}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                      <div className="grid grid-cols-2 divide-x divide-gray-900/5 bg-gray-50 dark:divide-white/10 dark:bg-gray-700/50">
                        {WAYS_IN.map((item) => (
                          <Link key={item.name} to={item.to} onClick={() => close()} className="flex items-center justify-center gap-x-2.5 p-3 font-semibold text-gray-900 hover:bg-gray-100 dark:text-white dark:hover:bg-gray-700/50">
                            <item.icon aria-hidden="true" className="size-5 flex-none text-gray-400 dark:text-gray-500" />{item.name}
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                </PopoverPanel>
              </Popover>
              {NAV.slice(1).map((item) => <a key={item.name} href={item.href} className={link}>{item.name}</a>)}
            </>
          )}
        </div>
        <div className="hidden lg:flex lg:flex-1 lg:justify-end">
          {signedIn
            ? <button type="button" onClick={signOut} className={link}>Sign out <span aria-hidden="true">&rarr;</span></button>
            : <Link to="/signin" className={cn(link, current('/signin'))}>Log in <span aria-hidden="true">&rarr;</span></Link>}
        </div>
      </nav>
      <Dialog open={open} onClose={setOpen} className="lg:hidden">
        <div className="fixed inset-0 z-50" />
        <DialogPanel className="fixed inset-y-0 right-0 z-50 w-full overflow-y-auto bg-white p-6 sm:max-w-sm sm:ring-1 sm:ring-gray-900/10 dark:bg-gray-900 dark:sm:ring-gray-100/10">
          <div className="flex items-center justify-between">
            <Link to="/" onClick={() => setOpen(false)} className="-m-1.5 p-1.5"><Brand /></Link>
            <button type="button" onClick={() => setOpen(false)} className="-m-2.5 rounded-md p-2.5 text-gray-700 dark:text-gray-200">
              <span className="sr-only">Close menu</span>
              <XMarkIcon aria-hidden="true" className="size-6" />
            </button>
          </div>
          <div className="mt-6 flow-root">
            <div className="-my-6 divide-y divide-gray-500/10 dark:divide-white/10">
              <div className="space-y-2 py-6">
                {signedIn
                  ? mine.map((m) => <Link key={m.to} to={m.to} onClick={() => setOpen(false)} className="-mx-3 block rounded-lg px-3 py-2 text-base/7 font-semibold text-gray-900 hover:bg-gray-50 dark:text-white dark:hover:bg-white/5">{m.name}</Link>)
                  : NAV.map((item) => <a key={item.name} href={item.href} onClick={() => setOpen(false)} className="-mx-3 block rounded-lg px-3 py-2 text-base/7 font-semibold text-gray-900 hover:bg-gray-50 dark:text-white dark:hover:bg-white/5">{item.name}</a>)}
              </div>
              <div className="space-y-2 py-6">
                {signedIn ? (
                  <button type="button" onClick={signOut} className="-mx-3 block w-[calc(100%+1.5rem)] rounded-lg px-3 py-2.5 text-left text-base/7 font-semibold text-gray-900 hover:bg-gray-50 dark:text-white dark:hover:bg-white/5">Sign out</button>
                ) : (
                  <>
                    <Link to="/signin" onClick={() => setOpen(false)} className="-mx-3 block rounded-lg px-3 py-2.5 text-base/7 font-semibold text-gray-900 hover:bg-gray-50 dark:text-white dark:hover:bg-white/5">Log in</Link>
                    <Link to="/start" onClick={() => setOpen(false)} className="-mx-3 block rounded-lg bg-accent-600 px-3 py-2.5 text-center text-base/7 font-semibold text-white hover:bg-accent-500">Bring your church</Link>
                  </>
                )}
              </div>
            </div>
          </div>
        </DialogPanel>
      </Dialog>
    </header>
  );
}
