import { goodName, isCapital, isGuess, isSeat, type HeritageRow, type PlaceMap, type Site } from '../atlas/data';
import { large, people, significant, whole } from '../atlas/format';
import { HERITAGE } from '../atlas/scales';
import { COUNTRY_BY_ISO2 } from '../data/countries';
import type { Hit, PlaceOnMap } from './controller';
import type { View } from './scenes';

export interface Description { title: string; lines: string[] }

/** "150 million t", "2,300 m³", and "0.4 t" for the gold of a small mine */
export function capacity(amount?: number | null, unit?: string | null) {
  if (!amount) return '';
  const words: Record<string, string> = { ct: 'carats', m3: 'm³' };
  return `${amount >= 1e6 ? large(amount) : amount >= 100 ? whole(amount) : significant(amount, 3)} ${words[unit ?? ''] ?? unit ?? ''}`.trim();
}
/** Source and year of a mine, well or works, from its short code. */
export function siteSource(code: string) {
  const named: Record<string, string> = { u24: 'USGS Minerals Yearbook 2024', j21: 'Jasansky et al., mine data up to 2021', m26: 'US Mine Safety and Health Administration, 2026', wd: 'Wikidata' };
  return named[code] ?? `USGS regional map, 20${code.slice(1)}`;
}
/** Where the list of power stations comes from. */
export const plantSource = (cc: string) => cc === 'US' || cc === 'PR'
  ? 'US Energy Information Administration, Form EIA-860M, October 2026'
  : 'OpenStreetMap contributors, December 2026. Gaps filled from Wikidata and the Global Power Plant Database, 2021';
const PLANT_KINDS: Record<string, string> = { Burned: 'coal, gas, oil and biomass', Hydro: 'hydropower', Nuclear: 'nuclear', Wind: 'wind', Solar: 'solar', Geothermal: 'geothermal' };
/**
 * Says where the power stations hold clearly less, or more, than the national statistics.
 * With `sums` it speaks about the sums by region, which also count the stations that a cut list leaves out.
 */
export function plantCover({ cover = {}, known }: Pick<PlaceMap, 'cover' | 'known'> = {}, sums = false): string {
  const all = Object.entries(sums && known || cover), low = all.filter(([, share]) => share < 75), high = all.filter(([, share]) => share > 125);
  const shares = low.map(([kind, share]) => `${share}% of the ${PLANT_KINDS[kind] ?? kind} capacity`), parts = [shares.slice(0, -1).join(', '), ...shares.slice(-1)].filter(Boolean).join(' and ');
  const held = parts && `${parts} of the country${low.some(([kind]) => kind === 'Solar') ? '; solar panels on roofs are not included' : ''}`;
  return [
    known && (sums ? 'The sums count every station that the sources know. The list and the map show only the largest ones of the country.' : `The map shows only the largest stations${held && `: ${held}`}.`),
    held && !(known && !sums) && `${known ? 'The sources know' : 'The map shows'} ${held}.`,
    high.length > 0 && `The listed ${high.map(([kind]) => PLANT_KINDS[kind] ?? kind).join(' and ')} stations have more capacity than the national statistics count. Some may be newer than the statistics, idle, damaged or closed.`,
  ].filter(Boolean).join(' ');
}
export const siteProducts = (site: Site) => site.g.map(([key]) => goodName(key));
/** "Iron ore: up to 150 million t a year", one text for each product */
export const siteOutput = (site: Site) => site.g.map(([key, amount, unit, form, shared]) => {
  const size = capacity(amount, unit), ore = form === 'ore' ? ' of ore' : form === 'concentrate' ? ' of concentrate' : '';
  return `${goodName(key)}${size ? `: up to ${size}${ore} a year${shared ? ', shared with other sites' : ''}` : ''}${form === 'sx' ? ' (by solvent extraction)' : ''}`;
});

/** "Natural site since 1986, in danger" */
export const heritageKind = ([, , year, kind, , , , danger]: HeritageRow) => `${HERITAGE[kind][0]} site since ${year}${danger ? ', on the list of sites in danger' : ''}`;

/** The map hatches land that somebody claims from the holder, and land with a special status: a buffer zone, a military base, land without an owner. */
export const hatchedKind = (note: string) => /claimed|held/i.test(note) && !/neither/i.test(note) ? 'Disputed area' : 'Area with a special status';

/** Text for the label next to the pointer. */
export function describe(hit: Hit, place: PlaceOnMap | undefined, view: View): Description | null {
  const map = place?.map;
  switch (hit.kind) {
    case 'country': {
      const name = COUNTRY_BY_ISO2.get(hit.cc)?.name ?? hit.cc;
      return { title: name, lines: view.country ? [view.country(hit.cc)] : [] };
    }
    case 'region': {
      const text = view.value?.(hit.index);
      return map?.regions?.[hit.index] ? { title: map.regions[hit.index].n, lines: text ? [text] : [] } : null;
    }
    case 'town': {
      const t = map?.towns?.[hit.index];
      if (!t) return null;
      return { title: t[0], lines: [isCapital(t) ? 'Capital' : isSeat(t) ? `Seat of ${map!.regions?.[t[4] ?? -1]?.n ?? 'its region'}` : '', t[3] ? `${isGuess(t) ? 'about ' : ''}${people(t[3])} people` : ''].filter(Boolean) };
    }
    case 'site': {
      const s = map?.sites?.[hit.index];
      return s ? { title: s.n, lines: [siteProducts(s).join(', ')] } : null;
    }
    case 'plant': {
      const p = map?.power?.[hit.index];
      return p ? { title: p[0], lines: [`${p[1]}, ${whole(p[2])} MW`] } : null;
    }
    case 'airport': { const a = map?.airports?.[hit.index]; return a ? { title: a[0], lines: [`Airport${a[5] ? ` of ${a[5]}` : ''}, code ${a[1]}`] } : null; }
    case 'port': { const p = map?.ports?.[hit.index]; return p ? { title: p[0], lines: ['Sea port'] } : null; }
    case 'peak': { const p = map?.peaks?.[hit.index]; return p ? { title: p[0], lines: [`${whole(p[1])} m`] } : null; }
    case 'heritage': { const h = map?.heritage?.[hit.index]; return h ? { title: h[1], lines: [heritageKind(h)] } : null; }
    case 'disputed': return { title: hit.name, lines: [`${hit.note}.`] };
  }
}
