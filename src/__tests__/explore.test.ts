import { describe, expect, it, vi } from 'vitest';
import { ALL_COUNTRIES, loadDossier } from '../data/countries';
import { discoveries, journeys, languageJourneys, randomDiscoveryIndex, readVisits, stampDate } from '../data/explore';

describe('Passport', () => {
  it('retains legacy visits without inventing a date', () => {
    expect(readVisits('["jp", "JP", null, "ZZ", "BR"]').map(v => [v.country.iso2, v.date]))
      .toEqual([['JP', undefined], ['BR', undefined]]);
  });

  it('keeps the date of a local visit across time zones', () => {
    const visits = readVisits('[{"code":"MA","date":"2026-12-11"},{"code":"IS","date":"unknown"}]');
    expect(stampDate(visits[0].date)).toBe('11 DEC 2026');
    expect(stampDate(visits[1].date)).toBeUndefined();
  });

  it('ignores corrupt or missing saved state', () => {
    for (const raw of [null, 'not JSON', '{}', '[null, 1234]']) expect(readVisits(raw)).toEqual([]);
  });
});

describe('Atlas routes', () => {
  it('can start at either end of the full atlas', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.999999);
    try {
      expect([randomDiscoveryIndex(), randomDiscoveryIndex()]).toEqual([0, ALL_COUNTRIES.length - 1]);
    } finally {
      random.mockRestore();
    }
  });

  it('resolves every discovery and journey to distinct places within its list', () => {
    expect(discoveries).toHaveLength(ALL_COUNTRIES.length);
    expect(journeys).toHaveLength(6);
    for (const places of [discoveries.map(d => d.country), ...journeys.map(j => j.stops)]) {
      expect(places.length).toBeGreaterThan(1);
      expect(new Set(places.map(c => c.iso2)).size).toBe(places.length);
    }
  });

  it('uses stops that match the theme', async () => {
    expect(journeys.find(j => j.section === 'song')?.stops).toHaveLength(10);
    const coffee = journeys.find(j => j.title === 'Coffee cultures')!;
    for (const place of coffee.stops) {
      const page = await loadDossier(place);
      expect(page.insiderKnowledge + page.curiousFact).toMatch(/coffee/i);
    }
    const portuguese = journeys.find(j => j.title.includes('Portuguese'))!;
    for (const place of portuguese.stops) expect(place.officialLanguages).toContain('Portuguese');
  });

  it('builds a short west-to-east route for each widely shared language', () => {
    expect(languageJourneys.map(route => route.title)).toContain('Connected by Arabic');
    expect(languageJourneys.some(route => route.title.includes('Portuguese'))).toBe(false);
    for (const route of languageJourneys) {
      const language = route.title.replace('Connected by ', '');
      expect(route.stops.length).toBeGreaterThanOrEqual(4);
      expect(route.stops.length).toBeLessThanOrEqual(8);
      expect(new Set(route.stops).size).toBe(route.stops.length);
      for (const [i, place] of route.stops.entries()) {
        expect(place.officialLanguages).toContain(language);
        if (i) expect(place.lng).toBeGreaterThanOrEqual(route.stops[i - 1].lng);
      }
    }
  });
});
