import type { Place } from '../types/country';

// Windows has no flag emoji, so the interface draws SVG flags (flag-icons, MIT).
const files = import.meta.glob<string>('/node_modules/flag-icons/flags/4x3/*.svg', {
  eager: true, query: '?url', import: 'default',
});

export function flagUrl(iso2: string) {
  return files[`/node_modules/flag-icons/flags/4x3/${iso2.toLowerCase()}.svg`];
}

export function Flag({ place }: { place: Pick<Place, 'iso2'> }) {
  const src = flagUrl(place.iso2);
  return src ? <img className="flag" src={src} alt="" loading="lazy" decoding="async" /> : null;
}
