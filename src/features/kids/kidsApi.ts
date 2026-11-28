import { post } from '@/lib/api';
import { parentToken, staffHeaders } from '@/lib/session';
import type { ParentData, StaffData } from './types';

/** Parent requests: sign-in and registration need no token; everything else sends the family's token. */
export const parentApi = {
  register: (parent: string, phone: string, pin: string) => post<ParentData & { token: string }>('/api/kids', { action: 'register', parent, phone, pin }),
  signIn: (phone: string, pin: string, claim = false) => post<ParentData & { token: string }>('/api/kids', { action: 'plogin', phone, pin, claim }),
  act: (body: { action: string } & Record<string, unknown>) => post<ParentData>('/api/kids', body, { 'x-parent-token': parentToken.get() || '' }),
};

/** Staff requests, signed with the leader code or the volunteer's sign-in. */
export const staffApi = (body: { action: string } & Record<string, unknown>) => post<StaffData>('/api/kids', body, staffHeaders());
