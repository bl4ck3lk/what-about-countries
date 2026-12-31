import fs from 'node:fs/promises';
import path from 'node:path';

/** Checks the generated atlas files: every place has its files, every index and image that they name exists, and the facts are plausible. */

const LIMIT_BYTES = 25 * 1024 * 1024; // Cloudflare refuses a larger static file.
const LIMIT_FILES = 20_000;
const FUELS = new Set(['Coal', 'Gas', 'Oil', 'Nuclear', 'Hydro', 'Wind', 'Solar', 'Biomass', 'Waste', 'Geothermal', 'Other']);

const TOPICS = new Set(['about', 'history', 'politics', 'geography', 'climate', 'economy', 'demographics', 'languages', 'religion', 'culture', 'farming', 'mining', 'energy', 'transport', 'flag', 'name']);

type Row = Array<string | number | null>;
interface Shares { rows: Array<[name: string, share: number, parts: Array<[string, number]>]>; several?: boolean }
interface ProfileFile {
  now: Record<string, [value: number, year: number]>;
  facts: {
    calling?: string; drives?: string; regime?: [string, number]; languages?: Array<[string, string]>; tongues?: Shares; religions?: Shares; ethnic?: Shares;
    borders?: Array<[cc: string, km: number | null, note?: string]>; highest?: [string, number, number, number, number?];
    rivers?: Row[]; lakes?: Row[]; hazards?: Row[]; airports?: [number, number]; dates?: { rows: Array<[string, string]> };
  };
  texts?: Record<string, [title: string, text: string]>;
  living?: Record<string, number[]>;
  energy?: { reserves?: Record<string, Row> };
  minerals?: Row[];
}
interface PlaceFile {
  regions?: Array<{ k: string; n: string; km2: number; lakes?: number; pop?: number; popYear?: number; seat?: number; goods?: Row[] }>;
  popFrom?: string;
  towns?: Row[];
  tz?: string[];
  sites?: Array<{ n: string; at?: [number, number]; r?: number; g: Row[] }>;
  power?: Row[];
  cover?: Record<string, number>;
  known?: Record<string, number>;
  heritage?: Row[];
  airports?: Row[];
  ports?: Row[];
  peaks?: Row[];
  nature?: Row[];
  relief?: Array<{ f: string; box: [number, number, number, number] }>;
  claims?: Row[];
}

async function json<T>(file: string): Promise<T> {
  return JSON.parse(await fs.readFile(file, 'utf8')) as T;
}

async function listFiles(dir: string): Promise<Map<string, number>> {
  const found = new Map<string, number>();
  for (const entry of await fs.readdir(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const full = path.join(entry.parentPath, entry.name);
    found.set(path.relative(dir, full), (await fs.stat(full)).size);
  }
  return found;
}

/** The lowest and highest share that can be real. Above 700% of GDP it is a wrong unit or currency, except for the investors and listed companies of a few financial centres. */
function limits(id: string, unit: string): [low: number, high: number] | undefined {
  if (unit === '% of GDP') return id === 'fdi' || id === 'stocks' ? undefined : [-300, 700];
  return /^% of (land|people|adults|women|ages|jobs|labour|farmland|loans|production|seats)/.test(unit) ? [0, 100] : undefined;
}

/** What is wrong with the facts and the texts of a country. */
function checkFacts({ facts, texts, living, energy }: ProfileFile, places: string[]): string[] {
  const wrong: string[] = [];
  const twice = (names: string[]) => names.filter((n, i) => names.indexOf(n) !== i);
  for (const [kind, table] of Object.entries({ tongues: facts.tongues, religions: facts.religions, ethnic: facts.ethnic })) {
    if (!table) continue;
    const sum = table.rows.reduce((s, r) => s + r[1], 0);
    if (!table.rows.length || table.rows.some(([name, share, parts]) => !name || !(share >= 0 && share <= 100) || parts.some((p) => !p[0] || !(p[1] >= 0 && p[1] <= share + 1)))) wrong.push(`${kind} has a wrong share`);
    if (sum < 55 || sum > (table.several ? 250 : 107)) wrong.push(`${kind} add up to ${sum.toFixed(1)}%`);
    if (twice(table.rows.map((r) => r[0])).length) wrong.push(`${kind} names twice: ${twice(table.rows.map((r) => r[0])).join(', ')}`);
  }
  if (twice((facts.languages ?? []).map((l) => l[0])).length) wrong.push('two rows of languages have the same name');
  for (const [cc, km] of facts.borders ?? []) if (!places.includes(cc) || (km !== null && !(km > 0))) wrong.push(`border with ${cc}: ${km} km`);
  if (facts.highest && !(facts.highest[0] && facts.highest[1] > 0 && facts.highest[1] < 8850 && Math.abs(facts.highest[2]) <= 180 && Math.abs(facts.highest[3]) <= 90)) wrong.push(`highest point ${facts.highest.join(', ')}`);
  for (const [name, size] of [...(facts.rivers ?? []), ...(facts.lakes ?? [])]) if (!name || !(Number(size) >= 10)) wrong.push(`river or lake ${name}: ${size}`);
  for (const [name, score] of facts.hazards ?? []) if (!name || !(Number(score) >= 0 && Number(score) <= 10)) wrong.push(`hazard ${name}: ${score}`);
  if (facts.airports && !(facts.airports[0] >= 0 && facts.airports[1] >= facts.airports[0])) wrong.push(`airports ${facts.airports.join(', ')}`);
  if (facts.calling && !/^\+\d[\d +,]*(?: on Ascension)?$/.test(facts.calling)) wrong.push(`calling code ${facts.calling}`);
  if (facts.drives && !['left', 'right'].includes(facts.drives)) wrong.push(`side of the road ${facts.drives}`);
  if (facts.regime && !/^(?:Closed autocracy|Electoral (?:autocracy|democracy)|Liberal democracy)$/.test(facts.regime[0])) wrong.push(`political regime ${facts.regime[0]}`);
  if (facts.dates?.rows.some(([event, date]) => !event || !/\d/.test(date))) wrong.push('a date without a year');
  for (const [id, [title, text]] of Object.entries(texts ?? {})) if (!TOPICS.has(id) || !title || text.length < 60 || text.length > 1800 || /<\/?\w|\[\d+\]|\{\{|\}\}|https?:/.test(text)) wrong.push(`text ${id}`);
  for (const [year, parts] of Object.entries(living ?? {})) if (parts.length !== 3 || Math.abs(parts.reduce((s, v) => s + v, 0) - 100) > 0.35) wrong.push(`cities, towns and rural areas of ${year}: ${parts.join(' + ')}`);
  for (const [fuel, r] of Object.entries(energy?.reserves ?? {})) if (!(Number(r[0]) > 0) || !(Number(r[3]) > 2000)) wrong.push(`reserves of ${fuel}: ${r.join(', ')}`);
  return wrong;
}

export async function validateAtlas(root: string): Promise<{ errors: string[]; summary: string }> {
  const errors: string[] = [];
  const dir = path.join(root, 'public/data/atlas');
  const files = await listFiles(dir);
  const places = (await json<Array<{ iso2: string }>>(path.join(root, 'src/data/places.json'))).map((p) => p.iso2);
  const indicators = await json<{ table: Record<string, { label: string; src: string; suf: string; style: string }>; sources: Record<string, unknown> }>(path.join(root, 'src/data/indicators.json'));
  const goods = (await json<{ goods: Record<string, unknown> }>(path.join(root, 'src/data/goods.json'))).goods;
  const fail = (where: string, what: string) => errors.push(`atlas ${where}: ${what}`);

  if (files.size > LIMIT_FILES) fail('files', `${files.size} files, limit ${LIMIT_FILES}`);
  let bytes = 0;
  for (const [name, size] of files) {
    bytes += size;
    if (size > LIMIT_BYTES) fail(name, `${size} bytes, limit ${LIMIT_BYTES}`);
    if (size === 0) fail(name, 'empty file');
  }

  for (const [id, meta] of Object.entries(indicators.table)) {
    if (!meta.label || !(meta.src in indicators.sources)) fail(`indicator ${id}`, 'no label or unknown source');
    if (!files.has(`world/${id}.json`)) { fail(`indicator ${id}`, 'no world file'); continue; }
    const { v } = await json<{ v: Record<string, [number, Array<number | null>]> }>(path.join(dir, `world/${id}.json`));
    const [low, high] = limits(id, meta.suf.trim()) ?? [-Infinity, Infinity];
    let most = -Infinity;
    for (const [cc, [first, values]] of Object.entries(v)) {
      if (cc !== 'WLD' && !places.includes(cc)) fail(`indicator ${id}`, `unknown place ${cc}`);
      if (!Number.isInteger(first) || first < 1900 || first + values.length > 2110) fail(`indicator ${id}`, `${cc} has the years ${first} + ${values.length}`);
      values.forEach((value, i) => { if (value !== null && (value < low || value > high)) fail(`indicator ${id}`, `${cc} has ${value}${meta.suf} in ${first + i}`); });
      if (cc !== 'WLD') most = Math.max(most, ...values.filter((value) => value !== null));
    }
    // The charts compare a country with the world only when the statistic is a share or an average. The world total of an amount would press every country against the axis.
    if (meta.style === 'f' && Math.max(...(v.WLD?.[1] ?? []).filter((value) => value !== null)) > most) fail(`indicator ${id}`, 'is an amount, so it needs the style "c"');
  }

  const world = (await json<{ places: Record<string, { view?: number[]; km2?: number }> }>(path.join(dir, 'world.json'))).places;
  const borders = new Map<string, number | null>(), minedShare = new Map<string, number>();
  let regions = 0, towns = 0, sites = 0, stations = 0, texts = 0;
  for (const cc of places) {
    const missing = ['geo', 'profile', 'places'].filter((kind) => !files.has(`${kind}/${cc}.json`));
    if (missing.length) { fail(cc, `no file in ${missing.join(', ')}`); continue; }
    const place = await json<PlaceFile>(path.join(dir, `places/${cc}.json`));
    const geo = await json<{ labels: number[][]; windows: number[][]; objects: { regions?: { geometries: Array<{ arcs?: unknown[]; properties: { i: number } }> } } }>(path.join(dir, `geo/${cc}.json`));
    const count = place.regions?.length ?? 0;
    const outlines = new Set((geo.objects.regions?.geometries ?? []).filter((g) => g.arcs?.length).map((g) => g.properties.i));
    if (!geo.windows?.length || geo.windows.some((w) => w.length !== 4)) fail(cc, 'no windows for the neighbours');
    // A place without regions still has the outline of the whole.
    if (outlines.size !== (count || 1) || [...outlines].some((i) => i < 0 || i >= (count || 1))) fail(cc, `${count} regions but ${outlines.size} outlines`);
    if (count && geo.labels.length !== count) fail(cc, `${count} regions but ${geo.labels.length} label points`);
    const view = world[cc]?.view;
    if (view?.length !== 4 || !(view[0] < view[2] && view[1] < view[3]) || !((world[cc]?.km2 ?? 0) > 0)) fail(cc, 'no view or no area in world.json');
    const inRange = (r: unknown) => r === undefined || r === null || (Number.isInteger(r) && (r as number) >= -1 && (r as number) < count);
    const onEarth = (lng: unknown, lat: unknown) => typeof lng === 'number' && typeof lat === 'number' && Math.abs(lng) <= 360 && Math.abs(lat) <= 90;
    for (const r of place.regions ?? []) {
      if (!r.n || !(r.km2 > 0) || !(r.km2 > (r.lakes ?? 0))) fail(cc, `region ${r.k} has no name or no land`);
      if (r.popYear !== undefined && (r.pop === undefined || r.popYear < 2015 || r.popYear > 2026)) fail(cc, `region ${r.k} has the population ${r.pop} of ${r.popYear}`);
      if (r.seat !== undefined && !place.towns?.[r.seat]) fail(cc, `region ${r.k} has an unknown seat`);
      for (const [key] of r.goods ?? []) if (!(String(key) in goods)) fail(cc, `region ${r.k} names the unknown product ${key}`);
    }
    if (Boolean(place.popFrom) !== (place.regions ?? []).some((r) => r.popYear)) fail(cc, `official figures for its regions from ${place.popFrom}`);
    // A lost region shows here. The official area can hold lakes, tidal flats or lagoons that no region has, and on small islands these weigh more.
    const profile = await json<ProfileFile>(path.join(dir, `profile/${cc}.json`));
    for (const what of checkFacts(profile, places)) fail(cc, what);
    for (const [other, km] of profile.facts.borders ?? []) borders.set(`${cc} ${other}`, km);
    for (const [, mineral, , , , share] of profile.minerals ?? []) minedShare.set(String(mineral), (minedShare.get(String(mineral)) ?? 0) + Number(share ?? 0));
    texts += Object.keys(profile.texts ?? {}).length;
    const official = profile.now.area?.[0];
    const share = (place.regions ?? []).reduce((sum, r) => sum + r.km2, 0) / (official ?? 1);
    if (count && official && (share < (official > 5000 ? 0.8 : 0.55) || share > (official > 5000 ? 1.1 : 1.4))) fail(cc, `the regions cover ${share.toFixed(2)} of the official area`);
    const dated = (people: unknown, year: unknown) => year === undefined || year === null || (Number(people) > 0 && Number(year) >= 2000 && Number(year) <= 2026);
    for (const t of place.towns ?? []) {
      if (!t[0] || !onEarth(t[1], t[2]) || !inRange(t[4])) fail(cc, `town ${JSON.stringify(t.slice(0, 5))}`);
      // Flag 4 marks an estimate and flag 8 a figure for the whole urban area. An estimate has no year, and the urban area holds more people than the city.
      if (!dated(t[3], t[14]) || !dated(t[15], t[16]) || (Number(t[5]) & 4 && t[14]) || (Number(t[5]) & 8 && !t[14]) || (t[15] && Number(t[15]) <= Number(t[3]))) fail(cc, `the population of ${t[0]}: ${JSON.stringify([t[3], t[5], ...t.slice(14)])}`);
    }
    for (const s of place.sites ?? []) {
      if (!s.n || (s.at && !onEarth(...s.at)) || !inRange(s.r) || s.g.some(([key]) => !(String(key) in goods))) fail(cc, `site ${s.n}`);
    }
    for (const p of place.power ?? []) if (!p[0] || !FUELS.has(String(p[1])) || !(Number(p[2]) > 0) || !onEarth(p[3], p[4]) || !inRange(p[5])) fail(cc, `power station ${JSON.stringify(p)}`);
    for (const [kind, share] of Object.entries(place.cover ?? {})) {
      const known = place.known?.[kind] ?? share;
      if (!Number.isInteger(share) || share < 0 || !Number.isInteger(known) || known < share) fail(cc, `share of the national capacity ${kind} ${share}, ${known}`);
    }
    for (const h of place.heritage ?? []) {
      if (!Number.isInteger(h[0]) || !h[1] || !(Number(h[2]) >= 1978) || ![0, 1, 2].includes(Number(h[3])) || (h[4] !== null && !onEarth(h[4], h[5])) || !inRange(h[6])) fail(cc, `World Heritage site ${JSON.stringify(h)}`);
    }
    for (const [kind, rows, at] of [['airport', place.airports, 2], ['port', place.ports, 1], ['peak', place.peaks, 2], ['disputed area', place.claims, 2]] as const) {
      for (const row of rows ?? []) if (!row[0] || !onEarth(row[at], row[at + 1])) fail(cc, `${kind} ${JSON.stringify(row)}`);
    }
    for (const r of place.relief ?? []) {
      for (const kind of ['relief', 'density', 'rain', 'warmth']) if (!files.has(`${kind}/${r.f}`)) fail(cc, `no image ${kind}/${r.f}`);
    }
    regions += count; towns += place.towns?.length ?? 0; sites += place.sites?.length ?? 0; stations += place.power?.length ?? 0;
  }
  for (const [pair, km] of borders) if (borders.get(pair.split(' ').reverse().join(' ')) !== km) fail(pair, 'the border has two lengths, or only one side has it');
  // More than 105% of the world means that the output of a country counts twice. Up to there it is rounding, or small producers that the world total leaves out.
  for (const [mineral, share] of minedShare) if (share > 105) fail(mineral, `all countries together produce ${share.toFixed(0)}% of the world output`);
  // The project uses nothing from the World Factbook of the CIA, also not from sites that repeat it.
  for (const name of files.keys()) if (/^(profile|text|places)\//.test(name) && /cia\.gov|factbook|index ?mundi|world population review|world ?atlas\b/i.test(await fs.readFile(path.join(dir, name), 'utf8'))) fail(name, 'names the CIA World Factbook or a site that repeats it');
  return { errors, summary: `${files.size} files, ${(bytes / 1e6).toFixed(0)} MB, ${Object.keys(indicators.table).length} statistics, ${texts} texts about countries, ${regions} regions, ${towns} towns, ${sites} sites, ${stations} power stations` };
}
