import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen } from 'lucide-react';
import { GlobeCanvas } from './components/GlobeCanvas';
import { LeftHudRail } from './components/LeftHudRail';
import { CountryDossier } from './components/CountryDossier';
import { TelemetryBar } from './components/TelemetryBar';
import { Collection, JourneyBar, Postcard } from './components/Explorer';
import { StampArt } from './components/CountryArt';
import { ALL_COUNTRIES, getCountryByIso2, getRandomCountry } from './data/countries';
import { discoveries, loadVisits, passportKey, randomDiscoveryIndex, stampDate, type FocusSection, type Journey, type Visit } from './data/explore';
import type { CountryDossier as Place, GlobeHandle, RegionFilter } from './types/country';

export default function App() {
  const globe = useRef<GlobeHandle>(null);
  const coordinates = useRef<HTMLOutputElement>(null);
  const [selected, setSelected] = useState<Place | null>(null);
  const [focus, setFocus] = useState<FocusSection>();
  const [sheet, setSheet] = useState<'collapsed' | 'half' | 'expanded'>('half');
  const [region, setRegion] = useState<RegionFilter>('All');
  const [orbit, setOrbit] = useState(false);
  const [grid, setGrid] = useState(true);
  const [feature, setFeature] = useState<number | null>(randomDiscoveryIndex);
  const [book, setBook] = useState<'journeys' | 'passport' | null>(null);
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

  function visit(country: Place, section?: FocusSection, route?: Journey, step = 0) {
    setBook(null);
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

  function reset() {
    close();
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
        if (selected) close();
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
        onSelectCountry={code => {
          const country = getCountryByIso2(code);
          if (country) visit(country);
        }}
        onCameraMove={({ lat, lng, altitude }) => {
          if (coordinates.current) coordinates.current.value =
            `${Math.abs(lat).toFixed(1)}°${lat >= 0 ? 'N' : 'S'}  ${Math.abs(lng).toFixed(1)}°${lng >= 0 ? 'E' : 'W'}  ·  Alt ${altitude.toFixed(2)}`;
        }}
      />
      <LeftHudRail explored={explored} region={region} setRegion={setRegion}
        select={visit} surprise={surprise} openBook={setBook} reset={reset} />
      {preview && feature !== null && <Postcard index={feature}
        onTurn={i => { setOrbit(false); setFeature(i); }}
        onOpen={() => visit(preview.country, preview.section)}
        onDismiss={() => setFeature(null)} />}
      {!selected && !preview && <button className="restore-notes night-glass" onClick={() => setFeature(randomDiscoveryIndex())}>
        <BookOpen size={16} /> Field notes
      </button>}
      <TelemetryBar globe={globe} coordinates={coordinates} reset={reset}
        orbit={orbit} grid={grid} toggleOrbit={() => setOrbit(!orbit)} toggleGrid={() => setGrid(!grid)} />
      {selected && <CountryDossier country={selected} isExplored={explored.has(selected.iso2)}
        exploredIso2s={explored} onClose={close} onSelectCountry={visit}
        sheetPosition={sheet} onSheetPositionChange={setSheet} focusSection={focus} />}
      {trip && <JourneyBar {...trip} onEnd={close}
        onMove={step => goToStop(trip.route, step)} />}
      {book && <Collection kind={book} visits={visits} saved={saved} onChoose={visit}
        onClose={() => setBook(null)} onStart={route => goToStop(route, 0)} />}
      {stamp && <div role="status" key={stamp.country.iso2} className="stamp-flash">
        <span className="sr-only">{stamp.country.name} added to your passport</span>
        <StampArt country={stamp.country} date={stampDate(stamp.date)} />
      </div>}
    </main>
  );
}
