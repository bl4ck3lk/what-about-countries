import type { ReactNode } from 'react';
import { isCapital, type RegionInfo, type Series, type Site } from '../atlas/data';
import { closed, fixed, hectares, inText, km2, large, ordinal, people, percent, sentence, whole } from '../atlas/format';
import { INCOME_YEARS, croplandShare, densityOf, latestIncome, nationalIncome, regionWord, relativeIncome } from '../atlas/regions';
import { SUBJECTS, routeHash, type Subject } from '../atlas/route';
import { fuelColour } from '../atlas/scales';
import { Bars } from '../charts/Bars';
import { Climate, climateTable } from '../charts/Climate';
import { Figure } from '../charts/Figure';
import { LineChart, lineTable, type Line } from '../charts/LineChart';
import { siteSource } from '../map/describe';
import { siteLines } from '../map/AtlasMap';
import { Texts } from './Texts';
import { usePanel } from './context';
import { PlantSources } from './Energy';
import { heads } from './Farming';
import { Heritage } from './Heritage';
import { OWN } from './Stats';
import { Back, Estimate, Facts, GoodMark, LocalName, Method, Part, Source, external, useMore } from './parts';

/** Place of a value among all regions of the country, the largest first */
const place = (values: (number | null | undefined)[], own: number) => 1 + values.filter(v => v !== null && v !== undefined && v > own).length;

export function RegionCard({ index }: { index: number }) {
  const { country, map, route } = usePanel();
  const all = map!.regions!, r = all[index], [one] = regionWord(map), seat = r.seat === undefined ? undefined : map!.towns?.[r.seat];
  const { towns } = usePanel();
  const density = densityOf(r), topic = SUBJECTS.find(s => s.id === route.subject)!;
  const parts: [Subject, ReactNode][] = [
    ['economy', <Income key="income" r={r} />],
    ['farming', <Crops key="crops" r={r} />],
    ['energy', <Mines key="mines" r={r} index={index} />],
    ['land', <Weather key="weather" r={r} />],
    ['regions', <Towns key="towns" index={index} />],
    ['culture', <Heritage key="heritage" sites={(map!.heritage ?? []).filter(site => site[6] === index).map(site => ({ site }))} first={3} />],
  ];
  // The section of the open subject comes first.
  parts.sort((a, b) => Number(b[0] === route.subject) - Number(a[0] === route.subject));
  return (
    <>
      <Back href={routeHash({ cc: country.iso2, subject: route.subject })}>{country.name}{route.subject !== 'overview' && `: ${topic.name}`}</Back>
      <h1>{r.n}</h1>
      <LocalName text={r.native} name={r.n} cc={country.iso2} />
      <p className="lead">{closed(sentence(r.what ?? `${r.kind ?? one} of ${inText(country.name)}`))}</p>
      {r.note && <p className="note">{r.note}</p>}
      <Facts rows={[
        ['People', r.pop !== undefined && <>{people(r.pop)} {r.popYear ? `in ${r.popYear}` : <Estimate />}<small>{ordinal(place(all.map(x => x.pop), r.pop))} of {all.filter(x => x.pop !== undefined).length}</small></>],
        ['Density', density !== null && <>{density < 10 ? fixed(density, 1) : whole(density)} people per km²{r.lakes && ' of land'} {!r.popYear && <Estimate />}</>],
        ['Area', <>{km2(r.km2)}<small>{ordinal(place(all.map(x => x.km2), r.km2))} of {all.length}{r.lakes && `, with ${km2(r.lakes)} of lakes`}</small></>],
        ['Seat', seat && <a href={routeHash({ cc: country.iso2, subject: route.subject, city: towns[r.seat!] })}>{seat[0]}</a>],
      ]} />
      {r.popYear && <p className="source">People: census or official estimate, from <a {...external} href="https://www.wikidata.org/">Wikidata</a>.</p>}
      <Texts kind="regions" index={index} />
      {parts.map(p => p[1])}
      <Method kinds={[...(r.pop === undefined || r.popYear ? [] : ['pop' as const]), ...(r.income ? ['income' as const] : []), ...(r.crops?.length ? ['crops' as const] : []), ...(r.herds ? ['herds' as const] : [])]} />
    </>
  );
}

function Income({ r }: { r: RegionInfo }) {
  const { country, map } = usePanel();
  const average = nationalIncome(map!.regions!), own = latestIncome(r), share = relativeIncome(r, average);
  if (own === null || share === null) return null;
  const spread = (values: (number | null)[]): Series => [INCOME_YEARS[0], Array.from({ length: INCOME_YEARS[INCOME_YEARS.length - 1] - INCOME_YEARS[0] + 1 }, (_, i) => { const k = INCOME_YEARS.indexOf(INCOME_YEARS[0] + i); return k < 0 ? null : values[k] ?? null; })];
  const lines: Line[] = [{ name: r.n, colour: OWN, data: spread(r.income!) }, { name: `${country.name}, average`, colour: '#7d8893', data: spread(average) }];
  const money = (v: number) => `$${whole(Number(v.toPrecision(3)))}`;
  return (
    <Part title="Income" estimate>
      <p>{money(own)} of output per person in 2024. That is {whole(share)}% of the national average.</p>
      <Figure title="Output per person" unit="international dollars at 2024 prices" table={() => lineTable(lines, money)}><LineChart lines={lines} text={money} fromZero label={`Output per person in ${r.n}`} /></Figure>
    </Part>
  );
}

function Crops({ r }: { r: RegionInfo }) {
  const crops = useMore(r.crops ?? [], 6, 'crops'), herds = Object.entries(r.herds ?? {}).filter(h => h[1] > 0).sort((a, b) => b[1] - a[1]);
  if (!r.crops?.length && !herds.length) return null;
  return (
    <Part title="Farming" estimate>
      {crops.shown.length > 0 && <>
        <p>Crops were harvested on {hectares(r.cropland ?? 0)} in 2020: {percent(croplandShare(r) ?? 0)} of the land.</p>
        <Bars bars={crops.shown.map(([name, area]) => ({ key: name, label: name, value: area, text: hectares(area) }))} />{crops.button}
      </>}
      {herds.length > 0 && <><h3>Livestock</h3><ul className="amounts">{herds.map(([name, n]) => <li key={name}><strong>{heads(n)}</strong>{name}</li>)}</ul></>}
    </Part>
  );
}

function Mines({ r, index }: { r: RegionInfo; index: number }) {
  const { map } = usePanel();
  const sites = (map!.sites ?? []).filter(s => s.r === index), plants = (map!.power ?? []).filter(p => p[5] === index);
  const fuels = Object.entries(r.power ?? {}).sort((a, b) => b[1] - a[1]), s = r.state;
  const list = useMore(sites, 6, 'sites'), stations = useMore(plants, 4, 'stations');
  if (!sites.length && !fuels.length && !s) return null;
  return (
    <Part title="Mining and energy">
      {s && <Facts rows={[
        ['Value of minerals', s.value && <>${large(s.value * 1e6)}<small>{s.rank ? `${ordinal(s.rank)} of the states, ` : ''}{s.year}, without fuels</small></>],
        ['Main minerals', s.principal],
        ['Crude oil', s.oil && `${large(s.oil * 1000)} barrels a day`], ['Natural gas', s.gas && `${s.gas >= 10 ? whole(s.gas) : fixed(s.gas, 1)} billion m³ a year`], ['Coal', s.coal && `${large(s.coal * 1000)} t a year`],
      ]} />}
      {list.shown.length > 0 && <><ul className="sites">{list.shown.map((site, i) => <SiteItem key={site.n + i} site={site} />)}</ul>{list.button}</>}
      {fuels.length > 0 && <>
        <h3>Power stations</h3>
        <p>{fuels.map(([f, mw]) => `${f} ${whole(mw)} MW`).join(', ')}.</p>
        <Bars bars={stations.shown.map((p, i) => ({ key: p[0] + i, label: p[0], value: p[2], text: `${whole(p[2])} MW`, note: p[1], colour: fuelColour(p[1]) }))} />{stations.button}
        <PlantSources />
      </>}
    </Part>
  );
}
export function SiteItem({ site }: { site: Site }) {
  const { onLocate, onShow, view } = usePanel();
  return (
    <li>
      <span className="marks">{site.g.slice(0, 3).map(([g]) => <GoodMark key={g} good={g} />)}</span>
      <div>
        <strong>{site.at ? <button type="button" className="link" onClick={() => { if (view !== 'sites') onShow('sites'); onLocate(site.at!, site.n); }}>{site.n}</button> : site.n}</strong>
        {siteLines(site).map(line => <span key={line}>{line}</span>)}
        <span className="source">{siteSource(site.src)}</span>
      </div>
    </li>
  );
}

function Weather({ r }: { r: RegionInfo }) {
  if (!r.tas || !r.pr) return null;
  const data = { tas: r.tas, pr: r.pr };
  return <Part title="Climate"><Figure title="An average year" unit="average of the whole region" table={() => climateTable(data)}><Climate data={data} name={r.n} /></Figure><Source names={['chelsa']} /></Part>;
}

function Towns({ index }: { index: number }) {
  const { country, map, towns, route } = usePanel();
  const own = (map!.towns ?? []).map((t, i) => ({ t, i })).filter(x => x.t[4] === index), list = useMore(own, 8, 'cities and towns');
  if (!own.length) return null;
  return (
    <Part title="Cities and towns">
      <Bars bars={list.shown.map(({ t, i }) => ({ key: String(i), value: t[3], text: t[3] ? people(t[3]) : 'no figure', note: isCapital(t) ? 'capital of the country' : map!.regions![index].seat === i ? 'seat of the region' : undefined, label: <a href={routeHash({ cc: country.iso2, subject: route.subject, city: towns[i] })}>{t[0]}</a> }))} />
      {list.button}
      <Source names={['geonames', 'osm', 'wikidata']}>The years differ.</Source>
    </Part>
  );
}
