import { describe, expect, it } from 'vitest';
import { frame } from '../components/globeFrame';
import { getCountryByIso2 } from '../data/countries';

const russia = getCountryByIso2('RU')!;
const monaco = getCountryByIso2('MC')!;

describe('Country reading view', () => {
  it.each([
    [1590, 1468, 894],
    [1440, 900, 790],
    [1100, 768, 600],
    [760, 1024, 304],
  ])('fits a smaller globe beside the panel at %d × %d', (width, height, panelLeft) => {
    const overview = frame(width, height, null, russia, 'half', width, false);
    const { pov, offset } = frame(width, height, russia, null, 'half', panelLeft, false);
    const radius = height / (2 * Math.tan(25 * Math.PI / 180) * Math.sqrt((1 + pov.altitude) ** 2 - 1));
    expect(pov.altitude).toBeGreaterThan(overview.pov.altitude);
    expect(width / 2 + offset[0]).toBeCloseTo(panelLeft / 2);
    expect(radius).toBeLessThan(panelLeft / 2);
    expect(radius + Math.abs(offset[1])).toBeLessThan(height / 2);
    expect(pov).toMatchObject({ lat: russia.lat, lng: russia.lng });
    expect(frame(width, height, monaco, null, 'half', panelLeft, false).pov.altitude).toBe(pov.altitude);
  });

  it('makes room for journey controls and restores the overview when the panel closes', () => {
    const reading = frame(1440, 900, russia, null, 'half', 790, false);
    const journey = frame(1440, 900, russia, null, 'half', 790, true);
    expect(journey.offset[1]).toBeLessThan(reading.offset[1]);
    expect(frame(1440, 900, null, null, 'half', 790, false).offset).toEqual([155, 0]);
  });

  it.each([[1440, 900], [390, 844]])('keeps the current direction after dismissal at %d × %d', (width, height) => {
    const { pov } = frame(width, height, null, null, 'half', width, false);
    expect(pov).not.toHaveProperty('lat');
    expect(pov).not.toHaveProperty('lng');
    expect(pov.altitude).toBeGreaterThan(0);
  });

  it('still follows the bottom sheet on a phone', () => {
    const half = frame(390, 844, monaco, null, 'half', 0, false);
    const collapsed = frame(390, 844, monaco, null, 'collapsed', 0, false);
    expect(half.offset[0]).toBe(0);
    expect(half.offset[1]).toBeLessThan(collapsed.offset[1]);
    expect(half.pov.altitude).toBeLessThan(frame(390, 844, russia, null, 'half', 0, false).pov.altitude);
  });
});
