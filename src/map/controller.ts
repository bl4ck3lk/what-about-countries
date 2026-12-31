import { Map as LibreMap, Marker, ScaleControl, addProtocol, setWorkerUrl, type ExpressionSpecification, type FilterSpecification, type GeoJSONSource, type LayerSpecification, type LngLatBoundsLike, type MapGeoJSONFeature, type MapMouseEvent, type SkySpecification, type StyleSpecification } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { feature } from 'topojson-client';
import type { Feature, FeatureCollection, Geometry, MultiPolygon, Polygon } from 'geojson';
import type { GeometryCollection, Topology, Polygon as TopoPolygon, MultiPolygon as TopoMultiPolygon } from 'topojson-specification';
import { GOODS, imageUrl, isCapital, isSeat, loadFarmland, loadTransport, type Geo, type PlaceMap, type Site, type WorldLabels } from '../atlas/data';
import { FUELS, NIGHT, OTHER_CROP, cropColours } from '../atlas/scales';
import { isDark, real } from '../atlas/theme';
import { COUNTRY_BY_ISO2 } from '../data/countries';
import { depth, outlines, outside, wholeOutline } from './clip';
import { PICTURE_RATIO, pictures } from './marks';

setWorkerUrl(workerUrl);

type Box = [number, number, number, number];
type Points = Feature<Geometry, Record<string, unknown>>[];

export interface PlaceOnMap { cc: string; geo: Geo; map: PlaceMap }

/** What the map shows. The subject and its options decide it; see scenes.ts. */
export type Paint =
  | { kind: 'relief' | 'political' | 'warmth' | 'rain' | 'density' | 'transport' | 'heritage' }
  | { kind: 'regions'; colours: (string | null)[] }
  | { kind: 'countries'; colours: Map<string, string> }
  | { kind: 'crops'; only?: string }
  | { kind: 'sites'; group?: string; good?: string }
  | { kind: 'plants'; fuel?: string };

export interface Scene {
  place?: PlaceOnMap; paint: Paint; region?: number; town?: number;
  /** The country that is open. Its files can still be on the way: then the map already flies there. */
  open?: string;
}

export type Hit =
  | { kind: 'country'; cc: string }
  | { kind: 'region'; index: number }
  | { kind: 'town'; index: number }
  | { kind: 'site'; index: number }
  | { kind: 'plant'; index: number }
  | { kind: 'airport' | 'port' | 'peak' | 'heritage'; index: number }
  | { kind: 'disputed'; name: string; note: string };

const SANS = ['Atlas Sans Medium'], BOLD = ['Atlas Sans Semibold'], ITALIC = ['Atlas Serif Italic'];
const root = () => `${location.origin}${import.meta.env.BASE_URL}data/atlas/`;
const MAX_ZOOM = 11;
const none: FeatureCollection = { type: 'FeatureCollection', features: [] };
const collection = (features: Points): FeatureCollection => ({ type: 'FeatureCollection', features });
const point = (lng: number, lat: number, properties: Record<string, unknown>): Points[number] => ({ type: 'Feature', properties, geometry: { type: 'Point', coordinates: [lng, lat] } });
const clean = (name?: string) => name?.replace(/\s+/g, ' ') ?? '';

// Tiles without land do not exist. A static host answers such a request with the start page, so the map asks only for real tiles.
let landTiles: Promise<Set<string>> | undefined;
const blank = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR42mNgAAIAAAUAAen63NgAAAAASUVORK5CYII='), c => c.charCodeAt(0));
addProtocol('land', async ({ url }, abort) => {
  const tile = url.slice('land://'.length);
  landTiles ??= fetch(`${root()}tiles/land.json`).then(r => r.json()).then((list: string[]) => new Set(list)).catch(error => { landTiles = undefined; throw error; });
  if (!(await landTiles).has(tile)) return { data: blank.slice().buffer };
  const answer = await fetch(`${root()}tiles/land/${tile}.webp`, { signal: abort.signal });
  if (!answer.ok) throw new Error(`land tile ${tile}: ${answer.status}`);
  return { data: await answer.arrayBuffer() };
});

const SOURCES = ['far', 'context', 'regions', 'outline', 'band', 'lines', 'disputed', 'rivers', 'lakes', 'towns', 'sites', 'plants', 'airports', 'ports', 'peaks', 'nature', 'heritage', 'names', 'farm', 'rail', 'road'] as const;

const label = (extra: Record<string, unknown> = {}) => ({ 'text-font': SANS, 'text-size': 12, 'text-max-width': 8, 'text-padding': 3, ...extra });
const halo = (colour: string, width = 1.3, back = 'halo') => ({ 'text-color': `var(--${colour})`, 'text-halo-color': `var(--${back})`, 'text-halo-width': width, 'text-halo-blur': 0.4 });
const byZoom = (...stops: number[]): ExpressionSpecification => ['interpolate', ['linear'], ['zoom'], ...stops] as unknown as ExpressionSpecification;

const PEAK = { layout: { ...label({ 'icon-image': 'peak', 'text-field': ['get', 't'], 'text-size': 10.5, 'text-anchor': 'top', 'text-offset': [0, 0.55], 'text-optional': true, 'symbol-sort-key': ['get', 's'] }) }, paint: halo('name-peak') };

/** The picture of the sea floor. On the dark page it lies more thinly over a deep blue, so that the sea stays darker than the land. */
const ocean = (dark: boolean) => dark
  ? { 'raster-opacity': 0.4, 'raster-saturation': 0.8, 'raster-contrast': 0.6, 'raster-brightness-max': 0.16 }
  : { 'raster-opacity': byZoom(0, 0.95, 4, 0.75, 7, 0.4), 'raster-saturation': -0.12, 'raster-contrast': 0, 'raster-brightness-max': 1 };
/** The haze at the edge of the globe. It would lighten the dark sea more than the land. */
const haze = (dark: boolean): SkySpecification => ({ 'atmosphere-blend': dark ? 0 : ['interpolate', ['linear'], ['zoom'], 0, 0.55, 5, 0.3, 7, 0] });

/** Layers of the whole-world view, then layers of one place. The order is the drawing order. The colours stand in src/colours.css. */
function layers(): LayerSpecification[] {
  return [
    { id: 'back', type: 'background', paint: { 'background-color': 'var(--map-sea)' } },
    { id: 'sea', type: 'raster', source: 'sea', paint: { 'raster-fade-duration': 0, ...ocean(isDark()) } },
    { id: 'w-base', type: 'fill', source: 'world', paint: { 'fill-color': 'var(--map-land)' } },
    // One pixel of this picture is 5 km wide. Close up it would only blur the coast.
    { id: 'land', type: 'raster', source: 'land', paint: { 'raster-fade-duration': 0, 'raster-opacity': byZoom(6, 1, 8, 0) } },
    { id: 'w-fill', type: 'fill', source: 'world', layout: { visibility: 'none' }, paint: { 'fill-color': 'var(--map-empty)', 'fill-opacity': 0.94 } },
    { id: 'w-lines', type: 'line', source: 'world-lines', paint: { 'line-color': 'var(--map-gap)', 'line-width': byZoom(0, 0.5, 4, 1.1), 'line-opacity': 0.95 } },
    { id: 'w-lines-dark', type: 'line', source: 'world-lines', paint: { 'line-color': 'var(--map-border)', 'line-width': byZoom(0, 0.35, 4, 0.7), 'line-opacity': 0.75 } },
    // One place
    // Other land is quiet. The files of a place hold its neighbours in detail for the area around it, and the coarse world map covers the rest.
    // Fills are opaque, with the pictures of the land faintly over them: MapLibre cuts a shape into triangles, and near an enclave some of
    // them overlap. A transparent fill would show the overlap as a wedge.
    { id: 'p-far', type: 'fill', source: 'far', paint: { 'fill-color': 'var(--map-quiet)', 'fill-antialias': false } },
    { id: 'p-near', type: 'fill', source: 'context', paint: { 'fill-color': 'var(--map-quiet)', 'fill-antialias': false } },
    // Some claimed areas belong to no neighbour and to no region, so they need ground of their own.
    { id: 'p-claims', type: 'fill', source: 'disputed', paint: { 'fill-color': 'var(--map-quiet)', 'fill-antialias': false } },
    { id: 'p-land', type: 'raster', source: 'land', paint: { 'raster-fade-duration': 0, 'raster-saturation': -0.45, 'raster-opacity': byZoom(6, 0.21, 8, 0) } },
    { id: 'p-base', type: 'fill', source: 'regions', paint: { 'fill-color': 'var(--map-land)' } },
    { id: 'p-shade', type: 'fill', source: 'regions', layout: { visibility: 'none' }, paint: { 'fill-color': 'var(--map-empty)' } },
    { id: 'p-farm', type: 'circle', source: 'farm', layout: { visibility: 'none' }, paint: {} },
    { id: 'p-disputed', type: 'fill', source: 'disputed', paint: { 'fill-pattern': 'hatch', 'fill-opacity': 0.8 } },
    { id: 'p-lakes', type: 'fill', source: 'lakes', paint: { 'fill-color': 'var(--map-lake)', 'fill-outline-color': 'var(--map-shore)' } },
    { id: 'p-rivers', type: 'line', source: 'rivers', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': 'var(--map-river)', 'line-width': ['interpolate', ['exponential', 1.3], ['zoom'], 2, ['*', 0.09, ['-', 11, ['get', 'r']]], 8, ['*', 0.3, ['-', 11, ['get', 'r']]]], 'line-opacity': 0.85 } },
    { id: 'p-road', type: 'line', source: 'road', layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': 'var(--map-road)', 'line-width': ['interpolate', ['linear'], ['zoom'], 3, ['match', ['get', 'r'], 1, 1.1, 2, 0.6, 0.35], 8, ['match', ['get', 'r'], 1, 3, 2, 2, 1.3]] } },
    { id: 'p-rail', type: 'line', source: 'rail', layout: { visibility: 'none', 'line-join': 'round' }, paint: { 'line-color': 'var(--map-rail)', 'line-width': ['interpolate', ['linear'], ['zoom'], 3, 0.7, 8, 1.8], 'line-opacity': 0.9 } },
    { id: 'p-ties', type: 'line', source: 'rail', layout: { visibility: 'none' }, paint: { 'line-color': 'var(--map-rail)', 'line-width': byZoom(3, 2.4, 8, 5.5), 'line-dasharray': [0.28, 1.7], 'line-opacity': 0.9 } },
    { id: 'p-region-lines', type: 'line', source: 'lines', filter: ['==', ['get', 'k'], 'region'], layout: { 'line-join': 'round' }, paint: { 'line-color': 'var(--map-region)', 'line-width': byZoom(2, 1, 5, 1.2, 8, 1.5), 'line-opacity': 0.85 } },
    { id: 'p-coast', type: 'line', source: 'lines', filter: ['==', ['get', 'k'], 'coast'], layout: { 'line-join': 'round' }, paint: { 'line-color': 'var(--map-coast)', 'line-width': byZoom(2, 0.5, 8, 1) } },
    { id: 'p-country-lines', type: 'line', source: 'lines', filter: ['==', ['get', 'k'], 'country'], layout: { 'line-join': 'round' }, paint: { 'line-color': 'var(--map-border)', 'line-width': byZoom(2, 0.8, 8, 1.7) } },
    { id: 'p-disputed-lines', type: 'line', source: 'lines', filter: ['==', ['get', 'k'], 'disputed'], paint: { 'line-color': 'var(--map-claim)', 'line-width': byZoom(2, 1, 8, 1.8), 'line-dasharray': [2.5, 2] } },
    // The band along the inside of the border marks the chosen country, as on a printed political map.
    { id: 'p-band', type: 'line', source: 'band', layout: { 'line-join': 'round' }, paint: { 'line-color': 'var(--accent)', 'line-opacity': 0.26, 'line-width': byZoom(1, 3, 4, 7, 8, 12), 'line-offset': byZoom(1, 1.5, 4, 3.5, 8, 6) } },
    { id: 'p-edge', type: 'line', source: 'outline', layout: { 'line-join': 'round' }, paint: { 'line-color': 'var(--accent)', 'line-width': byZoom(1, 0.8, 4, 1.2, 8, 1.8) } },
    { id: 'p-hover', type: 'line', source: 'regions', filter: ['==', ['get', 'i'], -1], layout: { 'line-join': 'round' }, paint: { 'line-color': 'var(--ink)', 'line-width': 1.6 } },
    { id: 'p-chosen-fill', type: 'fill', source: 'regions', filter: ['==', ['get', 'i'], -1], paint: { 'fill-color': 'var(--accent)', 'fill-opacity': 0.1 } },
    { id: 'p-chosen-back', type: 'line', source: 'regions', filter: ['==', ['get', 'i'], -1], layout: { 'line-join': 'round' }, paint: { 'line-color': 'var(--map-gap)', 'line-width': 5 } },
    { id: 'p-chosen', type: 'line', source: 'regions', filter: ['==', ['get', 'i'], -1], layout: { 'line-join': 'round' }, paint: { 'line-color': 'var(--accent)', 'line-width': 2.6 } },
    { id: 'p-plants', type: 'circle', source: 'plants', layout: { visibility: 'none', 'circle-sort-key': ['-', ['get', 'mw']] }, paint: { 'circle-color': ['match', ['get', 'fuel'], ...FUELS.flat(), 'var(--fuel-other)'], 'circle-opacity': 0.82, 'circle-stroke-color': 'var(--map-gap)', 'circle-stroke-width': 0.9, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 2, ['*', 0.09, ['sqrt', ['get', 'mw']]], 7, ['*', 0.24, ['sqrt', ['get', 'mw']]]] } },
    { id: 'p-site-dots', type: 'circle', source: 'sites', layout: { visibility: 'none' }, paint: { 'circle-color': 'var(--map-border)', 'circle-radius': byZoom(2, 1.6, 6, 3), 'circle-stroke-color': 'var(--map-gap)', 'circle-stroke-width': 0.6 } },
    // Names, least important first; the map places the last layer first.
    { id: 'w-water', type: 'symbol', source: 'water', layout: { ...label({ 'text-field': ['get', 'n'], 'text-font': ITALIC, 'text-size': ['interpolate', ['linear'], ['zoom'], 0, ['match', ['get', 'r'], 0, 13, 11], 5, ['match', ['get', 'r'], 0, 19, 1, 16, 13]], 'text-letter-spacing': 0.08, 'text-max-width': 7, 'text-rotate': ['get', 'a'], 'text-rotation-alignment': 'map', 'symbol-sort-key': ['get', 'r'] }) }, paint: halo('name-sea', 0.9, 'halo-sea'), filter: ['<=', ['get', 'z'], ['zoom']] as FilterSpecification },
    { id: 'p-nature', type: 'symbol', source: 'nature', layout: { ...label({ 'text-field': ['get', 'n'], 'text-font': ITALIC, 'text-size': byZoom(3, 11.5, 8, 15), 'text-letter-spacing': 0.12, 'text-max-width': 9, 'text-rotate': ['get', 'a'], 'text-rotation-alignment': 'map', 'symbol-sort-key': ['get', 's'] }) }, paint: halo('name-nature', 1, 'halo-soft') },
    { id: 'p-rivers-names', type: 'symbol', source: 'rivers', minzoom: 4.2, filter: ['!=', ['get', 'n'], ''], layout: { ...label({ 'symbol-placement': 'line', 'symbol-spacing': 420, 'text-field': ['get', 'n'], 'text-font': ITALIC, 'text-size': 11.5, 'text-letter-spacing': 0.05, 'text-offset': [0, -0.65] }) }, paint: halo('name-water', 1, 'halo-soft') },
    { id: 'p-lakes-names', type: 'symbol', source: 'lakes', minzoom: 4.4, filter: ['!=', ['get', 'n'], ''], layout: { ...label({ 'text-field': ['get', 'n'], 'text-font': ITALIC, 'text-size': 11.5 }) }, paint: halo('name-water', 1, 'halo-soft') },
    { id: 'p-peaks', type: 'symbol', source: 'peaks', filter: ['>', ['get', 'i'], 0], ...PEAK },
    { id: 'p-heritage', type: 'symbol', source: 'heritage', layout: { visibility: 'none', ...label({ 'icon-image': ['get', 'icon'], 'icon-allow-overlap': true, 'text-field': ['get', 'n'], 'text-size': 11, 'text-anchor': 'top', 'text-offset': [0, 0.9], 'text-optional': true, 'text-max-width': 11 }) }, paint: halo('name-heritage') },
    { id: 'p-ports', type: 'symbol', source: 'ports', layout: { visibility: 'none', ...label({ 'icon-image': 'anchor', 'text-field': ['get', 'n'], 'text-size': 11, 'text-anchor': 'top', 'text-offset': [0, 0.9], 'text-optional': true, 'symbol-sort-key': ['get', 's'] }) }, paint: halo('name-port') },
    { id: 'p-airports-more', type: 'symbol', source: 'airports', filter: ['!', ['get', 'main']], layout: { visibility: 'none', ...label({ 'icon-image': 'plane', 'icon-size': ['match', ['get', 'size'], 1, 0.9, 2, 0.8, 0.66], 'text-field': ['get', 't'], 'text-size': 11, 'text-anchor': 'top', 'text-offset': [0, 0.9], 'text-optional': true, 'symbol-sort-key': ['get', 's'] }) }, paint: halo('name-airport') },
    { id: 'p-sites', type: 'symbol', source: 'sites', layout: { visibility: 'none', ...label({ 'icon-image': ['get', 'icon'], 'icon-padding': 1, 'symbol-sort-key': ['get', 's'], 'text-field': ['step', ['zoom'], '', 6, ['get', 'n']], 'text-size': 11, 'text-anchor': 'top', 'text-offset': [0, 0.95], 'text-optional': true, 'text-max-width': 10 }) }, paint: halo('ink') },
    { id: 'p-chosen-ring', type: 'circle', source: 'towns', filter: ['==', ['get', 'i'], -1], paint: { 'circle-radius': 11, 'circle-color': 'var(--accent)', 'circle-opacity': 0.16, 'circle-stroke-color': 'var(--accent)', 'circle-stroke-width': 2.2 } },
    { id: 'p-towns-more', type: 'symbol', source: 'towns', filter: ['!', ['get', 'main']], layout: { ...label({ 'icon-image': ['get', 'icon'], 'icon-allow-overlap': false, 'icon-padding': 1, 'text-field': ['get', 'n'], 'text-font': ['case', ['<=', ['get', 's'], 3], ['literal', BOLD], ['literal', SANS]], 'text-size': ['interpolate', ['linear'], ['zoom'], 2, ['get', 'z1'], 8, ['get', 'z2']], 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 0.62, 'text-justify': 'auto', 'text-padding': 2, 'symbol-sort-key': ['get', 's'] }) }, paint: halo('ink', 1.5) },
    { id: 'p-region-names', type: 'symbol', source: 'names', layout: { ...label({ 'text-field': ['get', 'n'], 'text-font': BOLD, 'text-size': byZoom(3, 11, 6, 14, 9, 17), 'text-letter-spacing': 0.06, 'text-max-width': 7, 'text-padding': 4, 'symbol-sort-key': ['-', ['get', 'room']], 'text-variable-anchor': ['center', 'top', 'bottom'], 'text-radial-offset': 0.9 }) }, paint: halo('name-region', 1.4, 'halo-soft') },
    { id: 'p-towns', type: 'symbol', source: 'towns', filter: ['get', 'main'], layout: { ...label({ 'icon-image': ['get', 'icon'], 'icon-allow-overlap': false, 'icon-padding': 1, 'text-field': ['get', 'n'], 'text-font': ['case', ['<=', ['get', 's'], 3], ['literal', BOLD], ['literal', SANS]], 'text-size': ['interpolate', ['linear'], ['zoom'], 2, ['get', 'z1'], 8, ['get', 'z2']], 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 0.62, 'text-justify': 'auto', 'text-padding': 2, 'symbol-sort-key': ['get', 's'] }) }, paint: halo('ink', 1.5) },
    // The highest point of the country gets its place before towns and regions.
    { id: 'p-summit', type: 'symbol', source: 'peaks', filter: ['==', ['get', 'i'], 0], ...PEAK, layout: { ...PEAK.layout, 'text-font': BOLD, 'text-size': 11 } },
    // The largest airports stand on their towns, so they come before the towns; the names of the towns then move aside.
    { id: 'p-airports', type: 'symbol', source: 'airports', filter: ['get', 'main'], layout: { visibility: 'none', ...label({ 'icon-image': 'plane', 'icon-allow-overlap': true, 'text-field': ['get', 't'], 'text-size': 11, 'text-anchor': 'top', 'text-offset': [0, 0.9], 'text-optional': true, 'symbol-sort-key': ['get', 's'] }) }, paint: halo('name-airport') },
    { id: 'w-towns', type: 'symbol', source: 'world-towns', minzoom: 3.4, layout: { ...label({ 'icon-image': ['case', ['==', ['get', 'c'], 1], 'capital', 'town'], 'icon-size': 0.85, 'text-field': ['get', 'n'], 'text-size': byZoom(3, 10.5, 6, 13), 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 0.62, 'symbol-sort-key': ['get', 's'] }) }, paint: halo('name-city', 1.2) },
    { id: 'w-dots', type: 'circle', source: 'world-names', filter: ['==', ['get', 'tiny'], 1], paint: { 'circle-radius': byZoom(0, 1.8, 4, 3.6), 'circle-color': 'var(--map-gap)', 'circle-stroke-color': 'var(--name-city)', 'circle-stroke-width': 1.1 } },
    { id: 'w-names', type: 'symbol', source: 'world-names', layout: { ...label({ 'text-field': ['get', 'n'], 'text-font': BOLD, 'text-size': ['interpolate', ['linear'], ['zoom'], 0, ['get', 'z1'], 5, ['get', 'z2']], 'text-letter-spacing': 0.03, 'text-max-width': 6.5, 'symbol-sort-key': ['get', 's'], 'text-variable-anchor': ['center', 'top', 'bottom', 'left', 'right'], 'text-radial-offset': 0.55 }) }, paint: halo('name-country', 1.3) },
    { id: 'p-chosen-town', type: 'symbol', source: 'towns', filter: ['==', ['get', 'i'], -1], layout: { ...label({ 'icon-image': ['get', 'icon'], 'icon-allow-overlap': true, 'text-allow-overlap': true, 'text-field': ['get', 'n'], 'text-font': BOLD, 'text-size': 16, 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 1, 'text-justify': 'auto' }) }, paint: halo('ink', 1.8) },
  ] as LayerSpecification[];
}

/** These layers show the chosen country at any zoom; the others appear close to its own window. */
const ANY_ZOOM = ['p-band', 'p-edge', 'p-base', 'p-chosen', 'p-chosen-back', 'p-chosen-fill', 'p-chosen-ring', 'p-chosen-town'];
const SHADED: Paint['kind'][] = ['regions', 'density', 'rain', 'warmth', 'crops', 'sites', 'plants', 'transport'];

export class AtlasMap {
  readonly map: LibreMap;
  private ready: Promise<void>;
  private scene?: Scene;
  private images: string[] = [];
  private hovered = -1;
  private lastFit = '';
  private disposed = false;
  private dark = isDark();
  private worldNames: Points = [];
  private readonly world: WorldLabels;
  onHit: (hit: Hit, at: { x: number; y: number; lngLat: [number, number] }) => void = () => {};
  onHover: (hit: Hit | null, at: { x: number; y: number }) => void = () => {};

  constructor(container: HTMLElement, private readonly countries: FeatureCollection, world: WorldLabels) {
    this.world = world;
    const source = (data: FeatureCollection, more = {}) => ({ type: 'geojson' as const, data, ...more });
    const style: StyleSpecification = {
      version: 8,
      projection: { type: 'globe' },
      light: { anchor: 'map', position: [1.5, 90, 80] },
      sky: haze(isDark()),
      sources: {
        sea: { type: 'raster', tiles: [`${root()}tiles/sea/{z}/{x}/{y}.webp`], tileSize: 512, maxzoom: 3 },
        land: { type: 'raster', tiles: ['land://{z}/{x}/{y}'], tileSize: 512, maxzoom: 4 },
        world: source(countries, { tolerance: 0.2 }), 'world-lines': source(collection(countries.features.map(outlines) as Points), { tolerance: 0.2 }),
        'world-names': source(none), 'world-towns': source(none), water: source(none),
        ...Object.fromEntries(SOURCES.map(name => [name, source(none, name === 'outline' ? { buffer: 256 } : name === 'band' ? { buffer: 256, tolerance: 3 } : name === 'farm' ? { buffer: 32 } : {})])),
      },
      layers: real(layers()),
    };
    this.map = new LibreMap({
      container, style, center: [12, 22], zoom: Math.max(0.4, Math.log2(Math.min(container.clientWidth, container.clientHeight) * 0.86 * Math.PI / 512)), minZoom: 0.3, maxZoom: MAX_ZOOM, attributionControl: false, maplibreLogo: false,
      pitchWithRotate: false, dragRotate: false, maxPitch: 0, fadeDuration: 120, renderWorldCopies: false,
    });
    this.map.touchZoomRotate.disableRotation();
    this.map.keyboard.disableRotation();
    this.map.addControl(new ScaleControl({ maxWidth: 110, unit: 'metric' }), 'bottom-left');
    for (const [name, picture] of pictures()) this.map.addImage(name, picture, { pixelRatio: PICTURE_RATIO });

    this.worldNames = Object.entries(world.places).map(([cc, p]) => {
      const size = Math.log10(Math.max(p.km2, 1));
      return point(p.label[0], p.label[1], { cc, n: COUNTRY_BY_ISO2.get(cc)?.name ?? cc, s: -p.km2, tiny: p.km2 < 6000 ? 1 : 0, z1: size > 6.6 ? 12.5 : size > 5.7 ? 11 : 9.5, z2: size > 6.6 ? 21 : size > 5.4 ? 17 : 13 });
    });
    this.ready = new Promise(done => {
      const start = () => {
        this.set('world-names', this.worldNames);
        this.set('world-towns', world.towns.map(([n, lng, lat, pop, cc, capital]) => point(lng, lat, { n, cc, c: capital, s: -pop })));
        this.set('water', world.water.map(([n, lng, lat, r, km, a]) => point(lng, lat, { n, r, a: Math.abs(a) > 60 ? 0 : a, z: r === 0 ? 0 : km > 1800 ? 1 : km > 700 ? 3 : 5 })));
        done();
      };
      if (this.map.isStyleLoaded()) start(); else this.map.once('style.load', start);
    });
    this.map.on('mousemove', e => this.pointer(e));
    this.map.on('mouseout', () => { this.outline(-1); this.onHover(null, { x: 0, y: 0 }); });
    this.map.on('click', e => {
      const hit = this.find(e);
      if (hit) this.onHit(hit, { x: e.point.x, y: e.point.y, lngLat: [e.lngLat.lng, e.lngLat.lat] });
    });
  }

  destroy() { this.disposed = true; this.map.remove(); }
  private set(name: string, data: FeatureCollection | Points) {
    (this.map.getSource(name) as GeoJSONSource | undefined)?.setData(Array.isArray(data) ? collection(data) : data);
  }
  private show(id: string, visible: boolean) { this.map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none'); }
  private paint(id: string, paint: Record<string, unknown>) { for (const [name, value] of Object.entries(paint)) this.map.setPaintProperty(id, name as 'fill-color', value === undefined ? undefined : real(value) as string); }

  /** Which thing is under the pointer. Marks come before regions, and regions before neighbours. */
  private find(e: MapMouseEvent): Hit | null {
    const ask = (layers: string[], reach = 0): MapGeoJSONFeature | undefined => {
      const { x, y } = e.point;
      return this.map.queryRenderedFeatures(reach ? [[x - reach, y - reach], [x + reach, y + reach]] : e.point, { layers })[0];
    };
    const mark = ask(['p-sites', 'p-plants', 'p-airports', 'p-airports-more', 'p-ports', 'p-heritage', 'p-site-dots', 'p-summit', 'p-peaks', 'p-chosen-town', 'p-towns', 'p-towns-more'], 3);
    if (mark) {
      const kind = ({ 'p-sites': 'site', 'p-site-dots': 'site', 'p-plants': 'plant', 'p-airports': 'airport', 'p-airports-more': 'airport', 'p-ports': 'port', 'p-heritage': 'heritage', 'p-peaks': 'peak', 'p-summit': 'peak', 'p-chosen-town': 'town', 'p-towns': 'town', 'p-towns-more': 'town' } as const)[mark.layer.id as 'p-sites'];
      return { kind, index: mark.properties.i as number } as Hit;
    }
    const claim = ask(['p-disputed']);
    if (claim) return { kind: 'disputed', name: claim.properties.name as string, note: claim.properties.note as string };
    const region = ask(['p-base']);
    if (region && this.scene?.place?.map.regions?.length) return { kind: 'region', index: region.properties.i as number };
    const name = ask(['w-dots', 'w-names'], 4);
    if (name) return { kind: 'country', cc: name.properties.cc as string };
    const next = ask(['p-near', 'w-base']);
    const cc = (next?.properties.cc ?? next?.properties.iso2) as string | undefined;
    if (cc && cc !== this.scene?.place?.cc && COUNTRY_BY_ISO2.has(cc)) return { kind: 'country', cc };
    return null;
  }
  private pointer(e: MapMouseEvent) {
    const hit = this.find(e);
    this.map.getCanvas().style.cursor = hit ? 'pointer' : '';
    this.outline(hit?.kind === 'region' ? hit.index : -1);
    this.onHover(hit, { x: e.point.x, y: e.point.y });
  }
  /** Marks a region, for example while the reader points at its row in a table. */
  outline(index: number) {
    if (index === this.hovered) return;
    this.hovered = index;
    this.map.setFilter('p-hover', ['==', ['get', 'i'], index]);
  }

  async apply(scene: Scene) {
    await this.ready;
    if (this.disposed) return;
    const before = this.scene;
    this.scene = scene;
    if (before?.place?.cc !== scene.place?.cc) this.load(scene.place);
    this.colour(scene);
    const chosen: FilterSpecification = ['==', ['get', 'i'], scene.region ?? -1];
    for (const id of ['p-chosen', 'p-chosen-back', 'p-chosen-fill']) this.map.setFilter(id, chosen);
    const town: ExpressionSpecification = ['==', ['get', 'i'], scene.town ?? -1];
    for (const id of ['p-chosen-ring', 'p-chosen-town']) this.map.setFilter(id, town);
    this.map.setFilter('p-towns', ['all', ['get', 'main'], ['!', town]]);
    this.map.setFilter('p-towns-more', ['all', ['!', ['get', 'main']], ['!', town]]);
    this.camera(scene);
  }

  /** Draws the same scene in the colours of the light or of the dark page. */
  async recolour() {
    await this.ready;
    if (this.disposed || this.dark === isDark()) return;
    this.dark = isDark();
    for (const { id, paint } of layers()) this.paint(id, Object.fromEntries(Object.entries(paint ?? {}).filter(([, value]) => JSON.stringify(value).includes('var('))));
    for (const [name, picture] of pictures()) this.map.updateImage(name, picture);
    this.map.setSky(haze(this.dark));
    if (this.scene) this.colour(this.scene);
  }

  private load(place?: PlaceOnMap) {
    for (const id of this.images) { this.map.removeLayer(id); this.map.removeSource(id); }
    this.images = [];
    this.hovered = -1;
    const names = this.worldNames.filter(f => f.properties?.cc !== place?.cc);
    this.set('world-names', names);
    if (!place) { for (const s of SOURCES) this.set(s, none); return; }
    const { geo, map } = place, o = geo.objects;
    const get = (object: GeometryCollection) => feature(geo as unknown as Topology, object) as FeatureCollection;
    const line = (object: GeometryCollection, k: string) => get(object).features.map(f => ({ ...f, properties: { k } }));
    this.set('context', get(o.context));
    this.set('far', outside(this.countries.features.filter(f => f.properties?.iso2 !== place.cc), geo.windows));
    this.set('regions', get(o.regions));
    this.set('disputed', get(o.disputed));
    this.set('lines', [...line(o.regionLines, 'region'), ...line(o.coast, 'coast'), ...line(o.countryLines, 'country'), ...line(o.disputedLines, 'disputed')]);
    for (const water of ['rivers', 'lakes'] as const) this.set(water, get(o[water]).features.map(f => ({ ...f, properties: { n: clean(f.properties?.n as string), r: f.properties?.r ?? 6 } })));
    // The outline of Antarctica also runs along the 180° line and around the pole. Its coast is the line to show.
    const outline = place.cc === 'AQ' ? line(o.coast, 'coast') : [wholeOutline(geo as unknown as Topology, o.regions.geometries as unknown as { arcs?: unknown[] }[]) as Points[number]];
    this.set('outline', outline); this.set('band', outline);
    // Along a jagged coast the full band would cover half of the land.
    const fit = this.fitZoom(this.world.places[place.cc].view), full = fit < 4 ? 3 + Math.max(0, fit - 1) * 4 / 3 : Math.min(12, 7 + (fit - 4) * 1.25);
    const share = place.cc === 'AQ' ? 1 : Math.min(1, Math.max(0.25, 0.22 * depth(outline[0] as Feature<MultiPolygon>, fit) / full));
    this.map.setPaintProperty('p-band', 'line-width', byZoom(1, 3 * share, 4, 7 * share, 8, 12 * share));
    this.map.setPaintProperty('p-band', 'line-offset', byZoom(1, 1.5 * share, 4, 3.5 * share, 8, 6 * share));
    this.set('names', (map.regions ?? []).map((r, i) => point(geo.labels[i][0], geo.labels[i][1], { i, n: r.n, room: geo.labels[i][2] })));
    const biggest = map.towns?.[0]?.[3] ?? 1;
    this.set('towns', (map.towns ?? []).map((t, i) => {
      const capital = isCapital(t), seat = isSeat(t), rank = i + 1, big = t[3] > biggest / 12 || t[3] > 1e6;
      return point(t[1], t[2], { i, n: t[0], main: capital || rank <= 6 || (seat && rank <= 24), s: capital ? 0 : seat ? rank * 0.55 + 0.5 : rank + 1, icon: capital ? 'capital' : seat ? 'seat' : big ? 'town-large' : 'town', z1: capital ? 13 : big ? 11.5 : 10.5, z2: capital ? 19 : big ? 16 : 13 });
    }));
    const turn = turns(map.sites ?? []);
    this.set('sites', (map.sites ?? []).flatMap((s, i) => s.at ? [point(s.at[0], s.at[1], { i, n: s.n, s: turn[i], icon: `good-${s.g[0][0]}`, goods: s.g.map(g => g[0]).join(' ') })] : []));
    this.set('plants', (map.power ?? []).map((p, i) => point(p[3], p[4], { i, n: p[0], fuel: p[1], mw: p[2] })));
    this.set('airports', (map.airports ?? []).map((a, i) => point(a[2], a[3], { i, t: a[1], s: i, size: a[4], main: i < 12 && a[4] === 1 })));
    this.set('ports', (map.ports ?? []).map((p, i) => point(p[1], p[2], { i, n: p[0], s: p[3] })));
    this.set('peaks', (map.peaks ?? []).map((p, i) => point(p[2], p[3], { i, s: i, t: `${p[0]}\n${p[1].toLocaleString('en-GB')} m` })));
    this.set('nature', (map.nature ?? []).map((n, i) => point(n[2], n[3], { n: n[0], a: Math.abs(n[5]) > 62 ? 0 : n[5], s: i })));
    this.set('heritage', (map.heritage ?? []).flatMap(([, n, , kind, lng, lat], i) => lng === null || lat === null ? [] : [point(lng, lat, { i, n, icon: `heritage-${kind}` })]));
    for (const s of ['farm', 'rail', 'road'] as const) this.set(s, none);
    (map.relief ?? []).forEach((r, i) => this.image(`p-relief-${i}`, 'relief', r.f, r.box));
    // Outside a country's own window the coarse world map takes over.
    const near = fit - 1.5;
    for (const id of this.map.getLayersOrder()) {
      if (id.startsWith('p-') && !ANY_ZOOM.includes(id)) this.map.setLayerZoomRange(id, Math.max(0, near, id.endsWith('-names') && id !== 'p-region-names' ? 4.2 : 0), 24);
    }
    this.near = near;
  }
  private near = 0;

  private image(id: string, kind: 'relief' | 'density' | 'rain' | 'warmth', file: string, [west, s, east, n]: Box) {
    // Places across the 180° line have longitudes beyond it. MapLibre takes an image only when its centre lies within ±180°.
    const turn = Math.floor(((west + east) / 2 + 180) / 360) * 360, w = west - turn, e = east - turn;
    this.map.addSource(id, { type: 'image', url: new URL(imageUrl(kind, file), location.href).href, coordinates: [[w, n], [e, n], [e, s], [w, s]] });
    this.map.addLayer({ id, type: 'raster', source: id, paint: { 'raster-fade-duration': 0, 'raster-resampling': kind === 'relief' ? 'linear' : 'nearest' } }, 'p-shade');
    this.images.push(id);
  }

  private colour({ place, paint }: Scene) {
    const { map, dark } = this;
    const world = !place, countries = paint.kind === 'countries', shaded = SHADED.includes(paint.kind);
    // The whole world
    this.show('w-fill', countries);
    if (paint.kind === 'countries') this.paint('w-fill', { 'fill-color': paint.colours.size ? ['match', ['get', 'iso2'], ...[...paint.colours].flat(), 'var(--map-empty)'] : 'var(--map-empty)' });
    this.show('w-lines', countries); this.show('w-lines-dark', !countries);
    const range = world || countries ? 24 : this.near;
    for (const id of ['w-lines', 'w-lines-dark', 'w-towns']) map.setLayerZoomRange(id, id === 'w-towns' ? 3.4 : 0, Math.max(range, id === 'w-towns' ? 3.5 : 0.1));
    this.show('w-towns', !countries);
    // One place. Antarctica has no relief images of its own: the world map shows its ice.
    const near = !!place && !countries, quiet = near && place.cc !== 'AQ';
    this.paint('sea', ocean(dark));
    // The dark page shows the same pictures of the land with less light.
    this.paint('land', { 'raster-saturation': quiet ? -0.45 : 0, 'raster-opacity': byZoom(6, quiet ? 0.75 : 1, 8, 0), 'raster-brightness-max': dark ? 0.55 : 1 });
    this.paint('p-land', { 'raster-brightness-max': dark ? 0.4 : 1 });
    for (const id of ['w-base', 'land']) map.setLayerZoomRange(id, 0, quiet ? Math.max(this.near, 0.1) : 24);
    for (const id of ['p-disputed', 'p-lakes', 'p-rivers', 'p-coast', 'p-country-lines', 'p-disputed-lines', 'p-region-lines']) this.show(id, near);
    for (const id of ['p-far', 'p-near', 'p-claims', 'p-land', 'p-base']) this.show(id, quiet);
    const political = near && paint.kind === 'political', regions = near && paint.kind === 'regions', relief = near && ['relief', 'heritage'].includes(paint.kind);
    for (const id of this.images.filter(i => i.startsWith('p-relief'))) {
      this.show(id, near && !['rain', 'warmth', 'density'].includes(paint.kind));
      this.paint(id, { 'raster-saturation': relief ? 0 : -1, 'raster-opacity': relief ? 1 : political ? 0.11 : 0.4, 'raster-brightness-min': relief || dark ? 0 : 0.35, 'raster-brightness-max': !dark ? 1 : relief ? 0.55 : 0.28 });
      map.moveLayer(id, political ? 'p-farm' : 'p-shade');
    }
    for (const kind of ['density', 'rain', 'warmth'] as const) {
      const wanted = near && paint.kind === kind;
      const own = this.images.filter(i => i.startsWith(`p-${kind}`));
      if (wanted && !own.length) (place!.map.relief ?? []).forEach((r, i) => { this.image(`p-${kind}-${i}`, kind, r.f, r.box); map.setLayerZoomRange(`p-${kind}-${i}`, Math.max(0, this.near), 24); });
      for (const id of own) this.show(id, wanted);
      if (wanted) for (const id of this.images.filter(i => i.startsWith(`p-${kind}`))) this.paint(id, dark ? NIGHT : Object.fromEntries(Object.keys(NIGHT).map(name => [name, undefined])));
    }
    this.show('p-shade', political || regions);
    if (political) this.paint('p-shade', { 'fill-color': politicalColours(place!.geo) });
    if (regions) this.paint('p-shade', { 'fill-color': ['match', ['get', 'i'], ...paint.colours.flatMap((c, i) => [i, c ?? 'var(--map-empty)']), 'var(--map-empty)'] });
    this.paint('p-region-lines', { 'line-color': regions ? 'var(--map-gap)' : ['rain', 'warmth'].includes(paint.kind) ? 'var(--map-gap-soft)' : 'var(--map-region)' });

    const marks: Partial<Record<Paint['kind'], string[]>> = {
      relief: ['p-nature', 'p-peaks', 'p-summit', 'p-rivers-names', 'p-lakes-names'], transport: ['p-road', 'p-rail', 'p-ties', 'p-airports', 'p-airports-more', 'p-ports'], heritage: ['p-heritage'],
      sites: ['p-site-dots', 'p-sites'], plants: ['p-plants'], crops: ['p-farm'], political: ['p-rivers-names', 'p-lakes-names'], regions: [], density: [], rain: ['p-nature'], warmth: ['p-nature'],
    };
    const on = new Set(near ? marks[paint.kind] : []);
    for (const id of new Set(Object.values(marks).flat())) this.show(id, on.has(id));
    this.show('p-region-names', near && !['sites', 'plants', 'transport', 'heritage'].includes(paint.kind));
    this.paint('p-region-names', shaded ? { 'text-color': 'var(--ink)', 'text-halo-color': 'var(--halo)' } : { 'text-color': 'var(--name-region)', 'text-halo-color': 'var(--halo-soft)' });
    this.show('p-towns', near); this.show('p-towns-more', near && (!shaded || ['density', 'transport'].includes(paint.kind)));
    map.setLayoutProperty('p-towns', 'icon-optional', paint.kind === 'transport');
    map.setLayoutProperty('p-towns', 'text-radial-offset', paint.kind === 'transport' ? 1.05 : 0.62);
    if (paint.kind === 'sites') {
      const wanted: FilterSpecification | null = paint.good ? ['in', paint.good, ['get', 'goods']] : null;
      map.setFilter('p-sites', wanted); map.setFilter('p-site-dots', wanted);
      map.setLayoutProperty('p-sites', 'icon-image', paint.good ? `good-${paint.good}` : ['get', 'icon']);
    }
    if (paint.kind === 'plants') map.setFilter('p-plants', paint.fuel ? ['==', ['get', 'fuel'], paint.fuel] : null);
    if (place && paint.kind === 'crops') this.farmland(place, paint.only);
    if (place && paint.kind === 'transport') this.transport(place);
  }

  private async farmland(place: PlaceOnMap, only?: string) {
    const f = await loadFarmland(place.cc).catch(() => null);
    if (this.disposed || this.scene?.place?.cc !== place.cc || this.scene.paint.kind !== 'crops') return;
    if (!f) { this.set('farm', none); return; }
    const colours = new Map(real([...cropColours(leadingCrops(f))])), other = real(OTHER_CROP), points: Points = [];
    for (const [row, ...rest] of f.rows) {
      const lat = f.north - (row + 0.5) * f.step, best = new Map<number, [number, number]>();
      for (let k = 0; k < rest.length; k += 3) {
        const [col, crop, share] = [rest[k], rest[k + 1], rest[k + 2]];
        if (only ? f.crops[crop] !== only : (best.get(col)?.[1] ?? 0) >= share) continue;
        best.set(col, [crop, share]);
      }
      for (const [col, [crop, share]] of best) points.push(point(f.west + (col + 0.5) * f.step, lat, { c: colours.get(f.crops[crop]) ?? other, s: Math.sqrt(Math.min(share, 60) / 60) }));
    }
    this.set('farm', points);
    // A dot fills its grid cell when crops cover 60% of the cell, at every zoom.
    const cell = f.step * 512 / 360 * 0.52;
    this.map.setPaintProperty('p-farm', 'circle-radius', ['interpolate', ['exponential', 2], ['zoom'], 0, ['*', cell, ['max', 0.2, ['get', 's']]], 12, ['*', cell * 4096, ['max', 0.2, ['get', 's']]]] as unknown as ExpressionSpecification);
    this.map.setPaintProperty('p-farm', 'circle-color', ['get', 'c']);
    this.map.setPaintProperty('p-farm', 'circle-opacity', 0.9);
  }

  private async transport(place: PlaceOnMap) {
    const t = await loadTransport(place.cc).catch(() => null);
    if (this.disposed || this.scene?.place?.cc !== place.cc) return;
    for (const kind of ['rail', 'road'] as const) {
      this.set(kind, (t?.[kind] ?? []).map(([r, x, y, ...steps]) => {
        const line = [[x / 1000, y / 1000]];
        for (let k = 0; k < steps.length; k += 2) { x += steps[k]; y += steps[k + 1]; line.push([x / 1000, y / 1000]); }
        return { type: 'Feature', properties: { r }, geometry: { type: 'LineString', coordinates: line } };
      }));
    }
  }

  /** The zoom that shows a box. The engine cuts its answer at the current limit, so the limit goes up for the question. */
  private fitZoom(box: Box) {
    if (aroundPole(box)) return this.poleZoom();
    const limit = this.map.getMaxZoom();
    this.map.setMaxZoom(15);
    const zoom = this.map.cameraForBounds(bounds(box), { padding: this.padding() })?.zoom ?? 3;
    this.map.setMaxZoom(limit);
    return zoom;
  }
  /** The zoom that shows Antarctica. A box of degrees around the pole says nothing about its size. */
  private poleZoom() {
    const { clientWidth: w, clientHeight: h } = this.map.getContainer();
    return Math.log2(EQUATOR * Math.cos(POLE[1] * Math.PI / 180) * Math.min(w, h) * 0.9 / (512 * ANTARCTICA));
  }
  private padding() {
    const { clientWidth: w, clientHeight: h } = this.map.getContainer();
    return { top: Math.min(70, h * 0.1), bottom: Math.min(60, h * 0.1), left: Math.min(56, w * 0.07), right: Math.min(56, w * 0.07) };
  }
  /** Moves only when the reader opens another place, region or town, not when only the colours change. */
  private camera(scene: Scene) {
    const { place, open, region, town, paint } = scene;
    const view = open ? this.world.places[open]?.view : undefined;
    const key = [open, place && region, place && town, open && paint.kind === 'countries' ? 'wide' : ''].join('|');
    if (key === this.lastFit) return;
    const first = this.lastFit === '';
    this.lastFit = key;
    const quick = first || matchMedia('(prefers-reduced-motion: reduce)').matches;
    // The outlines of a large country are too coarse for a close look. Monaco has the detail, and needs it.
    const close = view ? this.fitZoom(view) : 0, limit = Math.max(MAX_ZOOM, close + 1.5);
    if (limit > this.map.getMaxZoom()) this.map.setMaxZoom(limit);
    if (limit < this.map.getMaxZoom()) this.map.once('moveend', () => { if (this.lastFit === key) this.map.setMaxZoom(limit); });
    if (!view) { if (!first) this.map.easeTo({ zoom: this.worldZoom(), duration: quick ? 0 : 900 }); return; }
    if (place && town !== undefined) {
      const t = place.map.towns![town];
      this.map.flyTo({ center: [t[1], t[2]], zoom: Math.max(this.map.getZoom(), close + 1.6, 6), duration: quick ? 0 : 1100 });
      return;
    }
    if (place && region !== undefined) { this.fit(regionBox(place.geo, region), quick, Math.max(8.5, close + 1.5)); return; }
    this.fit(view, quick, close, paint.kind === 'countries' ? -1.5 : 0);
  }
  /** The zoom at which the whole globe fills most of the map. */
  private worldZoom() {
    const { clientWidth: w, clientHeight: h } = this.map.getContainer();
    return Math.max(0.4, Math.log2(Math.min(w, h) * 0.86 * Math.PI / 512));
  }
  private fit(box: Box, quick: boolean, maxZoom: number, extra = 0) {
    if (aroundPole(box)) { this.map.flyTo({ center: POLE, zoom: this.poleZoom() + extra / 2, duration: quick ? 0 : 1300, essential: false }); return; }
    const camera = this.map.cameraForBounds(bounds(box), { padding: this.padding(), maxZoom });
    if (!camera?.center) return;
    this.map.flyTo({ center: camera.center, zoom: Math.max(1.2, (camera.zoom ?? 3) + extra), duration: quick ? 0 : 1300, essential: false });
  }
  keyOnRight(cc?: string) { return Boolean(cc && this.world.places[cc]?.right); }
  zoom(step: number) { this.map.easeTo({ zoom: this.map.getZoom() + step, duration: 250 }); }
  private mark?: Marker;
  /** Goes to a point that the reader chose in a list and puts a ring around it. */
  locate(at?: [number, number], name = '') {
    this.mark?.remove();
    this.mark = undefined;
    if (!at) return;
    const ring = document.createElement('div');
    ring.className = 'map-ring';
    ring.append(Object.assign(document.createElement('span'), { textContent: name }));
    this.mark = new Marker({ element: ring }).setLngLat(at).addTo(this.map);
    const open = this.scene?.open, near = open ? this.fitZoom(this.world.places[open].view) + 2 : 5;
    this.map.flyTo({ center: at, zoom: Math.max(this.map.getZoom(), Math.min(near, 9)), duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1000 });
  }
  /** Back to the starting view of what is open. */
  reset() { this.lastFit = ' '; if (this.scene) this.camera(this.scene); }
}

/** The view of Antarctica: a point beside the pole, with 0° at the top as on most maps. Lengths in km. */
const POLE: [number, number] = [0, -84], EQUATOR = 40075, ANTARCTICA = 5900;
const aroundPole = ([w, , e, n]: Box) => e - w >= 360 && n < -50;
const bounds = ([w, s, e, n]: Box): LngLatBoundsLike => [[w, Math.max(s, -84)], [e, Math.min(n, 84)]];

/**
 * The order in which sites get room on the map: the largest site of each product, then the second of each, and so on.
 * Otherwise forty cement works would hide the one niobium mine. Building materials come later than the others.
 */
export function turns(sites: Site[]) {
  const seen = new Map<string, number>();
  return sites.map(({ g: [[good]] }, i) => {
    const turn = seen.get(good) ?? 0;
    seen.set(good, turn + 1);
    return turn + (GOODS[good]?.[2] === 'building' ? 3 : 0) + i / 1e4;
  });
}

export function regionBox(geo: Geo, index: number): Box {
  const shape = (geo.objects.regions.geometries as unknown as { properties: { i: number }; arcs?: unknown }[]).find(g => g.properties.i === index);
  // A few islands are too small for an outline at the scale of their country. Their label marks them.
  if (!shape?.arcs) { const [x, y] = geo.labels[index]; return [x - 0.7, y - 0.7, x + 0.7, y + 0.7]; }
  const box: Box = [Infinity, Infinity, -Infinity, -Infinity];
  const f = feature(geo as unknown as Topology, shape as unknown as TopoPolygon) as Feature<Polygon | MultiPolygon>;
  const polygons = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  for (const p of polygons) for (const [x, y] of p[0]) { box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); }
  const pad = Math.max(box[2] - box[0], box[3] - box[1], 0.05) * 0.12;
  return [box[0] - pad, box[1] - pad, box[2] + pad, box[3] + pad];
}

const PASTELS = [1, 2, 3, 4, 5, 6].map(i => `var(--map-${i})`);
/** Pale fills in which no two neighbouring regions share a colour. */
function politicalColours(geo: Geo) {
  const parts = geo.objects.regions.geometries as unknown as { arcs?: unknown[]; properties: { i: number } }[];
  const users = new Map<number, Set<number>>();
  parts.forEach((g, k) => (g.arcs ?? []).flat(Infinity).forEach(a => { const id = (a as number) < 0 ? ~(a as number) : a as number; (users.get(id) ?? users.set(id, new Set()).get(id)!).add(k); }));
  const near = parts.map(() => new Set<number>());
  for (const set of users.values()) for (const a of set) for (const b of set) if (a !== b) near[a].add(b);
  const chosen: number[] = [];
  parts.forEach((_, k) => { const used = new Set([...near[k]].map(n => chosen[n])); let c = k % 2; while (used.has(c) && c < PASTELS.length - 1) c++; if (used.has(c)) c = PASTELS.findIndex((_, i) => !used.has(i)); chosen[k] = Math.max(0, c); });
  return ['match', ['get', 'i'], ...parts.flatMap((g, k) => [g.properties.i, PASTELS[chosen[k]]]), PASTELS[0]];
}

/** Crops in order of the land they cover on the map. */
export function leadingCrops(f: { crops: string[]; rows: number[][] }) {
  const total = f.crops.map(() => 0);
  for (const [, ...rest] of f.rows) for (let k = 0; k < rest.length; k += 3) total[rest[k + 1]] += rest[k + 2];
  return f.crops.map((name, i) => [name, total[i]] as const).sort((a, b) => b[1] - a[1]).map(c => c[0]);
}
