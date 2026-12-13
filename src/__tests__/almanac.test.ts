import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { carry, separation, toVector } from '../components/ghost';
import { sizeNote } from '../components/Explorer';
import { visaRule } from '../components/Almanac';
import { flagUrl } from '../components/Flag';
import { codes, localDate, nextHoliday, type Almanac, type Holidays, type Visas } from '../data/almanac';
import almanac from '../data/almanac.json';
import holidays from '../data/holidays.json';
import visas from '../data/visas.json';
import { ALL_COUNTRIES, filterCountries, getCountryByIso2 } from '../data/countries';
import { dailyRound, readDaily, scoreDaily } from '../data/daily';
import { isDaytime, subsolarPoint } from '../data/sun';
import { buildPlaces } from '../../scripts/build-places.mjs';

const facts = almanac as unknown as Record<string, Almanac>;
const place = (code: string) => getCountryByIso2(code)!;

describe('Places index', () => {
  it('matches the region files', async () => {
    expect(JSON.parse(await buildPlaces()), 'Run `bun run build:places`').toEqual(ALL_COUNTRIES);
  });

  it('marks the places that the map draws as a dot, which have no outline to compare', () => {
    expect(place('GI').noOutline).toBe(true);
    expect(place('JP').noOutline).toBeUndefined();
  });

  it('finds places by their other names', () => {
    const first = (query: string) => filterCountries(query, 'All').map(c => c.iso2);
    expect(first('USA')).toContain('US');
    expect(first('holland')).toContain('NL');
    expect(first('uk')).toContain('GB');
    expect(first('burma')).toEqual(['MM']);
  });

  it('has an SVG flag for every place', () => {
    for (const { iso2 } of ALL_COUNTRIES) expect(flagUrl(iso2), iso2).toBeTruthy();
  });
});

describe('Sun', () => {
  it('finds the overhead point at the solstices and the equinox', () => {
    const june = subsolarPoint(new Date('2026-06-21T12:00:00Z'));
    expect(june.lat).toBeCloseTo(23.44, 1);
    expect(Math.abs(june.lng)).toBeLessThan(1);
    expect(subsolarPoint(new Date('2026-12-21T20:50:00Z')).lat).toBeCloseTo(-23.44, 1);
    expect(Math.abs(subsolarPoint(new Date('2026-03-20T14:46:00Z')).lat)).toBeLessThan(.1);
    expect(Math.abs(subsolarPoint(new Date('2026-06-21T00:00:00Z')).lng)).toBeGreaterThan(179);
  });

  it('tells day from night', () => {
    const noonUtc = new Date('2026-12-12T12:00:00Z');
    expect(isDaytime(51.5, 0, noonUtc)).toBe(true);
    expect(isDaytime(35.7, 139.7, noonUtc)).toBe(false);
    expect(isDaytime(78, 15, noonUtc)).toBe(false); // Polar night in Svalbard.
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

  it('keeps figures and heritage sites in a plausible range', () => {
    expect(facts.JP.pop).toBeGreaterThan(1e8);
    expect(facts.RU.area).toBeGreaterThan(facts.CA.area!);
    for (const [code, entry] of Object.entries(facts)) {
      expect(getCountryByIso2(code), code).toBeDefined();
      for (const [id, name, lat, lng] of entry.sites ?? []) {
        expect(id > 0 && name.length > 0 && Math.abs(lat) <= 90 && Math.abs(lng) <= 180, `${code} ${id}`).toBe(true);
      }
    }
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

describe('Size comparison', () => {
  it('carries a shape to another place and keeps north up', () => {
    const from = { lat: 36, lng: 138 };
    const to = { lat: -15, lng: -50 };
    const turn = carry(from, to);
    expect(toVector(from).applyQuaternion(turn).distanceTo(toVector(to))).toBeLessThan(1e-9);
    const north = toVector({ lat: 37, lng: 138 }).applyQuaternion(turn);
    expect(north.distanceTo(toVector({ lat: -14, lng: -50 }))).toBeLessThan(1e-9);
    expect(turn).toBeInstanceOf(THREE.Quaternion);
    expect(separation(from, { lat: 36, lng: 139 })).toBeCloseTo(Math.cos(36 * Math.PI / 180), 1);
  });

  it('states the ratio in plain words', () => {
    expect(sizeNote(place('RU'), place('FR'), facts)).toMatch(/^Russia is 2\d times the size of France/);
    expect(sizeNote(place('FR'), place('RU'), facts)).toMatch(/^France fits into Russia .* 2\d times\.$/);
    expect(sizeNote(place('FR'), undefined, facts)).toContain('Drag the gold outline');
  });
});

describe('Daily challenge', () => {
  it('asks everyone the same fair question on a date', () => {
    for (const date of ['2026-12-12', '2026-12-13', '2027-02-28']) {
      const round = dailyRound(date);
      expect(dailyRound(date)).toEqual(round);
      expect(round.options).toHaveLength(4);
      expect(round.options).toContain(round.answer);
      expect(new Set(round.options.map(option => option.hello.native)).size).toBe(4);
    }
    expect(dailyRound('2026-12-12').answer).not.toBe(dailyRound('2026-12-13').answer);
  });

  it('continues a streak only from the day before', () => {
    const right = (date: string) => dailyRound(date).answer.iso2;
    const wrong = (date: string) => dailyRound(date).options.find(o => o.iso2 !== right(date))!.iso2;
    const first = scoreDaily(undefined, '2026-12-12', right('2026-12-12'));
    expect(first).toMatchObject({ streak: 1, best: 1 });
    const second = scoreDaily(first, '2026-12-13', right('2026-12-13'));
    expect(second).toMatchObject({ streak: 2, best: 2 });
    expect(scoreDaily(second, '2026-12-15', right('2026-12-15'))).toMatchObject({ streak: 1, best: 2 });
    expect(scoreDaily(second, '2026-12-14', wrong('2026-12-14'))).toMatchObject({ streak: 0, best: 2 });
    expect(readDaily(JSON.stringify(second))).toEqual(second);
    expect(readDaily('{"date":5}')).toBeUndefined();
    expect(readDaily('not json')).toBeUndefined();
  });
});
