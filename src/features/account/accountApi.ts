import { post } from '@/lib/api';
import { accountToken } from '@/lib/storage';
import type { MaybeVerify, Verify } from '@/features/auth/CodeStep';

/** A church as someone searching for theirs sees it. */
export type OrgCard = { id: string; name: string; address?: string; city: string; state: string; zip: string };
/** One church on a profile, and where the request to join it stands. */
export type MyChurch = OrgCard & { as: 'volunteer' | 'parent'; status: 'pending' | 'approved' | 'declined' | 'paused' };
export type AccountView = { account: { id: string; name: string; phone: string }; churches: MyChurch[] };
export type Signed = AccountView & { token: string };

const call = <T,>(body: object) => post<T>('/api/account', body, { 'x-org': '' });
const signed = <T,>(body: object) => call<T>({ ...body, token: accountToken.get() || '' });

/** Church Hub profiles: one sign-in for every church someone belongs to. */
export const accountApi = {
  signup: (name: string, phone: string, password: string) => call<MaybeVerify<Signed>>({ action: 'signup', name, phone, password }),
  login: (phone: string, password: string) => call<MaybeVerify<Signed>>({ action: 'login', phone, password }),
  code: {
    check: (ticket: string, code: string) => call<Signed>({ action: 'checkCode', ticket, code }),
    resend: (ticket: string) => call<{ verify: Verify }>({ action: 'resendCode', ticket }),
  },
  me: () => signed<AccountView>({ action: 'me' }),
  search: (q: { zip?: string; city?: string; state?: string; name?: string }) => call<{ orgs: OrgCard[] }>({ action: 'searchOrgs', ...q }),
  requestJoin: (org: string, as: 'volunteer' | 'parent') => signed<AccountView>({ action: 'requestJoin', org, as }),
  cancelJoin: (org: string) => signed<AccountView>({ action: 'cancelJoin', org }),
  enter: (org: string) => signed<{ kind: 'member' | 'parent'; token: string; org: OrgCard }>({ action: 'enter', org }),
};

/** "Springfield, IL 62701" */
export const placeOf = (o: OrgCard) => [o.address, [[o.city, o.state].filter(Boolean).join(', '), o.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
