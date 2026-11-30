import { Navigate, Outlet, useLocation, useNavigate } from 'react-router';
import { AppShell } from '@/components/AppShell';
import { memberToken } from '@/lib/storage';
import type { TeamId } from '@/lib/roles';
import { Loading } from '@/features/member/MemberPage';
import { memberApi } from '@/features/member/memberApi';
import { EmailSignIn } from '@/features/auth/EmailSignIn';
import { AdminSetup } from './components/AdminSetup';
import { useLeader, useLeaderData } from './LeaderContext';
import { visibleNav } from './nav';

/** Signs the leader in if needed, then shows the dashboard frame and the current page. */
export function LeaderLayout({ ministry = 'production' }: { ministry?: TeamId }) {
  const { data, needsSignIn, message } = useLeader();
  if (needsSignIn || (!data && message)) return <EmailSignIn message={needsSignIn ? '' : message} next={location.pathname} />;
  if (!data) return <Loading />;
  return <Dashboard ministry={ministry} />;
}

function Dashboard({ ministry }: { ministry: TeamId }) {
  const { isAdmin, data, act, signOut } = useLeaderData();
  // Waiting join requests show as a badge on People & numbers.
  const waiting = data?.joins?.length || 0;
  const nav = visibleNav(isAdmin).map((s) => ({ ...s, pages: s.pages.map((p) => (p.path === 'people' ? { ...p, count: waiting } : p)) }));
  const { pathname } = useLocation();
  const go = useNavigate();
  const page = pathname.split('/')[2] || '';
  // A supervisor who opens an admin page goes to the schedule instead.
  if (ministry === 'production' && !nav.some((s) => s.pages.some((p) => p.path === page))) return <Navigate to="/leader/schedule" replace />;
  const token = memberToken.get();
  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <AppShell
      ministry={ministry}
      canSwitch={isAdmin}
      eyebrow={`${hello}${data.level === 'admin' ? '' : ' · Supervisor'}${data.org ? ` · ${data.org.name}` : ''}`}
      title={ministry === 'diaconado' ? 'Diaconado' : 'Production'}
      base={ministry === 'production' ? '/leader' : undefined}
      nav={ministry === 'production' ? nav : undefined}
      onRefresh={() => act({ action: 'load' }, 'Up to date.')}
      onSignOut={() => { signOut(); go('/'); }}
      saveTheme={token ? (t) => memberApi.setTheme(token, t) : undefined}
    >
      <AdminSetup />
      {data.level === 'admin' && data.org?.status === 'pending' && (
        <p role="status" className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-600/20 dark:bg-amber-400/10 dark:text-amber-200">
          <b>Your subscription is pending.</b> Church Hub will contact you to set up billing. Everything works meanwhile.
        </p>
      )}
      <Outlet />
    </AppShell>
  );
}
