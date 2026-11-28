// Shapes of the data the API sends. Dates are 'YYYY-MM-DD' strings and months are 'YYYY-MM'.

export type Answer = { a: 'yes' | 'no'; note?: string; at?: string };
/** Attendance marks: Present, Tardy, Missed, Excused. */
export type Mark = 'P' | 'T' | 'M' | 'E';
export type Access = 'admin' | 'supervisor';

export type Person = {
  id: string;
  name: string;
  /** Group id → four '0'/'1' characters for Friday, Saturday, Sunday and Monday. */
  roles: Record<string, string>;
  number?: string;
  username?: string;
  access?: Access;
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
  myGroups: string[];
  guides: Record<string, Guide[]>;
  shirtOpen: boolean;
  shirt: string;
  /** Date → time (ms) after which "can't serve" can no longer be chosen. */
  closeAt: Record<string, number>;
};
