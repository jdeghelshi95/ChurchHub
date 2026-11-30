import { EmailSignIn } from '@/features/auth/EmailSignIn';
import { hasStaffAuth } from '@/lib/session';
import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router';
import { AppShell } from '@/components/AppShell';
import { Card } from '@/components/ui/Card';
import { memberToken } from '@/lib/storage';
import { signOutEverywhere } from '@/lib/session';
import { Loading } from '@/features/member/MemberPage';
import { memberApi } from '@/features/member/memberApi';
import { BandProvider, useBandRaw } from './BandContext';

const PAGES = [{ path: 'sets', label: 'Schedule and setlists' }, { path: 'songs', label: 'Songs and charts' }, { path: 'members', label: 'Members' }];

export function BandLayout() {
  return <BandProvider><BandFrame /></BandProvider>;
}

function BandFrame() {
  const { data, error, act } = useBandRaw();
  const go = useNavigate();
  const { pathname } = useLocation();
  if (!data) {
    if (!error) return <Loading />;
    if (!hasStaffAuth()) return <EmailSignIn next={location.pathname} />;
    return <div className="mx-auto grid min-h-dvh max-w-md place-items-center px-4"><Card title="Band" description={error}><Link to="/signin" className="text-sm font-semibold text-accent-600">Back to sign-in</Link></Card></div>;
  }
  if (!PAGES.some((p) => p.path === pathname.split('/')[2])) return <Navigate to="/band/sets" replace />;
  const token = memberToken.get();
  return (
    <AppShell
      ministry="band"
      canSwitch={data.me.level === 'admin'}
      eyebrow={`Band${data.editor ? ' · Leader' : ''}`}
      title={data.me.name === 'Leader' ? 'Church Hub' : data.me.name}
      base="/band"
      nav={[{ label: 'Band', pages: PAGES }]}
      onRefresh={() => act({ action: 'load' }, 'Up to date.')}
      onSignOut={() => { signOutEverywhere(); go('/'); }}
      saveTheme={token ? (t) => memberApi.setTheme(token, t) : undefined}
    >
      <Outlet />
    </AppShell>
  );
}
