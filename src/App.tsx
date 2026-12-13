import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen } from 'lucide-react';
import { GlobeCanvas } from './components/GlobeCanvas';
import { LeftHudRail } from './components/LeftHudRail';
import { CountryDossier } from './components/CountryDossier';
import { TelemetryBar } from './components/TelemetryBar';
import { Collection, DailyChallenge, JourneyBar, ModeBar, Postcard, sizeNote } from './components/Explorer';
import { useLoaded } from './components/useLoaded';
import { codes, loadAlmanac, loadVisas } from './data/almanac';
import { StampArt } from './components/CountryArt';
import { ALL_COUNTRIES, getCountryByIso2, getRandomCountry, loadDossier } from './data/countries';
import { discoveries, loadVisits, passportKey, randomDiscoveryIndex, stampDate, type FocusSection, type Journey, type Visit } from './data/explore';
import type { Place, GlobeHandle, RegionFilter } from './types/country';

const siteTitle = document.title;
const citizenshipKey = 'wac_citizenship';

// A shared link names a place as #/JP.
function placeFromHash() {
  return getCountryByIso2(location.hash.match(/^#\/([a-z]{2})$/i)?.[1]) ?? null;
}

function savedPassport() {
  try { return getCountryByIso2(localStorage.getItem(citizenshipKey)); } catch { return undefined; }
}

export default function App() {
  const globe = useRef<GlobeHandle>(null);
  const coordinates = useRef<HTMLOutputElement>(null);
  const [selected, setSelected] = useState(placeFromHash);
  const [focus, setFocus] = useState<FocusSection>();
  const [sheet, setSheet] = useState<'collapsed' | 'half' | 'expanded'>('half');
  const [region, setRegion] = useState<RegionFilter>('All');
  const [orbit, setOrbit] = useState(false);
  const [grid, setGrid] = useState(true);
  const [feature, setFeature] = useState<number | null>(() => placeFromHash() ? null : randomDiscoveryIndex());
  const [book, setBook] = useState<'journeys' | 'passport' | 'daily' | null>(null);
  const [daylight, setDaylight] = useState(true);
  const [size, setSize] = useState<{ place: Place; over?: Place }>();
  const [passport, setPassport] = useState(savedPassport);
  const [reach, setReach] = useState(false);
  const almanac = useLoaded(loadAlmanac);
  const visas = useLoaded(passport || book === 'passport' ? loadVisas : false);
  const rules = passport && visas?.passports[passport.iso2];
  const reachable = useMemo(() => reach && passport && rules
    ? { home: passport.iso2, free: codes(rules[0]), easy: codes(rules[1]) } : null, [reach, passport, rules]);
  const [trip, setTrip] = useState<{ route: Journey; step: number }>();
  const [visits, setVisits] = useState(loadVisits);
  const [saved, setSaved] = useState(true);
  const [stamp, setStamp] = useState<Visit>();
  const explored = useMemo(() => new Set(visits.map(v => v.country.iso2)), [visits]);
  const preview = feature !== null ? discoveries[feature] : null;

  useEffect(() => {
    if (!stamp) return;
    const timer = window.setTimeout(() => setStamp(undefined), 2200);
    return () => clearTimeout(timer);
  }, [stamp]);

  // Keep the address in step with the open place, so that a link and the Back button work.
  useEffect(() => {
    const hash = selected ? `#/${selected.iso2}` : '';
    document.title = selected ? `${selected.name} · ${siteTitle}` : siteTitle;
    if (location.hash !== hash && (hash || placeFromHash())) {
      history.pushState(null, '', hash || location.pathname + location.search);
    }
  }, [selected]);
  useEffect(() => {
    function navigate() {
      const place = placeFromHash();
      if (place && place !== selected) visit(place);
      else if (!place && selected) close();
    }
    window.addEventListener('popstate', navigate);
    return () => window.removeEventListener('popstate', navigate);
  });
  // A place opened from a link also earns its stamp.
  useEffect(() => {
    if (selected) visit(selected);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Fetch the page of the featured place before the reader asks for it.
  useEffect(() => {
    if (preview) loadDossier(preview.country).catch(() => {});
  }, [preview]);

  function visit(country: Place, section?: FocusSection, route?: Journey, step = 0) {
    setBook(null);
    setSize(undefined);
    setReach(false);
    setFeature(null);
    setSelected(country);
    setTrip(route && { route, step });
    setFocus(section);
    setOrbit(false);
    setSheet('half');
    setStamp(undefined);
    if (explored.has(country.iso2)) return;
    const today = new Date();
    const date = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const entry = { country, date };
    const updated = [entry, ...visits];
    setVisits(updated);
    setStamp(entry);
    try {
      localStorage.setItem(passportKey, JSON.stringify(updated.map(v => ({ code: v.country.iso2, date: v.date }))));
      setSaved(true);
    } catch {
      setSaved(false);
    }
  }

  // During a size comparison, a place chosen on the globe or in search receives the outline.
  function choose(country: Place) {
    if (!size) return visit(country);
    setSize({ place: size.place, over: country });
    globe.current?.flyTo(country.lat, country.lng, 1.7);
  }

  function goToStop(route: Journey, step: number) {
    const stop = route.stops[step];
    visit(stop, route.section === 'story' && stop.iso2 === 'VN' ? 'fact' : route.section, route, step);
  }

  function surprise() {
    const next = getRandomCountry(explored, selected?.iso2);
    if (next) visit(next);
  }

  function close() {
    setTrip(undefined);
    setSelected(null);
    setStamp(undefined);
    setOrbit(false);
  }

  function compare(place: Place) {
    close();
    setFeature(null);
    setReach(false);
    setSheet('half');
    setSize({ place });
  }

  function travelWith(place: Place | undefined) {
    setPassport(place);
    try {
      if (place) localStorage.setItem(citizenshipKey, place.iso2);
      else localStorage.removeItem(citizenshipKey);
    } catch { /* The choice lasts for this visit only. */ }
    setReach(!!place);
    if (!place) return;
    close();
    setBook(null);
    setFeature(null);
    setSize(undefined);
    setSheet('half');
    // Turn to the home country after the globe has moved back to its full-screen position.
    window.setTimeout(() => globe.current?.flyTo(place.lat, place.lng, 2.2), 80);
  }

  function reset() {
    close();
    setSize(undefined);
    setReach(false);
    const next = randomDiscoveryIndex();
    setFeature(next);
    setRegion('All');
    if (next === feature) globe.current?.resetView();
  }

  useEffect(() => {
    function keydown(e: KeyboardEvent) {
      if (book || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey ||
          e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === 'Escape') {
        if (size) setSize(undefined);
        else if (reach) setReach(false);
        else if (selected) close();
        else setFeature(null);
      }
      if (!e.repeat && e.key.toLowerCase() === 'r') surprise();
    }
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  });

  return (
    <main className={`atlas ${selected ? 'reading' : ''} ${trip ? 'travelling' : ''} sheet-${sheet}`}>
      <GlobeCanvas ref={globe} countries={ALL_COUNTRIES} selectedCountry={selected}
        previewCountry={preview?.country} journey={trip?.route.stops} sheetPosition={sheet}
        exploredIso2s={explored} regionFilter={region} autoRotate={orbit} showGrid={grid}
        showDaylight={daylight} pins={selected ? almanac?.[selected.iso2]?.sites : undefined}
        ghost={size?.place} ghostOver={size?.over} reach={reachable}
        onGhostDrag={() => setSize(current => current && { place: current.place })}
        onSelectCountry={code => {
          const country = getCountryByIso2(code);
          if (country) choose(country);
        }}
        onCameraMove={({ lat, lng, altitude }) => {
          if (coordinates.current) coordinates.current.value =
            `${Math.abs(lat).toFixed(1)}°${lat >= 0 ? 'N' : 'S'}  ${Math.abs(lng).toFixed(1)}°${lng >= 0 ? 'E' : 'W'}  ·  Alt ${altitude.toFixed(2)}`;
        }}
      />
      <LeftHudRail explored={explored} region={region} setRegion={setRegion}
        select={choose} surprise={surprise} openBook={setBook} reset={reset} />
      {preview && feature !== null && !size && !reachable && <Postcard index={feature}
        onTurn={i => { setOrbit(false); setFeature(i); }}
        onOpen={() => visit(preview.country, preview.section)}
        onDismiss={() => setFeature(null)} />}
      {!selected && !preview && !size && !reachable && <button className="restore-notes night-glass" onClick={() => setFeature(randomDiscoveryIndex())}>
        <BookOpen size={16} /> Field notes
      </button>}
      <TelemetryBar globe={globe} coordinates={coordinates} reset={reset}
        orbit={orbit} grid={grid} toggleOrbit={() => setOrbit(!orbit)} toggleGrid={() => setGrid(!grid)}
        daylight={daylight} toggleDaylight={() => setDaylight(!daylight)} />
      <CountryDossier country={selected}
        exploredIso2s={explored} onClose={close} onSelectCountry={visit}
        almanac={almanac} visas={visas} passport={passport} onCompare={compare}
        sheetPosition={sheet} onSheetPositionChange={setSheet} focusSection={focus} />
      {trip && <JourneyBar {...trip} onEnd={close}
        onMove={step => goToStop(trip.route, step)} />}
      {size && <ModeBar title={`Size of ${size.place.name}`} onEnd={() => setSize(undefined)}>
        {sizeNote(size.place, size.over, almanac)}
      </ModeBar>}
      {reachable && passport && <ModeBar title={`With a passport from ${passport.name}`} onEnd={() => setReach(false)}>
        <b className="key free" /> {reachable.free.size} places need no visa. <b className="key easy" /> {reachable.easy.size} more
        give a visa on arrival or online. Dark places need a visa first, or the data does not cover them. Check official advice before you travel.
      </ModeBar>}
      {book === 'daily' ? <DailyChallenge onVisit={visit} onClose={() => setBook(null)} />
        : book && <Collection kind={book} visits={visits} saved={saved} onChoose={visit}
          visas={visas} passport={passport} onReach={travelWith}
          onClose={() => setBook(null)} onStart={route => goToStop(route, 0)} />}
      {stamp && <div role="status" key={stamp.country.iso2} className="stamp-flash">
        <span className="sr-only">{stamp.country.name} added to your passport</span>
        <StampArt country={stamp.country} date={stampDate(stamp.date)} />
      </div>}
    </main>
  );
}
