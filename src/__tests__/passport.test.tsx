import fs from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadOutlines, type Outlines } from '../atlas/data';
import { readStamps } from '../atlas/passport';
import { Stamp, ringWords, silhouette } from '../components/Stamp';
import { ALL_COUNTRIES, COUNTRY_BY_ISO2 } from '../data/countries';

const file = fs.readFileSync(path.join(process.cwd(), 'public/data/world-50m.topo.json'), 'utf8'), world = JSON.parse(file) as Outlines;
const place = (cc: string) => COUNTRY_BY_ISO2.get(cc)!;

describe('Stored stamps', () => {
  it('reads the lists that earlier versions of the site wrote', () => {
    expect(readStamps('[{"code":"JP","date":"2026-12-11"},{"code":"BR"}]')).toEqual([{ cc: 'JP', date: '2026-12-11' }, { cc: 'BR', date: undefined }]);
    expect(readStamps('["br","JP","BR"]')).toEqual([{ cc: 'BR', date: undefined }, { cc: 'JP', date: undefined }]);
  });

  it('leaves out what it cannot read', () => {
    for (const raw of [null, '', '{', 'null', '5', '{"code":"BR"}', '[null,5,{},[],{"code":7},"XX","constructor"]']) expect(readStamps(raw), String(raw)).toEqual([]);
    expect(readStamps('[{"code":"BR","date":"2026-13-45"},{"code":"JP","date":"<b>"},{"code":"FR","date":20261211}]').map(s => s.date)).toEqual([undefined, undefined, undefined]);
  });
});

describe('The passport of a browser', () => {
  let kept: Map<string, string>;
  /** The module as a newly opened page has it */
  const visit = async () => { vi.resetModules(); return import('../atlas/passport'); };
  const list = () => (JSON.parse(kept.get('wac_passport') ?? '[]') as { code: string; date?: string }[]).map(s => s.code);
  beforeEach(() => {
    kept = new Map();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) });
  });

  it('stamps a country once, on the day of the first look', async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 11, 23, 30) });
    (await visit()).stamp('BR');
    vi.setSystemTime(new Date(2026, 11, 12, 0, 30));
    const page = await visit(); page.stamp('JP'); page.stamp('BR');
    vi.useRealTimers();
    expect(JSON.parse(kept.get('wac_passport')!)).toEqual([{ code: 'JP', date: '2026-12-12' }, { code: 'BR', date: '2026-12-11' }]);
    expect([...page.wet]).toEqual(['JP']);
  });

  it('keeps the stamps of the first site and of another tab', async () => {
    kept.set('wac_explored_iso2s', '["PE"]');
    const [here, there] = [await visit(), await visit()];
    here.stamp('BR'); there.stamp('JP'); here.stamp('FR');
    expect([list(), kept.has('wac_explored_iso2s')]).toEqual([['FR', 'JP', 'BR', 'PE'], false]);
  });

  it('leaves nothing behind when the reader clears it', async () => {
    kept.set('wac_explored_iso2s', '["PE"]');
    const page = await visit(); page.stamp('BR'); page.clearStamps();
    expect([...kept]).toEqual([]);
  });

  it('keeps the stamps of a visit when the browser has no room for them', async () => {
    kept.set('wac_passport', '[{"code":"PE"}]');
    const { setItem } = localStorage, page = await visit();
    localStorage.setItem = () => { throw new Error('full'); };
    page.stamp('BR'); page.stamp('JP');
    expect([list(), [...page.wet]]).toEqual([['PE'], ['BR', 'JP']]);
    localStorage.setItem = setItem;
    page.stamp('FR');
    expect(list()).toEqual(['FR', 'JP', 'BR', 'PE']);
  });

  it('works in a browser that keeps nothing', async () => {
    const blocked = () => { throw new Error('blocked'); };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked, removeItem: blocked });
    const page = await visit();
    expect(() => { page.stamp('BR'); page.stamp('JP'); page.clearStamps(); }).not.toThrow();
  });
});

describe('Stamps', () => {
  it('finds words for the ring of every place', () => {
    expect([ringWords(place('BR')), ringWords(place('CD')), ringWords(place('PS')), ringWords(place('SG')), ringWords(place('TK'))])
      .toEqual([['Brazil', 'Brasília'], ['Democratic Republic', 'of the Congo'], ['Palestine', 'East Jerusalem'], ['Singapore', ''], ['Tokelau', '']]);
    for (const c of ALL_COUNTRIES) {
      const [top, bottom] = ringWords(c);
      expect([top, `${top} ${bottom}`], c.name).toContain(c.name);
      expect(Math.max(top.length, bottom.length), c.name).toBeLessThanOrEqual(26);
      expect(bottom, c.name).not.toMatch(/none|[()/]/i);
    }
  });

  it('draws the shape of every country inside its box', () => {
    const letters = ALL_COUNTRIES.filter(c => {
      const shape = silhouette(world, c, 54, 37), numbers = shape?.match(/-?[\d.]+|[a-z]+/gi)?.filter(n => !/^[MLZ]+$/.test(n)).map(Number) ?? [];
      expect(numbers.every((n, i) => n >= 0 && n <= (i % 2 ? 37 : 54)), c.name).toBe(true);
      return !shape;
    }).map(c => c.iso2);
    // Places without an outline in the world map, and groups of islands that would be dust
    expect(letters.sort().join(' ')).toBe('BQ BV CC CX FM GF GI GP KI MH MP MQ MV PF RE SH SJ TK TO TV UM VA WF YT');
  });

  it('shows the shape, or the code of the country, and the date', async () => {
    vi.stubGlobal('fetch', async () => new Response(file)); await loadOutlines('50m');
    const brazil = renderToStaticMarkup(<Stamp place={place('BR')} date="2026-09-05" />), tokelau = renderToStaticMarkup(<Stamp place={place('TK')} />);
    expect([brazil.includes('stamp-shape'), brazil.includes('>05 Sep 2026<'), brazil.includes('>BR<')]).toEqual([true, true, false]);
    expect([tokelau.includes('stamp-shape'), /\d{4}</.test(tokelau), tokelau.includes('>TK<')]).toEqual([false, false, true]);
  });
});
