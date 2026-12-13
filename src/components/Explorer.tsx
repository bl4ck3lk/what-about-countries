import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, X, BookOpen, Headphones, Languages, Coffee, Waves, Clapperboard, Route } from 'lucide-react';
import { ALL_COUNTRIES } from '../data/countries';
import { discoveries, journeys, stampDate, type Journey, type Visit } from '../data/explore';
import type { CountryDossier } from '../types/country';
import { CountryArt, StampArt, countryInk } from './CountryArt';

export function Postcard({ index, onTurn, onOpen, onDismiss }: {
  index: number; onTurn: (index: number) => void; onOpen: () => void; onDismiss: () => void;
}) {
  const { country, question } = discoveries[index];
  const count = discoveries.length;
  return (
    <section className="postcard" aria-label="Featured discoveries">
      <div className="postcard-tools">
        <span className="eyebrow">Field notes</span>
        <button onClick={() => onTurn((index + count - 1) % count)} aria-label="Previous discovery"><ChevronLeft /></button>
        <span>{index + 1} / {count}</span>
        <button onClick={() => onTurn((index + 1) % count)} aria-label="Next discovery"><ChevronRight /></button>
        <button className="dismiss" onClick={onDismiss} aria-label="Hide discoveries"><X /></button>
      </div>
      <button key={country.iso2} className="postcard-body" onClick={onOpen} aria-live="polite">
        <span className="postcard-art"><CountryArt country={country} /></span>
        <span className="postcard-copy">
          <span className="postcard-title" style={{ color: countryInk(country) }}>
            {country.name}{country.nativeName !== country.name && <span dir="auto">{country.nativeName}</span>}
          </span>
          <span className="postcard-question">{question}</span>
          <span className="discover-link">Discover {country.name} <ArrowRight /></span>
        </span>
      </button>
    </section>
  );
}

const journeyIcons = [Headphones, Languages, Coffee, BookOpen, Waves, Clapperboard];

export function Collection({ kind, visits, saved, onChoose, onStart, onClose }: {
  kind: 'passport' | 'journeys'; visits: Visit[]; saved: boolean;
  onChoose: (country: CountryDossier) => void; onStart: (journey: Journey) => void; onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [page, setPage] = useState(0);
  const passport = kind === 'passport';
  const pages = Math.ceil(visits.length / 6);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog className="collection" ref={ref} aria-labelledby="collection-title"
      onCancel={onClose} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="paper-page">
        <button className="close-book" aria-label="Close" onClick={onClose}><X /></button>
        <div className="eyebrow">{passport ? 'Personal collection' : 'Curated routes'}</div>
        <h2 id="collection-title">{passport ? 'My passport' : 'Journeys'}</h2>
        {passport ? <>
          <p>{visits.length} of {ALL_COUNTRIES.length} places explored. {saved ? 'Saved in this browser.' : 'Stamps are available for this session only.'}</p>
          {visits.length === 0 ? <div className="first-stamp">
            <BookOpen size={42} />
            <p>Open a country on the globe to collect your first stamp.</p>
            <button className="ink-action" onClick={onClose}>Back to the globe <ArrowRight /></button>
          </div> : <div className="stamp-grid">
            {visits.slice(page * 6, page * 6 + 6).map(({ country, date }) => (
              <button key={country.iso2} onClick={() => onChoose(country)}
                aria-label={['Revisit', country.name, stampDate(date)].filter(Boolean).join(' ')}>
                <StampArt country={country} date={stampDate(date)} />
              </button>
            ))}
          </div>}
          {pages > 1 && <nav className="book-pages" aria-label="Passport pages">
            <button disabled={!page} aria-label="Previous page" onClick={() => setPage(page - 1)}><ChevronLeft /></button>
            <span>Page {page + 1} of {pages}</span>
            <button disabled={page + 1 === pages} aria-label="Next page" onClick={() => setPage(page + 1)}><ChevronRight /></button>
          </nav>}
        </> : <div className="routes">
          {journeys.map((route, i) => {
            const Icon = journeyIcons[i];
            return <button key={route.title} onClick={() => onStart(route)}>
              <Icon style={{ color: countryInk(route.stops[0]) }} />
              <span><strong>{route.title}</strong>{route.description}</span>
              <span className="stop-count">{route.stops.length} stops <ArrowRight /></span>
            </button>;
          })}
        </div>}
      </div>
    </dialog>
  );
}

export function JourneyBar({ route, step, onMove, onEnd }: {
  route: Journey; step: number; onMove: (step: number) => void; onEnd: () => void;
}) {
  const next = route.stops[step + 1];
  return (
    <nav className="journey-bar night-glass" aria-label="Journey">
      <div><Route size={16} /> <strong>{route.title}</strong>
        <button onClick={onEnd} aria-label="Leave journey"><X /></button>
      </div>
      <div>
        <button disabled={!step} onClick={() => onMove(step - 1)} aria-label="Previous stop"><ChevronLeft /></button>
        <span aria-live="polite">Stop {step + 1} of {route.stops.length}</span>
        <button className="next-stop" onClick={() => next ? onMove(step + 1) : onEnd()}>
          {next ? next.name : 'Finish'} <ArrowRight />
        </button>
      </div>
    </nav>
  );
}
