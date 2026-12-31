import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { PlaceMap, Profile, WorldValues } from '../atlas/data';
import { inText, sentence } from '../atlas/format';
import { routePath, type Route, type Subject } from '../atlas/route';
import type { Loaded } from '../atlas/useFile';
import type { Almanac } from '../data/almanac';
import type { Place } from '../types/country';
import { About } from './About';
import { Culture } from './Culture';
import { Economy } from './Economy';
import { Energy } from './Energy';
import { Farming } from './Farming';
import { Finance } from './Finance';
import { Land } from './Land';
import { Overview } from './Overview';
import { Passport } from './Passport';
import { People } from './People';
import { RegionCard } from './RegionCard';
import { Regions } from './Regions';
import { TownCard } from './TownCard';
import { Transport } from './Transport';
import { Ranking, Start } from './World';
import { PanelContext, type PanelState } from './context';

const PAGES: Record<Subject, () => ReactNode> = {
  overview: Overview, land: Land, people: People, economy: Economy, finance: Finance, farming: Farming, energy: Energy, transport: Transport, regions: Regions, culture: Culture,
};

/** Subjects that can be empty for an uninhabited place */
const FIGURES: Subject[] = ['people', 'economy', 'finance', 'farming', 'energy', 'transport'];

interface Props extends Omit<PanelState, 'country' | 'profile' | 'map' | 'compare' | 'onCompare'> {
  country?: Place; profile: Loaded<Profile>; map: Loaded<PlaceMap>; almanac?: Record<string, Almanac>;
  region?: number; town?: number; world: Loaded<WorldValues>; year?: number; onYear: (year?: number) => void;
}

/** The text and figures beside the map. */
export function Panel({ route, country, profile, map, region, town, year, onYear, ...shared }: Props) {
  const box = useRef<HTMLElement>(null);
  const [compare, setCompare] = useState<string[]>([]);
  const at = [routePath(route), route.missing].join();
  const shown = useRef(at);
  // A new page starts at its top, and the keyboard continues there.
  useEffect(() => {
    if (shown.current === at) return;
    shown.current = at;
    box.current?.scrollTo(0, 0);
    if (matchMedia('(width < 900px)').matches) window.scrollTo(0, 0);
    const active = document.activeElement;
    if (!active || active === document.body || box.current?.contains(active)) box.current?.focus({ preventScroll: true });
  }, [at]);

  return (
    <main id="content" ref={box} className={`panel about-${route.about ? 'data' : country ? route.subject : 'world'}`} tabIndex={-1}>
      {route.missing ? <Missing /> : route.about ? <About /> : route.passport ? <Passport still={shared.still} /> : !country ? route.stat ? <Ranking stat={route.stat} world={shared.world} year={year} onYear={onYear} /> : <Start />
        : profile.failed ? <Failed name={country.name} retry={profile.retry} />
        : !profile.value ? <Waiting name={country.name} />
        : <PanelContext.Provider value={{ ...shared, route, country, profile: profile.value, map: map.value, compare, onCompare: setCompare }}>
          <Page route={route} country={country} map={map} region={region} town={town} />
        </PanelContext.Provider>}
    </main>
  );
}

function Page({ route, country, map, region, town }: { route: Route; country: Place; map: Loaded<PlaceMap>; region?: number; town?: number }) {
  if (route.region || route.city) {
    if (map.failed) return <Failed name={country.name} retry={map.retry} />;
    if (!map.value) return <Waiting name={country.name} />;
    if (region !== undefined) return <RegionCard key={region} index={region} />;
    if (town !== undefined) return <TownCard key={town} index={town} />;
    return <><h1>Not found</h1><p className="lead">{sentence(inText(country.name))} has no {route.region ? 'region' : 'city or town'} with the address “{route.region ?? route.city}”.</p><p><a className="text-link" href={routePath({ cc: country.iso2, subject: 'regions' })}>All regions and cities of {inText(country.name)}</a></p></>;
  }
  const Subject = PAGES[route.subject];
  return (
    <>
      <Subject key={country.iso2 + route.subject} />
      {/* Shown by the style sheet when the page above has no content. */}
      {FIGURES.includes(route.subject) && <p className="nothing">The sources of this atlas give no figures on this subject here.</p>}
      {map.failed && route.subject !== 'finance' && <p role="alert" className="note">The regions, cities and sites of {inText(country.name)} did not load. <button type="button" className="quiet" onClick={map.retry}>Try again</button></p>}
    </>
  );
}
const Missing = () => <><h1>Page not found</h1><p className="lead">No page of the atlas has this address.</p><p>Search for a country, a region, a city or a statistic, or go to the <a className="text-link" href="/">start page</a>.</p></>;
const Waiting = ({ name }: { name: string }) => <><h1>{name}</h1><p role="status" className="soft">Loading the figures…</p></>;
const Failed = ({ name, retry }: { name: string; retry: () => void }) => <><h1>{name}</h1><p role="alert">The figures did not load. Check your connection. <button type="button" className="action" onClick={retry}>Try again</button></p></>;
