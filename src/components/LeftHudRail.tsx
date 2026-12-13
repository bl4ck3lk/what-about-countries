import { useEffect, useMemo, useRef, useState } from 'react';
import { BookMarked, CalendarCheck, ChevronDown, Globe2, Route, Search, Shuffle, X } from 'lucide-react';
import { filterCountries, getCountryByIso2 } from '../data/countries';
import type { Place, RegionFilter } from '../types/country';
import { Flag } from './Flag';

const regions: RegionFilter[] = ['All', 'Africa', 'Americas', 'Asia', 'Europe', 'Oceania', 'Antarctica', 'Territories'];
const suggestions = ['JP', 'IS', 'NZ'].map(code => getCountryByIso2(code)!);

interface Props {
  explored: Set<string>;
  region: RegionFilter;
  setRegion: (value: RegionFilter) => void;
  select: (country: Place) => void;
  surprise: () => void;
  openBook: (kind: 'passport' | 'journeys' | 'daily') => void;
  reset: () => void;
}

export function LeftHudRail({ explored, region, setRegion, select, surprise, openBook, reset }: Props) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const field = useRef<HTMLInputElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const active = useRef<HTMLButtonElement>(null);
  const filtering = query.trim().length > 0 || region !== 'All';
  const results = useMemo(() => {
    if (!filtering) return suggestions;
    const exact = query.trim().toLowerCase();
    const rank = (country: Place) => {
      const name = country.name.toLowerCase();
      if (name === exact || country.iso2.toLowerCase() === exact) return 0;
      return name.startsWith(exact) ? 1 : 2;
    };
    return filterCountries(query, region).sort((a, b) => rank(a) - rank(b));
  }, [filtering, query, region]);

  function close() {
    setOpen(false);
    setQuery('');
    setIndex(0);
    field.current?.blur();
  }
  function choose(country: Place) {
    close();
    select(country);
  }
  useEffect(() => {
    if (open) field.current?.focus();
  }, [open]);
  useEffect(() => {
    active.current?.scrollIntoView({ block: 'nearest' });
  }, [index, open, results]);
  useEffect(() => {
    function outside(e: PointerEvent) {
      if (!container.current?.contains(e.target as Node)) close();
    }
    function shortcut(e: KeyboardEvent) {
      if (document.querySelector('dialog[open]')) return;
      if (e.key === 'Escape' && open) {
        e.preventDefault();
        close();
      } else if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') ||
        (e.key === '/' && e.target !== field.current && !e.ctrlKey && !e.metaKey && !e.altKey)) {
        e.preventDefault();
        setOpen(true);
        field.current?.select();
      }
    }
    window.addEventListener('keydown', shortcut, true);
    document.addEventListener('pointerdown', outside);
    return () => {
      window.removeEventListener('keydown', shortcut, true);
      document.removeEventListener('pointerdown', outside);
    };
  }, [open]);

  return (
    <header className="atlas-head">
      <h1><button className="atlas-logo" onClick={reset} title="Return to the globe">
        <Globe2 aria-hidden="true" /> What About Countries?
      </button></h1>
      <nav className="atlas-nav" aria-label="Explore">
        <button className="compact-search" title="Search" aria-label="Open search" onClick={() => setOpen(true)}><Search /></button>
        <button title="Daily challenge" aria-label="Daily challenge" onClick={() => openBook('daily')}><CalendarCheck /><span>Daily</span></button>
        <button title="Journeys" aria-label="Journeys" onClick={() => openBook('journeys')}><Route /><span>Journeys</span></button>
        <button title="My passport" aria-label={`My passport, ${explored.size} stamps`} onClick={() => openBook('passport')}>
          <BookMarked /><span>Passport</span><b>{explored.size}</b>
        </button>
      </nav>
      <div className={`atlas-search ${open ? 'is-open' : ''}`} ref={container}
        onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) close(); }}>
        <div className="query-row night-glass">
          <Search size={18} />
          <input ref={field} role="combobox" aria-expanded={open} aria-controls={open ? 'places' : undefined}
            aria-activedescendant={open && results[index] ? 'place-' + results[index].iso2 : undefined}
            aria-label="Search by place, capital or language" placeholder={open ? "Place, capital or language" : "Find a place"}
            autoComplete="off" value={query} onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
            onChange={e => { setQuery(e.target.value); setIndex(0); setOpen(true); }}
            onKeyDown={e => {
              if (e.nativeEvent.isComposing || !results.length) return;
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                setIndex((index + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length);
              }
              if (e.key === 'Enter' && results[index]) choose(results[index]);
            }} />
          {open ? <button aria-label="Close search" onClick={close}><X size={18} /></button> : <kbd>/</kbd>}
        </div>
        {open && <div className="search-menu night-glass">
          <div className="search-tools">
            <span>{filtering ? results.length + ' matches' : 'Try a destination'}</span>
            <label>{region === 'All' ? 'All regions' : region} <ChevronDown size={14} />
              <select value={region} aria-label="Filter by region" onChange={e => {
                setRegion(e.target.value as RegionFilter);
                setIndex(0);
              }}>{regions.map(r => <option key={r}>{r}</option>)}</select>
            </label>
          </div>
          <div id="places" role="listbox" aria-label="Places">
            {results.map((country, i) => <button role="option" tabIndex={-1} type="button"
              key={country.iso2} ref={i === index ? active : null} id={'place-' + country.iso2}
              aria-selected={i === index} onClick={() => choose(country)}>
              <span><Flag place={country} /></span>
              <span>{country.name}<small dir="auto">{country.nativeName}</small></span>
              {explored.has(country.iso2) && <BookMarked aria-label="Explored" size={16} />}
            </button>)}
          </div>
          {!results.length && <p>Try a different name or region.</p>}
        </div>}
        {region !== 'All' && !open && <button className="region-clear night-glass" onClick={() => setRegion('All')}>{region} <X size={14} /></button>}
        <button className="surprise" title="Surprise me (R)" onClick={surprise}><Shuffle size={17} />Surprise me</button>
      </div>
    </header>
  );
}
