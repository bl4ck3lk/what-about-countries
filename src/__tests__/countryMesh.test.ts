import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

// The conic geometry library checks for window.THREE on import.
vi.stubGlobal('window', {});
const { createCountryMesh } = await import('../components/countryMesh').finally(() => vi.unstubAllGlobals());

describe('Country geometry', () => {
  it('batches islands without making the water or an interior hole selectable', () => {
    const land = createCountryMesh({
      type: 'MultiPolygon',
      coordinates: [
        [
          [[-2,-2], [-2,2], [2,2], [2,-2], [-2,-2]],
          [[-.5,-.5], [.5,-.5], [.5,.5], [-.5,.5], [-.5,-.5]],
        ],
        [[[7,-1], [7,1], [9,1], [9,-1], [7,-1]]],
      ],
    }, 100);
    const cap = new THREE.MeshBasicMaterial();
    land.mesh.material[1] = cap;
    land.lift(.016, true);
    land.mesh.updateMatrixWorld();
    const hits = (longitude: number) => {
      const direction = new THREE.Vector3().setFromSphericalCoords(1, Math.PI / 2, longitude * Math.PI / 180);
      const ray = new THREE.Raycaster(direction.clone().multiplyScalar(200), direction.negate());
      return ray.intersectObject(land.mesh, false).some(hit => hit.face?.materialIndex === 1);
    };
    expect(land.mesh.geometry.groups).toHaveLength(2);
    expect(land.mesh.children).toHaveLength(1);
    expect(land.mesh.scale.x).toBeCloseTo(1.016);
    expect(hits(0)).toBe(false);
    expect(hits(1)).toBe(true);
    expect(hits(5)).toBe(false);
    expect(hits(8)).toBe(true);
    land.dispose();
    cap.dispose();
  });
});
