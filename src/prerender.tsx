/** Draws every page of the atlas as plain HTML, so that search engines and link previews can read it.
 *  `scripts/prerender.mjs` runs this program once, after the build. */
import { renderToStaticMarkup } from 'react-dom/server';
import App from './App';
import { INDICATORS, goodName, lastYear, loadPlace, loadWorldValues, type PlaceMap, type RegionInfo } from './atlas/data';
import { inText, km2, people, shorten, statValue } from './atlas/format';
import { SITE, SITE_NAME, pageTitle, prepare } from './atlas/page';
import { popSource } from './atlas/regions';
import { findRegion, regionSlug, routePath, SUBJECTS, type Route } from './atlas/route';
import { ALL_COUNTRIES, COUNTRY_BY_ISO2 } from './data/countries';
import { latestValues } from './map/scenes';

export { SITE };
/** `head`: tags for the head. `indexed`: false for a page with hardly any text, which search engines leave out. */
export interface Page { path: string; title: string; head: string; body: string; indexed: boolean }

const attribute = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const words = (html = '') => html.replace(/<[^>]+>/g, '').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const list = (names: string[]) => names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names.join();
const named = (title: string, names: string[] = []) => names.length > 0 && `${title}: ${list(names.slice(0, 3))}.`;

/** What a search engine shows below the title: the first sentences of the page, with its figures. */
async function describe(route: Route, content: string, map?: PlaceMap, region?: RegionInfo) {
  if (route.stat) {
    const values = [...latestValues(await loadWorldValues(route.stat), undefined, lastYear(route.stat))].filter(([cc]) => COUNTRY_BY_ISO2.has(cc) && cc !== 'AQ').sort((a, b) => b[1][0] - a[1][0]);
    return `${INDICATORS[route.stat].label}: ${values.length} countries and territories on a world map and in a ranking. Highest: ${list(values.slice(0, 3).map(([cc, [v]]) => `${inText(COUNTRY_BY_ISO2.get(cc)!.name)} (${statValue(route.stat!, v, 'short')})`))}.`;
  }
  if (!route.cc && !route.about && !route.passport) return `An atlas of ${ALL_COUNTRIES.length} countries and territories: land, climate, people, economy, finance, farming, mining, energy, regions and cities, on one map, with the source of each figure.`;
  const lead = words(/<p class="lead">([\s\S]*?)<\/p>/.exec(content)?.[1]), prose = words(/<div class="prose">[\s\S]*?<p>([\s\S]*?)<\/p>/.exec(content)?.[1]);
  const figures = region
    ? [`${region.pop ? `${people(region.pop)} people${region.popYear ? '' : ' (estimate)'} on ` : ''}${km2(region.km2)}.`, named('Main crops (estimate)', region.crops?.map(c => c[0])), named('Mines and works', region.goods?.map(g => goodName(g[0])))]
    : route.subject === 'regions' ? [
      named(`Regions with the most people${popSource(map ?? {}).estimate ? ' (estimate)' : ''}`, map?.regions?.filter(r => r.pop).sort((a, b) => b.pop! - a.pop!).map(r => r.n)),
      named('Largest cities and towns', map?.towns?.filter(t => t[3]).map(t => t[0])),
    ] : [];
  return shorten([lead, ...figures, prose].filter(Boolean).join(' '), 230);
}

/** The way from the start page to this page, for search engines */
function crumbs({ cc, subject, region, stat, about }: Route, place?: RegionInfo): [name: string, path: string][] {
  if (!cc) return about ? [['About the data', '/about']] : stat ? [[INDICATORS[stat].label, routePath({ subject, stat })]] : [];
  const country: [string, string] = [COUNTRY_BY_ISO2.get(cc)!.name, routePath({ cc, subject: 'overview' })];
  if (place) return [country, ['Regions and cities', routePath({ cc, subject: 'regions' })], [place.n, routePath({ cc, subject, region })]];
  return subject === 'overview' ? [country] : [country, [SUBJECTS.find(s => s.id === subject)!.name, routePath({ cc, subject })]];
}

// The style sheet hides these two. A search engine would still read them.
const EMPTY_PART = /<section class="part"[^>]*><h2>(?:(?!<\/h2>)[\s\S])*<\/h2><\/section>/g, NOTHING = /<p class="nothing">[^<]*<\/p>/;

export async function draw(route: Route): Promise<Page> {
  await prepare(route);
  const path = routePath(route), map = route.cc ? await loadPlace(route.cc) : undefined, place = map?.regions?.[findRegion(map.regions, route.region) ?? -1];
  const html = renderToStaticMarkup(<App route={route} still />).replace(EMPTY_PART, '')
    // Search engines meet each region under its main address only, and skip the cities, which open with the page of their country.
    .replace(/href="(\/[^/"]+)\/[^/"]+(\/region\/)/g, 'href="$1$2').replace(/<a (?=[^>]*href="[^"]*\/city\/)/g, '<a rel="nofollow" ');
  const full = html.replace(NOTHING, ''), content = full.slice(full.indexOf('<main'));
  if (/role="status"[^>]*>Loading|did not load/.test(html)) throw new Error(`${path}: the page has no figures, because one of its files is missing.`);
  const indexed = !route.missing && words(content.replace(/<svg[\s\S]*?<\/svg>/g, '').replaceAll('<', ' <')).split(' ').length >= 60, body = indexed ? full : html;
  const title = pageTitle(route, place?.n), description = await describe(route, content, map, place), url = SITE + encodeURI(path);
  const data = path === '/' ? { '@type': 'WebSite', name: SITE_NAME, alternateName: 'WAC', url }
    : { '@type': 'BreadcrumbList', itemListElement: [[SITE_NAME, '/'], ...crumbs(route, place)].map(([name, to], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + encodeURI(to) })) };
  const head = [
    `<title>${attribute(title)}</title>`,
    ...(route.missing ? [] : [
      ...(description ? [`<meta name="description" content="${attribute(description)}" />`, `<meta property="og:description" content="${attribute(description)}" />`] : []),
      `<link rel="canonical" href="${url}" />`,
      ...(indexed ? [] : ['<meta name="robots" content="noindex" />']),
      '<meta property="og:type" content="website" />',
      `<meta property="og:site_name" content="${SITE_NAME}" />`,
      `<meta property="og:title" content="${attribute(title.replace(` | ${SITE_NAME}`, ''))}" />`,
      `<meta property="og:url" content="${url}" />`,
      `<meta property="og:image" content="${SITE}/og.png" />`,
      '<meta property="og:image:width" content="1200" />',
      '<meta property="og:image:height" content="630" />',
      '<meta name="twitter:card" content="summary_large_image" />',
      `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(/</g, '\\u003c')}</script>`,
    ]),
  ].join('\n    ');
  return { path, title, head, body, indexed };
}

/** Every page that has an address of its own. A city opens with the page of its country: there are too many cities for one file each. */
export async function* pages() {
  yield await draw({ subject: 'overview' });
  yield await draw({ subject: 'overview', about: true });
  yield await draw({ subject: 'overview', passport: true });
  for (const stat of Object.keys(INDICATORS)) yield await draw({ subject: 'overview', stat });
  for (const { iso2: cc } of ALL_COUNTRIES) {
    for (const { id: subject } of SUBJECTS) yield await draw({ cc, subject });
    for (const region of (await loadPlace(cc)).regions ?? []) yield await draw({ cc, subject: 'overview', region: regionSlug(region) });
  }
}
