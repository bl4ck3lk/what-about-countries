import { useMemo, useState } from 'react';
import { INDICATORS } from '../atlas/data';
import { statValue } from '../atlas/format';
import { COUNTRY_BY_ISO2 } from '../data/countries';
import { linear, useWidth } from './scale';

/** Where a country stands among all others: one stroke for each country, from the lowest to the highest value. */
export function Strip({ stat, cc, values }: { stat: string; cc: string; values: Map<string, [number, number]> }) {
  const [box, width] = useWidth();
  const [near, setNear] = useState<string>();
  const { places, x, log } = useMemo(() => {
    const places = [...values].map(([code, [v]]) => ({ code, v })).sort((a, b) => a.v - b.v);
    const low = places[0]?.v ?? 0, high = places[places.length - 1]?.v ?? 1;
    const log = INDICATORS[stat].style === 'c' || (low > 0 && high / low > 60);
    const least = places.find(p => p.v > 0)?.v ?? 1, scale = (v: number) => log ? Math.log(Math.max(v, least)) : v;
    const place = linear([scale(low), scale(high)], [6, width - 6]);
    return { places, log, x: (v: number) => place(scale(v)) };
  }, [stat, values, width]);
  const own = values.get(cc);
  if (!own || places.length < 8) return null;
  const shown = near ? values.get(near) : undefined, middle = places[Math.floor(places.length / 2)];
  return (
    <div ref={box} className="chart strip">
      <svg width={width} height={48} viewBox={`0 0 ${width} 48`} role="img" aria-label={`${COUNTRY_BY_ISO2.get(cc)?.name}: ${statValue(stat, own[0])}. The middle country, ${COUNTRY_BY_ISO2.get(middle.code)?.name}: ${statValue(stat, middle.v)}.`}
        onPointerMove={e => { const at = e.clientX - e.currentTarget.getBoundingClientRect().left; setNear(places.reduce((a, b) => Math.abs(x(b.v) - at) < Math.abs(x(a.v) - at) ? b : a).code); }}
        onPointerLeave={() => setNear(undefined)}>
        {places.map(p => <line key={p.code} x1={x(p.v)} x2={x(p.v)} y1={16} y2={32} className="stroke" />)}
        <line x1={x(middle.v)} x2={x(middle.v)} y1={12} y2={36} className="middle" />
        <line x1={x(own[0])} x2={x(own[0])} y1={8} y2={38} className="own" />
        {shown && near !== cc && <line x1={x(shown[0])} x2={x(shown[0])} y1={12} y2={36} className="near" />}
        <text x={2} y={47}>{statValue(stat, places[0].v, 'short')}</text>
        <text x={width - 2} y={47} textAnchor="end">{statValue(stat, places[places.length - 1].v, 'short')}</text>
      </svg>
      <p>{shown && near ? `${COUNTRY_BY_ISO2.get(near)?.name}: ${statValue(stat, shown[0])} (${shown[1]})`
        : `One stroke for each country${log ? ', on a scale of ratios' : ''}. The tall grey stroke is the middle one, ${COUNTRY_BY_ISO2.get(middle.code)?.name}.`}</p>
    </div>
  );
}
