import { useSyncExternalStore } from 'react';
import { getCountryByIso2 } from '../data/countries';
import { INDICATORS } from './data';
import { simple } from './format';

export const SUBJECTS = [
  { id: 'overview', name: 'Overview' },
  { id: 'land', name: 'Land and climate' },
  { id: 'people', name: 'People' },
  { id: 'economy', name: 'Economy' },
  { id: 'finance', name: 'Finance' },
  { id: 'farming', name: 'Farming' },
  { id: 'energy', name: 'Mining and energy' },
  { id: 'transport', name: 'Transport' },
  { id: 'regions', name: 'Regions and cities' },
  { id: 'culture', name: 'Culture' },
] as const;
export type Subject = typeof SUBJECTS[number]['id'];

/**
 * The address is the only record of what is open:
 *   #/BR   #/BR/farming   #/BR/farming/region/PA   #/BR/city/recife   #/world/gdppc   #/about
 */
export interface Route { cc?: string; subject: Subject; region?: string; city?: string; stat?: string; about?: boolean }

export function parseRoute(hash: string): Route {
  let text = hash.replace(/^#\/?/, '');
  try { text = decodeURIComponent(text); } catch { /* Not a valid encoding: read the address as it stands. */ }
  const [first = '', ...rest] = text.split('/').filter(Boolean);
  if (first === 'about') return { subject: 'overview', about: true };
  if (first.toLowerCase() === 'world') return { subject: 'overview', stat: Object.hasOwn(INDICATORS, rest[0] ?? '') ? rest[0] : undefined };
  const cc = getCountryByIso2(first)?.iso2;
  if (!cc) return { subject: 'overview' };
  const subject = SUBJECTS.find(s => s.id === rest[0])?.id;
  const [kind, name] = subject ? rest.slice(1) : rest;
  return { cc, subject: subject ?? 'overview', region: kind === 'region' ? name : undefined, city: kind === 'city' ? name : undefined };
}

export function routeHash({ cc, subject, region, city, stat, about }: Route) {
  if (about) return '#/about';
  if (!cc) return stat ? `#/world/${stat}` : '#/';
  return [`#/${cc}`, subject !== 'overview' && subject, region && `region/${region}`, !region && city && `city/${city}`].filter(Boolean).join('/');
}

export function go(route: Route, replace = false) {
  const hash = routeHash(route);
  if (hash === (location.hash || '#/')) return;
  history[replace ? 'replaceState' : 'pushState'](null, '', hash);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

let last = { hash: '\0', route: { subject: 'overview' } as Route };
function current() {
  if (last.hash !== location.hash) last = { hash: location.hash, route: parseRoute(location.hash) };
  return last.route;
}
function subscribe(change: () => void) {
  window.addEventListener('hashchange', change);
  window.addEventListener('popstate', change);
  return () => { window.removeEventListener('hashchange', change); window.removeEventListener('popstate', change); };
}
export const useRoute = () => useSyncExternalStore(subscribe, current);

/** "São Paulo" → "sao-paulo" */
export function slug(name: string) {
  return simple(name).replaceAll(' ', '-');
}
/** One address part for each town. Towns with the same name get a number in order of size. */
export function townSlugs(towns: { 0: string }[]) {
  const seen = new Map<string, number>();
  return towns.map(t => {
    const s = slug(t[0]) || 'town', n = (seen.get(s) ?? 0) + 1;
    seen.set(s, n);
    return n > 1 ? `${s}-${n}` : s;
  });
}
/** Region keys start with the code of the country that publishes them ("BR-PA"); the address leaves that part out. */
export const regionSlug = (key: string) => key.slice(3);
