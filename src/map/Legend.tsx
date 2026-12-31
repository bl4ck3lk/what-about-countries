import { useState, type CSSProperties } from 'react';
import { Anchor, ChevronDown, Plane } from 'lucide-react';
import type { Legend as LegendData, LegendItem } from './scenes';

const mark = (colour?: string) => ({ '--mark': colour }) as CSSProperties;

function Mark({ item }: { item: LegendItem }) {
  if (item.icon) return <i className={`mark icon ${item.icon}`}>{item.icon === 'plane' ? <Plane aria-hidden="true" /> : <Anchor aria-hidden="true" />}</i>;
  return <i className={`mark ${item.shape ?? 'square'}`} style={mark(item.colour)} />;
}

export function Legend({ legend, pick, onPick, right }: { legend: LegendData; pick?: string; onPick: (pick?: string) => void; right?: boolean }) {
  // On a phone the open key would hide most of the map. The build has no screen to ask.
  const [open, setOpen] = useState(() => typeof matchMedia === 'function' && matchMedia('(width >= 900px)').matches);
  return (
    <details className={`legend ${right ? 'at-right' : ''}`} open={open} onToggle={e => setOpen(e.currentTarget.open)}>
      <summary><strong>{legend.title}</strong>{legend.estimate && <em className="estimate">estimate</em>}<ChevronDown aria-hidden="true" />{legend.unit && <span>{legend.unit}</span>}</summary>
      {legend.ticks ? <ol className="ramp">
        {legend.items.map((item, i) => <li key={item.label} style={mark(item.colour)} title={item.label}>
          <span aria-hidden="true">{legend.ticks![i]}</span><span className="sr-only">{item.label}</span>
        </li>)}
      </ol> : legend.items.length > 0 && <ul className="keys">
        {legend.items.map(item => <li key={item.label}>{item.pick
          ? <button type="button" aria-pressed={pick === item.pick} onClick={() => onPick(pick === item.pick ? undefined : item.pick)}><Mark item={item} />{item.label}</button>
          : <span><Mark item={item} />{item.label}</span>}</li>)}
      </ul>}
      {legend.hint && <p>{legend.hint}</p>}
      {legend.note && <p>{legend.note}</p>}
    </details>
  );
}
