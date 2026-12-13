// Writes src/data/places.json: the short entry for each place that the first page load needs.
// The full pages stay in src/data/regions/ and load on demand. Run after you edit a region file.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const data = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data');
const read = async file => JSON.parse(await fs.readFile(path.join(data, file), 'utf8'));
const keep = ['iso2', 'name', 'nativeName', 'flag', 'region', 'subregion', 'capital', 'sovereignty',
  'lat', 'lng', 'zoomAltitude', 'isMicrostate', 'officialLanguages', 'neighbors'];

export async function buildPlaces() {
  const aliases = await read('aliases.json');
  // Small places have no shape in the bundled map. The globe shows them as a dot.
  const map = await read('../../public/data/world-50m.topo.json');
  const drawn = new Set(map.objects.countries.geometries.map(shape => shape.properties.iso2?.toUpperCase()));
  const places = new Map();
  // The first file that names a code wins, in this order.
  for (const file of ['europe', 'americas', 'asia', 'oceania', 'africa', 'territories']) {
    for (const entry of await read(`regions/${file}.json`)) {
      const iso2 = entry.iso2.toUpperCase();
      if (places.has(iso2)) continue;
      const { native, transliteration, english } = entry.phrases[0];
      places.set(iso2, {
        ...Object.fromEntries(keep.filter(key => entry[key] !== undefined).map(key => [key, entry[key]])),
        iso2, hello: { native, transliteration, english }, file,
        ...(aliases[iso2] && { aliases: aliases[iso2] }),
        ...(!drawn.has(iso2) && { noOutline: true }),
      });
    }
  }
  const unknown = Object.keys(aliases).filter(code => !places.has(code));
  if (unknown.length) throw new Error(`aliases.json names unknown codes: ${unknown.join(' ')}`);
  return JSON.stringify([...places.values()].sort((a, b) => a.name.localeCompare(b.name, 'en'))) + '\n';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await fs.writeFile(path.join(data, 'places.json'), await buildPlaces());
}
