/** Loaders and shapes of the generated files in public/data/atlas. `scripts/atlas` writes them. */
import type { Topology, GeometryCollection, MultiLineString } from 'topojson-specification';
import indicatorTable from '../data/indicators.json';
import goodsTable from '../data/goods.json';

export type Num = number | null;
/** First year, then one value for each year. */
export type Series = [number, Num[]];
/** value, year, world rank, number of ranked places, source if it differs from the usual one */
export type Now = [number, number, Num, number, string?];

export interface Indicator {
  subject: 'land' | 'people' | 'economy' | 'finance' | 'farming' | 'energy' | 'transport' | 'government';
  section: string; label: string; pre: string; suf: string; style: 'c' | 'f'; dec: number; src: string;
  /** The natural middle of the scale, such as 0 for growth. Without one, the scale runs from low to high. */
  around?: number;
  /** The last year with results, where forecasts of the source begin earlier than FORECAST_AFTER. It counts for all places, so that a ranking compares one year. */
  until?: number;
}
export const INDICATORS = indicatorTable.table as unknown as Record<string, Indicator>;
export const SOURCES = indicatorTable.sources as unknown as Record<string, [string, string]>;
/** Values after this year are forecasts. */
export const FORECAST_AFTER = indicatorTable.forecastAfter as number;
/** The last year with results of one statistic. */
export const lastYear = (id: string) => Math.min(INDICATORS[id].until ?? FORECAST_AFTER, FORECAST_AFTER);
/** The month in which the World Heritage List was read. */
export const HERITAGE_READ = indicatorTable.heritage as string;
/** The month in which the texts and tables of Wikipedia were read. */
export const READ = indicatorTable.read as string;
export const TRADE_SECTORS = indicatorTable.sectors as string[];

export type GoodGroup = keyof typeof goodsTable.groups;
export const GOODS = goodsTable.goods as unknown as Record<string, [symbol: string, name: string, group: GoodGroup]>;
export const GOOD_GROUPS = goodsTable.groups as Record<GoodGroup, string>;
export const goodName = (key: string) => GOODS[key]?.[1] ?? key;
/** The four classes of the V-Dem Institute in plain words. */
export const REGIMES = {
  'Closed autocracy': 'No elections in which several parties compete for power.',
  'Electoral autocracy': 'Several parties compete in elections, but the elections are not free and fair.',
  'Electoral democracy': 'Free and fair elections in which several parties compete.',
  'Liberal democracy': 'Free and fair elections, and courts and laws that protect rights and limit the government.',
};

interface Flow { total: number; sectors: number[]; goods: [string, number, number, number][]; partners: [string, number, number][] }
export type Ranked = [name: string, amount: number, rank: Num, share: Num, year: number];
/** Shares of the people in %, the largest group first. A group can list its parts. */
export interface Shares {
  year?: Num;
  /** "un" for a census table of the United Nations, otherwise the original source in words */ src?: string | null;
  rows: [name: string, share: number, parts: [name: string, share: number][]][];
  /** People could name more than one */ several?: boolean;
}
export interface CountryFacts {
  official?: string; local?: string; capital?: string; divisions?: string; memberships?: string; government?: string;
  parliament?: { name: string; houses?: string[] };
  /** The classification by the V-Dem Institute, and its year. */
  regime?: [kind: keyof typeof REGIMES, year: number];
  /** `own`: written for this atlas, not from Wikipedia. */ dates?: { about?: string; rows: [event: string, date: string][]; own?: number };
  currency?: string; demonym?: string; motto?: string; anthem?: string; tld?: string; calling?: string; drives?: string;
  languages?: [kind: string, names: string][]; tongues?: Shares; religions?: Shares; ethnic?: Shares;
  /** The last number is 1 when the height comes from the terrain model of the map. */ highest?: [name: string, metres: number, lng: number, lat: number, modelled?: number];
  lowest?: [name: string, metres: Num];
  /** Measured on the outlines of the atlas */ borders?: [cc: string, km: Num, note?: string][]; coast?: number;
  rivers?: [name: string, km: number][]; lakes?: [name: string, km2: number][]; hazards?: [name: string, score: number][];
  airports?: [scheduled: number, all: number];
}
export type TopicId = 'about' | 'history' | 'politics' | 'geography' | 'climate' | 'economy' | 'demographics' | 'languages' | 'religion' | 'culture' | 'farming' | 'mining' | 'energy' | 'transport' | 'flag' | 'name';
export interface Profile {
  cc: string;
  facts: CountryFacts;
  /** Introductions of Wikipedia articles, shortened */ texts?: Partial<Record<TopicId, [title: string, text: string]>>;
  now: Record<string, Now>;
  series: Record<string, Series>;
  people?: { from: number; total: Num[]; pyramid: Record<string, [number[], number[]]> };
  /** Year: share of the people in cities, in towns and in rural areas */ living?: Record<string, [cities: number, towns: number, rural: number]>;
  climate?: { tas: number[]; pr: number[]; tasmin?: number[]; tasmax?: number[]; src?: string };
  farm?: { crops?: [name: string, tonnes: number, rank: Num, share: Num, hectares: Num, year: number][]; animals?: Ranked[]; herds?: Ranked[] };
  minerals?: [key: string, name: string, what: string, tonnes: Num, rank: Num, share: Num, reserves: Num, reservesShare: Num][];
  energy?: {
    electricity?: { from: number } & Record<string, Num[] | number>;
    primary?: { year: number } & Record<string, number>;
    output?: Record<string, [amount: number, rank: Num, share: Num, year: number]>;
    history?: Record<string, Series>;
    use?: Record<string, [number, number]>;
    reserves?: Record<string, [amount: number, rank: Num, share: Num, year: number]>;
  };
  trade?: { exports?: Flow; imports?: Flow };
  leads?: ['farm' | 'mine' | 'energy', string, number, number][];
}

export interface RegionInfo {
  k: string; n: string; km2: number; /** km² of large lakes in that area */ lakes?: number; kind?: string; what?: string; note?: string; native?: string;
  seat?: number; pop?: number; /** Year of an official figure. Without it, `pop` is an estimate. */ popYear?: number; income?: Num[]; crops?: [string, number][]; cropland?: number; herds?: Record<string, number>;
  goods?: [string, number][]; power?: Record<string, number>; tas?: number[]; pr?: number[];
  state?: { value?: number; rank?: number; principal?: string; goods?: string[]; year: number; oil?: number; gas?: number; coal?: number };
}
export type TownRow = [name: string, lng: number, lat: number, pop: number, region?: number, flags?: number, elev?: Num, local?: string | null,
  what?: string | null, air?: string | null, port?: string | null, tz?: Num,
  /** People of the whole administrative area around a town */ wide?: Num, /** km² of the municipality that the figure for people covers */ land?: Num,
  /** Year of the figure for people */ year?: Num, /** People of the urban area around the city */ around?: Num, aroundYear?: Num];
export interface Site {
  n: string; at?: [number, number]; r?: number; g: [key: string, capacity?: Num, unit?: string | null, form?: string | null, shared?: Num][];
  mine: number; q?: 1 | 2; firm?: string; place?: string; src: string; staff?: number; parts?: number;
}
/** UNESCO number, name, year, 0 cultural 1 natural 2 mixed, position, region, 1 in danger, number of parts of the site in this place */
export type HeritageRow = [id: number, name: string, year: number, kind: 0 | 1 | 2, lng: Num, lat: Num, region: number, danger?: Num, parts?: Num];
export type PlantRow = [name: string, fuel: string, megawatts: number, lng: number, lat: number, region: number];
export interface PlaceMap {
  regions?: RegionInfo[]; /** Source of the official figures for people in `regions` */ popFrom?: string; towns?: TownRow[]; tz?: string[]; sites?: Site[]; power?: PlantRow[]; heritage?: HeritageRow[];
  /** Capacity of the listed power stations in % of the national capacity, by kind */ cover?: Record<string, number>;
  /** The same for all stations in the sums by region. Only where `power` holds just the largest ones. */ known?: Record<string, number>;
  airports?: [name: string, code: string, lng: number, lat: number, size: number, city?: string][]; ports?: [string, number, number, number][];
  peaks?: [string, number, number, number][]; nature?: [string, string, number, number, number, number][];
  relief?: { f: string; box: [number, number, number, number] }[];
  /** Who governs and who claims the place */ status?: string;
  /** Disputed areas that the place holds or claims */ claims?: [name: string, note: string, lng: number, lat: number][];
}
type Box = [number, number, number, number];
export type Geo = Topology<{
  regions: GeometryCollection<{ i: number }>; context: GeometryCollection<{ cc: string }>; disputed: GeometryCollection<{ name: string; note: string }>;
  regionLines: GeometryCollection; countryLines: GeometryCollection; disputedLines: GeometryCollection; coast: GeometryCollection;
  rivers: GeometryCollection<{ n?: string; r: number }>; lakes: GeometryCollection<{ n?: string; r: number }>;
}> & { /** Boxes that hold the neighbours in detail */ windows: Box[]; labels: [lng: number, lat: number, room: number][] };
export type { MultiLineString };
export interface Texts { regions?: Record<string, [title: string, text: string]>; towns?: Record<string, [title: string, text: string]>; heritage?: Record<string, string> }
export interface Farmland { step: number; west: number; north: number; crops: string[]; rows: number[][] }
export type Transport = Partial<Record<'rail' | 'road', number[][]>>;
export interface WorldLabels {
  /** `view`: the box that the map shows when the place opens. Longitudes can lie beyond ±180. `right`: the map key hides less land on the right. */
  places: Record<string, { view: Box; km2: number; label: [number, number]; right?: 1 }>;
  towns: [string, number, number, number, string, number][];
  water: [string, number, number, number, number, number][];
}
export type Outlines = Topology<{ countries: GeometryCollection<{ iso2: string; name: string }> }>;
export interface WorldValues { v: Record<string, Series>; src?: Record<string, string> }
export interface SearchList { regions: [string, number, string, string?][]; towns: [string, number, string, number, string?][] }

const kept = new Map<string, Promise<unknown>>(), arrived = new Map<string, unknown>();

/** Reads one file of `public/data` once. A failed read is forgotten, so that a later attempt can succeed. */
function read<T>(name: string): Promise<T> {
  let pending = kept.get(name) as Promise<T> | undefined;
  if (!pending) {
    pending = fetch(`${import.meta.env.BASE_URL}data/${name}`).then(answer => {
      if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
      return answer.json() as Promise<T>;
    });
    pending.then(value => arrived.set(name, value), () => kept.delete(name));
    kept.set(name, pending);
  }
  return pending;
}

/** Reads the files of one kind. `peek` returns a file that has arrived before. */
export type Loader<T> = ((key: string) => Promise<T>) & { peek: (key: string) => T | undefined };
const files = <T,>(name: (key: string) => string): Loader<T> =>
  Object.assign((key: string) => read<T>(name(key)), { peek: (key: string) => arrived.get(name(key)) as T | undefined });

export const loadProfile = files<Profile>(cc => `atlas/profile/${cc}.json`);
export const loadPlace = files<PlaceMap>(cc => `atlas/places/${cc}.json`);
export const loadGeo = files<Geo>(cc => `atlas/geo/${cc}.json`);
export const loadTexts = files<Texts>(cc => `atlas/text/${cc}.json`);
export const loadFarmland = files<Farmland>(cc => `atlas/farm/${cc}.json`);
export const loadTransport = (cc: string) => read<Transport>(`atlas/transport/${cc}.json`);
export const loadWorld = () => read<WorldLabels>('atlas/world.json');
export const loadWorldValues = files<WorldValues>(id => `atlas/world/${id}.json`);
export const loadSearch = () => read<SearchList>('atlas/search.json');
/** The outlines of all countries, at a scale of 1:50 million */
export const loadOutlines = files<Outlines>(scale => `world-${scale}.topo.json`);
export const imageUrl = (kind: 'relief' | 'density' | 'rain' | 'warmth', file: string) => `${import.meta.env.BASE_URL}data/atlas/${kind}/${file}`;

export const isCapital = (t: TownRow) => ((t[5] ?? 0) & 1) > 0;
export const isSeat = (t: TownRow) => ((t[5] ?? 0) & 2) > 0;
/** True when the figure for people is an estimate of the built-up area. */
export const isGuess = (t: TownRow) => ((t[5] ?? 0) & 4) > 0;
/** The figure for people covers the urban area with the suburbs. */
export const isUrban = (t: TownRow) => ((t[5] ?? 0) & 8) > 0;
/** The figure for people comes from the table of the United Nations. */
export const isListed = (t: TownRow) => ((t[5] ?? 0) & 16) > 0;
