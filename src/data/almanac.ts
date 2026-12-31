import type { Place } from '../types/country';

/** Reference data that `scripts/fetch-almanac.mjs` bakes into JSON. Each file loads on demand. */
export interface Almanac {
  /** IANA time zone of the capital */
  tz?: string;
  pop?: number;
  /** Surface area in km² */
  area?: number;
  /** English Wikipedia and Wikivoyage article titles */
  wiki?: string;
  voyage?: string;
}
export type Holidays = Record<string, Record<string, string>>;
export interface Visas {
  fetched: string;
  /** For each passport: codes that need no visa, then codes with a visa on arrival or online. */
  passports: Record<string, [string, string]>;
}

/** Reads one file once. `peek` returns it if it has arrived before. */
export type Once<T> = (() => Promise<T>) & { peek: () => T | undefined };
function once<T>(load: () => Promise<{ default: unknown }>): Once<T> {
  let pending: Promise<T> | undefined, value: T | undefined;
  return Object.assign(() => pending ??= load().then(module => value = module.default as T).catch(error => {
    pending = undefined; // Allow a later attempt.
    throw error;
  }), { peek: () => value });
}

export const loadAlmanac = once<Record<string, Almanac>>(() => import('./almanac.json'));
export const loadHolidays = once<Holidays>(() => import('./holidays.json'));
export const loadVisas = once<Visas>(() => import('./visas.json'));

/** Splits a run of two-letter codes, as stored in visas.json. */
export function codes(run = '') {
  return new Set(run.match(/../g) ?? []);
}

/** The visa rule for a passport and a destination, or nothing when the data set has no rule. */
export function visaRule(visas: Visas | undefined, passport: Place | undefined, place: Place) {
  const rules = passport && visas?.passports[passport.iso2];
  if (!rules || !visas.passports[place.iso2] || passport === place) return;
  return codes(rules[0]).has(place.iso2) ? 'no visa is needed'
    : codes(rules[1]).has(place.iso2) ? 'a visa on arrival or an online visa is available'
    : 'a visa is needed before travel';
}

/** The calendar date in a time zone, or in the reader's own one, as YYYY-MM-DD. */
export function localDate(tz: string | undefined, now: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** Today's holiday in a place, or else the next one. */
export function nextHoliday(days: Record<string, string> | undefined, today: string) {
  const date = Object.keys(days ?? {}).sort().find(day => day >= today);
  return date ? { date, name: days![date], today: date === today } : undefined;
}
