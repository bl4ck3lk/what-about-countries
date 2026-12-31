import { useSyncExternalStore } from 'react';
import { ALL_COUNTRIES } from '../data/countries';
import { INDICATORS, type RegionInfo } from './data';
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
 *   /brazil   /brazil/farming   /brazil/farming/region/para   /brazil/city/recife   /world/gdp-per-person   /about   /passport
 */
export interface Route { cc?: string; subject: Subject; region?: string; city?: string; stat?: string; about?: boolean; passport?: boolean; /** No page has this address */ missing?: boolean }

/** "São Paulo" → "sao-paulo" */
export const slug = (name: string) => simple(name).replaceAll(' ', '-');

const countrySlugs = new Map(ALL_COUNTRIES.map(c => [c.iso2, slug(c.name)]));
// The label of this one holds an amount of money, which an address cannot show well.
const statSlugs = new Map(Object.entries(INDICATORS).map(([id, t]) => [id, id === 'poverty' ? 'extreme-poverty' : slug(t.label)]));
const turned = (names: Map<string, string>) => [...names].map(([id, name]) => [name, id] as const);
// Codes and other names, such as "br" and "holland", lead to the same page. The main names come last, so that they win.
const countries = new Map([...ALL_COUNTRIES.flatMap(c => [c.iso2.toLowerCase(), ...(c.aliases ?? []).map(slug)].map(name => [name, c.iso2] as const)), ...turned(countrySlugs)]);
const stats = new Map([...Object.keys(INDICATORS).map(id => [id, id] as const), ...turned(statSlugs)]);

export function parseRoute(path: string): Route {
  let text = path;
  try { text = decodeURIComponent(path); } catch { /* Not a valid encoding: read the address as it stands. */ }
  const [first, ...rest] = text.toLowerCase().split('/').filter(Boolean), missing: Route = { subject: 'overview', missing: true };
  if (!first) return { subject: 'overview' };
  if (first === 'about' || first === 'passport') return rest.length ? missing : { subject: 'overview', [first]: true };
  if (first === 'world') return rest.length === 1 && stats.has(rest[0]) ? { subject: 'overview', stat: stats.get(rest[0]) } : missing;
  const cc = countries.get(first), subject = SUBJECTS.find(s => s.id === rest[0])?.id, [kind, name, ...more] = subject ? rest.slice(1) : rest;
  if (!cc || more.length) return missing;
  const route: Route = { cc, subject: subject ?? 'overview' };
  return !kind ? route : name && (kind === 'region' || kind === 'city') ? { ...route, [kind]: name } : missing;
}

export function routePath({ cc, subject, region, city, stat, about, passport }: Route) {
  if (about || passport) return about ? '/about' : '/passport';
  if (!cc) return stat ? `/world/${statSlugs.get(stat)}` : '/';
  return [`/${countrySlugs.get(cc)}`, subject !== 'overview' && subject, region ? `region/${region}` : city && `city/${city}`].filter(Boolean).join('/');
}

const MOVED = 'atlas-moved';
export function go(route: Route, replace = false) {
  const path = encodeURI(routePath(route));
  if (path === location.pathname + location.hash) return;
  history[replace ? 'replaceState' : 'pushState'](null, '', path);
  // This link names the main address of the page that the server sent. Browsers share it in place of the open address.
  document.querySelector('link[rel="canonical"]')?.remove();
  window.dispatchEvent(new Event(MOVED));
}

/** Gives a page its main address: after an old link ("/#/BR/farming"), a code ("/br") or another name ("/usa"). */
export function tidyAddress() {
  const old = location.hash.startsWith('#/'), route = parseRoute(old ? location.hash.slice(1) : location.pathname);
  if (old || !route.missing) go(route, true);
}

/** Opens links between the pages without a new download. All other links work as usual. */
export function followLinks() {
  document.addEventListener('click', e => {
    const link = (e.target as Element).closest?.('a');
    if (!link || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || link.target || link.hash || link.origin !== location.origin) return;
    const route = parseRoute(link.pathname);
    if (route.missing) return;
    e.preventDefault();
    go(route);
  });
}

let last = { path: '', route: { subject: 'overview' } as Route };
function current() {
  if (last.path !== location.pathname) last = { path: location.pathname, route: parseRoute(location.pathname) };
  return last.route;
}
function subscribe(change: () => void) {
  window.addEventListener(MOVED, change);
  window.addEventListener('popstate', change);
  return () => { window.removeEventListener(MOVED, change); window.removeEventListener('popstate', change); };
}
export const useRoute = () => useSyncExternalStore(subscribe, current);

/** One address part for each town. Towns with the same name get a number in order of size. */
export function townSlugs(towns: { 0: string }[]) {
  const seen = new Map<string, number>();
  return towns.map(t => {
    const s = slug(t[0]) || 'town', n = (seen.get(s) ?? 0) + 1;
    seen.set(s, n);
    return n > 1 ? `${s}-${n}` : s;
  });
}
/** No two regions of a country share a name. */
export const regionSlug = (region: RegionInfo) => slug(region.n);
/** The region that an address names: "para", or its code "pa" as in old links. */
export function findRegion(regions: RegionInfo[] | undefined, name: string | undefined) {
  if (!name || !regions) return;
  const named = regions.findIndex(r => regionSlug(r) === name), i = named < 0 ? regions.findIndex(r => r.k.slice(3).toLowerCase() === name) : named;
  return i < 0 ? undefined : i;
}
