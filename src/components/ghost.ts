import * as THREE from 'three';

type Point = { lat: number; lng: number };
const rad = Math.PI / 180;

/** Matches the axes of three-globe: +Y is the north pole and longitude 0 faces +Z. */
export function toVector({ lat, lng }: Point, radius = 1) {
  const phi = (90 - lat) * rad;
  const theta = (90 - lng) * rad;
  return new THREE.Vector3(radius * Math.sin(phi) * Math.cos(theta), radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta));
}

/**
 * The rotation that carries a shape from one place to another and keeps its north side up.
 * A rotation of the sphere does not stretch the shape, so sizes stay comparable.
 */
export function carry(from: Point, to: Point) {
  const east = toVector({ lat: 0, lng: from.lng + 90 });
  const tilt = new THREE.Quaternion().setFromAxisAngle(east, (from.lat - to.lat) * rad);
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (to.lng - from.lng) * rad);
  return turn.multiply(tilt);
}

/** The angle between two places, in degrees. */
export function separation(a: Point, b: Point) {
  return toVector(a).angleTo(toVector(b)) / rad;
}
