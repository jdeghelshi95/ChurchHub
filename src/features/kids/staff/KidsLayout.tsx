import { setTabCount } from '@/lib/tabCounts';
import { GoSignIn } from '@/features/auth/EmailSignIn';
import { hasStaffAuth } from '@/lib/session';
import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router';
import { AppShell, type ShellSection } from '@/components/AppShell';
import { Card } from '@/components/ui/Card';
import { ChatIcon, ClipboardIcon, CogIcon, UserIcon } from '@/components/ui/icons';
import { dayName } from '@/lib/dates';
import { memberToken } from '@/lib/storage';
import { signOutEverywhere } from '@/lib/session';
import { Loading } from '@/features/member/MemberPage';
import { memberApi } from '@/features/member/memberApi';
import { ROLE_LABEL } from '../types';
import { KidsProvider, useKidsRaw } from './KidsContext';

/** The Kids Ministry pages, grouped the way the team works on a Sunday. Admin pages are for leads only. */
export function kidsNav(lead: boolean, unread: number): ShellSection[] {
  return [
    { label: 'Teachers', icon: UserIcon, pages: [{ path: 'today', label: 'Rooms and pickup' }, { path: 'schedule', label: 'Schedule' }, { path: 'materials', label: 'Teaching material' }] },
    { label: 'Check-in', icon: ClipboardIcon, pages: [{ path: 'stations', label: 'Stations' }, { path: 'live', label: 'Live board' }, { path: 'desk', label: 'Check-in desk' }, { path: 'station', label: 'Print station' }, { path: 'attendance', label: 'Attendance' }] },
    { label: 'Parents', icon: ChatIcon, pages: [{ path: 'families', label: 'Families' }, { path: 'messages', label: 'Messages', count: unread }] },
    ...(lead ? [{ label: 'Admin', icon: CogIcon, pages: [{ path: 'staff', label: 'Staff' }, { path: 'plan', label: 'Build schedule' }, { path: 'setup', label: 'Rooms and labels' }] }] : []),
  ];
}

export function KidsLayout() {
  return <KidsProvider><KidsFrame /></KidsProvider>;
}

function KidsFrame() {
  const { data, error, isLead, act } = useKidsRaw();
  const go = useNavigate();
  const { pathname } = useLocation();
  if (!data) {
    if (!error) return <Loading />;
    if (!hasStaffAuth()) return <GoSignIn />;
    return (
      <div className="mx-auto grid min-h-dvh max-w-md place-items-center px-4">
        <Card title="Kids Ministry" description={error}><Link to="/signin" className="text-sm font-semibold text-accent-600">Back to sign-in</Link></Card>
      </div>
    );
  }
  const unread = data.chats.filter((c) => c.unread).length;
  const nav = kidsNav(isLead, unread);
  // The top bar shows unread parent messages on the Roster tab and its Messages page.
  queueMicrotask(() => setTabCount('/kids/messages', unread));
  const page = pathname.split('/')[2] || '';
  if (!nav.some((s) => s.pages.some((p) => p.path === page))) return <Navigate to="/kids/today" replace />;
  const token = memberToken.get();
  return (
    <AppShell
      ministry="kids"
      canSwitch={data.me.level === 'admin'}
      eyebrow={`Kids Ministry · ${ROLE_LABEL[data.me.level] || ''}`}
      title={dayName(data.date)}
      base="/kids"
      nav={nav}
      onRefresh={() => act({ action: 'sload' }, 'Up to date.')}
      onSignOut={() => { signOutEverywhere(); go('/'); }}
      saveTheme={token ? (t) => memberApi.setTheme(token, t) : undefined}
    >
      <Outlet />
    </AppShell>
  );
}
