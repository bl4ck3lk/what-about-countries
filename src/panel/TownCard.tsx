import { isCapital, isGuess, isListed, isSeat, isUrban } from '../atlas/data';
import { closed, inText, km2, latLng, ordinal, people, sentence, whole } from '../atlas/format';
import { SUBJECTS, regionSlug, routeHash } from '../atlas/route';
import { siteOutput } from '../map/describe';
import { Texts } from './Texts';
import { clock, useNow } from './LocalTime';
import { usePanel } from './context';
import { Heritage } from './Heritage';
import { Back, Estimate, Facts, GoodMark, LocalName, Part, Source } from './parts';

/** Distance in km on a sphere */
export function distance([a, b]: [number, number], [c, d]: [number, number]) {
  const rad = Math.PI / 180, h = Math.sin((d - b) * rad / 2) ** 2 + Math.cos(b * rad) * Math.cos(d * rad) * Math.sin((c - a) * rad / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function TownCard({ index }: { index: number }) {
  const { country, map, route, onShow, onLocate, view } = usePanel();
  const now = useNow(), towns = map!.towns!, t = towns[index];
  const [name, lng, lat, pop, , , elev, local, what, air, port, tz, wide, land, year, around, aroundYear] = t;
  const region = map!.regions?.[t[4] ?? -1], zone = map!.tz?.[tz ?? 0], here: [number, number] = [lng, lat];
  const heritage = (map!.heritage ?? []).flatMap(site => site[4] === null || site[5] === null ? [] : [{ site, km: distance([site[4], site[5]], here) }]).filter(h => h.km < 15).sort((a, b) => a.km - b.km);
  const near = (map!.sites ?? []).filter(s => s.at && distance(s.at, here) < 60).map(s => ({ s, km: distance(s.at!, here) })).sort((a, b) => a.km - b.km).slice(0, 5);
  const rank = pop ? 1 + towns.filter(x => x[3] > pop).length : 0, topic = SUBJECTS.find(s => s.id === route.subject)!;
  const role = isCapital(t) ? `Capital of ${inText(country.name)}` : isSeat(t) && region ? `Seat of ${region.n}` : `${pop >= 1e5 ? 'City' : 'Town'} in ${region ? region.n : inText(country.name)}`;
  return (
    <>
      <Back href={routeHash({ cc: country.iso2, subject: route.subject })}>{country.name}{route.subject !== 'overview' && `: ${topic.name}`}</Back>
      <h1>{name}</h1>
      <LocalName text={local} name={name} cc={country.iso2} />
      <p className="lead">{closed(what ? sentence(what) : role)}</p>
      <Facts rows={[
        ['People', pop > 0 && <>{people(pop)} {year ? `in ${year}` : isGuess(t) && <Estimate />}<small>{ordinal(rank)} of the {towns.length} cities and towns in this atlas</small>
          {isGuess(t) && <small>People in the dense area around the town, from the WorldPop grid of 2025. No published figure fits the town itself.</small>}
          {isUrban(t) && <small>The figure covers the urban area with its suburbs.</small>}
          {around && <small>The urban area with its suburbs has {people(around)} people ({aroundYear}).</small>}
          {wide && <small>The whole administrative area has {people(wide)} people.</small>}
          {land && <small>The figure covers the whole municipality of {km2(land)}, not only the built-up town.</small>}</>],
        ['Role', what && (isCapital(t) || (isSeat(t) && region)) ? role : undefined],
        ['Region', region && <a href={routeHash({ cc: country.iso2, subject: route.subject, region: regionSlug(region.k) })}>{region.n}</a>],
        ['Height', elev !== null && elev !== undefined && `${whole(elev)} m above sea level`],
        ['Local time', zone && clock(zone, now)],
        ['Airport', air],
        ['Sea port', port],
        ['Position', latLng(lat, lng)],
      ]} />
      <Texts kind="towns" index={index} />
      <Heritage sites={heritage} title={`World Heritage in and near ${name}`} />
      {near.length > 0 && <Part title="Mines, wells and works within 60 km">
        <ul className="sites">{near.map(({ s, km }, i) => <li key={s.n + i}>
          <span className="marks">{s.g.slice(0, 2).map(([g]) => <GoodMark key={g} good={g} />)}</span>
          <div><strong><button type="button" className="link" onClick={() => { if (view !== 'sites' && route.subject === 'energy') onShow('sites'); onLocate(s.at!, s.n); }}>{s.n}</button></strong>
            {siteOutput(s).slice(0, 3).map(text => <span key={text}>{text}</span>)}<span>{whole(km)} km away</span></div>
        </li>)}</ul>
      </Part>}
      <Source names={[...(isListed(t) || around ? ['uncities' as const] : []), 'geonames', 'osm', 'wikidata', ...(year && !isListed(t) ? ['wikipedia' as const] : []), ...(air ? ['airports' as const] : [])]}>{year && `People: census or official estimate of ${year}.`}</Source>
    </>
  );
}
