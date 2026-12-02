import { PasswordSetting } from '@/features/auth/EmailSignIn';
import { useState } from 'react';
import { GroupTag } from '@/components/RoleTag';
import { GuideCard } from '@/components/GuideCard';
import { Card, Empty } from '@/components/ui/Card';
import { useToast } from '@/components/ui/Toast';
import { SHIRT_SIZES } from '@/lib/roles';
import { cn } from '@/lib/cn';
import { useMember } from '../MemberContext';
import { memberApi } from '../memberApi';

/** Lets the volunteer pick a team shirt size, while shirts are switched on. */
export function ShirtPicker() {
  const { data, token, patch, reload } = useMember();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!data?.shirtOpen || !token) return null;
  const pick = async (size: string) => {
    if (size === data.shirt) return;
    setBusy(true);
    try {
      const r = await memberApi.setShirt(token, size);
      patch({ shirt: r.shirt });
      toast(`Size ${r.shirt} saved.`);
    } catch (e) {
      toast((e as Error).message);
      reload();
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card title="Team shirt size" description={data.shirt ? `You picked ${data.shirt}. Tap another size to change it.` : 'Pick one size.'}>
      <div className="grid grid-cols-4 gap-2">
        {SHIRT_SIZES.map((s) => (
          <button key={s} type="button" disabled={busy} aria-pressed={s === data.shirt} onClick={() => pick(s)}
            className={cn('min-h-11 rounded-xl text-sm font-semibold ring-1 transition active:scale-95', s === data.shirt ? 'bg-accent-600 text-white ring-accent-600' : 'bg-white text-gray-800 ring-gray-300 hover:bg-gray-50 dark:bg-white/5 dark:text-gray-200 dark:ring-white/10')}>
            {s}
          </button>
        ))}
      </div>
    </Card>
  );
}

/** How-to guides for each role the volunteer has. */
export function MyGuides() {
  const { data } = useMember();
  if (!data) return null;
  if (!data.myGroups.length) return <Card><Empty>Guides appear here once you have a role.</Empty></Card>;
  return (
    <>
      {data.myGroups.map((g) => (
        <Card key={g} title={<GroupTag group={g} className="text-sm" />}>
          <div className="grid gap-4">
            {(data.guides[g] || []).map((x) => <GuideCard key={x.id} guide={x} />)}
            {!data.guides[g]?.length && <Empty>No guide for this role yet.</Empty>}
          </div>
        </Card>
      ))}
    </>
  );
}

/** An optional password for signing in without waiting for an emailed code. */
export function PasswordCard() {
  return <Card title="Sign-in password"><PasswordSetting /></Card>;
}

/** The Serving tab: every team at the church, by ministry. Volunteers add themselves, or leave, with one tap. */
export function ServingTeams() {
  const { data, token, reload } = useMember();
  const toast = useToast();
  const [busy, setBusy] = useState('');
  if (!data || !token) return null;
  const teams = data.teams || [];
  const ministries = [...new Set(teams.map((t) => t.ministry))];
  const tap = async (t: (typeof teams)[number]) => {
    setBusy(t.id);
    try {
      await (t.joined ? memberApi.leaveTeam(token, t.id) : t.requested ? memberApi.cancelTeam(token, t.id) : memberApi.joinTeam(token, t.id));
      await reload();
      toast(t.joined ? `You left ${t.label}.` : t.requested ? 'Request cancelled.' : `Request sent. A ${t.label} leader will approve it.`);
    } catch (e) { toast((e as Error).message); } finally { setBusy(''); }
  };
  return (
    <>
      <Card title="Where would you like to serve?" description="Ask to join as many teams as you like. A leader approves your request, then schedules you. You can mark days you can’t serve on My schedule." />
      {ministries.map((m) => (
        <Card key={m} title={m}>
          <ul className="divide-y divide-gray-100 dark:divide-white/5">
            {teams.filter((t) => t.ministry === m).map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <span className="font-medium">{t.label}</span>
                <button type="button" disabled={busy === t.id} onClick={() => tap(t)} aria-pressed={t.joined}
                  title={t.joined ? 'Tap to leave this team' : t.requested ? 'Tap to cancel your request' : undefined}
                  className={t.joined
                    ? 'rounded-lg bg-accent-600 px-3 py-1.5 text-sm font-semibold text-white shadow-xs hover:bg-accent-500 disabled:opacity-50'
                    : t.requested
                      ? 'rounded-lg bg-amber-50 px-3 py-1.5 text-sm font-semibold text-amber-800 ring-1 ring-amber-600/30 hover:bg-amber-100 disabled:opacity-50 dark:bg-amber-400/10 dark:text-amber-200'
                      : 'rounded-lg px-3 py-1.5 text-sm font-semibold text-gray-900 ring-1 ring-gray-300 hover:bg-gray-50 disabled:opacity-50 dark:text-white dark:ring-white/15 dark:hover:bg-white/5'}>
                  {t.joined ? 'Joined ✓' : t.requested ? 'Requested · Cancel' : 'Request to join'}
                </button>
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </>
  );
}
