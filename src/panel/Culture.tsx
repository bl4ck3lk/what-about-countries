import { useEffect, useState } from 'react';
import { fullDate, inText } from '../atlas/format';
import { CulturalPicks } from '../components/CulturalPicks';
import { PhraseBook } from '../components/PhraseBook';
import { Radio } from '../components/Radio';
import { useLoaded } from '../components/useLoaded';
import { codes, loadHolidays, loadVisas, localDate, visaRule } from '../data/almanac';
import { ALL_COUNTRIES, getCountryByIso2, loadDossier, peekDossier } from '../data/countries';
import type { Place } from '../types/country';
import { usePanel } from './context';
import { Heritage } from './Heritage';
import { Topic } from './Texts';
import { Part, external } from './parts';

/** The written page of a country: undefined while it loads, null when the download failed. */
function useDossier(place: Place) {
  const [failed, setFailed] = useState(false), [, refresh] = useState(0), full = peekDossier(place);
  useEffect(() => {
    if (full || failed) return;
    let live = true;
    loadDossier(place).then(() => { if (live) refresh(n => n + 1); }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [place, full, failed]);
  return { full: full ?? (failed ? null : undefined), retry: () => setFailed(false) };
}

export function Culture() {
  const { country, map } = usePanel(), { full, retry } = useDossier(country);
  return (
    <>
      <h1>Culture</h1>
      <p className="lead">Official {country.officialLanguages.length === 1 ? 'language' : 'languages'}: {country.officialLanguages.join(', ')}.</p>
      <Topic id="culture" />
      {full === undefined && <p role="status" className="soft">Loading the phrases and stories…</p>}
      {full === null && <p role="alert">The phrases and stories did not load. Check your connection. <button type="button" className="quiet" onClick={retry}>Try again</button></p>}
      {full && <>
        <Part title="Good to know">
          <div className="prose"><p>{full.insiderKnowledge}</p><p>{full.curiousFact}</p></div>
          <p className="source">Written for this atlas. The notes here, on the phrases and on the film, book and song have no listed source.</p>
        </Part>
        <Part title="Phrases"><PhraseBook country={full} /></Part>
        <Part title="Film, book and song"><CulturalPicks country={full} /></Part>
      </>}
      <Heritage sites={(map?.heritage ?? []).map(site => ({ site }))} regions />
      <Holidays />
      <Visiting />
      <Part title="Radio"><Radio key={country.iso2} place={country} /></Part>
    </>
  );
}

function Holidays() {
  const { country, almanac, still } = usePanel();
  const all = useLoaded(loadHolidays), tz = almanac?.[country.iso2]?.tz ?? 'UTC', today = localDate(tz, new Date());
  const next = Object.entries(all?.[country.iso2] ?? {}).filter(([date]) => date >= today).sort().slice(0, 10);
  if (!next.length || still) return null;
  return (
    <Part title="Next public holidays">
      <dl className="facts dates">{next.map(([date, name]) => <div key={date}><dt>{new Date(date).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</dt><dd>{name.replaceAll("'", '’')}</dd></div>)}</dl>
      <p className="source">Source: <a {...external} href="https://date.nager.at/">Nager.Date</a>, holidays of the whole country. Regions can have more.</p>
    </Part>
  );
}

const PASSPORT = 'wac_citizenship';
const stored = () => { try { return getCountryByIso2(localStorage.getItem(PASSPORT)); } catch { return undefined; } };

function Visiting() {
  const { country } = usePanel(), visas = useLoaded(loadVisas), [own, setOwn] = useState(stored);
  if (!visas?.passports[country.iso2]) return null;
  const rule = visaRule(visas, own, country), [free, online] = visas.passports[country.iso2].map(list => codes(list).size);
  function choose(code: string) {
    setOwn(getCountryByIso2(code));
    try { if (code) localStorage.setItem(PASSPORT, code); else localStorage.removeItem(PASSPORT); } catch { /* The choice then lasts for this visit only. */ }
  }
  return (
    <Part title="Visas">
      <label className="field">Your passport
        <select value={own?.iso2 ?? ''} onChange={e => choose(e.target.value)}>
          <option value="">Choose a country</option>
          {ALL_COUNTRIES.filter(c => visas.passports[c.iso2]).map(c => <option key={c.iso2} value={c.iso2}>{c.name}</option>)}
        </select>
      </label>
      {rule && <p>With a passport of {inText(own!.name)}, {rule} for {inText(country.name)}.</p>}
      <p>A passport of {inText(country.name)} opens {free} places without a visa and {online} more with a visa on arrival or online.</p>
      <p className="source">Source: Passport Index, {fullDate(visas.fetched)}. Check official advice before you travel. Your choice stays in this browser.</p>
    </Part>
  );
}
