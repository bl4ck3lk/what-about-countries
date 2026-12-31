import { HERITAGE_READ, loadTexts, type HeritageRow } from '../atlas/data';
import { inText, whole } from '../atlas/format';
import { HERITAGE } from '../atlas/scales';
import { useFile } from '../atlas/useFile';
import { heritageKind } from '../map/describe';
import { usePanel } from './context';
import { Part, Prose, external, useMore } from './parts';

export interface Listed { site: HeritageRow; /** Distance from the open town */ km?: number }

/** World Heritage sites of a country, of a region or near a town, with UNESCO's own description. */
export function Heritage({ sites, title = 'World Heritage', first = 5, regions }: { sites: Listed[]; title?: string; first?: number; regions?: boolean }) {
  const { country, map, view, route, onLocate, onShow } = usePanel();
  const texts = useFile(loadTexts, sites.length ? country.iso2 : undefined), list = useMore(sites, first, 'sites');
  if (!sites.length) return null;
  return (
    <Part title={title}>
      <ul className="heritage">{list.shown.map(({ site, km }) => {
        const [id, name, , kind, lng, lat, region, , parts] = site, text = texts.value?.heritage?.[id];
        return <li key={id}>
          <h3>{lng !== null && lat !== null
            ? <button type="button" className="link" onClick={() => { if (route.subject === 'culture' && view !== 'heritage') onShow('heritage'); onLocate([lng, lat], name); }}>{name}</button>
            : name}</h3>
          <p className="soft"><i style={{ background: HERITAGE[kind][1] }} />{[heritageKind(site), km !== undefined ? `${whole(km)} km away` : '', regions ? map?.regions?.[region]?.n : '', parts ? `${parts} parts in ${inText(country.name)}` : ''].filter(Boolean).join(', ')}</p>
          <Prose text={text} limit={260} />
        </li>;
      })}</ul>
      {list.button}
      <p className="source">Source: <a {...external} href="https://whc.unesco.org/en/list/">UNESCO World Heritage List</a>, {HERITAGE_READ}. Texts under <a {...external} href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>; long ones are shortened.</p>
    </Part>
  );
}
