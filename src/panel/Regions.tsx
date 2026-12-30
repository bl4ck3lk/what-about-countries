import { useMemo, useState } from 'react';
import { isCapital, isGuess, isSeat, type RegionInfo, type TownRow } from '../atlas/data';
import { fixed, inText, km2, people, sentence, simple, whole } from '../atlas/format';
import { densityOf, nationalIncome, popSource, regionWord, relativeIncome } from '../atlas/regions';
import { regionSlug, routeHash } from '../atlas/route';
import { usePanel } from './context';
import { Method, Part } from './parts';
import { Table, type Column } from './Table';

export function Regions() {
  const { country, profile, map } = usePanel();
  const count = map?.regions?.length ?? 0, [one, many] = regionWord(map), towns = map?.towns?.length ?? 0;
  const official = profile.facts.divisions;
  return (
    <>
      <h1>Regions and cities</h1>
      <p className="lead">{official ? `Official division: ${official}.` : count > 1 ? `The map shows ${count} ${many}.` : `${sentence(inText(country.name))} is not divided into regions.`}</p>
      {count > 1 && <RegionTable one={one} many={many} />}
      {towns > 0 && <TownTable one={one} />}
    </>
  );
}

function RegionTable({ one, many }: { one: string; many: string }) {
  const { country, map, onOutline, towns } = usePanel();
  const rows = useMemo(() => {
    const average = nationalIncome(map!.regions!);
    return map!.regions!.map((r, i) => ({ r, i, income: relativeIncome(r, average), density: densityOf(r) }));
  }, [map]);
  type Row = { r: RegionInfo; i: number; income: number | null; density: number | null };
  const counted = rows.filter(x => x.r.pop !== undefined).length, incomes = rows.some(x => x.income !== null), source = popSource(map!.regions!);
  // One year for the whole table stands below it. Different years stand beside their figures.
  const years = new Set(rows.flatMap(x => x.r.pop === undefined ? [] : [x.r.popYear])), origin = (r: RegionInfo) => years.size > 1 && <small>{r.popYear ?? 'estimate'}</small>;
  const columns: Column<Row>[] = [
    { id: 'name', head: sentence(one), left: true, by: x => x.r.n, cell: x => {
      const seat = x.r.seat === undefined ? undefined : map!.towns?.[x.r.seat];
      return <><a href={routeHash({ cc: country.iso2, subject: 'regions', region: regionSlug(x.r.k) })}>{x.r.n}</a>{seat && <small>Seat: <a href={routeHash({ cc: country.iso2, subject: 'regions', city: towns[x.r.seat!] })}>{seat[0]}</a></small>}</>;
    } },
    ...(counted ? [
      { id: 'pop', head: 'People', by: (x: Row) => x.r.pop, cell: (x: Row) => x.r.pop === undefined ? '' : <>{people(x.r.pop)}{origin(x.r)}</> },
      { id: 'density', head: 'Per\u00a0km²', extra: true, by: (x: Row) => x.density, cell: (x: Row) => x.density === null ? '' : x.density < 10 ? fixed(x.density, 1) : whole(x.density) },
    ] : []),
    ...(incomes ? [{ id: 'income', head: `Income, % of average${source.estimate ? '' : ' (estimate)'}`, by: (x: Row) => x.income, cell: (x: Row) => x.income === null ? '' : whole(x.income) }] : []),
    { id: 'area', head: 'Area', by: x => x.r.km2, cell: x => km2(x.r.km2) },
  ];
  return (
    <Part title={sentence(many)} estimate={counted > 0 && source.estimate}>
      <Table label={`${sentence(many)} of ${inText(country.name)}`} rows={rows} columns={columns} id={x => x.i} start={counted ? 'pop' : 'area'} noun={many} first={15} onPoint={x => onOutline(x?.i)} />
      {counted > 0 && !source.estimate && <p className="source">People: {source.text}.</p>}
      <Method kinds={[...(counted > 0 && source.estimate ? ['pop' as const] : []), ...(incomes ? ['income' as const] : [])]}>
        {source.estimate && counted > 0 ? incomes ? 'People, density and income are estimates.' : 'People and density are estimates.' : 'Income is an estimate.'}
        {counted < rows.length && ' The smallest regions have no figure, because the grid is too coarse for them.'}
      </Method>
    </Part>
  );
}

function TownTable({ one }: { one: string }) {
  const { country, map, towns } = usePanel();
  const [query, setQuery] = useState('');
  type Row = { t: TownRow; i: number };
  const rows = useMemo(() => map!.towns!.map((t, i) => ({ t, i })), [map]);
  const wanted = simple(query), shown = wanted ? rows.filter(({ t }) => simple(`${t[0]} ${t[7] ?? ''}`).includes(wanted)) : rows;
  const region = (t: TownRow) => map!.regions?.[t[4] ?? -1]?.n;
  const guesses = rows.some(x => isGuess(x.t));
  const columns: Column<Row>[] = [
    { id: 'name', head: 'City or town', left: true, by: x => x.t[0], cell: x => <><a href={routeHash({ cc: country.iso2, subject: 'regions', city: towns[x.i] })}>{x.t[0]}</a>{(isCapital(x.t) || isSeat(x.t)) && <small>{isCapital(x.t) ? 'Capital of the country' : `Seat of ${region(x.t) ?? `a ${one}`}`}</small>}</> },
    ...(map!.regions ? [{ id: 'region', head: sentence(one), left: true, by: (x: Row) => region(x.t), cell: (x: Row) => region(x.t) ?? '' }] : []),
    { id: 'pop', head: 'People', by: x => x.t[3] || null, cell: x => x.t[3] ? <>{people(x.t[3])}{isGuess(x.t) && <small>estimate</small>}</> : '' },
  ];
  return (
    <Part title="Cities and towns">
      {rows.length > 15 && <label className="field">Find a city or town <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={rows[0].t[0]} /></label>}
      {shown.length ? <Table key={wanted ? 'some' : 'all'} label={`Cities and towns of ${inText(country.name)}`} rows={shown} columns={columns} id={x => x.i} start="pop" noun="places" first={20} />
        : <p role="status">No city or town here matches “{query}”. The atlas holds the {rows.length} largest and most important ones.</p>}
      <p className="source">Source: <a href="https://www.geonames.org/" target="_blank" rel="noopener noreferrer">GeoNames</a>, OpenStreetMap, Wikidata. The years differ.{guesses && ' Where the sources disagree with each other, the figure is an estimate from the WorldPop grid.'}</p>
    </Part>
  );
}
