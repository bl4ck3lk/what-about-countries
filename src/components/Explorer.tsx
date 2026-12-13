import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, X, BookOpen, Check, Flame, Headphones, Languages, Coffee, Waves, Clapperboard, Route } from 'lucide-react';
import { ALL_COUNTRIES } from '../data/countries';
import { compact, type Almanac, type Visas } from '../data/almanac';
import { dailyKey, dailyRound, readDaily, scoreDaily, today } from '../data/daily';
import { discoveries, journeys, languageJourneys, stampDate, type Journey, type Visit } from '../data/explore';
import type { Place } from '../types/country';
import { CountryArt, StampArt, countryInk } from './CountryArt';
import { Flag } from './Flag';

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

function Book({ eyebrow, title, onClose, children }: {
  eyebrow: string; title: string; onClose: () => void; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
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
        <div className="eyebrow">{eyebrow}</div>
        <h2 id="collection-title">{title}</h2>
        {children}
      </div>
    </dialog>
  );
}

function Routes({ routes, icons, onStart }: {
  routes: readonly Journey[]; icons?: typeof journeyIcons; onStart: (journey: Journey) => void;
}) {
  return <div className="routes">
    {routes.map((route, i) => {
      const Icon = icons?.[i] ?? Languages;
      return <button key={route.title} onClick={() => onStart(route)}>
        <Icon style={{ color: countryInk(route.stops[0]) }} />
        <span><strong>{route.title}</strong>{route.description}</span>
        <span className="stop-count">{route.stops.length} stops <ArrowRight /></span>
      </button>;
    })}
  </div>;
}

export function Collection({ kind, visits, saved, visas, passport, onChoose, onStart, onReach, onClose }: {
  kind: 'passport' | 'journeys'; visits: Visit[]; saved: boolean;
  /** Visa rules, once they have loaded, and the place whose passport the reader holds */
  visas?: Visas; passport?: Place;
  onChoose: (country: Place) => void; onStart: (journey: Journey) => void;
  onReach: (passport: Place | undefined) => void; onClose: () => void;
}) {
  const [page, setPage] = useState(0);
  const pages = Math.ceil(visits.length / 6);
  if (kind === 'journeys') return (
    <Book eyebrow="Curated routes" title="Journeys" onClose={onClose}>
      <Routes routes={journeys} icons={journeyIcons} onStart={onStart} />
      <h3 className="book-heading">Connected by a language</h3>
      <Routes routes={languageJourneys} onStart={onStart} />
    </Book>
  );
  return (
    <Book eyebrow="Personal collection" title="My passport" onClose={onClose}>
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
      {visas && <div className="visa-reach">
        <h3 className="book-heading">Where can your real passport take you?</h3>
        <p>Choose the passport that you hold. The globe then shows where you can go without a visa. The choice stays in this browser.</p>
        <select aria-label="Your passport" value={passport?.iso2 ?? ''}
          onChange={e => onReach(ALL_COUNTRIES.find(place => place.iso2 === e.target.value))}>
          <option value="">No passport chosen</option>
          {ALL_COUNTRIES.filter(place => visas.passports[place.iso2]).map(place =>
            <option key={place.iso2} value={place.iso2}>{place.name}</option>)}
        </select>
        {passport && <button className="ink-action" onClick={() => onReach(passport)}>Show on the globe <ArrowRight /></button>}
      </div>}
    </Book>
  );
}

export function DailyChallenge({ onVisit, onClose }: { onVisit: (country: Place) => void; onClose: () => void }) {
  const date = today();
  const { answer, options } = dailyRound(date);
  const [record, setRecord] = useState(() => {
    try { return readDaily(localStorage.getItem(dailyKey)); } catch { return undefined; }
  });
  const picked = record?.date === date ? record.picked : undefined;
  function pick(code: string) {
    const next = scoreDaily(record, date, code);
    setRecord(next);
    try { localStorage.setItem(dailyKey, JSON.stringify(next)); } catch { /* The streak lasts for this visit only. */ }
  }
  return (
    <Book eyebrow={`Daily challenge · ${stampDate(date)}`} title="Who says hello like this?" onClose={onClose}>
      <p className="daily-phrase"><bdi>{answer.hello.native}</bdi><span>{answer.hello.transliteration}</span></p>
      <div className="daily-options" role="group" aria-label="Choose a place">
        {options.map(place => (
          <button key={place.iso2} disabled={!!picked} onClick={() => pick(place.iso2)}
            className={!picked ? '' : place === answer ? 'right' : place.iso2 === picked ? 'wrong' : ''}>
            <Flag place={place} /> {place.name}
            {picked && place === answer && <Check aria-label="Correct answer" />}
            {picked === place.iso2 && place !== answer && <X aria-label="Your answer" />}
          </button>
        ))}
      </div>
      <div aria-live="polite">{picked && <>
        <p><strong>{picked === answer.iso2 ? 'Correct.' : `It is ${answer.name}.`}</strong> “{answer.hello.native}” means “{answer.hello.english}”.</p>
        <p className="daily-streak"><Flame aria-hidden="true" /> Streak: {record!.streak} {record!.streak === 1 ? 'day' : 'days'} · Best: {record!.best}. A new question arrives tomorrow.</p>
        <button className="ink-action" onClick={() => onVisit(answer)}>Visit {answer.name} <ArrowRight /></button>
      </>}</div>
    </Book>
  );
}

/** A bar for a mode that changes what the globe shows. */
export function ModeBar({ title, onEnd, children }: { title: ReactNode; onEnd: () => void; children: ReactNode }) {
  return (
    <aside className="journey-bar mode-bar night-glass">
      <div><strong>{title}</strong>
        <button onClick={onEnd} aria-label="Close"><X /></button>
      </div>
      <p aria-live="polite">{children}</p>
    </aside>
  );
}

export function sizeNote(place: Place, over: Place | undefined, all?: Record<string, Almanac>) {
  const mine = all?.[place.iso2]?.area;
  const theirs = over && all?.[over.iso2]?.area;
  if (!mine) return 'Drag the gold outline over another place, or choose a place.';
  if (!over || over === place || !theirs) return `${compact(mine)} km². Drag the gold outline over another place, or choose a place.`;
  const ratio = mine / theirs;
  const times = (value: number) => value >= 10 ? Math.round(value) : Math.round(value * 10) / 10;
  return ratio > 1.05 ? `${place.name} is ${times(ratio)} times the size of ${over.name} (${compact(theirs)} km²).`
    : ratio < .95 ? `${place.name} fits into ${over.name} (${compact(theirs)} km²) ${times(1 / ratio)} times.`
    : `${place.name} and ${over.name} are about the same size.`;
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
