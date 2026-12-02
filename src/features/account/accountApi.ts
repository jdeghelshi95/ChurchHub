import { post } from '@/lib/api';
import { accountToken } from '@/lib/storage';

/** A church as someone searching for theirs sees it. */
export type OrgCard = { id: string; name: string; address?: string; city: string; state: string; zip: string };
/** The church on a profile, and where the request to join it stands. */
export type MyChurch = OrgCard & { as: 'volunteer' | 'parent'; status: 'pending' | 'approved' | 'declined' | 'paused' };
export type Profile = { name: string; firstName: string; lastName: string; phone: string; address: string; city: string; state: string; zip: string };
export type AccountView = { account: Profile & { id: string; email: string; hasPassword: boolean }; churches: MyChurch[] };
export type Signed = AccountView & { token: string };
/** Opening a church: its sign-ins for the volunteer record and/or the family, and where to go first. */
export type Entered = { kind: 'member' | 'parent'; token: string; parentToken: string; dest: string; org: OrgCard };

const call = <T,>(body: object) => post<T>('/api/account', body, { 'x-org': '' });
const signed = <T,>(body: object) => call<T>({ ...body, token: accountToken.get() || '' });

/** ChurchOps profiles: one email sign-in for everyone. */
export const accountApi = {
  emailStart: (email: string) => call<{ sent: true; email: string }>({ action: 'emailStart', email }),
  emailVerify: (email: string, code: string) => call<Signed>({ action: 'emailVerify', email, code }),
  emailLink: (accessToken: string) => call<Signed>({ action: 'emailLink', accessToken }),
  passwordLogin: (email: string, password: string) => call<Signed>({ action: 'passwordLogin', email, password }),
  me: () => signed<AccountView>({ action: 'me' }),
  setName: (name: string) => signed<AccountView>({ action: 'setName', name }),
  setPassword: (password: string) => signed<{ saved: true }>({ action: 'setPassword', password }),
  setProfile: (p: Partial<Profile>) => signed<AccountView>({ action: 'setProfile', ...p }),
  nearby: () => signed<{ orgs: OrgCard[]; near: string }>({ action: 'nearby' }),
  search: (q: { zip?: string; city?: string; state?: string; name?: string }) => call<{ orgs: OrgCard[] }>({ action: 'searchOrgs', ...q }),
  requestJoin: (org: string, as: 'volunteer' | 'parent') => signed<AccountView>({ action: 'requestJoin', org, as }),
  cancelJoin: (org: string) => signed<AccountView>({ action: 'cancelJoin', org }),
  enter: (org: string) => signed<Entered>({ action: 'enter', org }),
  startFamily: () => signed<Entered>({ action: 'startFamily' }),
};

/** "718 Central Ave, Plainfield, NJ 07060" */
export const placeOf = (o: OrgCard) => [o.address, [[o.city, o.state].filter(Boolean).join(', '), o.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
