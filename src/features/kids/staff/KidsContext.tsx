import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useToast } from '@/components/ui/Toast';
import { hasStaffAuth } from '@/lib/session';
import { storage } from '@/lib/storage';
import { staffApi } from '../kidsApi';
import { LabelSheet, printNode } from '../shared/print';
import type { StaffData, StaffFamily } from '../types';

type Body = { action: string } & Record<string, unknown>;
type KidsState = {
  data: StaffData | null;
  error: string;
  isLead: boolean;
  canTeach: boolean;
  /** Sends an action, stores the fresh data, and shows done as a toast. Returns true on success. */
  act: (body: Body, done?: string) => Promise<boolean>;
  /** The print station: on this computer, labels print by themselves as families check in. */
  station: boolean;
  setStation: (on: boolean) => void;
  /** Families with labels still to print. A family gets its pickup pass the first time any of its labels print. */
  queue: () => { f: StaffFamily; waiting: StaffData['entries']; printed: StaffData['entries']; withPass: boolean }[];
  /** Prints what is waiting (for one family, or everyone) and records it as printed. */
  printWaiting: (fid?: string) => Promise<void>;
  /** Prints one family's labels again, without changing anything. */
  reprint: (fid: string) => void;
  /** Lets a page ask for faster refreshes while it is open (the print station). */
  setFast: (on: boolean) => void;
};

const KidsContext = createContext<KidsState | null>(null);

/** Loads and holds the Kids Ministry staff data, and keeps it fresh during service. */
export function KidsProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const [data, setData] = useState<StaffData | null>(null);
  const [error, setError] = useState(hasStaffAuth() ? '' : 'Sign in first.');
  const [station, setStationState] = useState(storage.get('printStation') === '1');
  const [fast, setFast] = useState(false);
  const printing = useRef(false);
  // The newest data, so printing right after a check-in sees that check-in.
  const latest = useRef<StaffData | null>(null);
  latest.current = data;
  // Requests are numbered so a slow background refresh can't overwrite a newer answer, like a check-in.
  const sent = useRef(0);
  const applied = useRef(0);
  const wake = useRef<WakeLockSentinel | null>(null);

  const act = useCallback(async (body: Body, done?: string) => {
    try {
      const n = ++sent.current;
      const d = await staffApi(body);
      if (n > applied.current) {
        applied.current = n;
        latest.current = d;
        setData(d);
      }
      if (done) toast(done);
      return true;
    } catch (e) {
      toast((e as Error).message);
      setError((d) => d || (e as Error).message);
      return false;
    }
  }, [toast]);

  useEffect(() => { if (hasStaffAuth()) act({ action: 'sload' }).then((ok) => ok && setError('')); }, [act]);

  // New check-ins, reminders and messages arrive on their own: every 12 seconds, or every 4 at the print station.
  useEffect(() => {
    if (!data) return;
    const t = setInterval(() => {
      const a = document.activeElement as HTMLInputElement | null;
      if (document.hidden || printing.current || (a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && a.type !== 'checkbox')) return;
      act({ action: 'sload' });
    }, fast ? 4000 : 12_000);
    return () => clearInterval(t);
  }, [data, fast, act]);

  const setStation = useCallback(async (on: boolean) => {
    setStationState(on);
    if (on) {
      storage.set('printStation', '1');
      // Keep the screen awake where the browser allows it; printing still works while it is awake.
      try { wake.current = (await navigator.wakeLock?.request('screen')) || null; } catch { /* not supported */ }
    } else {
      storage.remove('printStation');
      wake.current?.release().catch(() => {});
    }
  }, []);

  const queue = useCallback(() => {
    const data = latest.current;
    if (!data) return [];
    const live = data.entries.filter((e) => !e.outAt);
    return data.families.map((f) => {
      const mine = live.filter((e) => e.fid === f.id);
      const waiting = mine.filter((e) => !e.printedAt);
      return { f, waiting, printed: mine.filter((e) => e.printedAt), withPass: waiting.length === mine.length };
    }).filter((x) => x.waiting.length || x.printed.length);
  }, []);

  const printWaiting = useCallback(async (fid?: string) => {
    const data = latest.current;
    if (!data || printing.current) return;
    const jobs = queue().filter((x) => x.waiting.length && (!fid || x.f.id === fid));
    if (!jobs.length) return;
    printing.current = true;
    await printNode(jobs.map((x) => (
      <LabelSheet key={x.f.id} family={x.f} entries={data.entries} rooms={data.rooms} label={data.label} date={data.date} only={x.waiting.map((e) => e.kidId)} withPass={x.withPass} />
    )), data.label.size);
    const ok = await act({ action: 'markPrinted', kidIds: jobs.flatMap((x) => x.waiting.map((e) => e.kidId)) });
    if (!ok) { setStation(false); toast('The print station stopped. Check the connection and start it again.'); }
    printing.current = false;
  }, [queue, act, setStation, toast]);

  const reprint = useCallback((fid: string) => {
    if (!data) return;
    const f = data.families.find((x) => x.id === fid);
    if (f) printNode(<LabelSheet family={f} entries={data.entries} rooms={data.rooms} label={data.label} date={data.date} />, data.label.size);
  }, [data]);

  const lead = !!data && (data.me.level === 'admin' || data.me.level === 'lead');
  return (
    <KidsContext.Provider value={{ data, error, isLead: lead, canTeach: lead || data?.me.level === 'teacher', act, station, setStation, queue, printWaiting, reprint, setFast }}>
      {children}
    </KidsContext.Provider>
  );
}

export function useKids() {
  const ctx = useContext(KidsContext);
  if (!ctx) throw new Error('useKids needs KidsProvider');
  return { ...ctx, data: ctx.data! };
}
export const useKidsRaw = () => useContext(KidsContext)!;
