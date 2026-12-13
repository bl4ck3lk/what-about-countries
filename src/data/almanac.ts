/** Reference data that `scripts/fetch-almanac.mjs` bakes into JSON. Each file loads on demand. */
export interface Almanac {
  /** IANA time zone of the capital */
  tz?: string;
  pop?: number;
  /** Year of the population figure */
  year?: number;
  /** Surface area in km² */
  area?: number;
  /** Life expectancy at birth, in years */
  life?: number;
  /** Share of people who use the internet, in percent */
  online?: number;
  /** Share of people who live in towns and cities, in percent */
  urban?: number;
  /** English Wikipedia and Wikivoyage article titles */
  wiki?: string;
  voyage?: string;
  /** World Heritage sites: UNESCO id, name, latitude, longitude */
  sites?: [number, string, number, number][];
}
export type Holidays = Record<string, Record<string, string>>;
export interface Visas {
  fetched: string;
  /** For each passport: codes that need no visa, then codes with a visa on arrival or online. */
  passports: Record<string, [string, string]>;
}

function once<T>(load: () => Promise<{ default: unknown }>) {
  let pending: Promise<T> | undefined;
  return () => pending ??= load().then(module => module.default as T).catch(error => {
    pending = undefined; // Allow a later attempt.
    throw error;
  });
}

export const loadAlmanac = once<Record<string, Almanac>>(() => import('./almanac.json'));
export const loadHolidays = once<Holidays>(() => import('./holidays.json'));
export const loadVisas = once<Visas>(() => import('./visas.json'));

/** Splits a run of two-letter codes, as stored in visas.json. */
export function codes(run = '') {
  return new Set(run.match(/../g) ?? []);
}

/** The calendar date in a time zone, as YYYY-MM-DD. */
export function localDate(tz: string, now: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** Today's holiday in a place, or else the next one. */
export function nextHoliday(days: Record<string, string> | undefined, today: string) {
  const date = Object.keys(days ?? {}).sort().find(day => day >= today);
  return date ? { date, name: days![date], today: date === today } : undefined;
}

export function compact(value: number) {
  return new Intl.NumberFormat('en', { notation: 'compact', maximumSignificantDigits: 3 }).format(value);
}
