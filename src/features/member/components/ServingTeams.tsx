import { useState, type ComponentType, type SVGProps } from 'react';
import { HandRaisedIcon, MusicalNoteIcon, PuzzlePieceIcon, UserGroupIcon, VideoCameraIcon } from '@heroicons/react/24/outline';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/cn';
import { useMember } from '../MemberContext';
import { memberApi } from '../memberApi';

type Icon = ComponentType<SVGProps<SVGSVGElement>>;
/** Each team's picture, colours and what it does. */
const LOOK: Record<string, { icon: Icon; tile: string; about: string }> = {
  production: { icon: VideoCameraIcon, tile: 'from-sky-400 to-indigo-600', about: 'Sound, lyrics, cameras, livestream and photos' },
  diaconado: { icon: HandRaisedIcon, tile: 'from-amber-400 to-orange-600', about: 'Ushers, greeters, offering and communion' },
  kids: { icon: PuzzlePieceIcon, tile: 'from-pink-400 to-rose-600', about: 'Teach and care for children during services' },
  band: { icon: MusicalNoteIcon, tile: 'from-violet-400 to-purple-700', about: 'Vocals and instruments for worship' },
};
const FALLBACK = { icon: UserGroupIcon, tile: 'from-accent-400 to-accent-700', about: '' };

/** A glowing cross: what the request button turns into once it's pressed. Amber while waiting, accent once serving. */
function GlowCross({ waiting }: { waiting: boolean }) {
  return (
    <span role="img" aria-label={waiting ? 'Requested' : 'Serving'} className={cn('cross-glow relative grid size-12 place-items-center sm:size-14 rounded-full text-white', waiting ? 'cross-amber bg-linear-to-br from-amber-300 to-orange-500' : 'bg-linear-to-br from-accent-400 to-accent-700')}>
      <span aria-hidden="true" className="cross-burst absolute inset-0 rounded-full" />
      <svg viewBox="0 0 24 24" className="relative size-8" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" aria-hidden="true">
        <path className="cross-line" d="M12 3.500v17" />
        <path className="cross-line cross-line-2" d="M6.500 9h11" />
      </svg>
    </span>
  );
}

/**
 * The Serving tab: every team at the church as a big card with its own picture. "Request to join" glows and
 * radiates; pressing it turns it into a glowing cross while a leader approves, and it stays lit once you serve.
 */
export function ServingTeams() {
  const { data, token, reload } = useMember();
  const toast = useToast();
  const [busy, setBusy] = useState('');
  if (!data || !token) return null;
  const teams = data.teams || [];
  const tap = async (t: (typeof teams)[number]) => {
    setBusy(t.id);
    try {
      await (t.joined ? memberApi.leaveTeam(token, t.id) : t.requested ? memberApi.cancelTeam(token, t.id) : memberApi.joinTeam(token, t.id));
      await reload();
      toast(t.joined ? `You left ${t.label}.` : t.requested ? 'Request cancelled.' : `Request sent to ${t.label}. A leader will approve it and assign your role.`);
    } catch (e) { toast((e as Error).message); } finally { setBusy(''); }
  };
  return (
    <>
      <div className="text-center">
        <h2 className="text-xl font-semibold sm:text-2xl tracking-tight text-gray-900 dark:text-white">Where would you like to serve?</h2>
        <p className="mx-auto mt-1 max-w-md text-xs/5 sm:mt-2 sm:text-sm/6 text-gray-500 dark:text-gray-400">Ask to join any team. A leader approves your request and assigns your role, then schedules you.</p>
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:gap-4">
        {teams.map((t) => {
          const { icon: TeamArt, tile, about } = LOOK[t.id] || FALLBACK;
          const lit = t.joined || t.requested;
          return (
            <li key={t.id} className={cn('group relative flex flex-col items-center gap-2 overflow-hidden rounded-3xl bg-white px-3 py-4 text-center sm:gap-3 sm:px-6 sm:py-8 shadow-sm ring-1 transition-shadow duration-300 hover:shadow-xl dark:bg-gray-900',
              t.joined ? 'ring-2 ring-accent-500' : t.requested ? 'ring-2 ring-amber-400' : 'ring-gray-900/5 dark:ring-white/10')}>
              <span aria-hidden="true" className={cn('team-aura absolute -top-12 left-1/2 size-40 -translate-x-1/2 sm:-top-16 sm:size-56 rounded-full bg-linear-to-br opacity-25 blur-3xl transition-opacity duration-500 group-hover:opacity-50', tile)} />
              <span className={cn('team-tile relative grid size-16 shrink-0 place-items-center rounded-2xl sm:size-28 sm:rounded-[2rem] bg-linear-to-br text-white shadow-xl transition duration-300 group-hover:scale-105 group-hover:rotate-3', tile)}>
                <TeamArt className="size-9 sm:size-16" />
              </span>
              <div className="relative">
                <p className="text-base/5 font-semibold tracking-tight text-gray-900 sm:text-xl dark:text-white">{t.label}</p>
                <p className="mt-1 text-xs/4 text-gray-500 sm:text-sm dark:text-gray-400">{about}</p>
              </div>
              <div className="relative mt-auto flex min-h-28 flex-col items-center justify-end gap-1 sm:gap-1.5">
                {lit ? (
                  <>
                    <GlowCross key={t.joined ? 'j' : 'r'} waiting={!t.joined} />
                    <p className={cn('text-xs/4 font-semibold sm:text-sm', t.joined ? 'text-accent-600 dark:text-accent-300' : 'text-amber-600 dark:text-amber-300')}>{t.joined ? `Serving${t.roles?.length ? ` · ${t.roles.join(', ')}` : ''}` : 'Requested'}</p>
                    <button type="button" disabled={busy === t.id} onClick={() => tap(t)} className="cancel-btn relative mt-1 mb-1 rounded-full bg-linear-to-br from-rose-500 to-red-600 px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap text-white transition active:scale-90 disabled:opacity-60 sm:px-4 sm:py-2 sm:text-sm">{busy === t.id ? 'One moment…' : t.joined ? 'Leave team' : 'Cancel request'}</button>
                  </>
                ) : (
                  <button type="button" disabled={busy === t.id} onClick={() => tap(t)} className="serve-btn relative mb-2 rounded-full px-3.5 py-2 text-sm font-semibold whitespace-nowrap sm:px-6 sm:py-3 sm:text-base text-white transition active:scale-90 disabled:opacity-60">
                    <span aria-hidden="true" className="serve-ring absolute inset-0 rounded-full" />
                    <span aria-hidden="true" className="serve-ring serve-ring-2 absolute inset-0 rounded-full" />
                    <span className="relative">{busy === t.id ? 'Sending…' : 'Request to join'}</span>
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
