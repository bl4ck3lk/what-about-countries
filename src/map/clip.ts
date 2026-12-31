import { feature } from 'topojson-client';
import type { Feature, LineString, MultiLineString, MultiPolygon, Polygon } from 'geojson';
import type { LineString as TopoLine, Topology } from 'topojson-specification';

type Ring = number[][];
type Box = [west: number, south: number, east: number, north: number];

/** The part of a ring on one side of a line of longitude (axis 0) or latitude (axis 1). */
function side(ring: Ring, axis: 0 | 1, at: number, above: boolean): Ring {
  const inside = (p: number[]) => above ? p[axis] >= at : p[axis] <= at, out: Ring = [];
  for (let i = 1; i < ring.length; i++) {
    const [p, q] = [ring[i - 1], ring[i]];
    if (inside(p)) out.push(p);
    if (inside(p) !== inside(q)) {
      const share = (at - p[axis]) / (q[axis] - p[axis]);
      out.push([p[0] + share * (q[0] - p[0]), p[1] + share * (q[1] - p[1])]);
    }
  }
  return out.length > 2 ? [...out, out[0]] : [];
}

/** Four pieces of a polygon: west, east, south and north of a box. */
function around(rings: Ring[], [w, s, e, n]: Box): Ring[][] {
  const middle = rings.map(r => side(side(r, 0, w, true), 0, e, false));
  return [
    rings.map(r => side(r, 0, w, false)), rings.map(r => side(r, 0, e, true)),
    middle.map(r => side(r, 1, s, false)), middle.map(r => side(r, 1, n, true)),
  ].map(piece => piece.filter(r => r.length)).filter(piece => piece.length);
}

/** Land outside the boxes. The longitudes of a box can lie beyond ±180. */
export function outside(land: Feature[], boxes: Box[]): Feature<MultiPolygon, Record<string, unknown>>[] {
  const copies = boxes.flatMap(([w, s, e, n]) => [-360, 0, 360].map((turn): Box => [w + turn, s, e + turn, n])).filter(([w, , e]) => w < 180 && e > -180);
  return land.map(({ geometry }) => {
    const { type, coordinates } = geometry as Polygon | MultiPolygon;
    let polygons: Ring[][] = type === 'Polygon' ? [coordinates] : coordinates;
    for (const box of copies) polygons = polygons.flatMap(p => around(p, box));
    return { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: polygons } };
  });
}

/** The outline of a shape as lines. The world map closes Antarctica, Russia and Fiji along its own edge, at the pole and at 180°: nothing is there to draw. */
export function outlines({ geometry }: Feature): Feature<MultiLineString> {
  const { type, coordinates } = geometry as Polygon | MultiPolygon, lines: Ring[] = [];
  const edge = (p: number[], q: number[]) => Math.max(p[1], q[1]) < -84.9 || Math.min(Math.abs(p[0]), Math.abs(q[0])) > 179.99;
  for (const ring of type === 'Polygon' ? coordinates : coordinates.flat()) {
    let line = [ring[0]];
    for (let i = 1; i < ring.length; i++) {
      if (edge(ring[i - 1], ring[i])) { lines.push(line); line = []; }
      line.push(ring[i]);
    }
    lines.push(line);
  }
  return { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: lines.filter(l => l.length > 1) } };
}

/**
 * One border around all regions of a country: the lines that only one region uses, joined to rings.
 * Each line runs on from the end of the last one, so a ring also closes where two rings touch in one point.
 * (The join in topojson-client leaves such rings open, and the map then closes them with a straight line.)
 */
export function border(geo: Topology, regions: { arcs?: unknown[] }[]): Ring[] {
  const arcs = regions.flatMap(r => (r.arcs ?? []).flat(Infinity) as number[]), used = new Map<number, number>();
  const id = (arc: number) => arc < 0 ? ~arc : arc;
  for (const a of arcs) used.set(id(a), (used.get(id(a)) ?? 0) + 1);
  const from = new Map<string, Ring[]>(), rings: Ring[] = [];
  for (const a of arcs) if (used.get(id(a)) === 1) {
    const line = (feature(geo, { type: 'LineString', arcs: [a] } as TopoLine) as Feature<LineString>).geometry.coordinates, start = line[0].join();
    from.set(start, [...from.get(start) ?? [], line]);
  }
  for (const lines of from.values()) while (lines.length) {
    const ring = lines.pop()!;
    for (let next; (next = from.get(ring[ring.length - 1].join())?.pop());) ring.push(...next.slice(1));
    rings.push(ring);
  }
  return rings;
}

/** The area inside a ring in square degrees; the sign tells the direction. */
const size = (ring: Ring) => ring.reduce((sum, [x, y], i) => { const [u, v] = ring[(i + 1) % ring.length]; return sum + x * v - u * y; }, 0) / 2;

/** The outline of a whole country, for the coloured band. Small islands are left out: they keep only the thin line. */
export function wholeOutline(geo: Topology, regions: { arcs?: unknown[] }[]): Feature<MultiPolygon> {
  const rings = border(geo, regions).map(ring => ({ ring, size: size(ring) })).sort((a, b) => Math.abs(b.size) - Math.abs(a.size));
  const way = Math.sign(rings[0]?.size ?? 1), outer = rings.filter(r => r.size * way > 0), holes = rings.filter(r => r.size * way < 0);
  const least = outer.length < 4 ? 0 : 0.004 * Math.abs(outer.reduce((sum, r) => sum + r.size, 0));
  const shapes = outer.filter(r => Math.abs(r.size) > least).map(r => [r.ring]);
  shapes[0]?.push(...holes.map(r => r.ring)); // as holes, so that the band runs on the side of the country
  return { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: shapes } };
}

/** The average depth of the land behind its outline in pixels: the area divided by the length of the outline, measured in steps of about four pixels. */
export function depth({ geometry: { coordinates } }: Feature<MultiPolygon>, zoom: number) {
  const scale = 512 * 2 ** zoom / 360, tall = 1 / Math.max(0.15, Math.cos((coordinates[0]?.[0][0][1] ?? 0) * Math.PI / 180));
  let area = 0, length = 0;
  for (const polygon of coordinates) polygon.forEach((ring, i) => {
    area += (i ? -1 : 1) * Math.abs(size(ring)) * scale * scale * tall;
    let from = ring[0];
    for (const p of ring) {
      const step = Math.hypot(p[0] - from[0], (p[1] - from[1]) * tall) * scale;
      if (step >= 4) { length += step; from = p; }
    }
  });
  return area / Math.max(length, 1);
}
