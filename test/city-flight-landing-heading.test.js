import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createControls } from '../src/city/controls.js';
import { isWalkable } from '../src/city/navigation.js';
import { addRailway } from '../src/city/railway.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();

class Surface extends EventTarget {
  style = {};
  hidden = false;
  querySelector() { return { textContent: '' }; }
  setPointerCapture() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
}

function makeControls(city, scene) {
  const camera = new THREE.PerspectiveCamera(), start = new Surface(), canvas = new Surface();
  camera.position.set(4, 1.7, 35);
  const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  controls.update(0);
  controls.state.yaw = 0;
  controls.state.pitch = 0;
  return { controls, camera };
}

function key(type, code) {
  const event = new Event(type, { cancelable: true });
  Object.defineProperty(event, 'code', { value: code });
  window.dispatchEvent(event);
}

for (const view of ['first', 'third']) test(`flight landing beside a wall retains the selected heading when returning to ${view} person`, () => {
  globalThis.window = new Surface(); window.innerHeight = 800;
  globalThis.document = { pointerLockElement: null };
  globalThis.matchMedia = () => ({ matches: false });
  const wall = { minX: -10, maxX: 10, minZ: 0.7, maxZ: 1, kind: 'building', cameraMaxY: 5, flightMaxY: 5 };
  const obstacles = [wall];
  const city = { limit: 1000, obstacles, pedestrianObstacles: [], traffic: { vehicles: [] }, railService: { tryBoard: () => null }, busService: { tryBoard: () => null },
    lifts: [{ interact: () => null }], basketball: { interact: () => null, drop: () => {} }, lightArt: { interact: () => null }, arcade: { interact: () => null }, showroom: { interact: () => null }, library: { interact: () => null },
    groundHeight: () => 0, nearbyObstacles: () => obstacles, addDynamicObstacle(box) { obstacles.push(box); } };
  const { controls, camera } = makeControls(city, new THREE.Scene());
  if (view === 'first') controls.toggleView();
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(0, 2.5, 0);
  controls.update(0.05);
  assert.equal(controls.toggleFlight(), true);
  assert.equal(controls.state.view, view);
  if (view === 'first') controls.toggleView();
  for (let i = 0; i < 20; i += 1) controls.update(0.05);
  assert.ok(Math.abs(controls.state.yaw) < 1e-8, `landing changed the selected heading: ${controls.state.yaw}`);
  assert.ok(camera.position.z < wall.minZ - 0.33, 'the camera crossed the wall');
  assert.ok(isWalkable(controls.position.x, controls.position.z, city.nearbyObstacles(controls.position.x, controls.position.z), city.limit));
  key('keydown', 'KeyW');
  for (let i = 0; i < 2; i += 1) controls.update(0.03);
  assert.ok(Math.abs(controls.state.yaw) < 1e-8, 'heading changed during walking');
  key('keyup', 'KeyW');
  for (let i = 0; i < 20; i += 1) controls.update(0.05);
  assert.ok(Math.abs(controls.state.yaw) > 0.1, 'automatic camera avoidance did not resume after walking');
});

test('flight landing does not shift through a wall to reach nearby ground', () => {
  globalThis.window = new Surface(); window.innerHeight = 800;
  globalThis.document = { pointerLockElement: null };
  globalThis.matchMedia = () => ({ matches: false });
  const wall = { minX: -0.25, maxX: 0.25, minZ: -2, maxZ: 2, kind: 'building', flightMaxY: 7 };
  const obstacles = [wall];
  const city = { limit: 1000, obstacles, pedestrianObstacles: [], traffic: { vehicles: [] }, railService: { tryBoard: () => null }, busService: { tryBoard: () => null },
    lifts: [{ interact: () => null }], basketball: { interact: () => null, drop: () => {} }, lightArt: { interact: () => null }, arcade: { interact: () => null }, showroom: { interact: () => null }, library: { interact: () => null },
    groundHeight: (x) => x > 1 ? 0 : null, nearbyObstacles: () => obstacles, addDynamicObstacle(box) { obstacles.push(box); } };
  const { controls } = makeControls(city, new THREE.Scene());
  assert.equal(controls.toggleFlight(), true);
  const start = new THREE.Vector3(-1, 3.5, 0); controls.position.copy(start);
  assert.equal(controls.toggleFlight(), true, 'ground around the wall should remain reachable');
  const distance = Math.hypot(controls.position.x - start.x, controls.position.z - start.z);
  const steps = Math.max(1, Math.ceil(distance / 0.05));
  for (let step = 0; step <= steps; step += 1) {
    const x = THREE.MathUtils.lerp(start.x, controls.position.x, step / steps);
    const z = THREE.MathUtils.lerp(start.z, controls.position.z, step / steps);
    assert.ok(isWalkable(x, z, [wall], city.limit), `landing crossed the wall at (${x}, ${z})`);
  }
});

test('flight landing escapes a rounded wall corner without moving deeper into it', () => {
  globalThis.window = new Surface(); window.innerHeight = 800;
  globalThis.document = { pointerLockElement: null };
  globalThis.matchMedia = () => ({ matches: false });
  const wall = { minX: 0, maxX: 1, minZ: 0, maxZ: 1, kind: 'building', flightMaxY: 7 };
  const obstacles = [wall];
  const city = { limit: 1000, obstacles, pedestrianObstacles: [], traffic: { vehicles: [] }, railService: { tryBoard: () => null }, busService: { tryBoard: () => null },
    lifts: [{ interact: () => null }], basketball: { interact: () => null, drop: () => {} }, lightArt: { interact: () => null }, arcade: { interact: () => null }, showroom: { interact: () => null }, library: { interact: () => null },
    groundHeight: (_x, z) => z > 1.5 ? 0 : null, nearbyObstacles: () => obstacles, addDynamicObstacle(box) { obstacles.push(box); } };
  const { controls } = makeControls(city, new THREE.Scene());
  assert.equal(controls.toggleFlight(), true);
  const start = new THREE.Vector3(-0.2, 3.5, -0.2); controls.position.copy(start);
  assert.equal(controls.toggleFlight(), true, 'a route out from the corner should remain available');
  const distance = Math.hypot(controls.position.x - start.x, controls.position.z - start.z);
  const steps = Math.max(1, Math.ceil(distance / 0.05)), initial = Math.hypot(start.x, start.z);
  for (let step = 0; step <= steps; step += 1) {
    const x = THREE.MathUtils.lerp(start.x, controls.position.x, step / steps);
    const z = THREE.MathUtils.lerp(start.z, controls.position.z, step / steps);
    const nearestX = Math.max(wall.minX, Math.min(x, wall.maxX)), nearestZ = Math.max(wall.minZ, Math.min(z, wall.maxZ));
    assert.ok(Math.hypot(x - nearestX, z - nearestZ) + 1e-8 >= initial, `landing moved deeper into the corner at (${x}, ${z})`);
  }
});

test('flight landing can leave a rounded corner along a tangent', () => {
  globalThis.window = new Surface(); window.innerHeight = 800;
  globalThis.document = { pointerLockElement: null };
  globalThis.matchMedia = () => ({ matches: false });
  const wall = { minX: 0, maxX: 1, minZ: 0, maxZ: 1, minY: 0, maxY: 7, kind: 'building' };
  const obstacles = [wall]; let restricted = false;
  const city = { limit: 1000, obstacles, pedestrianObstacles: [], traffic: { vehicles: [] }, railService: { tryBoard: () => null }, busService: { tryBoard: () => null },
    lifts: [{ interact: () => null }], basketball: { interact: () => null, drop: () => {} }, lightArt: { interact: () => null }, arcade: { interact: () => null }, showroom: { interact: () => null }, library: { interact: () => null },
    groundHeight: (x, z) => !restricted || x > 0.15 && x < 0.91 && z > -1.26 && z < -0.53 ? 0 : null,
    nearbyObstacles: () => obstacles, addDynamicObstacle(box) { obstacles.push(box); } };
  const { controls } = makeControls(city, new THREE.Scene());
  assert.equal(controls.toggleFlight(), true); restricted = true;
  const angle = 7 * Math.PI / 4;
  const start = new THREE.Vector3(0.25 * Math.sin(angle), 3.5, -0.25 * Math.cos(angle)); controls.position.copy(start);
  assert.equal(controls.toggleFlight(), true, 'the tangent path away from the corner should remain reachable');
  const dx = controls.position.x - start.x, dz = controls.position.z - start.z;
  assert.ok(Math.abs(dx * start.x + dz * start.z) < 1e-10, `expected a tangent path, got ${dx}, ${dz}`);
});

test('flight landing from inside a long wall cannot escape through its far end', () => {
  globalThis.window = new Surface(); window.innerHeight = 800;
  globalThis.document = { pointerLockElement: null };
  globalThis.matchMedia = () => ({ matches: false });
  const wall = { minX: 0, maxX: 10, minZ: 0, maxZ: 1, minY: 0, maxY: 7, kind: 'building' };
  const obstacles = [wall];
  const city = { limit: 1000, obstacles, pedestrianObstacles: [], traffic: { vehicles: [] }, railService: { tryBoard: () => null }, busService: { tryBoard: () => null },
    lifts: [{ interact: () => null }], basketball: { interact: () => null, drop: () => {} }, lightArt: { interact: () => null }, arcade: { interact: () => null }, showroom: { interact: () => null }, library: { interact: () => null },
    groundHeight: (x, z) => x > 10.1 || z > 10 ? 0 : null, nearbyObstacles: () => obstacles, addDynamicObstacle(box) { obstacles.push(box); } };
  const { controls } = makeControls(city, new THREE.Scene());
  assert.equal(controls.toggleFlight(), true);
  const start = new THREE.Vector3(0.5, 3.5, 0.5); controls.position.copy(start);
  assert.equal(controls.toggleFlight(), true, 'a nearby side of the wall should remain escapable');
  const dx = controls.position.x - start.x, dz = controls.position.z - start.z;
  const farFace = dx > 0 ? (wall.maxX - start.x) / dx : Infinity;
  const sideFace = Math.min(dx < 0 ? (wall.minX - start.x) / dx : Infinity,
    dz < 0 ? (wall.minZ - start.z) / dz : dz > 0 ? (wall.maxZ - start.z) / dz : Infinity);
  assert.ok(sideFace <= farFace, `landing escaped through the far end to ${controls.position.toArray()}`);
});

test('a small outward movement does not justify crossing the far end of an embedded wall', () => {
  globalThis.window = new Surface(); window.innerHeight = 800;
  globalThis.document = { pointerLockElement: null };
  globalThis.matchMedia = () => ({ matches: false });
  const wall = { minX: 0, maxX: 2.93, minZ: 0, maxZ: 1, minY: 0, maxY: 7, kind: 'building' };
  const obstacles = [wall];
  const city = { limit: 1000, obstacles, pedestrianObstacles: [], traffic: { vehicles: [] }, railService: { tryBoard: () => null }, busService: { tryBoard: () => null },
    lifts: [{ interact: () => null }], basketball: { interact: () => null, drop: () => {} }, lightArt: { interact: () => null }, arcade: { interact: () => null }, showroom: { interact: () => null }, library: { interact: () => null },
    groundHeight: (x, z) => x > 2.95 && z < 0.5 || z > 10 ? 0 : null, nearbyObstacles: () => obstacles, addDynamicObstacle(box) { obstacles.push(box); } };
  const { controls } = makeControls(city, new THREE.Scene());
  assert.equal(controls.toggleFlight(), true);
  const start = new THREE.Vector3(0.5, 3.5, 0.5); controls.position.copy(start);
  assert.equal(controls.toggleFlight(), true, 'a side of the wall should remain escapable');
  const dx = controls.position.x - start.x, dz = controls.position.z - start.z;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.002));
  let exitX;
  for (let step = 1; step <= steps; step += 1) {
    const x = start.x + dx * step / steps, z = start.z + dz * step / steps;
    if (isWalkable(x, z, [wall], city.limit)) { exitX = x; break; }
  }
  assert.ok(exitX !== undefined && exitX <= wall.maxX + 0.002, `landing was still embedded when it reached the far end: ${controls.position.toArray()}`);
});

test('a railway pole blocks low flight landing but not a flight well above it', () => {
  globalThis.window = new Surface(); window.innerHeight = 800;
  globalThis.document = { pointerLockElement: null };
  globalThis.matchMedia = () => ({ matches: false });
  const railObstacles = []; addRailway(new THREE.Scene(), railObstacles);
  const source = railObstacles[0], centerX = (source.minX + source.maxX) / 2, centerZ = (source.minZ + source.maxZ) / 2;
  const pole = { ...source, minX: source.minX - centerX, maxX: source.maxX - centerX,
    minZ: source.minZ - centerZ, maxZ: source.maxZ - centerZ };
  for (const eye of [4, 20]) {
    let restricted = false; const obstacles = [pole];
    const city = { limit: 1000, obstacles, pedestrianObstacles: [], traffic: { vehicles: [] }, railService: { tryBoard: () => null }, busService: { tryBoard: () => null },
      lifts: [{ interact: () => null }], basketball: { interact: () => null, drop: () => {} }, lightArt: { interact: () => null }, arcade: { interact: () => null }, showroom: { interact: () => null }, library: { interact: () => null },
      groundHeight: (x, z) => !restricted || x > 1 && Math.abs(z) < 0.75 ? 0 : null,
      nearbyObstacles: () => obstacles, addDynamicObstacle(box) { obstacles.push(box); } };
    const { controls } = makeControls(city, new THREE.Scene());
    assert.equal(controls.toggleFlight(), true); restricted = true; controls.position.set(-1, eye, 0);
    const landed = controls.toggleFlight();
    if (eye === 4) { assert.equal(landed, false, 'low flight crossed the pole'); assert.equal(controls.state.mode, 'fly'); }
    else { assert.equal(landed, true, 'the pole incorrectly blocked high flight'); assert.ok(Math.abs(controls.position.z) < 1e-8); }
  }
});

for (const kind of ['vehicle', 'pedestrian']) test(`flight landing checks a ${kind} with known height only when flying through that height`, () => {
  globalThis.window = new Surface(); window.innerHeight = 800;
  globalThis.document = { pointerLockElement: null };
  globalThis.matchMedia = () => ({ matches: false });
  const moving = { minX: -0.25, maxX: 0.25, minZ: -1, maxZ: 1, minY: 0, maxY: 2.2, kind };
  function dynamicCity() {
    const obstacles = kind === 'vehicle' ? [moving] : [], pedestrians = kind === 'pedestrian' ? [moving] : [];
    return { limit: 1000, obstacles, pedestrianObstacles: pedestrians, traffic: { vehicles: [] }, railService: { tryBoard: () => null }, busService: { tryBoard: () => null },
      lifts: [{ interact: () => null }], basketball: { interact: () => null, drop: () => {} }, lightArt: { interact: () => null }, arcade: { interact: () => null }, showroom: { interact: () => null }, library: { interact: () => null },
      groundHeight: (x) => x > 1 ? 0 : null, nearbyObstacles: () => obstacles, addDynamicObstacle(box) { obstacles.push(box); } };
  }
  for (const eye of [2.7, 8]) {
    const city = dynamicCity();
    const { controls } = makeControls(city, new THREE.Scene());
    assert.equal(controls.toggleFlight(), true);
    const start = new THREE.Vector3(-1, eye, 0); controls.position.copy(start);
    assert.equal(controls.toggleFlight(), true);
    if (eye === 8) { assert.ok(Math.abs(controls.position.z) < 1e-8, 'an object below blocked high flight'); continue; }
    const distance = Math.hypot(controls.position.x - start.x, controls.position.z - start.z);
    const steps = Math.max(1, Math.ceil(distance / 0.05));
    for (let step = 0; step <= steps; step += 1) {
      const x = THREE.MathUtils.lerp(start.x, controls.position.x, step / steps);
      const z = THREE.MathUtils.lerp(start.z, controls.position.z, step / steps);
      assert.ok(isWalkable(x, z, [moving], city.limit), `landing crossed a ${kind} at (${x}, ${z})`);
    }
  }
  const { controls } = makeControls(dynamicCity(), new THREE.Scene());
  assert.equal(controls.toggleFlight(), true); controls.position.set(0, 2.7, 0);
  assert.equal(controls.toggleFlight(), true, 'initial overlap should allow moving out of the obstacle');
  assert.ok(controls.position.x > 1);
});

test('flight landing beside the real gym facade retains the selected heading', async () => {
  const noop = () => {};
  const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
    get: (target, key) => key in target ? target[key] : noop,
    set: (target, key, value) => (target[key] = value, true),
  });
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
  const scene = new THREE.Scene(), city = createCity(scene), site = city.buildings.find((record) => record.type === 'pulseFitness');
  const x = site.x - 4, z = site.z + 7.15;
  const wall = city.nearbyObstacles(x, z).find((box) => box.kind === 'building' && box.minX < x && box.maxX > x && box.minZ > z && box.minZ - z < 1);
  assert.ok(wall && isWalkable(x, z, city.nearbyObstacles(x, z), city.limit));
  const { controls, camera } = makeControls(city, scene);
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(x, 3, z);
  controls.update(0.05);
  assert.equal(controls.toggleFlight(), true);
  controls.update(0.05);
  assert.ok(Math.abs(controls.state.yaw) < 1e-8, `the real glass facade changed the landing heading: ${controls.state.yaw}`);
  assert.ok(camera.position.z < wall.minZ - 0.33, 'the camera passed through the real glass facade');
});
