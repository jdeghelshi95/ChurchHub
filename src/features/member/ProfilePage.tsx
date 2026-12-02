import { Link, Navigate } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ThemePicker } from '@/components/ThemePicker';
import { t } from '@/lib/strings';
import { Skeleton } from './ChurchHome';
import { FamilyCard } from './components/FamilyCard';
import { EncounterSignUp, GrowthPath, MyDetails } from './components/GrowthCards';
import { PasswordCard, ShirtPicker } from './components/ProfileCards';
import { useMember } from './MemberContext';
import { memberApi } from './memberApi';

/** Your own page: who you are here, your growth path, details, teams, password and signing out. */
export function ProfilePage() {
  const { data, token, loading, signOut } = useMember();
  if (!token || (!data && !loading)) return <Navigate to="/signin?next=/profile" replace />;
  if (!data) return <div className="mx-auto max-w-3xl px-4 pt-6"><Skeleton rows={4} /></div>;
  const onTeam = data.teams?.some((x) => x.joined);
  const roles = [data.access === 'admin' ? 'Admin' : data.access ? 'Supervisor' : '', data.home?.pastor ? 'Pastor' : '', data.home?.finance && data.access !== 'admin' ? 'Finance Admin' : '', data.home?.cellLeader ? 'Cell Leader' : '', onTeam ? 'Volunteer' : '', data.home?.parent ? 'Parent' : ''].filter(Boolean).join(' · ') || 'Member';
  const teams = (data.teams || []).filter((x) => x.joined || x.requested);
  return (
    <div className="stagger mx-auto grid max-w-3xl gap-5 px-4 pt-6 pb-10 sm:px-6">
      <header className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400">{roles}</p>
          <h1 className="truncate text-xl font-semibold tracking-tight text-gray-900 dark:text-white">{data.me.name}</h1>
        </div>
        <ThemePicker save={(theme) => memberApi.setTheme(token, theme)} />
      </header>
      <FamilyCard />
      <GrowthPath />
      <EncounterSignUp />
      <Card title="Serving teams" aside={<Link to="/?tab=serving" className="text-sm font-semibold text-accent-600 dark:text-accent-300">{teams.length ? 'Change' : 'Join a team'}</Link>}>
        {teams.length === 0 ? <p className="text-sm text-gray-500 dark:text-gray-400">You aren’t on a team yet.</p> : (
          <ul className="grid gap-1.5">{teams.map((x) => <li key={x.id} className="text-sm text-gray-700 dark:text-gray-300"><span className="font-medium text-gray-900 dark:text-white">{x.label}</span>{x.joined ? (x.roles?.length ? ` · ${x.roles.join(', ')}` : '') : ' · requested'}</li>)}</ul>
        )}
      </Card>
      <MyDetails />
      <ShirtPicker />
      <PasswordCard />
      <div><Button onClick={() => signOut()}>{t.signOut}</Button></div>
    </div>
  );
}
