import type { CountryDossier, RegionFilter } from '../types/country';
import africaData from './regions/africa.json';
import americasData from './regions/americas.json';
import asiaData from './regions/asia.json';
import europeData from './regions/europe.json';
import oceaniaData from './regions/oceania.json';
import territoriesData from './regions/territories.json';

const rawAll: CountryDossier[] = [
  ...(europeData as CountryDossier[]),
  ...(americasData as CountryDossier[]),
  ...(asiaData as CountryDossier[]),
  ...(oceaniaData as CountryDossier[]),
  ...(africaData as CountryDossier[]),
  ...(territoriesData as CountryDossier[]),
];

// Deduplicate by ISO2 (first entry wins) and sort alphabetically by name
const dedupedMap = new Map<string, CountryDossier>();
for (const entry of rawAll) {
  const code = entry.iso2.toUpperCase();
  if (!dedupedMap.has(code)) {
    dedupedMap.set(code, { ...entry, iso2: code });
  }
}

export const COUNTRY_BY_ISO2: Map<string, CountryDossier> = dedupedMap;

export const ALL_COUNTRIES: CountryDossier[] = Array.from(dedupedMap.values()).sort(
  (a, b) => a.name.localeCompare(b.name)
);

export function getCountryByIso2(iso2: string | null | undefined): CountryDossier | undefined {
  if (!iso2) return undefined;
  return COUNTRY_BY_ISO2.get(iso2.toUpperCase());
}

export function isTerritory(country: CountryDossier): boolean {
  return country.sovereignty.toLowerCase() !== 'sovereign state';
}

export function filterCountries(
  query: string,
  regionFilter: RegionFilter
): CountryDossier[] {
  const q = query.trim().toLowerCase();

  return ALL_COUNTRIES.filter((c) => {
    if (regionFilter === 'Territories') {
      if (!isTerritory(c)) return false;
    } else if (regionFilter !== 'All') {
      if (c.region !== regionFilter) return false;
    }

    if (!q) return true;

    return (
      c.name.toLowerCase().includes(q) ||
      c.nativeName.toLowerCase().includes(q) ||
      c.iso2.toLowerCase() === q ||
      c.capital.toLowerCase().includes(q) ||
      c.subregion.toLowerCase().includes(q) ||
      c.officialLanguages.some((lang) => lang.toLowerCase().includes(q))
    );
  });
}

export function getRandomCountry(
  exploredIso2s: Set<string>,
  currentIso2?: string | null
): CountryDossier | undefined {
  if (ALL_COUNTRIES.length === 0) return undefined;
  const unvisited = ALL_COUNTRIES.filter(
    (c) => !exploredIso2s.has(c.iso2) && c.iso2 !== currentIso2
  );
  const pool =
    unvisited.length > 0
      ? unvisited
      : ALL_COUNTRIES.filter((c) => c.iso2 !== currentIso2);
  if (pool.length === 0) return ALL_COUNTRIES[0];
  return pool[Math.floor(Math.random() * pool.length)];
}

export function getNearbyCountries(country: CountryDossier, limit = 5): CountryDossier[] {
  if (country.neighbors && country.neighbors.length > 0) {
    const resolved = country.neighbors
      .map((code) => getCountryByIso2(code))
      .filter((c): c is CountryDossier => Boolean(c && c.iso2 !== country.iso2));
    if (resolved.length > 0) return resolved.slice(0, limit);
  }

  // Fallback: closest by great-circle distance
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dist = (a: CountryDossier, b: CountryDossier) => {
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const sinLat = Math.sin(dLat / 2);
    const sinLng = Math.sin(dLng / 2);
    const h =
      sinLat * sinLat +
      Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
    return 2 * Math.asin(Math.min(1, Math.sqrt(h)));
  };

  return ALL_COUNTRIES.filter((c) => c.iso2 !== country.iso2)
    .sort((a, b) => dist(country, a) - dist(country, b))
    .slice(0, limit);
}
