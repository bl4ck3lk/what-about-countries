import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CulturalPicks } from '../components/CulturalPicks';
import { ALL_COUNTRIES, getCountryByIso2, loadDossier, peekDossier } from '../data/countries';
import catalog from '../data/media.json';

await Promise.all(ALL_COUNTRIES.map(loadDossier));

function render(code: string, kind: 'movie' | 'book' | 'song') {
  return renderToStaticMarkup(
    <CulturalPicks country={peekDossier(getCountryByIso2(code)!)!} kind={kind} onSelect={() => {}} />
  );
}

describe('Cultural picks', () => {
  it('keeps catalog identifiers scoped to known countries and services', () => {
    const video = /^[\w-]{11}$/;
    const mbid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
    const formats: Record<string, RegExp> = {
      imdb: /^tt\d{7,8}$/, trailer: video, edition: /^OL\d+M$/, release: mbid, releaseGroup: mbid,
      apple: /^\d+$/, spotify: /^[A-Za-z0-9]{22}$/, youtube: video,
    };
    for (const [code, ids] of Object.entries(catalog)) {
      expect(getCountryByIso2(code), code).toBeDefined();
      for (const [service, value] of Object.entries(ids)) {
        expect(value, code + ' ' + service).toMatch(formats[service]);
      }
    }
  });

  it('pairs the poster and film link, and offers a direct trailer and book edition', () => {
    const movie = render('JP', 'movie');
    expect(movie).toContain('https://images.metahub.space/poster/medium/tt0245429/img');
    expect(movie).toContain('https://letterboxd.com/imdb/tt0245429');
    expect(movie).toContain('https://www.youtube.com/watch?v=QRQMNr5gQ8k');
    expect(movie).toContain('https://covers.openlibrary.org/b/olid/OL24240971M-M.jpg?default=false');
    expect(render('JP', 'book')).toContain('https://openlibrary.org/books/OL24240971M');
  });

  it('opens matched songs and falls back independently for each service', () => {
    const song = render('BR', 'song');
    const { title, creator } = peekDossier(getCountryByIso2('BR')!)!.culture.song;
    const query = encodeURIComponent(`${title} ${creator}`);
    expect(song).toContain('https://music.apple.com/us/song/1473969682');
    expect(song).toContain('https://music.youtube.com/search?q=' + query);
    expect(song).toContain('https://open.spotify.com/search/' + query);
    expect(render('GB', 'song')).toContain('https://open.spotify.com/track/404wwPAxFU5W2fvNUb1MlE');
    expect(song).toContain('https://coverartarchive.org/release/');
  });

  it('keeps the illustrations and searches when no catalog match exists', () => {
    const movie = render('WF', 'movie');
    expect(movie).not.toContain('<img');
    expect(movie.match(/class="pick-cover /g)).toHaveLength(3);
    expect(movie).toContain('https://letterboxd.com/search/Wallis%20et%20Futuna');
    expect(movie).toContain('https://www.youtube.com/results?search_query=Wallis%20et%20Futuna');
    expect(render('WF', 'book')).toContain('https://openlibrary.org/search?q=The%20Wallisians');
    expect(render('WF', 'song')).toContain('https://music.apple.com/us/search?term=Soamako');
  });
});
