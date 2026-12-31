import { FORECAST_AFTER, GOODS, GOOD_GROUPS, HERITAGE_READ, INDICATORS, SOURCES, lastYear, type GoodGroup, type Num, type PlaceMap, type WorldValues } from '../atlas/data';
import { compact, fixed, fullDate, inText, large, statUnit, statValue, whole } from '../atlas/format';
import { ESTIMATES, croplandShare, densityOf, latestIncome, livestockUnits, nationalIncome, popSource, relativeGrowth, relativeIncome } from '../atlas/regions';
import { DENSITY, FUELS, GROWTH, HERITAGE, OTHER_CROP, RAIN, RAMPS, RELATIVE, WARMTH, colourOf, cropColours, goodColour, quantileClasses, statClasses, toneOf, type Classes } from '../atlas/scales';
import type { Stamp } from '../atlas/passport';
import type { Subject } from '../atlas/route';
import { codes, type Visas } from '../data/almanac';
import { COUNTRY_BY_ISO2 } from '../data/countries';
import type { Paint } from './controller';
import { plantCover, plantSource } from './describe';

export interface LegendItem { colour?: string; label: string; shape?: 'square' | 'dot' | 'line' | 'rail'; icon?: 'plane' | 'anchor'; pick?: string }
export interface Legend {
  title: string; unit?: string; items: LegendItem[]; note?: string; hint?: string; estimate?: boolean;
  /** For classes from low to high: the lower limit of each class. The legend then draws one bar. */
  ticks?: string[];
}
export interface View {
  id: string; name: string; paint: Paint; legend?: Legend;
  /** Value of a region on this map, for the label next to the pointer */
  value?: (region: number) => string | null;
  /** The same for a country, on a map of all countries */
  country?: (cc: string) => string;
}

/** Colours, class names and the short lower limits that stand below the colour bar. */
const ramp = (c: Classes, text: (v: number) => string = compact) => ({
  items: c.colours.map((colour, i): LegendItem => ({ colour, label: c.labels[i] })),
  ticks: c.limits.map((v, i) => i === 0 ? '' : text(v)),
});
const known = (values: Num[]) => values.filter((v): v is number => v !== null);
const LAND: Classes = { limits: [0, 1, 5, 15, 30, 50, 75], colours: RAMPS.GREEN, labels: ['under 1%', '1 to 5%', '5 to 15%', '15 to 30%', '30 to 50%', '50 to 75%', '75% or more'] };

/** A map of the regions in classes. */
function shaded(id: string, name: string, values: Num[], classes: Classes, legend: Legend, text: (v: number) => string): View {
  return {
    id, name, legend, paint: { kind: 'regions', colours: values.map(v => v === null ? null : colourOf(classes, v)) },
    value: i => values[i] === null || values[i] === undefined ? null : text(values[i]!),
  };
}

/** Value of each country in one year, or in its latest year that is not a forecast.
 *  Old figures stay out: more than 12 years behind the newest one of any country (the rule for the ranks in the profiles),
 *  or more than ten years before a chosen year. */
export function latestValues(world: WorldValues | undefined, year?: number, last = FORECAST_AFTER): Map<string, [value: number, year: number]> {
  const out = new Map<string, [number, number]>();
  for (const [cc, [first, values]] of Object.entries(world?.v ?? {})) {
    if (cc === 'WLD') continue;
    let i = Math.min(values.length - 1, (year ?? last) - first);
    while (i >= 0 && (values[i] === null || values[i] === undefined)) i--;
    if (i >= 0) out.set(cc, [values[i]!, first + i]);
  }
  const oldest = year === undefined ? Math.max(...[...out.values()].map(v => v[1])) - 12 : year - 10;
  for (const [cc, [, y]] of out) if (y < oldest) out.delete(cc);
  return out;
}

/** All countries, shaded by one statistic. */
export function statView(stat: string, world: WorldValues | undefined, year?: number): View {
  const t = INDICATORS[stat], values = latestValues(world, year, lastYear(stat));
  if (!values.size) return { id: 'countries', name: t.label, paint: { kind: 'countries', colours: new Map() }, legend: { title: t.label, items: [], note: 'Loading the figures…' } };
  // The latest figures set the classes, so that a colour means the same in every year.
  const classes = statClasses(stat, [...latestValues(world, undefined, lastYear(stat)).values()].map(v => v[0]), v => statValue(stat, v, 'short'));
  return {
    id: 'countries', name: t.label,
    paint: { kind: 'countries', colours: new Map([...values].map(([cc, [v]]) => [cc, colourOf(classes, v)])) },
    legend: {
      title: t.label, unit: statUnit(stat), ...ramp(classes, v => `${t.pre}${compact(v)}`),
      note: `${year ? `${year}, or the last earlier figure` : 'Latest year of each country'}. Grey: no data. ${SOURCES[t.src][0]}.`,
    },
    country: cc => { const value = values.get(cc); return value ? `${statValue(stat, value[0])} in ${value[1]}` : 'No data'; },
  };
}

/** The countries in the reader's passport, in the ink of their stamps */
export function exploredView(stamps: Stamp[]): View {
  const own = new Map(stamps.map(s => [s.cc, s.date]));
  return {
    id: 'passport', name: 'My passport', paint: { kind: 'countries', colours: new Map(stamps.map(({ cc }) => [cc, toneOf(COUNTRY_BY_ISO2.get(cc)!.region)])) },
    country: cc => { const date = own.get(cc); return date ? `First opened on ${fullDate(date)}` : own.has(cc) ? 'Explored' : 'Still to explore'; },
  };
}

export interface SceneInput { cc: string; subject: Subject; map?: PlaceMap; crops?: string[]; stat: string; world?: WorldValues; visas?: Visas; pick?: string }

/** Where the passport of a country goes without a visa. */
function passportView(cc: string, visas: Visas): View {
  const [free, online] = visas.passports[cc].map(codes), rules = [['No visa', RAMPS.TEAL[5]], ['Visa on arrival or online', RAMPS.TEAL[2]], ['Visa before travel', 'var(--visa)']] as const;
  const colours = new Map(Object.keys(visas.passports).filter(to => to !== cc).map(to => [to, rules[free.has(to) ? 0 : online.has(to) ? 1 : 2][1]]));
  return {
    id: 'passport', name: 'Visas', paint: { kind: 'countries', colours },
    legend: { title: `Travel with a passport of ${inText(COUNTRY_BY_ISO2.get(cc)!.name)}`, items: rules.map(([label, colour]) => ({ label, colour })), note: `Grey: no data. Passport Index, ${fullDate(visas.fetched)}.` },
    country: to => rules.find(r => r[1] === colours.get(to))?.[0] ?? 'No data',
  };
}

/** The ways in which the map can show a subject. The first one is the start. */
export function viewsFor({ cc, subject, map, crops, stat, world, visas, pick }: SceneInput): View[] {
  const regions = map?.regions ?? [];
  const relief: View = { id: 'relief', name: 'Relief', paint: { kind: 'relief' } };
  switch (subject) {
    case 'land': {
      const note = 'CHELSA climate grid, 1981 to 2010.';
      return [
        relief,
        { id: 'warmth', name: 'Temperature', paint: { kind: 'warmth' }, legend: { title: 'Average temperature', unit: '°C, whole year', ...ramp(WARMTH), note } },
        { id: 'rain', name: 'Rain and snow', paint: { kind: 'rain' }, legend: { title: 'Rain and snow', unit: 'mm a year', ...ramp(RAIN), note } },
      ];
    }
    case 'people': {
      const legend = { unit: 'people per km²', ...ramp(DENSITY) }, density = regions.map(densityOf), counted = popSource(map ?? {});
      return [
        { id: 'density', name: 'Where people live', paint: { kind: 'density' }, legend: { ...legend, title: 'Population density', estimate: true, note: `Blank: nobody. ${ESTIMATES.pop.short}.` } },
        ...(known(density).length > 1 ? [shaded('regions', 'By region', density, DENSITY, { ...legend, title: 'Population density by region', estimate: counted.estimate, note: `${counted.text}.` },
          v => `${v < 10 ? fixed(v, 1) : whole(v)} people per km²`)] : []),
      ];
    }
    case 'economy': {
      const average = nationalIncome(regions), relative = regions.map(r => relativeIncome(r, average));
      if (known(relative).length < 2) return [relief];
      const money = regions.map(latestIncome), dollars = quantileClasses(known(money), RAMPS.BLUE, v => `$${whole(v)}`);
      const source = { estimate: true, note: `${ESTIMATES.income.short}.` };
      return [
        shaded('relative', 'Against the average', relative, RELATIVE, { title: 'Income per person', unit: 'in % of the national average', ...ramp(RELATIVE), ...source }, v => `${whole(v)}% of the national average`),
        shaded('dollars', 'In dollars', money, dollars, { title: 'Income per person', unit: 'international dollars a year', ...ramp(dollars, v => `$${compact(v)}`), ...source }, v => `$${whole(v)} per person`),
        shaded('growth', 'Since 1990', regions.map(r => relativeGrowth(r, average)), GROWTH, { title: 'Growth of income since 1990', unit: 'compared with the country', ...ramp(GROWTH), ticks: ['slower', '', '', '', '', '', 'faster'], ...source },
          v => `Income grew ${fixed(v, 2)} times as much as in the country`),
      ];
    }
    case 'finance': return [statView(stat, world)];
    case 'farming': {
      const land = regions.map(croplandShare), herds = regions.map(livestockUnits), herdClasses = quantileClasses(known(herds), RAMPS.OCHRE, compact);
      const items = [...cropColours(crops ?? [])].map(([label, colour]): LegendItem => ({ label, colour, shape: 'dot', pick: label }));
      if ((crops?.length ?? 0) > 8) items.push({ label: 'Other crops', colour: OTHER_CROP, shape: 'dot' });
      return [
        {
          id: 'crops', name: 'Main crops', paint: { kind: 'crops', only: pick },
          legend: {
            title: pick ?? 'Crop with the largest area', items, estimate: true, hint: items.length ? 'Choose a crop to see only that crop.' : undefined,
            note: `${crops && !crops.length ? 'The grid shows no cropland here.' : 'A larger dot: more of the land is under crops.'} ${ESTIMATES.crops.short}.`,
          },
        },
        ...(known(land).length > 1 ? [shaded('cropland', 'Cropland', land, LAND, { title: 'Harvested area', unit: '% of all land', ...ramp(LAND, v => `${v}%`), estimate: true, note: `Two harvests a year count twice. ${ESTIMATES.crops.short}.` }, v => `${fixed(v, v < 10 ? 1 : 0)}% of the land harvested`)] : []),
        ...(known(herds).length > 1 ? [shaded('livestock', 'Livestock', herds, herdClasses, { title: 'Livestock', unit: 'adult-cow units per km²', ...ramp(herdClasses), estimate: true, note: `${ESTIMATES.herds.short}.` }, v => `${fixed(v, 1)} livestock units per km²`)] : []),
      ];
    }
    case 'energy': {
      const groups = new Set((map?.sites ?? []).filter(s => s.at).map(s => GOODS[s.g[0][0]]?.[2])), fuels = new Set((map?.power ?? []).map(p => p[1]));
      const views: View[] = [
        {
          id: 'sites', name: 'Mines, wells and works', paint: { kind: 'sites', good: pick },
          legend: {
            title: groups.size ? 'Mines, wells and works' : 'No mapped sites', items: (Object.keys(GOOD_GROUPS) as GoodGroup[]).filter(g => groups.has(g)).map(g => ({ label: GOOD_GROUPS[g], colour: goodColour(g) })),
            note: 'The symbol names the product. USGS Minerals Yearbook 2024 and older USGS maps, Wikidata, Jasansky et al.',
          },
        },
        {
          id: 'plants', name: 'Power stations', paint: { kind: 'plants', fuel: pick },
          legend: {
            title: fuels.size ? 'Power stations' : 'No power stations listed', items: FUELS.filter(f => fuels.has(f[0])).map(([label, colour]) => ({ label, colour, shape: 'dot', pick: label })),
            hint: fuels.size ? 'Choose a fuel to see only that fuel.' : undefined, note: ['A larger circle: more capacity.', plantCover(map), `${plantSource(cc)}.`].filter(Boolean).join(' '),
          },
        },
      ];
      return groups.size || !fuels.size ? views : views.reverse(); // a place without mines opens with its power stations
    }
    case 'transport': return [{
      id: 'transport', name: 'Transport', paint: { kind: 'transport' },
      legend: { title: 'Transport', hint: 'Zoom in to see more airports and ports.', note: 'Natural Earth, OurAirports.', items: [{ label: 'Railway', shape: 'rail', colour: 'var(--map-rail)' }, { label: 'Main road', shape: 'line', colour: 'var(--map-road)' }, { label: 'Airport with scheduled flights', icon: 'plane' }, { label: 'Sea port', icon: 'anchor' }] },
    }];
    case 'regions': return regions.length > 1
      ? [{ id: 'political', name: 'Regions', paint: { kind: 'political' }, value: i => { const r = regions[i]; return r?.pop ? r.popYear ? `${large(r.pop)} people in ${r.popYear}` : `about ${large(r.pop)} people` : null; } }, relief]
      : [relief];
    case 'culture': return [
      {
        id: 'heritage', name: 'World Heritage', paint: { kind: 'heritage' },
        legend: map?.heritage?.length ? {
          title: 'World Heritage', note: `UNESCO World Heritage List, ${HERITAGE_READ}.`,
          items: HERITAGE.flatMap(([label, colour], kind): LegendItem[] => map.heritage!.some(h => h[3] === kind) ? [{ label, colour, shape: 'dot' }] : []),
        } : { title: 'No World Heritage sites', items: [], note: `UNESCO World Heritage List, ${HERITAGE_READ}.` },
      },
      ...(visas?.passports[cc] ? [passportView(cc, visas)] : []),
    ];
    default: return [relief];
  }
}
