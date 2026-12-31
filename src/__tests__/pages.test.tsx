import fs from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import type { PlaceMap, Profile, WorldValues } from '../atlas/data';
import { INDICATORS } from '../atlas/data';
import { SUBJECTS, regionSlug, townSlugs, type Route } from '../atlas/route';
import almanac from '../data/almanac.json';
import type { Almanac } from '../data/almanac';
import { ALL_COUNTRIES, getCountryByIso2, loadDossier } from '../data/countries';
import { Panel } from '../panel/Panel';

await Promise.all(ALL_COUNTRIES.map(loadDossier));
const folder = path.resolve(process.cwd(), 'public', 'data', 'atlas');
const read = <T,>(name: string) => JSON.parse(fs.readFileSync(path.join(folder, name), 'utf8')) as T;
const ready = <T,>(value?: T) => ({ value, failed: false, retry: () => {} });
const nothing = () => {};

function page(route: Route, files: { profile?: Profile; map?: PlaceMap; world?: WorldValues } = {}) {
  const towns = townSlugs(files.map?.towns ?? []);
  const region = files.map?.regions?.findIndex(r => regionSlug(r.k) === route.region) ?? -1, town = route.city ? towns.indexOf(route.city) : -1;
  return renderToStaticMarkup(
    <Panel route={route} country={getCountryByIso2(route.cc)} profile={ready(files.profile)} map={ready(files.map)} towns={towns}
      region={region < 0 ? undefined : region} town={town < 0 ? undefined : town} almanac={almanac as unknown as Record<string, Almanac>} world={ready(files.world)}
      view="" onStat={nothing} onShow={nothing} onOutline={nothing} onLocate={nothing} onYear={nothing} />,
  );
}

/** Text that only a gap in the data or a slip in the code can produce */
const BROKEN = /undefined|NaN|Infinity|\[object|\bnull\b|−0(?![.\d])|\(\)|, ,|,,|(?<!\.)\.\.(?!\.)| ;|\s,|\u00010 t\u0001/;
let gaps: string[] = [];
beforeEach(() => { gaps = []; });
function check(html: string, where: string) {
  const text = html.replace(/<(style|script)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, '\u0001').replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  const found = BROKEN.exec(text) ?? /<h[123][^>]*><\/h[123]>/.exec(html);
  if (found) gaps.push(`${where}: …${found.input.slice(Math.max(0, found.index - 60), found.index + 40).replace(/\u0001+/g, '|')}…`);
}

describe('Pages', () => {
  it('draws every subject of every country without a gap in the text', () => {
    for (const { iso2: cc } of ALL_COUNTRIES) {
      const files = { profile: read<Profile>(`profile/${cc}.json`), map: read<PlaceMap>(`places/${cc}.json`) };
      for (const { id: subject } of SUBJECTS) check(page({ cc, subject }, files), `${cc} ${subject}`);
    }
    expect(gaps).toEqual([]);
  }, 240_000);

  it('draws the card of every region and of the main cities', () => {
    for (const { iso2: cc } of ALL_COUNTRIES) {
      const files = { profile: read<Profile>(`profile/${cc}.json`), map: read<PlaceMap>(`places/${cc}.json`) };
      for (const r of files.map.regions ?? []) check(page({ cc, subject: 'overview', region: regionSlug(r.k) }, files), `${cc} region ${r.n}`);
      for (const city of townSlugs(files.map.towns ?? []).slice(0, 12)) check(page({ cc, subject: 'energy', city }, files), `${cc} town ${city}`);
    }
    expect(gaps).toEqual([]);
  }, 240_000);

  it('draws the start page, the page about the data and every world ranking', () => {
    check(page({ subject: 'overview' }), 'start');
    check(page({ subject: 'overview', about: true }), 'about');
    for (const stat of Object.keys(INDICATORS)) check(page({ subject: 'overview', stat }, { world: read<WorldValues>(`world/${stat}.json`) }), stat);
    expect(gaps).toEqual([]);
  }, 60_000);

  it('says so when an address names a region or a city that does not exist', () => {
    const files = { profile: read<Profile>('profile/FR.json'), map: read<PlaceMap>('places/FR.json') };
    expect(page({ cc: 'FR', subject: 'overview', city: 'atlantis' }, files)).toContain('Not found');
    expect(page({ cc: 'FR', subject: 'overview' })).toContain('Loading the figures');
  });
});
