import { useState, type RefObject } from 'react';
import { Compass, Grid3x3, Minus, Orbit, Plus, RotateCcw, SunMoon } from 'lucide-react';
import type { GlobeHandle } from '../types/country';

interface Props {
  globe: RefObject<GlobeHandle | null>;
  coordinates: RefObject<HTMLOutputElement | null>;
  reset: () => void;
  orbit: boolean;
  grid: boolean;
  toggleOrbit: () => void;
  toggleGrid: () => void;
  daylight: boolean;
  toggleDaylight: () => void;
}

export function TelemetryBar({ globe, coordinates, reset, orbit, grid, toggleOrbit, toggleGrid, daylight, toggleDaylight }: Props) {
  const [details, setDetails] = useState(false);
  return (
    <footer className="map-controls night-glass">
      <button title="Zoom out" aria-label="Zoom out" onClick={() => globe.current?.zoomOut()}><Minus /></button>
      <button title="Zoom in" aria-label="Zoom in" onClick={() => globe.current?.zoomIn()}><Plus /></button>
      <button title="Reset globe" aria-label="Reset globe" onClick={reset}><RotateCcw /></button>
      <button title="Auto-rotate" aria-label="Auto-rotate" aria-pressed={orbit} onClick={toggleOrbit}><Orbit /></button>
      <button title="Map grid" aria-label="Map grid" aria-pressed={grid} onClick={toggleGrid}><Grid3x3 /></button>
      <button title="Day and night" aria-label="Day and night" aria-pressed={daylight} onClick={toggleDaylight}><SunMoon /></button>
      <button title="Coordinates and shortcuts" aria-label="Coordinates and shortcuts"
        aria-expanded={details} onClick={() => setDetails(!details)}><Compass /></button>
      <div className="map-info night-glass" hidden={!details}>
        <output ref={coordinates} aria-live="off" />
        <p>Drag to spin · Pinch or scroll to zoom</p>
        <p>/ Search · R Surprise · Esc Close</p>
      </div>
    </footer>
  );
}
