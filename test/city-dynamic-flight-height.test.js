import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createControls } from '../src/city/controls.js';
import { createTraffic } from '../src/city/traffic.js';
import { createBusService } from '../src/city/bus-service.js';
import { createPedestrians } from '../src/city/pedestrians.js';
import { createWaterfrontCyclists } from '../src/city/waterfront-cyclists.js';
import { createBayPatrol } from '../src/city/bay-patrol.js';
import { riverCenter, RIVER_HALF_WIDTH } from '../src/city/districts.js';
import { loadDetailedPedestrianModels } from '../src/city/detailed-pedestrians.js';
import { flightBoundsFor } from '../src/city/flight-obstacle-bounds.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
const originalLoad = GLTFLoader.prototype.loadAsync;
globalThis.document = { baseURI: new URL('../', import.meta.url).href };
GLTFLoader.prototype.loadAsync = async function (url) {
  const bytes = fs.readFileSync(fileURLToPath(url).replace('/city-assets/', '/public/city-assets/'));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
};
try { await loadDetailedPedestrianModels(); }
finally { GLTFLoader.prototype.loadAsync = originalLoad; }
class Surface extends EventTarget {
  style = {}; hidden = false;
  querySelector() { return { textContent: '' }; }
  setPointerCapture() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
}
const noop = () => {};
const context = new Proxy({}, { get: () => noop, set: () => true });
globalThis.document = { pointerLockElement: null, createElement: () => ({ getContext: () => context }) };
globalThis.matchMedia = () => ({ matches: false });

function fixture(scene, traffic = { vehicles: [] }, base = 0) {
  globalThis.window = new Surface(); window.innerHeight = 800;
  const obstacles = [], people = [];
  let corridor = null;
  const city = { hour: 12, limit: 1079, obstacles, pedestrianObstacles: people, traffic,
    railService: { tryBoard: () => null }, busService: { tryBoard: () => null }, lifts: [{ interact: () => null }],
    basketball: { interact: () => null, drop: () => {} }, lightArt: { interact: () => null }, arcade: { interact: () => null }, showroom: { interact: () => null }, library: { interact: () => null },
    groundHeight(x, z) { return !corridor || x > corridor.minX && Math.abs(z - corridor.z) < 0.36 ? base : null; },
    nearbyObstacles: () => obstacles, addDynamicObstacle(box) { obstacles.push(box); } };
  const camera = new THREE.PerspectiveCamera(), start = new Surface();
  camera.position.set(4, base + 1.7, 35);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  controls.update(0);
  return { controls, city, obstacles, people, restrict(box) { corridor = { minX: box.maxX + 0.36, z: (box.minZ + box.maxZ) / 2 }; } };
}

function crossBarrier(fixture, box, base = 0, lowEye = base + 1.85) {
  const { controls } = fixture;
  const z = (box.minZ + box.maxZ) / 2;
  fixture.restrict(box);
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(box.minX - 1, lowEye, z);
  const start = performance.now();
  assert.equal(controls.toggleFlight(), false, 'a low landing moved across the obstacle');
  const lowMs = performance.now() - start;
  assert.equal(controls.state.mode, 'fly');
  controls.position.y = base + 8;
  const highStart = performance.now();
  assert.equal(controls.toggleFlight(), true, 'a high landing could not cross above the obstacle');
  const highMs = performance.now() - highStart;
  assert.ok(controls.position.x > box.maxX, 'the high landing did not reach the far side');
  console.log(`landing scan ${box.role || box.kind}: low ${lowMs.toFixed(1)} ms, high ${highMs.toFixed(1)} ms`);
}

test('offscreen traffic uses its live road pose for the low and high landing sweep', () => {
  const scene = new THREE.Scene(), traffic = createTraffic(scene, [], { limit: 1079, coastX: 450 });
  const car = traffic.vehicles[0], f = fixture(scene, traffic);
  f.obstacles.push(car.obstacle);
  car.model.position.set(0, 1000, 0);
  crossBarrier(f, car.obstacle);
  assert.ok(car.model.position.y < 5, 'the last rendered position was not refreshed');
});

test('offscreen traffic samples the actual bridge ramp position and slope', () => {
  const scene = new THREE.Scene(), traffic = createTraffic(scene, [], { limit: 1079, coastX: 450 });
  const car = traffic.vehicles[0], box = car.obstacle, f = fixture(scene, traffic);
  const along = riverCenter(car.road) + RIVER_HALF_WIDTH + 4.5 + 3, dz = along - car.along;
  car.along = along;
  box.minZ += dz; box.maxZ += dz;
  car.model.position.set(0, 1000, 0);
  f.obstacles.push(box);
  crossBarrier(f, box);
  assert.ok(car.model.position.y > 0.007 && car.model.position.y < 0.2175, 'the car did not follow the bridge ramp elevation');
  assert.ok(Math.abs(car.model.rotation.x) > 0.001, 'the car did not follow the bridge ramp pitch');
});

test('bus landing sweep uses the real bus body rather than the hidden traffic car', () => {
  const scene = new THREE.Scene(), traffic = createTraffic(scene, [], { limit: 1079, coastX: 450 });
  const stops = [-472.5, -22.5, 382.5].flatMap((z, i) => [-1, 1].map((side) => ({ road: 135, side, z, name: `stop ${i}` })));
  const buses = createBusService(scene, { traffic, stops, obstaclesAt: () => [], pedestrians: [], groundHeight: () => 0 });
  const bus = buses.buses[0], f = fixture(scene, traffic);
  f.obstacles.push(bus.car.obstacle);
  crossBarrier(f, bus.car.obstacle);
});

test('pedestrian landing sweep respects the animated person at elevated ground', () => {
  const scene = new THREE.Scene();
  const pedestrians = createPedestrians(scene, { limit: 1079, coastX: 450, obstaclesAt: () => [], trafficAspect: () => 'green', groundHeight: () => 3 });
  pedestrians.update(0, 0.2, new THREE.Vector3(0, 4.7, 0));
  assert.ok(pedestrians.obstacles.length);
  const box = pedestrians.obstacles[0], f = fixture(scene, { vehicles: [] }, 3);
  f.people.push(box);
  crossBarrier(f, box, 3);
});

test('an elevated low-detail pedestrian leaves the space beneath their feet clear', () => {
  const scene = new THREE.Scene();
  const pedestrians = createPedestrians(scene, { limit: 1079, coastX: 450, obstaclesAt: () => [], trafficAspect: () => 'green', groundHeight: () => 3 });
  pedestrians.update(0, 0.2, new THREE.Vector3(0, 4.7, 0));
  const box = pedestrians.obstacles[0];
  assert.ok(box);
  const measured = flightBoundsFor(box);
  assert.ok(measured.minY > 2 && measured.maxY < 6, `parts escaped the elevated person: ${JSON.stringify(measured)}`);
  console.log(`elevated low-detail pedestrian: ${measured.minY.toFixed(3)}..${measured.maxY.toFixed(3)} m`);
  const f = fixture(scene), z = (box.minZ + box.maxZ) / 2;
  f.people.push(box); f.restrict(box);
  assert.equal(f.controls.toggleFlight(), true);
  f.controls.position.set(box.minX - 1, 1.85, z);
  assert.equal(f.controls.toggleFlight(), true, 'the elevated person blocked the space below');
  assert.ok(f.controls.position.x > box.maxX);
});

test('a close detailed worker and helmet use their posed visible geometry during landing', () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(70, 2, 0.1, 300);
  camera.position.set(0, 4.7, 0); camera.lookAt(-10, 4, 0); camera.updateProjectionMatrix();
  const pedestrians = createPedestrians(scene, { limit: 500, coastX: 500, obstaclesAt: () => [], trafficAspect: () => 'red', canSpawn: () => false, groundHeight: () => 3,
    routes: [{ points: [{ x: 20, z: -20 }, { x: 20, z: 20 }], capacity: 1, workwear: true }] });
  pedestrians.enableDetails(camera);
  for (let i = 0; i < 20; i += 1) pedestrians.update(i * 0.05, 0.05, { x: 0, y: 4.7, z: 0 });
  assert.equal(pedestrians.obstacles.length, 1);
  const box = pedestrians.obstacles[0], x = (box.minX + box.maxX) / 2, z = (box.minZ + box.maxZ) / 2;
  camera.lookAt(x, 4, z);
  pedestrians.update(1.05, 0.05, { x: 0, y: 4.7, z: 0 });
  const actor = scene.getObjectByName('city pedestrians').children.find((child) => child.name === 'detailed pedestrian' && child.visible);
  assert.ok(actor);
  const helmet = actor.getObjectByName('worker helmet');
  assert.equal(helmet.visible, true);
  actor.updateWorldMatrix(true, true);
  const helmetTop = new THREE.Box3().setFromObject(helmet, true).max.y;
  const start = performance.now(), measured = flightBoundsFor(box), ms = performance.now() - start;
  assert.ok(measured.maxY >= helmetTop - 1e-6, 'the measured height excluded the visible helmet');
  assert.ok(measured.minY > 2 && measured.maxY < 6, `hidden parts escaped the elevated worker: ${JSON.stringify(measured)}`);
  console.log(`elevated detailed worker: ${measured.minY.toFixed(3)}..${measured.maxY.toFixed(3)} m`);
  console.log(`detailed pedestrian bounds: ${ms.toFixed(1)} ms`);
  const f = fixture(scene, { vehicles: [] }, 3);
  f.people.push(box);
  crossBarrier(f, box, 3, helmetTop + 1.7 - 0.005);
  const below = fixture(scene);
  below.people.push(box); below.restrict(box);
  const belowBounds = flightBoundsFor(box);
  assert.ok(belowBounds.minY > 2, `the worker moved below the platform: ${JSON.stringify(belowBounds)}`);
  assert.equal(below.controls.toggleFlight(), true);
  below.controls.position.set(box.minX - 1, 1.85, (box.minZ + box.maxZ) / 2);
  assert.equal(below.controls.toggleFlight(), true, 'the elevated worker blocked the space below');
  assert.ok(below.controls.position.x > box.maxX);
});

test('waterfront cyclist landing sweep includes the rider at elevated ground', () => {
  const scene = new THREE.Scene(), boxes = [];
  createWaterfrontCyclists(scene, { centerX: 150, minZ: -80, maxZ: 80, obstaclesAt: () => [], pedestrians: [], groundHeight: () => 3, registerObstacle: (box) => boxes.push(box) });
  const f = fixture(scene, { vehicles: [] }, 3);
  f.obstacles.push(boxes[0]);
  crossBarrier(f, boxes[0], 3);
});

test('a cyclist on elevated ground does not block a landing sweep beneath it', () => {
  const scene = new THREE.Scene(), boxes = [];
  createWaterfrontCyclists(scene, { centerX: 150, minZ: -80, maxZ: 80, obstaclesAt: () => [], pedestrians: [], groundHeight: () => 3, registerObstacle: (box) => boxes.push(box) });
  const f = fixture(scene), box = boxes[0], z = (box.minZ + box.maxZ) / 2;
  f.obstacles.push(box);
  f.restrict(box);
  assert.equal(f.controls.toggleFlight(), true);
  f.controls.position.set(box.minX - 1, 1.85, z);
  assert.equal(f.controls.toggleFlight(), true, 'the elevated cyclist blocked the space below');
  assert.ok(f.controls.position.x > box.maxX);
});

test('the bay patrol vehicle uses its real elevated model for landing', () => {
  const scene = new THREE.Scene(), boxes = [];
  createBayPatrol(scene, { groundHeight: () => 3, obstaclesAt: () => [], pedestrians: [], registerObstacle: (box) => boxes.push(box) });
  const f = fixture(scene, { vehicles: [] }, 3);
  f.obstacles.push(boxes[0]);
  crossBarrier(f, boxes[0], 3);
});

test('an entered and parked traffic car keeps its real obstacle and height', () => {
  const scene = new THREE.Scene(), traffic = createTraffic(scene, [], { limit: 1079, coastX: 450 });
  const car = traffic.vehicles[0], f = fixture(scene, traffic), box = car.obstacle;
  f.obstacles.push(box);
  f.controls.position.set(box.minX - 0.5, 1.7, (box.minZ + box.maxZ) / 2);
  assert.equal(f.controls.toggleDrive(), true, f.controls.state.driveNotice);
  assert.equal(f.controls.state.mode, 'drive');
  assert.equal(f.controls.toggleFlight(), false);
  assert.equal(f.controls.toggleDrive(), true, f.controls.state.driveNotice);
  assert.equal(f.controls.state.mode, 'walk');
  assert.equal(car.parked, true);
  crossBarrier(f, box);
});

for (const name of ['vehicle', 'bicycle']) test(`player ${name} is swept at its actual height after parking`, () => {
  const f = fixture(new THREE.Scene());
  const box = f.controls[name].obstacle;
  crossBarrier(f, box);
});

for (const name of ['vehicle', 'bicycle']) test(`flight remains unavailable inside player ${name} and becomes available after exit`, () => {
  const f = fixture(new THREE.Scene()), controls = f.controls;
  if (name === 'vehicle') controls.position.set(4, 1.7, 35);
  else controls.position.set(10.3, 1.7, 30);
  assert.equal(controls.toggleDrive(), true);
  assert.equal(controls.state.mode, name === 'vehicle' ? 'drive' : 'bike');
  assert.equal(controls.toggleFlight(), false);
  assert.equal(controls.toggleDrive(), true);
  assert.equal(controls.state.mode, 'walk');
  assert.equal(controls.toggleFlight(), true);
});
