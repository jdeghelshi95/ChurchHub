import type { TeamRequest } from '@/components/TeamRequests';
// Shapes of the data the API sends. Dates are 'YYYY-MM-DD' strings and months are 'YYYY-MM'.

export type Answer = { a: 'yes' | 'no'; note?: string; at?: string };
/** Attendance marks: Present, Tardy, Missed, Excused. */
export type Mark = 'P' | 'T' | 'M' | 'E';
export type Access = 'admin' | 'supervisor';

export type Person = {
  id: string;
  name: string;
  /** First and last name, kept apart so people can be found by last name. */
  first?: string;
  last?: string;
  /** Group id → four '0'/'1' characters for Friday, Saturday, Sunday and Monday. */
  roles: Record<string, string>;
  number?: string;
  username?: string;
  access?: Access;
  /** Mobile number for sign-in codes, 10 digits. Only admins see it. */
  phone?: string;
};

export type Service = { date: string; slots: Record<string, string> };
export type Month = { month: string; live: boolean; postedAt: string | null; services: Service[] };

export type Swap = { date: string; role: string; from: string; to: string; at: string; lastResort?: boolean };
export type Guide = { id: string; title: string; video: string; note: string };

export type LeaderData = {
  level: Access;
  people: Person[];
  months: Record<string, Month>;
  /** Person id → 'date|role' → answer. */
  answers: Record<string, Record<string, Answer>>;
  /** Person id → dates they can't serve. */
  off: Record<string, Record<string, 1>>;
  /** Person id → extra dates they offered. */
  on: Record<string, Record<string, 1>>;
  pinSet: Record<string, boolean>;
  /** 'date|role' → who was scheduled and how it went. */
  attendance: Record<string, { id: string; s: Mark }>;
  swaps: Swap[];
  guides: Record<string, Guide[]>;
  shirtsOff: boolean;
  shirts: Record<string, string>;
  /** Date → person id → where else they serve that day, like "Kids · Preschool teacher". */
  busy: Record<string, Record<string, string>>;
  /** The Kids and Band schedules, for the pastoral view. */
  ministries: {
    kids: { date: string; title: string; slots: { label: string; personId: string }[] }[];
    band: { date: string; title: string; players: { id: string; part: string }[]; songs: number }[];
  };
  /** The signed-in volunteer's Kids Ministry role, if any. */
  kidsRole: string | null;
  /** After setting up an admin login: the new sign-in and username. */
  adminToken?: string;
  adminUsername?: string;
  /** Whether sign-in needs a code sent by text (on once the text-message settings are added). */
  textCodes?: boolean;
  /** The church this dashboard is for. */
  org?: { id: string; name: string; address?: string; city: string; state: string; zip: string; status?: 'pending' | 'active' | 'paused'; tier?: string; requestedTier?: string };
  /** People asking to join with their ChurchOps profile, waiting for an admin. */
  joins?: { id: string; name: string; phone: string; email?: string; as: 'volunteer' | 'parent'; at: string }[];
  /** Each person's sign-in email (admins only). */
  emails?: Record<string, string>;
  /** Volunteers asking to join a team (admins only). */
  teamRequests?: TeamRequest[];
  serviceTimes?: ServiceTime[];
  churchEvents?: ChurchEvent[];
  /** The most recent changes made by admins (admins only). */
  /** Households, waiting requests, likely duplicate profiles and past merges (admins only). */
  families?: FamiliesBoard | null;
  audit?: { by: string; action: string; entity: string; id: string; detail: Record<string, unknown>; at: string }[];
  /** Cells, their weekly reports and the sermons (admins only). */
  cells?: CellsBoard | null;
  /** Attendance standing, follow-up notes and assigned leaders (admins only). */
  care?: CareBoard | null;
  /** Everyone's growth steps and the Encounter retreats (admins only). */
  growth?: GrowthBoard | null;
  /** Pastor and Finance Admin roles by person (admins only). */
  extraRoles?: Record<string, string[]>;
};

export type MemberSlot = { name: string; me: boolean };
export type MemberService = { date: string; slots: Record<string, MemberSlot> };

export type MemberData = {
  token?: string;
  me: { name: string };
  username: string;
  months: { month: string; services: MemberService[] }[];
  answers: Record<string, Answer>;
  off: Record<string, 1>;
  on: Record<string, 1>;
  /** Four '0'/'1' characters: the weekdays this person usually serves. */
  days: string;
  canMon: boolean;
  access: Access | null;
  theme: string;
  /** Upcoming dates they serve in other ministries. */
  other: { date: string; what: string }[];
  /** Their Kids Ministry and Band roles, if any. */
  kids: string | null;
  band: string | null;
  myGroups: string[];
  /** The church, its weekly service times and upcoming events. */
  churchHome?: ChurchHome;
  /** Their own details, growth path and retreats to sign up for. */
  profile?: MyProfile | null;
  /** What else this person is, for their home screen. */
  home?: { pastor: boolean; finance: boolean; cellLeader: boolean; parent: boolean; canMark?: boolean };
  notifications?: { id: string; kind: string; body: string; at: string; unread: boolean }[];
  /** Counts of things waiting, for the workspace tiles. */
  badges?: { requests?: number; followUp?: number };
  /** Their household, and family requests waiting either way. */
  family?: MyFamily | null;
  /** Every team at the church someone can serve on, and whether they're on it. */
  teams: { id: string; label: string; ministry: string; joined: boolean; requested?: boolean; roles?: string[] }[];
  guides: Record<string, Guide[]>;
  shirtOpen: boolean;
  shirt: string;
  /** Date → time (ms) after which "can't serve" can no longer be chosen. */
  closeAt: Record<string, number>;
};

/** One step on the growth path. Status '' means not yet. */
export type GrowthStep = { id: string; label: string; status: '' | 'registered' | 'completed'; date: string };
export type Encounter = { id: string; name: string; startsOn: string; endsOn: string; location: string; capacity: number; taken: number; mine: boolean };
export type MyProfile = { birthdate: string; address: string; city: string; state: string; zip: string; growth: GrowthStep[]; encounters: Encounter[] };
export type GrowthBoard = {
  marks: Record<string, Record<string, { status: 'registered' | 'completed'; date: string }>>;
  cellLeaders: string[];
  /** Everyone on at least one team. */
  serving: string[];
  encounters: (Encounter & { people: { id: string; attended: boolean }[] })[];
};

export type Standing = { state: 'ok' | 'watch' | 'absent'; missed: number; last: string; since: string; percent: number | null; tone: '' | 'green' | 'yellow' | 'red' };
export type CareBoard = {
  rules: { weeks: number; green: number; yellow: number };
  standing: Record<string, Standing>;
  leaders: Record<string, string[]>;
  notes: Record<string, { id: string; author: string; method: string; note: string; date: string }[]>;
  history: Record<string, { missed: number; started: string; returned: string }[]>;
  expected: Record<string, string[]>;
};
export type Roster = { dates: string[]; date: string; closed: boolean; services?: { id: string; name: string; start: string }[]; people: { id: string; name: string; status: '' | 'present' | 'excused'; service?: string }[] };

export type Sermon = { weekOf: string; title: string; scripture: string; video: string; study: string };
export type CellReport = { place?: string; cellId: string; weekOf: string; guests: number; offering: number; notes: string; present: number; total: number; here: string[] };
export type Cell = { id: string; name: string; meets: string; people: { id: string; name: string; phone: string; leader: boolean }[] };
export type CellsBoard = { cells: Cell[]; reports: CellReport[]; sermons: Sermon[]; week: string };
export type LeaderPanel = {
  week: string;
  sermon: Sermon | null;
  cells: (Omit<Cell, 'people'> & {
    people: (Cell['people'][number] & { standing: Standing | null; notes: { id: string; author: string; method: string; note: string; date: string }[] })[];
    report: CellReport | null;
    reports: CellReport[];
    stats: { members: number; average: number | null; guests: number; offering: number; needCare: number };
  })[];
};

export type Gift = { id: string; date: string; amount: number; fund: string; method: string; status: string; note: string; person: string; name: string; by: string };
/** 'off': no payment keys yet. 'connect': the church still has to connect its account. 'on': members can give online. */
export type OnlineGiving = 'off' | 'connect' | 'on';
export type MyGiving = { online: OnlineGiving; funds: string[]; gifts: Gift[]; years: Record<string, number>; church: string };
export type FinanceBoard = { online: OnlineGiving; funds: string[]; gifts: Gift[]; people: { id: string; name: string }[]; totals: { fund: string; month: number; year: number }[] };

/** day: 0 is Sunday. Times are 'HH:MM' on the church's own clock. */
export type ServiceTime = { id: string; name: string; day: number; start: string; end: string; language: string; location: string };
export type ChurchEvent = { id: string; title: string; date: string; time: string; end: string; location: string; description: string; image: string };
export type ChurchHome = { church: { id: string; name: string; address: string; city: string; state: string; zip: string; timezone: string }; services: ServiceTime[]; events: ChurchEvent[] };

export type MyFamily = {
  name: string;
  adults: { id: string; name: string; relation: string; me: boolean; linked: boolean }[];
  kids: { id: string; name: string; birth: string }[];
  incoming: { id: string; from: string; relation: string }[];
  outgoing: { id: string; to: string; relation: string }[];
};
export type FamiliesBoard = {
  families: { id: string; name: string; adults: { name: string; relation: string; personId: string }[]; kids: string[] }[];
  pending: { id: string; from: string; to: string; relation: string; at: string }[];
  duplicates: { a: string; b: string; why: string }[];
  merges: { kept: string; merged: string; by: string; at: string }[];
};

export type NeedStatus = 'needed' | 'in_progress' | 'filled';
export type CalEntry = {
  key: string; source: 'series' | 'event' | 'encounter'; kind: 'service' | 'event' | 'retreat'; title: string; date: string; endDate: string; start: string; end: string;
  location: string; roomId: string; notes: string; teams: { team: string; label: string; status: NeedStatus }[]; repeats: boolean; until: string; skipped: boolean; changed: boolean;
};
export type TeamNeed = { key: string; team: string; label: string; status: NeedStatus; date: string; title: string; start: string; canSet: boolean };
export type Room = { id: string; name: string; location: string; capacity: number; bookable: boolean };
export type CalendarData = { entries: CalEntry[]; rooms: Room[]; teams: { id: string; label: string }[]; services: { name: string; start: string; end: string }[]; canEdit: boolean; unfilled: TeamNeed[] };

export type Booking = { id: string; roomId: string; room: string; cellId: string; cell: string; date: string; start: string; end: string; expected: number; weekly: boolean; seriesId: string };
export type SpacesData = { rooms: Room[]; blockedDays: number[]; cells: { id: string; name: string }[]; bookings: Booking[]; all: Booking[]; maxMinutes: number; today: string; admin: boolean };
