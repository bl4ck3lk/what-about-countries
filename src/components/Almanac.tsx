import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, CalendarDays, Landmark, Moon, Pause, Play, Radio as RadioIcon, Scaling, Sun } from 'lucide-react';
import { ALL_COUNTRIES, isTerritory } from '../data/countries';
import { codes, compact, loadHolidays, localDate, nextHoliday, type Almanac, type Visas } from '../data/almanac';
import { isDaytime } from '../data/sun';
import type { Place } from '../types/country';
import { useLoaded } from './useLoaded';

const external = { target: '_blank', rel: 'noopener noreferrer' };

export function RightNow({ place, almanac }: { place: Place; almanac?: Almanac }) {
  const [now, setNow] = useState(() => new Date());
  const holidays = useLoaded(loadHolidays);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);
  const tz = almanac?.tz;
  if (!tz) return null;
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit' }).format(now);
  const holiday = nextHoliday(holidays?.[place.iso2], localDate(tz, now));
  const day = holiday && new Date(holiday.date).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' });
  return (
    <p className="right-now">
      <span>{isDaytime(place.lat, place.lng, now) ? <Sun aria-label="Day" /> : <Moon aria-label="Night" />}
        {time} in {place.capital}</span>
      {holiday && <span><CalendarDays aria-hidden="true" />
        {holiday.today ? 'Public holiday today: ' : `Next public holiday, ${day}: `}{holiday.name}</span>}
    </p>
  );
}

// The sovereign state with the closest value, if it is within 15%.
function similar(place: Place, all: Record<string, Almanac>, key: 'pop' | 'area') {
  const value = all[place.iso2]?.[key];
  if (!value) return;
  let best: Place | undefined;
  let gap = Math.log(1.15);
  for (const other of ALL_COUNTRIES) {
    const theirs = all[other.iso2]?.[key];
    if (other === place || isTerritory(other) || !theirs) continue;
    const distance = Math.abs(Math.log(theirs / value));
    if (distance < gap) [best, gap] = [other, distance];
  }
  return best;
}

export function visaRule(visas: Visas | undefined, passport: Place | undefined, place: Place) {
  const rules = passport && visas?.passports[passport.iso2];
  if (!rules || !visas.passports[place.iso2] || passport === place) return;
  return codes(rules[0]).has(place.iso2) ? 'no visa is needed'
    : codes(rules[1]).has(place.iso2) ? 'a visa on arrival or an online visa is available'
    : 'a visa is needed before travel';
}

export function Facts({ place, all, visas, passport, onCompare }: {
  place: Place; all: Record<string, Almanac>; visas?: Visas; passport?: Place; onCompare: () => void;
}) {
  const facts = all[place.iso2] ?? {};
  const people = similar(place, all, 'pop');
  const size = similar(place, all, 'area');
  const rule = visaRule(visas, passport, place);
  const rows = [
    facts.pop && ['People', compact(facts.pop), people && `about as many as ${people.name}`],
    facts.area && ['Area', compact(facts.area) + ' km²', size && `about the size of ${size.name}`],
    facts.life && ['Life expectancy', facts.life + ' years'],
    facts.online && ['Use the internet', Math.round(facts.online) + '%'],
    facts.urban && ['Live in towns and cities', Math.round(facts.urban) + '%'],
  ].filter(Boolean) as [string, string, string?][];
  if (!rows.length) return null;
  return (
    <section tabIndex={-1} data-section="facts" aria-label="At a glance" className="country-facts">
      <h3>At a glance</h3>
      <dl>{rows.map(([label, value, note]) => (
        <div key={label}><dt>{label}</dt><dd>{value}{note && <small>{note}</small>}</dd></div>
      ))}</dl>
      {rule && <p className="visa-rule">With a passport from {passport!.name}, {rule}. Check official advice before you travel.</p>}
      {facts.area && !place.noOutline && <button type="button" className="outline-action" onClick={onCompare}>
        <Scaling aria-hidden="true" /> Compare size on the globe
      </button>}
      <p className="source">World Bank Open Data{facts.year ? `, ${facts.year}` : ''}.{rule && ` Visa rules: Passport Index, ${visas!.fetched}.`}</p>
    </section>
  );
}

export function Heritage({ place, almanac }: { place: Place; almanac?: Almanac }) {
  const [all, setAll] = useState(false);
  const sites = almanac?.sites ?? [];
  if (!sites.length) return null;
  return (
    <section aria-label="World Heritage" className="country-heritage">
      <h3>World Heritage</h3>
      <p>{place.name} has {sites.length === 1 ? 'one place' : `${sites.length} places`} on the UNESCO World Heritage List. Orange pins mark {sites.length === 1 ? 'it' : 'them'} on the globe.</p>
      <ul>{(all ? sites : sites.slice(0, 5)).map(([id, name]) => (
        <li key={id}><a {...external} href={`https://whc.unesco.org/en/list/${id}`}>
          <Landmark aria-hidden="true" /> <span>{name}</span> <ArrowUpRight aria-hidden="true" />
        </a></li>
      ))}</ul>
      {!all && sites.length > 5 && <button type="button" className="outline-action" onClick={() => setAll(true)}>
        Show all {sites.length}
      </button>}
    </section>
  );
}

export function ReadMore({ almanac }: { almanac?: Almanac }) {
  if (!almanac?.wiki && !almanac?.voyage) return null;
  const link = (site: string, title: string) => `https://en.${site}.org/wiki/${encodeURIComponent(title.replaceAll(' ', '_'))}`;
  return (
    <section aria-label="Read more" className="country-more">
      <h3>Read more</h3>
      <div className="pick-links">
        {almanac.wiki && <a {...external} href={link('wikipedia', almanac.wiki)}>Wikipedia <ArrowUpRight /></a>}
        {almanac.voyage && <a {...external} href={link('wikivoyage', almanac.voyage)}>Wikivoyage travel guide <ArrowUpRight /></a>}
      </div>
    </section>
  );
}

interface Station { stationuuid: string; name: string; url_resolved: string; tags: string; hls: number }

// The directory publishes its servers by name. Accept only its own hosts.
const radioHost = /^[a-z0-9-]+\.api\.radio-browser\.info$/;

async function findStations(iso2: string) {
  const servers: { name: string }[] = await (await fetch('https://all.api.radio-browser.info/json/servers')).json();
  const hosts = [...new Set(servers.map(server => server.name))].filter(name => radioHost.test(name))
    .sort(() => Math.random() - .5);
  for (const host of hosts) {
    try {
      const response = await fetch(`https://${host}/json/stations/search?countrycode=${iso2}` +
        '&order=clickcount&reverse=true&hidebroken=true&is_https=true&limit=15');
      if (!response.ok) continue;
      const stations: Station[] = await response.json();
      // Browsers other than Safari cannot play HLS streams in an audio element.
      return { host, stations: stations.filter(s => !s.hls && s.url_resolved.startsWith('https://')).slice(0, 5) };
    } catch { /* Try the next server. */ }
  }
  throw new Error('No radio directory server answered');
}

export function Radio({ place }: { place: Place }) {
  const [result, setResult] = useState<'idle' | 'loading' | 'failed' | Awaited<ReturnType<typeof findStations>>>('idle');
  const [playing, setPlaying] = useState<string>();
  const [broken, setBroken] = useState<string>();
  const audio = useRef<HTMLAudioElement>(null);

  function find() {
    setResult('loading');
    findStations(place.iso2).then(setResult, () => setResult('failed'));
  }
  function toggle(station: Station, host: string) {
    const player = audio.current!;
    setBroken(undefined);
    if (playing === station.stationuuid) {
      player.pause();
      setPlaying(undefined);
      return;
    }
    player.src = station.url_resolved;
    setPlaying(station.stationuuid);
    player.play().catch(() => {
      setPlaying(current => current === station.stationuuid ? undefined : current);
      setBroken(station.stationuuid);
    });
    // The directory asks clients to report each play. It ranks stations by these counts.
    fetch(`https://${host}/json/url/${station.stationuuid}`).catch(() => {});
  }

  return (
    <section aria-label="Local radio" className="country-radio">
      <h3>On the radio now</h3>
      {typeof result === 'string' ? <>
        <p>Listen to a live station from {place.name}. The list comes from the Radio Browser community directory, and the stream comes from the station.</p>
        <button type="button" className="outline-action" disabled={result === 'loading'} onClick={find}>
          <RadioIcon aria-hidden="true" /> {result === 'loading' ? 'Looking for stations…' : 'Find stations'}
        </button>
        {result === 'failed' && <p role="status">The directory did not answer. Try again later.</p>}
      </> : result.stations.length ? <ul>{result.stations.map(station => (
        <li key={station.stationuuid}>
          <button type="button" aria-pressed={playing === station.stationuuid} onClick={() => toggle(station, result.host)}>
            {playing === station.stationuuid ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
            <span>{station.name.trim() || 'Unnamed station'}
              <small>{broken === station.stationuuid ? 'This stream did not start.' : station.tags.split(',').slice(0, 3).join(' · ')}</small>
            </span>
          </button>
        </li>
      ))}</ul> : <p role="status">The directory lists no station that a browser can play for {place.name}.</p>}
      <audio ref={audio} onError={() => { if (playing) { setBroken(playing); setPlaying(undefined); } }} />
    </section>
  );
}
