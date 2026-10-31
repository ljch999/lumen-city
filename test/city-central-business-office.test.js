import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createCentralBusinessOffice } from '../src/city/buildings.js';
import { CENTRAL_BUSINESS_OFFICE } from '../src/city/central-business-office.js';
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
  requestPointerLock() {}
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

test('the office has a visible, walkable entrance and solid furnishings along its visitor route', () => {
  const office = createCentralBusinessOffice();
  office.group.updateMatrixWorld(true);
  for (const route of office.routes) for (let i = 1; i < route.points.length; i += 1) {
    const a = route.points[i - 1], b = route.points[i];
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
    for (let step = 0; step <= steps; step += 1) {
      const x = THREE.MathUtils.lerp(a.x, b.x, step / steps), z = THREE.MathUtils.lerp(a.z, b.z, step / steps);
      assert.ok(isWalkable(x, z, office.colliders, 100), `visitor route blocked at ${x.toFixed(2)}, ${z.toFixed(2)}`);
    }
  }
  const hit = new THREE.Raycaster(new THREE.Vector3(0, 1.7, 12), new THREE.Vector3(0, 0, -1)).intersectObject(office.group, true)[0];
  assert.ok(hit && hit.distance > 18, 'the doorway is visually blocked');
  for (const name of ['business reception desk', 'business lounge seat', 'business lounge table', 'business lobby planter']) {
    const item = office.group.getObjectByName(name), point = item.getWorldPosition(new THREE.Vector3());
    assert.equal(isWalkable(point.x, point.z, office.colliders, 100), false, `${name} has no collision`);
  }
});

test('the real city connects the office to the sidewalk and keeps the roof above the lobby', () => {
  const scene = new THREE.Scene(), city = createCity(scene), site = CENTRAL_BUSINESS_OFFICE;
  for (let localZ = 11.8; localZ >= -2.8; localZ -= 0.1) {
    const x = site.x, z = site.z - localZ;
    const obstacles = city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle');
    assert.ok(isWalkable(x, z, obstacles, city.limit), `street-to-office route blocked at ${x}, ${z}`);
    assert.equal(city.walkSurface(x, z, 0), 0);
  }
  assert.equal(city.walkSurface(site.x, site.z, 8), null, 'the roof was incorrectly marked as walkable');
  assert.equal(city.walkSurface(site.x, site.z - 8.4, 5), null, 'the canopy was incorrectly marked as walkable');
  assert.ok(city.cameraSlabs.some((slab) => slab.minX < site.x && slab.maxX > site.x && slab.minZ < site.z && slab.maxZ > site.z && Math.abs(slab.minY - site.ceiling) < 0.01));
  const camera = new THREE.PerspectiveCamera(), start = new Surface();
  camera.position.set(site.x, 1.7, site.z - 12);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(site.x + 30, 7, site.z);
  assert.equal(controls.travelTo(site.x + 4, site.z + 4), true);
  assert.ok(Math.abs(controls.position.x - site.x - 4) > 0.1 || Math.abs(controls.position.z - site.z - 4) > 0.1,
    'flight map travel entered the solid upper office');
  controls.position.set(site.x + 30, 20, site.z);
  assert.equal(controls.travelTo(site.x - 9, site.z), true);
  assert.ok(Math.abs(controls.position.x - site.x + 9) < 0.01 && Math.abs(controls.position.z - site.z) < 0.01,
    'flight map travel avoided open air beside the upper tower');
});

test('a visitor reaches reception, pauses, and returns to the street', () => {
  const scene = new THREE.Scene(), city = createCity(scene), site = CENTRAL_BUSINESS_OFFICE;
  const player = new THREE.Vector3(site.x + 14, 1.7, site.z - 8), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.copy(player);
  const arrivals = new Set();
  let visitor = null, dwell = 0, departed = false;
  for (let tick = 0; tick < 10000 && !departed; tick += 1) {
    city.update(tick * 0.1, 0.1, player, camera.position, camera);
    for (const person of city.pedestrianObstacles) {
      const x = (person.minX + person.maxX) / 2, z = (person.minZ + person.maxZ) / 2;
      if (z < site.z - 10.5 && Math.abs(x - site.x) < 1.1) arrivals.add(person);
      if (arrivals.has(person) && Math.hypot(x - (site.x + 5), z - (site.z + 2.9)) < 0.08) { visitor = person; dwell += 1; }
      if (person === visitor && z < site.z - 10.5) departed = true;
    }
  }
  assert.ok(visitor && dwell >= 20, 'no visitor reached reception and paused');
  assert.equal(departed, true, 'the visitor did not return to the street');
});

test('the lobby and canopy shelter rain without covering the adjacent sidewalk', () => {
  const scene = new THREE.Scene(), city = createCity(scene), site = CENTRAL_BUSINESS_OFFICE;
  const player = new THREE.Vector3(0, 1.7, 0), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  city.toggleWeather();
  for (const [dx, y, dz, sheltered] of [[0, 2, 0, true], [0, 2, -8.3, true], [5, 2, -8.4, false], [0, 2, -13, false],
    [-9.5, 8, 0, false], [0, 8, 0, true]]) {
    camera.position.set(site.x + dx, y, site.z + dz);
    city.update(0.5, 0.5, player, camera.position, camera);
    assert.equal(city.underRainRoof, sheltered, `incorrect shelter at ${dx}, ${y}, ${dz}`);
  }
});

test('a flying follow camera uses the open air outside the upper tower', () => {
  const scene = new THREE.Scene(), city = createCity(scene), site = CENTRAL_BUSINESS_OFFICE;
  const camera = new THREE.PerspectiveCamera(), start = new Surface();
  camera.position.set(site.x - 15, 1.7, site.z);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  assert.equal(controls.toggleFlight(), true);
  controls.toggleView();
  controls.position.set(site.x - 9.5, 8, site.z);
  controls.state.yaw = -Math.PI / 2;
  controls.state.pitch = 0;
  for (let frame = 0; frame < 30; frame += 1) controls.update(0.05);
  assert.ok(camera.position.x < controls.position.x - 3, 'an imaginary tall lobby wall blocked the flying camera');
});

test('indoor overview stays beneath the office ceiling and recovers after walking outside', () => {
  globalThis.window = new Surface(); window.innerHeight = 800;
  const scene = new THREE.Scene(), city = createCity(scene), site = CENTRAL_BUSINESS_OFFICE;
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), start = new Surface();
  camera.position.set(site.x, 1.7, site.z - 3);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  controls.state.yaw = Math.PI;
  controls.toggleFlightOverview();
  for (let frame = 0; frame < 30; frame += 1) controls.update(0.05);
  assert.ok(camera.position.y < site.ceiling, 'the indoor camera passed through the office ceiling');
  assert.ok(camera.position.distanceTo(controls.position) > 5, 'the indoor overview was pressed against the player');
  const key = (type) => { const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: 'KeyS' }); window.dispatchEvent(event); };
  key('keydown');
  for (let frame = 0; frame < 90; frame += 1) controls.update(0.05);
  key('keyup');
  assert.ok(controls.position.z < site.z - 13, 'the player could not exit the office');
  assert.ok(camera.getWorldDirection(new THREE.Vector3()).y < -0.995, 'the outdoor overview did not recover');
});
