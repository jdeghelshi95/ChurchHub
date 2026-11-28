import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router';
import { Segmented } from '@/components/ui/Segmented';
import { ChurchIcon, RefreshIcon } from '@/components/ui/icons';
import { memberToken } from '@/lib/storage';
import { Loading } from '@/features/member/MemberPage';
import { LeaderSignIn } from '@/features/auth/LeaderSignIn';
import { useLeader } from './LeaderContext';
import { visibleNav } from './nav';

/** Signs the leader in if needed, then shows the dashboard header and the current page. */
export function LeaderLayout() {
  const { data, needsSignIn, message, signIn } = useLeader();
  if (needsSignIn || (!data && message)) return <LeaderSignIn message={message} onSubmit={signIn} />;
  if (!data) return <Loading />;
  return <Dashboard />;
}

function Dashboard() {
  const { isAdmin, data, act, signOut } = useLeader();
  const nav = visibleNav(isAdmin);
  const { pathname } = useLocation();
  const go = useNavigate();
  const page = pathname.split('/')[2] || '';
  const section = nav.find((s) => s.pages.some((p) => p.path === page));
  // A supervisor who opens an admin page goes to the schedule instead.
  if (!section) return <Navigate to="/leader/schedule" replace />;
  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="mx-auto grid max-w-5xl gap-5 px-4 pt-2 pb-16">
      <header className="sticky top-2 z-30 min-w-0 rounded-2xl bg-white/80 shadow-lg shadow-gray-900/5 ring-1 ring-gray-900/5 backdrop-blur-xl dark:bg-gray-900/75 dark:shadow-black/30 dark:ring-white/10">
        <div className="flex items-center gap-3 px-4 pt-3 pb-2">
          <span className="grid size-10 place-items-center rounded-xl bg-linear-to-br from-indigo-500 via-violet-500 to-sky-400 text-white shadow-md shadow-indigo-500/30"><ChurchIcon /></span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-gray-500 dark:text-gray-400">{hello}{data?.level === 'admin' ? '' : ' · Supervisor'}</p>
            <p className="truncate text-lg font-semibold tracking-tight text-gray-900 dark:text-white">Church Hub</p>
          </div>
          {memberToken.get() && <Link to="/" className="hidden rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-900/5 sm:block dark:text-gray-200 dark:hover:bg-white/10">My schedule</Link>}
          <button type="button" aria-label="Refresh" onClick={() => act({ action: 'load' }, 'Up to date.')} className="grid size-10 place-items-center rounded-full text-gray-600 transition hover:bg-gray-900/5 active:rotate-180 active:scale-95 dark:text-gray-300 dark:hover:bg-white/10">
            <RefreshIcon />
          </button>
          <button type="button" onClick={() => { signOut(); go('/'); }} className="rounded-full bg-gray-900 px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-gray-700 active:scale-95 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200">
            Sign out
          </button>
        </div>
        <nav aria-label="Dashboard sections" className="grid gap-1 px-2 pb-2">
          <Segmented
            label="Section"
            value={section.label}
            onChange={(l) => go('/leader/' + nav.find((s) => s.label === l)!.pages[0].path)}
            options={nav.map((s) => ({ value: s.label, label: s.label, icon: <s.icon className="size-4.5" /> }))}
          />
          {section.pages.length > 1 && (
            <Segmented
              className="mx-2 border-0"
              variant="underline"
              label="Page"
              value={page}
              onChange={(p) => go('/leader/' + p)}
              options={section.pages.map((p) => ({ value: p.path, label: p.label }))}
            />
          )}
        </nav>
      </header>
      <main key={page} className="stagger grid min-w-0 gap-5">
        <Outlet />
      </main>
    </div>
  );
}
