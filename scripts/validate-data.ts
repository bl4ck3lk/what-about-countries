import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { FeatureCollection, Geometry } from 'geojson';
import type { CountryDossier, PhraseType, Region } from '../src/types/country.ts';
import { validateAtlas } from './validate-atlas.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const REGIONS_DIR = path.join(ROOT_DIR, 'src', 'data', 'regions');
const TOPO_PATH = path.join(ROOT_DIR, 'public', 'data', 'world-50m.topo.json');

const REGION_FILES = [
  'africa.json',
  'americas.json',
  'asia.json',
  'europe.json',
  'oceania.json',
  'territories.json',
] as const;

const VALID_REGIONS = new Set<Region>([
  'Africa',
  'Americas',
  'Asia',
  'Europe',
  'Oceania',
  'Antarctica',
]);

const VALID_PHRASE_TYPES = new Set<PhraseType>(['greeting', 'funny', 'icebreaker']);

const ISO2_REGEX = /^[A-Z]{2}$/;

function isNonEmptyString(val: unknown): val is string {
  return typeof val === 'string' && val.trim().length > 0;
}

function isFiniteNumberInRange(val: unknown, min: number, max: number): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= min && val <= max;
}

function validateMediaPick(
  pick: unknown,
  label: string,
  prefix: string,
  errors: string[]
): void {
  if (!pick || typeof pick !== 'object') {
    errors.push(`${prefix}: culture.${label} must be an object`);
    return;
  }
  const p = pick as Record<string, unknown>;
  if (!isNonEmptyString(p.title)) {
    errors.push(`${prefix}: culture.${label}.title must be a non-empty string`);
  }
  if (!isNonEmptyString(p.creator)) {
    errors.push(`${prefix}: culture.${label}.creator must be a non-empty string`);
  }
  if (typeof p.year !== 'number' || !Number.isFinite(p.year)) {
    errors.push(`${prefix}: culture.${label}.year must be a finite number (got ${JSON.stringify(p.year)})`);
  }
  if (!isNonEmptyString(p.note)) {
    errors.push(`${prefix}: culture.${label}.note must be a non-empty string`);
  }
}

function validateEntry(
  raw: unknown,
  fileName: string,
  index: number,
  errors: string[]
): CountryDossier | null {
  if (!raw || typeof raw !== 'object') {
    errors.push(`${fileName}[${index}]: entry must be an object`);
    return null;
  }

  const entry = raw as Record<string, unknown>;
  const iso2Label = typeof entry.iso2 === 'string' ? entry.iso2 : `#${index}`;
  const prefix = `${fileName}[${index}] (${iso2Label})`;

  if (typeof entry.iso2 !== 'string' || !ISO2_REGEX.test(entry.iso2)) {
    errors.push(`${prefix}: invalid iso2 ${JSON.stringify(entry.iso2)} (must be 2 uppercase letters)`);
  }

  if (!isNonEmptyString(entry.name)) {
    errors.push(`${prefix}: name must be a non-empty string`);
  }
  if (!isNonEmptyString(entry.nativeName)) {
    errors.push(`${prefix}: nativeName must be a non-empty string`);
  }
  if (!isNonEmptyString(entry.flag)) {
    errors.push(`${prefix}: flag must be a non-empty string`);
  }
  if (!VALID_REGIONS.has(entry.region as Region)) {
    errors.push(`${prefix}: invalid region ${JSON.stringify(entry.region)}`);
  }
  if (!isNonEmptyString(entry.subregion)) {
    errors.push(`${prefix}: subregion must be a non-empty string`);
  }
  if (!isNonEmptyString(entry.capital)) {
    errors.push(`${prefix}: capital must be a non-empty string`);
  }
  if (!isNonEmptyString(entry.sovereignty)) {
    errors.push(`${prefix}: sovereignty must be a non-empty string`);
  }

  if (!isFiniteNumberInRange(entry.lat, -90, 90)) {
    errors.push(`${prefix}: lat must be a number in [-90, 90] (got ${JSON.stringify(entry.lat)})`);
  }
  if (!isFiniteNumberInRange(entry.lng, -180, 180)) {
    errors.push(`${prefix}: lng must be a number in [-180, 180] (got ${JSON.stringify(entry.lng)})`);
  }
  if (!isFiniteNumberInRange(entry.zoomAltitude, 0.3, 3.0)) {
    errors.push(
      `${prefix}: zoomAltitude must be a number in [0.3, 3.0] (got ${JSON.stringify(entry.zoomAltitude)})`
    );
  }

  if (!Array.isArray(entry.officialLanguages) || entry.officialLanguages.length === 0) {
    errors.push(`${prefix}: officialLanguages must be a non-empty array`);
  } else {
    entry.officialLanguages.forEach((lang, li) => {
      if (!isNonEmptyString(lang)) {
        errors.push(`${prefix}: officialLanguages[${li}] must be a non-empty string`);
      }
    });
  }

  if (!Array.isArray(entry.phrases) || entry.phrases.length < 2) {
    errors.push(
      `${prefix}: phrases must contain at least 2 entries (got ${Array.isArray(entry.phrases) ? entry.phrases.length : typeof entry.phrases})`
    );
  } else {
    entry.phrases.forEach((ph, pi) => {
      if (!ph || typeof ph !== 'object') {
        errors.push(`${prefix}: phrases[${pi}] must be an object`);
        return;
      }
      const p = ph as Record<string, unknown>;
      if (!isNonEmptyString(p.native)) {
        errors.push(`${prefix}: phrases[${pi}].native must be a non-empty string`);
      }
      if (!isNonEmptyString(p.transliteration)) {
        errors.push(`${prefix}: phrases[${pi}].transliteration must be a non-empty string`);
      }
      if (!isNonEmptyString(p.english)) {
        errors.push(`${prefix}: phrases[${pi}].english must be a non-empty string`);
      }
      if (!isNonEmptyString(p.context)) {
        errors.push(`${prefix}: phrases[${pi}].context must be a non-empty string`);
      }
      if (!VALID_PHRASE_TYPES.has(p.type as PhraseType)) {
        errors.push(`${prefix}: phrases[${pi}].type invalid (${JSON.stringify(p.type)})`);
      }
    });
  }

  if (!isNonEmptyString(entry.curiousFact)) {
    errors.push(`${prefix}: curiousFact must be a non-empty string`);
  }
  if (!isNonEmptyString(entry.insiderKnowledge)) {
    errors.push(`${prefix}: insiderKnowledge must be a non-empty string`);
  }

  if (!entry.culture || typeof entry.culture !== 'object') {
    errors.push(`${prefix}: culture must be an object`);
  } else {
    const culture = entry.culture as Record<string, unknown>;
    validateMediaPick(culture.movie, 'movie', prefix, errors);
    validateMediaPick(culture.book, 'book', prefix, errors);
    validateMediaPick(culture.song, 'song', prefix, errors);
  }

  return entry as unknown as CountryDossier;
}

async function main() {
  const errors: string[] = [];
  const seenIso2 = new Map<string, string>();
  const allEntries: CountryDossier[] = [];
  const countsByFile: Record<string, number> = {};

  for (const fileName of REGION_FILES) {
    const filePath = path.join(REGIONS_DIR, fileName);
    let parsed: unknown;
    try {
      const content = await fs.readFile(filePath, 'utf8');
      parsed = JSON.parse(content);
    } catch (err) {
      errors.push(`${fileName}: failed to read/parse JSON: ${(err as Error).message}`);
      continue;
    }

    if (!Array.isArray(parsed)) {
      errors.push(`${fileName}: root value must be an array`);
      continue;
    }

    countsByFile[fileName] = parsed.length;

    parsed.forEach((raw, idx) => {
      const validated = validateEntry(raw, fileName, idx, errors);
      if (validated && typeof validated.iso2 === 'string') {
        const code = validated.iso2;
        const prev = seenIso2.get(code);
        if (prev) {
          errors.push(`Duplicate iso2 "${code}" found in ${fileName}[${idx}] (first seen in ${prev})`);
        } else {
          seenIso2.set(code, `${fileName}[${idx}]`);
          allEntries.push(validated);
        }
      }
    });
  }

  // Reconcile TopoJSON polygons against combined dataset
  let topoPolygonCount = 0;
  const topoIso2s = new Set<string>();
  const missingFromDossiers: Array<{ iso2: string; name: string }> = [];

  try {
    const topoRaw = await fs.readFile(TOPO_PATH, 'utf8');
    const topo = JSON.parse(topoRaw) as Topology<{ countries: GeometryCollection<{ iso2?: string; name?: string }> }>;
    const fc = feature(topo, topo.objects.countries) as FeatureCollection<
      Geometry,
      { iso2?: string; name?: string }
    >;

    topoPolygonCount = fc.features.length;

    for (let i = 0; i < fc.features.length; i++) {
      const feat = fc.features[i];
      const iso2 = feat.properties?.iso2;
      const name = feat.properties?.name ?? 'Unknown';
      if (typeof iso2 !== 'string' || !ISO2_REGEX.test(iso2)) {
        errors.push(`TopoJSON feature[${i}] (${name}): invalid properties.iso2 ${JSON.stringify(iso2)}`);
        continue;
      }
      topoIso2s.add(iso2);
      if (!seenIso2.has(iso2)) {
        missingFromDossiers.push({ iso2, name });
      }
    }

    if (missingFromDossiers.length > 0) {
      const uniqueMissing = new Map<string, string[]>();
      for (const item of missingFromDossiers) {
        const list = uniqueMissing.get(item.iso2) ?? [];
        list.push(item.name);
        uniqueMissing.set(item.iso2, list);
      }
      for (const [iso2, names] of uniqueMissing.entries()) {
        errors.push(
          `TopoJSON iso2 "${iso2}" (${names.join(', ')}) is missing from regional dossier JSON files`
        );
      }
    }
  } catch (err) {
    errors.push(`Failed to load/validate TopoJSON at ${TOPO_PATH}: ${(err as Error).message}`);
  }

  const atlas = await validateAtlas(ROOT_DIR);
  errors.push(...atlas.errors);

  const pinpointOnly = allEntries.filter((e) => !topoIso2s.has(e.iso2));
  const microstateFlagged = allEntries.filter((e) => e.isMicrostate);

  console.log('=== What About Countries? Data Validation Summary ===');
  for (const fileName of REGION_FILES) {
    console.log(`  ${fileName.padEnd(18)} ${countsByFile[fileName] ?? 0} entries`);
  }
  console.log(`  Total unique dossiers:         ${allEntries.length}`);
  console.log(`  TopoJSON polygons (features):  ${topoPolygonCount}`);
  console.log(`  TopoJSON unique ISO2 codes:    ${topoIso2s.size}`);
  console.log(`  Pinpoint-only dossiers (no 50m polygon): ${pinpointOnly.length}`);
  console.log(`  Dossiers flagged isMicrostate: ${microstateFlagged.length}`);

  console.log(`  Atlas: ${atlas.summary}`);

  if (pinpointOnly.length > 0) {
    console.log(
      `  Pinpoint-only ISO2s: ${pinpointOnly
        .map((e) => `${e.iso2}(${e.name})`)
        .join(', ')}`
    );
  }

  if (errors.length > 0) {
    console.error(`\n❌ Validation FAILED with ${errors.length} error(s):`);
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  console.log('\n✅ All data integrity and TopoJSON reconciliation checks PASSED!');
}

main().catch((err) => {
  console.error('Unexpected error during validation:', err);
  process.exit(1);
});
