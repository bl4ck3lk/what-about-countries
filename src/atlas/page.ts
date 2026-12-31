import { loadAlmanac, loadVisas } from '../data/almanac';
import { getCountryByIso2, loadDossier } from '../data/countries';
import { INDICATORS, loadPlace, loadProfile, loadTexts, loadWorldValues } from './data';
import type { Route, Subject } from './route';

/** The main address of the site. Links for search engines, the sitemap and the share previews start with it. */
export const SITE = 'https://wac.earth';
export const SITE_NAME = 'What About Countries';

/** The statistic that is open when a subject without a map of its own opens */
export const FIRST_STAT: Partial<Record<Subject, string>> = { finance: 'inflation' };

const TITLES: Record<Subject, string> = {
  overview: 'map, facts and figures',
  land: 'land and climate, rivers, peaks and natural hazards',
  people: 'population, age, languages and religions',
  economy: 'economy, GDP, income by region and trade',
  finance: 'inflation, public debt and exchange rate',
  farming: 'farming, crops and livestock by region',
  energy: 'mining and energy, minerals, oil and power stations',
  transport: 'airports, ports, railways and internet',
  regions: 'regions and cities by population, area and income',
  culture: 'culture, phrases, films, World Heritage and visas',
};
/** The title of the browser tab and of the result in a search engine. `part` is the name of the open region or city. */
export function pageTitle({ cc, subject, region, stat, about, passport, missing }: Route, part?: string) {
  const country = getCountryByIso2(cc);
  const own = missing ? 'Page not found' : about ? 'About the data: sources, licences and methods' : passport ? 'My passport'
    : country ? part ? `${part}, ${country.name}: ${region ? 'people, income, farming and mines' : 'population, position and surroundings'}` : `${country.name}: ${TITLES[subject]}`
    : stat ? `${INDICATORS[stat].label}: world map and ranking of countries` : '';
  return own ? `${own} | ${SITE_NAME}` : `${SITE_NAME}: a world atlas of maps and figures`;
}

/** Reads the files that the first drawing of a page needs. A file that fails is reported by the page itself. */
export async function prepare({ cc, subject, region, city, stat }: Route) {
  const place = getCountryByIso2(cc), first = stat ?? (place && FIRST_STAT[subject]);
  await Promise.allSettled([
    loadAlmanac(), first && loadWorldValues(first),
    ...(place ? [loadProfile(place.iso2), loadPlace(place.iso2), (region || city || subject === 'culture') && loadTexts(place.iso2)] : []),
    ...(place && subject === 'culture' && !region && !city ? [loadDossier(place), loadVisas()] : []),
  ]);
}
