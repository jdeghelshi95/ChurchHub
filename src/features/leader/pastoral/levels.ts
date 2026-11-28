import type { Tone } from '@/components/ui/Badge';

/** What each colour means on an upcoming day. */
export const UPCOMING: Partial<Record<Tone, string>> = { g: 'Covered', y: 'Waiting on replies', o: '1 person missing', r: '2 or more missing', n: 'Not marked yet' };
/** What each colour means on a past day: the share of scheduled people who showed up. */
export const PAST: Partial<Record<Tone, string>> = { g: '90% or more showed up', y: '75–89% showed up', o: '50–74% showed up', r: 'Under 50% showed up', n: 'Not marked yet' };

export const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
