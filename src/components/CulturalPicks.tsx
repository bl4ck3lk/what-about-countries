import { BookOpen, Clapperboard, Music2 } from 'lucide-react';
import { track } from '../atlas/analytics';
import type { CountryDossier, MediaPick } from '../types/country';
import catalog from '../data/media.json';

type Kind = keyof CountryDossier['culture'];
type MediaIds = Partial<Record<'imdb' | 'trailer' | 'edition' | 'release' | 'releaseGroup' |
  'apple' | 'spotify' | 'youtube', string>>;
const media: Record<string, MediaIds> = catalog;
const external = { target: '_blank', rel: 'noopener noreferrer' };

const KINDS = [
  { kind: 'movie', label: 'Film', Icon: Clapperboard },
  { kind: 'book', label: 'Book', Icon: BookOpen },
  { kind: 'song', label: 'Song', Icon: Music2 },
] as const;

function coverUrl(kind: Kind, ids: MediaIds) {
  if (kind === 'movie') return ids.imdb && `https://images.metahub.space/poster/medium/${ids.imdb}/img`;
  if (kind === 'book') return ids.edition && `https://covers.openlibrary.org/b/olid/${ids.edition}-M.jpg?default=false`;
  if (ids.release) return `https://coverartarchive.org/release/${ids.release}/front-250`;
  if (ids.releaseGroup) return `https://coverartarchive.org/release-group/${ids.releaseGroup}/front-250`;
}

/** A direct link when the catalog knows the work, else a search on the same service. */
function links(kind: Kind, pick: MediaPick, ids: MediaIds): [name: string, href: string][] {
  const work = encodeURIComponent(`${pick.title} ${pick.creator}`), film = encodeURIComponent(`${pick.title} ${pick.year}`);
  if (kind === 'movie') return [
    ids.trailer ? ['Watch the trailer', `https://www.youtube.com/watch?v=${ids.trailer}`] : ['Search for a trailer', `https://www.youtube.com/results?search_query=${film}${encodeURIComponent(' official trailer')}`],
    ids.imdb ? ['Letterboxd', `https://letterboxd.com/imdb/${ids.imdb}`] : ['Search Letterboxd', `https://letterboxd.com/search/${film}`],
  ];
  if (kind === 'book') return [ids.edition ? ['Open Library', `https://openlibrary.org/books/${ids.edition}`] : ['Search Open Library', `https://openlibrary.org/search?q=${work}`]];
  return [
    ids.apple ? ['Apple Music', `https://music.apple.com/us/song/${ids.apple}`] : ['Search Apple Music', `https://music.apple.com/us/search?term=${work}`],
    ids.spotify ? ['Spotify', `https://open.spotify.com/track/${ids.spotify}`] : ['Search Spotify', `https://open.spotify.com/search/${work}`],
    ids.youtube ? ['YouTube Music', `https://music.youtube.com/watch?v=${ids.youtube}`] : ['Search YouTube Music', `https://music.youtube.com/search?q=${work}`],
  ];
}

/** One film, one book and one song of a country. */
export function CulturalPicks({ country }: { country: CountryDossier }) {
  const ids = media[country.iso2] ?? {};
  return (
    <ul className="picks">{KINDS.map(({ kind, label, Icon }) => {
      const pick = country.culture[kind], src = coverUrl(kind, ids);
      return (
        <li key={kind} className={kind}>
          <span className="cover">
            <Icon aria-hidden="true" />
            {src && <img key={src} src={src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onLoad={e => { e.currentTarget.classList.add('loaded'); }} />}
          </span>
          <div>
            <h3>{pick.title}</h3>
            <p className="soft">{label} by {pick.creator}, {pick.year}</p>
            <p>{pick.note}</p>
            <p className="links">{links(kind, pick, ids).map(([name, href]) => <a key={name} {...external} className="text-link" href={href} onClick={() => track(`${kind}_link_clicked`)}>{name}</a>)}</p>
          </div>
        </li>
      );
    })}</ul>
  );
}
