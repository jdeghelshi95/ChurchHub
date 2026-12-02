import { post } from '@/lib/api';
import type { Answer, MemberData } from '@/lib/types';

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
  encounter: (token: string, event: string, going: boolean) => call<MemberData>({ action: 'encounter', token, event, going }),
  cancelTeam: (token: string, team: string) => call<MemberData>({ action: 'cancelTeam', token, team }),
};
