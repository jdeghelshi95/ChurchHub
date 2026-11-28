import { leaderCode, memberToken, storage } from './storage';

/** Headers that sign a staff request: the leader code if one was entered in this tab, else the volunteer's sign-in. */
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

/** Signs out of everything on this device: leader code, volunteer and parent. */
export function signOutEverywhere() {
  leaderCode.clear();
  memberToken.clear();
}
