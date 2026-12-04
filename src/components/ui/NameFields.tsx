import { useEffect, useState } from 'react';
import { Input } from './Field';

export type FullName = { name: string; first: string; last: string };
/** Splits a stored name at its first space, to fill the two boxes when editing. */
export const splitName = (name: string): [string, string] => { const [first, ...rest] = name.trim().split(/\s+/); return [first || '', rest.join(' ')]; };

/**
 * First name and last name, both required. Every form that adds or renames a person uses this, so the
 * directory never gets a one-word name. `value` is the full name; clearing it clears both boxes.
 */
export function NameFields({ value, onChange, known, who = '', idPrefix, autoFocus, className = 'grid grid-cols-2 gap-3' }: { value: string; onChange: (n: FullName) => void; /** The stored first and last name, when the record has them, so a two-word first name stays whole. */ known?: { first?: string; last?: string }; who?: string; idPrefix?: string; autoFocus?: boolean; className?: string }) {
  const split = (v: string): [string, string] => (known?.first && [known.first, known.last].filter(Boolean).join(' ') === v.trim() ? [known.first, known.last || ''] : splitName(v));
  const [parts, setParts] = useState(() => split(value));
  // Follow the form when it resets or loads a different person.
  useEffect(() => { if (value !== parts.filter(Boolean).join(' ')) setParts(split(value)); }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (first: string, last: string) => { setParts([first, last]); onChange({ name: [first.trim(), last.trim()].filter(Boolean).join(' '), first: first.trim(), last: last.trim() }); };
  const label = (part: string) => (who ? `${who} ${part.toLowerCase()}` : part);
  return (
    <div className={className}>
      <Input id={idPrefix && `${idPrefix}-first`} aria-label={label('First name')} placeholder="First name" autoComplete="off" autoFocus={autoFocus} required maxLength={40} value={parts[0]} onChange={(e) => set(e.target.value, parts[1])} />
      <Input id={idPrefix && `${idPrefix}-last`} aria-label={label('Last name')} placeholder="Last name" autoComplete="off" required maxLength={40} value={parts[1]} onChange={(e) => set(parts[0], e.target.value)} />
    </div>
  );
}
