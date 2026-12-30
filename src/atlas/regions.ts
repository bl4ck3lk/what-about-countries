import { isGuess, isListed, type Num, type PlaceMap, type RegionInfo, type TownRow } from './data';

/** Years of the income grid, in the order of `RegionInfo.income`. */
export const INCOME_YEARS = [1990, 1995, 2000, 2005, 2010, 2015, 2020, 2024];

/**
 * Most region figures come from world grids, not from national statistics.
 * `scripts/atlas/check_estimates.py` measures the errors that these notes state.
 */
export const ESTIMATES = {
  pop: {
    short: 'WorldPop, 2025',
    note: 'Estimate for 2025, added up from the WorldPop population grid. Compared with the official figures of 2,600 regions in 155 places, half of the estimates are within 2%, and nine in ten within 13%. Small regions are the weakest: under 30 km², one in ten is off by more than a third.',
    link: 'https://hub.worldpop.org/',
  },
  income: {
    short: 'Kummu et al., 2024',
    note: 'Estimate for 2024: output per person in international dollars, from a world grid by Kummu and others. Compared with the national average, half of 173 regions in Brazil, the United States and the European Union are within 3% of official figures, and nine in ten within 11%. A few are far off, for example Pará in Brazil (52% too high).',
    link: 'https://doi.org/10.5281/zenodo.18429133',
  },
  crops: {
    short: 'CROPGRIDS, 2020',
    note: 'Estimate for 2020 from the CROPGRIDS world grid, scaled to national totals. For six main crops in Brazil’s states, half of the estimates are within 20% of the official harvested area. Some are off by a factor of two or more.',
    link: 'https://doi.org/10.6084/m9.figshare.22491997',
  },
  herds: {
    short: 'FAO livestock grid, 2020',
    note: 'Estimate for 2020 from the FAO Gridded Livestock of the World. For cattle in Brazil’s states, half of the estimates are within 26% of the official count.',
    link: 'https://www.fao.org/livestock-systems/global-distributions/en/',
  },
  climate: {
    short: 'CHELSA, 1981 to 2010',
    note: 'Average of the whole region from the CHELSA climate grid, 1981 to 2010.',
    link: 'https://chelsa-climate.org/',
  },
} as const;
export type EstimateKind = keyof typeof ESTIMATES;

/** Where the figures for the people of the regions come from: a census or an official estimate, the world grid, or both. */
export function popSource({ regions = [], popFrom }: Pick<PlaceMap, 'regions' | 'popFrom'>): { estimate: boolean; text: string } {
  const known = regions.filter(r => r.pop !== undefined), years = known.flatMap(r => r.popYear ?? []).sort((a, b) => a - b), last = years[years.length - 1];
  if (!years.length) return { estimate: true, text: ESTIMATES.pop.short };
  const official = `Census or official estimate, ${years[0] === last ? last : `${years[0]} to ${last}`}, from ${popFrom}`, missing = known.length - years.length;
  return { estimate: false, text: missing ? `${official}. For ${missing} of the ${known.length}: ${ESTIMATES.pop.short}, an estimate` : official };
}

/** Where the figures for the people of these towns come from: the UN table of cities (`listed`) or the other sources. */
export function townSource(towns: TownRow[]): { listed: boolean; others: boolean; note: string } {
  const known = towns.filter(t => t[3] > 0), years = known.flatMap(t => t[14] ?? []).sort((a, b) => a - b), last = years[years.length - 1];
  return { listed: known.some(t => isListed(t) || t[15]), others: !known.length || known.some(t => !isListed(t)), note: [
    years.length > 0 && `Census or official estimate, ${years[0] === last ? last : `${years[0]} to ${last}`}.`,
    years.length < known.length && (years.length ? 'The source states no year for the other figures.' : known.length > 1 && 'The years differ.'),
    known.some(isGuess) && 'Estimates come from the WorldPop grid, where the sources disagree with each other.',
  ].filter(Boolean).join(' ') };
}

const total = (values: Num[]) => values.reduce<number>((sum, v) => sum + (v ?? 0), 0);

/** Income per person of the whole place in each year of the grid, weighted by the people of its regions. */
export function nationalIncome(regions: RegionInfo[]): Num[] {
  return INCOME_YEARS.map((_, y) => {
    const known = regions.filter(r => r.income?.[y] && r.pop);
    const people = total(known.map(r => r.pop!));
    return people ? total(known.map(r => r.income![y]! * r.pop!)) / people : null;
  });
}
export const latestIncome = (r: RegionInfo): Num => r.income?.[INCOME_YEARS.length - 1] ?? null;

/** Income of a region in percent of the national average. */
export function relativeIncome(r: RegionInfo, average: Num[]): Num {
  const own = latestIncome(r), all = average[INCOME_YEARS.length - 1];
  return own && all ? own / all * 100 : null;
}
/** Growth of a region's income since 1990 divided by the growth of the country's income. */
export function relativeGrowth(r: RegionInfo, average: Num[]): Num {
  const last = INCOME_YEARS.length - 1, own = r.income;
  return own?.[0] && own[last] && average[0] && average[last] ? (own[last]! / own[0]!) / (average[last]! / average[0]!) : null;
}
/** Area without the large lakes, in km² */
const landOf = (r: RegionInfo) => r.km2 - (r.lakes ?? 0);
export const densityOf = (r: RegionInfo): Num => r.pop !== undefined && landOf(r) > 0 ? r.pop / landOf(r) : null;
/** Harvested area of all crops in percent of the region's land. Two harvests a year count twice. */
export const croplandShare = (r: RegionInfo): Num => r.cropland !== undefined ? r.cropland / landOf(r) : null;
/** Livestock in units of one adult cow, so that herds of different animals can be added (FAO factors). */
const COW = { cattle: 0.7, sheep: 0.1, goats: 0.1, pigs: 0.2, chickens: 0.01 } as Record<string, number>;
export const livestockUnits = (r: RegionInfo): Num => r.herds ? total(Object.entries(r.herds).map(([k, n]) => n * (COW[k] ?? 0))) / landOf(r) : null;

/** Share of the country's harvested area of a crop that lies in each region. */
export function cropShares(regions: RegionInfo[], crop: string): Num[] {
  const areas = regions.map(r => r.crops?.find(c => c[0] === crop)?.[1] ?? 0), all = total(areas);
  return areas.map(a => all ? a / all * 100 : null);
}

/** "26 states and 1 federal district": what the first-level regions of a place are called. */
export function regionWord(map?: PlaceMap): [one: string, many: string] {
  const counts = new Map<string, number>();
  for (const r of map?.regions ?? []) if (r.kind) counts.set(r.kind, (counts.get(r.kind) ?? 0) + 1);
  const [best, n] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? ['region', 0];
  const word = n >= (map?.regions?.length ?? 0) * 0.6 && !['federal subject', 'entity', 'dependency'].includes(best) ? best : 'region';
  return [word, word.endsWith('y') && !/[aeiou]y$/.test(word) ? `${word.slice(0, -1)}ies` : word === 'parish' ? 'parishes' : `${word}s`];
}
