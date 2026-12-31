import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import { fixed, whole } from '../atlas/format';
import { linear, ticks, useWidth } from './scale';

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export interface ClimateData { tas: number[]; pr: number[]; tasmin?: number[]; tasmax?: number[] }

const HEAT = 'var(--heat)', RAIN = 'var(--series-1)';

/** Temperature above, rain below, on the same months. */
export function Climate({ data, name }: { data: ClimateData; name: string }) {
  const [box, width] = useWidth();
  const [month, setMonth] = useState<number | null>(null);
  const { tas, pr, tasmin, tasmax } = data;
  const heat = ticks(Math.min(...(tasmin ?? tas)), Math.max(...(tasmax ?? tas)), 4, 1), wet = ticks(0, Math.max(...pr, 10), 3);
  const left = 44, right = 10, slot = (width - left - right) / 12, x = (i: number) => left + slot * (i + 0.5);
  const high = 142, rain = 104, y = linear([heat[0], heat[heat.length - 1]], [high - 8, 10]), r = linear([0, wet[wet.length - 1]], [rain - 22, 8]);
  const bar = Math.min(24, slot - 6);
  const line = (values: number[]) => values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  const follow = (e: PointerEvent<SVGSVGElement>) => {
    const i = Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left - left) / slot);
    setMonth(i >= 0 && i < 12 ? i : null);
  };
  const step = (e: KeyboardEvent) => {
    const next = { ArrowLeft: month === null ? 11 : (month + 11) % 12, ArrowRight: month === null ? 0 : (month + 1) % 12 }[e.key];
    if (next === undefined) return;
    e.preventDefault(); setMonth(next);
  };
  const tip = month === null ? '' : `${MONTHS[month]}: average ${fixed(tas[month], 0)} °C${tasmin && tasmax ? `, from ${fixed(tasmin[month], 0)} °C at night to ${fixed(tasmax[month], 0)} °C by day` : ''}, ${whole(pr[month])} mm of rain`;
  const spot = month === null ? 0 : x(month);
  return (
    <div ref={box} className="chart">
      <div className="chart-box">
        <svg width={width} height={high + rain} viewBox={`0 0 ${width} ${high + rain}`} role="img" tabIndex={0} aria-label={`Climate of ${name} by month. Use the left and right arrow keys to read each month.`}
          onPointerMove={follow} onPointerDown={follow} onPointerLeave={() => setMonth(null)} onKeyDown={step} onBlur={() => setMonth(null)}>
          {heat.map(m => <g key={m}><line x1={left} x2={width - right} y1={y(m)} y2={y(m)} className="grid" /><text x={left - 8} y={y(m) + 4} textAnchor="end">{fixed(m, 0)}°</text></g>)}
          {month !== null && <rect x={spot - slot / 2} y={4} width={slot} height={high + rain - 24} className="month" />}
          {tasmin && tasmax && <path d={`${line(tasmax)}${tasmin.map((_, k) => { const i = 11 - k; return `L${x(i).toFixed(1)} ${y(tasmin[i]).toFixed(1)}`; }).join('')}Z`} style={{ fill: HEAT }} opacity={0.14} />}
          <g style={{ color: HEAT }}><path d={line(tas)} className="line" /></g>
          <g transform={`translate(0 ${high})`}>
            {wet.map(m => <g key={m}><line x1={left} x2={width - right} y1={r(m)} y2={r(m)} className={m ? 'grid' : 'axis'} /><text x={left - 8} y={r(m) + 4} textAnchor="end">{whole(m)}</text></g>)}
            {pr.map((v, i) => { const t = r(v), h = r(0) - t, k = Math.min(4, h); return h > 0.5 && <path key={i} style={{ fill: RAIN }} d={`M${x(i) - bar / 2} ${r(0)}V${t + k}q0 ${-k} ${k} ${-k}h${bar - 2 * k}q${k} 0 ${k} ${k}V${r(0)}Z`} />; })}
            {MONTHS.map((m, i) => <text key={m} x={x(i)} y={rain - 5} textAnchor="middle">{slot > 32 ? m.slice(0, 3) : m[0]}</text>)}
          </g>
        </svg>
        {month !== null && <div className="chart-tip" style={spot > width * 0.6 ? { right: width - spot + slot / 2 + 4 } : { left: spot + slot / 2 + 4 }}>
          <span>{MONTHS[month]}</span>
          <span><i style={{ background: HEAT }} /><strong>{fixed(tas[month], 0)} °C</strong> average</span>
          {tasmin && tasmax && <span>{fixed(tasmin[month], 0)} °C at night, {fixed(tasmax[month], 0)} °C by day</span>}
          <span><i style={{ background: RAIN }} /><strong>{whole(pr[month])} mm</strong> of rain</span>
        </div>}
      </div>
      <ul className="chart-keys below"><li><i style={{ background: HEAT }} />Average temperature{tasmin && ', band from night to day'} (°C)</li><li><i className="block" style={{ background: RAIN }} />Rain and snow (mm)</li></ul>
      <p className="sr-only" aria-live="polite">{tip}</p>
    </div>
  );
}
export const climateTable = ({ tas, pr, tasmin, tasmax }: ClimateData) => ({
  head: ['Month', 'Average °C', ...(tasmin && tasmax ? ['Night °C', 'Day °C'] : []), 'Rain mm'],
  rows: MONTHS.map((m, i) => [m, fixed(tas[i], 1), ...(tasmin && tasmax ? [fixed(tasmin[i], 1), fixed(tasmax[i], 1)] : []), whole(pr[i])]),
});
