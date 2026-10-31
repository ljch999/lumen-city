import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createParcelCenter } from '../src/city/parcel-center.js';
import { createControls } from '../src/city/controls.js';
import { isWalkable } from '../src/city/navigation.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop,
  set: (target, key, value) => (target[key] = value, true),
});
class Surface extends EventTarget {
  style = {};
  hidden = false;
  querySelector() { return { textContent: '' }; }
  setPointerCapture() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
}
globalThis.document = { baseURI: new URL('../', import.meta.url).href, pointerLockElement: null, createElement: () => ({ getContext: () => context }) };
globalThis.window = new Surface(); window.innerHeight = 800;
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

function setup() {
  const scene = new THREE.Scene(), city = createCity(scene), model = createParcelCenter();
  const site = city.buildings.find((record) => record.type === 'parcelCenter');
  assert.ok(site && site.x === -202.5 && site.z === -472.5 && site.rotation === 0, 'the parcel hub is missing or does not face its street');
  return { scene, city, model, site };
}

test('the parcel hub connects its counter and lockers to the actual street', () => {
  const { city, model, site } = setup();
  for (const route of model.routes) for (let i = 1; i < route.points.length; i += 1) {
    const a = route.points[i - 1], b = route.points[i];
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
    for (let step = 0; step <= steps; step += 1) {
      const x = site.x + THREE.MathUtils.lerp(a.x, b.x, step / steps), z = site.z + THREE.MathUtils.lerp(a.z, b.z, step / steps);
      const fixed = city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle');
      assert.ok(isWalkable(x, z, fixed, city.limit), `parcel route blocked at ${x.toFixed(2)}, ${z.toFixed(2)}`);
      assert.notEqual(city.groundHeight(x, z), null);
    }
  }
  for (let z = site.z + 13.8; z <= -455.5; z += 0.1) {
    assert.ok(isWalkable(site.x, z, city.nearbyObstacles(site.x, z).filter((box) => box.kind !== 'vehicle'), city.limit), `street approach blocked at ${z.toFixed(2)}`);
  }
  const passage = site.entrancePassages[0], stops = city.obstacles.filter((box) => box.kind === 'transit-stop');
  assert.ok(stops.length > 0, 'the city lost its transit shelters');
  assert.ok(stops.every((box) => box.maxX <= passage.minX || box.minX >= passage.maxX || box.maxZ <= passage.minZ || box.minZ >= passage.maxZ),
    'a transit shelter blocks the parcel entrance');
  assert.equal(city.walkSurface(site.x, site.z, 20), null, 'the roof was ignored by world landing');
  assert.equal(city.walkSurface(site.x, site.z + 10, 8), null, 'the canopy was ignored by world landing');
  assert.equal(city.walkSurface(site.x, site.z, 0), 0, 'the ground floor is not available');
});

test('parcel visitors enter from the sidewalk, pause at each destination and leave', () => {
  const { city, model, site } = setup();
  const player = new THREE.Vector3(site.x + 13, 1.7, site.z + 7);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000); camera.position.copy(player);
  const outside = new Set(), entered = new Set(), reached = new Map(), dwell = new Map(), departed = new Set();
  for (let tick = 0; tick < 6000 && departed.size < model.routes.length; tick += 1) {
    city.update(tick * 0.1, 0.1, player, camera.position, camera);
    for (const person of city.pedestrianObstacles) {
      const x = (person.minX + person.maxX) / 2 - site.x, z = (person.minZ + person.maxZ) / 2 - site.z;
      if (Math.abs(x) > 12 || z < -10 || z > 18) continue;
      if (Math.abs(x) < 1.5 && z > 11.8 && z < 15) outside.add(person);
      if (outside.has(person) && Math.abs(x) < 1.5 && z < 8.8) entered.add(person);
      for (const [index, route] of model.routes.entries()) {
        const end = route.points.at(-1);
        if (entered.has(person) && Math.hypot(x - end.x, z - end.z) < 0.08) {
          reached.set(index, person); dwell.set(index, (dwell.get(index) || 0) + 1);
        }
        if (reached.get(index) === person && z > 11.8) departed.add(index);
      }
    }
  }
  assert.equal(reached.size, model.routes.length, 'a parcel destination did not receive a visitor');
  assert.ok([...dwell.values()].every((ticks) => ticks >= 20), 'a visitor did not pause');
  assert.equal(departed.size, model.routes.length, 'a parcel visitor did not leave');
});

test('a parcel visitor can pass a player standing in the entrance aisle', () => {
  const { city, site } = setup();
  const player = new THREE.Vector3(site.x + 13, 1.7, site.z + 7);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000); camera.position.copy(player);
  const outside = new Set();
  let visitor, passed = false;
  for (let tick = 0; tick < 6000 && !passed; tick += 1) {
    city.update(tick * 0.1, 0.1, player, camera.position, camera);
    for (const person of city.pedestrianObstacles) {
      const x = (person.minX + person.maxX) / 2 - site.x, z = (person.minZ + person.maxZ) / 2 - site.z;
      if (!visitor && Math.abs(x + 0.8) < 0.15 && z > 11.8 && z < 14) outside.add(person);
      if (!visitor && outside.has(person) && Math.abs(x + 0.8) < 0.15 && z > 7.8 && z < 8.8) {
        visitor = person; player.set(site.x - 0.8, 1.7, site.z + 5);
      }
      if (person !== visitor) continue;
      if (z < 7.5 && z > 3) assert.ok(Math.hypot(x + 0.8, z - 5) >= 0.8 - 1e-6, 'the visitor walked into the player');
      if (x < -2 && z < 3) passed = true;
    }
  }
  assert.ok(visitor && passed, 'no parcel visitor got past the player');
});

test('rain stays outside the real parcel hall and entrance canopy', () => {
  const { scene, city, site } = setup();
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000); camera.position.set(site.x, 2.5, site.z + 8);
  city.toggleWeather();
  const samples = [0, 0, 0];
  for (let tick = 0; tick < 200; tick += 1) {
    city.update(tick * 0.05, 0.05, camera.position, camera.position, camera);
    const rain = scene.getObjectByName('city rainfall');
    if (!rain.visible) continue;
    const positions = rain.geometry.attributes.position.array;
    for (let i = 0; i < positions.length; i += 6) {
      const x = positions[i] - site.x, y = positions[i + 1], z = positions[i + 2] - site.z;
      if (y < 0.3 || y > 3.8 || Math.abs(x) > 5.5) continue;
      const area = z > -9.5 && z < 8.5 ? 0 : z > 9.25 && z < 10.9 ? 1 : z > 11.6 && z < 13.6 ? 2 : -1;
      if (area < 0) continue;
      samples[area] += 1;
      const length = positions[i + 4] - y;
      assert.ok(area === 2 ? length > 0.7 : Math.abs(length) < 0.001, `incorrect rain at ${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}`);
    }
  }
  assert.ok(samples.every((count) => count > 0), `rain did not sample all areas: ${samples}`);
});

test('flight cannot land beneath the parcel hub roof or canopy', () => {
  const { scene, city, model, site } = setup();
  model.group.position.set(site.x, 0, site.z); model.group.updateMatrixWorld(true);
  const camera = new THREE.PerspectiveCamera(), start = new Surface(), canvas = new Surface();
  canvas.requestPointerLock = noop; camera.position.set(site.x, 1.7, site.z + 14);
  const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  for (const [localZ, altitude] of [[0, 25], [10, 7]]) {
    assert.equal(controls.toggleFlight(), true);
    controls.position.set(site.x, altitude + 1.7, site.z + localZ);
    if (controls.toggleFlight()) {
      const feet = controls.position.y - 1.7;
      const ray = new THREE.Raycaster(new THREE.Vector3(controls.position.x, altitude, controls.position.z), new THREE.Vector3(0, -1, 0));
      const hit = ray.intersectObject(model.group, true)[0];
      assert.ok(!hit || feet >= hit.point.y - 0.03, 'the player landed beneath the roof');
    } else assert.equal(controls.state.mode, 'fly');
    if (controls.state.mode === 'fly') {
      controls.position.set(site.x, 1.7, site.z + 16);
      assert.equal(controls.toggleFlight(), true);
    }
  }
});
