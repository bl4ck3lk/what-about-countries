import { fixed, inText, km2, ordinal, statValue, whole } from '../atlas/format';
import { Bars } from '../charts/Bars';
import { Climate, climateTable } from '../charts/Climate';
import { Figure } from '../charts/Figure';
import { ALL_COUNTRIES, isTerritory } from '../data/countries';
import type { Almanac } from '../data/almanac';
import type { Place } from '../types/country';
import { usePanel } from './context';
import { Stats } from './Stats';
import { Topic } from './Texts';
import { Facts, LENGTHS, Part, Source, useMore } from './parts';

/** The sovereign state with the closest value, if it is within 8%. */
export function similar(place: Place, all: Record<string, Almanac> | undefined, key: 'pop' | 'area') {
  const value = all?.[place.iso2]?.[key];
  if (!value) return;
  let best: Place | undefined, gap = Math.log(1.08);
  for (const other of ALL_COUNTRIES) {
    const theirs = all[other.iso2]?.[key];
    if (other === place || isTerritory(other) || !theirs) continue;
    const distance = Math.abs(Math.log(theirs / value));
    if (distance < gap) [best, gap] = [other, distance];
  }
  return best;
}

export function Land() {
  const { country, profile, map, almanac, onLocate } = usePanel();
  const f = profile.facts, area = profile.now.area, twin = similar(country, almanac, 'area');
  const peaks = useMore(map?.peaks ?? [], 6, 'peaks'), climate = profile.climate;
  const [top, height, lng, lat, modelled] = f.highest ?? [], [bottom, depth] = f.lowest ?? [], edges = (f.borders ?? []).filter(b => b[1]);
  return (
    <>
      <h1>Land and climate</h1>
      <p className="lead">{[area && `${statValue('area', area[0])}${area[2] ? `, the ${area[2] === 1 ? '' : `${ordinal(area[2])} `}largest of ${area[3]} countries and territories` : ''}.`, twin && `About the size of ${inText(twin.name)}.`].filter(Boolean).join(' ')}</p>
      <Topic id="geography" />
      <Facts rows={[
        ['Highest point', top && <><button type="button" className="link" onClick={() => onLocate([lng!, lat!], top)}>{top}</button>, {modelled ? 'about ' : ''}{whole(height!)} m</>],
        ['Lowest point', bottom && (depth === 0 ? `Sea level, ${bottom}` : depth ? `${bottom}, ${depth < 0 ? `${whole(-depth)} m below sea level` : `${whole(depth)} m`}` : bottom)],
        ['Coast', f.coast ? `About ${whole(f.coast)} km` : f.borders && 'None'],
        ['Land borders', edges.length > 0 && `About ${whole(Number(edges.reduce((sum, b) => sum + b[1]!, 0).toPrecision(3)))} km with ${edges.length} ${edges.length === 1 ? 'neighbour' : 'neighbours'}`],
      ]} />
      <Source names={['wikidata', 'overture']}>Coast and borders: {LENGTHS}</Source>

      {!!map?.claims?.length && <Part title="Disputed and special areas">
        <dl className="facts">{map.claims.map(([name, note, x, y]) => <div key={name}><dt><button type="button" className="link" onClick={() => onLocate([x, y], name)}>{name}</button></dt><dd>{note}.</dd></div>)}</dl>
        <Source names={['overture']}>The map hatches these areas. The explanations were written for this atlas.</Source>
      </Part>}
      {(climate || profile.texts?.climate) && <Part title="Climate">
        <Topic id="climate" limit={360} />
        {climate && <>
          <Figure title="An average year" unit="average of the whole territory" table={() => climateTable(climate)}><Climate data={climate} name={inText(country.name)} /></Figure>
          <Source names={[climate.src === 'chelsa' ? 'chelsa' : 'cckp']} />
        </>}
      </Part>}

      {!!map?.peaks?.length && <Part title="Highest peaks">
        <Bars bars={peaks.shown.map(p => ({ key: p[0] + p[1], label: p[0], value: p[1], text: `${whole(p[1])} m` }))} />
        {peaks.button}
        <Source names={['geonames', 'earth', 'wikidata']} />
      </Part>}
      {(f.rivers || f.lakes) && <Part title="Rivers and lakes">
        {f.rivers && <><h3>Longest rivers</h3><Bars colour="var(--blue-5)" bars={f.rivers.map(([name, length]) => ({ key: name, label: name, value: length, text: `${whole(length)} km` }))} /></>}
        {f.lakes && <><h3>Largest lakes</h3><Bars colour="var(--blue-5)" bars={f.lakes.map(([name, size]) => ({ key: name, label: name, value: size, text: km2(size) }))} /></>}
        <Source names={['wikidata']}>Whole length and whole area, also outside the country.</Source>
      </Part>}

      <Part title="Use of the land"><Stats ids={['forest', 'farmland', 'arable', 'protected']} /></Part>
      <Part title="Water and air"><Stats ids={['rain', 'water', 'stress', 'pm25']} /></Part>
      {f.hazards && <Part title="Natural hazards">
        <p>How much the people of the country are exposed to each hazard, from 0 (lowest) to 10 (highest).</p>
        <Bars most={10} bars={f.hazards.map(([name, score]) => ({ key: name, label: name, value: score, text: fixed(score, 1) }))} />
        <Source names={['inform']} />
      </Part>}
    </>
  );
}
