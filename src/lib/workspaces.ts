// The app's workspaces: each is a set of top tabs, and each tab can have a few sub-pages for the sidebar.
// Defined once here and read by the top bar, the bottom tabs, the sidebar, the switcher and search.
import type { ComponentType, SVGProps } from 'react';
import { BuildingLibraryIcon, Cog6ToothIcon, FaceSmileIcon, HandRaisedIcon, HeartIcon, MusicalNoteIcon, UserGroupIcon, VideoCameraIcon } from '@heroicons/react/24/solid';
import type { Tint } from '@/components/ui/AppIcon';
import type { MemberData } from '@/lib/types';
import { storage } from '@/lib/storage';

type Icon = ComponentType<SVGProps<SVGSVGElement>>;
export type WsPage = { label: string; to: string; /** One line for the tab's menu. */ about?: string };
export type WsTab = WsPage & {
  /** Other paths that belong to this tab. A path may carry one query, like '/?tab=guides'. */
  also?: string[];
  /** Sub-pages for the sidebar, under short headings. */
  sub?: { heading?: string; pages: WsPage[] }[];
  /** How many things are waiting behind this tab. */
  count?: number;
};
export type Workspace = {
  id: string; name: string; about: string; icon: Icon; tint: Tint;
  group: 'My Church' | 'Ministries';
  tabs: WsTab[];
  /** Something waiting, shown on the tile: "3 requests". */
  badge?: string;
};

const ABOUT: Record<string, string> = {
  '/kids/desk': 'Check children in and print their tags', '/kids/stations': 'Set up kiosks and print stations', '/kids/live': 'Who is in each room right now', '/kids/station': 'The label printer for this device',
  '/kids/families': 'Parents, children and their details', '/kids/messages': 'Text a parent or a whole room', '/kids/attendance': 'Who came, week by week',
  '/kids/schedule': 'Who teaches and helps each week', '/kids/materials': 'Lessons and handouts', '/kids/plan': 'Assign teachers for the month',
  '/leader/schedule': 'Who serves at each service', '/leader/availability': 'Dates people can’t serve', '/leader/reminder': 'Send the week’s reminder', '/?tab=schedule': 'The dates you’re serving',
  '/leader/volunteers': 'Everyone on the team', '/leader/roles': 'Positions and who is trained', '/leader/profiles': 'Each volunteer’s record', '/leader/shirts': 'Sizes and who has one',
  '/leader/attendance': 'Who showed up to serve', '/leader/stats': 'Trends across the team',
  '/leader/directory': 'Every member and how to reach them', '/leader/families': 'Households, links and merging profiles',
  '/calendar': 'Services, events and retreats by month or week', '/leader/services': 'The regular weekly service times',
  '/leader/church': 'Name, address, sign-in and plan', '/leader/activity': 'Who changed what, and when',
};
const page = (label: string, to: string): WsPage => ({ label, to, about: ABOUT[to] });
const only = <T,>(on: unknown, ...items: T[]) => (on ? items : []);

/**
 * The workspaces this person can open, from what the server says they are. The server checks every request
 * again, so this list only decides what's offered. `staffOnly` is someone signed in with the old leader code
 * and no profile: they're offered every dashboard.
 */
export function workspacesFor(data: MemberData | null, staffOnly = false): Workspace[] {
  const admin = staffOnly || data?.access === 'admin';
  const supervisor = admin || !!data?.access;
  const joined = (id: string) => !!data?.teams?.some((t) => t.id === id && t.joined);
  const serves = !!data && (data.teams?.some((t) => t.joined) || data.months.some((m) => m.services.some((s) => Object.values(s.slots).some((v) => v.me))));
  const kidsLead = admin || data?.kids === 'lead' || data?.kids === 'admin';
  const n = data?.badges || {};
  const plural = (count: number | undefined, one: string, many: string) => (count ? `${count} ${count === 1 ? one : many}` : undefined);

  const out: Workspace[] = [{
    id: 'my', name: 'My Church', about: 'Home, your profile, giving and kids check-in', icon: BuildingLibraryIcon, tint: 'indigo', group: 'My Church',
    tabs: [
      { label: 'Home', to: '/', also: ['/events', '/roll', '/calendar'] },
      { label: 'My Profile', to: '/profile', also: ['/?tab=serving'] },
      { label: 'Giving', to: '/giving' },
      { label: 'Kids Check-in', to: '/parent' },
    ],
  }];

  if (staffOnly || data?.kids) out.push({
    id: 'kids', name: 'Kids', about: 'Check-in, pickup, rooms and families', icon: FaceSmileIcon, tint: 'pink', group: 'Ministries',
    tabs: [
      { label: 'Check-in', to: '/kids/desk', sub: [{ pages: [page('Check-in desk', '/kids/desk'), page('Stations', '/kids/stations'), page('Live board', '/kids/live'), page('Print station', '/kids/station')] }] },
      { label: 'Pickup', to: '/kids/today' },
      ...only(kidsLead, { label: 'Rooms', to: '/kids/setup' }),
      { label: 'Roster', to: '/kids/families', sub: [{ pages: [page('Families', '/kids/families'), page('Messages', '/kids/messages'), page('Attendance', '/kids/attendance')] }] },
      { label: 'Schedule', to: '/kids/schedule', sub: [{ pages: [page('Schedule', '/kids/schedule'), page('Teaching material', '/kids/materials'), ...only(kidsLead, page('Build schedule', '/kids/plan'))] }] },
      ...only(kidsLead, { label: 'Team', to: '/kids/staff' }),
    ],
  });

  if (supervisor) out.push({
    id: 'production', name: 'Production', about: 'The service schedule, the team and its guides', icon: VideoCameraIcon, tint: 'blue', group: 'Ministries',
    tabs: [
      { label: 'Schedule', to: '/leader/schedule', also: ['/?tab=schedule'], sub: [{ pages: [page('Schedule', '/leader/schedule'), page('Availability', '/leader/availability'), ...only(admin, page('Reminder', '/leader/reminder')), ...only(serves, page('My dates', '/?tab=schedule'))] }] },
      ...only(admin, { label: 'Team', to: '/leader/volunteers', sub: [{ pages: [page('Volunteers', '/leader/volunteers'), page('Roles', '/leader/roles'), page('Profiles', '/leader/profiles'), page('Shirts', '/leader/shirts')] }] }),
      { label: 'Guides', to: '/leader/guides', also: ['/?tab=guides'] },
      { label: 'Attendance', to: '/leader/attendance', sub: admin ? [{ pages: [page('Attendance', '/leader/attendance'), page('Stats', '/leader/stats')] }] : undefined },
    ],
  });
  else if (joined('production') || (serves && !data?.kids && !data?.band)) out.push({
    id: 'production', name: joined('production') || !data?.teams?.some((t) => t.joined) ? 'Production' : 'Serving', about: 'Your dates, the lineup and your guides', icon: VideoCameraIcon, tint: 'blue', group: 'Ministries',
    tabs: [{ label: 'My schedule', to: '/?tab=schedule' }, { label: 'Guides', to: '/?tab=guides' }],
  });

  if (staffOnly || data?.band) out.push({
    id: 'band', name: 'Band', about: 'Setlists, songs and charts', icon: MusicalNoteIcon, tint: 'purple', group: 'Ministries',
    tabs: [{ label: 'Setlists', to: '/band/sets' }, { label: 'Songs', to: '/band/songs' }, { label: 'Members', to: '/band/members' }],
  });

  if (supervisor) out.push({
    id: 'diakonos', name: 'Diakonos', about: 'Ushers, greeters, offering and communion', icon: HandRaisedIcon, tint: 'teal', group: 'Ministries',
    tabs: [{ label: 'Schedule', to: '/diaconado' }, ...only(data?.home?.canMark, { label: 'Attendance', to: '/roll' })],
  });

  if (data?.home?.cellLeader || (admin && !staffOnly)) out.push({
    id: 'cells', name: 'Cells', about: 'Your cell, the lesson, weekly reports and a space to meet', icon: UserGroupIcon, tint: 'green', group: 'Ministries',
    tabs: [{ label: 'My Cell', to: '/leading' }, { label: 'Lesson Plan', to: '/leading/lesson' }, { label: 'Reports', to: '/leading/reports' }, { label: 'Reserve a Space', to: '/leading/space' }, { label: 'Stats', to: '/leading/stats' }],
  });

  if (admin) out.push({
    id: 'pastoral', name: 'Pastoral', about: 'The directory, follow-up, cells and growth', icon: HeartIcon, tint: 'red', group: 'Ministries', badge: plural(n.followUp, 'to follow up', 'to follow up'),
    tabs: [
      { label: 'Overview', to: '/leader/pastoral' },
      { label: 'Directory', to: '/leader/directory', sub: [{ pages: [page('Directory', '/leader/directory'), page('Families', '/leader/families')] }] },
      { label: 'Follow-Up', to: '/leader/followup', count: n.followUp },
      { label: 'Cells', to: '/leader/cells' },
      { label: 'Growth', to: '/leader/growth' },
    ],
  });

  if (admin || data?.home?.finance) out.push({
    id: 'admin', name: 'Admin', about: admin ? 'People, services, rooms, giving and settings' : 'The giving ledger', icon: Cog6ToothIcon, tint: 'gray', group: 'Ministries', badge: plural(n.requests, 'request', 'requests'),
    tabs: [
      ...only(admin, { label: 'People', to: '/leader/people', count: n.requests }, { label: 'Services', to: '/calendar', sub: [{ pages: [page('Calendar', '/calendar'), page('Weekly times', '/leader/services')] }] }),
      ...only(admin && !staffOnly, { label: 'Rooms', to: '/rooms' }),
      { label: 'Giving', to: '/finance' },
      ...only(admin, { label: 'Settings', to: '/leader/church', sub: [{ pages: [page('Church settings', '/leader/church'), page('Activity log', '/leader/activity')] }] }),
    ],
  });
  return out;
}

/** How well a path like '/leader/people' or '/?tab=guides' matches where the browser is: 0 for no match, longer is better. */
function fit(target: string, pathname: string, search: string) {
  const [path, query] = target.split('?');
  if (query) return path === pathname && new URLSearchParams(search).get(query.split('=')[0]) === query.split('=')[1] ? 1000 : 0;
  if (path === '/') return pathname === '/' && !new URLSearchParams(search).get('tab') ? 1 : 0;
  return pathname === path || pathname.startsWith(path + '/') ? path.length : 0;
}

/** Which workspace and tab the current page belongs to. When two fit equally, the one used last wins. */
export function locate(list: Workspace[], pathname: string, search: string) {
  const last = lastWorkspace.get();
  let best: { ws: Workspace; tab: WsTab; score: number } | null = null;
  for (const ws of list) for (const tab of ws.tabs) {
    // A tab's own pages beat a page it only borrows (`also`).
    const own = [tab.to, ...(tab.sub || []).flatMap((s) => s.pages.map((p) => p.to))];
    const score = Math.max(...own.map((x) => { const n = fit(x, pathname, search); return n ? n + 0.5 : 0; }), ...(tab.also || []).map((x) => fit(x, pathname, search)));
    if (score && (!best || score > best.score || (score === best.score && ws.id === last && best.ws.id !== last))) best = { ws, tab, score };
  }
  return best;
}
/** Whether a sidebar link is the page that's open. */
export const isOpen = (to: string, pathname: string, search: string) => fit(to, pathname, search) > 0;

export const lastWorkspace = { get: () => storage.get('workspace') || 'my', set: (id: string) => storage.set('workspace', id) };
