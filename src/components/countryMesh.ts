import * as THREE from 'three';
import ConicPolygonGeometry from 'three-conic-polygon-geometry';
import GeoJsonGeometry from 'three-geojson-geometry';
import type { MultiPolygon, Polygon } from 'geojson';

// Combine all islands in a feature into two draw groups, one for the walls
// and one for the land. Keep the original triangulation, including holes.
export function countryGeometry(shape: Polygon | MultiPolygon, radius: number) {
  const polygons = shape.type === 'Polygon' ? [shape.coordinates] : shape.coordinates;
  const positions: number[] = [];
  const walls: number[] = [];
  const land: number[] = [];
  for (const polygon of polygons) {
    // The walls only need to reach below the ocean, even at maximum lift (1.6%).
    const part = new ConicPolygonGeometry(polygon, radius * .98, radius, false, true, true, 5);
    const base = positions.length / 3;
    for (const value of part.getAttribute('position').array) positions.push(value);
    const indices = part.getIndex()!.array;
    for (const { start, count, materialIndex } of part.groups) {
      const target = materialIndex === 0 ? walls : land;
      for (let i = start; i < start + count; i++) target.push(base + indices[i]);
    }
  }
  const result = new THREE.BufferGeometry();
  result.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  result.setIndex(walls.concat(land));
  result.addGroup(0, walls.length, 0);
  result.addGroup(walls.length, land.length, 1);
  return result;
}

export function createCountryMesh(shape: Polygon | MultiPolygon, radius: number) {
  const walls = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true });
  walls.forceSinglePass = true;
  const mesh = new THREE.Mesh(countryGeometry(shape, radius), [walls] as THREE.Material[]);
  const border = new THREE.LineBasicMaterial({ transparent: true });
  const outline = new GeoJsonGeometry(shape, radius * 1.0001, 5);
  mesh.add(new THREE.LineSegments(outline, border));

  let frame = 0;
  let target = 1;
  function lift(altitude: number, reducedMotion: boolean) {
    if (target === 1 + altitude && !reducedMotion) return;
    if (frame) cancelAnimationFrame(frame);
    const from = mesh.scale.x;
    target = 1 + altitude;
    if (reducedMotion || from === 1) {
      mesh.scale.setScalar(target);
      return;
    }
    const start = performance.now();
    function step(now: number) {
      const t = THREE.MathUtils.clamp((now - start) / 180, 0, 1);
      mesh.scale.setScalar(from + (target - from) * t * t * (3 - 2 * t));
      if (t < 1) frame = requestAnimationFrame(step);
    }
    frame = requestAnimationFrame(step);
  }
  function dispose() {
    if (frame) cancelAnimationFrame(frame);
    mesh.geometry.dispose();
    outline.dispose();
    walls.dispose();
    border.dispose();
    // The shared land material belongs to the atlas surface.
  }
  return { mesh, walls, border, lift, dispose };
}
