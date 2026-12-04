// Shapes of the Kids Ministry data the API sends (api/kids.js).

export type Diapers = 'no' | 'diapers' | 'pullups' | 'training';
export type Kid = {
  id: string; name: string; first?: string; last?: string; birth: string;
  allergies: string; medical: string; diapers: Diapers; bottle: string; food: string; notes: string;
  /** Filled in for staff: their age today and the room they belong in. */
  age?: number; roomId?: string;
};
export type Adult = { id: string; name: string; relation: string; phone: string };
/** cap is how many children the room can take; 0 means no limit. */
export type Room = { id: string; name: string; min: number; max: number; cap?: number };
export type Entry = {
  fid: string; kidId: string; name: string; roomId: string; code: string; inAt: string; by: string;
  outAt?: string; outBy?: string; printedAt?: string;
  /** Set when a teacher asks for the parent, like a diaper change. */
  care?: Care;
  /** For staff: the child's details, age and parent. */
  info?: (Kid & { age: number; parent: string; phone: string; pickup: string }) | null;
};
/** A request for a child's parent: a diaper change, or anything else with a note. notified is when the parent was told. */
export type Care = { kind: 'diaper' | 'parent'; note: string; at: string; by: string; notified?: string; notifiedBy?: string };
export const careLabel = (c: Care) => (c.kind === 'diaper' ? 'Needs a diaper change' : `Needs parent${c.note ? `: ${c.note}` : ''}`);

export type Message = { from: 'parent' | 'staff'; name: string; text: string; at: string };
/** size is the Brother DK roll's id from shared/labels.js. */
export type LabelDesign = {
  header: string; footer: string; age: boolean; room: boolean; allergy: boolean; medical: boolean; food?: boolean; parent: boolean; date: boolean; big: boolean;
  /** The DK roll, by its id in shared/labels.js. */
  size?: string;
  /** On a 62 mm roll: the label stands upright, text across the tape, instead of lying along it. */
  tall?: boolean;
};
export type StaffRole = 'lead' | 'teacher' | 'assistant' | 'checkin';

export type ParentData = {
  token?: string;
  family: { id: string; parent: string; phone: string; adults: Adult[]; kids: Kid[]; theme?: string; hasPin: boolean };
  date: string;
  rooms: Room[];
  entries: Entry[];
  /** Today's pickup code for this family, once checked in. */
  code: string;
  /** Set when staff asked the family to come pick up. */
  reminder: { at: string; by: string } | null;
  chat: Message[];
  unread: boolean;
  /** Kid id → number of visits. */
  history: Record<string, number>;
  kidRooms: Record<string, string>;
};

export type StaffFamily = { id: string; parent: string; phone: string; email?: string; hasPin: boolean; adults: Adult[]; code: string; kids: (Kid & { age: number; roomId: string })[] };
export type Material = { id: string; title: string; video: string; link: string; note: string; by: string; at: string };
export type KidsSlot = { id: string; roomId: string; role: 'teacher' | 'assistant' | 'checkin'; label: string; personId: string };
export type KidsService = { id: string; date: string; title: string; slots: KidsSlot[] };

export type StaffData = {
  teamRequests?: import('@/components/TeamRequests').TeamRequest[];
  me: { level: StaffRole | 'admin'; name: string; id?: string };
  date: string;
  rooms: Room[];
  label: LabelDesign;
  entries: Entry[];
  reminders: Record<string, { at: string; by: string }>;
  families: StaffFamily[];
  chats: { fid: string; parent: string; kids: string; messages: Message[]; unread: boolean; last: string }[];
  materials: Record<string, Material[]>;
  schedule: KidsService[];
  busy: Record<string, Record<string, string>>;
  team: { id: string; name: string; role: StaffRole }[];
  attendance: { perDate: { date: string; count: number }[]; perKid: Record<string, { n: number; last: string; name: string }> };
  /** Everyone in ChurchOps, for leaders managing the team. */
  staff: { id: string; name: string; kids: { role: StaffRole } | null; media: boolean }[];
  /** Set after creating a family, so the page can open it. */
  newFamily?: string;
};

/** The live board: counts per room right now. Names are first name and last initial only. */
export type LiveData = {
  date: string;
  updated: string;
  /** Whether this viewer may open a room to see each child. */
  details: boolean;
  totals: { here: number; in: number; out: number; families: number; waiting: number; care: number };
  rooms: { id: string; name: string; min: number; max: number; cap: number; here: number; allergies: number; medical: number; diapers: number; dietary: number; care: number; teachers: string[] }[];
  recent: { name: string; roomId: string; at: string; by: string; out: boolean }[];
  arrivals: [string, number][];
};

/** One room on the live board, opened: each child and what teachers need to know. */
export type RoomDetail = {
  room: Room;
  updated: string;
  kids: { kidId: string; name: string; age: number | null; inAt: string; code: string; allergies: string; medical: string; food: string; bottle: string; diapers: Diapers; notes: string; parent: string; phone: string; pickup: string; care: Care | null }[];
};

/** What the self check-in kiosk sees after a phone number lookup. */
export type KioskFamily = { fid: string; parent: string; kids: { id: string; name: string; room: string; allergy: boolean; here: boolean }[] };
export type KioskResult = { code: string; date: string; rooms: Room[]; label: LabelDesign; family: { id: string; parent: string; code: string }; entries: Entry[]; checkedIn: string[] };

export const DIAPER_LABEL: Record<Diapers, string> = { no: 'No', diapers: 'Diapers', pullups: 'Pull-ups', training: 'Potty training' };
export const ROLE_LABEL: Record<string, string> = { lead: 'Kids Ministry lead', teacher: 'Teacher', assistant: 'Assistant teacher', checkin: 'Check-in desk', admin: 'Admin' };
export const roomName = (rooms: Room[], id?: string) => rooms.find((r) => r.id === id)?.name || 'Room';
export const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
export const fmtPhone = (p: string) => (p ? `(${p.slice(0, 3)}) ${p.slice(3, 6)}-${p.slice(6)}` : '');
