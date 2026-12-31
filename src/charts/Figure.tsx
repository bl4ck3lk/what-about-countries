import { useState, type ReactNode } from 'react';

export interface TableData { head: string[]; rows: (string | number)[][] }

/** The numbers of a chart. The first column names the row; the others are figures. */
export function DataTable({ head, rows }: TableData) {
  return (
    <div className="table-box" tabIndex={0} role="region" aria-label="Table of the figures">
      <table className="figures">
        <thead><tr>{head.map(h => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{rows.map(row => <tr key={row[0]}><th scope="row">{row[0]}</th>{row.slice(1).map((v, i) => <td key={i}>{v}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

/** A chart with its title, its numbers as a table, and its source. */
export function Figure({ title, unit, controls, table, source, children }: {
  title: ReactNode; unit?: ReactNode; controls?: ReactNode; table?: () => TableData; source?: ReactNode; children: ReactNode;
}) {
  const [asTable, setAsTable] = useState(false);
  return (
    <figure className="figure">
      <figcaption>
        <div><strong>{title}</strong>{unit && <span>{unit}</span>}</div>
        {table && <button type="button" className="quiet" onClick={() => setAsTable(!asTable)}>{asTable ? 'Show the chart' : 'Show as a table'}</button>}
      </figcaption>
      {controls}
      {asTable && table ? <DataTable {...table()} /> : children}
      {source && <p className="source">{source}</p>}
    </figure>
  );
}
