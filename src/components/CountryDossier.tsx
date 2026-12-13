import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type RefObject } from 'react';
import { Check, ChevronDown, ChevronUp, Link2, X } from 'lucide-react';
import type { CountryDossier as Country, Place } from '../types/country';
import type { FocusSection } from '../data/explore';
import { getNearbyCountries, loadDossier, peekDossier } from '../data/countries';
import type { Almanac, Visas } from '../data/almanac';
import { Facts, Heritage, Radio, ReadMore, RightNow } from './Almanac';
import { Flag } from './Flag';
import { CountryArt, countryInk } from './CountryArt';
import { CulturalPicks, picks } from './CulturalPicks';
import { PhraseBook } from './PhraseBook';
import './CountryDossier.css';

const positions = ['collapsed', 'half', 'expanded'] as const;
type Position = typeof positions[number];
type Pick = keyof Country['culture'];

interface CountryDossierProps {
  country: Place | null;
  exploredIso2s: Set<string>;
  onClose: () => void;
  onSelectCountry: (country: Place) => void;
  /** Reference data for every place, once it has loaded */
  almanac?: Record<string, Almanac>;
  visas?: Visas;
  /** The place whose passport the reader travels with */
  passport?: Place;
  onCompare?: (country: Place) => void;
  sheetPosition: Position;
  onSheetPositionChange: (position: Position) => void;
  focusSection?: FocusSection;
}

function formatCoord(value: number, pos: string, neg: string) {
  return `${Math.abs(value).toFixed(2)}°${value >= 0 ? pos : neg}`;
}

export function CountryDossier(props: CountryDossierProps) {
  const panel = useRef<HTMLElement>(null);
  const [last, setLast] = useState(props.country);
  const country = props.country ?? last;

  // Keep the departing page visible but inert. A new selection cancels its removal.
  useLayoutEffect(() => {
    if (props.country) {
      setLast(props.country);
      const element = panel.current;
      return () => { element?.style.removeProperty('--drag-height'); };
    }
    const transitions = panel.current?.getAnimations() ?? [];
    if (!transitions.length) {
      setLast(null);
      return;
    }
    let cancelled = false;
    Promise.allSettled(transitions.map(t => t.finished)).then(() => {
      if (!cancelled) setLast(null);
    });
    return () => { cancelled = true; };
  }, [props.country]);

  if (!country) return null;
  const name = country.nativeName || country.name;
  const titleSize = name.length > 28 ? 29 : name.length > 13 ? 37 : 54;
  return (
    <aside ref={panel} className="country-page" data-position={props.sheetPosition}
      inert={!props.country} aria-label={`Cultural dossier for ${country.name}`}
      style={{ '--country-ink': countryInk(country), '--name-size': `${titleSize}px` } as CSSProperties}>
      <CountryPage key={country.iso2 + (props.focusSection ?? '')} {...props} country={country} panel={panel} />
    </aside>
  );
}

// The full page of a place: undefined while it loads, null if the download failed.
function useDossier(place: Place) {
  const [failed, setFailed] = useState(false);
  const [, refresh] = useState(0);
  const full = peekDossier(place);
  useEffect(() => {
    if (full || failed) return;
    let live = true;
    loadDossier(place).then(() => { if (live) refresh(n => n + 1); }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [place, full, failed]);
  return { full: full ?? (failed ? null : undefined), retry: () => setFailed(false) };
}

function ShareLink({ country }: { country: Place }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2200);
    return () => clearTimeout(timer);
  }, [copied]);
  return <button type="button" title="Copy a link to this page" aria-label={`Copy a link to ${country.name}`}
    onClick={() => navigator.clipboard?.writeText(location.href).then(() => setCopied(true), () => {})}>
    {copied ? <Check /> : <Link2 />}
    <span className="sr-only" role="status">{copied && 'Link copied'}</span>
  </button>;
}

function CountryPage({
  country, panel, exploredIso2s, onClose, onSelectCountry, almanac, visas, passport, onCompare,
  sheetPosition, onSheetPositionChange, focusSection,
}: CountryDossierProps & { country: Place; panel: RefObject<HTMLElement | null> }) {
  const [kind, setKind] = useState<Pick>(focusSection === 'song' ? 'song' : 'movie');
  const { full, retry } = useDossier(country);
  const nearby = getNearbyCountries(country);
  const body = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointer: number; y: number; height: number } | null>(null);
  const position = positions.indexOf(sheetPosition);

  function jump(target: 'top' | 'phrases' | 'story' | 'facts' | Pick) {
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
  }, [focusSection, !full]);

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

  const storiesByTopic = full ? [
    ['Through local eyes', full.insiderKnowledge],
    ['Did you know?', full.curiousFact],
  ] : [];
  if (focusSection === 'fact') storiesByTopic.reverse();

  const phrases = full && (
    <section key="phrases" tabIndex={-1} data-section="phrases" aria-label="Phrasebook">
      <PhraseBook country={full} icebreakerFirst={focusSection === 'icebreaker'} />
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

  const media = full && <CulturalPicks key="picks" country={full} kind={kind} onSelect={setKind} />;

  return (
    <>
      <header className="country-bar" onPointerDown={beginDrag} onPointerMove={moveDrag}
        onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={endDrag}>
        <span aria-hidden="true"><Flag place={country} /></span>
        <strong>{country.name}</strong>
        <ShareLink country={country} />
        <div className="sheet-controls">
          <button type="button" aria-label="Collapse country panel" disabled={position === 0}
            onClick={() => onSheetPositionChange(positions[position - 1])}><ChevronDown /></button>
          <button type="button" aria-label="Expand country panel" disabled={position === 2}
            onClick={() => onSheetPositionChange(positions[position + 1])}><ChevronUp /></button>
        </div>
        <button type="button" onClick={onClose} aria-label="Close country dossier" title="Close (Esc)"><X /></button>
      </header>
      <button type="button" className="sheet-summary" onClick={() => onSheetPositionChange('half')}>
        <bdi>{country.hello.native}</bdi>
        <span>{country.hello.transliteration}</span>
      </button>
      <div ref={body} className="country-content">
        <section className="country-title" tabIndex={-1} data-section="top">
          <h2 dir="auto">{country.nativeName || country.name}</h2>
          <p>{country.capital} · {country.subregion}</p>
          <RightNow place={country} almanac={almanac?.[country.iso2]} />
          <div className="country-landscape"><CountryArt country={country} /></div>
          {full && <nav aria-label="Jump to a country section">
            <button type="button" onClick={() => jump('phrases')}>Phrases</button>
            <button type="button" onClick={() => jump('story')}>Stories</button>
            {picks.map(item => (
              <button type="button" key={item.kind} onClick={() => jump(item.kind)}>{item.label}</button>
            ))}
            {almanac?.[country.iso2]?.pop && <button type="button" onClick={() => jump('facts')}>Facts</button>}
          </nav>}
        </section>
        {full === undefined && <p className="country-loading" role="status">Opening the page…</p>}
        {full === null && <p className="country-loading" role="alert">This page did not load. Check your connection.
          <button type="button" className="outline-action" onClick={retry}>Try again</button></p>}
        {focusSection === 'story' || focusSection === 'fact' ? [stories, phrases, media]
          : focusSection === 'song' || focusSection === 'movie' ? [media, phrases, stories]
          : [phrases, stories, media]}
        {full && <Radio place={country} />}
        {almanac && <Facts place={country} all={almanac} visas={visas} passport={passport}
          onCompare={() => onCompare?.(country)} />}
        <Heritage place={country} almanac={almanac?.[country.iso2]} />
        <ReadMore almanac={almanac?.[country.iso2]} />
        <section className="country-next">
          <h3>Where next?</h3>
          {nearby.map(other => (
            <button type="button" key={other.iso2} onClick={() => onSelectCountry(other)}>
              <Flag place={other} />{other.name}
              {exploredIso2s.has(other.iso2) && <Check aria-label="Explored" size={15} />}
            </button>
          ))}
        </section>
        <footer className="country-info">
          <p>{country.sovereignty}{exploredIso2s.has(country.iso2) && ' · Explored'}</p>
          <p>{formatCoord(country.lat, 'N', 'S')}, {formatCoord(country.lng, 'E', 'W')}</p>
          <button type="button" onClick={() => jump('top')}>Back to top <ChevronUp size={15} /></button>
        </footer>
      </div>
    </>
  );
}
