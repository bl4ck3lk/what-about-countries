import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import Globe from 'globe.gl';
import * as THREE from 'three';
import { feature } from 'topojson-client';
import { createAtlasSurface } from './atlasSurface';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import type { CountryDossier, GlobeHandle, Region, RegionFilter } from '../types/country';

export interface GlobeCanvasProps {
  countries: CountryDossier[];
  selectedCountry: CountryDossier | null;
  previewCountry?: CountryDossier | null;
  journey?: readonly CountryDossier[];
  sheetPosition?: 'collapsed' | 'half' | 'expanded';
  exploredIso2s: Set<string>;
  regionFilter: RegionFilter;
  autoRotate: boolean;
  showGrid: boolean;
  onSelectCountry: (iso2: string) => void;
  onHoverCountry?: (country: CountryDossier | null) => void;
  onCameraMove?: (coords: { lat: number; lng: number; altitude: number }) => void;
}

interface CountryPolyProps {
  iso2: string;
  name: string;
}

type CountryFeature = Feature<Geometry, CountryPolyProps>;

interface RingDatum {
  lat: number;
  lng: number;
  maxR: number;
  propagationSpeed: number;
  repeatPeriod: number;
}

interface PointOfView {
  lat: number;
  lng: number;
  altitude: number;
}

interface OrbitControlsLike {
  autoRotate: boolean;
  autoRotateSpeed: number;
  enableDamping: boolean;
  dampingFactor: number;
  minDistance: number;
  maxDistance: number;
  addEventListener: (event: string, fn: () => void) => void;
  removeEventListener: (event: string, fn: () => void) => void;
}

interface GlobeInstance {
  globeOffset: (offset: [number, number]) => GlobeInstance;
  getScreenCoords: (lat: number, lng: number, altitude: number) => { x: number; y: number };
  arcsData: (data: { startLat: number; startLng: number; endLat: number; endLng: number }[]) => GlobeInstance;
  arcColor: (color: string) => GlobeInstance;
  arcAltitudeAutoScale: (scale: number) => GlobeInstance;
  arcStartAltitude: (alt: number) => GlobeInstance;
  arcEndAltitude: (alt: number) => GlobeInstance;
  arcDashLength: (length: number) => GlobeInstance;
  arcDashGap: (gap: number) => GlobeInstance;
  arcDashAnimateTime: (time: number) => GlobeInstance;
  arcsTransitionDuration: (time: number) => GlobeInstance;
  width: (w: number) => GlobeInstance;
  height: (h: number) => GlobeInstance;
  backgroundColor: (color: string) => GlobeInstance;
  globeMaterial: (mat: THREE.Material) => GlobeInstance;
  showAtmosphere: (show: boolean) => GlobeInstance;
  atmosphereColor: (color: string) => GlobeInstance;
  atmosphereAltitude: (alt: number) => GlobeInstance;
  polygonsData: (data: CountryFeature[]) => GlobeInstance;
  polygonAltitude: (fn: (d: CountryFeature) => number) => GlobeInstance;
  polygonCapMaterial: (fn: (d: CountryFeature) => THREE.Material) => GlobeInstance;
  polygonSideColor: (fn: (d: CountryFeature) => string) => GlobeInstance;
  polygonStrokeColor: (fn: (d: CountryFeature) => string) => GlobeInstance;
  polygonLabel: (fn: (d: CountryFeature) => string) => GlobeInstance;
  polygonsTransitionDuration: (ms: number) => GlobeInstance;
  onPolygonClick: (fn: (d: CountryFeature | null, event: MouseEvent) => void) => GlobeInstance;
  onPolygonHover: (fn: (d: CountryFeature | null) => void) => GlobeInstance;
  pointsData: (data: CountryDossier[]) => GlobeInstance;
  pointLat: (fn: (d: CountryDossier) => number) => GlobeInstance;
  pointLng: (fn: (d: CountryDossier) => number) => GlobeInstance;
  pointAltitude: (fn: (d: CountryDossier) => number) => GlobeInstance;
  pointRadius: (fn: (d: CountryDossier) => number) => GlobeInstance;
  pointColor: (fn: (d: CountryDossier) => string) => GlobeInstance;
  pointLabel: (fn: (d: CountryDossier) => string) => GlobeInstance;
  pointsMerge: (merge: boolean) => GlobeInstance;
  pointsTransitionDuration: (ms: number) => GlobeInstance;
  onPointClick: (fn: (d: CountryDossier | null, event: MouseEvent) => void) => GlobeInstance;
  onPointHover: (fn: (d: CountryDossier | null) => void) => GlobeInstance;
  ringsData: (data: RingDatum[]) => GlobeInstance;
  ringLat: (fn: (d: RingDatum) => number) => GlobeInstance;
  ringLng: (fn: (d: RingDatum) => number) => GlobeInstance;
  ringColor: (fn: () => (t: number) => string) => GlobeInstance;
  ringMaxRadius: (fn: (d: RingDatum) => number) => GlobeInstance;
  ringPropagationSpeed: (fn: (d: RingDatum) => number) => GlobeInstance;
  ringRepeatPeriod: (fn: (d: RingDatum) => number) => GlobeInstance;
  ringAltitude: (alt: number) => GlobeInstance;
  pointOfView: {
    (): PointOfView;
    (pov: Partial<PointOfView>, transitionMs?: number): GlobeInstance;
  };
  controls: () => OrbitControlsLike;
  scene: () => THREE.Scene;
  renderer: () => THREE.WebGLRenderer;
  getGlobeRadius: () => number;
  _destructor?: () => void;
}

const DEFAULT_POV: PointOfView = { lat: 20, lng: 10, altitude: 2.35 };
const MIN_ALTITUDE = 0.35;
const MAX_ALTITUDE = 8;

/**
 * Three ink shades per region separate neighboring countries.
 */
const REGION_PALETTE: Record<Region, [string, string, string]> = {
  Africa: ['#c29472', '#d4b180', '#d8a677'],
  Americas: ['#609c91', '#73ad99', '#79a998'],
  Asia: ['#b58877', '#c5967f', '#b99382'],
  Europe: ['#6da49c', '#81b3a8', '#80a599'],
  Oceania: ['#87b0a8', '#80b7b4', '#79a597'],
  Antarctica: ['#bed4d7', '#bed4d7', '#bed4d7'],
};

function frame(
  width: number, height: number,
  selected: CountryDossier | null,
  preview: CountryDossier | null,
  sheet: NonNullable<GlobeCanvasProps['sheetPosition']>
) {
  const phone = width < 760;
  const desktop = width >= 1100;
  const left = desktop ? 310 : 0;
  const right = selected ? (phone ? 0 : 460) : (desktop && preview ? 348 : 0);
  const top = selected ? (phone ? 76 : 32) : desktop ? 64 : 124;
  const bottom = selected && phone
    ? height * { collapsed: .23, half: .49, expanded: .9 }[sheet]
    : desktop || selected ? 64 : 182;
  const w = width - right - left;
  const h = Math.max(0, height - top - bottom);
  const offset: [number, number] = [(left - right) / 2, (top - bottom) / 2];
  // Project a sphere inside the space between panels at a 50° vertical FOV.
  const diameter = Math.max(160, Math.min(w * (desktop ? 1.06 : .94), h * .96));
  const worldAltitude = Math.min(MAX_ALTITUDE, Math.hypot(1, height / (diameter * Math.tan(25 * Math.PI / 180))) - 1);
  const pov = selected ? {
    lat: selected.lat,
    lng: selected.lng,
    altitude: Math.min(worldAltitude, selected.zoomAltitude * Math.max(.85, height / (1.54 * Math.min(w, h || 1)))),
  } : {
    lat: preview ? Math.max(-80, Math.min(80, preview.lat - 5)) : DEFAULT_POV.lat,
    lng: preview ? preview.lng - 10 : DEFAULT_POV.lng,
    altitude: worldAltitude,
  };
  return { offset, pov };
}

function hashIso2(iso2: string): number {
  let h = 0;
  for (let i = 0; i < iso2.length; i++) {
    h = (h * 31 + iso2.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function matchesRegionFilter(
  country: CountryDossier | undefined,
  regionFilter: RegionFilter
): boolean {
  if (regionFilter === 'All') return true;
  if (!country) return false;
  if (regionFilter === 'Territories') {
    return country.sovereignty !== 'Sovereign State';
  }
  return country.region === regionFilter;
}

function buildTooltipHtml(
  country: CountryDossier | undefined,
  fallbackName: string,
  iso2: string
): string {
  const flag = country?.flag ? escapeHtml(country.flag) : '🌐';
  const name = escapeHtml(country?.name ?? fallbackName);
  const nativeName =
    country?.nativeName && country.nativeName !== country.name
      ? `<div style="font-size:11px;color:#94a3b8;margin-top:1px;">${escapeHtml(country.nativeName)}</div>`
      : '';
  const regionText = country
    ? `${escapeHtml(country.region)}${country.subregion ? ` · ${escapeHtml(country.subregion)}` : ''}`
    : escapeHtml(iso2);

  return `
    <div style="
      background: rgba(8, 10, 26, 0.92);
      border: 1px solid rgba(99, 102, 241, 0.45);
      border-radius: 10px;
      padding: 8px 12px;
      box-shadow: 0 8px 28px rgba(0, 0, 0, 0.55), 0 0 16px rgba(34, 211, 238, 0.16);
      backdrop-filter: blur(10px);
      font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;
      min-width: 150px;
      pointer-events: none;
    ">
      <div style="display:flex;align-items:center;gap:8px;">
        <span style="font-size:20px;line-height:1;">${flag}</span>
        <div>
          <div style="font-size:13px;font-weight:600;color:#f8fafc;letter-spacing:0.01em;">${name}</div>
          ${nativeName}
        </div>
      </div>
      <div style="
        margin-top:6px;
        padding-top:5px;
        border-top:1px solid rgba(99, 102, 241, 0.22);
        font-size:10px;
        font-weight:500;
        text-transform:uppercase;
        letter-spacing:0.08em;
        color:#22d3ee;
      ">${regionText}</div>
    </div>
  `;
}

/**
 * Converts spherical (lat, lng) in degrees to 3D Cartesian coordinates matching three-globe.
 */
function latLngToVec3(lat: number, lng: number, radius: number): THREE.Vector3 {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((90 - lng) * Math.PI) / 180;
  return new THREE.Vector3(
    radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
}

/**
 * Builds a procedural SimCity-inspired orbital graticule grid (every 15°)
 * with brighter cyan accent lines on the Equator and Prime Meridian.
 */
function createGraticuleGrid(radius: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'orbital-graticule-grid';

  const regularPositions: number[] = [];
  const accentPositions: number[] = [];

  // Latitude lines every 15 degrees (-75 to +75)
  for (let lat = -75; lat <= 75; lat += 15) {
    const target = lat === 0 ? accentPositions : regularPositions;
    const step = 3;
    for (let lng = -180; lng < 180; lng += step) {
      const p1 = latLngToVec3(lat, lng, radius);
      const p2 = latLngToVec3(lat, lng + step, radius);
      target.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
    }
  }

  // Longitude lines every 15 degrees (-180 to 165)
  for (let lng = -180; lng < 180; lng += 15) {
    const target = lng === 0 ? accentPositions : regularPositions;
    const step = 3;
    for (let lat = -84; lat < 84; lat += step) {
      const p1 = latLngToVec3(lat, lng, radius);
      const p2 = latLngToVec3(lat + step, lng, radius);
      target.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
    }
  }

  const regularGeom = new THREE.BufferGeometry();
  regularGeom.setAttribute('position', new THREE.Float32BufferAttribute(regularPositions, 3));
  const regularMat = new THREE.LineBasicMaterial({
    color: 0xc2e0ec,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
  });
  group.add(new THREE.LineSegments(regularGeom, regularMat));

  const accentGeom = new THREE.BufferGeometry();
  accentGeom.setAttribute('position', new THREE.Float32BufferAttribute(accentPositions, 3));
  const accentMat = new THREE.LineBasicMaterial({
    color: 0xa1dce4,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  group.add(new THREE.LineSegments(accentGeom, accentMat));

  return group;
}

/**
 * Builds a subtle procedural deep-space starfield shell surrounding the globe.
 */
function createStarfield(count = 1400): THREE.Points {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const color = new THREE.Color();

  for (let i = 0; i < count; i++) {
    // Uniform distribution on spherical shell between radius 480 and 920
    const u = Math.random();
    const v = Math.random();
    const theta = 2 * Math.PI * u;
    const phi = Math.acos(2 * v - 1);
    const r = 480 + Math.random() * 440;

    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    // Subtle cool-white / indigo / cyan tinting
    const tint = Math.random();
    if (tint < 0.72) {
      color.setHex(0xe2e8f0);
    } else if (tint < 0.88) {
      color.setHex(0x818cf8);
    } else {
      color.setHex(0x67e8f9);
    }
    const brightness = 0.45 + Math.random() * 0.55;
    colors[i * 3] = color.r * brightness;
    colors[i * 3 + 1] = color.g * brightness;
    colors[i * 3 + 2] = color.b * brightness;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const material = new THREE.PointsMaterial({
    size: 1.45,
    vertexColors: true,
    transparent: true,
    opacity: 0.75,
    sizeAttenuation: true,
    depthWrite: false,
  });

  const points = new THREE.Points(geometry, material);
  points.name = 'orbital-starfield';
  return points;
}

function disposeObject3D(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if (
      child instanceof THREE.Mesh ||
      child instanceof THREE.LineSegments ||
      child instanceof THREE.Points
    ) {
      child.geometry?.dispose();
      const mat = child.material;
      if (Array.isArray(mat)) {
        mat.forEach((m) => m.dispose());
      } else if (mat) {
        mat.dispose();
      }
    }
  });
}

export const GlobeCanvas = forwardRef<GlobeHandle, GlobeCanvasProps>(function GlobeCanvas(
  {
    countries,
    selectedCountry,
    previewCountry = null,
    journey,
    sheetPosition = 'half',
    exploredIso2s,
    regionFilter,
    autoRotate,
    showGrid,
    onSelectCountry,
    onHoverCountry,
    onCameraMove,
  },
  ref
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pinRef = useRef<SVGGElement | null>(null);
  const connectorRef = useRef<SVGPathElement | null>(null);
  const surfaceRef = useRef<ReturnType<typeof createAtlasSurface> | null>(null);
  const fitRef = useRef<(animate: boolean) => void>(() => {});
  const globeRef = useRef<GlobeInstance | null>(null);
  const gridRef = useRef<THREE.Group | null>(null);
  const hoveredIso2Ref = useRef<string | null>(null);

  const [polygons, setPolygons] = useState<CountryFeature[]>([]);
  const [reducedMotion, setReducedMotion] = useState(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(query.matches);
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);

  // Lookup map: ISO2 -> CountryDossier
  const countryByIso2 = useMemo(() => {
    const map = new Map<string, CountryDossier>();
    for (const c of countries) {
      map.set(c.iso2.toUpperCase(), c);
    }
    return map;
  }, [countries]);

  // Set of ISO2s present in the loaded TopoJSON polygons
  const polygonIso2Set = useMemo(() => {
    const set = new Set<string>();
    for (const f of polygons) {
      if (f.properties?.iso2) {
        set.add(f.properties.iso2.toUpperCase());
      }
    }
    return set;
  }, [polygons]);

  // Pinpoint beacons for microstates & any country/territory not represented in 50m polygons
  const pinpointCountries = useMemo(() => {
    if (polygons.length === 0) {
      return countries.filter((c) => c.isMicrostate);
    }
    return countries.filter(
      (c) => c.isMicrostate === true || !polygonIso2Set.has(c.iso2.toUpperCase())
    );
  }, [countries, polygons.length, polygonIso2Set]);

  // Keep latest callbacks & reactive state in refs for imperative globe.gl handlers
  const callbacksRef = useRef({
    onSelectCountry,
    onHoverCountry,
    onCameraMove,
  });
  callbacksRef.current = { onSelectCountry, onHoverCountry, onCameraMove };

  const current = {
    countryByIso2,
    selectedCountry,
    previewCountry,
    sheetPosition,
    exploredIso2s,
    regionFilter,
    reducedMotion,
    autoRotate,
  };
  const stateRef = useRef(current);
  stateRef.current = current;

  // Expose imperative camera handle
  useImperativeHandle(
    ref,
    () => ({
      flyTo: (lat: number, lng: number, altitude = 1.6) => {
        const globe = globeRef.current;
        if (!globe) return;
        globe.pointOfView({ lat, lng, altitude }, stateRef.current.reducedMotion ? 0 : 950);
      },
      zoomIn: () => {
        const globe = globeRef.current;
        if (!globe) return;
        const current = globe.pointOfView();
        const nextAlt = Math.max(MIN_ALTITUDE, current.altitude * 0.72);
        globe.pointOfView({ altitude: nextAlt }, stateRef.current.reducedMotion ? 0 : 360);
      },
      zoomOut: () => {
        const globe = globeRef.current;
        if (!globe) return;
        const current = globe.pointOfView();
        const nextAlt = Math.min(MAX_ALTITUDE, current.altitude * 1.38);
        globe.pointOfView({ altitude: nextAlt }, stateRef.current.reducedMotion ? 0 : 360);
      },
      resetView: () => {
        fitRef.current(true);
      },
    }),
    []
  );

  // Fetch Natural Earth 50m TopoJSON once on mount
  useEffect(() => {
    let cancelled = false;

    async function loadTopo() {
      try {
        const res = await fetch('/data/world-50m.topo.json');
        if (!res.ok) {
          throw new Error(`Failed to fetch /data/world-50m.topo.json (${res.status})`);
        }
        const topo = (await res.json()) as Topology<{
          countries: GeometryCollection<CountryPolyProps>;
        }>;
        if (cancelled) return;

        const fc = feature(
          topo,
          topo.objects.countries
        ) as unknown as FeatureCollection<Geometry, CountryPolyProps>;
        setPolygons(fc.features);
      } catch (err) {
        console.error('[GlobeCanvas] Error loading world-50m.topo.json:', err);
      }
    }

    loadTopo();
    return () => {
      cancelled = true;
    };
  }, []);

  // Helper to refresh polygon & point visual accessors cleanly
  const refreshVisualsRef = useRef<() => void>(() => {});
  refreshVisualsRef.current = () => {
    const globe = globeRef.current;
    const surface = surfaceRef.current;
    if (!globe || !surface) return;

    const {
      countryByIso2: lookup,
      selectedCountry: sel,
      exploredIso2s: explored,
      regionFilter: filter,
    } = stateRef.current;
    const hoveredIso2 = hoveredIso2Ref.current;
    const selectedIso2 = (sel ?? stateRef.current.previewCountry)?.iso2.toUpperCase() ?? null;

    globe
      .polygonAltitude((d: CountryFeature) => {
        const iso2 = d.properties.iso2.toUpperCase();
        if (iso2 === selectedIso2) return 0.016;
        if (iso2 === hoveredIso2) return 0.012;
        const dossier = lookup.get(iso2);
        if (filter !== 'All' && !matchesRegionFilter(dossier, filter)) return 0.004;
        return explored.has(iso2) ? 0.007 : 0.005;
      })
      .polygonCapMaterial((d: CountryFeature) => {
        const iso2 = d.properties.iso2.toUpperCase();
        if (iso2 === selectedIso2) return surface.material('#ffb753');
        if (iso2 === hoveredIso2) return surface.material('#6be6e4');

        const dossier = lookup.get(iso2);
        const matches = matchesRegionFilter(dossier, filter);
        if (!matches) return surface.material('#30435a');

        if (explored.has(iso2)) {
          return surface.material('#45b5ab');
        }

        const region: Region = dossier?.region ?? 'Europe';
        const palette = REGION_PALETTE[region];
        return surface.material(palette[hashIso2(iso2) % palette.length]);
      })
      .polygonSideColor((d: CountryFeature) => {
        const iso2 = d.properties.iso2.toUpperCase();
        if (iso2 === selectedIso2) return 'rgba(251, 191, 36, 0.58)';
        if (iso2 === hoveredIso2) return 'rgba(34, 211, 238, 0.45)';
        if (explored.has(iso2)) return 'rgba(20, 184, 166, 0.34)';
        return 'rgba(28, 51, 66, 0.45)';
      })
      .polygonStrokeColor((d: CountryFeature) => {
        const iso2 = d.properties.iso2.toUpperCase();
        if (iso2 === selectedIso2) return 'rgba(251, 191, 36, 1)';
        if (iso2 === hoveredIso2) return 'rgba(34, 211, 238, 0.95)';
        const dossier = lookup.get(iso2);
        if (filter !== 'All' && !matchesRegionFilter(dossier, filter)) {
          return 'rgba(213, 235, 234, 0.09)';
        }
        if (explored.has(iso2)) return 'rgba(45, 212, 191, 0.9)';
        return 'rgba(250, 246, 220, 0.34)';
      })
      .pointAltitude((d: CountryDossier) => {
        const iso2 = d.iso2.toUpperCase();
        if (iso2 === selectedIso2) return 0.019;
        if (iso2 === hoveredIso2) return 0.014;
        return 0.007;
      })
      .pointRadius((d: CountryDossier) => {
        const iso2 = d.iso2.toUpperCase();
        if (iso2 === selectedIso2) return 0.48;
        if (iso2 === hoveredIso2) return 0.52;
        return 0.28;
      })
      .pointColor((d: CountryDossier) => {
        const iso2 = d.iso2.toUpperCase();
        if (iso2 === selectedIso2) return '#fbbf24';
        if (iso2 === hoveredIso2) return '#22d3ee';
        if (!matchesRegionFilter(d, filter)) return 'rgba(100, 159, 178, 0.28)';
        if (explored.has(iso2)) return '#34d399';
        return '#a6eeeb';
      });
  };

  // Initialize globe.gl + Three.js scene once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const surface = createAtlasSurface();
    surfaceRef.current = surface;
    const globe = new Globe(container, { animateIn: false }) as GlobeInstance;
    globeRef.current = globe;

    const initialWidth = container.clientWidth || window.innerWidth;
    const initialHeight = container.clientHeight || window.innerHeight;

    function hover(iso2: string | null) {
      if (hoveredIso2Ref.current === iso2 || !container) return;
      hoveredIso2Ref.current = iso2;
      globe.controls().autoRotate = stateRef.current.autoRotate && !iso2;
      container.style.cursor = iso2 ? 'pointer' : 'grab';
      const country = iso2 ? stateRef.current.countryByIso2.get(iso2) : null;
      callbacksRef.current.onHoverCountry?.(country ?? null);
      refreshVisualsRef.current();
    }

    globe
      .width(initialWidth)
      .height(initialHeight)
      .backgroundColor('#050f1d')
      .globeMaterial(surface.material('#123859', true))
      .showAtmosphere(true)
      .atmosphereColor('#6ac2ec')
      .atmosphereAltitude(0.115)
      .arcColor('#ffd47c')
      .arcAltitudeAutoScale(.19)
      .arcStartAltitude(.022)
      .arcEndAltitude(.022)
      .arcDashLength(.09)
      .arcDashGap(.022)
      .polygonLabel((d: CountryFeature) => {
        const iso2 = d.properties.iso2.toUpperCase();
        const dossier = stateRef.current.countryByIso2.get(iso2);
        return buildTooltipHtml(dossier, d.properties.name, iso2);
      })
      .onPolygonClick((d, event) => {
        if (!d?.properties?.iso2 || (event instanceof PointerEvent && event.pointerType === 'touch')) return;
        callbacksRef.current.onSelectCountry(d.properties.iso2.toUpperCase());
      })
      .onPolygonHover(d => hover(d?.properties.iso2.toUpperCase() ?? null))
      .pointsMerge(false)
      .pointLat((d: CountryDossier) => d.lat)
      .pointLng((d: CountryDossier) => d.lng)
      .pointLabel((d: CountryDossier) => buildTooltipHtml(d, d.name, d.iso2))
      .onPointClick((d, event) => {
        if (!d?.iso2 || (event instanceof PointerEvent && event.pointerType === 'touch')) return;
        callbacksRef.current.onSelectCountry(d.iso2.toUpperCase());
      })
      .onPointHover(d => hover(d?.iso2.toUpperCase() ?? null))
      .ringLat((d: RingDatum) => d.lat)
      .ringLng((d: RingDatum) => d.lng)
      .ringMaxRadius((d: RingDatum) => d.maxR)
      .ringPropagationSpeed((d: RingDatum) => d.propagationSpeed)
      .ringRepeatPeriod((d: RingDatum) => d.repeatPeriod)
      .ringAltitude(0.022)
      .ringColor(() => (t: number) => `rgba(255, 241, 186, ${Math.max(0, .8 - t).toFixed(3)})`)
      .pointOfView(DEFAULT_POV, 0);

    // A short tap can end before the renderer's next 50 ms hit test.
    // Read the new hit after that frame, excluding drags and pinches.
    let tap: PointerEvent | null = null;
    let tapFrame = 0;
    function beginTap(event: PointerEvent) {
      cancelAnimationFrame(tapFrame);
      tap = event.pointerType === 'touch' && event.isPrimary ? event : null;
    }
    function checkTap(event: PointerEvent) {
      if (!tap || event.pointerId !== tap.pointerId) return;
      if (event.type === 'pointercancel' || Math.hypot(event.clientX - tap.clientX, event.clientY - tap.clientY) > 8) {
        tap = null;
      } else if (event.type === 'pointerup') {
        tap = null;
        const after = performance.now() + 50;
        function selectHit() {
          if (performance.now() < after) tapFrame = requestAnimationFrame(selectHit);
          else if (hoveredIso2Ref.current) callbacksRef.current.onSelectCountry(hoveredIso2Ref.current);
        }
        tapFrame = requestAnimationFrame(selectHit);
      }
    }
    container.addEventListener('pointerdown', beginTap, true);
    const tapEvents = ['pointermove', 'pointerup', 'pointercancel'] as const;
    tapEvents.forEach(type => container.addEventListener(type, checkTap, true));

    // Configure OrbitControls
    const controls = globe.controls();
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.autoRotate = stateRef.current.autoRotate;
    controls.autoRotateSpeed = 0.45;
    controls.minDistance = 125;
    controls.maxDistance = 100 * (1 + MAX_ALTITUDE);

    // Add procedural starfield & graticule grid to Three.js scene
    const scene = globe.scene();
    const starfield = createStarfield(1400);
    scene.add(starfield);

    const globeRadius = globe.getGlobeRadius();
    const graticuleGrid = createGraticuleGrid(globeRadius * 1.008);
    graticuleGrid.visible = showGrid;
    gridRef.current = graticuleGrid;
    scene.add(graticuleGrid);

    // Throttled camera move listener
    let rafId: number | null = null;
    const handleControlsChange = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        const g = globeRef.current;
        if (!g) return;
        const pov = g.pointOfView();
        callbacksRef.current.onCameraMove?.(pov);

        const { previewCountry: place, selectedCountry: selected } = stateRef.current;
        const pin = pinRef.current;
        const connector = connectorRef.current;
        if (!pin || !connector) return;
        pin.style.display = 'none';
        if (!place || selected || container.clientWidth < 1100) return;
        const normal = latLngToVec3(place.lat, place.lng, 1);
        const camera = latLngToVec3(pov.lat, pov.lng, 1 + pov.altitude);
        if (camera.dot(normal) <= 1) return;
        const { x, y } = g.getScreenCoords(place.lat, place.lng, .016);
        const dx = container.clientWidth - 348 - x;
        const dy = container.clientHeight / 2 - y;
        if (dx < 20 || x < 0 || y < 0 || y > container.clientHeight) return;
        pin.setAttribute('transform', `translate(${x},${y})`);
        connector.setAttribute('d', `M10 0 L${dx / 2} ${dy} H${dx}`);
        pin.style.display = '';
      });
    };
    controls.addEventListener('change', handleControlsChange);

    fitRef.current = (animate) => {
      const { selectedCountry, previewCountry, sheetPosition, reducedMotion } = stateRef.current;
      const { offset, pov } = frame(
        container.clientWidth, container.clientHeight, selectedCountry, previewCountry, sheetPosition
      );
      globe.globeOffset(offset).pointOfView(pov, animate && !reducedMotion ? 890 : 0);
      handleControlsChange();
    };
    fitRef.current(false);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || !globeRef.current) return;
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) {
        globeRef.current.width(width).height(height);
        fitRef.current(false);
      }
    });
    resizeObserver.observe(container);

    // Initial visual accessor setup
    refreshVisualsRef.current();

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      resizeObserver.disconnect();
      cancelAnimationFrame(tapFrame);
      container.removeEventListener('pointerdown', beginTap, true);
      tapEvents.forEach(type => container.removeEventListener(type, checkTap, true));
      controls.removeEventListener('change', handleControlsChange);

      scene.remove(starfield);
      disposeObject3D(starfield);

      scene.remove(graticuleGrid);
      disposeObject3D(graticuleGrid);
      gridRef.current = null;

      surface.dispose();
      surfaceRef.current = null;

      try {
        globe._destructor?.();
        const renderer = globe.renderer();
        renderer?.dispose();
      } catch {
        // Ignore disposal errors during unmount
      }
      container.innerHTML = '';
      globeRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push loaded polygons to globe
  useEffect(() => {
    const globe = globeRef.current;
    if (!globe || polygons.length === 0) return;
    globe.polygonsData(polygons);
    refreshVisualsRef.current();
  }, [polygons]);

  // Push pinpoint microstate/territory beacons to globe
  useEffect(() => {
    const globe = globeRef.current;
    if (!globe) return;
    globe.pointsData(pinpointCountries);
    refreshVisualsRef.current();
  }, [pinpointCountries]);

  // Update visual styling when selection, explored set, region filter, or country map changes
  useEffect(() => {
    refreshVisualsRef.current();
  }, [selectedCountry, previewCountry, exploredIso2s, regionFilter, countryByIso2]);

  useEffect(() => {
    const globe = globeRef.current;
    if (!globe) return;
    const segments = journey?.slice(1).map((end, i) => ({
      startLat: journey[i].lat, startLng: journey[i].lng,
      endLat: end.lat, endLng: end.lng,
    }));
    globe.arcsTransitionDuration(reducedMotion ? 0 : 420)
      .arcDashAnimateTime(reducedMotion ? 0 : 6200)
      .arcsData(segments ?? []);
  }, [journey, reducedMotion]);

  // Update pulsing orbital ring & smoothly fly to selectedCountry
  useEffect(() => {
    const globe = globeRef.current;
    if (!globe) return;

    globe.pointsTransitionDuration(reducedMotion ? 0 : 160)
      .polygonsTransitionDuration(reducedMotion ? 0 : 180);
    if (selectedCountry && !reducedMotion) {
      globe.ringsData([
        {
          lat: selectedCountry.lat,
          lng: selectedCountry.lng,
          maxR: selectedCountry.isMicrostate ? 3.2 : 5.5,
          propagationSpeed: 2.2,
          repeatPeriod: 2600,
        },
      ]);
    } else {
      globe.ringsData([]);
    }
    fitRef.current(true);
  }, [selectedCountry, previewCountry, sheetPosition, reducedMotion]);

  // Toggle auto-rotation
  useEffect(() => {
    const globe = globeRef.current;
    if (!globe) return;
    globe.controls().autoRotate = autoRotate && !hoveredIso2Ref.current;
    globe.controls().enableDamping = !reducedMotion;
  }, [autoRotate, reducedMotion]);

  // Toggle procedural graticule grid
  useEffect(() => {
    if (gridRef.current) {
      gridRef.current.visible = showGrid;
    }
  }, [showGrid]);

  return (
    <div className="relative h-full w-full overflow-hidden select-none">
      <div ref={containerRef} className="h-full w-full" aria-label="Interactive 3D World Globe" />
      <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
        <g ref={pinRef} style={{ display: 'none' }}>
          <path ref={connectorRef} fill="none" stroke="#ffe1a2" strokeWidth="1.25" />
          <circle r="10" fill="#162434" stroke="#ffe1a2" strokeWidth="1.5" />
          <circle r="4.5" fill="#ffbc5c" />
        </g>
      </svg>
    </div>
  );
});

export default GlobeCanvas;
