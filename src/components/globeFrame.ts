import type { CountryDossier } from '../types/country';

export type SheetPosition = 'collapsed' | 'half' | 'expanded';

export const DEFAULT_POV = { lat: 20, lng: 10, altitude: 2.35 };
export const MAX_ALTITUDE = 8;

// Project a sphere at a 50° vertical field of view.
function fitAltitude(height: number, diameter: number) {
  const distance = height / (Math.max(160, diameter) * Math.tan(25 * Math.PI / 180));
  return Math.min(MAX_ALTITUDE, Math.hypot(1, distance) - 1);
}

export function frame(
  width: number, height: number,
  selected: CountryDossier | null,
  preview: CountryDossier | null,
  sheet: SheetPosition,
  panelLeft: number, travelling: boolean
) {
  const desktop = width >= 1100;
  if (selected && width >= 760) {
    // Center the whole Earth beside the panel, below search and above the map controls.
    const top = desktop ? 196 : 128;
    const bottom = travelling ? 176 : 88;
    const diameter = Math.min(panelLeft * .76, (height - top - bottom) * .9);
    const offset: [number, number] = [(panelLeft - width) / 2, (top - bottom) / 2];
    return { offset, pov: { lat: selected.lat, lng: selected.lng, altitude: fitAltitude(height, diameter) } };
  }

  const left = desktop ? 310 : 0;
  const right = desktop && preview ? 348 : 0;
  const top = selected ? 76 : desktop ? 64 : 124;
  const bottom = selected ? height * { collapsed: .23, half: .49, expanded: .9 }[sheet]
    : desktop ? 64 : 182;
  const w = width - right - left;
  const h = Math.max(0, height - top - bottom);
  const offset: [number, number] = [(left - right) / 2, (top - bottom) / 2];
  const worldAltitude = fitAltitude(height, Math.min(w * (desktop ? 1.06 : .94), h * .96));
  // With no open panel or postcard, change only the zoom to keep the current direction.
  const pov = selected ? {
    lat: selected.lat,
    lng: selected.lng,
    altitude: Math.min(worldAltitude, selected.zoomAltitude * Math.max(.85, height / (1.54 * Math.min(w, h || 1)))),
  } : preview ? {
    lat: Math.max(-80, Math.min(80, preview.lat - 5)),
    lng: preview.lng - 10,
    altitude: worldAltitude,
  } : { altitude: worldAltitude };
  return { offset, pov };
}
