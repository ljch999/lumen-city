import * as THREE from 'three';

const DAY_SECONDS = 960;
const PHASES = [
  { hour: 0, zenith: [0.006, 0.012, 0.032], sky: [0.018, 0.038, 0.067], horizon: [0.055, 0.080, 0.105], fog: 0x273e4a, hemi: 1.05, sun: 0.42, fill: 0.28, stars: 0.8, sunlight: 0x98bce5 },
  { hour: 5, zenith: [0.02, 0.04, 0.09], sky: [0.10, 0.14, 0.20], horizon: [0.30, 0.19, 0.19], fog: 0x4b5a64, hemi: 0.7, sun: 0.32, fill: 0.25, stars: 0.42, sunlight: 0xc2b2c0 },
  { hour: 7, zenith: [0.025, 0.15, 0.40], sky: [0.18, 0.46, 0.72], horizon: [0.85, 0.62, 0.40], fog: 0xb9d8e6, hemi: 1.8, sun: 2.1, fill: 0.7, stars: 0, sunlight: 0xffd2ad },
  { hour: 12, zenith: [0.014, 0.13, 0.48], sky: [0.035, 0.27, 0.64], horizon: [0.14, 0.40, 0.68], fog: 0x93c9eb, hemi: 1.9, sun: 3.0, fill: 0.75, stars: 0, sunlight: 0xffe4be },
  { hour: 17, zenith: [0.025, 0.11, 0.32], sky: [0.12, 0.35, 0.62], horizon: [0.85, 0.51, 0.31], fog: 0xa9c6d6, hemi: 2.2, sun: 2.7, fill: 0.85, stars: 0, sunlight: 0xffd4b4 },
  { hour: 19, zenith: [0.012, 0.025, 0.07], sky: [0.075, 0.12, 0.18], horizon: [0.34, 0.18, 0.19], fog: 0x556875, hemi: 1.05, sun: 0.65, fill: 0.35, stars: 0.3, sunlight: 0xf0ac94 },
  { hour: 21, zenith: [0.006, 0.012, 0.032], sky: [0.018, 0.038, 0.067], horizon: [0.055, 0.080, 0.105], fog: 0x273e4a, hemi: 1.05, sun: 0.42, fill: 0.28, stars: 0.8, sunlight: 0x98bce5 },
  { hour: 24, zenith: [0.006, 0.012, 0.032], sky: [0.018, 0.038, 0.067], horizon: [0.055, 0.080, 0.105], fog: 0x273e4a, hemi: 1.05, sun: 0.42, fill: 0.28, stars: 0.8, sunlight: 0x98bce5 },
].map((phase) => ({ ...phase, fogColor: new THREE.Color(phase.fog), lightColor: new THREE.Color(phase.sunlight) }));

function makeCloudTexture() {
  const size = 256, pixels = new Uint8Array(size * size * 4);
  let seed = 7919;
  const grids = [2, 4, 8, 16, 32].map((width) => ({
    width,
    values: Float32Array.from({ length: width * width }, () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }),
  }));
  const weights = [0.35, 0.27, 0.19, 0.12, 0.07];
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    let value = 0;
    grids.forEach(({ width, values }, octave) => {
      const gx = x * width / size, gy = y * width / size;
      const ix = Math.floor(gx), iy = Math.floor(gy);
      const fx = gx - ix, fy = gy - iy;
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const at = (dx, dy) => values[((iy + dy) % width) * width + (ix + dx) % width];
      const a = THREE.MathUtils.lerp(at(0, 0), at(1, 0), sx);
      const b = THREE.MathUtils.lerp(at(0, 1), at(1, 1), sx);
      value += THREE.MathUtils.lerp(a, b, sy) * weights[octave];
    });
    const index = (y * size + x) * 4, shade = Math.round(value * 255);
    pixels[index] = pixels[index + 1] = pixels[index + 2] = shade;
    pixels[index + 3] = 255;
  }
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function makeStars() {
  const positions = [];
  let seed = 43109;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 520; i += 1) {
    const y = 0.06 + random() * 0.91;
    const angle = random() * Math.PI * 2;
    const radius = Math.sqrt(1 - y * y);
    positions.push(Math.cos(angle) * radius * 1450, y * 1450, Math.sin(angle) * radius * 1450);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({ color: 0xc3d8ec, size: 1.8, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false });
  const stars = new THREE.Points(geometry, material);
  stars.frustumCulled = false;
  stars.renderOrder = -999;
  return stars;
}

export function createAtmosphere(scene) {
  const uniforms = {
    zenith: { value: new THREE.Color() }, middle: { value: new THREE.Color() }, horizon: { value: new THREE.Color() },
    sunDirection: { value: new THREE.Vector3() }, moonDirection: { value: new THREE.Vector3() },
    sunVisibility: { value: 0 }, moonVisibility: { value: 0 },
    cloudMap: { value: makeCloudTexture() }, cloudOffset: { value: 0 },
  };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms,
    vertexShader: 'varying vec3 vDirection; void main() { vDirection = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vDirection;
      uniform vec3 zenith, middle, horizon, sunDirection, moonDirection;
      uniform float sunVisibility, moonVisibility, cloudOffset;
      uniform sampler2D cloudMap;
      void main() {
        vec3 direction = normalize(vDirection);
        float height = direction.y;
        vec3 color = mix(horizon, middle, smoothstep(-0.04, 0.24, height));
        color = mix(color, zenith, smoothstep(0.18, 0.8, height));
        vec2 cloudUV = direction.xz / (max(height, 0.04) + 0.20) * 0.52 + vec2(cloudOffset, 0.12);
        float cloud = smoothstep(0.46, 0.64, texture2D(cloudMap, cloudUV).r);
        cloud *= smoothstep(0.04, 0.23, height) * mix(0.08, 0.78, sunVisibility);
        float sunset = 1.0 - smoothstep(0.08, 0.7, sunDirection.y);
        vec3 cloudColor = mix(vec3(1.0, 1.04, 1.08), vec3(0.94, 0.62, 0.50), sunset * 0.55);
        color = mix(color, cloudColor, cloud);
        float sunDot = max(dot(direction, sunDirection), 0.0);
        float moonDot = max(dot(direction, moonDirection), 0.0);
        float sun = smoothstep(0.99972, 0.99985, sunDot) + pow(sunDot, 40.0) * 0.16;
        float moon = smoothstep(0.99975, 0.99987, moonDot);
        color += vec3(1.0, 0.75, 0.50) * sun * sunVisibility;
        color += vec3(0.55, 0.70, 0.85) * moon * moonVisibility;
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sky.frustumCulled = false;
  sky.renderOrder = -1000;
  const stars = makeStars();
  sky.add(stars);
  scene.add(sky);
  scene.fog = new THREE.FogExp2(0xb9dff2, 0.0010);
  const hemisphere = new THREE.HemisphereLight(0xc9e8ff, 0x6b747e, 1.9);
  scene.add(hemisphere);
  const sun = new THREE.DirectionalLight(0xffd4b4, 2.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -145, right: 145, top: 145, bottom: -145, near: 1, far: 350 });
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight(0x9bcff5, 0.9);
  fill.position.set(40, 50, -80);
  scene.add(fill);
  let hours = 12, previousPhase = -1, dirty = true, rain = 0, night = 0;
  const fog = new THREE.Color(), sunlight = new THREE.Color(), storm = new THREE.Color(), lightDirection = new THREE.Vector3();

  function refresh() {
    const next = PHASES.findIndex((phase) => phase.hour > hours);
    const a = PHASES[next - 1], b = PHASES[next];
    const fraction = (hours - a.hour) / (b.hour - a.hour);
    const t = fraction * fraction * (3 - 2 * fraction);
    for (const [uniform, key] of [['zenith', 'zenith'], ['middle', 'sky'], ['horizon', 'horizon']]) {
      const first = a[key], second = b[key];
      uniforms[uniform].value.setRGB(
        THREE.MathUtils.lerp(first[0], second[0], t),
        THREE.MathUtils.lerp(first[1], second[1], t),
        THREE.MathUtils.lerp(first[2], second[2], t),
      );
    }
    scene.fog.color.copy(fog.copy(a.fogColor).lerp(b.fogColor, t));
    sun.color.copy(sunlight.copy(a.lightColor).lerp(b.lightColor, t));
    hemisphere.intensity = THREE.MathUtils.lerp(a.hemi, b.hemi, t);
    sun.intensity = THREE.MathUtils.lerp(a.sun, b.sun, t);
    fill.intensity = THREE.MathUtils.lerp(a.fill, b.fill, t);
    night = THREE.MathUtils.lerp(a.stars, b.stars, t) / 0.8;
    stars.material.opacity = night * 0.8 * (1 - rain);
    scene.environmentIntensity = THREE.MathUtils.lerp(0.32, 0.08, night) * (1 - rain * 0.35);
    const angle = (hours - 6) * Math.PI / 12;
    uniforms.sunDirection.value.set(Math.cos(angle), Math.sin(angle), -0.3).normalize();
    uniforms.moonDirection.value.copy(uniforms.sunDirection.value).negate();
    uniforms.sunVisibility.value = THREE.MathUtils.smoothstep(uniforms.sunDirection.value.y, -0.03, 0.08);
    uniforms.moonVisibility.value = stars.material.opacity * THREE.MathUtils.smoothstep(uniforms.moonDirection.value.y, -0.03, 0.08);
    const daylight = 0.16 + 0.84 * uniforms.sunVisibility.value;
    uniforms.zenith.value.lerp(storm.setRGB(0.10 * daylight, 0.14 * daylight, 0.17 * daylight), rain * 0.9);
    uniforms.middle.value.lerp(storm.setRGB(0.29 * daylight, 0.34 * daylight, 0.36 * daylight), rain * 0.82);
    uniforms.horizon.value.lerp(storm.setRGB(0.42 * daylight, 0.45 * daylight, 0.46 * daylight), rain * 0.74);
    scene.fog.color.lerp(storm.setRGB(0.26 * daylight, 0.30 * daylight, 0.33 * daylight), rain * 0.65);
    hemisphere.intensity *= 1 - rain * 0.25;
    sun.intensity *= 1 - rain * 0.65;
    fill.intensity *= 1 - rain * 0.3;
    uniforms.sunVisibility.value *= 1 - rain * 0.9;
    lightDirection.copy(uniforms.sunDirection.value.y > 0 ? uniforms.sunDirection.value : uniforms.moonDirection.value);
  }
  refresh();
  return {
    sky,
    get hours() { return hours; },
    get night() { return night; },
    advance() {
      const stops = [7, 12, 17, 21];
      hours = stops.find((hour) => hour > hours + 0.02) ?? stops[0];
      dirty = true;
      refresh();
    },
    update(delta, weather = 0) {
      rain = weather;
      hours = (hours + delta * 24 / DAY_SECONDS) % 24;
      uniforms.cloudOffset.value = (uniforms.cloudOffset.value + delta * 0.0007) % 1;
      refresh();
      const phase = Math.floor(hours * 4);
      const shadowsChanged = dirty || phase !== previousPhase;
      previousPhase = phase;
      dirty = false;
      return shadowsChanged;
    },
    positionSun(position) {
      sun.position.set(position.x + lightDirection.x * 150, Math.max(35, lightDirection.y * 150), position.z + lightDirection.z * 150);
      sun.target.position.set(position.x, 0, position.z);
      sun.target.updateMatrixWorld();
    },
  };
}
