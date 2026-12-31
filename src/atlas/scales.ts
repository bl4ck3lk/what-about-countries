import type { Region } from '../types/country';
import { INDICATORS, type GoodGroup, type Indicator } from './data';

/** Class limits and colours. `scripts/atlas/layers.py` paints the images with the same limits and colours. */
export interface Classes { limits: number[]; colours: string[]; labels: string[] }

const between = (limits: number[], text: (v: number) => string) =>
  limits.map((from, i) => i === limits.length - 1 ? `${text(from)} or more` : `${text(from)} to ${text(limits[i + 1])}`);

export const DENSITY: Classes = {
  limits: [1, 5, 25, 100, 250, 1000, 5000],
  colours: ['#e9dcee', '#d3b9de', '#b98fca', '#9c66b3', '#7d4397', '#5e2678', '#3d1452'],
  labels: ['1 to 5', '5 to 25', '25 to 100', '100 to 250', '250 to 1,000', '1,000 to 5,000', '5,000 or more'],
};
export const RAIN: Classes = {
  limits: [0, 50, 250, 500, 1000, 1500, 2000, 3000],
  colours: ['#e3edf4', '#c0d7e7', '#9bc0da', '#74a6c9', '#4f89b3', '#316b98', '#19507b', '#083558'],
  labels: ['under 50', '50 to 250', '250 to 500', '500 to 1,000', '1,000 to 1,500', '1,500 to 2,000', '2,000 to 3,000', '3,000 or more'],
};
export const WARMTH: Classes = {
  limits: [-99, -10, 0, 5, 10, 15, 20, 25, 28],
  colours: ['#2f5f98', '#6d93bd', '#a3bdd5', '#cfdbe3', '#ebe7df', '#f3cfab', '#e9a877', '#d67a4b', '#b04a2b'],
  labels: ['under −10', '−10 to 0', '0 to 5', '5 to 10', '10 to 15', '15 to 20', '20 to 25', '25 to 28', '28 or more'],
};
/** Income of a region compared with the country's average, in percent. */
export const RELATIVE: Classes = {
  limits: [0, 50, 75, 90, 110, 133, 200],
  colours: ['#9a4a1c', '#cf8048', '#ecc2a0', '#e9e7e2', '#a9c9e0', '#5b93bf', '#22608f'],
  labels: ['under half', '50 to 75%', '75 to 90%', '90 to 110%', '110 to 133%', '133 to 200%', 'more than double'],
};
/** Growth of income since 1990 compared with the country's growth: 1 = the same. */
export const GROWTH: Classes = {
  limits: [0, 0.6, 0.8, 0.93, 1.07, 1.25, 1.67],
  colours: RELATIVE.colours,
  labels: ['far slower', 'slower', 'a little slower', 'like the country', 'a little faster', 'faster', 'far faster'],
};

const BLUE = ['#dce9f5', '#b9d3ea', '#8fb8dc', '#639bc9', '#3f7db0', '#275f92', '#12406b'];
const PURPLE = DENSITY.colours;
const GREEN = ['#e1ecd6', '#c2dbb0', '#9bc487', '#72a961', '#4f8b45', '#346c30', '#1d4c1e'];
const OCHRE = ['#f7e3d0', '#efc6a0', '#e3a26d', '#d07f42', '#b26027', '#8c4718', '#61300f'];
const TEAL = ['#d8ecea', '#b0d8d4', '#82bfba', '#55a39e', '#348681', '#1f6864', '#0e4946'];
const RAMP: Record<Indicator['subject'], string[]> = { land: GREEN, people: PURPLE, economy: BLUE, finance: TEAL, farming: GREEN, energy: OCHRE, transport: BLUE, government: TEAL };
export const RAMPS = { BLUE, PURPLE, GREEN, OCHRE, TEAL };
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
  const steps = [...new Set(limitsAt(values.map(v => Math.abs(v - middle)), [0.2, 0.5, 0.8]))].filter(v => v > 0).sort((x, y) => x - y);
  if (!steps.length) steps.push(1);
  const limits = [-Infinity, ...[...steps].reverse().map(s => middle - s), ...steps.map(s => middle + s)];
  const colours = steps.length === 3 ? DIVERGING : steps.length === 2 ? DIVERGING.filter((_, i) => i !== 0 && i !== 6) : [DIVERGING[1], DIVERGING[3], DIVERGING[5]];
  const labels = limits.map((from, i) => i === 0 ? `under ${text(limits[1])}` : i === limits.length - 1 ? `${text(from)} or more` : `${text(from)} to ${text(limits[i + 1])}`);
  return { limits, colours, labels };
}

export function statClasses(id: string, values: number[], text: (v: number) => string) {
  const t = INDICATORS[id];
  return t.around === undefined ? quantileClasses(values, RAMP[t.subject], text) : divergingClasses(values, t.around, text);
}

/** One colour per product group. The symbol in the marker names the product, so colour is only a second cue. */
export const GROUP_COLOUR: Record<GoodGroup, string> = {
  fuel: '#3c4753', precious: '#a87b00', steel: '#8b3a2b', base: '#b35a1f', tech: '#0f766e', industrial: '#5a4aa8', building: '#6b7280',
};

/** The ink of the passport stamps of each continent, and its lighter tone for the map of the passport */
export const INKS: Record<Region, [ink: string, tone: string]> = {
  Africa: ['#96601c', '#cfae80'], Americas: ['#2f6b4a', '#92b8a1'], Asia: ['#a63d36', '#d59a94'],
  Europe: ['#2f5c96', '#92aed1'], Oceania: ['#6b4c92', '#b3a0cb'], Antarctica: ['#4d5b68', '#a4aeb7'],
};

/** The three kinds of World Heritage, in the order of UNESCO's list */
export const HERITAGE: [string, string][] = [['Cultural', '#8a5a00'], ['Natural', '#3a7a3c'], ['Mixed', '#6a5795']];

export const FUELS: [string, string][] = [
  ['Coal', '#3c4753'], ['Gas', '#c2683a'], ['Oil', '#7c3f1d'], ['Nuclear', '#7a4fc0'], ['Hydro', '#257de0'], ['Wind', '#00a287'], ['Solar', '#e39b00'],
  ['Biomass', '#4c8b2b'], ['Geothermal', '#c93b52'], ['Waste', '#8a8f98'], ['Other', '#8a8f98'],
];
export const fuelColour = (fuel: string) => FUELS.find(f => f[0] === fuel)?.[1] ?? '#8a8f98';

/** Chart colours in the order in which series take them (checked for colour-blind readers). */
export const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];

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
export const OTHER_CROP = '#a3a89f';
