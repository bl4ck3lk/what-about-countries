import { useState } from 'react';
import { FORECAST_AFTER, type Shares as ShareList } from '../atlas/data';
import { closed, inText, large, ordinal, people, percent, sentence, statValue, whole } from '../atlas/format';
import { routePath } from '../atlas/route';
import { Bars, Shares } from '../charts/Bars';
import { Figure } from '../charts/Figure';
import { LineChart, at, lineTable, type Line } from '../charts/LineChart';
import { AGES, Pyramid } from '../charts/Pyramid';
import { similar } from './Land';
import { usePanel } from './context';
import { OWN, Stats } from './Stats';
import { BoxSource, Topic } from './Texts';
import { Choice, Facts, Part, Source, TownSource, told } from './parts';

export function People() {
  const { country, profile, map, almanac, towns } = usePanel();
  const f = profile.facts, now = profile.now.pop, p = profile.people, twin = similar(country, almanac, 'pop');
  // The UN counts in thousands.
  const lines: Line[] = p ? [{ name: 'People', colour: OWN, data: [p.from, p.total.map(v => v === null ? null : v * 1000)] }] : [];
  const later = p && at(lines[0].data, 2100);
  return (
    <>
      <h1>People</h1>
      <p className="lead">{[now && `${statValue('pop', now[0])} people in ${now[1]}${now[2] ? `, the ${now[2] === 1 ? '' : `${ordinal(now[2])} `}largest population of ${now[3]}` : ''}.`, twin && `About as many as ${inText(twin.name)}.`, later && `The United Nations expects ${large(later)} in 2100.`].filter(Boolean).join(' ')}</p>
      {p && <>
        <Figure title="Population" unit="1950 to 2100, dashed: UN projection" table={() => lineTable(lines, large)}>
          <LineChart lines={lines} text={large} axis={v => large(v, true)} forecastAfter={FORECAST_AFTER} fromZero label={`Population of ${inText(country.name)} from 1950 to 2100`} />
        </Figure>
        <Ages pyramid={p.pyramid} />
        <Source names={['un']} />
      </>}
      <Topic id="demographics" />

      <Part title="Where people live">
        {profile.living && <Living rows={profile.living} />}
        {!!map?.towns?.length && <>
          <h3>Largest cities and towns</h3>
          <Bars bars={map.towns.map((t, i) => [t, i] as const).filter(([t]) => t[3] > 0).slice(0, 8).map(([t, i]) => ({
            key: `${t[0]}${i}`, value: t[3], text: people(t[3]), note: map.regions?.[t[4] ?? -1]?.n,
            label: <a href={routePath({ cc: country.iso2, subject: 'people', city: towns[i] })}>{t[0]}</a>,
          }))} />
          <TownSource towns={map.towns.filter(t => t[3] > 0).slice(0, 8)}><a className="text-link" href={routePath({ cc: country.iso2, subject: 'regions' })}>All cities and towns</a></TownSource>
        </>}
      </Part>
      {f.ethnic && <Part title="Ethnic groups"><Groups shares={f.ethnic} /></Part>}
      {(f.languages || f.tongues || profile.texts?.languages) && <Part title="Languages">
        <Topic id="languages" limit={320} />
        {f.languages && <><Facts rows={f.languages.map(([kind, names]) => [kind, told(names)])} /><BoxSource /></>}
        {f.tongues && <><h3>Languages that people speak</h3><Groups shares={f.tongues} /></>}
      </Part>}
      {(f.religions || profile.texts?.religion) && <Part title="Religions">
        <Topic id="religion" limit={320} />
        {f.religions && <Groups shares={f.religions} />}
      </Part>}

      <Part title="Population and migration"><Stats ids={['density', 'popgrowth', 'urban', 'median', 'young', 'old', 'fertility', 'births', 'deaths', 'netmig', 'migrants', 'refugees', 'displaced']} /></Part>
      <Part title="Health"><Stats ids={['life', 'infant', 'maternal', 'doctors', 'beds', 'healthspend', 'underfed', 'overweight', 'smoking']} /></Part>
      <Part title="Education and living conditions"><Stats ids={['hdi', 'literacy', 'secondary', 'tertiary', 'eduspend', 'safewater', 'sanitation', 'electrified', 'homicide']} /></Part>
    </>
  );
}

function Ages({ pyramid }: { pyramid: Record<string, [number[], number[]]> }) {
  const [year, setYear] = useState('2025');
  const years = Object.keys(pyramid).sort(), [men, women] = pyramid[year] ?? pyramid[years[0]];
  // The files count in thousands of people.
  const most = Math.max(...years.flatMap(y => pyramid[y].flat())), full = (list: number[]) => list.map(v => v * 1000);
  return (
    <Figure title="Age and sex" unit="people in groups of five years"
      controls={<Choice label="Year" options={years.map(y => [y, y] as const)} value={year} onChange={setYear} />}
      table={() => ({ head: ['Age', 'Men', 'Women'], rows: AGES.map((a, i) => [a, large(men[i] * 1000), large(women[i] * 1000)]).reverse() })}>
      <Pyramid men={full(men)} women={full(women)} most={most * 1000} year={Number(year)} />
    </Figure>
  );
}

// Dark to light, like the density on the map.
const SETTLED = [{ name: 'Cities', colour: 'var(--purple-6)', ink: 'var(--paper)' }, { name: 'Towns and suburbs', colour: 'var(--towns)', ink: '#fff' }, { name: 'Rural areas', colour: 'var(--purple-2)', ink: 'var(--ink)' }];
/** The shares of the people in cities, in towns and in rural areas, by one definition for all countries. */
function Living({ rows }: { rows: Record<string, [number, number, number]> }) {
  const years = Object.entries(rows).sort((a, b) => Number(a[0]) - Number(b[0])), text = (v: number) => `${whole(v)}%`;
  return (
    <>
      <Figure title="From rural areas to cities" unit="% of the people, 2050: UN projection" table={() => ({ head: ['Year', ...SETTLED.map(s => s.name)], rows: years.map(([year, values]) => [year, ...values.map(v => percent(v, 1))]) })}>
        <Shares parts={SETTLED} rows={years} text={text} />
      </Figure>
      <Source names={['settlement']}>A city has at least 50,000 people in a dense area, a town at least 5,000. The same rule holds for every country, so the shares differ from national ones.</Source>
    </>
  );
}

/** Groups of the people with their shares as bars, and the original source. */
function Groups({ shares: { rows, year, src, several } }: { shares: ShareList }) {
  const main = rows.length > 9 ? rows.slice(0, 8) : rows, rest = rows.slice(main.length), list = (parts: (readonly [string, number, ...unknown[]])[]) => parts.map(([name, share]) => `${name} ${percent(share)}`).join(', ');
  const missing = 100 - rows.reduce((sum, r) => sum + r[1], 0);
  return (
    <>
      <Bars most={100} bars={main.map(([name, share, parts]) => ({ key: name, label: sentence(name), value: share, text: percent(share), note: parts.length ? list(parts) : undefined }))} />
      {(rest.length > 0 || several || missing >= 3) && <p className="soft">{[rest.length > 0 && `Smaller: ${list(rest)}.`, several && 'People could name more than one, so the shares add up to more than 100%.', missing >= 3 && `The source gives no group for the other ${whole(missing)}%.`].filter(Boolean).join(' ')}</p>}
      {src === 'un' ? <Source names={['census']}>Figures of {year}.</Source>
        : src === 'us' ? <Source names={['acs']}>People aged 5 or older, by the language that they speak at home.</Source>
        : <BoxSource>{[src && `Original source: ${closed(src)}`, year && !src?.includes(String(year)) && `Figures of ${year}.`].filter(Boolean).join(' ')}</BoxSource>}
    </>
  );
}
