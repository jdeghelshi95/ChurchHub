import { useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Field';
import { CheckIcon, QrIcon } from '@/components/ui/icons';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/cn';
import { readPass } from '../../shared/qr';
import { roomName } from '../../types';
import { useKids } from '../KidsContext';

/**
 * Pickup: type or scan the code on the parent's pass, and release only the children whose code matches.
 * big makes it fill a pickup station's screen.
 */
export function PickupPanel({ big }: { big?: boolean }) {
  const { data, act } = useKids();
  const toast = useToast();
  const { rooms, entries } = data;
  const here = entries.filter((e) => !e.outAt);
  const [code, setCode] = useState('');
  const [scanning, setScanning] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const match = code.length === 4 ? here.filter((e) => e.code === code) : [];

  // Reads a pickup pass with the camera where the browser supports it. Typing the code always works.
  const scan = async () => {
    let stream: MediaStream | null = null;
    setScanning(true);
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      await new Promise((r) => requestAnimationFrame(r));
      const v = video.current!;
      v.srcObject = stream;
      await v.play();
      const detector = new (window as unknown as { BarcodeDetector: new (o: object) => { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> } }).BarcodeDetector({ formats: ['qr_code'] });
      const until = Date.now() + 20_000;
      while (Date.now() < until && v.isConnected) {
        const found = await detector.detect(v).catch(() => []);
        const pass = found[0] && readPass(found[0].rawValue);
        if (pass) { if (pass.date !== data.date) toast('That pass is from another day.'); else setCode(pass.code); break; }
        await new Promise((r) => setTimeout(r, 250));
      }
    } catch {
      toast('The camera isn’t available. Type the code instead.');
    }
    stream?.getTracks().forEach((t) => t.stop());
    setScanning(false);
  };

  const release = async (kidId: string) => {
    if (await act({ action: 'checkout', kidId, code }, 'Released.')) {
      if (!here.some((e) => e.kidId !== kidId && e.code === code)) setCode('');
    }
  };

  return (
      <Card className={cn(big && "p-6 sm:p-10")} title="Pickup" description="Type or scan the 4-digit code on the parent’s pass. Only release a child when the code matches.">
        <div className="flex gap-2">
          <Input aria-label="Pickup code" inputMode="numeric" maxLength={4} placeholder="Code" className={cn("text-center tracking-[.3em] tabular-nums", big ? "min-h-20 text-5xl" : "text-2xl")} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))} />
          {'BarcodeDetector' in window && <Button onClick={scan} disabled={scanning}><QrIcon className="size-4.5" />Scan</Button>}
        </div>
        {scanning && <video ref={video} playsInline muted className="mt-3 aspect-video w-full rounded-xl bg-black object-cover" />}
        {code.length === 4 && (match.length ? (
          <div className="mt-4 grid gap-2 rounded-2xl bg-emerald-50 p-3 ring-1 ring-emerald-600/20 dark:bg-emerald-400/10">
            <p className="flex items-center gap-2 font-semibold text-emerald-800 dark:text-emerald-200"><CheckIcon className="size-5" />Code {code} matches</p>
            {match.map((e) => (
              <div key={e.kidId} className="flex items-center gap-3 rounded-xl bg-white p-3 shadow-sm dark:bg-gray-900">
                <div className="min-w-0 flex-1"><p className="font-semibold">{e.name}</p><p className="text-xs text-gray-500">{roomName(rooms, e.roomId)} · Parent: {e.info?.parent}</p></div>
                <Button variant="primary" onClick={() => release(e.kidId)}>Release</Button>
              </div>
            ))}
          </div>
        ) : <p role="alert" className="mt-4 rounded-xl bg-rose-50 px-3 py-2.5 text-sm font-semibold text-rose-700 dark:bg-rose-400/10 dark:text-rose-300">No child here has code {code}. Do not release. Get a Kids Ministry leader.</p>)}
      </Card>
  );
}
