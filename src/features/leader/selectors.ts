import { addDays, bitOf, today } from '@/lib/dates';
import { ROLES, TEAMS, groupOf, key, teamOf, type TeamId } from '@/lib/roles';
import type { Answer, LeaderData, Mark, Person, Service } from '@/lib/types';
import type { Tone } from '@/components/ui/Badge';

/**
 * Questions the dashboard asks about the data: who can serve a date, how each slot stands,
 * attendance streaks and each team's health. They are plain functions so they are easy to test.
 */
export function createSelectors(d: LeaderData) {
  const person = (id: string): Person | undefined => d.people.find((p) => p.id === id);
  const nameOf = (id: string) => person(id)?.name || '';
  const allServices = () => Object.values(d.months).flatMap((m) => m.services);
  const serviceOn = (date: string) => allServices().find((s) => s.date === date);

  /** Their answer for a slot. A day marked off counts as "can't serve". */
  const answerOf = (id: string, date: string, role: string): Answer | undefined => {
    if (!id) return undefined;
    const a = d.answers[id]?.[key(date, role)];
    return d.off?.[id]?.[date] ? { a: 'no', note: a?.note || 'Marked this day as can’t serve' } : a;
  };
  const saidNo = (id: string, date: string) =>
    !!d.off?.[id]?.[date] || Object.entries(d.answers[id] || {}).some(([k, v]) => k.startsWith(date + '|') && v.a === 'no');
  const saidYes = (id: string, date: string) => Object.entries(d.answers[id] || {}).some(([k, v]) => k.startsWith(date + '|') && v.a === 'yes');
  const offered = (id: string, date: string) => !!d.on?.[id]?.[date];
  /** They picked this weekday for the group, or offered this date. */
  const picked = (p: Person, group: string, date: string) => p.roles[group]?.[bitOf(date) ?? -1] === '1' || offered(p.id, date);
  /** Scheduled on a day they didn't pick, and they haven't confirmed. */
  const wrongDay = (id: string, date: string, role: string) => {
    const p = id ? person(id) : undefined;
    return !!p && !picked(p, groupOf(role), date) && !saidNo(id, date) && d.answers[id]?.[key(date, role)]?.a !== 'yes';
  };

  /** Everyone qualified for a slot, sorted into who fits best. */
  const candidates = (month: string, s: Service, role: string) => {
    const g = groupOf(role), cur = s.slots[role], on = Object.values(s.slots);
    const counts: Record<string, number> = {};
    for (const x of d.months[month]?.services || []) for (const id of Object.values(x.slots)) if (id) counts[id] = (counts[id] || 0) + 1;
    const free: Person[] = [], other: Person[] = [], cant: Person[] = [], busy: Person[] = [], away: Person[] = [];
    const gone = d.busy?.[s.date] || {};
    for (const p of d.people) {
      if (!p.roles[g]) continue;
      (gone[p.id] && p.id !== cur ? away : saidNo(p.id, s.date) ? cant : p.id !== cur && on.includes(p.id) ? busy : picked(p, g, s.date) ? free : other).push(p);
    }
    // When each person last served before this date, in any month.
    const last: Record<string, string> = {};
    for (const m of Object.values(d.months)) for (const x of m.services) if (x.date < s.date) for (const id of Object.values(x.slots)) if (id && x.date > (last[id] || '')) last[id] = x.date;
    // Fewest dates this month first; between equals, whoever served longest ago (or never).
    const byTurn = (a: Person, b: Person) => (counts[a.id] || 0) - (counts[b.id] || 0) || (last[a.id] || '').localeCompare(last[b.id] || '') || a.name.localeCompare(b.name);
    free.sort(byTurn); other.sort(byTurn);
    return { free, other, cant, busy, away, gone, counts, last };
  };

  /** A slot's status for upcoming dates. */
  const slotStatus = (s: Service, role: string): { tone: Tone; label: string } => {
    const id = s.slots[role];
    if (!id) return { tone: 'r', label: 'Open' };
    const a = answerOf(id, s.date, role);
    if (a?.a === 'no') return { tone: 'r', label: 'Can’t serve' };
    if (wrongDay(id, s.date, role)) return { tone: 'o', label: 'Not their day' };
    return a ? { tone: 'g', label: 'Serving' } : { tone: 'y', label: 'No reply' };
  };

  /** Everyone who marked a date: can't serve, or offered or confirmed it. */
  const dayMarks = (date: string) => {
    const cant: Person[] = [], ok: Person[] = [];
    for (const p of d.people) {
      if (saidNo(p.id, date)) cant.push(p);
      else if (offered(p.id, date) || saidYes(p.id, date)) ok.push(p);
    }
    return { cant, ok };
  };

  /** How many misses in a row each person has, counting from their most recent marks. */
  const streaks = () => {
    const rec: Record<string, [string, Mark][]> = {};
    for (const [k, v] of Object.entries(d.attendance || {})) (rec[v.id] ||= []).push([k.split('|')[0], v.s]);
    const out: Record<string, number> = {};
    for (const [id, l] of Object.entries(rec)) {
      let n = 0;
      l.sort((a, b) => a[0].localeCompare(b[0]));
      for (const [, s] of l) { if (s === 'M') n++; else if (s === 'P' || s === 'T') n = 0; }
      out[id] = n;
    }
    return out;
  };

  /** Every date a person was scheduled, newest first, with its attendance mark if one was given. */
  const historyOf = (id: string) => {
    const att = d.attendance || {};
    const out: { date: string; role: string; s: Mark | '' }[] = [];
    for (const [k, v] of Object.entries(att)) if (v.id === id) { const [date, role] = k.split('|'); out.push({ date, role, s: v.s }); }
    for (const s of allServices()) for (const [r, pid] of Object.entries(s.slots)) if (pid === id && !att[key(s.date, r)]) out.push({ date: s.date, role: r, s: '' });
    return out.sort((a, b) => b.date.localeCompare(a.date));
  };

  /** Who serves for a ministry on a date: role (or part) and person id. Empty when the ministry doesn't meet that day. */
  const rosterOf = (date: string, team: TeamId): { role: string; id: string }[] => {
    if (team === 'kids') return d.ministries?.kids.filter((s) => s.date === date).flatMap((s) => s.slots.map((x) => ({ role: x.label, id: x.personId }))) || [];
    if (team === 'band') {
      const sets = d.ministries?.band.filter((s) => s.date === date) || [];
      return sets.flatMap((s) => (s.players.length ? s.players.map((p) => ({ role: p.part || 'Band', id: p.id })) : [{ role: 'Band', id: '' }]));
    }
    const s = serviceOn(date);
    return s ? ROLES.filter((r) => r in s.slots && teamOf(r) === team).map((r) => ({ role: r, id: s.slots[r] })) : [];
  };
  /** Every date any ministry serves, oldest first. */
  const pastoralDates = () => [...new Set([...allServices().map((s) => s.date), ...(d.ministries?.kids || []).map((s) => s.date), ...(d.ministries?.band || []).map((s) => s.date)])].sort();

  /**
   * How one ministry stands on one date. Upcoming: green when every role is filled and confirmed, yellow while
   * waiting (on replies, or on a Band setlist), orange with one person missing, red with two or more.
   * Past: the Production and Diaconado attendance score. Kids and Band don't take staff attendance, so past days are gray.
   */
  const teamDay = (date: string, team: TeamId) => {
    const roster = rosterOf(date, team);
    const t = { n: roster.length, open: 0, cant: 0, wait: 0, ok: 0, P: 0, T: 0, M: 0, E: 0, un: 0, score: null as number | null, tone: 'n' as Tone };
    if (!t.n) return t;
    const past = date < today();
    const tracked = team === 'production' || team === 'diaconado';
    for (const { role, id } of roster) {
      if (past) {
        if (!tracked) continue;
        const m = d.attendance?.[key(date, role)]?.s;
        if (!id) t.M++; else if (m) t[m]++; else t.un++;
        continue;
      }
      if (!id) { t.open++; continue; }
      if (!tracked) { t.ok++; continue; }
      const a = answerOf(id, date, role);
      if (a?.a === 'no') t.cant++; else if (!a || wrongDay(id, date, role)) t.wait++; else t.ok++;
    }
    // A Band service with players but no songs yet is still waiting on its setlist.
    if (team === 'band' && !past && t.ok && d.ministries.band.some((s) => s.date === date && !s.songs)) { t.wait = t.ok; t.ok = 0; }
    if (past) {
      const n = t.P + t.T + t.M;
      t.score = n ? (t.P + t.T) / n : null;
      t.tone = t.score === null ? 'n' : t.score >= 0.9 ? 'g' : t.score >= 0.75 ? 'y' : t.score >= 0.5 ? 'o' : 'r';
    } else {
      const short = t.open + t.cant;
      t.tone = short >= 2 ? 'r' : short === 1 ? 'o' : t.wait ? 'y' : 'g';
    }
    return t;
  };

  /** Each ministry's upcoming coverage and last-90-days attendance. */
  const teamTotals = () => {
    const since = addDays(today(), -90);
    const RANK: Record<Tone, number> = { n: 0, b: 0, g: 1, y: 2, o: 3, r: 4 };
    const out = Object.fromEntries(TEAMS.map((t) => [t.id, { slots: 0, ok: 0, wait: 0, short: 0, P: 0, T: 0, M: 0, next: '', tone: 'g' as Tone }])) as Record<TeamId, { slots: number; ok: number; wait: number; short: number; P: number; T: number; M: number; next: string; tone: Tone }>;
    for (const date of pastoralDates()) {
      for (const { id } of TEAMS) {
        const team = id as TeamId, t = teamDay(date, team);
        if (!t.n) continue;
        const o = out[team];
        if (date < today()) {
          if (date >= since) { o.P += t.P; o.T += t.T; o.M += t.M; }
          continue;
        }
        o.slots += t.n; o.ok += t.ok; o.wait += t.wait; o.short += t.open + t.cant;
        if (t.open + t.cant && (!o.next || date < o.next)) o.next = date;
        if (RANK[t.tone] > RANK[o.tone]) o.tone = t.tone;
      }
    }
    for (const o of Object.values(out)) if (!o.slots) o.tone = 'n';
    return out;
  };

  return { person, nameOf, allServices, serviceOn, answerOf, saidNo, saidYes, offered, picked, wrongDay, candidates, slotStatus, dayMarks, streaks, historyOf, rosterOf, pastoralDates, teamDay, teamTotals };
}

export type Selectors = ReturnType<typeof createSelectors>;

/** Words and colours for attendance marks. */
export const MARKS: Record<Mark | '', { label: string; tone: Tone }> = {
  P: { label: 'Present', tone: 'g' }, T: { label: 'Tardy', tone: 'y' }, M: { label: 'Missed', tone: 'r' }, E: { label: 'Excused', tone: 'b' }, '': { label: 'Not marked', tone: 'n' },
};
