import { useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';

type Key = number | string | null | undefined;
export interface Column<T> {
  id: string; head: ReactNode; cell: (row: T, place: number) => ReactNode;
  /** The value that orders the rows. A column without one has no button. */
  by?: (row: T) => Key;
  /** Names stand on the left, figures on the right */
  left?: boolean;
  /** Left out on phones */
  extra?: boolean;
}
interface Props<T> {
  label: string; rows: T[]; columns: Column<T>[]; id: (row: T) => string | number;
  /** Column that orders the rows at the start */
  start: string; first?: number; noun?: string;
  /** Keeps the rows after the first ones in the page, out of sight. Search engines follow their links. */
  keep?: boolean;
  onPoint?: (row: T | undefined) => void;
  marked?: (row: T) => boolean;
}

function compare(a: Key, b: Key) {
  if (a === null || a === undefined || b === null || b === undefined) return Number(a === null || a === undefined) - Number(b === null || b === undefined);
  return typeof a === 'string' && typeof b === 'string' ? a.localeCompare(b, 'en') : Number(b) - Number(a);
}

const kind = (c: { left?: boolean; extra?: boolean }) => c.left ? 'left' : c.extra ? 'extra' : undefined;

/** Rows that the reader can order by each column. Figures start with the largest, names with A. */
export function Table<T>({ label, rows, columns, id, start, first = 12, noun = 'rows', keep, onPoint, marked }: Props<T>) {
  const [order, setOrder] = useState({ by: start, turned: false });
  const [all, setAll] = useState(false);
  const key = columns.find(c => c.id === order.by)?.by;
  const sorted = key ? [...rows].sort((a, b) => {
    const x = key(a), y = key(b), missing = x === null || x === undefined || y === null || y === undefined;
    return compare(x, y) * (order.turned && !missing ? -1 : 1);
  }) : rows;
  const more = rows.length > first + 2, folded = more && !all, shown = folded && !keep ? sorted.slice(0, first) : sorted;
  return (
    <>
      <div className="table-box" role="region" aria-label={label} tabIndex={0}>
        <table className="rows">
          <thead><tr>{columns.map(c => {
            const active = order.by === c.id && !!c.by, up = active && (typeof c.by!(rows[0]) === 'string') !== order.turned;
            return <th key={c.id} scope="col" className={kind(c)} aria-sort={active ? (up ? 'ascending' : 'descending') : undefined}>
              {c.by ? <button type="button" onClick={() => setOrder({ by: c.id, turned: active ? !order.turned : false })}>{c.head}{active && (up ? <ArrowUp aria-hidden="true" /> : <ArrowDown aria-hidden="true" />)}</button> : c.head}
            </th>;
          })}</tr></thead>
          <tbody onMouseLeave={() => onPoint?.(undefined)}>{shown.map((row, i) => (
            <tr key={id(row)} hidden={folded && i >= first} className={marked?.(row) ? 'marked' : undefined} onMouseEnter={() => onPoint?.(row)} onFocus={() => onPoint?.(row)} onBlur={() => onPoint?.(undefined)}>
              {columns.map((c, k) => k === 0 ? <th key={c.id} scope="row" className={kind(c)}>{c.cell(row, i)}</th> : <td key={c.id} className={kind(c)}>{c.cell(row, i)}</td>)}
            </tr>
          ))}</tbody>
        </table>
      </div>
      {more && <button type="button" className="quiet" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${rows.length} ${noun}`}</button>}
    </>
  );
}
