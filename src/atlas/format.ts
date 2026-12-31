import { INDICATORS, lastYear, type Indicator } from './data';

const cache = new Map<string, Intl.NumberFormat>();
function formatter(options: Intl.NumberFormatOptions) {
  const key = JSON.stringify(options);
  let f = cache.get(key);
  if (!f) cache.set(key, f = new Intl.NumberFormat('en-GB', options));
  return f;
}
const minus = (text: string) => text.replace('-', '−');

export const whole = (v: number) => minus(formatter({ maximumFractionDigits: 0 }).format(v));
export const fixed = (v: number, digits: number) => minus(formatter({ minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v));

const LETTERS: Record<string, string> = { ı: 'i', ß: 'ss', ø: 'o', đ: 'd', ð: 'd', ł: 'l', ħ: 'h', æ: 'ae', œ: 'oe', ə: 'a', þ: 'th' };
/** A name for comparisons and addresses: "Łódź" → "lodz", "Port-au-Prince" → "port au prince", "L’Aquila" → "laquila". */
export function simple(name: string, apostrophe = '') {
  return name.normalize('NFKD').replace(/[\u0300-\u036f.]/g, '').toLowerCase().replace(/[ıßøđðłħæœəþ]/g, c => LETTERS[c])
    .replace(/['’‘ʻʼ`]/g, apostrophe).replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
}

const STEPS: [number, string][] = [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million']];
/** 213,421,037 → "213 million". Three significant digits, words in place of zeros. */
export function large(v: number, short = false) {
  const size = Math.abs(v);
  for (const [step, word] of STEPS) {
    if (size >= step * 0.9995) return `${significant(v / step, 3)}${short ? { trillion: ' tn', billion: ' bn', million: ' m' }[word] : ` ${word}`}`;
  }
  return size >= 1000 ? whole(significantNumber(v, 3)) : significant(v, 3);
}
function significantNumber(v: number, digits: number) { return v === 0 ? 0 : Number(v.toPrecision(digits)); }
export function significant(v: number, digits: number) { return minus(formatter({ maximumSignificantDigits: digits }).format(v)); }

/** "2026-12-13" → "13 December 2026" */
export const fullDate = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** "25K", "1.2M": only for the marks of a scale */
export const compact = (v: number) => minus(formatter({ notation: 'compact', maximumSignificantDigits: 3 }).format(v));

/** The value of a statistic with its unit, for example "$10,310" or "58.5% of land". */
export function statValue(id: string, v: number, unit: 'full' | 'short' | 'none' = 'full') {
  const t: Indicator = INDICATORS[id];
  const digits = Math.abs(v) < 1 && t.dec === 1 && v !== 0 ? 2 : t.dec;
  const all = t.suf.trim().startsWith('%') && v === 100; // all of them: "100%", not "100.0%"
  const number = t.style === 'c' ? large(v, unit === 'short') : fixed(v, all ? 0 : digits);
  const money = t.pre ? (number.startsWith('−') ? `−${t.pre}${number.slice(1)}` : t.pre + number) : number;
  if (unit === 'none') return money;
  const suffix = t.suf.trim();
  if (!suffix) return money;
  if (unit === 'short') return suffix.startsWith('%') ? `${money}%` : money;
  return suffix.startsWith('%') ? money + suffix : `${money} ${suffix}`;
}
/** The unit alone, for a chart's heading: "% of GDP", "US dollars". */
export function statUnit(id: string) {
  const t = INDICATORS[id];
  return t.suf.trim() || (id.endsWith('ppp') ? 'international dollars' : t.pre === '$' ? 'US dollars' : id === 'hdi' ? 'index from 0 to 1' : id === 'fertility' ? 'births per woman' : id === 'pop' || id === 'labour' || id === 'troops' ? 'people' : '');
}

export const isForecast = (id: string, year: number) => year > lastYear(id);

export function ordinal(n: number) {
  const tail = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
  return `${n}${tail}`;
}
/** "0.05%", "4.3%", "45%", and "<0.01%" for what would round to zero */
export const percent = (v: number, digits = v < 0.095 ? 2 : v < 9.95 ? 1 : 0) => v > 0 && v < 0.005 ? '<0.01%' : `${fixed(v, v === 0 ? 0 : digits)}%`;

/** Tonnes: "428 million t", "82 t"; diamonds are counted in carats. */
export function tonnes(v: number, key?: string) {
  const unit = key === 'diamond' ? 'carats' : 't';
  return `${v >= 1e6 ? large(v) : v >= 100 ? whole(Number(v.toPrecision(4))) : significant(v, 3)} ${unit}`;
}
/** People per km²: "0.03" in Greenland, "4.1", "1,250" */
export const perKm2 = (v: number) => v < 0.095 ? significant(v, 1) : v < 10 ? fixed(v, 1) : whole(v);
export const km2 = (v: number) => `${v >= 10 ? whole(v) : significant(v, 2)} km²`;
export const hectares = (v: number) => `${v >= 1e6 ? large(v) : v >= 1000 ? whole(Number(v.toPrecision(3))) : significant(v, 3)} ha`;
export const degrees = (v: number) => `${fixed(v, 0)} °C`;

/** People in a town or a region: rounded, because the sources are estimates and different years. */
export function people(v: number) { return v >= 1e6 ? large(v) : v >= 10000 ? whole(Number(v.toPrecision(3))) : whole(v); }

export function latLng(lat: number, lng: number) {
  const east = ((lng + 540) % 360) - 180;
  return `${fixed(Math.abs(lat), 1)}° ${lat >= 0 ? 'N' : 'S'}, ${fixed(Math.abs(east), 1)}° ${east >= 0 ? 'E' : 'W'}`;
}

const WITH_THE = /^(?:The Gambia|Bahamas|Comoros|Maldives|Philippines|(?:Caribbean )?Netherlands|Isle of Man|United .+|(?:Democratic )?Republic of the Congo|.+ (?:Republic|Territory|Territories|Islands))$/;
/** The name of a place inside a sentence: "Italy", but "the Netherlands" and "the Cook Islands". */
export const inText = (name: string) => WITH_THE.test(name) && !name.includes('&') ? `the ${name.replace(/^The /, '')}` : name;

/** First letter in upper case */
export const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
/** With a full stop at the end, unless the text has one ("Washington, D.C.") */
export const closed = (text: string) => /[.!?…]$/.test(text) ? text : `${text}.`;

/** Words that end with a full stop inside a sentence: "U.S.", "St. Louis", "c. 1500" */
const ABBREVIATED = /(?:^|[\s(“])(?:(?:\p{L}\.)*\p{L}|St|Mt|Dr|No|ca|vs|approx)$/u;

/** The text up to the end of a sentence near the limit. Only a very long sentence stops at a word. */
export function shorten(text: string, limit: number) {
  if (text.length <= limit * 1.25) return text;
  const ends = [...text.matchAll(/\.(?=\s)/g)].map(m => m.index + 1).filter(end => !ABBREVIATED.test(text.slice(0, end - 1)));
  const before = ends.filter(end => end <= limit).at(-1) ?? 0, after = ends.find(end => end > limit) ?? text.length;
  if (before > limit * 0.45 || after <= limit * 1.7) return text.slice(0, before > limit * 0.45 ? before : after);
  return `${text.slice(0, text.lastIndexOf(' ', limit)).replace(/[\s,;:]+$/, '')}…`;
}
