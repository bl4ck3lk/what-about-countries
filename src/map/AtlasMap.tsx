import { useEffect, useMemo, useRef, useState } from 'react';
import { LocateFixed, Minus, Plus, X } from 'lucide-react';
import { feature } from 'topojson-client';
import type { FeatureCollection } from 'geojson';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { loadTexts, loadWorld, type Site } from '../atlas/data';
import { shorten, whole } from '../atlas/format';
import { useFile } from '../atlas/useFile';
import { AtlasMap as Controller, type Hit, type PlaceOnMap } from './controller';
import { describe, hatchedKind, heritageKind, plantSource, siteOutput, siteSource, type Description } from './describe';
import type { View } from './scenes';
import { Legend } from './Legend';

const loadCountries = () => fetch(`${import.meta.env.BASE_URL}data/world-50m.topo.json`).then(answer => {
  if (!answer.ok) throw new Error(`world map: ${answer.status}`);
  return answer.json() as Promise<Topology<{ countries: GeometryCollection }>>;
});

interface Props {
  /** The country that is open, and its files when they have arrived */
  open?: string;
  place?: PlaceOnMap;
  views: View[];
  view: View;
  onView: (id: string) => void;
  pick?: string;
  onPick: (pick?: string) => void;
  region?: number;
  town?: number;
  /** A region that the reader points at in a table */
  outlined?: number;
  /** A place that the reader chose in a list: the map goes there and marks it */
  spot?: { at: [number, number]; name: string };
  name: string;
  onCountry: (cc: string) => void;
  onRegion: (index: number) => void;
  onTown: (index: number) => void;
}

interface Card { x: number; y: number; hit: Hit }

export function AtlasMap(props: Props) {
  const { open, place, views, view, onView, pick, onPick, region, town, outlined, spot, name } = props;
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<Controller>();
  const [failed, setFailed] = useState(false);
  const [hover, setHover] = useState<{ text: Description; x: number; y: number } | null>(null);
  const [card, setCard] = useState<Card>();
  const latest = useRef(props);
  latest.current = props;

  useEffect(() => {
    let live = true, controller: Controller | undefined;
    // The pills on the map are pictures with text, so their font has to be there first.
    const font = document.fonts.load('600 10.5px "Atlas Sans Semibold"').catch(() => undefined);
    Promise.all([loadCountries(), loadWorld(), font]).then(([topology, world]) => {
      if (!live || !box.current) return;
      controller = new Controller(box.current, feature(topology, topology.objects.countries) as FeatureCollection, world);
      controller.onHover = (hit, { x, y }) => {
        const { place, view } = latest.current, text = hit && describe(hit, place, view);
        setHover(text ? { text, x, y } : null);
      };
      controller.onHit = (hit, { x, y }) => {
        const { onCountry, onRegion, onTown } = latest.current;
        setCard(undefined);
        if (hit.kind === 'country') onCountry(hit.cc);
        else if (hit.kind === 'region') onRegion(hit.index);
        else if (hit.kind === 'town') onTown(hit.index);
        else setCard({ x, y, hit });
      };
      setMap(controller);
    }).catch(error => { console.error(error); if (live) setFailed(true); });
    return () => { live = false; controller?.destroy(); setMap(undefined); };
  }, []);

  useEffect(() => { setCard(undefined); setHover(null); }, [place, view.id]);
  useEffect(() => { void map?.apply({ open, place, paint: view.paint, region, town }); }, [map, open, place, view.paint, region, town]);
  useEffect(() => { map?.outline(outlined ?? -1); }, [map, outlined]);
  useEffect(() => {
    map?.locate(spot?.at, spot?.name);
    if (spot && matchMedia('(width < 900px)').matches) box.current?.scrollIntoView({ block: 'center' });
  }, [map, spot]);

  const right = hover && box.current ? hover.x > box.current.clientWidth - 230 : false;
  return (
    <section className="map" aria-label={`Map of ${name}`}>
      <div ref={box} className="map-box" onPointerLeave={() => setHover(null)} />
      {failed && <p className="map-message" role="alert">The map did not load. Your browser needs WebGL for it. The figures beside it still work.</p>}
      {views.length > 1 && <div className="map-views" role="group" aria-label="What the map shows">
        {views.map(v => <button type="button" key={v.id} aria-pressed={v.id === view.id} onClick={() => onView(v.id)}>{v.name}</button>)}
      </div>}
      <div className="map-zoom" role="group" aria-label="Zoom">
        <button type="button" aria-label="Zoom in" title="Zoom in" onClick={() => map?.zoom(1)}><Plus /></button>
        <button type="button" aria-label="Zoom out" title="Zoom out" onClick={() => map?.zoom(-1)}><Minus /></button>
        <button type="button" aria-label={`Show all of ${name}`} title={`Show all of ${name}`} onClick={() => map?.reset()}><LocateFixed /></button>
      </div>
      {view.legend && <Legend legend={view.legend} pick={pick} onPick={onPick} right={map?.keyOnRight(open)} />}
      {hover && !card && <div className={`map-hover ${right ? 'to-left' : ''}`} style={{ left: hover.x, top: hover.y }}>
        <strong>{hover.text.title}</strong>{hover.text.lines.map(line => <span key={line}>{line}</span>)}
      </div>}
      {card && place && <MapCard card={card} place={place} width={box.current?.clientWidth ?? 400} height={box.current?.clientHeight ?? 400} onClose={() => setCard(undefined)} />}
      <p className="map-credit">
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>, <a href="https://overturemaps.org/" target="_blank" rel="noopener noreferrer">Overture Maps Foundation</a>, Natural Earth
      </p>
    </section>
  );
}

export function siteLines(site: Site): string[] {
  return [
    ...siteOutput(site),
    site.firm ? `Operator: ${site.firm}` : '',
    site.staff ? `${whole(site.staff)} employees` : '',
    site.place ?? '',
    site.q ? 'The mark stands near the named place, not on the exact site.' : '',
  ].filter(Boolean);
}

function MapCard({ card, place, width, height, onClose }: { card: Card; place: PlaceOnMap; width: number; height: number; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const texts = useFile(loadTexts, card.hit.kind === 'heritage' ? place.cc : undefined);
  const content = useMemo((): { title: string; kind: string; lines: string[]; source: string; link?: string } | null => {
    const { hit } = card, { map } = place;
    if (hit.kind === 'site') {
      const s = map.sites?.[hit.index];
      return s ? { title: s.n, kind: s.mine ? 'Mine, quarry or well' : 'Works or plant', lines: siteLines(s), source: siteSource(s.src) } : null;
    }
    if (hit.kind === 'plant') {
      const p = map.power?.[hit.index];
      return p ? { title: p[0], kind: 'Power station', lines: [`${p[1]}, ${whole(p[2])} MW`, map.regions?.[p[5]]?.n ?? ''].filter(Boolean), source: plantSource(place.cc) } : null;
    }
    if (hit.kind === 'heritage') {
      const h = map.heritage?.[hit.index];
      return h ? { title: h[1], kind: `World Heritage: ${heritageKind(h).toLowerCase()}`, lines: [shorten(texts.value?.heritage?.[h[0]] ?? '', 420)].filter(Boolean), source: 'UNESCO, CC BY-SA 4.0', link: `https://whc.unesco.org/en/list/${h[0]}` } : null;
    }
    const text = describe(hit, place, { id: '', name: '', paint: { kind: 'relief' } });
    const sources: Partial<Record<Hit['kind'], string>> = { airport: 'OurAirports', port: 'Natural Earth', disputed: 'outline from Overture Maps Foundation' };
    return text && { title: text.title, kind: hit.kind === 'disputed' ? hatchedKind(hit.note) : '', lines: text.lines, source: sources[hit.kind] ?? 'GeoNames, Natural Earth, Wikidata' };
  }, [card, place, texts.value]);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); }, [card]);
  if (!content) return null;
  const left = Math.max(10, Math.min(card.x + 14, width - 300)), low = card.y > height * 0.55;
  return (
    <div ref={ref} className="map-card" role="dialog" aria-label={content.title} tabIndex={-1}
      style={{ left, ...(low ? { bottom: Math.max(10, height - card.y + 12) } : { top: Math.min(card.y + 12, height - 120) }) }}
      onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}>
      <button type="button" aria-label="Close" onClick={onClose}><X /></button>
      <h3>{content.title}</h3>
      {content.kind && <p className="card-kind">{content.kind}</p>}
      {content.lines.map(line => <p key={line}>{line}</p>)}
      <p className="source">{content.link ? <a href={content.link} target="_blank" rel="noopener noreferrer">{content.source}</a> : content.source}</p>
    </div>
  );
}
