import { afterEach, expect, it, vi } from 'vitest';
import { startAnalytics, track, trackPage } from '../atlas/analytics';

afterEach(() => vi.unstubAllGlobals());

function browser(origin: string) {
  const script = { dataset: {}, onload: () => {} };
  const append = vi.fn();
  vi.stubGlobal('window', {});
  vi.stubGlobal('location', new URL('/brazil?private=1#content', origin));
  vi.stubGlobal('document', { createElement: () => script, head: { append } });
  startAnalytics();
  return { script, append };
}

it.each(['http://localhost:5173', 'https://preview.pages.dev', 'https://wac.earth.example'])(
  'does not request the tracker on %s', origin => {
    expect(browser(origin).append).not.toHaveBeenCalled();
  },
);

it('counts a page once when Umami loads late, then counts navigation and Back', () => {
  const { script, append } = browser('https://wac.earth');
  expect(append).toHaveBeenCalledWith(expect.objectContaining({
    src: 'https://cloud.umami.is/script.js',
    dataset: expect.objectContaining({
      autoTrack: 'false', excludeSearch: 'true', excludeHash: 'true', doNotTrack: 'true',
    }),
  }));
  trackPage();
  track('radio_started');
  const send = vi.fn();
  window.umami = { track: async build => send(build({ url: '/stale', referrer: 'https://example.com/' })) };
  script.onload();
  trackPage();
  location.pathname = '/brazil/culture';
  trackPage();
  location.pathname = '/brazil';
  trackPage();
  track('country_selected', { source: 'search', country: 'JP' });
  expect(send.mock.calls.map(([page]) => page)).toEqual([
    { url: '/brazil', referrer: 'https://example.com/' },
    { url: '/brazil/culture', referrer: '/brazil' },
    { url: '/brazil', referrer: '/brazil/culture' },
    { url: '/brazil', referrer: '/brazil/culture', name: 'country_selected', data: { source: 'search', country: 'JP' } },
  ]);
});
