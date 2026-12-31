import fs from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { loadPlace } from '../atlas/data';
import { prepare } from '../atlas/page';
import { townSlugs, type Route } from '../atlas/route';
import { loadHolidays } from '../data/almanac';
import { ALL_COUNTRIES } from '../data/countries';
import { draw, pages } from '../prerender';

// The app gets its files from the server. Here they come from the disk.
const server = vi.fn(async (name: string) => new Response(fs.readFileSync(path.join(process.cwd(), 'public', name))));
vi.stubGlobal('fetch', server);

/** Text that only a gap in the data or a slip in the code can produce */
const BROKEN = /undefined|NaN|Infinity|\[object|\bnull\b|−0(?![.\d])|\(\)|, ,|,,|(?<!\.)\.\.(?!\.)| ;|\s,|\u00010 t\u0001/;
let gaps: string[] = [];
beforeEach(() => { gaps = []; });
function check(html: string, where: string) {
  const text = html.replace(/<(style|script)[\s\S]*?<\/\1>/g, '').replace(/<meta name="description" content="([^"]*)"/g, '$1<').replace(/<[^>]+>/g, '\u0001').replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  const found = BROKEN.exec(text) ?? /<h[123][^>]*><\/h[123]>/.exec(html);
  if (found) gaps.push(`${where}: …${found.input.slice(Math.max(0, found.index - 60), found.index + 40).replace(/\u0001+/g, '|')}…`);
}

describe('Pages', () => {
  it('stops the build when a page would lack its figures', async () => {
    server.mockRejectedValueOnce(new Error('offline')); // the profile
    await expect(draw({ cc: 'FR', subject: 'overview' })).rejects.toThrow('/france: the page has no figures');
    expect((await draw({ cc: 'FR', subject: 'overview' })).body).toContain('Paris');
  });

  it('draws every published page without a gap in the text', async () => {
    let count = 0;
    for await (const page of pages()) { check(page.head + page.body, page.path); count++; }
    expect(gaps).toEqual([]);
    expect(count).toBeGreaterThan(6000);
  }, 240_000);

  it('draws the main cities, the local time and the holidays', async () => {
    await loadHolidays();
    const live = async (route: Route) => { await prepare(route); return renderToStaticMarkup(<App route={route} />); };
    for (const { iso2: cc } of ALL_COUNTRIES) {
      check(await live({ cc, subject: 'overview' }), `${cc} overview`);
      check(await live({ cc, subject: 'culture' }), `${cc} culture`);
      for (const city of townSlugs((await loadPlace(cc)).towns ?? []).slice(0, 12)) check(await live({ cc, subject: 'energy', city }), `${cc} town ${city}`);
    }
    expect(gaps).toEqual([]);
    expect(await live({ cc: 'FR', subject: 'overview' })).toMatch(/\d\d:\d\d/);
  }, 240_000);

  it('describes a page for search engines', async () => {
    const region = await draw({ cc: 'BR', subject: 'overview', region: 'para' });
    expect(region.title).toBe('Pará, Brazil: people, income, farming and mines | What About Countries');
    expect(region.head).toContain('<link rel="canonical" href="https://wac.earth/brazil/region/para" />');
    expect(region.head).toMatch(/name="description" content="State in the North Region of Brazil\. 8\.12 million people on 1,247,534 km²\. Main crops \(estimate\): /);
    expect([region.indexed, (await draw({ cc: 'BV', subject: 'economy' })).indexed]).toEqual([true, false]);
    expect((await draw({ subject: 'overview', passport: true })).head).toContain('<meta name="robots" content="noindex" />'); // the stamps are in the browser only
    const { body } = await draw({ cc: 'TR', subject: 'regions' });
    expect(body.match(/<tr[^>]*><th[^>]*><a href="\/turkey\/region\//g)).toHaveLength(81); // all of them, also the folded rows
    expect(body).toMatch(/<a rel="nofollow" href="\/turkey\/regions\/city\/istanbul"/);
  });

  it('says so when an address names a region or a city that does not exist', async () => {
    expect((await draw({ cc: 'FR', subject: 'overview', city: 'atlantis' })).body).toContain('France has no city or town with the address “atlantis”');
    expect((await draw({ subject: 'overview', missing: true })).body).toContain('Page not found');
  });
});
