import { DAY_BIT, SETUP_TIME } from '../../shared/roles.js';

export const pad = (n: number) => String(n).padStart(2, '0');
const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Today's date in the viewer's time zone. */
export const today = () => isoDay(new Date());
export const thisMonth = () => today().slice(0, 7);

/** A date at midday, so time-zone shifts never move it to another day. */
export const dt = (d: string) => new Date(d + 'T12:00:00');
export const addDays = (d: string, n: number) => {
  const x = dt(d);
  x.setDate(x.getDate() + n);
  return isoDay(x);
};
export const addMonths = (m: string, n: number) => {
  const [y, mo] = m.split('-').map(Number);
  const x = new Date(y, mo - 1 + n, 1);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}`;
};

export const dayName = (d: string) => dt(d).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
export const weekday = (d: string) => dt(d).toLocaleDateString('en-US', { weekday: 'long' });
export const shortDate = (d: string) => dt(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
export const monthName = (m: string) => dt(m + '-01').toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
export const monthOnly = (m: string) => dt(m + '-01').toLocaleDateString('en-US', { month: 'long' });

/** Position of a service day in a volunteer's day string (Fri, Sat, Sun, Mon), or undefined on other days. */
export const bitOf = (d: string): number | undefined => (DAY_BIT as Record<number, number>)[dt(d).getDay()];
export const DAY_SHORT = ['Fri', 'Sat', 'Sun', 'Mon'];

/** Setup time shown to people, like "6:30 PM". */
export function setupAt(d: string) {
  const t = (SETUP_TIME as Record<number, string>)[dt(d).getDay()];
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  return `${h % 12 || 12}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}`;
}

/** The month to open first: the current one if it exists, else the next, else the latest. */
export const pickMonth = (list: string[]) => list.find((x) => x >= thisMonth()) || list[list.length - 1];

/** The days of a month laid out for a calendar: blanks before the 1st, then each date. */
export function monthGrid(m: string): (string | null)[] {
  const [y, mo] = m.split('-').map(Number);
  const n = new Date(y, mo, 0).getDate();
  const lead = new Date(y, mo - 1, 1).getDay();
  return [...Array(lead).fill(null), ...Array.from({ length: n }, (_, i) => `${m}-${pad(i + 1)}`)];
}
