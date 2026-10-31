import { preloadTestAvatar } from './character-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createControls } from '../src/city/controls.js';
import { createBusPassengers } from '../src/city/bus-passengers.js';

await preloadTestAvatar();

const noop = () => {};
const context = new Proxy({}, { get: () => noop, set: () => true });
globalThis.document = { createElement: () => ({ getContext: () => context }) };
class Surface extends EventTarget {
  style = {};
  hidden = false;
  querySelector() { return { textContent: '' }; }
  setPointerCapture() {}
}

async function cityFixture() {
  const drawing = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
    get: (target, key) => key in target ? target[key] : noop,
    set: (target, key, value) => (target[key] = value, true),
  });
  globalThis.document = { baseURI: new URL('../', import.meta.url).href, pointerLockElement: null, createElement: (type) => type === 'canvas' ? { getContext: () => drawing } : {} };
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
  const { loadTreeModels } = await import('../src/city/realistic-trees.js');
  const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
  const { createCity } = await import('../src/city/world.js');
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.set(4, 1.7, 35);
  camera.lookAt(4, 1, 0);
  return { scene, city, camera };
}


test('a crowded city bus releases a passenger on the sidewalk and the player can exit', async () => {
  const { scene, city, camera } = await cityFixture();
  const start = new Surface();
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  const bus = city.busService.buses.find((item) => item.car.direction > 0);
  let time = 0;
  function frame() {
    controls.update(0.05);
    city.update(time, 0.05, controls.position, camera.position, camera);
    controls.syncPassengerCamera(0.05);
    time += 0.05;
  }
  for (let tick = 0; tick < 12000 && !(bus.phase === 'dwell' && bus.target !== bus.stops.at(-1) && bus.doors >= 0.95); tick += 1) frame();
  assert.equal(bus.target, bus.stops[0]);
  bus.model.group.updateWorldMatrix(true, false);
  const outside = bus.model.group.localToWorld(new THREE.Vector3(2.4, 0, -3.4));
  controls.position.set(outside.x, city.groundHeight(outside.x, outside.z) + 1.7, outside.z);
  assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
  controls.state.yaw = 0;
  const down = new Event('keydown'), up = new Event('keyup');
  Object.defineProperty(down, 'code', { value: 'KeyW' });
  Object.defineProperty(up, 'code', { value: 'KeyW' });
  window.dispatchEvent(down);
  for (let i = 0; i < 18; i += 1) frame();
  window.dispatchEvent(up);
  const origin = bus.car.along;
  for (let tick = 0; tick < 3000 && Math.abs(bus.car.along - origin) < 10; tick += 1) frame();
  for (let tick = 0; tick < 12000 && !(bus.phase === 'dwell' && bus.doors >= 0.95); tick += 1) frame();
  assert.equal(bus.target, bus.stops[1]);
  const rider = bus.riders[0], startTime = time;
  assert.ok(rider && rider.transit.phase === 'exit');
  let outsideAt, releaseAt, exitAt, minGap = Infinity, nearestOther = Infinity;
  const gap = (person, box) => {
    const dx = Math.max(box.minX - person.x, 0, person.x - box.maxX);
    const dz = Math.max(box.minZ - person.z, 0, person.z - box.maxZ);
    return Math.hypot(dx, dz) - 0.25;
  };
  for (let tick = 0; tick < 800 && exitAt === undefined; tick += 1) {
    if (outsideAt === undefined && gap(rider, bus.car.obstacle) >= 0 && rider.ground < 0.1) outsideAt = time - startTime;
    if (!rider.transit && releaseAt === undefined) releaseAt = time - startTime;
    if (releaseAt !== undefined) minGap = Math.min(minGap, gap(rider, bus.car.obstacle));
    for (const other of city.pedestrianObstacles) {
      if (other === rider.obstacle) continue;
      const x = (other.minX + other.maxX) / 2, z = (other.minZ + other.maxZ) / 2;
      if (rider.ground < 0.1 && gap(rider, bus.car.obstacle) >= 0) nearestOther = Math.min(nearestOther, Math.hypot(rider.x - x, rider.z - z));
    }
    if (tick % 10 === 0 && controls.toggleDrive()) { exitAt = time - startTime; break; }
    frame();
  }
  assert.ok(exitAt !== undefined && releaseAt !== undefined, 'the player or NPC could not leave');
  assert.ok(releaseAt - outsideAt <= 0.5, 'a person already on the sidewalk held the door');
  assert.ok(exitAt < 6, 'the player was held in the bus by the cleared passenger');
  assert.ok(minGap >= 0.25, 'released NPC is too close to the bus');
  assert.ok(Number.isFinite(nearestOther), 'the crowded platform was not reproduced');
  assert.ok(nearestOther >= 0.8 - 1e-6, 'the passenger overlapped another pedestrian');
  assert.ok(Math.hypot(controls.position.x - rider.x, controls.position.z - rider.z) >= 0.59, 'the player exited into a pedestrian');
  assert.ok(city.pedestrianObstacles.includes(rider.obstacle), 'the released person lost their collision obstacle');
  controls.position.set(110, 1.7, -22.5);
  let departed = false;
  for (let tick = 0; tick < 900; tick += 1) {
    frame();
    if (city.pedestrianObstacles.includes(rider.obstacle)) assert.ok(gap(rider, bus.car.obstacle) >= 0, 'the bus drove through its former passenger');
    if (bus.phase === 'running' && bus.car.along > -12) { departed = true; break; }
  }
  assert.ok(departed, 'the bus did not leave after the passenger cleared the stop');
});

function blockedPassenger(direction, localX, height) {
  const group = new THREE.Group();
  const fixed = 135 - direction * 6.35, along = -22.5, door = -3.4;
  group.position.set(fixed, 0, along);
  group.rotation.y = direction > 0 ? Math.PI : 0;
  group.updateMatrixWorld(true);
  const stops = [{ name: 'first' }, { name: 'middle' }, { name: 'terminal' }];
  const bus = { model: { group }, stops, target: stops[2], phase: 'dwell', doors: 1,
    car: { road: 135, direction, obstacle: { minX: fixed - 1.55, maxX: fixed + 1.55, minZ: along - 5.65, maxZ: along + 5.65 } } };
  const location = group.localToWorld(new THREE.Vector3(localX, height, door));
  const person = { active: true, opacity: 1, x: location.x, ground: location.y, z: location.z, speed: 1.1, phoneInterval: 20, obstacle: {} };
  person.transit = { bus, phase: 'exit', destination: stops[2], points: [new THREE.Vector3(3, 0, door)], index: 0, blocked: 0, switched: true };
  bus.riders = [person];
  bus.exchange = person;
  const player = group.localToWorld(new THREE.Vector3(localX + 0.8, 1.7, door));
  const passengers = createBusPassengers([person], { obstaclesAt: () => [bus.car.obstacle], groundAt: () => 0, limit: 1079 });
  return { passengers, person, player, bus, stops };
}

for (const direction of [-1, 1]) test(`a blocked terminal passenger remains protected outside the ${direction} bus until safely on the sidewalk`, () => {
  const { passengers, person, player, bus, stops } = blockedPassenger(direction, 1.85, 0);
  assert.equal(passengers.insideVehicle(person), false, 'the test passenger must already be outside the bus');
  passengers.update(person, 0.1, player);
  assert.ok(person.transit && bus.exchange === person, 'the passenger was released onto the road edge');
  for (let tick = 0; tick < 160 && person.transit.phase !== 'ride'; tick += 1) passengers.update(person, 0.1, player);
  assert.equal(person.transit.phase, 'ride', 'the blocked passenger did not retreat to the bus');
  assert.equal(person.transit.destination, stops[0], 'a passenger blocked at the terminal lost the return trip');
  assert.equal(bus.riders[0], person);
  assert.equal(bus.exchange, null);
});

test('a person above the sidewalk is not released while their landing is blocked', () => {
  const { passengers, person, player, bus } = blockedPassenger(1, 2.4, 0.3);
  assert.equal(passengers.insideVehicle(person), false);
  passengers.update(person, 0.1, player);
  assert.ok(person.transit && bus.exchange === person, 'an airborne passenger was released before reaching the ground');
});
