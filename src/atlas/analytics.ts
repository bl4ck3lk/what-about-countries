import { SITE } from './page';

type Action = 'country_selected' | 'visa_map_opened' | 'radio_started' | 'pronunciation_started'
  | 'movie_link_clicked' | 'book_link_clicked' | 'song_link_clicked';
type Selection = { source: 'map' | 'search'; country: string };
type Page = { url: string; referrer: string };

declare global {
  interface Window {
    umami?: { track(build: (page: Page) => Page): Promise<void> };
  }
}

export function startAnalytics() {
  if (location.origin !== SITE) return;
  const script = document.createElement('script');
  script.src = 'https://cloud.umami.is/script.js';
  script.dataset.websiteId = '58e9788d-ff63-4e10-a195-cccced02bdbf';
  script.dataset.excludeSearch = 'true';
  script.dataset.excludeHash = 'true';
  script.dataset.doNotTrack = 'true';
  // Use the atlas route. Umami's history listener can run after React renders a Back navigation.
  script.dataset.autoTrack = 'false';
  script.onload = trackPage;
  document.head.append(script);
}

let lastPath: string | undefined;
let referrer: string | undefined;

/** The script and the first render can finish in either order. */
export function trackPage() {
  if (!window.umami || location.pathname === lastPath) return;
  referrer = lastPath;
  lastPath = location.pathname;
  track();
}

export function track(name?: Action, data?: Selection) {
  const url = location.pathname;
  void window.umami?.track(page => ({ ...page, url, referrer: referrer ?? page.referrer, name, data }));
}
