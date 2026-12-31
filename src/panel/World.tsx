import { useMemo, useState } from 'react';
import { INDICATORS, SOURCES, lastYear, type Indicator, type WorldValues } from '../atlas/data';
import { sentence, statUnit, statValue } from '../atlas/format';
import { go, routePath } from '../atlas/route';
import type { Loaded } from '../atlas/useFile';
import { at } from '../charts/LineChart';
import { Flag } from '../components/Flag';
import { ALL_COUNTRIES, COUNTRY_BY_ISO2 } from '../data/countries';
import { latestValues } from '../map/scenes';
import type { Place, Region } from '../types/country';
import { Choice, Part, external } from './parts';
import { Table, type Column } from './Table';

const GROUPS: [Indicator['subject'], string][] = [['land', 'Land and climate'], ['people', 'People'], ['economy', 'Economy'], ['finance', 'Finance'], ['farming', 'Farming'], ['energy', 'Energy and emissions'], ['transport', 'Transport and internet'], ['government', 'Government']];
const FAVOURITES = ['gdppcppp', 'density', 'life', 'median', 'inflation', 'renewables', 'internet', 'ruleoflaw'];
export const CONTINENTS: Region[] = ['Africa', 'Americas', 'Asia', 'Europe', 'Oceania', 'Antarctica'];

export function StatPicker({ value }: { value?: string }) {
  return (
    <label className="field">Statistic
      <select value={value ?? ''} onChange={e => e.target.value && go({ subject: 'overview', stat: e.target.value })}>
        {!value && <option value="">Choose one of {Object.keys(INDICATORS).length}</option>}
        {GROUPS.map(([subject, name]) => <optgroup key={subject} label={name}>
          {Object.entries(INDICATORS).filter(([, t]) => t.subject === subject).map(([id, t]) => <option key={id} value={id}>{t.label}</option>)}
        </optgroup>)}
      </select>
    </label>
  );
}

/** Links to countries in two columns */
export const Places = ({ places, hidden }: { places: Place[]; hidden?: boolean }) => <ul className="places columns" hidden={hidden}>{places.map(c => <li key={c.iso2}><a href={routePath({ cc: c.iso2, subject: 'overview' })}><Flag place={c} />{c.name}</a></li>)}</ul>;

/** The start page: what the atlas holds, and every country by continent. */
export function Start() {
  const [continent, setContinent] = useState<Region>('Africa');
  return (
    <>
      <h1>Every country, in maps and figures</h1>
      <p className="lead">Choose a country on the globe, or search for a region, a city or a statistic.</p>
      <p>Each country opens with its own map and ten subjects: land and climate, people, economy, finance, farming, mining and energy, transport, regions and cities, and culture. Each figure names its source and its year. More <a className="text-link" href="/about">about the data</a>.</p>
      <Part title="Countries and territories">
        <Choice label="Continent" options={CONTINENTS.map(c => [c, c] as const)} value={continent} onChange={setContinent} />
        {CONTINENTS.map(name => <Places key={name} places={ALL_COUNTRIES.filter(c => c.region === name)} hidden={name !== continent} />)}
      </Part>
      <Part title="Compare countries">
        <p>Shade the globe by a statistic and read the full ranking.</p>
        <ul className="places columns">{FAVOURITES.map(id => <li key={id}><a href={routePath({ subject: 'overview', stat: id })}>{INDICATORS[id].label}</a></li>)}</ul>
        <StatPicker />
      </Part>
    </>
  );
}

/** One statistic for all countries, with a year that the reader can move. */
export function Ranking({ stat, world, year, onYear }: { stat: string; world: Loaded<WorldValues>; year?: number; onYear: (year?: number) => void }) {
  const t = INDICATORS[stat], file = world.value;
  const span = useMemo(() => {
    let first = Infinity, last = -Infinity;
    for (const [from, values] of Object.values(file?.v ?? {})) { first = Math.min(first, from); last = Math.max(last, from + values.length - 1); }
    return [first, Math.min(last, lastYear(stat))];
  }, [file, stat]);
  type Row = { cc: string; value: number; year: number; rank: number };
  const rows = useMemo(() => {
    const list = [...latestValues(file, year, lastYear(stat))].map(([cc, [value, y]]) => ({ cc, value, year: y, rank: 0 })).filter(r => COUNTRY_BY_ISO2.has(r.cc) && r.cc !== 'AQ').sort((a, b) => b.value - a.value); // Antarctica is no country
    list.forEach((r, i) => { r.rank = i && list[i - 1].value === r.value ? list[i - 1].rank : i + 1; });
    return list;
  }, [file, year, stat]);
  const columns: Column<Row>[] = [
    { id: 'name', head: 'Country', left: true, by: r => COUNTRY_BY_ISO2.get(r.cc)!.name, cell: r => <span className="with-mark">{stat !== 'exchange' && <b className="rank">{r.rank}</b>}<a href={routePath({ cc: r.cc, subject: 'overview' })}><Flag place={{ iso2: r.cc }} />{COUNTRY_BY_ISO2.get(r.cc)!.name}</a></span> },
    { id: 'value', head: statUnit(stat) || 'Value', by: r => r.value, cell: r => <>{statValue(stat, r.value, 'short')}{r.year !== year && <small>{r.year}</small>}</> },
  ];
  const all = file?.v.WLD, world_ = all && (year ? at(all, year) : at(all, Math.min(lastYear(stat), all[0] + all[1].length - 1)));
  const [source, link] = SOURCES[t.src], unit = statUnit(stat);
  return (
    <>
      <StatPicker value={stat} />
      <h1>{t.label}</h1>
      <p className="lead">{[unit && `${/^(?:kWh|kg|km|mm|t)\b/.test(unit) ? unit : sentence(unit)}.`, world_ !== undefined && world_ !== null && `World: ${statValue(stat, world_)}.`].filter(Boolean).join(' ')}</p>
      {world.failed ? <p role="alert">The figures did not load. Check your connection. <button type="button" className="quiet" onClick={world.retry}>Try again</button></p>
        : !file ? <p role="status" className="soft">Loading the figures…</p>
        : <>
          {span[1] > span[0] && <div className="year">
            <label htmlFor="year">Year</label>
            <input id="year" type="range" min={span[0]} max={span[1]} value={year ?? span[1]} onChange={e => onYear(Number(e.target.value))} />
            <output htmlFor="year">{year ?? 'Latest'}</output>
            {year !== undefined && <button type="button" className="quiet" onClick={() => onYear(undefined)}>Latest</button>}
          </div>}
          {year !== undefined && <p className="soft">A country without a figure for {year} shows its last earlier one, ten years back at most.</p>}
          <p className="source">Source: <a {...external} href={link.replace(/indicator\/$/, '')}>{source}</a>.{Object.keys(file.src ?? {}).length > 0 && ' Some places come from another source, which their own page names.'}</p>
          {rows.length ? <Table key={stat} label={`${t.label} by country`} rows={rows} columns={columns} id={r => r.cc} start="value" first={rows.length} /> : <p>No country has a figure for {year}.</p>}
        </>}
    </>
  );
}
