import type { CSSProperties, ReactNode } from 'react';

export interface Bar { key: string; label: ReactNode; value: number; text: ReactNode; note?: ReactNode; colour?: string }

/** Ranked amounts, one bar each. The number stands beside the bar, so no reading depends on the pointer. */
export function Bars({ bars, most = Math.max(...bars.map(b => b.value)), colour = 'var(--bar)', onPoint }: { bars: Bar[]; most?: number; colour?: string; onPoint?: (key?: string) => void }) {
  return (
    <ul className="bars" onMouseLeave={onPoint && (() => onPoint())}>
      {bars.map(b => <li key={b.key} onMouseEnter={onPoint && (() => onPoint(b.key))}>
        <span className="bar-label">{b.label}</span>
        <span className="bar-track">{b.value > 0 && <i style={{ width: `${Math.max(0.6, b.value / most * 100)}%`, background: b.colour ?? colour } as CSSProperties} />}</span>
        <span className="bar-value">{b.text}</span>
        {b.note && <span className="bar-note">{b.note}</span>}
      </li>)}
    </ul>
  );
}

/** Wholes in parts, one bar for each year. The parts have an order, for example from city to country. */
export function Shares({ parts, rows, text }: { parts: { name: string; colour: string; ink: string }[]; rows: [name: string, values: number[]][]; text: (v: number) => string }) {
  return (
    <div className="shares">
      <ul className="chart-keys">{parts.map(p => <li key={p.name}><i className="block" style={{ background: p.colour }} />{p.name}</li>)}</ul>
      {rows.map(([name, values]) => <div key={name}>
        <span>{name}</span>
        <div className="segment-bar" role="img" aria-label={`${name}: ${parts.map((p, i) => `${p.name} ${text(values[i])}`).join(', ')}`}>
          {parts.map((p, i) => values[i] > 0 && <i key={p.name} title={`${p.name}, ${name}: ${text(values[i])}`} style={{ flexGrow: values[i], background: p.colour, color: p.ink }}>{values[i] >= 8 && text(values[i])}</i>)}
        </div>
      </div>)}
    </div>
  );
}

export interface Part { name: string; value: number; colour: string; text: string }

/** One whole in parts. The list below names each part, so the colour is a second cue only. */
export function Segments({ parts, label }: { parts: Part[]; label: string }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  return (
    <div className="segments">
      <div className="segment-bar" role="img" aria-label={`${label}: ${parts.map(p => `${p.name} ${p.text}`).join(', ')}`}>
        {parts.filter(p => p.value > 0).map(p => <i key={p.name} title={`${p.name}: ${p.text}`} style={{ flexGrow: p.value / total, background: p.colour }} />)}
      </div>
      <ul>{parts.map(p => <li key={p.name}><i style={{ background: p.colour }} /><span>{p.name}</span><strong>{p.text}</strong></li>)}</ul>
    </div>
  );
}
