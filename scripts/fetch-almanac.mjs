// Refreshes the baked reference data. Run `bun run fetch:almanac`, review the diff, commit.
// The site itself never calls these services; it only reads the JSON written here.
//
//   IANA tz database   time zone of each capital            public domain
//   World Bank         population, area, life expectancy…   CC BY 4.0
//   Wikidata           article titles, World Heritage sites CC0
//   Nager.Date         public holidays                      MIT
//   Passport Index     visa requirements                    MIT (ilyankou/passport-index-dataset)
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { feature } from 'topojson-client';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const data = path.join(root, 'src', 'data');
const headers = { 'User-Agent': 'atlas-data-fetch/1.0', Accept: 'application/json' };

async function get(url, type = 'json') {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, { headers });
    if (response.ok) return response[type]();
    if (attempt === 3) throw new Error(`${response.status} ${url}`);
    // Wikidata asks a rate-limited client to wait two minutes.
    await new Promise(resolve => setTimeout(resolve, response.status === 429 ? 125000 : 1500 * attempt));
  }
}

const regions = ['africa', 'americas', 'asia', 'europe', 'oceania', 'territories'];
const countries = (await Promise.all(regions.map(async name =>
  JSON.parse(await fs.readFile(path.join(data, 'regions', `${name}.json`), 'utf8'))))).flat();
const codes = new Set(countries.map(country => country.iso2));
const almanac = Object.fromEntries(countries.map(country => [country.iso2, {}]));
const gaps = {};
const miss = (kind, code) => (gaps[kind] ??= []).push(code);

// --- Time zones. Countries with several zones use the zone of the capital.
const capitalZone = {
  AQ: 'Antarctica/McMurdo', AR: 'America/Argentina/Buenos_Aires', AU: 'Australia/Sydney',
  BR: 'America/Sao_Paulo', CA: 'America/Toronto', CD: 'Africa/Kinshasa', CL: 'America/Santiago',
  CN: 'Asia/Shanghai', CY: 'Asia/Nicosia', DE: 'Europe/Berlin', EC: 'America/Guayaquil',
  ES: 'Europe/Madrid', FM: 'Pacific/Pohnpei', GL: 'America/Nuuk', ID: 'Asia/Jakarta',
  KI: 'Pacific/Tarawa', KZ: 'Asia/Almaty', MH: 'Pacific/Majuro', MN: 'Asia/Ulaanbaatar',
  MX: 'America/Mexico_City', MY: 'Asia/Kuala_Lumpur', NZ: 'Pacific/Auckland', PF: 'Pacific/Tahiti',
  PG: 'Pacific/Port_Moresby', PS: 'Asia/Hebron', PT: 'Europe/Lisbon', RU: 'Europe/Moscow',
  UA: 'Europe/Kyiv', UM: 'Pacific/Wake', US: 'America/New_York', UZ: 'Asia/Tashkent',
  // Not listed in zone.tab.
  XK: 'Europe/Belgrade', BV: 'Europe/Oslo', HM: 'Indian/Kerguelen',
};
const zones = {};
for (const line of (await get('https://data.iana.org/time-zones/tzdb/zone.tab', 'text')).split('\n')) {
  if (line.startsWith('#') || !line.trim()) continue;
  const [code, , zone] = line.split('\t');
  (zones[code] ??= []).push(zone);
}
for (const code of codes) {
  const tz = capitalZone[code] ?? (zones[code]?.length === 1 ? zones[code][0] : undefined);
  if (!tz) { miss('tz', code); continue; }
  new Intl.DateTimeFormat('en', { timeZone: tz }); // Throws on a zone this runtime does not know.
  almanac[code].tz = tz;
}

// --- World Bank: the most recent value of each indicator.
const indicators = {
  pop: 'SP.POP.TOTL', area: 'AG.SRF.TOTL.K2', life: 'SP.DYN.LE00.IN',
  online: 'IT.NET.USER.ZS', urban: 'SP.URB.TOTL.IN.ZS',
};
for (const [key, id] of Object.entries(indicators)) {
  const [, rows] = await get(`https://api.worldbank.org/v2/country/all/indicator/${id}?format=json&mrnev=1&per_page=400`);
  for (const row of rows) {
    if (!codes.has(row.country.id) || row.value == null) continue;
    almanac[row.country.id][key] = key === 'pop' || key === 'area' ? Math.round(row.value) : Math.round(row.value * 10) / 10;
    if (key === 'pop') almanac[row.country.id].year = Number(row.date);
  }
}

// Where the World Bank has no area, measure the bundled Natural Earth outline.
const topo = JSON.parse(await fs.readFile(path.join(root, 'public', 'data', 'world-50m.topo.json'), 'utf8'));
const rad = Math.PI / 180;
function ringArea(ring) {
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[i + 1];
    let dx = x2 - x1;
    if (dx > 180) dx -= 360; else if (dx < -180) dx += 360;
    sum += dx * rad * (2 + Math.sin(y1 * rad) + Math.sin(y2 * rad));
  }
  return Math.abs(sum) * 6371.0088 ** 2 / 2;
}
for (const { properties, geometry } of feature(topo, topo.objects.countries).features) {
  const entry = almanac[properties.iso2?.toUpperCase()];
  if (!entry || entry.area || properties.iso2 === 'AQ') continue;
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  const area = polygons.reduce((total, [outer, ...holes]) =>
    total + ringArea(outer) - holes.reduce((sum, hole) => sum + ringArea(hole), 0), 0);
  if (area >= 1) entry.area = Math.round(area);
}
almanac.AQ.area ??= 14200000;
for (const code of codes) {
  if (!almanac[code].pop) miss('pop', code);
  if (!almanac[code].area) miss('area', code);
}

// --- Wikidata: English Wikipedia and Wikivoyage titles, and World Heritage sites.
async function sparql(query) {
  const result = await get('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(query));
  return result.results.bindings.map(row => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, v.value])));
}
const title = url => decodeURIComponent(url.split('/wiki/')[1]).replaceAll('_', ' ');
const names = Object.fromEntries(countries.map(country => [country.iso2, country.name]));
const articles = await sparql(`SELECT ?iso ?wiki ?voyage WHERE {
  ?c wdt:P297 ?iso.
  OPTIONAL { ?wiki schema:about ?c; schema:isPartOf <https://en.wikipedia.org/>. }
  OPTIONAL { ?voyage schema:about ?c; schema:isPartOf <https://en.wikivoyage.org/>. } }`);
for (const key of ['wiki', 'voyage']) {
  const found = {};
  for (const row of articles) if (codes.has(row.iso) && row[key]) (found[row.iso] ??= []).push(title(row[key]));
  for (const code of codes) {
    // Two items can share a code (a kingdom and its main country). Prefer our own name.
    const options = found[code] ?? [];
    const pick = options.find(option => option === names[code]) ?? options.sort((a, b) => a.length - b.length)[0];
    if (pick) almanac[code][key] = pick; else miss(key, code);
  }
}
// The fixed join order keeps this query inside the time limit of the service.
const sites = await sparql(`SELECT ?id ?name ?iso ?coord WHERE {
  hint:Query hint:optimizer "None".
  ?site wdt:P757 ?id. ?site wdt:P17 ?c. ?c wdt:P297 ?iso. ?site wdt:P625 ?coord.
  ?site rdfs:label ?name. FILTER(LANG(?name) = "en") }`);
const seen = new Set();
for (const { id, name, iso, coord } of sites.sort((a, b) => a.id.localeCompare(b.id) || a.iso.localeCompare(b.iso))) {
  // Serial sites list each part as "1234-005". Keep one pin for the whole site.
  const [lng, lat] = coord.match(/-?[\d.]+/g).map(Number);
  if (!/^\d+$/.test(id) || !codes.has(iso) || seen.has(id + iso)) continue;
  seen.add(id + iso);
  (almanac[iso].sites ??= []).push([Number(id), name, Math.round(lat * 100) / 100, Math.round(lng * 100) / 100]);
}

// --- Nager.Date: nationwide public holidays for this year and the next.
const thisYear = new Date().getUTCFullYear();
const holidays = {};
for (const { countryCode } of await get('https://date.nager.at/api/v3/AvailableCountries')) {
  if (!codes.has(countryCode)) continue;
  const days = {};
  for (const year of [thisYear, thisYear + 1]) {
    for (const day of await get(`https://date.nager.at/api/v3/PublicHolidays/${year}/${countryCode}`)) {
      if (day.global && day.types.includes('Public')) days[day.date] ??= day.name;
    }
  }
  if (Object.keys(days).length) holidays[countryCode] = days;
}

// --- Passport Index: where each passport can go without arranging a visa first.
const visas = {};
const csv = await get('https://raw.githubusercontent.com/ilyankou/passport-index-dataset/master/passport-index-tidy-iso2.csv', 'text');
for (const line of csv.trim().split('\n').slice(1)) {
  const [passport, destination, rule] = line.trim().split(',');
  if (!codes.has(passport) || !codes.has(destination)) continue;
  const entry = (visas[passport] ??= ['', '']);
  if (rule === 'visa free' || Number(rule) > 0) entry[0] += destination;
  else if (rule === 'visa on arrival' || rule === 'eta' || rule === 'e-visa') entry[1] += destination;
}

const fetched = new Date().toISOString().slice(0, 10);
const write = (name, value) => fs.writeFile(path.join(data, name), JSON.stringify(value) + '\n');
await write('almanac.json', almanac);
await write('holidays.json', holidays);
await write('visas.json', { fetched, passports: visas });
console.log(`Wrote almanac for ${codes.size} places, holidays for ${Object.keys(holidays).length}, ` +
  `visa rules for ${Object.keys(visas).length} passports, ${seen.size} heritage sites.`);
for (const [kind, list] of Object.entries(gaps)) console.log(`No ${kind}: ${list.sort().join(' ')}`);
