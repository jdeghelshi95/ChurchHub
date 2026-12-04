// A person's name always has a first and a last part, so the directory sorts and matches cleanly.
const clean = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);

/**
 * Reads a name from a form. New forms send `first` and `last`; an older form sends one `name`, which must
 * then hold at least two words. Returns { name, first, last }, or { error } when a part is missing.
 */
export function personName(body, field = 'name') {
  let first = clean(body?.first, 40), last = clean(body?.last, 40);
  if (!first && !last) {
    const [head, ...rest] = clean(body?.[field], 80).split(' ');
    first = head || ''; last = rest.join(' ');
  }
  if (!first || !last) return { error: 'Enter both a first and a last name.' };
  return { name: `${first} ${last}`, first, last };
}
