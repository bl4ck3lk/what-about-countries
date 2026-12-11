import { useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { ArrowUpRight, Check, ChevronDown, ChevronUp, X } from 'lucide-react';
import type { CountryDossier as Country } from '../types/country';
import type { FocusSection } from '../data/explore';
import { getNearbyCountries } from '../data/countries';
import { CountryArt, MediaArt, countryInk } from './CountryArt';
import { PhraseBook } from './PhraseBook';
import './CountryDossier.css';

const positions = ['collapsed', 'half', 'expanded'] as const;
type Position = typeof positions[number];
type Pick = keyof Country['culture'];

interface CountryDossierProps {
  country: Country | null;
  isExplored: boolean;
  exploredIso2s: Set<string>;
  onClose: () => void;
  onSelectCountry: (country: Country) => void;
  sheetPosition: Position;
  onSheetPositionChange: (position: Position) => void;
  focusSection?: FocusSection;
}

const picks = [
  { kind: 'movie', label: 'Watch', source: 'Letterboxd', url: 'https://letterboxd.com/search/' },
  { kind: 'book', label: 'Read', source: 'Open Library', url: 'https://openlibrary.org/search?q=' },
  { kind: 'song', label: 'Listen', source: 'YouTube', url: 'https://www.youtube.com/results?search_query=' },
] as const;

function formatCoord(value: number, pos: string, neg: string) {
  return `${Math.abs(value).toFixed(2)}°${value >= 0 ? pos : neg}`;
}

export function CountryDossier(props: CountryDossierProps) {
  const { country } = props;
  return country && <CountryPage key={country.iso2 + (props.focusSection ?? '')} {...props} country={country} />;
}

function CountryPage({
  country, isExplored, exploredIso2s, onClose, onSelectCountry,
  sheetPosition, onSheetPositionChange, focusSection,
}: CountryDossierProps & { country: Country }) {
  const [kind, setKind] = useState<Pick>(focusSection === 'song' ? 'song' : 'movie');
  const chosen = picks.find(item => item.kind === kind)!;
  const pick = country.culture[kind];
  const query = encodeURIComponent(`${pick.title} ${kind === 'movie' ? pick.year : pick.creator}`);
  const nearby = getNearbyCountries(country);
  const panel = useRef<HTMLElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointer: number; y: number; height: number } | null>(null);
  const position = positions.indexOf(sheetPosition);

  function jump(target: 'top' | 'phrases' | 'story' | Pick) {
    const media = target === 'movie' || target === 'song' || target === 'book';
    if (media) setKind(target);
    const section = body.current?.querySelector<HTMLElement>(`[data-section="${media ? 'picks' : target}"]`);
    if (body.current && section) {
      body.current.scrollTop = section.offsetTop;
      section.focus({ preventScroll: true });
    }
  }

  useLayoutEffect(() => {
    jump('top');
  }, [focusSection]);

  function beginDrag(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0 || !panel.current || !matchMedia('(width < 760px)').matches) return;
    if ((event.target as HTMLElement).closest('button')) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointer: event.pointerId, y: event.clientY, height: panel.current.clientHeight };
  }

  function moveDrag(event: PointerEvent) {
    const start = drag.current;
    if (start?.pointer !== event.pointerId || !panel.current) return;
    panel.current.style.setProperty('--drag-height', `${start.height + start.y - event.clientY}px`);
  }

  function endDrag(event: PointerEvent) {
    const start = drag.current;
    if (start?.pointer !== event.pointerId) return;
    drag.current = null;
    panel.current?.style.removeProperty('--drag-height');
    if (event.type !== 'pointerup') return;
    const dy = start.y - event.clientY;
    if (Math.abs(dy) < 18) return;
    const next = Math.abs(dy) > window.innerHeight * 0.47 ? 2 : 1;
    onSheetPositionChange(positions[Math.max(0, Math.min(2, position + Math.sign(dy) * next))]);
  }

  const name = country.nativeName || country.name;
  const titleSize = name.length > 28 ? 29 : name.length > 13 ? 37 : 54;

  const storiesByTopic = [
    ['Through local eyes', country.insiderKnowledge],
    ['Did you know?', country.curiousFact],
  ];
  if (focusSection === 'fact') storiesByTopic.reverse();

  const phrases = (
    <section key="phrases" tabIndex={-1} data-section="phrases" aria-label="Phrasebook">
      <PhraseBook country={country} icebreakerFirst={focusSection === 'icebreaker'} />
      <p className="country-languages"><strong>Official languages</strong> {country.officialLanguages.join(', ')}</p>
    </section>
  );

  const stories = (
    <section key="story" tabIndex={-1} data-section="story" aria-label="Stories" className="country-stories">
      {storiesByTopic.map(([title, text]) => (
        <div key={title}>
          <h3>{title}</h3>
          <p>{text}</p>
        </div>
      ))}
    </section>
  );

  const media = (
    <section key="picks" tabIndex={-1} data-section="picks" aria-label="Cultural picks">
      <h3>Watch, read &amp; listen</h3>
      <div className="country-covers">
        {picks.map(item => (
          <button key={item.kind} type="button" aria-pressed={kind === item.kind}
            aria-controls="country-pick" onClick={() => setKind(item.kind)}>
            <span><MediaArt country={country} kind={item.kind} /></span>
            <strong>{item.label}</strong>
            <span>{country.culture[item.kind].title}</span>
          </button>
        ))}
      </div>
      <div id="country-pick" aria-live="polite">
        <h4>{pick.title}</h4>
        <p>{pick.creator} · {pick.year}</p>
        <p>{pick.note}</p>
        <a target="_blank" rel="noopener noreferrer" href={chosen.url + query}>
          Search {chosen.source} <ArrowUpRight size={16} />
        </a>
      </div>
    </section>
  );

  return (
    <aside ref={panel} className="country-page" data-position={sheetPosition}
      aria-label={`Cultural dossier for ${country.name}`}
      style={{ '--country-ink': countryInk(country), '--name-size': `${titleSize}px` } as CSSProperties}>
      <header className="country-bar" onPointerDown={beginDrag} onPointerMove={moveDrag}
        onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={endDrag}>
        <span aria-hidden="true">{country.flag}</span>
        <strong>{country.name}</strong>
        <div className="sheet-controls">
          <button type="button" aria-label="Collapse country panel" disabled={position === 0}
            onClick={() => onSheetPositionChange(positions[position - 1])}><ChevronDown /></button>
          <button type="button" aria-label="Expand country panel" disabled={position === 2}
            onClick={() => onSheetPositionChange(positions[position + 1])}><ChevronUp /></button>
        </div>
        <button type="button" onClick={onClose} aria-label="Close country dossier" title="Close (Esc)"><X /></button>
      </header>
      <button type="button" className="sheet-summary" onClick={() => onSheetPositionChange('half')}>
        <bdi>{country.phrases[0].native}</bdi>
        <span>{country.phrases[0].transliteration}</span>
      </button>
      <div ref={body} className="country-content">
        <section className="country-title" tabIndex={-1} data-section="top">
          <h2 dir="auto">{name}</h2>
          <p>{country.capital} · {country.subregion}</p>
          <div className="country-landscape"><CountryArt country={country} /></div>
          <nav aria-label="Jump to a country section">
            <button type="button" onClick={() => jump('phrases')}>Phrases</button>
            <button type="button" onClick={() => jump('story')}>Stories</button>
            {picks.map(item => (
              <button type="button" key={item.kind} onClick={() => jump(item.kind)}>{item.label}</button>
            ))}
          </nav>
        </section>
        {focusSection === 'story' || focusSection === 'fact' ? [stories, phrases, media]
          : focusSection === 'song' || focusSection === 'movie' ? [media, phrases, stories]
          : [phrases, stories, media]}
        <section className="country-next">
          <h3>Where next?</h3>
          {nearby.map(other => (
            <button type="button" key={other.iso2} onClick={() => onSelectCountry(other)}>
              <span aria-hidden="true">{other.flag}</span>{other.name}
              {exploredIso2s.has(other.iso2) && <Check aria-label="Explored" size={15} />}
            </button>
          ))}
        </section>
        <footer className="country-info">
          <p>{country.sovereignty}{isExplored && ' · Explored'}</p>
          <p>{formatCoord(country.lat, 'N', 'S')}, {formatCoord(country.lng, 'E', 'W')}</p>
          <button type="button" onClick={() => jump('top')}>Back to top <ChevronUp size={15} /></button>
        </footer>
      </div>
    </aside>
  );
}
