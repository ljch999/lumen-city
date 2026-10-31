import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createNovaTower } from '../src/city/buildings.js';
import { NOVA_LOBBY } from '../src/city/nova-city-lobby.js';
import { createControls } from '../src/city/controls.js';
import { cityPlaces } from '../src/city/city-places.js';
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

function fixture() {
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), start = new Surface();
  camera.position.set(4, 1.7, 35);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  return { scene, city, camera, controls };
}
function key(type, code) {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function walkUntil(controls, code, arrived) {
  key('keydown', code);
  for (let i = 0; i < 250 && !arrived(); i += 1) controls.update(0.05);
  key('keyup', code);
  assert.ok(arrived(), `walk was blocked at ${controls.position.toArray()}`);
}

test('both street entrances are visually open while the lobby walls and furnishings remain solid', () => {
  const building = createNovaTower();
  building.group.updateMatrixWorld(true);
  const entranceRays = [
    [new THREE.Vector3(0, 1.7, 12), new THREE.Vector3(0, 0, -1)],
    [new THREE.Vector3(-12, 1.7, 0), new THREE.Vector3(1, 0, 0)],
  ];
  for (const [origin, direction] of entranceRays) {
    const hit = new THREE.Raycaster(origin, direction).intersectObject(building.group, true)[0];
    assert.ok(hit && hit.distance > 15, 'a visible surface closes an entrance');
  }
  for (const [x, z] of [[0, 9.7], [-10.5, 0], [0, 0], [-4.5, -3.5]]) assert.equal(isWalkable(x, z, building.colliders, 100), true);
  for (const [x, z] of [[5, 9.7], [-10.5, 5], [10.5, 0], [0, -9.65], [-4.5, -5.1], [6.6, 3], [4.65, 0.7]]) {
    assert.equal(isWalkable(x, z, building.colliders, 100), false, `visible wall or furniture has no collision at ${x}, ${z}`);
  }
  for (const route of building.routes) for (let i = 1; i < route.points.length; i += 1) {
    const a = route.points[i - 1], b = route.points[i], count = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
    for (let j = 0; j <= count; j += 1) {
      const x = THREE.MathUtils.lerp(a.x, b.x, j / count), z = THREE.MathUtils.lerp(a.z, b.z, j / count);
      assert.ok(isWalkable(x, z, building.colliders, 100), `visitor route intersects furniture at ${x}, ${z}`);
    }
  }
});

test('a player walks in and out through both doors from the actual city sidewalks', () => {
  const { city, controls } = fixture(), site = NOVA_LOBBY;
  const place = cityPlaces(city).find(([name]) => name === 'NOVA 城市客厅·入口');
  assert.deepEqual(place.slice(1, 3), [site.x, site.z + 10.8]);
  assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  controls.state.yaw = 0;
  walkUntil(controls, 'KeyW', () => controls.position.z < site.z - 4);
  walkUntil(controls, 'KeyS', () => controls.position.z > site.z + 10.8);
  assert.equal(controls.travelTo(site.x - 11.2, site.z), true);
  controls.state.yaw = -Math.PI / 2;
  walkUntil(controls, 'KeyW', () => controls.position.x > site.x - 5);
  walkUntil(controls, 'KeyS', () => controls.position.x < site.x - 10.8);
});

test('the lobby and canopies shelter rain while flight and observation avoid the upper tower', () => {
  const { city, camera, controls } = fixture(), site = NOVA_LOBBY;
  const player = controls.position.clone(); city.toggleWeather();
  for (const [x, z, sheltered] of [[0, 0, true], [0, 10.2, true], [-10.65, 0, true], [0, 12.1, false]]) {
    camera.position.set(site.x + x, 1.7, site.z + z);
    city.update(0.5, 0.1, player, camera.position, camera);
    assert.equal(city.underRainRoof, sheltered, `wrong rain shelter at ${x}, ${z}`);
  }
  assert.equal(city.walkSurface(site.x, site.z, 0), 0);
  assert.equal(city.walkSurface(site.x, site.z, 8), null, 'the atrium roof became a walkable floor');
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(site.x + 25, 8, site.z);
  assert.equal(controls.travelTo(site.x, site.z), true);
  assert.ok(Math.hypot(controls.position.x - site.x, controls.position.z - site.z) > 7.5, 'flight map travel entered the solid tower');
  controls.position.set(site.x + 25, 8, site.z);
  assert.equal(controls.travelTo(site.x + 10, site.z), true);
  assert.ok(Math.abs(controls.position.x - site.x - 10) < 0.1, 'flight avoided clear air outside the rounded tower');
  assert.equal(controls.toggleObservation(), true);
  camera.position.y = 15;
  assert.equal(controls.travelTo(site.x, site.z), true);
  const upper = city.nearbyLayerObstacles(camera.position.x, camera.position.z).filter((box) => box.kind === 'building' && box.minY < 15 && box.maxY > 15);
  assert.ok(isWalkable(camera.position.x, camera.position.z, upper, city.limit), 'observer map travel entered the tower');
});

test('the flying follow camera stays in clear air and cannot pass through the upper facade', () => {
  const { camera, controls } = fixture(), site = NOVA_LOBBY;
  assert.equal(controls.toggleFlight(), true);
  controls.toggleView();
  controls.position.set(site.x - 9.5, 8, site.z);
  controls.state.pitch = 0;
  controls.state.yaw = -Math.PI / 2;
  for (let frame = 0; frame < 30; frame += 1) controls.update(0.05);
  assert.ok(camera.position.x < controls.position.x - 3, 'the follow camera was blocked by empty air');
  controls.state.yaw = Math.PI / 2;
  for (let frame = 0; frame < 30; frame += 1) controls.update(0.05);
  assert.ok(camera.position.x < site.x - 8.3, 'the follow camera passed through the upper tower');
});

test('the indoor overview remains below the roof and recovers after the player exits', () => {
  const { camera, controls } = fixture(), site = NOVA_LOBBY;
  assert.equal(controls.travelTo(site.x, site.z + 5), true);
  controls.state.yaw = 0;
  controls.toggleFlightOverview();
  for (let frame = 0; frame < 30; frame += 1) controls.update(0.05);
  assert.ok(camera.position.y < site.ceiling, 'the indoor camera passed through the lobby roof');
  walkUntil(controls, 'KeyS', () => controls.position.z > site.z + 13);
  for (let frame = 0; frame < 30; frame += 1) controls.update(0.05);
  assert.ok(camera.getWorldDirection(new THREE.Vector3()).y < -0.995, 'the outdoor overview did not recover');
});

test('a real visitor reaches the reception, pauses, and returns to the sidewalk', () => {
  const { city, camera } = fixture(), site = NOVA_LOBBY;
  const player = new THREE.Vector3(site.x + 14, 1.7, site.z + 10);
  camera.position.copy(player);
  const arrivals = new Set();
  let visitor = null, dwell = 0, departed = false;
  for (let tick = 0; tick < 7000 && !departed; tick += 1) {
    city.update(tick * 0.1, 0.1, player, camera.position, camera);
    for (const person of city.pedestrianObstacles) {
      const x = (person.minX + person.maxX) / 2, z = (person.minZ + person.maxZ) / 2;
      if (z > site.z + 10.8 && Math.abs(x - site.x) < 1) arrivals.add(person);
      if (arrivals.has(person) && Math.hypot(x - (site.x - 4.5), z - (site.z - 3.5)) < 0.08) { visitor = person; dwell += 1; }
      if (person === visitor && z > site.z + 10.8) departed = true;
    }
  }
  assert.ok(visitor && dwell >= 20, 'no visitor reached reception and paused');
  assert.equal(departed, true, 'the visitor did not return to the sidewalk');
});
