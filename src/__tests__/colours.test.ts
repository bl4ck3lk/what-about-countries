import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GOOD_GROUPS, type GoodGroup } from '../atlas/data';
import { DENSITY, FUELS, HERITAGE, NIGHT, RAIN, RAMPS, RELATIVE, SERIES, WARMTH, goodColour, inkOf, toneOf } from '../atlas/scales';
import { ALL_COUNTRIES } from '../data/countries';

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');
const sheet = read('src/colours.css'), half = sheet.indexOf('@media screen');
const variables = (css: string) => new Map([...css.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(m => [m[1], m[2]]));
const light = variables(sheet.slice(0, half)), dark = variables(sheet.slice(half));
const rgb = (hex: string) => (hex.length === 4 ? [...hex.slice(1)].map(d => d + d) : hex.slice(1).match(/../g)!).map(d => parseInt(d, 16));
const name = (colour: string) => colour.slice(4, -1);

describe('The colour sheet', () => {
  it('gives each name a light and a dark colour', () => {
    expect(light.size).toBeGreaterThan(100);
    expect([...dark.keys()].sort()).toEqual([...light.keys()].sort());
  });

  it('has every name that the code uses', () => {
    const files = (fs.readdirSync('src', { recursive: true }) as string[]).filter(f => /\.(css|tsx?)$/.test(f) && !f.includes('__tests__')).map(f => read(`src/${f}`));
    const defined = new Set(files.flatMap(text => [...text.matchAll(/(--[\w-]+)'?:/g)].map(m => m[1])));
    const regions = [...new Set(ALL_COUNTRIES.map(c => c.region))];
    const used = [
      ...files.flatMap(text => [...text.matchAll(/var\((--[\w-]+)[),]/g)].map(m => m[1])),
      ...[...Object.values(RAMPS), DENSITY.colours, RAIN.colours, WARMTH.colours, RELATIVE.colours, SERIES, HERITAGE.map(h => h[1]), FUELS.map(f => f[1]), (Object.keys(GOOD_GROUPS) as GoodGroup[]).map(goodColour), regions.map(inkOf), regions.map(toneOf)].flat().map(name),
    ];
    expect(used.length).toBeGreaterThan(300);
    expect([...new Set(used)].filter(n => !defined.has(n))).toEqual([]);
  });

  it('keeps text readable on both pages', () => {
    const bright = (hex: string) => rgb(hex).map(v => v / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
    const contrast = (a: string, b: string) => { const [x, y] = [bright(a), bright(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    for (const page of [light, dark]) {
      const pairs = ['--ink', '--soft', '--accent'].flatMap(text => [[text, '--paper'], [text, '--tint']]).concat([['--accent', '--accent-tint'], ['--tip-ink', '--tip'], ['--tip-soft', '--tip'], ['--ink', '--purple-2'], ['--paper', '--purple-6']]);
      for (const [text, back] of pairs) expect(contrast(page.get(text)!, page.get(back)!), `${text} on ${back}, ${page === light ? 'light' : 'dark'}`).toBeGreaterThanOrEqual(4.5);
      for (const [mark, colour] of page) if (/^--(good|heritage|plane|anchor|towns)/.test(mark)) expect(contrast('#ffffff', colour), `white on ${mark}`).toBeGreaterThanOrEqual(3.5);
    }
  });

  it('has the limits and colours that the data step paints into the pictures', () => {
    const step = read('scripts/atlas/layers.py');
    for (const [scale, { limits, colours }] of Object.entries({ DENSITY, RAIN, WARMTH })) {
      const [, from, painted] = step.match(new RegExp(`^${scale} = \\((\\[.*?\\]), (\\[.*?\\])\\)`, 'm'))!;
      expect(limits, scale).toEqual(JSON.parse(from));
      expect(colours.map(c => light.get(name(c))), scale).toEqual((JSON.parse(painted) as string[]).map(c => `#${c}`));
    }
  });

  it('has the dark scales that the map makes from its light pictures', () => {
    // The formula of MapLibre's raster layer
    const { 'raster-hue-rotate': turn, 'raster-saturation': more, 'raster-brightness-min': low, 'raster-brightness-max': high } = NIGHT;
    const s = Math.sin(turn * Math.PI / 180), c = Math.cos(turn * Math.PI / 180), root = Math.sqrt(3);
    const [x, y, z] = [(2 * c + 1) / 3, (-root * s - c + 1) / 3, (root * s - c + 1) / 3];
    const night = (hex: string) => {
      const [r, g, b] = rgb(hex).map(v => v / 255), middle = (r + g + b) / 3, factor = 1 - 1 / (1.001 - more);
      return [r * x + g * y + b * z, r * z + g * x + b * y, r * y + g * z + b * x].map(v => v + (middle - v) * factor).map(v => Math.round(255 * Math.min(1, Math.max(0, low + (high - low) * v))));
    };
    for (const colour of [...DENSITY.colours, ...RAIN.colours, ...WARMTH.colours].map(name)) {
      const made = night(light.get(colour)!), listed = rgb(dark.get(colour)!);
      expect(Math.max(...made.map((v, i) => Math.abs(v - listed[i]))), `${colour}: the map shows ${made}, the key ${listed}`).toBeLessThanOrEqual(1);
    }
  });
});

describe('Light or dark', () => {
  let kept: Map<string, string>, system: boolean, page: { theme?: string };
  /** The module as a newly opened page has it, after the script in the head of the page */
  const visit = async (stored?: string) => {
    if (stored) kept.set('wac_theme', stored); else kept.delete('wac_theme');
    delete page.theme;
    new Function(read('index.html').match(/<script>([\s\S]+?)<\/script>/)![1])();
    vi.resetModules();
    return import('../atlas/theme');
  };
  beforeEach(() => {
    kept = new Map(); system = false; page = {};
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) });
    vi.stubGlobal('document', { documentElement: { dataset: page }, querySelector: () => ({ set content(colour: string) { expect(colour).toBe(dark.get('--paper')); }, setAttribute: () => {} }) });
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(prefers-color-scheme: dark)' && system }));
    vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: (n: string) => ` ${(page.theme === 'dark' ? dark : light).get(n)}` }));
    return () => { vi.unstubAllGlobals(); };
  });

  it('follows the system until the reader chooses, from the first paint on', async () => {
    for (const [setting, stored, expected] of [[false, undefined, false], [true, undefined, true], [false, 'dark', true], [true, 'light', false], [true, 'blue', true]] as const) {
      system = setting;
      expect((await visit(stored)).isDark(), `${setting} ${stored}`).toBe(expected);
    }
  });

  it('keeps a choice only while it differs from the system', async () => {
    const { isDark, switchTheme } = await visit();
    switchTheme(); expect([isDark(), kept.get('wac_theme')]).toEqual([true, 'dark']);
    switchTheme(); expect([isDark(), kept.has('wac_theme')]).toEqual([false, false]);
  });

  it('works in a browser that refuses to store', async () => {
    const refuse = () => { throw new Error('refused'); };
    vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse, removeItem: refuse });
    const { isDark, switchTheme } = await visit();
    switchTheme(); expect(isDark()).toBe(true);
    switchTheme(); expect(isDark()).toBe(false);
  });

  it('gives the map the present colours', async () => {
    const { real, switchTheme } = await visit(), paint = ['match', ['get', 'fuel'], 'Coal', 'var(--fuel-coal)', 'var(--fuel-other)'];
    expect(real(paint)).toEqual(['match', ['get', 'fuel'], 'Coal', light.get('--fuel-coal'), light.get('--fuel-other')]);
    switchTheme();
    expect(real(paint)).toEqual(['match', ['get', 'fuel'], 'Coal', dark.get('--fuel-coal'), dark.get('--fuel-other')]);
  });
});
