import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, Empty, PageHeader } from '@/components/ui/Card';
import { Input, Select } from '@/components/ui/Field';
import { Stat, StatGrid } from '@/components/ui/Stat';
import { CheckIcon, QrIcon } from '@/components/ui/icons';
import { useToast } from '@/components/ui/Toast';
import { readPass } from '../../shared/qr';
import { KidBadges } from '../../shared/FamilyForms';
import { roomName, timeOf } from '../../types';
import { useKids } from '../KidsContext';

/** Who is in each room right now, and pickup: only release a child when the parent's code matches. */
export function TodayPage() {
  const { data, act } = useKids();
  const toast = useToast();
  const go = useNavigate();
  const [code, setCode] = useState('');
  const [scanning, setScanning] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const { rooms, entries, reminders } = data;
  const here = entries.filter((e) => !e.outAt);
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
    <>
      <PageHeader title="Rooms and pickup" description="Who is here right now, room by room." />
      <Card title="Pickup" description="Type or scan the 4-digit code on the parent’s pass. Only release a child when the code matches.">
        <div className="flex gap-2">
          <Input aria-label="Pickup code" inputMode="numeric" maxLength={4} placeholder="Code" className="text-center text-2xl tracking-[.3em] tabular-nums" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))} />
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
      <StatGrid>
        <Stat label="Here now" value={here.length} />
        <Stat label="Picked up" value={entries.length - here.length} />
        <Stat label="Allergies" value={here.filter((e) => e.info?.allergies).length} />
        <Stat label="Rooms open" value={rooms.filter((r) => here.some((e) => e.roomId === r.id)).length} />
      </StatGrid>
      {rooms.map((r) => {
        const list = here.filter((e) => e.roomId === r.id);
        return (
          <Card key={r.id} title={r.name} aside={<span className="text-sm text-gray-500">Ages {r.min}–{r.max} · {list.length} here</span>}>
            <ul className="divide-y divide-gray-100 dark:divide-white/5">
              {list.map((e) => (
                <li key={e.kidId} className="grid gap-2 py-3 first:pt-0">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div><p className="font-semibold">{e.name}</p><p className="text-xs text-gray-500">{e.info ? `Age ${e.info.age} · ` : ''}Parent: {e.info?.parent} · in at {timeOf(e.inAt)}</p></div>
                    {reminders[e.fid] && <Badge tone="y" dot>Parent reminded</Badge>}
                  </div>
                  {e.info && <KidBadges kid={e.info} full />}
                  {e.info?.notes && <p className="text-sm">Note: {e.info.notes}</p>}
                  {e.info?.pickup && <p className="text-xs text-gray-500">May also pick up: {e.info.pickup}</p>}
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => act({ action: 'remind', fid: e.fid }, 'Reminder sent to the parent’s page.')}>Remind parent</Button>
                    <Button size="sm" onClick={() => go(`/kids/messages/${e.fid}`)}>Message parent</Button>
                    <Select aria-label={`Room for ${e.name}`} className="min-h-9 w-auto py-1.5" value={e.roomId} onChange={(ev) => act({ action: 'moveRoom', kidId: e.kidId, roomId: ev.target.value }, 'Moved.')}>
                      {rooms.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                    </Select>
                  </div>
                </li>
              ))}
            </ul>
            {!list.length && <Empty>Nobody checked in yet.</Empty>}
            {list.length > 0 && <Button className="mt-3" onClick={() => act({ action: 'remind', roomId: r.id }, 'Reminders sent.')}>Remind all {r.name} parents to pick up</Button>}
          </Card>
        );
      })}
    </>
  );
}
