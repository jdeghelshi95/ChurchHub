import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { post } from '@/lib/api';
import { hasStaffAuth, staffHeaders } from '@/lib/session';
import { useToast } from '@/components/ui/Toast';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';

export type Song = { id: string; title: string; artist: string; key: string; bpm: string; chartLink: string; tabLink: string; video: string; notes: string; chart: { fileId: string; name: string } | null };
export type BandSet = { id: string; date: string; title: string; notes: string; songs: string[]; players: { id: string; part: string }[] };
export type BandData = {
  me: { level: string; name: string; id?: string };
  /** Band leaders and admins can change things; members can read. */
  editor: boolean;
  busy: Record<string, Record<string, string>>;
  today: string;
  members: { id: string; name: string; role: 'lead' | 'member'; part: string }[];
  /** Everyone not in the Band yet, for adding them. */
  others: { id: string; name: string }[];
  songs: Song[];
  sets: BandSet[];
  teamRequests?: import('@/components/TeamRequests').TeamRequest[];
};

type Body = { action: string } & Record<string, unknown>;
type BandState = { data: BandData | null; error: string; act: (body: Body, done?: string) => Promise<boolean> };
const BandContext = createContext<BandState | null>(null);

export const bandRequest = <T,>(body: Body) => post<T>('/api/band', body, staffHeaders());

/** Loads and holds the Band's members, songs and setlists. */
export function BandProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const [data, setData] = useState<BandData | null>(null);
  const [error, setError] = useState(hasStaffAuth() ? '' : 'Sign in first.');
  const act = useCallback(async (body: Body, done?: string) => {
    try {
      setData(await bandRequest<BandData>(body));
      if (done) toast(done);
      return true;
    } catch (e) {
      toast((e as Error).message);
      setError((d) => d || (e as Error).message);
      return false;
    }
  }, [toast]);
  useEffect(() => { if (hasStaffAuth()) act({ action: 'load' }).then((ok) => ok && setError('')); }, [act]);
  useLiveRefresh(!!data, () => { void act({ action: 'load' }); });
  return <BandContext.Provider value={{ data, error, act }}>{children}</BandContext.Provider>;
}

export const useBandRaw = () => useContext(BandContext)!;
export function useBand() {
  const ctx = useBandRaw();
  return { ...ctx, data: ctx.data! };
}
