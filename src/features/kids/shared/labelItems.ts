import { dayName } from '@/lib/dates';
import { roomName, type Entry, type Room } from '../types';
import { passText } from './qr';

/** One printed label: a child's label (with that child's pickup code), or the family's pickup pass (every child's code). */
export type LabelItem =
  | { kind: 'child'; code: string; qr: string; d: { name: string; age?: number | null; room: string; allergies?: string; medical?: string; food?: string; parent: string; day: string } }
  | { kind: 'pass'; code: string; qr: string; parent: string; day: string; kids: { name: string; room: string }[] };

/**
 * The labels for one family: one per child (or only the ones listed), plus the pickup pass
 * that lists every child the family has checked in today.
 */
export function sheetItems(family: { id: string; parent: string; code: string }, entries: Entry[], rooms: Room[], date: string, only?: string[], withPass = true): LabelItem[] {
  const all = entries.filter((e) => e.fid === family.id && !e.outAt);
  const mine = only ? all.filter((e) => only.includes(e.kidId)) : all;
  const day = dayName(date);
  const codes = all.map((e) => e.code).filter(Boolean).join(' ');
  const items: LabelItem[] = mine.map((e) => ({
    kind: 'child', code: e.code, qr: passText(date, e.code),
    d: { name: e.name, age: e.info?.age, room: roomName(rooms, e.roomId), allergies: e.info?.allergies, medical: e.info?.medical, food: e.info?.food, parent: family.parent, day },
  }));
  if (withPass) items.push({ kind: 'pass', code: codes, qr: passText(date, codes), parent: family.parent, day, kids: all.map((e) => ({ name: e.name, room: roomName(rooms, e.roomId) })) });
  return items;
}
