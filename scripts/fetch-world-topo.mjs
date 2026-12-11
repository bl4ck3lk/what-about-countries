import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { topology } from 'topojson-server';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_PATH = path.join(ROOT_DIR, 'public', 'data', 'world-50m.topo.json');

const NE_50M_URL =
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson';

/**
 * Fallback ISO 3166-1 alpha-2 mapping for Natural Earth 50m features
 * where ISO_A2 and ISO_A2_EH are '-99' or missing.
 */
const FALLBACK_ISO2_BY_NAME = {
  'France': 'FR',
  'Norway': 'NO',
  'Kosovo': 'XK',
  'Somaliland': 'SO',
  'N. Cyprus': 'CY',
  'Northern Cyprus': 'CY',
  'Cyprus No Mans Area': 'CY',
  'Cyprus U.N. Buffer Zone': 'CY',
  'Akrotiri': 'CY',
  'Dhekelia': 'CY',
  'Indian Ocean Ter.': 'IO',
  'Indian Ocean Territories': 'IO',
  'Br. Indian Ocean Ter.': 'IO',
  'British Indian Ocean Territory': 'IO',
  'Ashmore and Cartier Is.': 'AU',
  'Ashmore and Cartier Islands': 'AU',
  'Coral Sea Is.': 'AU',
  'Coral Sea Islands': 'AU',
  'Siachen Glacier': 'IN',
  'Baikonur': 'KZ',
  'Bir Tawil': 'EG',
  'W. Sahara': 'EH',
  'Western Sahara': 'EH',
  'Taiwan': 'TW',
  'Palestine': 'PS',
  'West Bank': 'PS',
  'Gaza': 'PS',
  'Antarctica': 'AQ',
  'Falkland Is.': 'FK',
  'Falkland Islands': 'FK',
  'S. Geo. and the Is.': 'GS',
  'South Georgia and the Islands': 'GS',
  'Fr. S. Antarctic Lands': 'TF',
  'French Southern and Antarctic Lands': 'TF',
  'Heard I. and McDonald Is.': 'HM',
  'Scarborough Reef': 'PH',
  'Spratly Is.': 'PH',
  'Clipperton I.': 'FR',
  'USNB Guantanamo Bay': 'CU',
  'Brazilian Island': 'BR',
  'Bajo Nuevo Bank (Petrel Is.)': 'CO',
  'Serranilla Bank': 'CO',
  'Dhekelia Sovereign Base Area': 'CY',
  'Akrotiri Sovereign Base Area': 'CY',
};

function isValidIso2(code) {
  return typeof code === 'string' && /^[A-Z]{2}$/.test(code.trim());
}

function resolveIso2(props) {
  const isoA2 = typeof props.ISO_A2 === 'string' ? props.ISO_A2.trim().toUpperCase() : '';
  if (isoA2 && isoA2 !== '-99' && isValidIso2(isoA2)) {
    return isoA2;
  }

  const isoA2Eh = typeof props.ISO_A2_EH === 'string' ? props.ISO_A2_EH.trim().toUpperCase() : '';
  if (isoA2Eh && isoA2Eh !== '-99' && isValidIso2(isoA2Eh)) {
    return isoA2Eh;
  }

  const nameCandidates = [props.ADMIN, props.NAME, props.NAME_LONG, props.SOVEREIGNT];
  for (const candidate of nameCandidates) {
    if (typeof candidate === 'string' && FALLBACK_ISO2_BY_NAME[candidate]) {
      return FALLBACK_ISO2_BY_NAME[candidate];
    }
  }

  const wbA2 = typeof props.WB_A2 === 'string' ? props.WB_A2.trim().toUpperCase() : '';
  if (wbA2 && wbA2 !== '-99' && isValidIso2(wbA2)) {
    return wbA2;
  }

  return null;
}

async function main() {
  console.log(`Fetching Natural Earth 50m Admin-0 Countries from:\n  ${NE_50M_URL}`);
  const res = await fetch(NE_50M_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Natural Earth 50m GeoJSON: HTTP ${res.status} ${res.statusText}`);
  }

  const rawGeojson = await res.json();
  if (!rawGeojson || !Array.isArray(rawGeojson.features)) {
    throw new Error('Invalid GeoJSON: missing features array');
  }

  const unresolved = [];
  const cleanedFeatures = [];
  const uniqueIso2s = new Set();

  for (const feature of rawGeojson.features) {
    const props = feature.properties ?? {};
    const iso2 = resolveIso2(props);
    const name = props.NAME || props.ADMIN || props.SOVEREIGNT || 'Unknown';

    if (!iso2) {
      unresolved.push({
        NAME: props.NAME,
        ADMIN: props.ADMIN,
        SOVEREIGNT: props.SOVEREIGNT,
        ISO_A2: props.ISO_A2,
        ISO_A2_EH: props.ISO_A2_EH,
        WB_A2: props.WB_A2,
      });
      continue;
    }

    uniqueIso2s.add(iso2);
    cleanedFeatures.push({
      type: 'Feature',
      id: iso2,
      properties: {
        iso2,
        name,
      },
      geometry: feature.geometry,
    });
  }

  if (unresolved.length > 0) {
    console.warn(`WARNING: ${unresolved.length} unresolved features skipped:`);
    for (const item of unresolved) {
      console.warn('  ', JSON.stringify(item));
    }
  }

  const cleanedGeojson = {
    type: 'FeatureCollection',
    features: cleanedFeatures,
  };

  console.log('Quantizing and converting to TopoJSON (q=1e4)...');
  const topo = topology({ countries: cleanedGeojson }, 1e4);

  await fs.mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  const serialized = JSON.stringify(topo);
  await fs.writeFile(OUTPUT_PATH, serialized, 'utf8');

  const sizeKb = (Buffer.byteLength(serialized, 'utf8') / 1024).toFixed(1);
  console.log(`Wrote ${OUTPUT_PATH} (${sizeKb} KB)`);
  console.log(`Total polygons/features: ${cleanedFeatures.length}`);
  console.log(`Unique ISO2 codes: ${uniqueIso2s.size}`);
  console.log(
    `Spot-check key ISO2s: FR=${uniqueIso2s.has('FR')}, NO=${uniqueIso2s.has('NO')}, XK=${uniqueIso2s.has('XK')}, SO=${uniqueIso2s.has('SO')}, CY=${uniqueIso2s.has('CY')}, IO=${uniqueIso2s.has('IO')}, AU=${uniqueIso2s.has('AU')}, IN=${uniqueIso2s.has('IN')}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
