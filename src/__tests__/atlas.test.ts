import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { find } from '../Search';
import { FORECAST_AFTER, INDICATORS, SOURCES, lastYear, type Num, type PlaceMap, type RegionInfo, type SearchList, type Site, type TownRow, type WorldValues } from '../atlas/data';
import { closed, inText, large, latLng, ordinal, percent, shorten, statValue, tonnes } from '../atlas/format';
import { INCOME_YEARS, cropShares, densityOf, nationalIncome, popSource, regionWord, relativeGrowth, relativeIncome, townSource } from '../atlas/regions';
import { findRegion, parseRoute, regionSlug, routePath, slug, townSlugs, type Route } from '../atlas/route';
import { DENSITY, classOf, statClasses } from '../atlas/scales';
import { ALL_COUNTRIES } from '../data/countries';
import { outlines, outside, wholeOutline } from '../map/clip';
import { turns } from '../map/controller';
import { capacity, hatchedKind, plantCover } from '../map/describe';
import { latestValues } from '../map/scenes';
import { townOfTime } from '../panel/LocalTime';

const folder = path.resolve(process.cwd(), 'public', 'data', 'atlas');
const read = <T,>(name: string) => JSON.parse(fs.readFileSync(path.join(folder, name), 'utf8')) as T;

describe('Addresses', () => {
  it('reads back every kind of address that it writes', () => {
    const routes: [string, Route][] = [
      ['/', { subject: 'overview' }], ['/about', { subject: 'overview', about: true }], ['/passport', { subject: 'overview', passport: true }], ['/world/gdp-per-person', { subject: 'overview', stat: 'gdppc' }],
      ['/brazil', { cc: 'BR', subject: 'overview' }], ['/brazil/farming', { cc: 'BR', subject: 'farming' }],
      ['/brazil/region/para', { cc: 'BR', subject: 'overview', region: 'para' }], ['/brazil/farming/region/para', { cc: 'BR', subject: 'farming', region: 'para' }],
      ['/cote-divoire/city/abidjan', { cc: 'CI', subject: 'overview', city: 'abidjan' }], ['/russia/land/city/йошкар-ола', { cc: 'RU', subject: 'land', city: 'йошкар-ола' }],
    ];
    for (const [path, route] of routes) {
      expect(routePath(route)).toBe(path);
      expect(parseRoute(encodeURI(path)), path).toEqual(route);
    }
  });

  it('accepts codes, other names and the parts of old links', () => {
    for (const path of ['/BR', '/br/', '/Brazil']) expect(parseRoute(path), path).toEqual({ cc: 'BR', subject: 'overview' });
    expect([parseRoute('/holland/people'), parseRoute('/turkey')]).toEqual([{ cc: 'NL', subject: 'people' }, { cc: 'TR', subject: 'overview' }]);
    expect(parseRoute('/world/gdppc')).toEqual({ subject: 'overview', stat: 'gdppc' });
    const { regions } = read<PlaceMap>('places/BR.json'), para = regions!.findIndex(r => r.n === 'Pará');
    expect([findRegion(regions, 'para'), findRegion(regions, parseRoute('/BR/farming/region/PA').region)]).toEqual([para, para]);
    expect([findRegion(regions, 'atlantis'), findRegion(regions, undefined), findRegion(undefined, 'para')]).toEqual([undefined, undefined, undefined]);
  });

  it('knows an address without a page', () => {
    for (const path of ['/zz', '/%E0%A4%A', '/world', '/world/constructor', '/world/nothing', '/about/us', '/passport/BR', '/constructor', '/brazil/unknown', '/brazil/region', '/brazil/region/para/more', '/brazil/farming/para', '/data/atlas']) {
      expect(parseRoute(path), path).toEqual({ subject: 'overview', missing: true });
    }
  });

  it('gives every country, statistic, region and town an address of its own', () => {
    expect([slug('São Paulo'), slug('Łódź'), slug("Côte d'Ivoire")]).toEqual(['sao-paulo', 'lodz', 'cote-divoire']);
    const twice = (names: string[]) => names.filter((n, i) => !n || names.indexOf(n) !== i);
    expect(twice([...ALL_COUNTRIES.map(c => routePath({ cc: c.iso2, subject: 'overview' })), ...Object.keys(INDICATORS).map(stat => routePath({ subject: 'overview', stat })), '/', '/about', '/passport', '/world', '/data', '/assets'])).toEqual([]);
    for (const { iso2: cc } of ALL_COUNTRIES) {
      expect(parseRoute(routePath({ cc, subject: 'overview' })).cc).toBe(cc);
      const map = read<PlaceMap>(`places/${cc}.json`);
      expect(twice((map.regions ?? []).map(regionSlug)), cc).toEqual([]);
      expect(twice(townSlugs(map.towns ?? [])), cc).toEqual([]);
    }
  });
});

describe('Texts', () => {
  it('writes "the" before the names that need it inside a sentence', () => {
    const names = ALL_COUNTRIES.map(c => inText(c.name)).filter(n => n.startsWith('the '));
    expect(names).toEqual(expect.arrayContaining(['the Netherlands', 'the Gambia', 'the United States', 'the Dominican Republic', 'the Isle of Man', 'the Cook Islands']));
    for (const name of ['Italy', 'Sudan', 'Ukraine', 'Lebanon', 'Vatican City', 'South Georgia & South Sandwich Islands']) expect(inText(name)).toBe(name);
  });

  it('shortens a text at the end of a sentence', () => {
    const text = 'One sentence here. Another sentence follows it. A third one closes the text.';
    expect(shorten(text, 400)).toBe(text);
    expect(shorten(text, 50)).toBe('One sentence here. Another sentence follows it.');
    expect(shorten('Assamese, Bengali, Boro, Dogri, Gujarati, Hindi', 20)).toBe('Assamese, Bengali…');
    expect(shorten('English is the official language. In addition, 32 U.S. states and all five U.S. territories have a law.', 55)).toBe('English is the official language.');
  });
});

describe('Numbers', () => {
  it('writes values with words, units and a real minus sign', () => {
    expect([large(213421037), large(999960), large(1234), large(0.05)]).toEqual(['213 million', '1 million', '1,230', '0.05']);
    expect(statValue('gdp', 2.17e12)).toBe('$2.17 trillion');
    expect(statValue('growth', -3.27)).toBe('−3.3% a year');
    expect([statValue('internet', 100, 'short'), statValue('internet', 95.94, 'short')]).toEqual(['100%', '95.9%']);
    expect([1, 2, 3, 4, 11, 12, 13, 21, 112].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '112th']);
    expect([percent(0), percent(0.004), percent(0.05), percent(4.26), percent(45.4)]).toEqual(['0%', '<0.01%', '0.05%', '4.3%', '45%']);
    expect([tonnes(428e6), tonnes(82), tonnes(1500, 'diamond')]).toEqual(['428 million t', '82 t', '1,500 carats']);
    expect([capacity(0.4, 't'), capacity(2.5, 't'), capacity(1500, 'ct'), capacity(null, 't')]).toEqual(['0.4 t', '2.5 t', '1,500 carats', '']);
    expect([closed('Washington, D.C.'), closed('Paris')]).toEqual(['Washington, D.C.', 'Paris.']);
    // Fiji lies on both sides of the 180° line, and its map uses longitudes beyond it.
    expect(latLng(-16.5, 181.2)).toBe('16.5° S, 178.8° W');
  });
});

describe('Classes of the maps', () => {
  it('puts a value on a limit into the higher class', () => {
    expect([0.2, 1, 4.99, 5, 9999].map(v => classOf(DENSITY, v))).toEqual([0, 0, 0, 1, 6]);
  });

  it('gives every statistic rising limits with a colour and a name for each class', () => {
    for (const id of Object.keys(INDICATORS)) {
      const values = [...latestValues(read<WorldValues>(`world/${id}.json`)).values()].map(v => v[0]);
      const { limits, colours, labels } = statClasses(id, values, v => statValue(id, v, 'short'));
      expect(limits.every((v, i) => i === 0 || v > limits[i - 1]), `${id} ${limits.join(' ')}`).toBe(true);
      expect(new Set(colours).size, id).toBe(limits.length);
      expect(new Set(labels).size, `${id}: ${labels.join(' | ')}`).toBe(limits.length);
      expect(limits.length, `${id} ${limits.join(' ')}`).toBeGreaterThan(3);
    }
  });

  it('shows the latest figure that is not a forecast, or the figure of a chosen year', () => {
    const world: WorldValues = { v: { BR: [2023, [1, 2, 3, 4]], AR: [2000, [9]], CL: [2010, [5, null, 6, null]], PE: [2013, [7]], WLD: [2023, [8]] } };
    // Twelve years older than the newest figure is the limit, and ten years before a chosen year.
    expect([...latestValues(world, undefined, 2025)]).toEqual([['BR', [3, 2025]], ['PE', [7, 2013]]]);
    expect([...latestValues(world, 2022)]).toEqual([['CL', [6, 2012]], ['PE', [7, 2013]]]);
    expect(latestValues(world, 2008).get('AR')).toEqual([9, 2000]);
  });

  it('counts the figures of the IMF from the year of their edition on as forecasts', () => {
    const edition = Number(SOURCES.imf[0].slice(-4));
    expect(Object.keys(INDICATORS).filter(id => INDICATORS[id].src === 'imf').map(id => INDICATORS[id].until)).toEqual(Array(9).fill(edition - 1));
    expect(lastYear('gdp')).toBeLessThan(edition);
    expect(lastYear('pop')).toBe(FORECAST_AFTER);
  });
});

describe('Regions', () => {
  const income = (first: Num, last: Num) => INCOME_YEARS.map((_, i) => i === 0 ? first : i === INCOME_YEARS.length - 1 ? last : null);
  const regions: RegionInfo[] = [
    { k: 'XX-A', n: 'A', km2: 10, kind: 'state', pop: 300, income: income(100, 200), crops: [['maize', 30]] },
    { k: 'XX-B', n: 'B', km2: 10, kind: 'state', pop: 100, income: income(100, 600), crops: [['maize', 10], ['rice', 5]] },
  ];

  it('compares a region with the average of the country', () => {
    const average = nationalIncome(regions);
    expect(average[INCOME_YEARS.length - 1]).toBe(300);
    expect(regions.map(r => Math.round(relativeIncome(r, average)!))).toEqual([67, 200]);
    expect(regions.map(r => relativeGrowth(r, average)!.toFixed(3))).toEqual(['0.667', '2.000']);
    expect(cropShares(regions, 'maize')).toEqual([75, 25]);
    expect(regionWord({ regions })).toEqual(['state', 'states']);
  });

  it('says whether the people of the regions are counted or estimated', () => {
    const [a, b] = regions, counted = { ...a, popYear: 2020 }, popFrom = 'Wikidata';
    expect(popSource({ regions })).toEqual({ estimate: true, text: 'WorldPop, 2025' });
    expect(popSource({ regions: [counted, { ...b, popYear: 2020 }], popFrom })).toEqual({ estimate: false, text: 'Census or official estimate, 2020, from Wikidata' });
    expect(popSource({ regions: [counted, { ...b, popYear: 2022 }, { ...b, pop: undefined }], popFrom: 'the statistics office' }).text).toBe('Census or official estimate, 2020 to 2022, from the statistics office');
    expect(popSource({ regions: [counted, b], popFrom }).text).toBe('Census or official estimate, 2020, from Wikidata. For 1 of the 2: WorldPop, 2025, an estimate');
  });

  it('names the source and the years of the figures for towns', () => {
    const town = (people: number, year?: number, flags = 0): TownRow => ['A', 0, 0, people, -1, flags, null, null, null, null, null, 0, undefined, undefined, year];
    expect(townSource([town(900, 2018, 16), town(800, 2024, 16), town(0)])).toEqual({ listed: true, others: false, note: 'Census or official estimate, 2018 to 2024.' });
    expect(townSource([town(900, 2018, 16), town(800, 2024)])).toEqual({ listed: true, others: true, note: 'Census or official estimate, 2018 to 2024.' });
    expect(townSource([town(900, 2020), town(800)]).note).toBe('Census or official estimate, 2020. The source states no year for the other figures.');
    expect(townSource([town(900), town(800, undefined, 4)])).toEqual({ listed: false, others: true, note: 'The years differ. Estimates come from the WorldPop grid, where no published figure fits the town.' });
  });

  it('counts people per km² of land, without the large lakes', () => {
    expect(densityOf(regions[0])).toBe(30);
    expect(densityOf({ ...regions[0], lakes: 4 })).toBe(50);
    expect(densityOf({ ...regions[0], pop: undefined })).toBeNull();
  });

  it('gives each product its turn on the map', () => {
    const site = (...g: string[]) => ({ n: g.join(), g: g.map(key => [key]), mine: 1, src: 'u24' }) as unknown as Site;
    const order = turns([site('cement'), site('iron'), site('iron'), site('niobium'), site('cement')]);
    const drawn = order.map((turn, i) => [turn, i]).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
    expect(drawn).toEqual([1, 3, 2, 0, 4]);
  });
});

describe('Power stations', () => {
  it('says how much of the national capacity the list holds', () => {
    expect(plantCover({ cover: { Burned: 98, Hydro: 101 } })).toBe('');
    expect(plantCover({ cover: { Burned: 98, Wind: 7, Solar: 3 } })).toBe('The map shows 7% of the wind capacity and 3% of the solar capacity of the country; solar panels on roofs are not included.');
    expect(plantCover({ cover: { Wind: 7, Hydro: 40, Burned: 60 } })).toBe('The map shows 7% of the wind capacity, 40% of the hydropower capacity and 60% of the coal, gas, oil and biomass capacity of the country.');
    expect(plantCover({ cover: { Nuclear: 262 } })).toBe('The listed nuclear stations have more capacity than the national statistics count. Some may be newer than the statistics, idle, damaged or closed.');
  });

  it('tells a cut list from the sums by region', () => {
    const map = { cover: { Burned: 80, Wind: 11 }, known: { Burned: 96, Wind: 60 } };
    expect(plantCover(map)).toBe('The map shows only the largest stations: 11% of the wind capacity of the country.');
    expect(plantCover(map, true)).toBe('The sums count every station that the sources know. The list and the map show only the largest ones of the country. The sources know 60% of the wind capacity of the country.');
    expect(plantCover({ cover: { Hydro: 90 }, known: { Hydro: 99 } })).toBe('The map shows only the largest stations.');
  });
});

describe('Search', () => {
  const list = read<SearchList>('search.json');
  const first = (text: string, group: string) => find(text, list).find(f => f.group === group);

  it('finds places by any of their names, with or without accents', () => {
    expect(first('sao paulo', 'Cities and towns')).toMatchObject({ name: 'São Paulo', cc: 'BR' });
    expect(first('München', 'Cities and towns')).toMatchObject({ name: 'Munich', cc: 'DE' });
    expect(first('deutschland', 'Countries')).toMatchObject({ cc: 'DE' });
    expect(first('uk', 'Countries')).toMatchObject({ cc: 'GB' });
    expect(first('bavaria', 'Regions')).toMatchObject({ cc: 'DE' });
    expect(first('gdp per person', 'Statistics')).toBeDefined();
  });

  it('forgives missing accents, apostrophes, hyphens and full stops', () => {
    const towns = { "l'aquila": 'IT', 'L’Aquila': 'IT', laquila: 'IT', aquila: 'IT', lodz: 'PL', tromso: 'NO', 'port au prince': 'HT', 'nukualofa': 'TO', 'st louis': 'US', 'washington dc': 'US', diyarbakir: 'TR' };
    for (const [text, cc] of Object.entries(towns)) expect(first(text, 'Cities and towns'), text).toMatchObject({ cc });
    expect(first('guinea bissau', 'Countries')).toMatchObject({ cc: 'GW' });
    expect(first('Trentino Alto Adige', 'Regions')).toMatchObject({ cc: 'IT' });
  });

  it('puts the largest of several towns with one name first', () => {
    expect(first('paris', 'Cities and towns')).toMatchObject({ cc: 'FR' });
    expect(first('birmingham', 'Cities and towns')).toMatchObject({ cc: 'GB' });
  });

  it('finds nothing for an empty or a strange text', () => {
    for (const text of ['', '   ', '(((', 'qqqqqq']) expect(find(text, list), text).toEqual([]);
  });
});

describe('The quiet layer around an open country', () => {
  const square = (w: number, s: number, e: number, n: number) => [[w, s], [e, s], [e, n], [w, n], [w, s]];
  const land = (...rings: number[][][]) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'Polygon' as const, coordinates: rings } });
  const size = (ring: number[][]) => Math.abs(ring.slice(1).reduce((sum, [x, y], i) => sum + ring[i][0] * y - x * ring[i][1], 0) / 2);
  const area = (shapes: ReturnType<typeof outside>) => shapes.flatMap(f => f.geometry.coordinates).reduce((sum, [outer, ...holes]) => sum + size(outer) - holes.reduce((a, r) => a + size(r), 0), 0);

  it('covers the land that the detailed windows leave out', () => {
    expect(area(outside([land(square(0, 0, 10, 10))], [[2, 3, 5, 6]]))).toBeCloseTo(91);
    expect(area(outside([land(square(0, 0, 10, 10))], [[2, 3, 5, 6], [4, 5, 8, 7]]))).toBeCloseTo(84);
    expect(area(outside([land(square(0, 0, 10, 10))], [[-5, -5, 20, 20]]))).toBe(0);
    expect(area(outside([land(square(0, 0, 10, 10), square(4, 4, 6, 6))], [[2, 2, 8, 8]]))).toBeCloseTo(64);
  });

  it('knows that a window can reach across the 180° line', () => {
    expect(area(outside([land(square(-180, 0, -170, 10))], [[175, 0, 185, 10]]))).toBeCloseTo(50);
  });

  it('draws no border where the world map ends', () => {
    expect(outlines(land(square(0, 0, 10, 10))).geometry.coordinates).toEqual([square(0, 0, 10, 10)]);
    expect(outlines(land(square(170, 0, 180, 10))).geometry.coordinates).toEqual([[[170, 0], [180, 0]], [[180, 10], [170, 10], [170, 0]]]);
    expect(outlines(land([[-180, -90], [180, -90], [180, -70], [0, -65], [-180, -70], [-180, -90]])).geometry.coordinates).toEqual([[[180, -70], [0, -65], [-180, -70]]]);
  });

  it('closes the outline of a country whose regions touch in one point', () => {
    const arcs = [[[1, 0], [1, 1]], [[1, 1], [0, 1], [0, 0], [1, 0]], [[1, 0], [2, 0], [2, 1], [1, 1]], [[1, 1], [1.5, 2], [0.5, 2], [1, 1]], [[0.2, 0.2], [0.2, 0.4], [0.4, 0.4], [0.4, 0.2], [0.2, 0.2]]];
    const regions = [[[0, 1], [4]], [[2, -1]], [[3]]].map(rings => ({ type: 'Polygon' as const, arcs: rings })); // two squares side by side, one with a hole, and a triangle on their common corner
    const shape = wholeOutline({ type: 'Topology', arcs, objects: {} }, regions);
    for (const ring of shape.geometry.coordinates.flat()) expect(ring[0]).toEqual(ring[ring.length - 1]);
    expect(area([shape as never])).toBeCloseTo(1 + 1 + 0.5 - 0.04);
    expect(shape.geometry.coordinates[0]).toHaveLength(2);
  });
});

describe('Notes about places', () => {
  it('calls an area disputed only when somebody claims it from the holder', () => {
    expect(hatchedKind('Held by China, claimed by India')).toBe('Disputed area');
    expect(hatchedKind('Claimed by neither Egypt nor Sudan')).toBe('Area with a special status');
    expect(hatchedKind('Patrolled by the UN since 1974')).toBe('Area with a special status');
  });

  it('names one town for the local time', () => {
    expect(townOfTime('Brasília', 'America/Sao_Paulo')).toBe('Brasília');
    expect(townOfTime('East Jerusalem / Ramallah (admin.)', 'Asia/Hebron')).toBe('Ramallah');
    expect(townOfTime('Plymouth (de jure) / Brades (de facto)', 'America/Montserrat')).toBe('Brades');
    expect(townOfTime('None (McMurdo Station is largest hub)', 'Antarctica/McMurdo')).toBe('McMurdo');
  });
});
