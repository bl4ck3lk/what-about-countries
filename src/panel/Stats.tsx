import { ChevronDown, X } from 'lucide-react';
import { INDICATORS, SOURCES, lastYear, type Series } from '../atlas/data';
import { inText, isForecast, ordinal, statUnit, statValue } from '../atlas/format';
import { routePath } from '../atlas/route';
import { SERIES } from '../atlas/scales';
import { Figure } from '../charts/Figure';
import { LineChart, Spark, lineTable, type Line } from '../charts/LineChart';
import { Strip } from '../charts/Strip';
import { COUNTRY_BY_ISO2 } from '../data/countries';
import { latestValues } from '../map/scenes';
import { usePanel } from './context';
import { StatSources, external } from './parts';

export const OWN = 'var(--accent)', WORLD = 'var(--world)';
const OTHERS = [SERIES[0], SERIES[3], SERIES[2]];

/** "of land" for a value that already ends with a percent sign, else the whole unit */
const unitNote = (id: string) => statUnit(id).replace(/^%\s*/, '');

/** Statistics of the open country. Each row opens its history, its rank and a comparison. */
export function Stats({ ids, sources = true }: { ids: string[]; sources?: boolean }) {
  const { profile, stat, onStat } = usePanel();
  const known = ids.filter(id => profile.now[id]);
  if (!known.length) return null;
  return (
    <>
      <ul className="stats">{known.map(id => {
        const [value, year, rank, of] = profile.now[id], open = stat === id, series = profile.series[id];
        return (
          <li key={id} className={open ? 'open' : undefined}>
            <button type="button" aria-expanded={open} onClick={() => onStat(open ? undefined : id)}>
              <span className="stat-name">{INDICATORS[id].label}<small>{[unitNote(id), `${year}${isForecast(id, year) ? ' forecast' : ''}`].filter(Boolean).join(', ')}</small></span>
              {series ? <Spark data={series} /> : <span />}
              <span className="stat-value"><strong>{statValue(id, value, 'short').replace(/ (tn|bn|m)$/, (_, s: string) => ` ${{ tn: 'trillion', bn: 'billion', m: 'million' }[s]}`)}</strong><small>{rank ? `${ordinal(rank)} of ${of}` : ''}</small></span>
              <ChevronDown aria-hidden="true" />
            </button>
            {open && <Detail id={id} />}
          </li>
        );
      })}</ul>
      {sources && <StatSources ids={known} now={profile.now} />}
    </>
  );
}

function Detail({ id }: { id: string }) {
  const { country, profile, world, compare, onCompare, view, onShow } = usePanel();
  const t = INDICATORS[id], own = profile.series[id], all = world.value?.v ?? {};
  const name = (cc: string) => COUNTRY_BY_ISO2.get(cc)?.name ?? cc;
  const others = compare.filter(cc => cc !== country.iso2);
  const lines: Line[] = [
    ...(own ? [{ name: country.name, colour: OWN, data: own }] : []),
    ...others.flatMap((cc, i) => all[cc] ? [{ name: name(cc), colour: OTHERS[i], data: all[cc] as Series }] : []),
    // A total for the world would press every country against the axis. Shares and averages compare well.
    ...(t.style === 'f' && all.WLD ? [{ name: 'World', colour: WORLD, data: all.WLD }] : []),
  ];
  const text = (v: number) => statValue(id, v, 'short'), years = own ? own[1].filter(v => v !== null).length : 0;
  const options = Object.keys(all).filter(cc => cc !== 'WLD' && cc !== country.iso2 && !others.includes(cc)).map(cc => [cc, name(cc)] as const).sort((a, b) => a[1].localeCompare(b[1]));
  const [source, link] = SOURCES[t.src], own_ = profile.now[id][4];
  return (
    <div className="stat-detail">
      {years > 1
        ? <Figure title={t.label} unit={statUnit(id)} table={() => lineTable(lines, text)}><LineChart lines={lines} text={text} forecastAfter={lastYear(id)} label={`${t.label} of ${inText(country.name)} by year`} /></Figure>
        : <p className="soft">The source gives one figure only.</p>}
      {years > 1 && options.length > 0 && <div className="compare">
        {others.map(cc => <button type="button" key={cc} onClick={() => onCompare(compare.filter(c => c !== cc))}>{name(cc)}<X aria-label="Remove" /></button>)}
        {others.length < OTHERS.length && <select aria-label="Add a country to the chart" value="" onChange={e => onCompare([...others, e.target.value])}>
          <option value="">Add a country</option>
          {options.map(([cc, label]) => <option key={cc} value={cc}>{label}</option>)}
        </select>}
      </div>}
      {world.value ? <Strip stat={id} cc={country.iso2} values={latestValues(world.value, undefined, lastYear(id))} />
        : world.failed ? <p role="alert">The figures of the other countries did not load. <button type="button" className="quiet" onClick={world.retry}>Try again</button></p>
        : <p className="soft" role="status">Loading the other countries…</p>}
      <p className="stat-links">
        {view !== 'countries' && <button type="button" className="quiet" onClick={() => onShow('countries')}>Show all countries on the map</button>}
        <a className="text-link" href={routePath({ subject: 'overview', stat: id })}>Full ranking</a>
        <span className="source">Source: {own_ ? SOURCES[own_]?.[0] ?? own_ : <a {...external} href={link}>{source}</a>}</span>
      </p>
    </div>
  );
}
