import { useSyncExternalStore } from 'react';

/** Light or dark. Without a choice of the reader the site follows the system. The script in index.html sets the same before the first paint. */
const KEY = 'wac_theme';
type Theme = 'light' | 'dark';

const system = () => matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set<() => void>();
let own: string | null | undefined;
function choice() {
  if (own === undefined) try { own = localStorage.getItem(KEY); } catch { own = null; }
  return own;
}

export const isDark = () => document.documentElement.dataset.theme === 'dark';

function settle() {
  const kept = choice(), theme: Theme = kept === 'dark' || kept === 'light' ? kept : system().matches ? 'dark' : 'light';
  if (isDark() === (theme === 'dark')) return;
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--paper').trim());
  for (const tell of listeners) tell();
}

/** Changes between light and dark. A choice that equals the setting of the system is not kept, so the site follows the system again. */
export function switchTheme() {
  const next: Theme = isDark() ? 'light' : 'dark';
  own = system().matches === (next === 'dark') ? null : next;
  try { if (own) localStorage.setItem(KEY, own); else localStorage.removeItem(KEY); } catch { /* The choice then lasts for this visit. */ }
  settle();
}

function subscribe(change: () => void) {
  const query = system(), other = (e: StorageEvent) => { if (e.key === KEY || e.key === null) { own = e.key === null ? null : e.newValue; settle(); } };
  listeners.add(change);
  query.addEventListener('change', settle);
  window.addEventListener('storage', other);
  return () => { listeners.delete(change); query.removeEventListener('change', settle); window.removeEventListener('storage', other); };
}
export const useDark = () => useSyncExternalStore(subscribe, isDark, () => false);

/** The same value with the present colour in place of each variable, for the map and its pictures: they cannot read `var(--ink)`. */
export function real<T>(value: T): T {
  const page = getComputedStyle(document.documentElement);
  return JSON.parse(JSON.stringify(value).replace(/var\((--[\w-]+)\)/g, (_, name: string) => page.getPropertyValue(name).trim())) as T;
}
