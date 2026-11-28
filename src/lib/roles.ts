import { ROLES, MONDAY_ROLES, GROUP, GROUP_LABEL, TEAMS, TEAM_OF, SHIRT_SIZES } from '../../shared/roles.js';

export { ROLES, MONDAY_ROLES, TEAMS, SHIRT_SIZES };
export type TeamId = 'production' | 'kids' | 'band' | 'diaconado';

export const groupOf = (role: string) => (GROUP as Record<string, string>)[role];
export const groupLabel = (group: string) => (GROUP_LABEL as Record<string, string>)[group] || group;
export const GROUPS = Object.keys(GROUP_LABEL);
export const teamOfGroup = (group: string) => (TEAM_OF as Record<string, TeamId>)[group];
export const teamOf = (role: string) => teamOfGroup(groupOf(role));
/** True when the group has a role that runs on Mondays. */
export const servesMonday = (group: string) => MONDAY_ROLES.some((r) => groupOf(r) === group);
export const key = (date: string, role: string) => date + '|' + role;

/** Colours for each group's tag: Media groups each have their own; the other teams share one per team. */
const GROUP_TONE: Record<string, string> = {
  FOH: 'bg-blue-50 text-blue-700 ring-blue-600/20 dark:bg-blue-400/10 dark:text-blue-300 dark:ring-blue-400/25',
  Lyrics: 'bg-red-50 text-red-700 ring-red-600/20 dark:bg-red-400/10 dark:text-red-300 dark:ring-red-400/25',
  Livestream: 'bg-orange-50 text-orange-700 ring-orange-600/20 dark:bg-orange-400/10 dark:text-orange-300 dark:ring-orange-400/25',
  CamSteady: 'bg-green-50 text-green-700 ring-green-600/20 dark:bg-green-400/10 dark:text-green-300 dark:ring-green-400/25',
  CamWireless: 'bg-purple-50 text-purple-700 ring-purple-600/20 dark:bg-purple-400/10 dark:text-purple-300 dark:ring-purple-400/25',
  Photos: 'bg-pink-50 text-pink-700 ring-pink-600/20 dark:bg-pink-400/10 dark:text-pink-300 dark:ring-pink-400/25',
};
const TEAM_TONE: Record<TeamId, string> = {
  production: 'bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-400/10 dark:text-sky-300 dark:ring-sky-400/25',
  kids: 'bg-fuchsia-50 text-fuchsia-700 ring-fuchsia-600/20 dark:bg-fuchsia-400/10 dark:text-fuchsia-300 dark:ring-fuchsia-400/25',
  band: 'bg-violet-50 text-violet-700 ring-violet-600/20 dark:bg-violet-400/10 dark:text-violet-300 dark:ring-violet-400/25',
  diaconado: 'bg-amber-50 text-amber-800 ring-amber-600/20 dark:bg-amber-400/10 dark:text-amber-300 dark:ring-amber-400/25',
};
export const groupTone = (group: string) => GROUP_TONE[group] || TEAM_TONE[teamOfGroup(group)] || TEAM_TONE.production;

/** Solid colour of each group, for the left edge of a lineup row and the reminder image. */
const GROUP_INK: Record<string, [string, string]> = {
  FOH: ['#1d4ed8', '#dbe7ff'], Lyrics: ['#b91c1c', '#fde2e2'], Livestream: ['#a8420a', '#ffe6d2'],
  CamSteady: ['#15703d', '#d6f2e0'], CamWireless: ['#6227c9', '#ece3ff'], Photos: ['#ad1668', '#ffdfef'],
};
const TEAM_INK: Record<TeamId, [string, string]> = {
  production: ['#0369a1', '#e0f2fe'], kids: ['#a21caf', '#fae8ff'], band: ['#6d28d9', '#ede9fe'], diaconado: ['#92400e', '#fef3c7'],
};
export const groupInk = (group: string) => GROUP_INK[group] || TEAM_INK[teamOfGroup(group)] || TEAM_INK.production;

/** Gradient behind each team's icon. */
export const TEAM_GRADIENT: Record<TeamId, string> = {
  production: 'from-sky-500 to-cyan-400 shadow-sky-500/30',
  kids: 'from-fuchsia-500 to-pink-400 shadow-fuchsia-500/30',
  band: 'from-violet-500 to-purple-400 shadow-violet-500/30',
  diaconado: 'from-amber-500 to-orange-400 shadow-amber-500/30',
};
export const teamName = (t: TeamId) => TEAMS.find((x) => x.id === t)!.name;
