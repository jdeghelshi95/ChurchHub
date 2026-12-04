import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Card, PageHeader } from '@/components/ui/Card';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
import { Checkbox, Field, Input, Select } from '@/components/ui/Field';
import { PrinterIcon } from '@/components/ui/icons';
import { dayName } from '@/lib/dates';
import { LabelPreview, printLabels, printNode } from '../../shared/print';
import type { LabelItem } from '../../shared/labelItems';
import { Segmented } from '@/components/ui/Segmented';
import { PrinterCard } from '../../printer/PrinterCard';
import { useToast } from '@/components/ui/Toast';
import { PrinterHelp } from '../../shared/PrinterHelp';
import { LABEL_SIZES, DEFAULT_LABEL_SIZE } from '../../../../../shared/labels.js';
import { Qr, passText } from '../../shared/qr';
import type { LabelDesign, Room } from '../../types';
import { useKids } from '../KidsContext';

const FLAGS: [keyof LabelDesign, string][] = [['age', 'Age'], ['room', 'Room'], ['allergy', 'Allergies'], ['medical', 'Medical needs'], ['food', 'Food restrictions'], ['parent', 'Parent’s name'], ['date', 'Date'], ['big', 'Larger text']];

/** Rooms and the ages they take, what prints on each label, and the door poster parents scan. */
export function SetupPage() {
  const toast = useToast();
  const { data, act } = useKids();
  const [rooms, setRooms] = useState<Room[]>(data.rooms);
  const [nr, setNr] = useState({ name: '', min: '', max: '', cap: '' });
  const [label, setLabel] = useState<LabelDesign>(data.label);
  useEffect(() => setRooms(data.rooms), [data.rooms]);
  const setRoom = (i: number, k: keyof Room, v: string) => setRooms(rooms.map((r, j) => (j === i ? { ...r, [k]: k === 'name' ? v : Number(v) } : r)));
  const addRoom = async (e: FormEvent) => {
    e.preventDefault();
    if (await act({ action: 'setRooms', rooms: [...rooms, { id: '', ...nr }] }, 'Room added.')) setNr({ name: '', min: '', max: '', cap: '' });
  };
  const link = location.origin + '/parent';
  const day = dayName(data.date);
  const qr = passText(data.date, '4821');
  const room = data.rooms[0]?.name || 'Room';
  const sample: LabelItem = { kind: 'child', code: '4821', qr, d: { name: 'Mateo Rivera', age: 5, room, allergies: 'Peanuts and tree nuts', medical: 'Inhaler in diaper bag', food: 'Vegetarian, no gluten', parent: 'Ana Rivera', day } };
  const pass: LabelItem = { kind: 'pass', code: '4821', qr, parent: 'Ana Rivera', day, kids: [{ name: 'Mateo Rivera', room }, { name: 'Lucia Rivera', room: data.rooms[1]?.name || room }] };
  const on62 = (label.size || DEFAULT_LABEL_SIZE) === 'c62' || label.size === 'd1202';

  return (
    <>
      <PageHeader title="Rooms and labels" description="Set up rooms by age, design the printed labels, and print the door poster." />
      <Card title="Rooms and age groups" description="Children are placed in a room by age. Capacity is how many children a room can take; the live board turns yellow near it and red when full. Leave it blank for no limit.">
        <div className="grid gap-4 sm:gap-2">
          {rooms.map((r, i) => (
            <div key={r.id} className="flex flex-wrap items-center gap-2">
              <Input aria-label="Room name" maxLength={40} className="w-auto min-w-0 flex-1 basis-40" value={r.name} onChange={(e) => setRoom(i, 'name', e.target.value)} />
              {/* On a phone the numbers get a line of their own, under the name. */}
              <div className="flex items-center gap-2 max-sm:order-2 max-sm:basis-full">
              <span className="text-xs text-gray-500">Ages</span>
              <Input aria-label="Youngest age" type="number" min={0} max={17} className="w-16 sm:w-20" value={r.min} onChange={(e) => setRoom(i, 'min', e.target.value)} />
              <span className="text-xs text-gray-500">to</span>
              <Input aria-label="Oldest age" type="number" min={0} max={17} className="w-16 sm:w-20" value={r.max} onChange={(e) => setRoom(i, 'max', e.target.value)} />
              <span className="text-xs text-gray-500">Capacity</span>
              <Input aria-label="Capacity" type="number" min={0} max={200} placeholder="Any" className="w-16 sm:w-20" value={r.cap || ''} onChange={(e) => setRoom(i, 'cap', e.target.value)} />
              </div>
              <ConfirmButton variant="link" className="text-rose-600 max-sm:order-1" confirmLabel="Tap again to delete" onConfirm={() => act({ action: 'setRooms', rooms: rooms.filter((x) => x.id !== r.id) }, 'Room deleted.')}>Delete</ConfirmButton>
            </div>
          ))}
        </div>
        <Button variant="primary" className="mt-3" onClick={() => act({ action: 'setRooms', rooms }, 'Rooms saved.')}>Save rooms</Button>
        <form className="mt-4 flex flex-wrap gap-2 border-t border-gray-100 pt-4 dark:border-white/5" onSubmit={addRoom}>
          <Input aria-label="New room name" placeholder="New room name" maxLength={40} required className="w-auto min-w-0 flex-1 basis-40 max-sm:basis-full" value={nr.name} onChange={(e) => setNr({ ...nr, name: e.target.value })} />
          <Input aria-label="Youngest age" type="number" min={0} max={17} placeholder="From" required className="w-20 max-sm:flex-1" value={nr.min} onChange={(e) => setNr({ ...nr, min: e.target.value })} />
          <Input aria-label="Oldest age" type="number" min={0} max={17} placeholder="To" required className="w-20 max-sm:flex-1" value={nr.max} onChange={(e) => setNr({ ...nr, max: e.target.value })} />
          <Input aria-label="Capacity" type="number" min={0} max={200} placeholder="Capacity" className="w-24 max-sm:flex-1" value={nr.cap} onChange={(e) => setNr({ ...nr, cap: e.target.value })} />
          <Button type="submit">Add room</Button>
        </form>
      </Card>

      <Card title="Label design" description="Choose what prints on each child’s label. The name, pickup code and QR code always print.">
        <form className="grid grid-cols-1 gap-4" onSubmit={(e) => { e.preventDefault(); act({ action: 'setLabel', label }, 'Label design saved.'); }}>
          <Field label="Label size" htmlFor="labsize" hint="The Brother DK roll in the printer. Set the printer’s paper size on the computer to the same roll.">
            <Select id="labsize" value={label.size || DEFAULT_LABEL_SIZE} onChange={(e) => setLabel({ ...label, size: e.target.value })}>
              {LABEL_SIZES.map((s) => <option key={s.id} value={s.id}>{s.roll} · {s.name}</option>)}
            </Select>
          </Field>
          <Field label="Top line" htmlFor="labhead"><Input id="labhead" maxLength={40} placeholder="For example: your church or ministry name" value={label.header} onChange={(e) => setLabel({ ...label, header: e.target.value })} /></Field>
          {on62 && (
            <div className="grid grid-cols-1 gap-1.5">
              <span className="text-sm font-medium">Which way the label reads</span>
              <Segmented label="Which way the label reads" value={label.tall ? 'tall' : 'wide'} onChange={(v) => setLabel({ ...label, tall: v === 'tall' })}
                options={[{ value: 'wide', label: 'Wide' }, { value: 'tall', label: 'Upright' }]} />
              <p className="text-xs text-gray-500">Wide is 100 × 62 mm, upright is 62 × 100 mm. Wide lays the text along the tape, so the label reads sideways as it comes out of the printer.</p>
            </div>
          )}
          <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-3">
            {FLAGS.map(([k, l]) => <Checkbox key={k} label={l} checked={!!label[k]} onChange={(e) => setLabel({ ...label, [k]: e.target.checked })} />)}
          </div>
          <Field label="Bottom line" htmlFor="labfoot"><Input id="labfoot" maxLength={60} placeholder="For example: Return this label at pickup" value={label.footer} onChange={(e) => setLabel({ ...label, footer: e.target.value })} /></Field>
          <div>
            <p className="mb-2 text-xs font-medium text-gray-500">Preview, at real size: a child’s label and the family’s pickup pass</p>
            <div className="flex flex-wrap items-start gap-4 overflow-x-auto rounded-xl bg-gray-100 p-4 dark:bg-white/5"><LabelPreview item={sample} design={label} /><LabelPreview item={pass} design={label} /></div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" type="submit">Save label design</Button>
            <Button onClick={() => printLabels([sample, pass], label).catch((e) => toast(`The test labels didn’t print: ${e.message}`))}><PrinterIcon className="size-4.5" />Print a test label and pickup pass</Button>
          </div>
        </form>
      </Card>

      <PrinterCard design={label} onUseRoll={(size) => { const next = { ...label, size }; setLabel(next); act({ action: 'setLabel', label: next }, 'Label design now matches the roll in the printer.'); }} />
      <PrinterHelp />

      <Card title="Door poster" description="Print this for the door. Parents scan it with their phone camera to register and check in their kids.">
        <Qr text={link} className="mx-auto block w-48 rounded-2xl bg-white p-3 shadow-md [&_svg]:h-auto [&_svg]:w-full" />
        <p className="mt-3 text-center text-sm break-all text-gray-500">{link}</p>
        <Button className="mt-3" onClick={() => printNode(
          <div className="poster"><h1>Kids Ministry check-in</h1><p>Scan with your phone camera to register and check in your kids.</p><Qr text={link} /><p>{link}</p></div>, null,
        )}><PrinterIcon className="size-4.5" />Print poster</Button>
      </Card>
    </>
  );
}
