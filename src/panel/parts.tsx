import { useState, type ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';
import { GOODS, INDICATORS, SOURCES, type Profile, type TownRow } from '../atlas/data';
import { closed, sentence, shorten } from '../atlas/format';
import { ESTIMATES, townSource, type EstimateKind } from '../atlas/regions';
import { GROUP_COLOUR } from '../atlas/scales';

export const external = { target: '_blank', rel: 'noopener noreferrer' };

export function Part({ title, estimate, children, id }: { title: ReactNode; estimate?: boolean; children: ReactNode; id?: string }) {
  return <section className="part" id={id}><h2>{title}{estimate && <Estimate />}</h2>{children}</section>;
}
/** Marks a figure that a world grid gives, not a national statistics office. */
export const Estimate = () => <em className="estimate">estimate</em>;

// The same sign looks different in Chinese and Japanese type.
const SCRIPT: Record<string, string> = { CN: 'zh-Hans', TW: 'zh-Hant', HK: 'zh-Hant', MO: 'zh-Hant', JP: 'ja', KR: 'ko', KP: 'ko' };
export const scriptOf = (cc: string) => SCRIPT[cc] ?? 'und';
/** The name of a place in its own language, below the English one. */
export const LocalName = ({ text, name, cc }: { text?: string | null; name: string; cc: string }) => text && text !== name ? <p className="local-name"><bdi lang={scriptOf(cc)}>{text}</bdi></p> : null;

/** How the estimates of a section are made and how far off they can be. */
export function Method({ kinds, children }: { kinds: EstimateKind[]; children?: ReactNode }) {
  if (!kinds.length) return null;
  return (
    <div className="source">
      <p>Estimates: {kinds.map((k, i) => <span key={k}>{i > 0 && '; '}<a {...external} href={ESTIMATES[k].link}>{ESTIMATES[k].short}</a></span>)}. {children}</p>
      <details><summary>How good are these estimates?</summary>{kinds.map(k => <p key={k}>{ESTIMATES[k].note}</p>)}</details>
    </div>
  );
}

const LINKS = {
  fao: ['FAOSTAT', 'https://www.fao.org/faostat/en/#data/QCL'],
  usgs: ['USGS Mineral Commodity Summaries 2026 and Minerals Yearbook 2024', 'https://www.usgs.gov/centers/national-minerals-information-center'],
  baci: ['BACI by CEPII, from UN Comtrade', 'https://www.cepii.fr/CEPII/en/bdd_modele/bdd_modele_item.asp?id=37'],
  un: SOURCES.un,
  cckp: ['World Bank, Climate Change Knowledge Portal, 1991 to 2020', 'https://climateknowledgeportal.worldbank.org/'],
  chelsa: ['CHELSA climate grid, 1981 to 2010', 'https://chelsa-climate.org/'],
  eia: ['US Energy Information Administration', 'https://www.eia.gov/international/data/world'],
  owid: SOURCES.owid,
  plants: ['Global Power Plant Database, 2021', 'https://datasets.wri.org/datasets/global-power-plant-database'],
  eia860: ['US Energy Information Administration, Form EIA-860M, October 2026', 'https://www.eia.gov/electricity/data/eia860m/'],
  geonames: ['GeoNames', 'https://www.geonames.org/'],
  uncities: ['UN table of city populations', 'https://data.un.org/Data.aspx?d=POP&f=tableCode%3a240'],
  osm: ['OpenStreetMap', 'https://www.openstreetmap.org/copyright'],
  wikidata: ['Wikidata', 'https://www.wikidata.org/'],
  wikipedia: ['Wikipedia', 'https://en.wikipedia.org/'],
  airports: ['OurAirports', 'https://ourairports.com/'],
  earth: ['Natural Earth', 'https://www.naturalearthdata.com/'],
  unesco: ['UNESCO World Heritage List', 'https://whc.unesco.org/en/list/'],
  census: ['UN tables of national censuses', 'https://data.un.org/Explorer.aspx?d=POP'],
  settlement: ['UN World Urbanization Prospects 2025', 'https://population.un.org/wup/'],
  inform: ['INFORM Risk Index 2025, European Commission', 'https://drmkc.jrc.ec.europa.eu/inform-index'],
  overture: ['Overture Maps', 'https://docs.overturemaps.org/guides/divisions/'],
  acs: ['US Census Bureau, American Community Survey 2024', 'https://www.census.gov/programs-surveys/acs'],
} as const;
export type SourceName = keyof typeof LINKS;

export function Source({ names, children }: { names: SourceName[]; children?: ReactNode }) {
  return <p className="source">Source: {names.map((n, i) => <span key={n}>{i > 0 && '; '}<a {...external} href={LINKS[n][1]}>{LINKS[n][0]}</a></span>)}.{children && <> {children}</>}</p>;
}
/** The sources of the figures for the people of towns */
export function TownSource({ towns, children }: { towns: TownRow[]; children?: ReactNode }) {
  const { listed, others, note } = townSource(towns);
  return <Source names={[...(listed ? ['uncities' as const] : []), ...(others ? ['geonames', 'osm', 'wikidata', 'wikipedia'] as const : [])]}>{note} {children}</Source>;
}
/** The sources of a list of statistics */
export function StatSources({ ids, now }: { ids: string[]; now: Profile['now'] }) {
  const codes = [...new Set(ids.map(id => now[id][4] ?? INDICATORS[id].src))], ranked = ids.some(id => now[id][2]);
  return <p className="source">Source: {codes.map((c, i) => <span key={c}>{i > 0 && '; '}<a {...external} href={SOURCES[c][1].replace(/indicator\/$/, '')}>{SOURCES[c][0]}</a></span>)}.{ranked && ' Rank 1 is the highest value.'}</p>;
}

export const LENGTHS = 'measured on the outline of this atlas, with islands and bays. Other sources give other lengths, because a more detailed map shows a longer line.';

export type Fact = [label: string, value: ReactNode];
/** Facts with their names, and their source below. A fact without a value does not appear. */
export function Facts({ rows, source }: { rows: Fact[]; source?: SourceName[] }) {
  const known = rows.filter(([, value]) => value);
  return known.length ? <>
    <dl className="facts">{known.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    {source && <Source names={source} />}
  </> : null;
}

/** Running text. A long one opens at the reader's request. */
export function Prose({ text, limit = 460 }: { text?: string; limit?: number }) {
  const [open, setOpen] = useState(false);
  if (!text) return null;
  const short = shorten(text, limit), cut = short !== text;
  return (
    <div className="prose">
      {(open ? text : short).split('\n').filter(Boolean).map((p, i) => <p key={i}>{closed(sentence(p))}</p>)}
      {cut && <button type="button" className="quiet" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Show less' : 'Read more'}</button>}
    </div>
  );
}

/** A short fact as it is. A long one opens at the reader's request. */
export const told = (text?: string) => text && (text.length > 260 ? <Prose text={text} limit={200} /> : sentence(text));

/** The first rows of a long list, and a button for the others */
export function useMore<T>(rows: T[], first: number, noun: string) {
  const [all, setAll] = useState(false);
  const more = rows.length > first + 2;
  return {
    shown: all || !more ? rows : rows.slice(0, first),
    button: more && <button type="button" className="quiet" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${rows.length} ${noun}`}</button>,
  };
}

/** The symbol that marks a product on the map */
export function GoodMark({ good }: { good: string }) {
  const known = GOODS[good];
  return known ? <i className="good" style={{ background: GROUP_COLOUR[known[2]] }} aria-hidden="true">{known[0]}</i> : null;
}

export function Back({ href, children }: { href: string; children: ReactNode }) {
  return <a className="back" href={href}><ChevronLeft aria-hidden="true" />{children}</a>;
}

/** One of a few choices, for example the year of an age pyramid */
export function Choice<T extends string | number>({ label, options, value, onChange }: { label: string; options: readonly (readonly [T, string])[]; value: T; onChange: (value: T) => void }) {
  return (
    <div className="choice" role="group" aria-label={label}>
      {options.map(([id, name]) => <button type="button" key={id} aria-pressed={id === value} onClick={() => onChange(id)}>{name}</button>)}
    </div>
  );
}
