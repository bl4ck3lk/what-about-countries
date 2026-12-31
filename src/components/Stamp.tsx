import { useId, useMemo, type CSSProperties } from 'react';
import type { Feature, MultiPolygon, Polygon } from 'geojson';
import { feature } from 'topojson-client';
import { loadOutlines, type Outlines } from '../atlas/data';
import { fullDate } from '../atlas/format';
import { INKS } from '../atlas/scales';
import { useFile } from '../atlas/useFile';
import type { Place } from '../types/country';

/** The shape of a country as a path in a box, seen from above its own middle, so that Russia and Antarctica look right too. Islands too small for the box have no shape. */
export function silhouette(world: Outlines, { iso2, lat, lng }: Place, width: number, height: number) {
  const found = world.objects.countries.geometries.find(g => g.id === iso2);
  if (!found) return;
  const { type, coordinates } = (feature(world, found) as Feature<Polygon | MultiPolygon>).geometry;
  const rad = Math.PI / 180, sin = Math.sin(lat * rad), cos = Math.cos(lat * rad);
  const project = ([x, y]: number[]) => { // Lambert's azimuthal equal-area projection
    const a = (x - lng) * rad, b = y * rad, c = Math.cos(b) * Math.cos(a), k = Math.sqrt(2 / (1 + sin * Math.sin(b) + cos * c));
    return [k * Math.cos(b) * Math.sin(a), k * (sin * c - cos * Math.sin(b))];
  };
  const parts = (type === 'Polygon' ? [coordinates] : coordinates).map(polygon => {
    const rings = polygon.map(ring => ring.map(project)), xs = rings[0].map(p => p[0]), ys = rings[0].map(p => p[1]);
    const size = Math.abs(rings[0].reduce((sum, [x, y], i, all) => { const [u, v] = all[(i + 1) % all.length]; return sum + x * v - u * y; }, 0));
    return { rings, size, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
  }).sort((a, b) => b.size - a.size);
  // The largest piece of land, everything near it and every other large piece. Far islands would make the rest too small.
  let [x0, y0, x1, y1] = parts[0].box, rest = parts;
  for (let near = [parts[0]]; near.length;) {
    rest = rest.filter(p => !near.includes(p));
    for (const { box } of near) [x0, y0, x1, y1] = [Math.min(x0, box[0]), Math.min(y0, box[1]), Math.max(x1, box[2]), Math.max(y1, box[3])];
    const reach = 0.4 * Math.sqrt((x1 - x0) * (y1 - y0));
    near = rest.filter(({ size, box: [a, b, c, d] }) => size > parts[0].size / 4 || ((a + c) / 2 > x0 - reach && (a + c) / 2 < x1 + reach && (b + d) / 2 > y0 - reach && (b + d) / 2 < y1 + reach));
  }
  const scale = Math.min(width / (x1 - x0), height / (y1 - y0)), left = (width - scale * (x0 + x1)) / 2, top = (height - scale * (y0 + y1)) / 2;
  const shown = parts.filter(p => !rest.includes(p));
  if (shown.reduce((sum, p) => sum + p.size / 2, 0) * scale ** 2 < width * height / 100) return;
  return shown.flatMap(p => p.rings).map(ring => {
    const points: number[][] = [];
    for (const [x, y] of ring) { // Only the points that a stamp can show
      const next = [left + scale * x, top + scale * y], last = points.at(-1);
      if (!last || Math.hypot(next[0] - last[0], next[1] - last[1]) > 0.4) points.push(next);
    }
    return points.length > 2 ? `M${points.map(p => p.map(n => n.toFixed(1)).join(' ')).join('L')}Z` : '';
  }).join('');
}

/** The words on the ring: the name and the capital, or a long name in two halves. */
export function ringWords({ name, capital }: Place): [top: string, bottom: string] {
  const words = name.split(' '), city = capital?.replace(/ *[(/].*/, '') ?? '';
  if (name.length <= 20 || words.length < 2) return [name, city === name || city === 'None' ? '' : city];
  const halves = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')] as [string, string]);
  return halves.reduce((a, b) => Math.abs(b[0].length - b[1].length) < Math.abs(a[0].length - a[1].length) ? b : a);
}

export const stampLabel = ({ name }: Place, date?: string) => date ? `${name}, first opened on ${fullDate(date)}` : name;

const day = (date: string) => new Date(date).toLocaleDateString('en-GB', { timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric' }).replace('Sept', 'Sep');

/** A round stamp in the ink of the continent: the name of the country, its shape, the day of the first look and the capital. */
export function Stamp({ place, date, fresh }: { place: Place; date?: string; fresh?: boolean }) {
  const id = useId(), world = useFile(loadOutlines, '50m').value;
  const shape = useMemo(() => world && silhouette(world, place, 54, date ? 37 : 46), [world, place, date]);
  const [top, bottom] = ringWords(place), [a, b] = [...place.iso2].map(c => c.charCodeAt(0));
  const text = (words: string) => { const spaced = words.length < 17; return { fontSize: Math.min(9.4, 176 / words.length), letterSpacing: spaced ? 0.9 : 0.2 }; };
  return (
    <svg className={`stamp ${fresh ? 'fresh' : ''}`} viewBox="0 0 120 120" aria-hidden="true" style={{ color: INKS[place.region][0], '--turn': `${(a * 7 + b * 13) % 19 - 9}deg` } as CSSProperties}>
      <circle cx="60" cy="60" r="57.6" strokeWidth="1.9" strokeDasharray={`${40 + a % 30} .8 ${60 + b % 50} 1.2`} />
      <circle cx="60" cy="60" r="54.4" strokeWidth=".6" />
      <circle cx="60" cy="60" r="40" strokeWidth=".9" />
      <path id={`${id}t`} d="M16 60A44 44 0 0 1 104 60" fill="none" />
      <path id={`${id}b`} d="M9.6 60A50.4 50.4 0 0 0 110.4 60" fill="none" />
      <text {...text(top)}><textPath href={`#${id}t`} startOffset="50%">{top}</textPath></text>
      <text {...text(bottom)}><textPath href={`#${id}b`} startOffset="50%">{bottom}</textPath></text>
      {shape && <path className="stamp-shape" d={shape} transform={`translate(33 ${date ? 30 : 37})`} />}
      {world && !shape && <text x="60" y={date ? 59 : 69} fontSize="24">{place.iso2}</text>}
      {date && <text x="60" y="81.5" fontSize="9.6" letterSpacing=".3">{day(date)}</text>}
    </svg>
  );
}
