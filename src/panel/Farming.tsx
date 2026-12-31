import type { Ranked, RegionInfo } from '../atlas/data';
import { hectares, large, ordinal, percent, tonnes, whole } from '../atlas/format';
import { croplandShare, regionWord } from '../atlas/regions';
import { regionSlug, routeHash } from '../atlas/route';
import { Bars } from '../charts/Bars';
import { Figure } from '../charts/Figure';
import { usePanel } from './context';
import { Stats } from './Stats';
import { Topic } from './Texts';
import { Method, Part, Source, useMore } from './parts';
import { Table, type Column } from './Table';

const rankNote = (rank: number | null, share: number | null) =>
  rank && share && share >= 0.1 ? `${rank === 1 ? 'largest producer' : rank <= 20 ? `${ordinal(rank)} largest producer` : `${ordinal(rank)} in the world`}, ${percent(share)} of the world` : undefined;
export const heads = (v: number) => v >= 1e6 ? large(v) : whole(Number(v.toPrecision(3)));

export function Farming() {
  const { profile, map } = usePanel();
  const { farm, now } = profile, crops = farm?.crops ?? [], first = crops[0];
  const list = useMore(crops, 10, 'crops');
  return (
    <>
      <h1>Farming</h1>
      <p className="lead">{[
        now.farmland && `Farmland and pasture cover ${percent(now.farmland[0])} of the land.`,
        first?.[4] && `${first[0]} ${first[0].endsWith('s') ? 'take' : 'takes'} the most space: ${hectares(first[4])} in ${first[5]}.`,
      ].filter(Boolean).join(' ')}</p>
      <Topic id="farming" />
      {!crops.length && !farm?.herds?.length && map?.regions?.some(r => r.crops?.length) && <p>The FAO publishes no farm statistics for this place. The map and the regions use world grids.</p>}
      {crops.length > 0 && <Part title="Crops">
        <Figure title="Harvested area" unit={`hectares, ${first[5]}`} table={() => ({ head: ['Crop', 'Harvest', 'World rank', '% of the world', 'Area'], rows: crops.map(([n, t, rank, share, ha]) => [n, tonnes(t), rank ?? '', share === null ? '' : percent(share), ha === null ? '' : hectares(ha)]) })}>
          <Bars bars={list.shown.filter(c => c[4]).map(([name, t, rank, share, ha]) => ({ key: name, label: name, value: ha!, text: hectares(ha!), note: [tonnes(t), rankNote(rank, share)].filter(Boolean).join(', ') }))} />
          {list.button}
        </Figure>
        <Source names={['fao']} />
      </Part>}
      <Animals herds={farm?.herds ?? []} products={farm?.animals ?? []} />
      <RegionCrops />
      <Part title="How it farms"><Stats ids={['farmland', 'arable', 'irrigated', 'cerealyield', 'fertiliser', 'agri', 'workfarm']} /></Part>
    </>
  );
}

function Animals({ herds, products }: { herds: Ranked[]; products: Ranked[] }) {
  const list = useMore(products, 6, 'products');
  if (!herds.length && !products.length) return null;
  const table = (rows: Ranked[], text: (v: number) => string, what: string) => () => ({ head: [what, 'Amount', 'World rank', '% of the world'], rows: rows.map(([n, v, rank, share]) => [n, text(v), rank ?? '', share === null ? '' : percent(share)]) });
  return (
    <Part title="Animals">
      {herds.length > 0 && <Figure title="Livestock" unit={`animals, ${herds[0][4]}`} table={table(herds, heads, 'Animal')}>
        <Bars bars={herds.slice(0, 8).map(([name, n, rank, share]) => ({ key: name, label: name, value: n, text: heads(n), note: rankNote(rank, share)?.replace('producer', /chicken|duck|geese|turkey/i.test(name) ? 'flock' : name === 'Beehives' ? 'stock' : 'herd') }))} />
      </Figure>}
      {products.length > 0 && <Figure title="Meat, milk and other products" unit={`tonnes, ${products[0][4]}`} table={table(products, v => tonnes(v), 'Product')}>
        <Bars bars={list.shown.map(([name, t, rank, share]) => ({ key: name, label: name, value: t, text: tonnes(t), note: rankNote(rank, share) }))} />{list.button}
      </Figure>}
      <Source names={['fao']} />
    </Part>
  );
}

function RegionCrops() {
  const { country, map, onOutline } = usePanel();
  const rows = (map?.regions ?? []).map((r, i) => ({ r, i })).filter(({ r }) => r.crops?.length), [one, many] = regionWord(map);
  if (rows.length < 2) return null;
  type Row = { r: RegionInfo; i: number };
  const columns: Column<Row>[] = [
    { id: 'name', head: one.charAt(0).toUpperCase() + one.slice(1), left: true, by: x => x.r.n, cell: x => <a href={routeHash({ cc: country.iso2, subject: 'farming', region: regionSlug(x.r.k) })}>{x.r.n}</a> },
    { id: 'crops', head: 'Main crops by area', left: true, cell: x => x.r.crops!.slice(0, 4).map(c => c[0]).join(', ') },
    { id: 'area', head: 'Harvested', by: x => x.r.cropland, cell: x => <>{hectares(x.r.cropland ?? 0)}<small>{percent(croplandShare(x.r) ?? 0)} of the land</small></> },
  ];
  return (
    <Part title={`What each ${one} grows`} estimate>
      <Table label="Main crops of each region" rows={rows} columns={columns} id={x => x.i} start="area" noun={many} onPoint={x => onOutline(x?.i)} />
      <Method kinds={['crops']} />
    </Part>
  );
}
