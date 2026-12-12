import { useState } from 'react';
import { ArrowUpRight, BookOpen, Clapperboard, Music2, Play, Search } from 'lucide-react';
import type { CountryDossier, MediaPick } from '../types/country';
import catalog from '../data/media.json';
import { MediaArt } from './CountryArt';

export const picks = [
  { kind: 'movie', label: 'Watch' },
  { kind: 'book', label: 'Read' },
  { kind: 'song', label: 'Listen' },
] as const;

type Kind = keyof CountryDossier['culture'];
type MediaIds = Partial<Record<'imdb' | 'trailer' | 'edition' | 'release' | 'releaseGroup' |
  'apple' | 'spotify' | 'youtube', string>>;
const media: Record<string, MediaIds> = catalog;
const external = { target: '_blank', rel: 'noopener noreferrer' };

function coverUrl(kind: Kind, ids: MediaIds) {
  if (kind === 'movie') return ids.imdb && `https://images.metahub.space/poster/medium/${ids.imdb}/img`;
  if (kind === 'book') return ids.edition && `https://covers.openlibrary.org/b/olid/${ids.edition}-M.jpg?default=false`;
  if (ids.release) return `https://coverartarchive.org/release/${ids.release}/front-250`;
  if (ids.releaseGroup) return `https://coverartarchive.org/release-group/${ids.releaseGroup}/front-250`;
}

const services = [
  { id: 'apple', name: 'Apple Music', direct: 'https://music.apple.com/us/song/', search: 'https://music.apple.com/us/search?term=' },
  { id: 'spotify', name: 'Spotify', direct: 'https://open.spotify.com/track/', search: 'https://open.spotify.com/search/' },
  { id: 'youtube', name: 'YouTube Music', direct: 'https://music.youtube.com/watch?v=', search: 'https://music.youtube.com/search?q=' },
] as const;
type Service = typeof services[number]['id'];
const preference = 'wac_music_service';

function ServiceIcon({ id }: { id: Service }) {
  if (id === 'apple') return <Music2 className="apple-note" aria-hidden="true" />;
  return <svg viewBox="0 0 24 24" aria-hidden="true">
    {id === 'spotify' ? <>
      <circle cx="12" cy="12" r="12" fill="#1ed760" />
      <path d="M4.6 8.4Q12 6 19.3 10M5.8 12Q12 10 18 13.4M6.8 15.5Q12 14 16.8 16.6"
        fill="none" stroke="#101b17" strokeWidth="1.9" strokeLinecap="round" />
    </> : <>
      <circle cx="12" cy="12" r="12" fill="#e60020" />
      <circle cx="12" cy="12" r="7.6" fill="none" stroke="white" />
      <path d="M10 8v8l6-4z" fill="white" />
    </>}
  </svg>;
}

function MusicLinks({ song, ids }: { song: MediaPick; ids: MediaIds }) {
  const [lastUsed, setLastUsed] = useState(() => {
    try { return window.localStorage.getItem(preference); } catch { return null; }
  });

  function remember(id: Service) {
    setLastUsed(id);
    try { window.localStorage.setItem(preference, id); } catch { /* Links also work without storage. */ }
  }

  const query = encodeURIComponent(`${song.title} ${song.creator}`);
  return <div className="music-services">
    {services.map(({ id, name, direct, search }) => (
      <a key={id} {...external} href={ids[id] ? direct + ids[id] : search + query}
        onClick={() => remember(id)} onAuxClick={event => { if (event.button === 1) remember(id); }}>
        <ServiceIcon id={id} />
        <span>{name}{lastUsed === id && <small>Last used</small>}</span>
        <span className="service-action">{ids[id] ? <>Open <ArrowUpRight /></> : <>Search <Search /></>}</span>
      </a>
    ))}
  </div>;
}

function PickLinks({ kind, pick, ids }: { kind: Kind; pick: MediaPick; ids: MediaIds }) {
  if (kind === 'song') return <MusicLinks song={pick} ids={ids} />;
  if (kind === 'book') return <div className="pick-links">
    <a {...external} href={ids.edition ? `https://openlibrary.org/books/${ids.edition}`
      : 'https://openlibrary.org/search?q=' + encodeURIComponent(`${pick.title} ${pick.creator}`)}>
      <BookOpen /> {ids.edition ? 'Open Library' : 'Search Open Library'} <ArrowUpRight />
    </a>
  </div>;

  const title = `${pick.title} ${pick.year}`;
  return <div className="pick-links">
    <a {...external} href={ids.trailer ? 'https://www.youtube.com/watch?v=' + ids.trailer
      : 'https://www.youtube.com/results?search_query=' + encodeURIComponent(title + ' official trailer')}>
      <Play /> {ids.trailer ? 'Watch trailer' : 'Find trailer'} <ArrowUpRight />
    </a>
    <a {...external} href={ids.imdb ? 'https://letterboxd.com/imdb/' + ids.imdb
      : 'https://letterboxd.com/search/' + encodeURIComponent(title)}>
      <Clapperboard /> {ids.imdb ? 'Letterboxd' : 'Search Letterboxd'} <ArrowUpRight />
    </a>
  </div>;
}

interface Props {
  country: CountryDossier;
  kind: Kind;
  onSelect: (kind: Kind) => void;
}

export function CulturalPicks({ country, kind, onSelect }: Props) {
  const ids = media[country.iso2] ?? {};
  const pick = country.culture[kind];
  return (
    <section tabIndex={-1} data-section="picks" aria-label="Cultural picks">
      <h3>Watch, read &amp; listen</h3>
      <div className="country-covers">
        {picks.map(item => {
          const src = coverUrl(item.kind, ids);
          return <button key={item.kind} type="button" aria-pressed={kind === item.kind}
            aria-controls="country-pick" onClick={() => onSelect(item.kind)}>
            <span className="cover-stage">
              <span className={`pick-cover ${item.kind}`}>
                <MediaArt country={country} kind={item.kind} />
                {src && <img key={src} src={src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer"
                  onLoad={event => { event.currentTarget.classList.add('loaded'); }} />}
              </span>
            </span>
            <strong>{item.label}</strong>
            <span>{country.culture[item.kind].title}</span>
          </button>;
        })}
      </div>
      <div id="country-pick" aria-live="polite">
        <h4>{pick.title}</h4>
        <p>{pick.creator} · {pick.year}</p>
        <p>{pick.note}</p>
        <PickLinks kind={kind} pick={pick} ids={ids} />
      </div>
    </section>
  );
}
