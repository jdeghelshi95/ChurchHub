import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/Button';
import { ChurchIcon, XIcon } from '@/components/ui/icons';
import { useNow } from '@/hooks/useNow';
import { cn } from '@/lib/cn';
import { Keypad } from './Keypad';
import { leaveFullScreen, stationSettings } from './stationSettings';

/**
 * The full-screen frame around a station: its name, the time, and a small Exit button.
 * When an exit code was set on the Stations page, leaving asks for it.
 */
export function StationFrame({ title, children, wide, aside }: { title: string; children: ReactNode; wide?: boolean; aside?: ReactNode }) {
  const go = useNavigate();
  const now = useNow(15_000);
  const [asking, setAsking] = useState(false);
  const leave = () => { leaveFullScreen(); go('/kids/stations'); };
  const exit = () => (stationSettings.lock() ? setAsking(true) : leave());

  return (
    <div className="min-h-dvh">
      <div className={cn('mx-auto grid gap-5 px-4 pt-4 pb-10 sm:px-6', wide ? 'max-w-[110rem]' : 'max-w-3xl')}>
        <header className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-linear-to-br from-accent-400 via-accent-600 to-accent-800 text-white shadow-md"><ChurchIcon /></span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-gray-500 dark:text-gray-400">Kids Ministry</p>
            <h1 className="truncate text-lg font-semibold tracking-tight">{title}</h1>
          </div>
          {aside}
          <span className="text-lg font-semibold tabular-nums text-gray-500 dark:text-gray-400">{new Date(now).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</span>
          <button type="button" onClick={exit} className="rounded-full px-3 py-1.5 text-xs font-medium text-gray-400 hover:bg-gray-900/5 hover:text-gray-700 dark:hover:bg-white/10 dark:hover:text-gray-200">Exit</button>
        </header>
        {children}
      </div>
      {asking && <ExitLock onCancel={() => setAsking(false)} onUnlock={leave} />}
    </div>
  );
}

function ExitLock({ onCancel, onUnlock }: { onCancel: () => void; onUnlock: () => void }) {
  const [code, setCode] = useState('');
  const [wrong, setWrong] = useState(false);
  const want = stationSettings.lock();
  useEffect(() => {
    if (code.length < want.length) return;
    if (code === want) onUnlock();
    else { setWrong(true); setCode(''); }
  }, [code, want, onUnlock]);
  return (
    <div role="dialog" aria-modal="true" aria-label="Enter the exit code" className="fixed inset-0 z-50 grid place-items-center bg-gray-950/60 p-4 backdrop-blur-sm">
      <div className="animate-toast w-full max-w-xs rounded-3xl bg-gray-50 p-5 shadow-2xl dark:bg-gray-900">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-semibold text-gray-900 dark:text-white">Staff exit code</h2>
          <button type="button" aria-label="Cancel" onClick={onCancel} className="grid size-9 place-items-center rounded-full hover:bg-gray-200 dark:hover:bg-white/10"><XIcon className="size-4" /></button>
        </div>
        <p className="mb-3 text-center text-3xl tracking-[.5em] text-gray-900 dark:text-white">{'•'.repeat(code.length) || <span className="text-gray-300">····</span>}</p>
        {wrong && <p className="mb-2 text-center text-sm font-medium text-rose-600">That code isn’t right.</p>}
        <Keypad onDigit={(d) => { setWrong(false); setCode((c) => (c + d).slice(0, 8)); }} onBack={() => setCode((c) => c.slice(0, -1))} />
        <Button className="mt-3 w-full" onClick={onCancel}>Stay on this station</Button>
      </div>
    </div>
  );
}
