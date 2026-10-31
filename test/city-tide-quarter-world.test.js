import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { preloadTestAvatar } from './character-fixture.js';
import { createControls } from '../src/city/controls.js';
import { createTideQuarter } from '../src/city/tide-quarter.js';
import { isWalkable } from '../src/city/navigation.js';
import { roadWidth } from '../src/city/districts.js';

await preloadTestAvatar();

class Surface extends EventTarget {
  style = {};
  hidden = false;
  querySelector() { return { textContent: '' }; }
  setPointerCapture() {}
}

const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop,
  set: (target, key, value) => (target[key] = value, true),
});
globalThis.document = { baseURI: new URL('../', import.meta.url).href, pointerLockElement: null, createElement: () => ({ getContext: () => context }) };
globalThis.window = new Surface();
window.innerHeight = 800;
globalThis.matchMedia = () => ({ matches: false });
THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
GLTFLoader.prototype.loadAsync = async function (url) {
  const bytes = fs.readFileSync(fileURLToPath(url).replace('/city-assets/', '/public/city-assets/'));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
};
const [{ loadTreeModels }, { loadUrbanLandmarks }, { createCity }] = await Promise.all([
  import('../src/city/realistic-trees.js'), import('../src/city/urban-landmarks.js'), import('../src/city/world.js'),
]);
await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
const LOCATIONS = [['tideLab', 292.5, 382.5], ['tideCafe', 337.5, 382.5], ['tidePlaza', 292.5, 427.5], ['tideGallery', 337.5, 427.5]];

function setup() {
  const scene = new THREE.Scene(), city = createCity(scene);
  const sites = LOCATIONS.map(([type, x, z]) => {
    const record = city.buildings.find((item) => item.type === type);
    assert.ok(record && record.x === x && record.z === z && record.rotation === Math.PI && record.scaleX === 1 && record.scaleZ === 1, `${type} missing or misplaced`);
    return { record, model: createTideQuarter(type) };
  });
  return { city, scene, sites };
}

test('four district venues connect to real sidewalks without obstructing existing roads or entrances', () => {
  const { city, sites } = setup();
  for (const { record, model } of sites) {
    for (const route of model.routes) for (let i = 1; i < route.points.length; i += 1) {
      const a = route.points[i - 1], b = route.points[i], steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
      for (let step = 0; step <= steps; step += 1) {
        const x = record.x - THREE.MathUtils.lerp(a.x, b.x, step / steps), z = record.z - THREE.MathUtils.lerp(a.z, b.z, step / steps);
        const nearby = city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle');
        assert.ok(isWalkable(x, z, nearby, city.limit), `${record.type} route blocked at ${x.toFixed(2)}, ${z.toFixed(2)}`);
        assert.notEqual(city.groundHeight(x, z), null);
        const xRoad = Math.round(x / 45) * 45, zRoad = Math.round(z / 45) * 45;
        assert.ok(Math.abs(x - xRoad) > roadWidth(xRoad) / 2 && Math.abs(z - zRoad) > roadWidth(zRoad) / 2,
          `${record.type} route enters the motor lane at ${x.toFixed(2)}, ${z.toFixed(2)}`);
      }
    }
    const entrance = record.entrancePassages[0];
    for (const obstacle of city.obstacles.filter((item) => item.kind === 'transit-stop')) {
      assert.ok(obstacle.maxX <= entrance.minX || obstacle.minX >= entrance.maxX || obstacle.maxZ <= entrance.minZ || obstacle.minZ >= entrance.maxZ,
        `a transit shelter blocks ${record.type}`);
    }
    const localX = record.type === 'tidePlaza' ? -5.75 : 0, localZ = record.type === 'tidePlaza' ? -3.5 : 2;
    assert.equal(city.walkSurface(record.x - localX, record.z - localZ, 0), 0);
    assert.equal(city.walkSurface(record.x - localX, record.z - localZ, 20), null, `${record.type} roof was ignored`);
  }
  const street = (x, z) => city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle');
  for (let coordinate = 362; coordinate <= 448; coordinate += 0.5) {
    assert.ok(isWalkable(315, coordinate, street(315, coordinate), city.limit), `north-south road blocked at ${coordinate}`);
  }
  for (let coordinate = 272; coordinate <= 358; coordinate += 0.5) {
    assert.ok(isWalkable(coordinate, 405, street(coordinate, 405), city.limit), `east-west road blocked at ${coordinate}`);
  }
});

test('visitors enter the real district venues, pause and return to the sidewalk', () => {
  const { city, sites } = setup();
  const player = new THREE.Vector3(0, 1.7, 0), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.set(315, 5, 405);
  const outside = new Set(), entered = new Set(), reached = new Map(), dwell = new Map(), departed = new Set();
  const key = (type, index) => `${type}:${index}`;
  for (let tick = 0; tick < 10000 && departed.size < 8; tick += 1) {
    city.update(tick * 0.1, 0.1, player, camera.position, camera, camera.position);
    for (const { record, model } of sites) for (const person of city.pedestrianObstacles) {
      const x = record.x - (person.minX + person.maxX) / 2, z = record.z - (person.minZ + person.maxZ) / 2;
      if (Math.abs(x) > 12 || z < -10 || z > 15) continue;
      if (Math.abs(x) < 1.4 && z > 11.8 && z < 14) outside.add(person);
      if (outside.has(person) && Math.abs(x) < 1.4 && z < 8.8) entered.add(person);
      for (const [index, route] of model.routes.entries()) {
        const id = key(record.type, index), end = route.points.at(-1);
        if (entered.has(person) && Math.hypot(x - end.x, z - end.z) < 0.08) {
          reached.set(id, person); dwell.set(id, (dwell.get(id) || 0) + 1);
        }
        if (reached.get(id) === person && z > 11.8) departed.add(id);
      }
    }
  }
  for (const { record, model } of sites) for (const [index] of model.routes.entries()) {
    const id = key(record.type, index);
    assert.ok(reached.has(id), `${id} did not receive a visitor`);
    assert.ok(dwell.get(id) >= 20, `${id} did not pause`);
    assert.ok(departed.has(id), `${id} did not return to the sidewalk`);
  }
});

test('the real district roofs shelter rain while open streets remain wet', () => {
  const { scene, city, sites } = setup();
  // Keep pedestrians away so umbrellas do not obscure the buildings' rain boundaries.
  const remotePlayer = new THREE.Vector3(0, 1.7, 0);
  for (const { record } of sites) {
    const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
    const localX = record.type === 'tidePlaza' ? -5.75 : 0, localZ = record.type === 'tidePlaza' ? -3.5 : 2;
    camera.position.set(record.x - localX, 2.2, record.z - localZ);
    if (!city.raining) city.toggleWeather();
    const samples = [0, 0];
    for (let tick = 0; tick < 240; tick += 1) {
      city.update(tick * 0.05, 0.05, remotePlayer, camera.position, camera, remotePlayer);
      const rain = scene.getObjectByName('city rainfall');
      if (!rain.visible) continue;
      const positions = rain.geometry.attributes.position.array;
      for (let i = 0; i < positions.length; i += 6) {
        const x = record.x - positions[i], y = positions[i + 1], z = record.z - positions[i + 2];
        if (y < 0.3 || y > 3.0) continue;
        const inside = Math.abs(x - localX) < 2 && Math.abs(z - localZ) < 2;
        const outside = Math.abs(x) < 2 && z > 13 && z < 15;
        if (!inside && !outside) continue;
        const index = inside ? 0 : 1, length = positions[i + 4] - y;
        samples[index] += 1;
        assert.ok(inside ? Math.abs(length) < 0.001 : length > 0.7,
          `${record.type} incorrect rain at ${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}`);
      }
    }
    assert.ok(samples.every((count) => count > 0), `${record.type} rainfall did not sample roof and outside: ${samples}`);
  }
});

test('both widened cafe canopy ends shelter actual raindrops while the adjacent sidewalk remains wet', () => {
  const { scene, city, sites } = setup();
  const { record } = sites.find(({ record }) => record.type === 'tideCafe');
  city.toggleWeather();
  for (const localX of [-8, 8]) {
    const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
    camera.position.set(record.x - localX, 2.2, record.z - 10.8);
    const samples = [0, 0];
    for (let tick = 0; tick < 240; tick += 1) {
      city.update(tick * 0.05, 0.05, camera.position, camera.position, camera);
      const rain = scene.getObjectByName('city rainfall');
      if (!rain.visible) continue;
      const positions = rain.geometry.attributes.position.array;
      for (let i = 0; i < positions.length; i += 6) {
        const x = record.x - positions[i], y = positions[i + 1], z = record.z - positions[i + 2];
        if (y < 0.3 || y > 3 || Math.abs(x - localX) > 1) continue;
        const underCanopy = Math.abs(z - 10.8) < 0.6;
        const outside = z > 13 && z < 15;
        if (!underCanopy && !outside) continue;
        const index = underCanopy ? 0 : 1, length = positions[i + 4] - y;
        samples[index] += 1;
        assert.ok(underCanopy ? Math.abs(length) < 0.001 : length > 0.7,
          `incorrect rain near cafe canopy end ${localX} at ${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}`);
      }
    }
    assert.equal(city.underRainRoof, true, `camera was not sheltered at cafe canopy end ${localX}`);
    assert.ok(samples.every((count) => count > 0), `rain did not sample canopy end ${localX} and adjacent sidewalk: ${samples}`);
  }
});

test('landing from above either widened cafe canopy end selects a safe place outside the roof', () => {
  const { scene, city, sites } = setup();
  const { record } = sites.find(({ record }) => record.type === 'tideCafe');
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(record.x, 1.7, record.z - 13.3);
  const start = new Surface();
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start,
    hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  for (const localX of [-8, 8]) {
    assert.equal(controls.toggleFlight(), true);
    controls.position.set(record.x - localX, 9, record.z - 10.8);
    assert.equal(controls.toggleFlight(), true, `no safe landing near cafe canopy end ${localX}`);
    const x = record.x - controls.position.x, z = record.z - controls.position.z;
    const underBuilding = Math.abs(x) <= 10.8 && z >= -9.9 && z <= 9.3;
    const underCanopy = Math.abs(x) <= 9.7 && z >= 8.85 && z <= 11.65;
    const roofHeight = underBuilding ? 6.3 : 4.48;
    assert.ok(!(underBuilding || underCanopy) || controls.position.y - 1.7 >= roofHeight,
      `landing fell below the cafe roof at local (${x.toFixed(2)}, ${z.toFixed(2)})`);
    assert.ok(isWalkable(controls.position.x, controls.position.z,
      city.nearbyObstacles(controls.position.x, controls.position.z), city.limit), 'landing overlapped a city obstacle');
  }
});
