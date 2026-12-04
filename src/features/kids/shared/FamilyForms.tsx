import { NameFields } from '@/components/ui/NameFields';
import { useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, Empty } from '@/components/ui/Card';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
import { Field, Input, Select } from '@/components/ui/Field';
import { DIAPER_LABEL, fmtPhone, type Adult, type Diapers, type Kid } from '../types';

type Act = (body: { action: string } & Record<string, unknown>, done?: string) => Promise<boolean>;

/** Add or edit one child. Parents use it for their own family, and staff for any family. */
export function KidForm({ kid, act, onDone }: { kid?: Kid; act: Act; onDone: () => void }) {
  const [k, setK] = useState<Partial<Kid>>(kid || { diapers: 'no' });
  const set = (f: keyof Kid) => (e: { target: { value: string } }) => setK({ ...k, [f]: e.target.value });
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await act({ action: 'saveKid', kid: k }, 'Saved.')) onDone();
  };
  const text = (f: keyof Kid, label: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Field label={label} htmlFor={'k-' + f}><Input id={'k-' + f} value={(k[f] as string) || ''} onChange={set(f)} {...extra} /></Field>
  );
  return (
    <Card title={kid ? `Edit ${kid.name}` : 'Add a child'}>
      <form className="grid gap-4" onSubmit={save}>
        <Field label="Child’s name"><NameFields who="Child’s" idPrefix="k-name" known={kid} value={k.name || ''} onChange={(n) => setK({ ...k, ...n })} /></Field>
        {text('birth', 'Birthday', { type: 'date', required: true })}
        {text('allergies', 'Allergies', { maxLength: 200, placeholder: 'Leave blank if none' })}
        {text('medical', 'Medical needs or medication', { maxLength: 300, placeholder: 'Leave blank if none' })}
        <Field label="Diapers" htmlFor="k-diapers">
          <Select id="k-diapers" value={k.diapers || 'no'} onChange={(e) => setK({ ...k, diapers: e.target.value as Diapers })}>
            {Object.entries(DIAPER_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </Field>
        {text('bottle', 'Bottle or feeding instructions', { maxLength: 200, placeholder: 'For example: 4 oz at 10:30' })}
        {text('food', 'Food and snack preferences', { maxLength: 200, placeholder: 'For example: no dairy, vegetarian' })}
        {text('notes', 'Anything else teachers should know', { maxLength: 300 })}
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" type="submit">Save</Button>
          <Button onClick={onDone}>Cancel</Button>
          {kid && <ConfirmButton variant="link" className="ml-auto text-rose-600" confirmLabel="Tap again to remove" onConfirm={() => act({ action: 'removeKid', kidId: kid.id }, 'Removed.').then((ok) => ok && onDone())}>Remove this child</ConfirmButton>}
        </div>
      </form>
    </Card>
  );
}

/** A child's needs, as badges: allergies and medical needs in red, care notes in yellow. */
export function KidBadges({ kid, full }: { kid: Partial<Kid>; full?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {kid.allergies && <Badge tone="r">Allergy: {kid.allergies}</Badge>}
      {full && kid.medical && <Badge tone="r">Medical: {kid.medical}</Badge>}
      {kid.diapers && kid.diapers !== 'no' && <Badge tone="y">{DIAPER_LABEL[kid.diapers]}</Badge>}
      {kid.bottle && <Badge tone="y">{full ? `Bottle: ${kid.bottle}` : 'Bottle'}</Badge>}
      {full && kid.food && <Badge tone="y">Food: {kid.food}</Badge>}
    </div>
  );
}

/** The other adults in a family who may drop off and pick up, with a form to add one. */
export function AdultsPanel({ adults, act }: { adults: Adult[]; act: Act }) {
  const [a, setA] = useState({ name: '', first: '', last: '', relation: '', phone: '' });
  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (await act({ action: 'addAdult', ...a }, 'Adult added.')) setA({ name: '', first: '', last: '', relation: '', phone: '' });
  };
  return (
    <Card title="Other adults" description="Adults in this family who may also drop off and pick up.">
      <ul className="divide-y divide-gray-100 dark:divide-white/5">
        {adults.map((x) => (
          <li key={x.id} className="flex items-center justify-between gap-3 py-2.5">
            <div><p className="text-sm font-medium">{x.name}</p><p className="text-xs text-gray-500">{[x.relation, fmtPhone(x.phone)].filter(Boolean).join(' · ') || 'Adult'}</p></div>
            <ConfirmButton variant="link" className="text-rose-600" confirmLabel="Tap again to remove" onConfirm={() => act({ action: 'removeAdult', adultId: x.id }, 'Removed.')}>Remove</ConfirmButton>
          </li>
        ))}
      </ul>
      {!adults.length && <Empty>No other adults yet.</Empty>}
      <form className="mt-3 grid gap-2" onSubmit={add}>
        <NameFields who="Adult’s" className="contents" value={a.name} onChange={(n) => setA({ ...a, ...n })} />
        <div className="grid gap-2 sm:grid-cols-2">
          <Input aria-label="Relation" placeholder="Relation, like Grandma" maxLength={40} value={a.relation} onChange={(e) => setA({ ...a, relation: e.target.value })} />
          <Input aria-label="Phone" type="tel" placeholder="Phone (optional)" maxLength={20} value={a.phone} onChange={(e) => setA({ ...a, phone: e.target.value })} />
        </div>
        <Button type="submit" className="justify-self-start">Add adult</Button>
      </form>
    </Card>
  );
}
