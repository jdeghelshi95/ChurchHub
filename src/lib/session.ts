import { accountToken, currentOrg, leaderCode, memberToken, storage } from './storage';
import type { Entered } from '@/features/account/accountApi';

/** Headers that sign a staff request: the person's sign-in at their church. */
export const staffHeaders = (): Record<string, string> => {
  const code = leaderCode.get();
  return code ? { 'x-leader-code': code } : { 'x-member-token': memberToken.get() || '' };
};
export const hasStaffAuth = () => !!leaderCode.get() || !!memberToken.get();

/** A parent's sign-in for Kids Ministry check-in, kept across visits. */
export const parentToken = {
  get: () => storage.get('parentToken'),
  set: (t: string) => storage.set('parentToken', t),
  clear: () => storage.remove('parentToken'),
};

/** Keeps a church's sign-ins on this device after signing in: the volunteer record and/or the family. */
export function openChurch(e: Entered) {
  leaderCode.clear();
  currentOrg.set(e.org);
  if (e.token) memberToken.set(e.token); else memberToken.clear();
  if (e.parentToken) parentToken.set(e.parentToken); else parentToken.clear();
}

/** Signs out of everything on this device. */
export function signOutEverywhere() {
  leaderCode.clear();
  memberToken.clear();
  parentToken.clear();
  accountToken.clear();
}
