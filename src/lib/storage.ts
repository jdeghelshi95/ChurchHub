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
