import { storage } from '@/lib/storage';

/** Settings kept on the device a station runs on. */
export const stationSettings = {
  /** The code staff enter to leave a station, so families can't wander off into the dashboard. Empty means no code. */
  lock: () => storage.get('stationLock') || '',
  setLock: (code: string) => (code ? storage.set('stationLock', code) : storage.remove('stationLock')),
  /** Whether the self check-in kiosk prints labels on its own printer, or sends them to the print station. */
  kioskPrintsHere: () => storage.get('kioskPrint') === 'here',
  setKioskPrintsHere: (here: boolean) => storage.set('kioskPrint', here ? 'here' : 'station'),
};

/** Fills the screen, where the browser allows it. Stations look best this way on a tablet or TV. */
export function goFullScreen() {
  document.documentElement.requestFullscreen?.().catch(() => {});
}
export function leaveFullScreen() {
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
}
