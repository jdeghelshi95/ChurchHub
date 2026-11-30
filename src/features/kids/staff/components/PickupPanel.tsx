import { useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Field';
import { CheckIcon, QrIcon } from '@/components/ui/icons';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/cn';
import { CODE_CHARS, readPass } from '../../shared/qr';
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
  const [scanned, setScanned] = useState<string[]>([]);
  const [scanning, setScanning] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const codes = scanned.length ? scanned : code.length === 4 ? [code] : [];
  const match = here.filter((e) => codes.includes(e.code));
  const type = (v: string) => { setScanned([]); setCode(v.toUpperCase().replace(CODE_CHARS, '').slice(0, 4)); };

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
        if (pass) { if (pass.date !== data.date) toast('That pass is from another day.'); else { setCode(pass.codes.join(' ')); setScanned(pass.codes); } break; }
        await new Promise((r) => setTimeout(r, 250));
      }
    } catch {
      toast('The camera isn’t available. Type the code instead.');
    }
    stream?.getTracks().forEach((t) => t.stop());
    setScanning(false);
  };

  const release = async (kidId: string, kidCode: string) => {
    if (await act({ action: 'checkout', kidId, code: kidCode }, 'Released.')) {
      if (!here.some((e) => e.kidId !== kidId && codes.includes(e.code))) { setCode(''); setScanned([]); }
    }
  };

  return (
      <Card className={cn(big && "p-6 sm:p-10")} title="Pickup" description="Type the child’s 4-character code from the parent’s pass, or scan the pass. Only release a child when the code matches.">
        <div className="flex gap-2">
          <Input aria-label="Pickup code" autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={scanned.length ? 60 : 4} placeholder="Code" className={cn("text-center font-mono tracking-[.3em] uppercase", big ? "min-h-20 text-5xl" : "text-2xl")} value={code} onChange={(e) => type(e.target.value)} />
          {'BarcodeDetector' in window && <Button onClick={scan} disabled={scanning}><QrIcon className="size-4.5" />Scan</Button>}
        </div>
        {scanning && <video ref={video} playsInline muted className="mt-3 aspect-video w-full rounded-xl bg-black object-cover" />}
        {codes.length > 0 && (match.length ? (
          <div className="mt-4 grid gap-2 rounded-2xl bg-emerald-50 p-3 ring-1 ring-emerald-600/20 dark:bg-emerald-400/10">
            <p className="flex items-center gap-2 font-semibold text-emerald-800 dark:text-emerald-200"><CheckIcon className="size-5" />{scanned.length ? 'Pass matches' : `Code ${code} matches`}</p>
            {match.map((e) => (
              <div key={e.kidId} className="flex items-center gap-3 rounded-xl bg-white p-3 shadow-sm dark:bg-gray-900">
                <div className="min-w-0 flex-1"><p className="font-semibold">{e.name}</p><p className="text-xs text-gray-500">{roomName(rooms, e.roomId)} · Code {e.code} · Parent: {e.info?.parent}</p></div>
                <Button variant="primary" onClick={() => release(e.kidId, e.code)}>Release</Button>
              </div>
            ))}
          </div>
        ) : <p role="alert" className="mt-4 rounded-xl bg-rose-50 px-3 py-2.5 text-sm font-semibold text-rose-700 dark:bg-rose-400/10 dark:text-rose-300">No child here has {scanned.length ? 'a code on that pass' : `code ${code}`}. Do not release. Get a Kids Ministry leader.</p>)}
      </Card>
  );
}
