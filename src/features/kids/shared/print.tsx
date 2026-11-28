import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import { dayName } from '@/lib/dates';
import { roomName, type Entry, type LabelDesign, type Room } from '../types';
import { Qr, passText } from './qr';

let root: Root | null = null;

/** Draws something into the hidden print area and opens the print window. Only the print area prints. */
export function printNode(node: ReactNode) {
  const el = document.getElementById('print-root')!;
  root ||= createRoot(el);
  flushSync(() => root!.render(node));
  return new Promise<void>((done) => setTimeout(() => { window.print(); done(); }, 60));
}

export type LabelData = { name: string; age?: number; room: string; allergies?: string; medical?: string; parent: string; day: string; code: string; qr: string };

/** One child's label. What it shows comes from the label design on the Rooms and labels page. */
export function ChildLabel({ o, d }: { o: LabelDesign; d: LabelData }) {
  return (
    <div className={`label${o.big ? ' big' : ''}`}>
      {o.header && <div className="lhead">{o.header}</div>}
      <div>
        <div className="lname">{d.name.split(' ')[0].toUpperCase()}</div>
        <div>{d.name}{o.age && d.age != null ? ` · Age ${d.age}` : ''}</div>
        {o.room && <div><b>{d.room}</b></div>}
        {o.allergy && d.allergies && <div className="lwarn">ALLERGY: {d.allergies.toUpperCase()}</div>}
        {o.medical && d.medical && <div className="lwarn">MEDICAL: {d.medical.toUpperCase()}</div>}
        {o.parent && <div className="lsmall">Parent: {d.parent}</div>}
        {o.date && <div className="lsmall">{d.day}</div>}
        {o.footer && <div className="lsmall">{o.footer}</div>}
      </div>
      <div className="lcode"><Qr text={d.qr} /><b>{d.code}</b></div>
    </div>
  );
}

/**
 * Labels for one family: one per child (or only the ones listed), plus the pickup pass
 * that lists every child the family has checked in today.
 */
export function LabelSheet({ family, entries, rooms, label, date, only, withPass = true }: {
  family: { id: string; parent: string; code: string }; entries: Entry[]; rooms: Room[]; label: LabelDesign; date: string; only?: string[]; withPass?: boolean;
}) {
  const all = entries.filter((e) => e.fid === family.id && !e.outAt);
  const mine = only ? all.filter((e) => only.includes(e.kidId)) : all;
  const day = dayName(date);
  const qr = passText(date, family.code);
  return (
    <>
      {mine.map((e) => (
        <ChildLabel key={e.kidId} o={label} d={{ name: e.name, age: e.info?.age, room: roomName(rooms, e.roomId), allergies: e.info?.allergies, medical: e.info?.medical, parent: family.parent, day, code: family.code, qr }} />
      ))}
      {withPass && (
        <div className={`label${label.big ? ' big' : ''}`}>
          {label.header && <div className="lhead">{label.header}</div>}
          <div>
            <div className="lname" style={{ fontSize: '16pt' }}>PICKUP PASS</div>
            <div><b>{family.parent}</b></div>
            {all.map((e) => <div key={e.kidId}>{e.name} · {roomName(rooms, e.roomId)}</div>)}
            <div className="lsmall">{day} · Show this to pick up</div>
          </div>
          <div className="lcode"><Qr text={qr} /><b>{family.code}</b></div>
        </div>
      )}
    </>
  );
}
