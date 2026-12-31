import type { Region } from '../types/country';
import { INDICATORS, type GoodGroup, type Indicator } from './data';

/** Class limits and colours. `scripts/atlas/layers.py` paints the images with the same limits and colours. */
export interface Classes { limits: number[]; colours: string[]; labels: string[] }

/** The steps of a scale. The colours themselves stand in src/colours.css, for the light and for the dark page. */
const steps = (scale: string, count = 7) => Array.from({ length: count }, (_, i) => `var(--${scale}-${i + 1})`);

const between = (limits: number[], text: (v: number) => string) =>
  limits.map((from, i) => i === limits.length - 1 ? `${text(from)} or more` : `${text(from)} to ${text(limits[i + 1])}`);

export const DENSITY: Classes = {
  limits: [1, 5, 25, 100, 250, 1000, 5000],
  colours: steps('purple'),
  labels: ['1 to 5', '5 to 25', '25 to 100', '100 to 250', '250 to 1,000', '1,000 to 5,000', '5,000 or more'],
};
export const RAIN: Classes = {
  limits: [0, 50, 250, 500, 1000, 1500, 2000, 3000],
  colours: steps('rain', 8),
  labels: ['under 50', '50 to 250', '250 to 500', '500 to 1,000', '1,000 to 1,500', '1,500 to 2,000', '2,000 to 3,000', '3,000 or more'],
};
export const WARMTH: Classes = {
  limits: [-99, -10, 0, 5, 10, 15, 20, 25, 28],
  colours: steps('warmth', 9),
  labels: ['under −10', '−10 to 0', '0 to 5', '5 to 10', '10 to 15', '15 to 20', '20 to 25', '25 to 28', '28 or more'],
};
/** Settings that turn the pictures of these three into the colours of the dark page: light and dark change places, each hue stays.
 *  MapLibre applies them to a pixel in this order. */
export const NIGHT = { 'raster-hue-rotate': 180, 'raster-saturation': 0.25, 'raster-brightness-min': 0.96, 'raster-brightness-max': 0.14 };

/** Income of a region compared with the country's average, in percent. */
export const RELATIVE: Classes = {
  limits: [0, 50, 75, 90, 110, 133, 200],
  colours: steps('around'),
  labels: ['under half', '50 to 75%', '75 to 90%', '90 to 110%', '110 to 133%', '133 to 200%', 'more than double'],
};
/** Growth of income since 1990 compared with the country's growth: 1 = the same. */
export const GROWTH: Classes = {
  limits: [0, 0.6, 0.8, 0.93, 1.07, 1.25, 1.67],
  colours: RELATIVE.colours,
  labels: ['far slower', 'slower', 'a little slower', 'like the country', 'a little faster', 'faster', 'far faster'],
};

export const RAMPS = { BLUE: steps('blue'), PURPLE: DENSITY.colours, GREEN: steps('green'), OCHRE: steps('ochre'), TEAL: steps('teal') };
const { BLUE, PURPLE, GREEN, OCHRE, TEAL } = RAMPS;
const RAMP: Record<Indicator['subject'], string[]> = { land: GREEN, people: PURPLE, economy: BLUE, finance: TEAL, farming: GREEN, energy: OCHRE, transport: BLUE, government: TEAL };
const DIVERGING = RELATIVE.colours;

export const classOf = (classes: Classes, v: number) => {
  let i = classes.limits.length - 1;
  while (i > 0 && v < classes.limits[i]) i--;
  return i;
};
export const colourOf = (classes: Classes, v: number) => classes.colours[classOf(classes, v)];

/** The roundest number within the given distance of a value */
function tidy(v: number, room: number) {
  for (let power = Math.ceil(Math.log10(Math.abs(v) || 1)); power > -8; power--) for (const digit of [5, 2, 1]) {
    const step = digit * 10 ** power, at = Math.round(v / step) * step;
    if (Math.abs(at - v) <= room + Math.abs(v) * 1e-9) return Number(at.toPrecision(6));
  }
  return v;
}
/** Round limits near the given quantiles. Each limit stays nearer to its own quantile than to the next one. */
function limitsAt(values: number[], shares: number[]) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  const at = [0, ...shares, 1].map(q => sorted[Math.min(Math.floor(sorted.length * q), sorted.length - 1)] ?? 0);
  return shares.map((_, i) => tidy(at[i + 1], Math.min(at[i + 1] - at[i], at[i + 2] - at[i + 1]) / 2));
}

/** Seven classes with about the same number of places in each, and round limits. */
export function quantileClasses(values: number[], ramp: string[], text: (v: number) => string): Classes {
  const least = Math.min(...values.filter(Number.isFinite)), limits = [least < 0 ? Math.floor(least) : 0];
  for (const at of limitsAt(values, [1, 2, 3, 4, 5, 6].map(i => i / 7))) {
    const last = limits[limits.length - 1];
    if (at > last && text(at) !== text(last) && values.some(v => v >= last && v < at)) limits.push(at);
  }
  const colours = limits.map((_, i) => ramp[limits.length === 1 ? 3 : Math.round(i * (ramp.length - 1) / (limits.length - 1))]);
  const labels = between(limits, text);
  if (limits.length > 1) labels[0] = `under ${text(limits[1])}`;
  return { limits, colours, labels };
}

/** Classes for a statistic that can be above or below a natural middle, such as growth. */
export function divergingClasses(values: number[], middle: number, text: (v: number) => string): Classes {
  const distances = [...new Set(limitsAt(values.map(v => Math.abs(v - middle)), [0.2, 0.5, 0.8]))].filter(v => v > 0).sort((x, y) => x - y);
  if (!distances.length) distances.push(1);
  const limits = [-Infinity, ...[...distances].reverse().map(d => middle - d), ...distances.map(d => middle + d)];
  const colours = distances.length === 3 ? DIVERGING : distances.length === 2 ? DIVERGING.filter((_, i) => i !== 0 && i !== 6) : [DIVERGING[1], DIVERGING[3], DIVERGING[5]];
  const labels = limits.map((from, i) => i === 0 ? `under ${text(limits[1])}` : i === limits.length - 1 ? `${text(from)} or more` : `${text(from)} to ${text(limits[i + 1])}`);
  return { limits, colours, labels };
}

export function statClasses(id: string, values: number[], text: (v: number) => string) {
  const t = INDICATORS[id];
  return t.around === undefined ? quantileClasses(values, RAMP[t.subject], text) : divergingClasses(values, t.around, text);
}

/** One colour per product group. The symbol in the marker names the product, so colour is only a second cue. */
export const goodColour = (group: GoodGroup) => `var(--good-${group})`;

/** The ink of the passport stamps of each continent, and its lighter tone for the map of the passport */
export const inkOf = (region: Region) => `var(--stamp-${region.toLowerCase()})`, toneOf = (region: Region) => `var(--seen-${region.toLowerCase()})`;

/** The three kinds of World Heritage, in the order of UNESCO's list */
export const HERITAGE: [string, string][] = [['Cultural', 'var(--heritage-culture)'], ['Natural', 'var(--heritage-nature)'], ['Mixed', 'var(--heritage-mixed)']];

export const FUELS: [string, string][] = [
  ...['Coal', 'Gas', 'Oil', 'Nuclear', 'Hydro', 'Wind', 'Solar', 'Biomass', 'Geothermal'].map((fuel): [string, string] => [fuel, `var(--fuel-${fuel.toLowerCase()})`]),
  ['Waste', 'var(--fuel-other)'], ['Other', 'var(--fuel-other)'],
];
export const fuelColour = (fuel: string) => FUELS.find(f => f[0] === fuel)?.[1] ?? 'var(--fuel-other)';

/** Chart colours in the order in which series take them (checked for colour-blind readers). */
export const SERIES = steps('series', 8);

const CROP_SLOT: Record<string, number> = {
  'Wheat': 3, 'Maize': 1, 'Rice': 2, 'Soya beans': 5, 'Sugar cane': 6, 'Cotton': 0, 'Coffee': 7, 'Oil palm': 4, 'Barley': 0, 'Potatoes': 4, 'Rapeseed': 2, 'Sunflowers': 1, 'Olives': 5, 'Grapes': 6,
  'Millet': 3, 'Sorghum': 7, 'Cassava': 4, 'Peanuts': 1, 'Dry beans': 0, 'Cocoa': 7, 'Tea': 5, 'Rubber': 0, 'Coconuts': 2, 'Bananas': 3, 'Sugar beet': 6, 'Rye': 7, 'Oats': 5, 'Dates': 1, 'Alfalfa': 5,
};
/** A colour for each of the leading crops. A crop keeps its colour from country to country unless two would clash. */
export function cropColours(crops: string[]): Map<string, string> {
  const free = new Set(SERIES.keys()), out = new Map<string, string>(), late: string[] = [];
  for (const crop of crops.slice(0, 8)) {
    const slot = CROP_SLOT[crop];
    if (slot !== undefined && free.delete(slot)) out.set(crop, SERIES[slot]); else late.push(crop);
  }
  for (const crop of late) { const [slot] = free; free.delete(slot); out.set(crop, SERIES[slot]); }
  return new Map(crops.slice(0, 8).map(c => [c, out.get(c)!]));
}
export const OTHER_CROP = 'var(--other-crop)';
