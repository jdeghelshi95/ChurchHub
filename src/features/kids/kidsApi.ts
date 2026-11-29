import { post } from '@/lib/api';
import { parentToken, staffHeaders } from '@/lib/session';
import type { MaybeVerify, Verify } from '@/features/auth/CodeStep';
import type { KioskFamily, KioskResult, LiveData, ParentData, RoomDetail, StaffData } from './types';

/** Parent requests: sign-in and registration need no token; everything else sends the family's token. */
export const parentApi = {
  register: (parent: string, phone: string, pin: string) => post<MaybeVerify<ParentData & { token: string }>>('/api/kids', { action: 'register', parent, phone, pin }),
  signIn: (phone: string, pin: string, claim = false) => post<MaybeVerify<ParentData & { token: string }>>('/api/kids', { action: 'plogin', phone, pin, claim }),
  /** The texted-code step of signing in. */
  code: {
    check: (ticket: string, code: string) => post<ParentData & { token: string }>('/api/kids', { action: 'pcheckCode', ticket, code }),
    resend: (ticket: string) => post<{ verify: Verify }>('/api/kids', { action: 'presendCode', ticket }),
  },
  act: (body: { action: string } & Record<string, unknown>) => post<ParentData>('/api/kids', body, { 'x-parent-token': parentToken.get() || '' }),
};

/** The live board's counts. Supervisors can read these too. */
export const liveApi = () => post<LiveData>('/api/kids', { action: 'live' }, staffHeaders());
/** One room's children and their needs. Kids Team and admins only. */
export const liveRoomApi = (roomId: string) => post<RoomDetail>('/api/kids', { action: 'liveRoom', roomId }, staffHeaders());

/** The self check-in kiosk: look a family up by phone, then check the chosen children in. */
export const kioskApi = {
  lookup: (phone: string) => post<KioskFamily>('/api/kids', { action: 'kioskLookup', phone }, staffHeaders()),
  checkIn: (fid: string, kidIds: string[], printHere: boolean) => post<KioskResult>('/api/kids', { action: 'kioskCheckin', fid, kidIds, printHere }, staffHeaders()),
  /** The kiosk's own printer failed, so the print station prints these instead. */
  sendToStation: (kidIds: string[]) => post<unknown>('/api/kids', { action: 'markUnprinted', kidIds }, staffHeaders()),
};

/** Staff requests, signed with the leader code or the volunteer's sign-in. */
export const staffApi = (body: { action: string } & Record<string, unknown>) => post<StaffData>('/api/kids', body, staffHeaders());
