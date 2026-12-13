import * as THREE from 'three';

// Approximate locations of large cities, in [longitude, latitude]. The light
// halos are illustrations, not a live map of population or electricity use.
const cities = [
  [-74,41],[-71,42],[-77,39],[-80,44],[-87,42],[-84,34],[-80,26],[-95,30],
  [-118,34],[-122,38],[-122,48],[-123,49],[-99,19],[-74,5],[-77,-12],
  [-43,-23],[-47,-24],[-58,-35],[-71,-33],[-70,19],[-66,10],
  [-9,39],[-4,40],[2,41],[0,51],[2,49],[5,52],[7,51],[13,52],[12,42],
  [9,46],[21,52],[24,38],[30,50],[37,56],[29,41],[31,30],[35,32],[47,25],
  [51,36],[55,25],[67,25],[73,19],[77,29],[88,23],[90,24],[78,13],
  [100,14],[107,11],[104,1],[107,-6],[114,23],[121,31],[116,40],[127,38],
  [135,35],[140,36],[121,15],[151,-34],[145,-38],[115,-32],[175,-37],
  [-8,34],[-17,15],[3,7],[15,-4],[36,-1],[39,9],[28,-26],[18,-34],
];

function cityTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  for (const [lng, lat] of cities) {
    const x = ((lng + 180) / 360) * canvas.width;
    const y = ((90 - lat) / 180) * canvas.height;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, 10);
    glow.addColorStop(0, '#fff');
    glow.addColorStop(0.25, '#fff9');
    glow.addColorStop(1, '#fff0');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 10, y - 10, 20, 20);
  }
  return new THREE.CanvasTexture(canvas);
}

// A shared grain texture keeps the relief attached to the map while it turns.
// The ridges suggest an engraved atlas rather than measured elevation.
export function createAtlasSurface() {
  const lights = cityTexture();
  const pixels = new Uint8Array(256 * 256);
  let seed = 635;
  for (let i = 0; i < pixels.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    pixels[i] = seed >>> 24;
  }
  const grain = new THREE.DataTexture(pixels, 256, 256, THREE.RedFormat);
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.magFilter = THREE.LinearFilter;
  grain.minFilter = THREE.LinearMipMapLinearFilter;
  grain.generateMipmaps = true;
  grain.needsUpdate = true;

  const materials = new Map<string, THREE.ShaderMaterial>();
  function material(color: string, ocean = false) {
    const cached = materials.get(color);
    if (cached) return cached;
    const surface = new THREE.ShaderMaterial({
      uniforms: {
        paper: { value: new THREE.Color(color).convertLinearToSRGB() },
        grain: { value: grain },
        cities: { value: lights },
        ocean: { value: ocean },
        highlighted: { value: color === '#ffb753' || color === '#6be6e4' },
      },
      vertexShader: `
        varying vec3 sphere;
        varying vec3 eye;
        void main() {
          sphere = position;
          vec4 p = modelViewMatrix * vec4(position, 1.);
          eye = -p.xyz;
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: `
        uniform vec3 paper;
        uniform sampler2D grain;
        uniform sampler2D cities;
        uniform bool ocean;
        uniform bool highlighted;
        varying vec3 sphere;
        varying vec3 eye;
        void main() {
          vec3 n = normalize(sphere);
          vec3 viewNormal = mat3(viewMatrix) * n;
          float rim = 1. - clamp(dot(viewNormal, normalize(eye)), 0., 1.);
          float sun = dot(viewNormal, normalize(vec3(-.92,.5,.32)));
          float day = smoothstep(-.32, .67, sun);
          vec2 uv = vec2(atan(n.x, n.z)/6.2831853, asin(n.y)/3.14159265) + .5;
          vec2 p = uv * vec2(2.,1.);
          float hills = texture2D(grain, p * .25).r;
          vec2 reliefUV = p + hills * .012;
          float ridges = abs(texture2D(grain, reliefUV).r - .5);
          float grainValue = texture2D(grain, p * 8.).r - .5;
          float shade = (hills - .5) * .14 + grainValue * .14;
          vec3 color;
          if (ocean) {
            color = paper * (.54 + day * .56 + shade + ridges * .1);
            color += vec3(.04,.14,.16) * pow(max(0.,sun), 4.);
          } else {
            // Measure the slope on the map so it doesn't flicker as screen pixels move.
            float nearby = abs(texture2D(grain, reliefUV + vec2(.001, -.001)).r - .5);
            float relief = shade + clamp(nearby - ridges, -.2, .2) * .6;
            color = paper * (.84 + day * .2 + relief);
            if (!highlighted) {
              color = mix(color * vec3(.32,.44,.58), color, day);
              color += vec3(1.,.7,.29) * texture2D(cities, uv).a * (1. - day);
            }
          }
          color += vec3(.23,.54,.62) * pow(rim, 3.) * (.45 + day * .55);
          gl_FragColor = vec4(color, 1.);
        }`,
    });
    materials.set(color, surface);
    return surface;
  }
  return {
    material,
    dispose() {
      grain.dispose();
      lights.dispose();
      materials.forEach((m) => m.dispose());
    },
  };
}
