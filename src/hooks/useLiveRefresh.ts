import { useEffect, useRef } from 'react';
import { fetchVersion } from '@/lib/api';

const POLL_MS = 15_000;
const IDLE_MS = 15 * 60_000;

/** True while someone is typing in a field, so a refresh doesn't wipe what they typed. */
const typing = () => {
  const a = document.activeElement as HTMLInputElement | null;
  return !!a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && a.type !== 'checkbox';
};

/**
 * Watches a small version stamp and calls reload when someone else saves a change.
 * It pauses while the tab is hidden, after 15 idle minutes, while typing, and whenever paused() says so.
 */
export function useLiveRefresh(enabled: boolean, reload: () => void, paused: () => boolean = () => false) {
  const reloadRef = useRef(reload);
  const pausedRef = useRef(paused);
  reloadRef.current = reload;
  pausedRef.current = paused;

  useEffect(() => {
    if (!enabled) return;
    let seen: string | null = null;
    let touched = Date.now();
    const touch = () => { touched = Date.now(); };
    const tick = async () => {
      if (document.hidden || Date.now() - touched > IDLE_MS) return;
      try {
        const v = await fetchVersion();
        if (v === null) return;
        if (seen === null) { seen = v; return; }
        if (v !== seen && !typing() && !pausedRef.current()) { seen = v; reloadRef.current(); }
      } catch { /* try again next time */ }
    };
    const events = ['click', 'keydown', 'touchstart'] as const;
    events.forEach((e) => addEventListener(e, touch, { passive: true }));
    document.addEventListener('visibilitychange', tick);
    const t = setInterval(tick, POLL_MS);
    tick();
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', tick);
      events.forEach((e) => removeEventListener(e, touch));
    };
  }, [enabled]);
}
