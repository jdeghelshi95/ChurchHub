import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { CheckIcon } from '@/components/ui/icons';
import { cn } from '@/lib/cn';
import { hasStaffAuth } from '@/lib/session';
import { kioskApi } from '../kidsApi';
import { printLabels } from '../shared/print';
import { sheetItems } from '../shared/labelItems';
import { PrinterButton } from '../printer/PrinterButton';
import { reconnectPrinter } from '../printer/usbPrinter';
import { platform } from '@/lib/platform';
import { Qr } from '../shared/qr';
import type { KioskFamily, KioskResult } from '../types';
import { Keypad } from './Keypad';
import { StationFrame } from './StationFrame';
import { stationSettings } from './stationSettings';

const fmt = (d: string) => (d.length > 6 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : d.length > 3 ? `(${d.slice(0, 3)}) ${d.slice(3)}` : d);
/** How long a screen waits for a parent before going back to the start. */
const IDLE_MS = { family: 60_000, done: 20_000 };

/**
 * Self check-in for families: type the phone number on file, choose the children, and check in.
 * It shows only first names, so someone typing a wrong number learns little.
 */
export function KioskStation() {
  const [phone, setPhone] = useState('');
  const [family, setFamily] = useState<KioskFamily | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [done, setDone] = useState<KioskResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const idle = useRef<ReturnType<typeof setTimeout>>(undefined);
  // An iPhone or iPad can't reach a USB printer, so its labels always go to the print station.
  const printsHere = stationSettings.kioskPrintsHere() && platform.usb;
  /** Set when the kiosk's own printer failed and the labels went to the print station instead. */
  const [sentAway, setSentAway] = useState(false);

  useEffect(() => { if (printsHere) reconnectPrinter(); }, [printsHere]);
  const reset = useCallback(() => { setPhone(''); setFamily(null); setPicked([]); setDone(null); setError(''); setSentAway(false); }, []);

  // Go back to the start when nobody touches the screen for a while.
  useEffect(() => {
    const stage = done ? 'done' : family ? 'family' : null;
    if (!stage) return;
    const arm = () => { clearTimeout(idle.current); idle.current = setTimeout(reset, IDLE_MS[stage]); };
    arm();
    addEventListener('pointerdown', arm);
    return () => { clearTimeout(idle.current); removeEventListener('pointerdown', arm); };
  }, [done, family, reset]);

  const find = async (digits = phone) => {
    if (digits.length !== 10) return setError('Enter your 10-digit mobile number.');
    setBusy(true);
    setError('');
    try {
      const f = await kioskApi.lookup(digits);
      setFamily(f);
      setPicked(f.kids.filter((k) => !k.here).map((k) => k.id));
    } catch (e) {
      setError((e as Error).message);
      setPhone('');
    } finally {
      setBusy(false);
    }
  };

  // A hardware keyboard works as well as the keypad.
  useEffect(() => {
    if (family || done) return;
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) setPhone((p) => (p + e.key).slice(0, 10));
      else if (e.key === 'Backspace') setPhone((p) => p.slice(0, -1));
      else if (e.key === 'Enter') find();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });

  const checkIn = async () => {
    if (!family || !picked.length) return;
    setBusy(true);
    setError('');
    try {
      const r = await kioskApi.checkIn(family.fid, picked, printsHere);
      setDone(r);
      if (printsHere) {
        // The pickup pass prints with the family's first labels of the day.
        const firstTime = r.entries.every((e) => r.checkedIn.includes(e.kidId));
        printLabels(sheetItems(r.family, r.entries, r.rooms, r.date, r.checkedIn, firstTime), r.label).catch(() => {
          // Nothing is lost: the print station picks them up.
          setSentAway(true);
          kioskApi.sendToStation(r.checkedIn).catch(() => {});
        });
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!hasStaffAuth()) {
    return (
      <div className="mx-auto grid min-h-dvh max-w-md place-items-center px-4">
        <Card title="Self check-in" description="A Kids Ministry leader needs to start this station. Sign in on this device, then open Kids › Stations.">
          <Link to="/signin" className="text-sm font-semibold text-accent-600">Sign in</Link>
        </Card>
      </div>
    );
  }

  return (
    <StationFrame title="Self check-in" aside={printsHere && <PrinterButton />}>
      {done ? (
        <section className="animate-toast grid justify-items-center gap-4 rounded-3xl bg-white p-8 text-center shadow-xl ring-1 ring-gray-900/5 dark:bg-gray-900 dark:ring-white/10">
          <span className="grid size-16 place-items-center rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-500/30"><CheckIcon className="size-8" /></span>
          <h2 className="text-3xl font-semibold tracking-tight">You’re checked in!</h2>
          <p className="text-lg text-gray-600 dark:text-gray-300">{printsHere && !sentAway ? 'Your labels are printing below.' : 'Pick up your labels at the print station.'} Keep the pickup pass for the end of service.</p>
          <div className="rounded-2xl bg-gray-50 px-8 py-4 dark:bg-white/5">
            <p className="text-sm font-medium text-gray-500">Today’s pickup code</p>
            <p className="text-6xl font-bold tracking-[.15em] tabular-nums">{done.code}</p>
          </div>
          <ul className="grid gap-1 text-lg">{done.entries.filter((e) => done.checkedIn.includes(e.kidId)).map((e) => <li key={e.kidId}><b>{e.name.split(' ')[0]}</b> · {done.rooms.find((r) => r.id === e.roomId)?.name}</li>)}</ul>
          <Button variant="primary" size="lg" className="mt-2 px-12" onClick={reset}>Done</Button>
        </section>
      ) : family ? (
        <section className="grid gap-5">
          <div className="text-center">
            <h2 className="text-3xl font-semibold tracking-tight">Hi, {family.parent}!</h2>
            <p className="mt-1 text-lg text-gray-500">Tap each child you’re checking in.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {family.kids.map((k) => {
              const on = picked.includes(k.id);
              return (
                <button key={k.id} type="button" disabled={k.here} aria-pressed={on} onClick={() => setPicked(on ? picked.filter((x) => x !== k.id) : [...picked, k.id])}
                  className={cn('flex min-h-24 items-center gap-4 rounded-3xl p-5 text-left shadow-sm ring-2 transition active:scale-[.98] disabled:opacity-50',
                    on ? 'bg-accent-600 text-white ring-accent-600' : 'bg-white ring-gray-200 dark:bg-gray-900 dark:ring-white/10')}>
                  <span className={cn('grid size-10 shrink-0 place-items-center rounded-full ring-2', on ? 'bg-white text-accent-600 ring-white' : 'ring-gray-300 dark:ring-white/20')}>{on && <CheckIcon className="size-6" />}</span>
                  <span className="min-w-0">
                    <span className="block text-2xl font-semibold">{k.name}</span>
                    <span className={cn('text-sm', on ? 'text-white/80' : 'text-gray-500')}>{k.here ? 'Already checked in' : k.room}{k.allergy && !k.here ? ' · allergy on file' : ''}</span>
                  </span>
                </button>
              );
            })}
          </div>
          {!family.kids.length && <p className="text-center text-lg text-gray-500">No children are on file yet. Please visit the check-in desk.</p>}
          {error && <p role="alert" className="text-center text-lg font-medium text-rose-600">{error}</p>}
          <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
            <Button size="lg" onClick={reset}>Not me</Button>
            <Button variant="primary" size="lg" disabled={busy || !picked.length} onClick={checkIn}>
              {picked.length ? `Check in ${picked.length} ${picked.length === 1 ? 'child' : 'children'}` : 'Pick a child'}
            </Button>
          </div>
        </section>
      ) : (
        <section className="grid gap-6 lg:grid-cols-[1fr_22rem] lg:items-center">
          <div className="text-center lg:text-left">
            <h2 className="text-4xl font-semibold tracking-tight sm:text-5xl">Welcome! Check in your kids.</h2>
            <p className="mt-3 text-lg text-gray-500">Enter the mobile number on your family’s profile.</p>
            <p className={cn('mt-6 min-h-16 rounded-2xl bg-white px-4 py-3 text-center text-4xl font-semibold tracking-wide tabular-nums shadow-sm ring-1 ring-gray-900/5 dark:bg-gray-900 dark:ring-white/10', !phone && 'text-gray-300 dark:text-gray-600')}>{phone ? fmt(phone) : '(555) 555-5555'}</p>
            {error && <p role="alert" className="mt-3 text-lg font-medium text-rose-600">{error}</p>}
            <div className="mt-6 hidden items-center gap-4 rounded-2xl bg-white/60 p-4 text-left ring-1 ring-gray-900/5 lg:flex dark:bg-white/5 dark:ring-white/10">
              <Qr text={location.origin + '/parent'} className="block w-24 shrink-0 rounded-xl bg-white p-2 [&_svg]:h-auto [&_svg]:w-full" />
              <p className="text-sm text-gray-600 dark:text-gray-300"><b>New here?</b> Scan with your phone to register your family, or visit the check-in desk.</p>
            </div>
          </div>
          <div className="grid gap-3">
            <Keypad onDigit={(d) => { setError(''); setPhone((p) => (p + d).slice(0, 10)); }} onBack={() => setPhone((p) => p.slice(0, -1))} onClear={() => setPhone('')} />
            <Button variant="primary" size="lg" disabled={busy || phone.length !== 10} onClick={() => find()}>Find my family</Button>
          </div>
        </section>
      )}
    </StationFrame>
  );
}
