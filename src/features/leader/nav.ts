import type { ComponentType } from 'react';
import { CalendarIcon, ClipboardIcon, CogIcon, OverviewIcon } from '@/components/ui/icons';

export type NavPage = { path: string; label: string; adminOnly?: boolean };
export type NavSection = { label: string; icon: ComponentType<{ className?: string }>; pages: NavPage[] };

/** The dashboard's sections and the pages in each. Admin-only pages are hidden from supervisors. */
export const NAV: NavSection[] = [
  { label: 'Overview', icon: OverviewIcon, pages: [{ path: 'pastoral', label: 'Pastoral view' }] },
  {
    label: 'Scheduling', icon: CalendarIcon, pages: [
      { path: 'schedule', label: 'Schedule' },
      { path: 'availability', label: 'Availability' },
      { path: 'reminder', label: 'Reminder', adminOnly: true },
    ],
  },
  {
    label: 'Supervisor tools', icon: ClipboardIcon, pages: [
      { path: 'attendance', label: 'Attendance' },
      { path: 'stats', label: 'Attendance stats', adminOnly: true },
      { path: 'profiles', label: 'Volunteer profiles', adminOnly: true },
      { path: 'guides', label: 'Guides' },
    ],
  },
  {
    label: 'Admin tools', icon: CogIcon, pages: [
      { path: 'volunteers', label: 'Volunteers', adminOnly: true },
      { path: 'roles', label: 'Roles', adminOnly: true },
      { path: 'people', label: 'People', adminOnly: true },
      { path: 'directory', label: 'Member directory', adminOnly: true },
      { path: 'families', label: 'Families', adminOnly: true },
      { path: 'followup', label: 'Follow-up', adminOnly: true },
      { path: 'cells', label: 'Cells & sermons', adminOnly: true },
      { path: 'growth', label: 'Growth & Encounter', adminOnly: true },
      { path: 'shirts', label: 'Shirts', adminOnly: true },
      { path: 'activity', label: 'Activity log', adminOnly: true },
      { path: 'services', label: 'Service times & events', adminOnly: true },
      { path: 'church', label: 'Church settings', adminOnly: true },
    ],
  },
];

export const visibleNav = (isAdmin: boolean) =>
  NAV.map((s) => ({ ...s, pages: s.pages.filter((p) => isAdmin || !p.adminOnly) })).filter((s) => s.pages.length);
