import { describe, expect, it } from 'vitest';
import { flagUrl } from '../components/Flag';
import { codes, localDate, nextHoliday, visaRule, type Almanac, type Holidays, type Visas } from '../data/almanac';
import almanac from '../data/almanac.json';
import holidays from '../data/holidays.json';
import visas from '../data/visas.json';
import { ALL_COUNTRIES, getCountryByIso2 } from '../data/countries';
import { buildPlaces } from '../../scripts/build-places.mjs';

const facts = almanac as unknown as Record<string, Almanac>;
const place = (code: string) => getCountryByIso2(code)!;

describe('Places index', () => {
  it('matches the region files', async () => {
    expect(JSON.parse(await buildPlaces()), 'Run `bun run build:places`').toEqual(ALL_COUNTRIES);
  });

  it('has an SVG flag for every place', () => {
    for (const { iso2 } of ALL_COUNTRIES) expect(flagUrl(iso2), iso2).toBeTruthy();
  });
});

describe('Baked reference data', () => {
  it('gives every place a time zone that this runtime knows', () => {
    for (const { iso2 } of ALL_COUNTRIES) {
      expect(() => localDate(facts[iso2].tz!, new Date()), iso2).not.toThrow();
    }
    expect(facts.AU.tz).toBe('Australia/Sydney');
    expect(localDate('Pacific/Auckland', new Date('2026-12-12T12:00:00Z'))).toBe('2026-12-13');
  });

  it('keeps figures in a plausible range', () => {
    expect(facts.JP.pop).toBeGreaterThan(1e8);
    expect(facts.RU.area).toBeGreaterThan(facts.CA.area!);
    for (const code of Object.keys(facts)) expect(getCountryByIso2(code), code).toBeDefined();
  });

  it('finds the holiday of today, or else the next one', () => {
    const japan = (holidays as Holidays).JP;
    expect(nextHoliday(japan, '2027-01-01')).toMatchObject({ today: true, name: "New Year's Day" });
    expect(nextHoliday(japan, '2026-12-12')).toMatchObject({ today: false, date: '2027-01-01' });
    expect(nextHoliday(undefined, '2026-12-12')).toBeUndefined();
    expect(nextHoliday(japan, '2099-01-01')).toBeUndefined();
  });

  it('reads the visa rule for a passport and a destination', () => {
    const rules = visas as unknown as Visas;
    const japan = rules.passports.JP;
    expect(codes(japan[0]).has('FR')).toBe(true);
    expect(codes(japan[0]).has('JP')).toBe(false);
    expect(visaRule(rules, place('JP'), place('FR'))).toBe('no visa is needed');
    expect(visaRule(rules, place('AF'), place('FR'))).toBe('a visa is needed before travel');
    expect(visaRule(rules, place('JP'), place('JP'))).toBeUndefined();
    expect(visaRule(rules, undefined, place('FR'))).toBeUndefined();
    // The data set has no rules for most territories. Say nothing about them.
    expect(visaRule(rules, place('JP'), place('GL'))).toBeUndefined();
  });
});
