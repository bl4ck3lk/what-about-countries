import { useMemo } from 'react';
import { goodName, GOODS, GOOD_GROUPS, type GoodGroup, type Profile, type Site } from '../atlas/data';
import { fixed, inText, large, ordinal, percent, significant, tonnes, whole } from '../atlas/format';
import { regionWord } from '../atlas/regions';
import { regionSlug, routeHash } from '../atlas/route';
import { FUELS, fuelColour } from '../atlas/scales';
import { Bars } from '../charts/Bars';
import { Figure } from '../charts/Figure';
import { Stack, stackTable, type Layer } from '../charts/Stack';
import { capacity, plantCover, siteProducts } from '../map/describe';
import { usePanel } from './context';
import { Stats } from './Stats';
import { Topic } from './Texts';
import { GoodMark, Part, Source } from './parts';
import { Table, type Column } from './Table';

type Mineral = NonNullable<Profile['minerals']>[number];

export function Energy() {
  const { country, profile, map } = usePanel();
  const minerals = profile.minerals ?? [], top = minerals.filter(m => m[4] && m[4] <= 5 && (m[5] ?? 0) >= 1).sort((a, b) => a[4]! - b[4]! || (b[5] ?? 0) - (a[5] ?? 0)).slice(0, 7).map(m => m[1].toLowerCase());
  const green = profile.now.renewables;
  return (
    <>
      <h1>Mining and energy</h1>
      <p className="lead">{[
        top.length > 0 && `Among the five largest producers of ${top.length > 1 ? `${top.slice(0, -1).join(', ')} and ${top[top.length - 1]}` : top[0]}.`,
        green && `Renewable sources gave ${percent(green[0])} of the electricity produced in ${green[1]}.`,
      ].filter(Boolean).join(' ')}</p>
      <Topic id="mining" />
      {minerals.length > 0 && <Part title="Minerals and metals">
        <Table label={`Minerals of ${inText(country.name)}`} rows={minerals} columns={MINERAL_COLUMNS} id={m => m[0] + m[2]} start="share" noun="minerals" first={12} />
        <Source names={['usgs']}>Output in 2024.</Source>
      </Part>}
      <Fuels />
      <RegionMines />
      <Sites sites={map?.sites ?? []} />
      <Electricity />
      <Part title="Energy use and emissions"><Stats ids={['energyuse', 'poweruse', 'renewables', 'lowcarbon', 'energyimports', 'co2', 'co2pc', 'ghgpc', 'rents']} /></Part>
    </>
  );
}

const MINERAL_COLUMNS: Column<Mineral>[] = [
  { id: 'name', head: 'Mineral', left: true, by: m => m[1], cell: m => <span className="with-mark"><GoodMark good={m[0]} /><span>{m[1]}<small>{m[2]}</small></span></span> },
  { id: 'output', head: 'Output', by: m => m[3], cell: m => m[3] === null ? 'no data' : tonnes(m[3], m[0]) },
  { id: 'share', head: 'Of the world', by: m => m[5], cell: m => m[5] === null ? '' : <>{percent(m[5])}{m[4] && <small>{ordinal(m[4])}</small>}</> },
  { id: 'reserves', head: 'Reserves', by: m => m[6], cell: m => m[6] ? <>{tonnes(m[6], m[0])}{m[7] ? <small>{percent(m[7])} of the world</small> : null}</> : '' },
];

const UNITS: Record<string, [name: string, output: (v: number) => string, reserves: (v: number) => string]> = {
  oil: ['Crude oil', v => `${large(v * 1000)} barrels a day`, v => `${large(v * 1e6)} barrels`],
  gas: ['Natural gas', v => `${significant(v, 3)} billion m³ a year`, v => `${large(v * 1e9)} m³`],
  coal: ['Coal', v => `${large(v * 1000)} t a year`, v => `${large(v * 1e6)} t`],
};
function Fuels() {
  const { profile: { energy } } = usePanel();
  const rows = Object.keys(UNITS).filter(k => energy?.output?.[k] || energy?.use?.[k] || energy?.reserves?.[k]);
  if (!rows.length) return null;
  return (
    <Part title="Oil, gas and coal">
      <dl className="fuels">{rows.map(k => {
        const [name, output, held] = UNITS[k], made = energy!.output?.[k], used = energy!.use?.[k], left = energy!.reserves?.[k];
        return <div key={k}>
          <dt><i style={{ background: fuelColour(k === 'gas' ? 'Gas' : k === 'oil' ? 'Oil' : 'Coal') }} />{name}</dt>
          <dd><span>Output</span>{made ? <>{output(made[0])}<small>{ordinal(made[1] ?? 0)} in the world, {percent(made[2] ?? 0)}, {made[3]}</small></> : 'none'}</dd>
          <dd><span>Use</span>{used ? <>{output(used[0])}<small>{used[1]}</small></> : 'no data'}</dd>
          <dd><span>Reserves</span>{left ? <>{held(left[0])}<small>{ordinal(left[1] ?? 0)} in the world, {percent(left[2] ?? 0)}, {left[3]}</small></> : 'none known'}</dd>
        </div>;
      })}</dl>
      <Source names={['eia', 'owid']}>Reserves are the amounts that can be extracted at a profit.</Source>
    </Part>
  );
}

/** What each region extracts and makes, counted from the mapped sites. */
function RegionMines() {
  const { country, map, onOutline } = usePanel();
  const [one, many] = regionWord(map);
  const rows = useMemo(() => {
    const found = (map?.regions ?? []).map((r, i) => ({ r, i, goods: r.goods ?? [], sites: 0 }));
    for (const s of map?.sites ?? []) if (s.r !== undefined && found[s.r]) found[s.r].sites++;
    return found.filter(x => x.goods.length || x.sites);
  }, [map]);
  if (rows.length < 2) return null;
  type Row = typeof rows[number];
  const columns: Column<Row>[] = [
    { id: 'name', head: one.charAt(0).toUpperCase() + one.slice(1), left: true, by: x => x.r.n, cell: x => <a href={routeHash({ cc: country.iso2, subject: 'energy', region: regionSlug(x.r.k) })}>{x.r.n}</a> },
    { id: 'goods', head: 'Mines and makes', left: true, cell: x => <span className="goods">{x.goods.slice(0, 6).map(([g]) => <span key={g}><GoodMark good={g} />{goodName(g)}</span>)}{x.goods.length > 6 && <span>and {x.goods.length - 6} more</span>}</span> },
    { id: 'sites', head: 'Sites', by: x => x.sites, cell: x => x.sites },
  ];
  return (
    <Part title={`What each ${one} extracts`}>
      <Table label="Products of the mines and works of each region" rows={rows} columns={columns} id={x => x.i} start="sites" noun={many} onPoint={x => onOutline(x?.i)} />
      <p className="source">Counted from the mapped mines, wells and works. The list holds the sites that the sources name, not every small quarry.</p>
    </Part>
  );
}

function Sites({ sites }: { sites: Site[] }) {
  const { country, map, view, pick, onShow, onLocate } = usePanel();
  const goods = useMemo(() => {
    const count = new Map<string, number>();
    for (const s of sites) for (const [g] of s.g) count.set(g, (count.get(g) ?? 0) + 1);
    return [...count].sort((a, b) => goodName(a[0]).localeCompare(goodName(b[0])));
  }, [sites]);
  if (!sites.length) return null;
  const chosen = view === 'sites' && pick && goods.some(g => g[0] === pick) ? pick : '';
  const rows = chosen ? sites.filter(s => s.g.some(g => g[0] === chosen)) : sites;
  const largest = (s: Site) => {
    const g = chosen ? s.g.find(x => x[0] === chosen)! : s.g[0], size = capacity(g[1], g[2]);
    return size && <>{size}{!!g[4] && <small>with other sites</small>}</>;
  };
  const columns: Column<Site>[] = [
    { id: 'name', head: 'Site', left: true, by: s => s.n, cell: s => <span className="with-mark"><GoodMark good={chosen || s.g[0][0]} /><span>{s.at ? <button type="button" className="link" onClick={() => { if (view !== 'sites') onShow('sites'); onLocate(s.at!, s.n); }}>{s.n}</button> : s.n}<small>{siteProducts(s).join(', ')}</small></span></span> },
    { id: 'place', head: 'Region', left: true, by: s => s.r === undefined ? null : map?.regions?.[s.r]?.n, cell: s => s.r === undefined ? s.place ?? '' : map?.regions?.[s.r]?.n ?? '' },
    { id: 'size', head: 'Capacity a year', cell: s => largest(s) },
  ];
  return (
    <Part title="Mines, wells and works">
      <label className="field">Product
        <select value={chosen} onChange={e => onShow('sites', e.target.value || undefined)}>
          <option value="">All {sites.length} sites</option>
          {(Object.keys(GOOD_GROUPS) as GoodGroup[]).map(group => {
            const own = goods.filter(([g]) => GOODS[g]?.[2] === group);
            return own.length > 0 && <optgroup key={group} label={GOOD_GROUPS[group]}>{own.map(([g, n]) => <option key={g} value={g}>{goodName(g)} ({n})</option>)}</optgroup>;
          })}
        </select>
      </label>
      <Table key={chosen} label={`Mines, wells and works of ${inText(country.name)}`} rows={rows} columns={columns} id={s => sites.indexOf(s)} start="" noun="sites" />
      <p className="source">In order of the estimated value of the output. Where the sources give no capacity, the order is rough. Source: USGS Minerals Yearbook 2024 and older USGS maps, Wikidata, Jasansky et al. Each site on the map names its own source.</p>
    </Part>
  );
}

/** Sources of the power stations, and how much of the national capacity they hold. */
export function PlantSources({ sums }: { sums?: boolean }) {
  const { country, map } = usePanel();
  return <Source names={country.iso2 === 'US' || country.iso2 === 'PR' ? ['eia860'] : ['osm', 'wikidata', 'plants']}>{plantCover(map, sums)}</Source>;
}

const MIX: [key: string, name: string][] = [['coal', 'Coal'], ['gas', 'Gas'], ['oil', 'Oil'], ['nuclear', 'Nuclear'], ['hydro', 'Hydro'], ['wind', 'Wind'], ['solar', 'Solar'], ['bio', 'Biomass'], ['other', 'Other']];
function Electricity() {
  const { country, profile: { energy, texts }, map, view, onShow, onLocate } = usePanel();
  const mix = energy?.electricity, plants = map?.power ?? [];
  const layers: Layer[] = mix ? MIX.flatMap(([key, name]) => Array.isArray(mix[key]) ? [{ name, colour: FUELS.find(f => f[0] === name)![1], values: mix[key] }] : []) : [];
  const text = (v: number) => `${v >= 100 ? whole(v) : v >= 1 || v === 0 ? fixed(v, v % 1 ? 1 : 0) : significant(v, 2)}`;
  if (!layers.length && !plants.length && !texts?.energy) return null;
  return (
    <Part title="Electricity">
      <Topic id="energy" />
      {layers.length > 0 && <Figure title="Electricity by source" unit="billion kWh a year" table={() => stackTable(mix!.from, layers, text)}><Stack from={mix!.from} layers={layers} text={text} label={`Electricity of ${inText(country.name)} by source`} /></Figure>}
      {layers.length > 0 && <Source names={['owid']} />}
      {plants.length > 0 && <>
        <h3>Largest power stations</h3>
        <Bars bars={plants.slice(0, 8).map((p, i) => ({ key: `${p[0]}${i}`, value: p[2], colour: fuelColour(p[1]), text: `${whole(p[2])} MW`, note: [p[1], map?.regions?.[p[5]]?.n].filter(Boolean).join(', '), label: <button type="button" className="link" onClick={() => { if (view !== 'plants') onShow('plants'); onLocate([p[3], p[4]], p[0]); }}>{p[0]}</button> }))} />
        <PlantSources />
      </>}
    </Part>
  );
}
