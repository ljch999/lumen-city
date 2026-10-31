import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createControls } from '../src/city/controls.js';
import { ONE_LUMEN } from '../src/city/one-lumen.js';
import { NORTH_HOUSE } from '../src/city/north-house.js';
import { CENTRAL_BUSINESS_OFFICE } from '../src/city/central-business-office.js';
import { CITY_HOTEL } from '../src/city/districts.js';
import { HOTEL_SKY_HEIGHT } from '../src/city/hotel-sky-lift.js';
import { TOWER_DECK_HEIGHT } from '../src/city/central-tower-lift.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }),
  measureText: (text) => ({ width: text.length * 9 }) }, { get: (target, key) => key in target ? target[key] : noop, set: (target, key, value) => (target[key] = value, true) });
class Surface extends EventTarget {
  style = {}; hidden = false;
  querySelector() { return { textContent: '' }; }
  setPointerCapture() {}
  requestPointerLock() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
}
globalThis.document = { baseURI: new URL('../', import.meta.url).href, pointerLockElement: null, createElement: () => ({ getContext: () => context }) };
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
  globalThis.window = new Surface(); window.innerHeight = 800;
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), start = new Surface();
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start,
    hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  let time = 0;
  const step = () => {
    time += 0.05;
    controls.update(0.05);
    city.update(time, 0.05, controls.position, camera.position, camera, controls.focusPosition, false, controls.state.mode, controls.flightPath);
    controls.syncPassengerCamera(0.05);
  };
  return { scene, city, camera, controls, step };
}

function key(type, code) {
  const event = new Event(type, { cancelable: true });
  Object.defineProperty(event, 'code', { value: code });
  window.dispatchEvent(event);
}

test('an empty lift stops for a hovering or approaching flyer and blocks a fast crossing', () => {
  const { city, camera, controls, step } = fixture(), lift = city.oneLift, site = ONE_LUMEN;
  controls.position.set(site.x, site.bridgeHeight + 1.7, site.z + 6.5);
  assert.equal(controls.toggleDrive(), true);
  assert.equal(lift.phase, 'closing');
  assert.equal(controls.toggleFlight(), true);
  for (let i = 0; i < 100 && lift.height < 6; i += 1) step();
  assert.equal(lift.phase, 'travel');
  assert.ok(lift.height >= 6 && lift.height < 6.31);
  const x = site.x, z = site.z + 8.3, eye = lift.height + 6;
  assert.equal(controls.travelTo(x, z, eye), true);
  assert.ok(Math.hypot(controls.position.x - x, controls.position.z - z) < 0.01, `map relocated the sample: ${controls.position.toArray()}`);
  const before = { playerY: controls.position.y, cabinTop: lift.height + 3.1 };
  for (let i = 0; i < 6; i += 1) step();
  const cabin = lift.layerObstacles().find((box) => box.kind === 'lift-moving');
  assert.ok(cabin);
  const stationary = { playerY: controls.position.y, cabinTop: cabin.maxY, overlap: controls.position.y - 1.7 < cabin.maxY };
  assert.equal(stationary.overlap, false);
  assert.equal(controls.travelTo(x, z, lift.height + 6), true);
  assert.ok(Math.hypot(controls.position.x - x, controls.position.z - z) < 0.01);
  controls.state.flySpeed = 20; controls.setVertical(-1);
  const opposingBefore = { playerY: controls.position.y, cabinTop: lift.height + 3.1 };
  step(); controls.setVertical(0);
  const opposing = { playerY: controls.position.y, cabinTop: lift.height + 3.1,
    overlap: controls.position.y - 1.7 < lift.height + 3.1 };
  assert.equal(opposing.overlap, false);
  controls.position.set(site.x + 3, lift.height + 1.7, z);
  controls.state.yaw = Math.PI / 2; controls.state.pitch = 0; controls.state.horizontalFlight = true; controls.state.flySpeed = 120;
  const crossingBefore = controls.position.clone(), cabinBottom = lift.height;
  key('keydown', 'KeyW'); step(); key('keyup', 'KeyW');
  const crossingAfter = controls.position.clone();
  assert.ok(crossingBefore.x > site.x + 1.34 && crossingAfter.x >= site.x + 1.34 && crossingAfter.x < site.x + 1.36 &&
    crossingBefore.y + 0.2 > lift.height && crossingAfter.y - 1.7 < cabinBottom + 3.1);
  controls.position.set(site.x - 3, lift.height + 1.7, z);
  assert.equal(controls.travelTo(site.x + 5, z, lift.height + 1.7), true);
  const relocated = controls.position.clone(), beforeMap = lift.height;
  assert.ok(relocated.x > site.x + 2);
  step();
  assert.ok(lift.height > beforeMap, 'map travel was treated as motion through the cabin');
  assert.ok(Math.abs(controls.flightPath[0].from.x - relocated.x) < 1e-9);
  assert.equal(controls.toggleObservation(), true);
  camera.position.set(site.x, lift.height + 1.7, z);
  const beforeObservation = lift.height;
  step();
  assert.ok(lift.height > beforeObservation, 'the observation camera stopped the cabin');
  controls.toggleObservation();
  controls.position.set(site.x, lift.height + 3.1 + 1.7 + 0.1, z);
  assert.equal(controls.toggleObservation(), true);
  camera.position.set(site.x + 100, 100, z);
  const nearBody = lift.height;
  step();
  assert.equal(lift.height, nearBody, 'the stationary flyer was ignored during observation');
  controls.toggleObservation();
  console.log('empty lift:', JSON.stringify({ before, stationary, opposingBefore, opposing,
    crossingBefore: crossingBefore.toArray(), crossingAfter: crossingAfter.toArray(), cabinBottom, cabinAfter: lift.height }));
});

test('a registered elevator passenger continues riding with the camera', () => {
  const { city, camera, controls, step } = fixture(), lift = city.oneLift, site = ONE_LUMEN;
  controls.position.set(site.x, 1.7, site.z + 8.3);
  assert.equal(controls.toggleDrive(), true);
  assert.equal(controls.state.mode, 'lift');
  for (let i = 0; i < 200 && (lift.height < site.bridgeHeight || lift.phase !== 'open'); i += 1) {
    step();
    assert.ok(Math.abs(controls.position.y - lift.height - 1.7) < 1e-6);
    assert.ok(Math.abs(camera.position.y - controls.position.y) < 1e-6);
  }
  assert.equal(lift.phase, 'open');
  assert.equal(lift.height, site.bridgeHeight);
  key('keydown', 'KeyW');
  for (let i = 0; i < 10 && controls.state.mode === 'lift'; i += 1) step();
  key('keyup', 'KeyW');
  assert.equal(controls.state.mode, 'walk');
});

test('a flyer inside the cabin at departure holds the first moving frame without a push', () => {
  const { city, controls, step } = fixture(), lift = city.oneLift, site = ONE_LUMEN;
  controls.position.set(site.x, site.bridgeHeight + 1.7, site.z + 6.5);
  assert.equal(controls.toggleDrive(), true);
  assert.equal(controls.toggleFlight(), true);
  for (let i = 0; i < 30 && lift.openness > 0.05; i += 1) step();
  assert.equal(lift.phase, 'closing');
  controls.position.set(site.x, 1.7, site.z + 8.3);
  for (let i = 0; i < 4 && lift.phase === 'closing'; i += 1) step();
  assert.equal(lift.phase, 'travel');
  assert.equal(lift.height, 0);
  const before = controls.position.clone();
  step();
  assert.equal(lift.height, 0);
  assert.ok(controls.position.distanceTo(before) < 1e-9, 'the cabin pushed an embedded flyer');
});

test('a flyer at the doorway prevents doors closing on departure', () => {
  const { city, controls, step } = fixture(), lift = city.oneLift, site = ONE_LUMEN;
  controls.position.set(site.x, site.bridgeHeight + 1.7, site.z + 6.5);
  assert.equal(controls.toggleDrive(), true);
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(site.x, 1.7, site.z + 7.1);
  step();
  assert.equal(lift.phase, 'opening');
  assert.equal(lift.height, 0);
});

test('a rising cabin does not push a flyer through a ceiling or enclosing walls', () => {
  const { city, controls, step } = fixture(), lift = city.oneLift, site = ONE_LUMEN;
  controls.position.set(site.x, site.bridgeHeight + 1.7, site.z + 6.5);
  assert.equal(controls.toggleDrive(), true);
  assert.equal(controls.toggleFlight(), true);
  for (let i = 0; i < 100 && lift.height < 6; i += 1) step();
  const cabin = lift.movingFlightBox();
  const x = (cabin.minX + cabin.maxX) / 2, z = (cabin.minZ + cabin.maxZ) / 2;
  controls.position.set(x, cabin.maxY + 1.7 + 0.1, z);
  const ceilingY = controls.position.y + 0.3;
  const ceiling = { minX: cabin.minX - 1, maxX: cabin.maxX + 1, minZ: cabin.minZ - 1, maxZ: cabin.maxZ + 1,
    minY: ceilingY, maxY: ceilingY + 0.1, cameraMinY: ceilingY, cameraMaxY: ceilingY + 0.1, flightMaxY: ceilingY + 0.1, kind: 'building', flightSweep: true };
  const walls = [
    { minX: cabin.minX - 0.2, maxX: cabin.minX - 0.1, minZ: cabin.minZ - 0.2, maxZ: cabin.maxZ + 0.2 },
    { minX: cabin.maxX + 0.1, maxX: cabin.maxX + 0.2, minZ: cabin.minZ - 0.2, maxZ: cabin.maxZ + 0.2 },
    { minX: cabin.minX - 0.2, maxX: cabin.maxX + 0.2, minZ: cabin.minZ - 0.2, maxZ: cabin.minZ - 0.1 },
    { minX: cabin.minX - 0.2, maxX: cabin.maxX + 0.2, minZ: cabin.maxZ + 0.1, maxZ: cabin.maxZ + 0.2 },
  ].map((box) => ({ ...box, minY: cabin.maxY - 1, maxY: ceilingY + 0.1, cameraMinY: cabin.maxY - 1,
    cameraMaxY: ceilingY + 0.1, flightMaxY: ceilingY + 0.1, kind: 'building', flightSweep: true }));
  const nearby = city.nearbyLayerObstacles;
  city.nearbyLayerObstacles = (...args) => nearby(...args).concat(ceiling, walls);
  const before = lift.height;
  controls.state.flySpeed = 20; controls.setVertical(1); step(); controls.setVertical(0);
  assert.ok(controls.position.y + 0.2 < ceilingY, 'the flyer crossed the ceiling');
  assert.ok(controls.position.y - 1.7 > lift.height + 3.1, 'the cabin reached the flyer');
  assert.equal(lift.height, before, 'the cabin moved into a confined flyer');
});

test('a descending empty lift stops before reaching a hovering player below', () => {
  const { city, controls, step } = fixture(), lift = city.oneLift, site = ONE_LUMEN;
  controls.position.set(site.x, site.bridgeHeight + 1.7, site.z + 6.5);
  assert.equal(controls.toggleDrive(), true);
  assert.equal(controls.toggleFlight(), true);
  for (let i = 0; i < 200 && (lift.height < site.bridgeHeight || lift.phase !== 'open'); i += 1) step();
  assert.equal(lift.phase, 'open');
  assert.equal(lift.height, site.bridgeHeight);
  controls.position.set(site.x, 1.7, site.z + 6.5);
  assert.equal(controls.toggleFlight(), true);
  assert.equal(controls.toggleDrive(), true);
  assert.equal(lift.phase, 'closing');
  assert.equal(controls.toggleFlight(), true);
  for (let i = 0; i < 100 && lift.height > 12; i += 1) step();
  assert.equal(lift.phase, 'travel');
  const x = site.x, z = site.z + 8.3, eye = lift.height - 2;
  assert.equal(controls.travelTo(x, z, eye), true);
  assert.ok(Math.hypot(controls.position.x - x, controls.position.z - z) < 0.01);
  const before = { playerY: controls.position.y, cabinBottom: lift.height };
  for (let i = 0; i < 7; i += 1) step();
  const after = { playerY: controls.position.y, cabinBottom: lift.height,
    overlap: controls.position.y + 0.2 > lift.height };
  assert.equal(after.overlap, false);
  console.log('descending empty lift:', JSON.stringify({ before, after }));
});

test('a train yields to a player whose clipped flight path crosses its motion', () => {
  const { city, controls, step } = fixture();
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(0, 100, -400);
  const train = city.obstacles.find((box) => box.role === 'train');
  assert.ok(train);
  let movement = 0;
  for (let i = 0; i < 1600 && Math.abs(movement) < 0.6; i += 1) {
    const old = train.maxX;
    step(); movement = train.maxX - old;
  }
  assert.ok(Math.abs(movement) >= 0.6, `train did not reach test speed: ${movement}`);
  const direction = Math.sign(movement), oldFace = direction > 0 ? train.maxX : train.minX;
  controls.position.set(oldFace + direction * 0.8, train.maxY + 1.45, (train.minZ + train.maxZ) / 2);
  const before = controls.position.clone(), oldMaxY = train.maxY;
  controls.state.flySpeed = 8; controls.setVertical(1); step(); controls.setVertical(0);
  const after = controls.position.clone(), newFace = direction > 0 ? train.maxX : train.minX;
  const trainDistance = Math.abs(newFace - oldFace);
  assert.ok(trainDistance < 1e-6 && after.y - before.y > 0.39,
    `train did not yield to the crossing: ${JSON.stringify({ trainDistance, before: before.toArray(), after: after.toArray() })}`);
  console.log('train yields:', JSON.stringify({ before: before.toArray(), after: after.toArray(), oldFace, newFace, oldMaxY }));
});

test('a train yields when a fast flyer crosses its path between clear endpoints', () => {
  const { city, controls, step } = fixture();
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(0, 100, -400);
  const train = city.obstacles.find((box) => box.role === 'train');
  let movement = 0;
  for (let i = 0; i < 1600 && Math.abs(movement) < 0.6; i += 1) {
    const old = train.maxX; step(); movement = train.maxX - old;
  }
  assert.ok(Math.abs(movement) >= 0.6);
  const direction = Math.sign(movement), oldFace = direction > 0 ? train.maxX : train.minX;
  const railZ = (train.minZ + train.maxZ) / 2;
  controls.position.set(oldFace + direction * 0.8, train.maxY, railZ - 9);
  controls.state.yaw = Math.PI; controls.state.pitch = 0; controls.state.horizontalFlight = true; controls.state.flySpeed = 120;
  const start = controls.position.clone();
  key('keydown', 'ShiftLeft'); key('keydown', 'KeyW'); step(); key('keyup', 'KeyW'); key('keyup', 'ShiftLeft');
  const nextFace = direction > 0 ? train.maxX : train.minX;
  assert.ok(controls.position.z - start.z > 17.9, `crossing was blocked: ${controls.position.toArray()}`);
  assert.ok(Math.abs(nextFace - oldFace) < 1e-6, `train advanced into crossing: ${nextFace - oldFace}`);
});

test('a train stopping early for an obstacle still checks its remaining frame time', () => {
  const { city, controls, step } = fixture();
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(0, 100, -400);
  const train = city.obstacles.find((box) => box.role === 'train');
  let movement = 0;
  for (let i = 0; i < 1600 && Math.abs(movement) < 0.6; i += 1) {
    const old = train.maxX; step(); movement = train.maxX - old;
  }
  assert.ok(Math.abs(movement) >= 0.6);
  const direction = Math.sign(movement), face = direction > 0 ? train.maxX : train.minX;
  const near = face + direction * 1.251, far = near + direction * 0.1;
  city.addDynamicObstacle({ minX: Math.min(near, far), maxX: Math.max(near, far), minZ: train.minZ, maxZ: train.maxZ, kind: 'vehicle' });
  controls.position.set(face + direction * 0.5005, train.maxY + 1.5, (train.minZ + train.maxZ) / 2);
  const before = controls.position.clone();
  controls.state.flySpeed = 12; controls.setVertical(1); step(); controls.setVertical(0);
  const nextFace = direction > 0 ? train.maxX : train.minX;
  assert.ok(controls.position.y - before.y > 0.59);
  assert.ok(Math.abs(nextFace - face) < 1e-7, `train advanced before the flyer cleared: ${nextFace - face}`);
});

test('a train safely reverses after a prolonged flyer blockage and continues away', () => {
  const { city, controls, step } = fixture();
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(0, 100, -400);
  const train = city.obstacles.find((box) => box.role === 'train');
  let movement = 0;
  for (let i = 0; i < 1600 && Math.abs(movement) < 0.6; i += 1) {
    const old = train.maxX; step(); movement = train.maxX - old;
  }
  assert.ok(Math.abs(movement) >= 0.6);
  const direction = Math.sign(movement), face = direction > 0 ? train.maxX : train.minX;
  controls.position.set(face + direction * 1.7, train.maxY, (train.minZ + train.maxZ) / 2);
  let reversed = false, stationSeen = false;
  let lastStop = city.railService.stopName, lastDirection = direction;
  const history = [];
  const observe = (stage, tick, old) => {
    const stop = city.railService.stopName, moving = Math.sign(train.maxX - old);
    if (stop !== lastStop || moving && moving !== lastDirection) {
      history.push({ stage, tick, center: (train.minX + train.maxX) / 2, stop, direction: moving });
      lastStop = stop;
      if (moving) lastDirection = moving;
    }
  };
  for (let i = 0; i < 400; i += 1) {
    const old = train.maxX; step();
    observe('blocked', i, old);
    const nearestX = Math.max(train.minX, Math.min(controls.position.x, train.maxX));
    const nearestZ = Math.max(train.minZ, Math.min(controls.position.z, train.maxZ));
    assert.ok(Math.hypot(controls.position.x - nearestX, controls.position.z - nearestZ) >= 0.5, 'train hit the stationary flyer');
    if ((train.maxX - old) * direction < -0.01) reversed = true;
    if (city.railService.stopName === '中央车站') stationSeen = true;
  }
  assert.ok(reversed, 'train did not reverse after the blockage');
  controls.position.set(0, 100, -400);
  const afterBlockage = train.maxX;
  history.push({ stage: 'released', center: (train.minX + train.maxX) / 2, stop: city.railService.stopName });
  let continued = false;
  for (let i = 0; i < 400 && !continued; i += 1) {
    const old = train.maxX;
    step();
    observe('released', i, old);
    if (city.railService.stopName === '中央车站') stationSeen = true;
    continued = (train.maxX - afterBlockage) * direction < -5;
  }
  assert.ok(continued, `train failed to continue after the flyer left: ${afterBlockage} -> ${train.maxX}; ${JSON.stringify(history)}`);
  assert.ok(stationSeen, `train missed the central station after reversing: ${JSON.stringify(history)}`);
  console.log('train reversal:', JSON.stringify(history));
});

const hotelX = (CITY_HOTEL.minX + CITY_HOTEL.maxX) / 2, hotelZ = (CITY_HOTEL.minZ + CITY_HOTEL.maxZ) / 2;
for (const [name, call] of [
  ['oneLift', [ONE_LUMEN.x, ONE_LUMEN.bridgeHeight + 1.7, ONE_LUMEN.z + 6.5]],
  ['northLift', [NORTH_HOUSE.x, NORTH_HOUSE.bridgeHeight + 1.7, NORTH_HOUSE.z - 6.5]],
  ['businessLift', [CENTRAL_BUSINESS_OFFICE.x, CENTRAL_BUSINESS_OFFICE.bridgeHeight + 1.7, CENTRAL_BUSINESS_OFFICE.z + 2.5]],
  ['towerLift', [-22.5 + 2.9, TOWER_DECK_HEIGHT + 1.7, -22.5 - 8]],
  ['hotelLift', [hotelX + 2, HOTEL_SKY_HEIGHT + 1.7, hotelZ - 6.3]],
]) {
  test(`${name} protects a hovering flyer and resumes when the flyer leaves`, () => {
    const { city, controls, step } = fixture(), lift = city[name];
    controls.position.set(...call);
    assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
    assert.equal(lift.phase, 'closing', `${name} was not called: ${controls.state.driveNotice}`);
    assert.equal(controls.toggleFlight(), true);
    for (let i = 0; i < 100 && lift.height < 6; i += 1) step();
    const cabin = lift.movingFlightBox();
    assert.ok(cabin, `${name} did not start moving`);
    const x = (cabin.minX + cabin.maxX) / 2, z = (cabin.minZ + cabin.maxZ) / 2;
    controls.position.set(x, cabin.maxY + 1.7 + 1.2, z);
    for (let i = 0; i < 8; i += 1) step();
    const stalled = lift.height;
    assert.ok(lift.height + 3.1 <= controls.position.y - 1.7 + 1e-6, `${name} hit the hovering player`);
    step();
    assert.equal(lift.height, stalled, `${name} failed to wait at the player`);
    controls.position.x += 10;
    step();
    assert.ok(lift.height > stalled, `${name} did not resume after the player left`);
    const box = lift.movingFlightBox();
    controls.position.set(box.maxX + 2, lift.height + 1.7, z);
    controls.state.yaw = Math.PI / 2; controls.state.pitch = 0; controls.state.horizontalFlight = true; controls.state.flySpeed = 120;
    key('keydown', 'KeyW'); step(); key('keyup', 'KeyW');
    assert.ok(controls.position.x >= box.maxX + 0.34 && controls.position.x < box.maxX + 0.36,
      `${name} allowed a fast crossing: ${controls.position.toArray()}`);
  });
}
