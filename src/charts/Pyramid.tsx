import { useState } from 'react';
import { large, percent } from '../atlas/format';
import { useWidth } from './scale';

const MEN = 'var(--series-1)', WOMEN = 'var(--series-2)';
export const AGES = Array.from({ length: 21 }, (_, i) => i === 20 ? '100+' : `${i * 5}–${i * 5 + 4}`);

/** Men on the left, women on the right, the youngest at the bottom. `most` keeps the scale while the year changes. */
export function Pyramid({ men, women, most, year }: { men: number[]; women: number[]; most: number; year: number }) {
  const [box, width] = useWidth();
  const [age, setAge] = useState<number | null>(null);
  const row = 13, gap = 2, middle = 46, side = (width - middle) / 2, height = 21 * row + 4;
  const all = [...men, ...women].reduce((a, b) => a + b, 0);
  const size = (v: number) => v / most * (side - 4);
  const bar = (x: number, y: number, w: number, left: boolean) => {
    const k = Math.min(3, w), h = row - gap;
    return left ? `M${x} ${y}H${x - w + k}q${-k} 0 ${-k} ${k}v${h - 2 * k}q0 ${k} ${k} ${k}H${x}Z` : `M${x} ${y}H${x + w - k}q${k} 0 ${k} ${k}v${h - 2 * k}q0 ${k} ${-k} ${k}H${x}Z`;
  };
  const line = (i: number) => `Age ${AGES[i]}: ${large(men[i])} men, ${large(women[i])} women`;
  return (
    <div ref={box} className="chart">
      <ul className="chart-keys split"><li><i className="block" style={{ background: MEN }} />Men</li><li><i className="block" style={{ background: WOMEN }} />Women</li></ul>
      <div className="chart-box">
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" tabIndex={0} aria-label={`People by age and sex in ${year}. Use the up and down arrow keys to read each age group.`}
          onPointerMove={e => { const i = 20 - Math.floor((e.clientY - e.currentTarget.getBoundingClientRect().top) / row); setAge(i >= 0 && i <= 20 ? i : null); }}
          onPointerLeave={() => setAge(null)} onBlur={() => setAge(null)}
          onKeyDown={e => { const n = { ArrowUp: Math.min(20, (age ?? -1) + 1), ArrowDown: Math.max(0, (age ?? 21) - 1) }[e.key]; if (n !== undefined) { e.preventDefault(); setAge(n); } }}>
          {AGES.map((a, i) => {
            const y = (20 - i) * row + 1;
            return <g key={a} opacity={age === null || age === i ? 1 : 0.55}>
              {men[i] > 0 && <path d={bar(side, y, Math.max(0.5, size(men[i])), true)} style={{ fill: MEN }} />}
              {women[i] > 0 && <path d={bar(side + middle, y, Math.max(0.5, size(women[i])), false)} style={{ fill: WOMEN }} />}
              {i % 2 === 0 && <text x={side + middle / 2} y={y + 9.5} textAnchor="middle">{a}</text>}
            </g>;
          })}
        </svg>
        {age !== null && <div className="chart-tip" style={{ left: 8, top: Math.max(0, (20 - age) * row - 64) }}>
          <span>Age {AGES[age]}</span>
          <span><i style={{ background: MEN }} /><strong>{large(men[age])}</strong> men</span>
          <span><i style={{ background: WOMEN }} /><strong>{large(women[age])}</strong> women</span>
          <span>{percent((men[age] + women[age]) / all * 100)} of all people</span>
        </div>}
      </div>
      <p className="sr-only" aria-live="polite">{age !== null && line(age)}</p>
    </div>
  );
}
