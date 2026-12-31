import { useSyncExternalStore } from 'react';
import { localDate } from '../data/almanac';
import { getCountryByIso2 } from '../data/countries';

/** A country that the reader has opened, with the local day of the first look. The oldest stamps have no day. */
export interface Stamp { cc: string; date?: string }

// The first version of the site already used these two names. The older one holds codes without a day.
const KEY = 'wac_passport', OLD = 'wac_explored_iso2s';

export function readStamps(raw: string | null): Stamp[] {
  let entries: unknown;
  try { entries = JSON.parse(raw ?? '[]'); } catch { /* Not readable: an empty passport. */ }
  const seen = new Set<string>();
  return (Array.isArray(entries) ? entries : []).flatMap((entry): Stamp[] => {
    const code: unknown = typeof entry === 'string' ? entry : entry?.code, cc = typeof code === 'string' ? getCountryByIso2(code)?.iso2 : undefined;
    if (!cc || seen.has(cc)) return [];
    seen.add(cc);
    return [{ cc, date: /^\d{4}-\d\d-\d\d$/.test(entry.date) && Number.isFinite(Date.parse(entry.date)) ? entry.date : undefined }];
  });
}

const NONE: Stamp[] = [];
let stamps: Stamp[] | undefined;
/** The browser refused the last list, because it keeps nothing or has no room left. The stamps then last for this visit. */
let refused = false;
const listeners = new Set<() => void>();
/** New stamps that no page has shown yet */
export const wet = new Set<string>();
function load() {
  if (refused && stamps) return stamps;
  try { stamps = readStamps(localStorage.getItem(KEY) ?? localStorage.getItem(OLD)); } catch { stamps ??= NONE; }
  return stamps;
}
function keep(next: Stamp[]) {
  stamps = next;
  try {
    if (next.length) localStorage.setItem(KEY, JSON.stringify(next.map(({ cc, date }) => ({ code: cc, date }))));
    else localStorage.removeItem(KEY);
    localStorage.removeItem(OLD);
    refused = false;
  } catch { refused = true; }
  for (const tell of listeners) tell();
}

/** Stamps the passport when the reader opens a country for the first time. */
export function stamp(cc: string) {
  const own = load(); // another tab can have added some
  if (own.some(s => s.cc === cc)) return;
  wet.add(cc);
  keep([{ cc, date: localDate(undefined, new Date()) }, ...own]);
}
export const clearStamps = () => keep(NONE);

function subscribe(change: () => void) {
  const other = (e: StorageEvent) => { if (e.key === KEY || e.key === null) { load(); change(); } };
  listeners.add(change);
  window.addEventListener('storage', other);
  return () => { listeners.delete(change); window.removeEventListener('storage', other); };
}
/** The passport of this browser, the latest stamp first */
export const useStamps = () => useSyncExternalStore(subscribe, () => stamps ?? load(), () => NONE);
