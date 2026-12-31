import { useEffect, useReducer } from 'react';
import type { Once } from '../data/almanac';

/** The result of a loader, or undefined while it loads or after it fails. */
export function useLoaded<T>(load: Once<T> | false) {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (!load || load.peek()) return;
    let live = true;
    load().then(() => { if (live) redraw(); }, () => { /* The section stays hidden. */ });
    return () => { live = false; };
  }, [load]);
  return load ? load.peek() : undefined;
}
