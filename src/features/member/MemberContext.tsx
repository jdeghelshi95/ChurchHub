import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { ApiError } from '@/lib/api';
import { memberToken } from '@/lib/storage';
import { signOutEverywhere } from '@/lib/session';
import type { MemberData } from '@/lib/types';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';
import { memberApi } from './memberApi';
import { applyTheme } from '@/lib/theme';

type MemberState = {
  token: string | null;
  data: MemberData | null;
  /** Why the volunteer was signed out, shown on the sign-in screen. */
  message: string;
  loading: boolean;
  signedIn: (r: MemberData & { token: string }) => void;
  signOut: (message?: string) => void;
  reload: () => Promise<void>;
  /** Changes part of the loaded data after a save, without asking the server again. */
  patch: (change: Partial<MemberData>) => void;
  /** Keeps this device signed in after a password change, which issues a new sign-in. */
  replaceToken: (t: string) => void;
};

const MemberContext = createContext<MemberState | null>(null);

/** Holds the signed-in volunteer and their schedule. */
export function MemberProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState(memberToken.get());
  const [data, setData] = useState<MemberData | null>(null);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(!!token);

  const signOut = useCallback((msg = '') => {
    signOutEverywhere();
    setToken(null);
    setData(null);
    setMessage(msg);
  }, []);

  const reload = useCallback(async () => {
    if (!token) return;
    try {
      const d = await memberApi.load(token);
      if (d.theme) applyTheme(d.theme);
      setData(d);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) signOut('Please sign in again.');
      else if (!data) signOut((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [token, data, signOut]);

  useEffect(() => {
    if (token && !data) reload();
    // Only on sign-in; later loads come from actions and live refresh.
  }, [token]);

  useLiveRefresh(!!data, reload);

  const signedIn = useCallback((r: MemberData & { token: string }) => {
    memberToken.set(r.token);
    setToken(r.token);
    if (r.theme) applyTheme(r.theme);
    setData(r);
    setMessage('');
  }, []);
  const patch = useCallback((change: Partial<MemberData>) => setData((d) => (d ? { ...d, ...change } : d)), []);

  const replaceToken = useCallback((t: string) => { memberToken.set(t); setToken(t); }, []);

  return <MemberContext.Provider value={{ token, data, message, loading, signedIn, signOut, reload, patch, replaceToken }}>{children}</MemberContext.Provider>;
}

export function useMember() {
  const ctx = useContext(MemberContext);
  if (!ctx) throw new Error('useMember needs MemberProvider');
  return ctx;
}
