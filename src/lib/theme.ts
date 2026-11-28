import { storage } from './storage';

/** The colour themes people can pick. The choice is kept on this device, and on their profile when signed in. */
export const THEMES = [
  { id: 'indigo', label: 'Indigo', color: '#4f46e5' },
  { id: 'teal', label: 'Teal', color: '#0d9488' },
  { id: 'blue', label: 'Blue', color: '#2563eb' },
  { id: 'purple', label: 'Purple', color: '#9333ea' },
  { id: 'pink', label: 'Pink', color: '#db2777' },
  { id: 'red', label: 'Red', color: '#dc2626' },
  { id: 'orange', label: 'Orange', color: '#ea580c' },
  { id: 'green', label: 'Green', color: '#16a34a' },
] as const;
export type ThemeId = (typeof THEMES)[number]['id'];

export const currentTheme = (): ThemeId => (document.documentElement.dataset.theme as ThemeId) || 'indigo';

/** Switches the page to a theme and remembers it on this device. */
export function applyTheme(t: string | null | undefined) {
  const id = THEMES.some((x) => x.id === t) ? (t as ThemeId) : 'indigo';
  document.documentElement.dataset.theme = id;
  storage.set('theme', id);
  window.dispatchEvent(new Event('themechange'));
}

/** Uses the theme saved on this device, before the page first draws. */
export const initTheme = () => applyTheme(storage.get('theme'));
