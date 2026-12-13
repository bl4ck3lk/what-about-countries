import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { FeatureCollection, Geometry } from 'geojson';
import {
  ALL_COUNTRIES,
  COUNTRY_BY_ISO2,
  filterCountries,
  getCountryByIso2,
  loadDossier,
  getNearbyCountries,
  getRandomCountry,
  isTerritory,
} from '../data/countries';

describe('Country dataset integrity', () => {
  it('contains at least 245 unique countries with 1:1 map alignment', () => {
    expect(ALL_COUNTRIES.length).toBeGreaterThanOrEqual(245);
    expect(COUNTRY_BY_ISO2.size).toBe(ALL_COUNTRIES.length);
  });

  it('resolves sovereign states via getCountryByIso2 (JP, BR, MA, IS)', async () => {
    const sovereignCodes = ['JP', 'BR', 'MA', 'IS'] as const;
    for (const code of sovereignCodes) {
      const country = getCountryByIso2(code);
      expect(country, `Expected sovereign state ${code} to exist`).toBeDefined();
      expect(country!.iso2).toBe(code);
      expect(country!.sovereignty.toLowerCase()).toBe('sovereign state');
      const page = await loadDossier(country!);
      expect(page.phrases.length).toBeGreaterThanOrEqual(2);
      expect(page.phrases[0]).toMatchObject(country!.hello);
      expect(page.culture.movie.title.length).toBeGreaterThan(0);
      expect(page.culture.book.title.length).toBeGreaterThan(0);
      expect(page.culture.song.title.length).toBeGreaterThan(0);
    }

    // Case-insensitive lookup and nullish safety
    expect(getCountryByIso2('jp')?.iso2).toBe('JP');
    expect(getCountryByIso2(null)).toBeUndefined();
    expect(getCountryByIso2(undefined)).toBeUndefined();
    expect(getCountryByIso2('ZZ')).toBeUndefined();
  });

  it('resolves microstates via getCountryByIso2 (VA, MC, TV, SG)', () => {
    const microstateCodes = ['VA', 'MC', 'TV', 'SG'] as const;
    for (const code of microstateCodes) {
      const country = getCountryByIso2(code);
      expect(country, `Expected microstate ${code} to exist`).toBeDefined();
      expect(country!.iso2).toBe(code);
      expect(country!.isMicrostate).toBe(true);
      expect(country!.zoomAltitude).toBeLessThanOrEqual(1.2);
    }
  });

  it('resolves territories via getCountryByIso2 (GL, HK, PF, GI, AQ)', async () => {
    const territoryCodes = ['GL', 'HK', 'PF', 'GI', 'AQ'] as const;
    for (const code of territoryCodes) {
      const country = getCountryByIso2(code);
      expect(country, `Expected territory ${code} to exist`).toBeDefined();
      expect(country!.iso2).toBe(code);
      expect(isTerritory(country!)).toBe(true);
      expect((await loadDossier(country!)).phrases.length).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('filterCountries', () => {
  it('returns all countries when query is empty and region is All', () => {
    const results = filterCountries('', 'All');
    expect(results.length).toBe(ALL_COUNTRIES.length);
  });

  it('filters by name', () => {
    const results = filterCountries('Japan', 'All');
    expect(results.some((c) => c.iso2 === 'JP')).toBe(true);
  });

  it('filters by nativeName', () => {
    const japan = getCountryByIso2('JP')!;
    const results = filterCountries(japan.nativeName, 'All');
    expect(results.some((c) => c.iso2 === 'JP')).toBe(true);
  });

  it('filters by capital', () => {
    const results = filterCountries('Reykjav', 'All');
    expect(results.some((c) => c.iso2 === 'IS')).toBe(true);
  });

  it('filters by official language', () => {
    const results = filterCountries('Portuguese', 'All');
    expect(results.some((c) => c.iso2 === 'BR')).toBe(true);
    expect(results.some((c) => c.iso2 === 'PT')).toBe(true);
  });

  it('filters by exact ISO2 code (case-insensitive)', () => {
    const results = filterCountries('ma', 'All');
    expect(results.some((c) => c.iso2 === 'MA')).toBe(true);
  });

  it('filters by RegionFilter "Africa"', () => {
    const results = filterCountries('', 'Africa');
    expect(results.length).toBeGreaterThanOrEqual(50);
    expect(results.every((c) => c.region === 'Africa')).toBe(true);
    expect(results.some((c) => c.iso2 === 'MA')).toBe(true);
  });

  it('filters by RegionFilter "Territories"', () => {
    const results = filterCountries('', 'Territories');
    expect(results.length).toBeGreaterThanOrEqual(40);
    expect(results.every((c) => isTerritory(c))).toBe(true);
    expect(results.some((c) => c.iso2 === 'GL')).toBe(true);
    expect(results.some((c) => c.iso2 === 'HK')).toBe(true);
    expect(results.some((c) => c.iso2 === 'JP')).toBe(false);
  });
});

describe('getRandomCountry', () => {
  it('prefers unvisited countries and avoids currentIso2', () => {
    const target = ALL_COUNTRIES[0];
    const current = ALL_COUNTRIES[1];
    const explored = new Set(
      ALL_COUNTRIES.filter((c) => c.iso2 !== target.iso2).map((c) => c.iso2)
    );

    const pick = getRandomCountry(explored, current.iso2);
    expect(pick?.iso2).toBe(target.iso2);
  });

  it('avoids currentIso2 even when all countries are explored', () => {
    const explored = new Set(ALL_COUNTRIES.map((c) => c.iso2));
    const currentIso2 = 'JP';

    for (let i = 0; i < 20; i++) {
      const pick = getRandomCountry(explored, currentIso2);
      expect(pick).toBeDefined();
      expect(pick!.iso2).not.toBe(currentIso2);
    }
  });
});

describe('getNearbyCountries', () => {
  it('returns valid resolved CountryDossier objects for bordered and island nations', () => {
    const samples = ['JP', 'BR', 'MA', 'IS', 'SG', 'AQ'] as const;
    for (const code of samples) {
      const country = getCountryByIso2(code)!;
      const nearby = getNearbyCountries(country, 5);
      expect(nearby.length).toBeGreaterThan(0);
      expect(nearby.length).toBeLessThanOrEqual(5);
      for (const n of nearby) {
        expect(n.iso2).not.toBe(country.iso2);
        expect(getCountryByIso2(n.iso2)).toBeDefined();
      }
    }
  });
});

describe('TopoJSON reconciliation', () => {
  it('resolves every polygon in public/data/world-50m.topo.json via getCountryByIso2', () => {
    const topoPath = path.resolve(process.cwd(), 'public', 'data', 'world-50m.topo.json');
    const raw = fs.readFileSync(topoPath, 'utf8');
    const topo = JSON.parse(raw) as Topology<{
      countries: GeometryCollection<{ iso2?: string; name?: string }>;
    }>;
    const fc = feature(topo, topo.objects.countries) as FeatureCollection<
      Geometry,
      { iso2?: string; name?: string }
    >;

    expect(fc.features.length).toBeGreaterThan(200);

    const unresolved: string[] = [];
    for (const feat of fc.features) {
      const iso2 = feat.properties?.iso2;
      const resolved = getCountryByIso2(iso2);
      if (!resolved) {
        unresolved.push(`${iso2 ?? 'MISSING'} (${feat.properties?.name ?? 'Unknown'})`);
      }
    }

    expect(unresolved).toEqual([]);
  });
});
