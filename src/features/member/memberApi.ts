import { post } from '@/lib/api';
import type { Answer, MemberData } from '@/lib/types';

const call = <T,>(body: object) => post<T>('/api/member', body);

/** Every request the volunteer side makes. */
export const memberApi = {
  start: (number: string) => call<{ hasPin: boolean }>({ action: 'start', number }),
  createPin: (number: string, pin: string) => call<MemberData & { token: string }>({ action: 'setPin', number, pin }),
  signIn: (number: string, pin: string) => call<MemberData & { token: string }>({ action: 'login', number, pin }),
  load: (token: string) => call<MemberData>({ action: 'load', token }),
  answer: (token: string, date: string, role: string, answer: 'yes' | 'no', note = '') =>
    call<{ answers: Record<string, Answer>; off: Record<string, 1>; swapped: number; cover: string | null }>({ action: 'answer', token, date, role, answer, note }),
  setDays: (token: string, off: Record<string, 1>, on: Record<string, 1>) => call<{ off: Record<string, 1>; on: Record<string, 1>; swapped: number }>({ action: 'setOff', token, off, on }),
  setShirt: (token: string, size: string) => call<{ shirt: string }>({ action: 'setShirt', token, size }),
  changePassword: (token: string, current: string, next: string) => call<{ token: string }>({ action: 'changePassword', token, current, next }),
  setTheme: (token: string, theme: string) => call<{ theme: string }>({ action: 'setTheme', token, theme }),
  setUsername: (token: string, username: string) => call<{ username: string }>({ action: 'setUsername', token, username }),
};
