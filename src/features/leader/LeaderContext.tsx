import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ApiError, post } from '@/lib/api';
import { pickMonth } from '@/lib/dates';
import { leaderCode, memberToken } from '@/lib/storage';
import type { LeaderData } from '@/lib/types';
import { useToast } from '@/components/ui/Toast';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';
import { createSelectors, type Selectors } from './selectors';

type LeaderState = {
  data: LeaderData | null;
  /** Selectors bound to the loaded data: who can serve, statuses, streaks, team health. */
  sel: Selectors | null;
  isAdmin: boolean;
  /** The month most pages show, shared so switching pages keeps it. */
  month: string;
  setMonth: (m: string) => void;
  /** Sends an action to the leader API, stores the fresh data it returns, and shows done as a toast. Returns true on success. */
  act: (body: { action: string } & Record<string, unknown>, done?: string) => Promise<boolean>;
  /** Same as act, but without redrawing until the last of several quick saves finishes (used by the Roles grid). */
  actQuiet: (body: { action: string } & Record<string, unknown>) => Promise<void>;
  /** Sends an action that answers with something other than the dashboard's data, like a sign-in code. Shows errors as a toast. */
  ask: <T>(body: { action: string } & Record<string, unknown>) => Promise<T | null>;
  signIn: (code: string) => Promise<void>;
  /** Opens the dashboard with a personal account's sign-in instead of the shared code. */
  openWithAccount: (token: string) => Promise<void>;
  /** Turns the shared leader code into a personal admin login and returns its sign-in. */
  setupAdmin: (fields: Record<string, string>) => Promise<{ token: string; username: string } | null>;
  signOut: () => void;
  needsSignIn: boolean;
  message: string;
};

const LeaderContext = createContext<LeaderState | null>(null);

/** Loads and holds everything the leader dashboard shows. */
export function LeaderProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const [code, setCode] = useState(leaderCode.get());
  const [data, setData] = useState<LeaderData | null>(null);
  const [month, setMonth] = useState('');
  const [message, setMessage] = useState('');
  const pending = useRef(0);
  const hasAuth = !!code || !!memberToken.get();

  const headers = useCallback((c = code): Record<string, string> => (c ? { 'x-leader-code': c } : { 'x-member-token': memberToken.get() || '' }), [code]);

  const receive = useCallback((d: LeaderData) => {
    setData(d);
    setMonth((m) => (d.months[m] ? m : pickMonth(Object.keys(d.months).sort())));
  }, []);

  const fail = useCallback((e: unknown) => {
    if (e instanceof ApiError && e.status === 401) {
      leaderCode.clear();
      setCode(null);
      setData(null);
      setMessage(e.message);
    } else toast((e as Error).message);
  }, [toast]);

  // Requests are numbered so a slow refresh can't overwrite the answer to a newer change.
  const sent = useRef(0);
  const applied = useRef(0);
  const act = useCallback<LeaderState['act']>(async (body, done) => {
    try {
      const n = ++sent.current;
      const d = await post<LeaderData>('/api/leader', body, headers());
      if (n > applied.current) { applied.current = n; receive(d); }
      if (done) toast(done);
      return true;
    } catch (e) {
      fail(e);
      return false;
    }
  }, [headers, receive, fail, toast]);

  const actQuiet = useCallback<LeaderState['actQuiet']>(async (body) => {
    pending.current++;
    try {
      const d = await post<LeaderData>('/api/leader', body, headers());
      if (--pending.current === 0) { receive(d); toast('Saved.'); }
    } catch (e) {
      pending.current--;
      fail(e);
      throw e;
    }
  }, [headers, receive, fail, toast]);

  const ask = useCallback(async <T,>(body: { action: string } & Record<string, unknown>) => {
    try { return await post<T>('/api/leader', body, headers()); } catch (e) { fail(e); return null; }
  }, [headers, fail]);

  const signIn = useCallback(async (c: string) => {
    try {
      receive(await post<LeaderData>('/api/leader', { action: 'load' }, headers(c)));
      leaderCode.set(c);
      setCode(c);
      setMessage('');
    } catch (e) {
      setMessage((e as Error).message);
    }
  }, [headers, receive]);

  const openWithAccount = useCallback(async (token: string) => {
    leaderCode.clear();
    setCode(null);
    try {
      receive(await post<LeaderData>('/api/leader', { action: 'load' }, { 'x-member-token': token }));
      setMessage('');
    } catch (e) {
      setData(null);
      setMessage((e as Error).message);
    }
  }, [receive]);

  const setupAdmin = useCallback(async (fields: Record<string, string>) => {
    try {
      const d = await post<LeaderData>('/api/leader', { action: 'setupAdmin', ...fields }, headers());
      if (!d.adminToken) return null;
      // Store the new login before dropping the leader code, so there's never a moment with neither.
      memberToken.set(d.adminToken);
      leaderCode.clear();
      setCode(null);
      receive(d);
      return { token: d.adminToken, username: d.adminUsername || '' };
    } catch (e) {
      toast((e as Error).message);
      return null;
    }
  }, [headers, receive, toast]);

  const signOut = useCallback(() => {
    leaderCode.clear();
    memberToken.clear();
    setCode(null);
    setData(null);
  }, []);

  useEffect(() => {
    if (hasAuth && !data) act({ action: 'load' });
    // Load once when signed in; actions and live refresh keep it current after that.
  }, [hasAuth]);

  useLiveRefresh(!!data, () => act({ action: 'load' }), () => pending.current > 0);

  const sel = useMemo(() => (data ? createSelectors(data) : null), [data]);
  const value: LeaderState = {
    data, sel, isAdmin: data?.level === 'admin', month, setMonth, act, actQuiet, ask, signIn, openWithAccount, setupAdmin, signOut,
    needsSignIn: !hasAuth, message,
  };
  return <LeaderContext.Provider value={value}>{children}</LeaderContext.Provider>;
}

export function useLeader() {
  const ctx = useContext(LeaderContext);
  if (!ctx) throw new Error('useLeader needs LeaderProvider');
  return ctx;
}

/** For pages: the loaded data and selectors, which LeaderLayout guarantees are present. */
export function useLeaderData() {
  const ctx = useLeader();
  return { ...ctx, data: ctx.data!, sel: ctx.sel! };
}
