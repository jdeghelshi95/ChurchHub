import { post } from '@/lib/api';
import type { CalendarData, TeamNeed, Answer, FinanceBoard, LeaderPanel, MemberData, MyGiving, Roster } from '@/lib/types';

const call = <T,>(body: object) => post<T>('/api/member', body);

/** Every request the volunteer side makes. Signing in happens on the one email sign-in (accountApi). */
export const memberApi = {
  load: (token: string) => call<MemberData>({ action: 'load', token }),
  answer: (token: string, date: string, role: string, answer: 'yes' | 'no', note = '') =>
    call<{ answers: Record<string, Answer>; off: Record<string, 1>; swapped: number; cover: string | null }>({ action: 'answer', token, date, role, answer, note }),
  setDays: (token: string, off: Record<string, 1>, on: Record<string, 1>) => call<{ off: Record<string, 1>; on: Record<string, 1>; swapped: number }>({ action: 'setOff', token, off, on }),
  setShirt: (token: string, size: string) => call<{ shirt: string }>({ action: 'setShirt', token, size }),
  setTheme: (token: string, theme: string) => call<{ theme: string }>({ action: 'setTheme', token, theme }),
  joinTeam: (token: string, team: string) => call<MemberData>({ action: 'joinTeam', token, team }),
  leaveTeam: (token: string, team: string) => call<MemberData>({ action: 'leaveTeam', token, team }),
  saveProfile: (token: string, p: { birthdate: string; address: string; city: string; state: string; zip: string }) => call<MemberData>({ action: 'saveProfile', token, ...p }),
  myStep: (token: string, kind: string, done: boolean, date = '') => call<MemberData>({ action: 'myStep', token, kind, done, date }),
  encounter: (token: string, event: string, going: boolean) => call<MemberData>({ action: 'encounter', token, event, going }),
  attLoad: (token: string, date = '') => call<Roster>({ action: 'attLoad', token, date }),
  attMark: (token: string, date: string, personId: string, status: string, service = '') => call<Roster>({ action: 'attMark', token, date, personId, status, service }),
  attFinish: (token: string, date: string, done: boolean) => call<Roster>({ action: 'attFinish', token, date, done }),
  readNotifications: (token: string) => call<MemberData>({ action: 'readNotifications', token }),
  panel: (token: string) => call<LeaderPanel>({ action: 'panel', token }),
  cellReport: (token: string, r: { cellId: string; guests: number; offering: number; notes: string; present: string[] }) => call<LeaderPanel>({ action: 'cellReport', token, ...r }),
  cellNote: (token: string, personId: string, method: string, note: string) => call<LeaderPanel>({ action: 'cellNote', token, personId, method, note }),
  giving: (token: string) => call<MyGiving>({ action: 'giving', token }),
  giveOnline: (token: string, amount: number, fund: string) => call<{ url: string }>({ action: 'giveOnline', token, amount, fund }),
  finance: (token: string) => call<FinanceBoard>({ action: 'finance', token }),
  recordGift: (token: string, g: { personId: string; amount: number; fund: string; method: string; date: string; note: string }) => call<FinanceBoard>({ action: 'recordGift', token, ...g }),
  voidGift: (token: string, id: string) => call<FinanceBoard>({ action: 'voidGift', token, id }),
  connectStart: (token: string) => call<{ url: string }>({ action: 'connectStart', token }),
  connectCheck: (token: string) => call<FinanceBoard>({ action: 'connectCheck', token }),
  familySearch: (token: string, q: string) => call<{ people: { id: string; name: string }[] }>({ action: 'familySearch', token, q }),
  familyAddChild: (token: string, c: { name: string; birth: string; allergies: string }) => call<MemberData>({ action: 'familyAddChild', token, ...c }),
  familyRequest: (token: string, personId: string, relation: string) => call<MemberData>({ action: 'familyRequest', token, personId, relation }),
  familyInvite: (token: string, email: string, relation: string) => call<MemberData>({ action: 'familyInvite', token, email, relation }),
  familyRespond: (token: string, id: string, accept: boolean) => call<MemberData>({ action: 'familyRespond', token, id, accept }),
  familyCancel: (token: string, id: string) => call<MemberData>({ action: 'familyCancel', token, id }),
  calendar: (token: string, from: string, to: string) => call<CalendarData>({ action: 'calendar', token, from, to }),
  calSave: (token: string, from: string, to: string, entry: Record<string, unknown>) => call<CalendarData>({ action: 'calSave', token, from, to, ...entry }),
  calRemove: (token: string, from: string, to: string, key: string, scope: string) => call<CalendarData>({ action: 'calRemove', token, from, to, key, scope }),
  calRestore: (token: string, from: string, to: string, key: string) => call<CalendarData>({ action: 'calRestore', token, from, to, key }),
  roomSave: (token: string, from: string, to: string, room: Record<string, unknown>) => call<CalendarData>({ action: 'roomSave', token, from, to, ...room }),
  roomRemove: (token: string, from: string, to: string, id: string) => call<CalendarData>({ action: 'roomRemove', token, from, to, id }),
  needs: (token: string, only = '') => call<{ needs: TeamNeed[] }>({ action: 'needs', token, only }),
  needSet: (token: string, only: string, key: string, team: string, status: string) => call<{ needs: TeamNeed[] }>({ action: 'needSet', token, only, key, team, status }),
  cancelTeam: (token: string, team: string) => call<MemberData>({ action: 'cancelTeam', token, team }),
};
