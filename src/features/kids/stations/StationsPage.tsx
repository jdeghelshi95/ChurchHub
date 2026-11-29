import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Card, PageHeader, cardClass } from '@/components/ui/Card';
import { Field, Input } from '@/components/ui/Field';
import { Segmented } from '@/components/ui/Segmented';
import { ChartIcon, ClipboardIcon, PrinterIcon, QrIcon, UserIcon } from '@/components/ui/icons';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/cn';
import { platform } from '@/lib/platform';
import { goFullScreen, stationSettings } from './stationSettings';

const STATIONS: { path: string; title: string; who: string; text: string; icon: ReactNode; tone: string }[] = [
  { path: 'kiosk', title: 'Self check-in kiosk', who: 'Families on their own', text: 'A tablet at the entrance. Parents type the mobile number on their profile, tap their children and check in. Labels print at the print station, or on this kiosk’s own printer.', icon: <UserIcon className="size-6" />, tone: 'from-accent-400 to-accent-700' },
  { path: 'desk', title: 'Staffed check-in desk', who: 'A volunteer helps', text: 'For families who need a hand: find them by name, phone or child, create new families, check in and print labels.', icon: <ClipboardIcon className="size-6" />, tone: 'from-sky-500 to-cyan-400' },
  { path: 'pickup', title: 'Pickup', who: 'A volunteer at the door', text: 'Type or scan the code on the parent’s pass. Children are released only when the code matches.', icon: <QrIcon className="size-6" />, tone: 'from-emerald-500 to-teal-400' },
  { path: 'print', title: 'Print station', who: 'The computer with the label printer', text: 'Prints labels and pickup passes by itself as families check in, from a phone, the kiosk or the desk. Use a Mac or Windows PC with Chrome or Edge, a Chromebook, or an Android tablet, plugged into the printer.', icon: <PrinterIcon className="size-6" />, tone: 'from-amber-500 to-orange-400' },
  { path: 'board', title: 'Live board', who: 'Leaders and supervisors', text: 'How many children are in each class right now, against capacity and the teachers on the schedule. Good on a TV or a leader’s tablet.', icon: <ChartIcon className="size-6" />, tone: 'from-fuchsia-500 to-pink-400' },
];

/** Turns this device into one of the check-in stations. */
export function StationsPage() {
  const go = useNavigate();
  const toast = useToast();
  const [lock, setLock] = useState(stationSettings.lock());
  const [printHere, setPrintHere] = useState(stationSettings.kioskPrintsHere());

  const open = (path: string) => {
    if (lock && !/^\d{4,8}$/.test(lock)) return toast('Use 4 to 8 digits for the exit code, or leave it blank.');
    stationSettings.setLock(lock);
    stationSettings.setKioskPrintsHere(printHere);
    goFullScreen();
    go('/station/' + path);
  };

  return (
    <>
      <PageHeader title="Stations" description="Set up each device for one job. A station fills the screen and stays on that job until a leader exits it." />
      <Card title="Before you start" description="These settings are saved on this device.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Staff exit code (optional)" htmlFor="lock" hint="Asked for when someone taps Exit, so families can’t leave the kiosk. 4 to 8 digits.">
            <Input id="lock" inputMode="numeric" maxLength={8} placeholder="No code" value={lock} onChange={(e) => setLock(e.target.value.replace(/\D/g, ''))} />
          </Field>
          <div className="grid gap-1.5">
            <span className="text-sm font-medium">Kiosk labels print</span>
            {platform.usb ? (
              <>
                <Segmented label="Kiosk labels print" value={printHere ? 'here' : 'station'} onChange={(v) => setPrintHere(v === 'here')}
                  options={[{ value: 'station', label: 'At the print station' }, { value: 'here', label: 'On the kiosk' }]} />
                <p className="text-xs text-gray-500">Choose “On the kiosk” only when a label printer is plugged into the kiosk itself. If it fails, labels go to the print station.</p>
              </>
            ) : (
              <p className="text-sm text-gray-600 dark:text-gray-300">At the print station. {platform.ios ? 'iPhones and iPads can’t reach a USB label printer, so' : 'This browser can’t reach a USB label printer, so'} keep the print station running on a computer plugged into the printer.</p>
            )}
          </div>
        </div>
      </Card>
      <div className="grid gap-4 sm:grid-cols-2">
        {STATIONS.map((s) => (
          <div key={s.path} className={cn(cardClass, 'flex flex-col gap-3 p-5 transition hover:-translate-y-0.5 hover:shadow-lg')}>
            <div className="flex items-start gap-3">
              <span className={cn('grid size-12 shrink-0 place-items-center rounded-2xl bg-linear-to-br text-white shadow-lg', s.tone)}>{s.icon}</span>
              <div><h2 className="text-lg font-semibold">{s.title}</h2><p className="text-xs font-medium text-gray-500">{s.who}</p></div>
            </div>
            <p className="flex-1 text-sm text-gray-600 dark:text-gray-300">{s.text}</p>
            <Button variant="primary" className="justify-self-start" onClick={() => open(s.path)}>Open on this device</Button>
          </div>
        ))}
      </div>
    </>
  );
}
