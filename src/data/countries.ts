import type { CountryDossier, Place } from '../types/country';
import places from './places.json';

/** Every place, sorted by name. */
export const ALL_COUNTRIES = places as Place[];
export const COUNTRY_BY_ISO2 = new Map(ALL_COUNTRIES.map(place => [place.iso2, place]));

const regionFiles = import.meta.glob<Omit<CountryDossier, 'file'>[]>('./regions/*.json', { import: 'default' });
const dossiers = new Map<string, CountryDossier>();
const loading = new Map<string, Promise<void>>();

/** Loads the region file that holds the full page of a place. */
export function loadDossier(place: Place): Promise<CountryDossier> {
  let pending = loading.get(place.file);
  if (!pending) {
    const started = regionFiles[`./regions/${place.file}.json`]().then(entries => {
      for (const entry of entries) if (COUNTRY_BY_ISO2.get(entry.iso2)?.file === place.file) dossiers.set(entry.iso2, { ...COUNTRY_BY_ISO2.get(entry.iso2)!, ...entry });
    });
    // A failed download must not block a later attempt.
    started.catch(() => loading.delete(place.file));
    loading.set(place.file, pending = started);
  }
  return pending.then(() => dossiers.get(place.iso2)!);
}

/** The full page, if its region file has loaded. */
export function peekDossier(place: Place) {
  return dossiers.get(place.iso2);
}

export function getCountryByIso2(iso2: string | null | undefined): Place | undefined {
  if (!iso2) return undefined;
  return COUNTRY_BY_ISO2.get(iso2.toUpperCase());
}

export function isTerritory(country: Place): boolean {
  return country.sovereignty.toLowerCase() !== 'sovereign state';
}

export function getNearbyCountries(country: Place, limit = 5): Place[] {
  if (country.neighbors && country.neighbors.length > 0) {
    const resolved = country.neighbors
      .map((code) => getCountryByIso2(code))
      .filter((c): c is Place => Boolean(c && c.iso2 !== country.iso2));
    if (resolved.length > 0) return resolved.slice(0, limit);
  }

  // Fallback: closest by great-circle distance
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dist = (a: Place, b: Place) => {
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
