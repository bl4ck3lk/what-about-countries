import { Fragment } from 'react';
import { REGIMES, goodName, isCapital, type CountryFacts } from '../atlas/data';
import { closed, inText, ordinal, percent, sentence, whole } from '../atlas/format';
import { routePath } from '../atlas/route';
import { Bars } from '../charts/Bars';
import { Flag, flagUrl } from '../components/Flag';
import { COUNTRY_BY_ISO2, getNearbyCountries, isTerritory } from '../data/countries';
import { LocalTime } from './LocalTime';
import { OwnStamp } from './Passport';
import { usePanel } from './context';
import { Stats } from './Stats';
import { BoxSource, Topic } from './Texts';
import { Facts, GoodMark, LENGTHS, Part, Source, external, scriptOf, told } from './parts';

const KEY = ['pop', 'area', 'gdp', 'gdppcppp', 'growth', 'hdi', 'life', 'urban'];
const RULE = ['voice', 'stability', 'effectiveness', 'regulation', 'ruleoflaw', 'corruption', 'womenmp'];
const FORCES = ['military', 'troops'];

export function Overview() {
  const { country, profile, map, almanac, towns } = usePanel();
  const f = profile.facts, own = almanac?.[country.iso2], parliament = f.parliament;
  const local = f.local?.split(' / ').filter(n => n !== country.name && n !== f.official);
  // One capital is a link to its card. Where the answer needs more words, the profile has them.
  const seat = map?.towns?.findIndex(isCapital) ?? -1;
  const wiki = (site: string, title: string) => `https://en.${site}.org/wiki/${encodeURIComponent(title.replaceAll(' ', '_'))}`;
  return (
    <>
      <header className="place-head">
        <img src={flagUrl(country.iso2)} alt={`Flag of ${inText(country.name)}`} />
        <div>
          <h1>{country.name}</h1>
          {f.official && f.official !== country.name && <p>{f.official}</p>}
          {!!local?.length && <p lang={scriptOf(country.iso2)}>{local.map((n, i) => <Fragment key={n}>{i > 0 && ', '}<bdi>{n}</bdi></Fragment>)}</p>}
        </div>
        <OwnStamp />
      </header>
      {profile.texts?.about ? <Topic id="about" limit={320} /> : <p className="lead">{closed(country.subregion)}{isTerritory(country) && ` ${closed(country.sovereignty)}`}</p>}
      {map?.status && <p className="note">{map.status}</p>}
      <LocalTime />

      <Stats ids={KEY} />
      <Leads />

      <Part title="History">
        <Topic id="history" limit={620} />
        <Dates dates={f.dates} />
      </Part>
      <Part title="Government">
        <Topic id="politics" limit={360} />
        <Facts rows={[
          ['Form of government', told(f.government)],
          ['Democracy', f.regime && <>{f.regime[0]}<small>{REGIMES[f.regime[0]]} Classification by the <a href="https://v-dem.net/" {...external}>V-Dem Institute</a> for {f.regime[1]}</small></>],
          ['Capital', f.capital ?? (seat >= 0 && <a href={routePath({ cc: country.iso2, subject: 'overview', city: towns[seat] })}>{map!.towns![seat][0]}</a>)],
          ['Regions', f.divisions && sentence(f.divisions)],
          ['Parliament', parliament && <>{parliament.name}{parliament.houses && <small>Two houses: {parliament.houses.join(' and ')}</small>}</>],
          ['Member of', f.memberships && <>{f.memberships}<small>Main organisations, December 2026</small></>],
        ]} />
        <BoxSource wikidata />
      </Part>
      {RULE.some(id => profile.now[id]) && <Part title="How well it is governed">
        <p>World Bank percentile ranks: 0 is the lowest country and 100 the highest. They combine surveys of citizens, companies and experts.</p>
        <Stats ids={RULE} />
      </Part>}
      <Part title="Armed forces"><Stats ids={FORCES} /></Part>

      {(profile.texts?.name || profile.texts?.flag || f.demonym || f.motto || f.anthem) && <Part title="Name and symbols">
        <Topic id="name" limit={300} />
        {(f.demonym || f.motto || f.anthem) && <>
          <Facts rows={[['People are called', f.demonym], ['Motto', f.motto], ['Anthem', f.anthem]]} />
          <BoxSource wikidata />
        </>}
        {profile.texts?.flag && <><h3>Flag</h3><Topic id="flag" limit={300} /></>}
      </Part>}

      <Neighbours />
      {(own?.wiki || own?.voyage) && <Part title="Read more">
        <ul className="places">
          {own.wiki && <li><a {...external} href={wiki('wikipedia', own.wiki)}>Wikipedia</a></li>}
          {own.voyage && <li><a {...external} href={wiki('wikivoyage', own.voyage)}>Wikivoyage travel guide</a></li>}
        </ul>
      </Part>}
    </>
  );
}

/** The dates that made the country */
function Dates({ dates }: { dates: CountryFacts['dates'] }) {
  if (!dates) return null;
  return (
    <>
      <h3>{dates.about ?? 'Dates'}</h3>
      <dl className="facts dates">{dates.rows.map(([event, date], i) => <div key={i}><dt>{date}</dt><dd>{event}</dd></div>)}</dl>
      {dates.own ? <p className="source">These dates were written for this atlas.</p> : <BoxSource />}
    </>
  );
}

const km = (v: number) => `${v < 10 ? v : whole(v)} km`;

function Neighbours() {
  const { country, profile: { facts: { borders, coast } } } = usePanel();
  const places = (list: NonNullable<typeof borders>) => list.flatMap(([cc, length, note]) => { const place = COUNTRY_BY_ISO2.get(cc); return place ? [{ place, length, note }] : []; });
  return (
    <Part title={borders ? 'Neighbours' : 'Nearby'}>
      {borders ? <>
        <p>{coast ? `The coast is about ${km(coast)} long.` : 'The country has no sea coast.'}</p>
        <Bars bars={places(borders).map(({ place, length, note }) => ({ key: place.iso2, value: length ?? 0, text: length === null ? '' : km(length), note, label: <a href={routePath({ cc: place.iso2, subject: 'overview' })}><Flag place={place} />{place.name}</a> }))} />
        <Source names={['overture']}>Lengths: {LENGTHS}</Source>
      </> : <ul className="places">{getNearbyCountries(country, 8).map(c => <li key={c.iso2}><a href={routePath({ cc: c.iso2, subject: 'overview' })}><Flag place={c} />{c.name}</a></li>)}</ul>}
    </Part>
  );
}

const SECTION = { farm: 'farming', mine: 'energy', energy: 'energy' } as const;
const ELECTRICITY = new Set(['Hydropower', 'Nuclear power', 'Wind power', 'Solar power']);
/** What the country produces that counts in the world, in order of its share. */
function Leads() {
  const { country, profile } = usePanel();
  const leads = (profile.leads ?? []).slice(0, 10).sort((a, b) => b[3] - a[3]);
  if (!leads.length) return null;
  return (
    <Part title="What it produces for the world">
      <Bars most={Math.max(10, ...leads.map(l => l[3]))} bars={leads.map(([kind, key, rank, share]) => ({
        key: kind + key, value: share, text: percent(share),
        label: <a href={routePath({ cc: country.iso2, subject: SECTION[kind] })}>{kind === 'mine' && <GoodMark good={key} />}{kind === 'mine' ? profile.minerals?.find(m => m[0] === key)?.[1] ?? goodName(key) : key}</a>,
        note: rank === 1 ? 'largest producer' : `${ordinal(rank)} largest producer`,
      }))} />
      <Source names={[...(leads.some(l => l[0] === 'farm') ? ['fao' as const] : []), ...(leads.some(l => l[0] === 'mine') ? ['usgs' as const] : []), ...(leads.some(l => l[0] === 'energy' && !ELECTRICITY.has(l[1])) ? ['eia' as const] : []), ...(leads.some(l => ELECTRICITY.has(l[1])) ? ['owid' as const] : [])]}>Share of world output in the latest year.</Source>
    </Part>
  );
}
