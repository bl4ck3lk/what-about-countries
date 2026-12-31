import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { Num } from '../atlas/data';
import { linear, ticks, useWidth } from './scale';

export interface Layer { name: string; colour: string; values: Num[] }

/** Amounts that add up to a total, year by year. The first layer lies at the bottom. */
export function Stack({ from, layers, text, label, height = 210 }: { from: number; layers: Layer[]; text: (v: number) => string; label: string; height?: number }) {
  const [box, width] = useWidth();
  const [spot, setSpot] = useState<number | null>(null);
  const n = Math.max(...layers.map(l => l.values.length));
  const known = Array.from({ length: n }, (_, i) => i).filter(i => layers.some(l => l.values[i] !== null && l.values[i] !== undefined));
  if (known.length < 2) return null;
  const totals = known.map(i => layers.reduce((s, l) => s + (l.values[i] ?? 0), 0)), marks = ticks(0, Math.max(...totals), 4);
  const left = Math.max(...marks.map(m => text(m).length)) * 6.4 + 12, right = 10, top = 8, bottom = 24;
  const first = known[0], last = known[known.length - 1];
  const x = linear([first, last], [left, width - right]), y = linear([0, marks[marks.length - 1]], [height - bottom, top]);
  let base = known.map(() => 0);
  const areas = layers.map(l => {
    const next = known.map((i, k) => base[k] + (l.values[i] ?? 0));
    const d = `${next.map((v, k) => `${k ? 'L' : 'M'}${x(known[k]).toFixed(1)} ${y(v).toFixed(1)}`).join('')}${base.map((_, k) => { const j = base.length - 1 - k; return `L${x(known[j]).toFixed(1)} ${y(base[j]).toFixed(1)}`; }).join('')}Z`;
    base = next;
    return { ...l, d };
  });
  const nearest = (t: number) => known.reduce((a, b) => Math.abs(b - t) < Math.abs(a - t) ? b : a);
  const follow = (e: PointerEvent<SVGSVGElement>) => setSpot(nearest(first + (e.clientX - e.currentTarget.getBoundingClientRect().left - left) / (width - left - right) * (last - first)));
  const step = (e: KeyboardEvent) => {
    const k = spot === null ? known.length : known.indexOf(spot), next = { ArrowLeft: Math.max(0, k - 1), ArrowRight: Math.min(known.length - 1, k + 1) }[e.key];
    if (next !== undefined) { e.preventDefault(); setSpot(known[next]); }
  };
  const reading = spot === null ? [] : layers.map(l => ({ ...l, value: l.values[spot] ?? 0 })).filter(l => l.value > 0).reverse();
  const total = reading.reduce((s, l) => s + l.value, 0);
  const years = ticks(from + first, from + last, Math.max(2, Math.floor((width - left) / 90))).filter(t => Number.isInteger(t) && t >= from + first && t <= from + last);
  return (
    <div ref={box} className="chart">
      <ul className="chart-keys">{[...layers].reverse().map(l => <li key={l.name}><i className="block" style={{ background: l.colour }} />{l.name}</li>)}</ul>
      <div className="chart-box">
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" tabIndex={0} aria-label={`${label}. Use the left and right arrow keys to read each year.`}
          onPointerMove={follow} onPointerDown={follow} onPointerLeave={() => setSpot(null)} onKeyDown={step} onBlur={() => setSpot(null)}>
          {marks.map(m => <g key={m}><line x1={left} x2={width - right} y1={y(m)} y2={y(m)} className={m ? 'grid' : 'axis'} /><text x={left - 8} y={y(m) + 4} textAnchor="end">{text(m)}</text></g>)}
          {areas.map(a => <path key={a.name} d={a.d} fill={a.colour} stroke="#fff" strokeWidth={1} strokeLinejoin="round" />)}
          {years.map(t => <text key={t} x={x(t - from)} y={height - 6} textAnchor={x(t - from) > width - 26 ? 'end' : 'middle'}>{t}</text>)}
          {spot !== null && <line x1={x(spot)} x2={x(spot)} y1={top} y2={height - bottom} className="crosshair" />}
        </svg>
        {spot !== null && <div className="chart-tip" style={x(spot) > width * 0.55 ? { right: width - x(spot) + 12 } : { left: x(spot) + 12 }}>
          <span>{from + spot}: {text(total)}</span>
          {reading.map(l => <span key={l.name}><i style={{ background: l.colour }} /><strong>{text(l.value)}</strong> {l.name}</span>)}
        </div>}
      </div>
      <p className="sr-only" aria-live="polite">{spot !== null && `${from + spot}: ${reading.map(l => `${l.name} ${text(l.value)}`).join(', ')}`}</p>
    </div>
  );
}
export const stackTable = (from: number, layers: Layer[], text: (v: number) => string) => ({
  head: ['Year', ...layers.map(l => l.name)],
  rows: layers[0].values.map((_, i) => [from + i, ...layers.map(l => l.values[i] === null || l.values[i] === undefined ? '' : text(l.values[i]!))]).reverse(),
});
