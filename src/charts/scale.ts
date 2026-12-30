import { useLayoutEffect, useRef, useState } from 'react';

/** Width of the element in CSS pixels, so that text in a chart keeps its size when the panel changes. */
export function useWidth(start = 480) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(start);
  useLayoutEffect(() => {
    const own = ref.current;
    if (!own) return;
    setWidth(own.clientWidth || start);
    const watch = new ResizeObserver(() => setWidth(own.clientWidth || start));
    watch.observe(own);
    return () => watch.disconnect();
  }, [start]);
  return [ref, width] as const;
}

/** Round marks that cover a range, for example 0, 20, 40, 60. No two marks lie closer than `least`. */
export function ticks(low: number, high: number, count = 4, least = 0) {
  if (high === low) { high = low + (Math.abs(low) || 1); }
  const rough = Math.max((high - low) / count, least), power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map(m => m * power).find(s => s >= rough) ?? 10 * power;
  const out: number[] = [];
  for (let k = Math.floor(low / step + 1e-9); k * step < high + step * (1 - 1e-9); k++) out.push(Number((k * step).toPrecision(12)));
  return out;
}

export const linear = (from: [number, number], to: [number, number]) => (v: number) => to[0] + (v - from[0]) / (from[1] - from[0]) * (to[1] - to[0]);
