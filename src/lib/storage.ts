// Browser storage can be blocked (private windows, strict settings), so every call is guarded.
const safe = <T,>(fn: () => T, fallback: T): T => {
  try {
    return fn();
  } catch {
    return fallback;
  }
};

export const storage = {
  get: (key: string, area: Storage = localStorage) => safe(() => area.getItem(key), null),
  set: (key: string, value: string, area: Storage = localStorage) => safe(() => area.setItem(key, value), undefined),
  remove: (key: string, area: Storage = localStorage) => safe(() => area.removeItem(key), undefined),
};

/** A volunteer's sign-in, kept across visits. */
export const memberToken = {
  get: () => storage.get('memberToken'),
  set: (t: string) => storage.set('memberToken', t),
  clear: () => storage.remove('memberToken'),
  /** The person id at the start of the token. */
  personId: () => String(storage.get('memberToken') || '').split('.')[0],
};

/** The shared leader code, kept only for this browser tab. */
export const leaderCode = {
  get: () => safe(() => sessionStorage.getItem('leaderCode'), null),
  set: (c: string) => safe(() => sessionStorage.setItem('leaderCode', c), undefined),
  clear: () => safe(() => sessionStorage.removeItem('leaderCode'), undefined),
};

/** The church this device is using: its internal id and name. None means the first church, as before there were many. */
export type OrgRef = { id: string; name: string };
export const currentOrg = {
  get: (): OrgRef | null => safe(() => JSON.parse(storage.get('org') || 'null'), null),
  set: (o: OrgRef) => storage.set('org', JSON.stringify({ id: o.id, name: o.name })),
  clear: () => storage.remove('org'),
};
/** The header every request carries, naming the church it's for. */
export const orgHeader = (): Record<string, string> => { const o = currentOrg.get(); return o ? { 'x-org': o.id } : {}; };

/** A Church Hub profile's sign-in (shared by every church the person belongs to). */
export const accountToken = {
  get: () => storage.get('accountToken'),
  set: (t: string) => storage.set('accountToken', t),
  clear: () => storage.remove('accountToken'),
};
