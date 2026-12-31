import { useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { track } from '../atlas/analytics';
import type { Place } from '../types/country';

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

/** Live stations. Nothing is asked from the directory before the reader presses the button. */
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
    player.play().then(() => track('radio_started'), () => {
      setPlaying(current => current === station.stationuuid ? undefined : current);
      setBroken(station.stationuuid);
    });
    // The directory asks clients to report each play. It ranks stations by these counts.
    fetch(`https://${host}/json/url/${station.stationuuid}`).catch(() => {});
  }

  return (
    <>
      {typeof result === 'string' ? <>
        <p>Listen to a live station from {place.name}. The list comes from the Radio Browser community directory, and the stream comes from the station.</p>
        <button type="button" className="action" disabled={result === 'loading'} onClick={find}>{result === 'loading' ? 'Looking for stations…' : 'Find stations'}</button>
        {result === 'failed' && <p role="status">The directory did not answer. Try again later.</p>}
      </> : result.stations.length ? <ul className="stations">{result.stations.map(station => (
        <li key={station.stationuuid}>
          <button type="button" aria-pressed={playing === station.stationuuid} onClick={() => toggle(station, result.host)}>
            {playing === station.stationuuid ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
            <span>{station.name.trim() || 'Unnamed station'}
              <small>{broken === station.stationuuid ? 'This stream did not start.' : station.tags.split(',').slice(0, 3).join(', ')}</small>
            </span>
          </button>
        </li>
      ))}</ul> : <p role="status">The directory lists no station that a browser can play for {place.name}.</p>}
      <audio ref={audio} onError={() => { if (playing) { setBroken(playing); setPlaying(undefined); } }} />
    </>
  );
}
