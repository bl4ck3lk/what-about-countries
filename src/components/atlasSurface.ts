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

// One light direction serves day, night and the city lights. The relief image
// holds Natural Earth shaded relief in red and ocean depth in green.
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

  // Flat land and shallow sea stand in until the relief image arrives.
  const flat = new THREE.DataTexture(new Uint8Array([128, 255, 0, 255]), 1, 1);
  flat.needsUpdate = true;
  // Every material holds these same objects, so one write updates the whole globe.
  const sun = { value: new THREE.Vector3(1, 0, 0) };
  const daylight = { value: 1 };
  const relief: { value: THREE.Texture } = { value: flat };
  let disposed = false;
  new THREE.TextureLoader().load('/data/relief.webp', (texture) => {
    if (disposed) return texture.dispose();
    texture.wrapS = THREE.RepeatWrapping;
    texture.anisotropy = 4;
    relief.value.dispose();
    relief.value = texture;
  }, undefined, () => console.error('[atlasSurface] Could not load /data/relief.webp'));

  const materials = new Map<string, THREE.ShaderMaterial>();
  function material(color: string, ocean = false) {
    const cached = materials.get(color);
    if (cached) return cached;
    const surface = new THREE.ShaderMaterial({
      uniforms: {
        paper: { value: new THREE.Color(color).convertLinearToSRGB() },
        grain: { value: grain },
        cities: { value: lights },
        relief,
        sun,
        daylight,
        ocean: { value: ocean },
        highlighted: { value: color === '#ffb753' || color === '#6be6e4' },
      },
      vertexShader: `
        varying vec3 sphere;
        varying vec3 eye;
        void main() {
          // three-globe turns the ocean sphere a quarter turn, so read the direction in world space.
          sphere = mat3(modelMatrix) * position;
          vec4 p = modelViewMatrix * vec4(position, 1.);
          eye = -p.xyz;
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: `
        uniform vec3 paper;
        uniform sampler2D grain;
        uniform sampler2D cities;
        uniform sampler2D relief;
        uniform vec3 sun;
        uniform float daylight;
        uniform bool ocean;
        uniform bool highlighted;
        varying vec3 sphere;
        varying vec3 eye;
        void main() {
          vec3 n = normalize(sphere);
          vec3 viewNormal = mat3(viewMatrix) * n;
          vec3 toEye = normalize(eye);
          float rim = 1. - clamp(dot(viewNormal, toEye), 0., 1.);
          // The sun vector is in world space, so night stays over the same places as the globe turns.
          float facing = dot(n, sun);
          float day = mix(1., smoothstep(-.14, .24, facing), daylight);
          float dusk = daylight * smoothstep(-.2, .04, facing) * (1. - smoothstep(.04, .36, facing));
          // A soft light fixed to the camera gives the sphere volume on both sides.
          float form = .9 + .14 * dot(viewNormal, normalize(vec3(-.55,.5,.67)));

          float turn = atan(n.x, n.z) / 6.2831853;
          vec2 uv = vec2(turn, asin(n.y) / 3.14159265) + .5;
          // The longitude jumps at the date line, which draws a seam in a mipmapped image.
          // A second copy jumps at Greenwich. Use it only where the first copy jumps:
          // a choice that changed from pixel to pixel would draw the same seam as specks.
          float other = atan(-n.x, -n.z) / 6.2831853 + 1.;
          vec2 smoothUV = vec2(fwidth(uv.x) > fwidth(other) + .01 ? other : uv.x, uv.y);
          vec3 terrain = texture2D(relief, smoothUV).rgb;
          float grainValue = texture2D(grain, uv * vec2(16.,8.)).r - .5;

          vec3 color;
          if (ocean) {
            float shallow = terrain.g;
            color = paper * (.62 + shallow * .5 + grainValue * .05);
            color += vec3(.012,.05,.06) * smoothstep(.7, 1., shallow);
            color = mix(color * vec3(.42,.5,.64), color, day) * form;
            vec3 halfway = normalize(mat3(viewMatrix) * sun + toEye);
            float shine = max(0., dot(viewNormal, halfway));
            // The sea shines only where the sun is up.
            color += daylight * smoothstep(0., .3, facing)
              * (vec3(.02,.06,.07) * pow(shine, 10.) + vec3(.2,.27,.29) * pow(shine, 240.));
          } else {
            float slope = terrain.r * 2. - 1.;
            color = paper * (1.02 + slope * .56 + grainValue * .08);
            float night = highlighted ? .72 : .46;
            color = mix(color * vec3(night, night + .07, night + .2), color, day) * form;
            if (!highlighted) color += vec3(1.,.7,.29) * texture2D(cities, smoothUV).a * (1. - day);
          }
          color *= 1. + vec3(.1,.02,-.05) * dusk;
          color += vec3(.23,.54,.62) * pow(rim, 3.) * (.3 + day * .7);
          gl_FragColor = vec4(color, 1.);
        }`,
    });
    materials.set(color, surface);
    return surface;
  }
  return {
    material,
    /** Points the light at the place where the sun is overhead. */
    setSun(direction: THREE.Vector3) {
      sun.value.copy(direction).normalize();
    },
    /** Without daylight the whole globe is lit evenly. */
    setDaylight(on: boolean) {
      daylight.value = on ? 1 : 0;
    },
    dispose() {
      disposed = true;
      grain.dispose();
      lights.dispose();
      relief.value.dispose();
      materials.forEach((m) => m.dispose());
    },
  };
}
