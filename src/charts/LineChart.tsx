import { useId, useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { Num, Series } from '../atlas/data';
import { linear, ticks, useWidth } from './scale';

export interface Line { name: string; colour: string; data: Series }
interface Props {
  lines: Line[];
  text: (v: number) => string;
  /** Text for the axis, shorter than `text` */
  axis?: (v: number) => string;
  /** Years after this one are forecasts or projections: the line is dashed */
  forecastAfter?: number;
  height?: number;
  label: string;
  /** Start the axis at zero */
  fromZero?: boolean;
}

export const at = ([first, values]: Series, year: number): Num => values[year - first] ?? null;

/** Lines over the years. The nearest year follows the pointer or the arrow keys. */
export function LineChart({ lines, text, axis = text, forecastAfter = Infinity, height = 190, label, fromZero }: Props) {
  const [box, width] = useWidth();
  const [year, setYear] = useState<number | null>(null);
  const status = useId();
  const { years, low, high } = useMemo(() => {
    const years = new Set<number>(); let low = Infinity, high = -Infinity;
    for (const { data: [first, values] } of lines) values.forEach((v, i) => {
      if (v === null || v === undefined) return;
      years.add(first + i); low = Math.min(low, v); high = Math.max(high, v);
    });
    return { years: [...years].sort((a, b) => a - b), low, high };
  }, [lines]);
  if (years.length < 2) return null;

  const span = high - low, zero = fromZero || (low >= 0 && low < span * 0.6);
  const marks = ticks(zero ? Math.min(0, low) : low, high);
  const plain = marks.every(Number.isInteger), tick = (m: number) => plain ? axis(m).replace(/\.0+(?!\d)/, '') : axis(m);
  const left = Math.max(...marks.map(m => tick(m).length)) * 6.4 + 12, right = 12, top = 10, bottom = 24;
  const from = years[0], to = years[years.length - 1];
  const x = linear([from, to], [left, width - right]), y = linear([marks[0], marks[marks.length - 1]], [height - bottom, top]);
  const yearMarks = ticks(from, to, Math.max(2, Math.floor((width - left) / 80))).filter(t => Number.isInteger(t) && t >= from && t <= to);

  const path = (points: [number, number][]) => points.map(([a, b], i) => `${i ? 'L' : 'M'}${x(a).toFixed(1)} ${y(b).toFixed(1)}`).join('');
  const drawn = lines.map(line => {
    const points = line.data[1].map((v, i): [number, Num] => [line.data[0] + i, v]).filter((p): p is [number, number] => p[1] !== null && p[1] !== undefined);
    const past = points.filter(p => p[0] <= forecastAfter), next = points.filter(p => p[0] > forecastAfter);
    return { ...line, points, past, next: next.length && past.length ? [past[past.length - 1], ...next] : next, sparse: points.length < (to - from) * 0.4 };
  });

  const nearest = (target: number) => years.reduce((a, b) => Math.abs(b - target) < Math.abs(a - target) ? b : a);
  function follow(e: PointerEvent<SVGSVGElement>) {
    const spot = e.clientX - e.currentTarget.getBoundingClientRect().left;
    setYear(nearest(from + (spot - left) / (width - right - left) * (to - from)));
  }
  function step(e: KeyboardEvent) {
    const i = year === null ? years.length : years.indexOf(year);
    const next = { ArrowLeft: Math.max(0, i - 1), ArrowRight: Math.min(years.length - 1, i + 1), Home: 0, End: years.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    setYear(years[next]);
  }
  const reading = year === null ? [] : drawn.map(l => ({ ...l, value: at(l.data, year) })).filter(l => l.value !== null);
  const spot = year === null ? 0 : x(year);
  return (
    <div ref={box} className="chart">
      {lines.length > 1 && <ul className="chart-keys">{drawn.map(l => <li key={l.name}><i style={{ background: l.colour }} />{l.name}</li>)}</ul>}
      <div className="chart-box">
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${label}. Use the left and right arrow keys to read each year.`} aria-describedby={status} tabIndex={0}
          onPointerMove={follow} onPointerDown={follow} onPointerLeave={() => setYear(null)} onKeyDown={step} onBlur={() => setYear(null)}>
          {marks.map(m => <g key={m}><line x1={left} x2={width - right} y1={y(m)} y2={y(m)} className={m === 0 && marks[0] < 0 ? 'axis' : 'grid'} /><text x={left - 8} y={y(m) + 4} textAnchor="end">{tick(m)}</text></g>)}
          {yearMarks.map(t => <text key={t} x={x(t)} y={height - 6} textAnchor={x(t) > width - 26 ? 'end' : x(t) < left + 10 ? 'start' : 'middle'}>{t}</text>)}
          {year !== null && <line x1={spot} x2={spot} y1={top} y2={height - bottom} className="crosshair" />}
          {[...drawn].reverse().map(l => <g key={l.name} style={{ color: l.colour }}>
            {l.past.length > 1 && <path d={path(l.past)} className="line" />}
            {l.next.length > 1 && <path d={path(l.next)} className="line forecast" />}
            {l.sparse && l.points.map(([a, b]) => <circle key={a} cx={x(a)} cy={y(b)} r={2.6} fill="currentColor" />)}
          </g>)}
          {reading.map(l => <circle key={l.name} cx={spot} cy={y(l.value!)} r={5} fill={l.colour} stroke="#fff" strokeWidth={2} />)}
        </svg>
        {year !== null && reading.length > 0 && <div className="chart-tip" style={spot > width * 0.6 ? { right: width - spot + 12 } : { left: spot + 12 }}>
          <span>{year}{year > forecastAfter ? ' (projection)' : ''}</span>
          {reading.map(l => <span key={l.name}><i style={{ background: l.colour }} /><strong>{text(l.value!)}</strong>{lines.length > 1 ? ` ${l.name}` : ''}</span>)}
        </div>}
      </div>
      <p id={status} className="sr-only" aria-live="polite">{year !== null && `${year}: ${reading.map(l => `${l.name} ${text(l.value!)}`).join(', ')}`}</p>
    </div>
  );
}

/** Every year of the lines, newest first, for the table view. */
export function lineTable(lines: Line[], text: (v: number) => string) {
  const years = [...new Set(lines.flatMap(({ data: [first, values] }) => values.flatMap((v, i) => v === null || v === undefined ? [] : [first + i])))].sort((a, b) => b - a);
  return { head: ['Year', ...lines.map(l => l.name)], rows: years.map(year => [year, ...lines.map(l => { const v = at(l.data, year); return v === null ? '' : text(v); })]) };
}

/** The course of a statistic at the size of a word. */
export function Spark({ data: [, values] }: { data: Series }) {
  const points = values.map((v, i) => [i, v] as const).filter((p): p is readonly [number, number] => p[1] !== null && p[1] !== undefined);
  const low = Math.min(...points.map(p => p[1])), high = Math.max(...points.map(p => p[1]));
  // An almost constant value, such as the area, would show its rounding as a cliff.
  if (points.length < 4 || high - low < Math.abs(high) * 0.005) return <span />;
  const x = linear([points[0][0], points[points.length - 1][0]], [2, 62]), y = linear(low === high ? [low - 1, high + 1] : [low, high], [19, 4]);
  const end = points[points.length - 1];
  return <svg className="spark" width={66} height={23} aria-hidden="true">
    <path d={points.map(([a, b], i) => `${i ? 'L' : 'M'}${x(a).toFixed(1)} ${y(b).toFixed(1)}`).join('')} />
    <circle cx={x(end[0])} cy={y(end[1])} r={2.4} />
  </svg>;
}
