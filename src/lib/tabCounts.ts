// Counts waiting behind a tab that only a dashboard knows (unread parent messages in Kids, say). The dashboard
// posts them here by the tab or page they belong to, and the top bar shows them.
import { useSyncExternalStore } from 'react';

let counts: Record<string, number> = {};
const listeners = new Set<() => void>();

/** Sets the count for a page path like '/kids/messages'. Zero clears it. */
export function setTabCount(to: string, n: number) {
  if ((counts[to] || 0) === n) return;
  counts = { ...counts, [to]: n };
  listeners.forEach((f) => f());
}
export const useTabCounts = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => counts);
