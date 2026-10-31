import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createControls } from '../src/city/controls.js';
import { createCameraRig } from '../src/city/camera.js';
import { createCityHotel } from '../src/city/city-hotel.js';
import { createHotelSkyLift, hotelLayeredArea, HOTEL_LOBBY_HEIGHT, HOTEL_LOBBY_ROOF, HOTEL_SKY_HEIGHT, HOTEL_ROOF_HEIGHT, HOTEL_CROWN_HEIGHT } from '../src/city/hotel-sky-lift.js';
import { isWalkable } from '../src/city/navigation.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) },
  { get: (target, key) => key in target ? target[key] : noop, set: () => true });
class Surface extends EventTarget {
  style = {};
  hidden = false;
  querySelector() { return { textContent: '' }; }
  setPointerCapture() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
}
function fixture() {
  globalThis.window = new Surface(); window.innerHeight = 800;
  globalThis.document = { pointerLockElement: null, createElement: () => ({ getContext: () => context }) };
  globalThis.matchMedia = () => ({ matches: false });
  const hotel = createCityHotel(), lift = createHotelSkyLift(0, 0), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const canvas = new Surface(), start = new Surface(), dynamic = [];
  canvas.requestPointerLock = noop;
  scene.add(hotel.group, lift.group); camera.position.set(0, HOTEL_LOBBY_HEIGHT + 1.7, 0);
  const city = { hour: 12, limit: 100, pedestrianObstacles: [], traffic: { vehicles: [] }, obstacles: hotel.colliders,
    railService: { tryBoard: () => null }, busService: { tryBoard: () => null }, towerLift: lift,
    lifts: [{ interact: () => null, movePassenger: () => { throw new Error('wrong elevator'); } }, lift],
    basketball: { interact: () => null, drop: noop }, lightArt: { interact: () => null }, arcade: { interact: () => null }, showroom: { interact: () => null }, library: { interact: () => null },
    groundHeight: (x, z) => hotelLayeredArea(x, z) ? HOTEL_LOBBY_HEIGHT : 0,
    walkSurface: (x, z, feet) => hotelLayeredArea(x, z) ? lift.walkSurface(x, z, feet) : 0,
    isLayeredArea: hotelLayeredArea, cameraSlabs: lift.cameraSlabs(), nearbyObstacles: () => hotel.colliders.concat(dynamic),
    nearbyLayerObstacles: () => lift.layerObstacles(), addDynamicObstacle(box) { dynamic.push(box); },
  };
  const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  return { hotel, lift, controls };
}
function key(type, code) {
  const event = new Event(type, { cancelable: true });
  Object.defineProperty(event, 'code', { value: code });
  window.dispatchEvent(event);
}
function walkTo(controls, x, z) {
  key('keydown', 'KeyW');
  for (let tick = 0; tick < 500 && Math.hypot(x - controls.position.x, z - controls.position.z) > 0.11; tick += 1) {
    controls.state.yaw = Math.atan2(controls.position.x - x, controls.position.z - z);
    controls.update(0.02);
  }
  key('keyup', 'KeyW');
  assert.ok(Math.hypot(x - controls.position.x, z - controls.position.z) < 0.11, `blocked before ${x}, ${z}: ${controls.position.x}, ${controls.position.z}`);
}
function arrive(lift, controls, expected) {
  let last = controls.position.y;
  for (let tick = 0; tick < 300 && !(lift.phase === 'open' && lift.height === expected); tick += 1) {
    controls.update(0.05); lift.update(0.05, controls.position, [], controls.position);
    assert.ok(Math.abs(controls.position.y - last) <= 0.326, 'the passenger jumped vertically');
    last = controls.position.y;
  }
  assert.equal(lift.phase, 'open');
  assert.equal(lift.height, expected);
  assert.ok(Math.abs(controls.position.y - expected - 1.7) < 1e-6);
}

test('the player walks from the hotel lobby into the lift, visits the sky lounge and returns', () => {
  const { hotel, lift, controls } = fixture();
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let distance = 0; distance <= 15; distance += 0.1) {
    const obstacles = hotel.colliders.concat(lift.layerObstacles().filter((box) => box.minY < 1.8 && box.maxY > 0));
    assert.ok(isWalkable(dx * distance, dz * distance, obstacles, 100), `an entrance is blocked at ${dx * distance}, ${dz * distance}`);
  }
  walkTo(controls, 2, -7.9);
  assert.equal(controls.toggleDrive(), true);
  assert.equal(controls.state.mode, 'lift');
  arrive(lift, controls, HOTEL_SKY_HEIGHT);
  walkTo(controls, 2, -6.1);
  assert.equal(controls.state.mode, 'walk');
  walkTo(controls, 0, -2);
  assert.ok(Math.abs(controls.position.y - HOTEL_SKY_HEIGHT - 1.7) < 0.01);
  walkTo(controls, 2, -7.9);
  assert.equal(controls.toggleDrive(), true);
  arrive(lift, controls, HOTEL_LOBBY_HEIGHT);
  walkTo(controls, 2, -6.1);
  assert.equal(controls.state.mode, 'walk');
  walkTo(controls, 0, 0);
});

test('lift doors reopen for a person in the doorway, and an absent cabin blocks the shaft', () => {
  const { lift, controls } = fixture();
  const person = controls.position;
  person.set(2, HOTEL_LOBBY_HEIGHT + 1.7, -7.9);
  assert.equal(controls.toggleDrive(), true);
  person.z = -6.8;
  lift.update(0.05, person, [], person);
  assert.equal(lift.phase, 'opening');
  lift.update(1.1, person, [], person);
  assert.equal(lift.phase, 'open');
  person.z = -7.9;
  assert.equal(controls.toggleDrive(), true);
  arrive(lift, controls, HOTEL_SKY_HEIGHT);
  const atGround = lift.layerObstacles().filter((box) => box.minY < 1.8 && box.maxY > 0);
  assert.equal(isWalkable(2, -7.9, atGround, 100), false, 'the empty lift shaft can be entered');
});

test('lobby furniture does not create invisible obstacles in the upper lounge', () => {
  const { hotel, lift } = fixture();
  for (let x = -4; x <= 4; x += 0.2) for (let z = -4.3; z <= 3.3; z += 0.2) {
    assert.equal(isWalkable(x, z, hotel.colliders, 100), true, `lobby obstacle blocks the upper floor at ${x.toFixed(2)}, ${z.toFixed(2)}`);
    assert.equal(lift.walkSurface(x, z, HOTEL_SKY_HEIGHT), HOTEL_SKY_HEIGHT);
  }
});

test('the moving cabin and lounge entrance have unobstructed visual paths', () => {
  const { hotel, lift } = fixture();
  hotel.group.updateMatrixWorld(true);
  for (const x of [1.1, 2, 2.9]) for (const z of [-8.7, -8.15, -7.6, -7.05]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, 5, z), new THREE.Vector3(0, 1, 0), 0, HOTEL_SKY_HEIGHT - 5);
    const hit = ray.intersectObject(hotel.group, true)[0];
    assert.equal(hit, undefined, `hotel structure crosses the lift shaft at ${x}, ${z}, ${hit?.point.y}`);
  }
  for (const y of [8, 16, 24, 32.4, 40]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(2, y, -7.9), new THREE.Vector3(0, 0, -1), 0, 1.05);
    const hit = ray.intersectObject(hotel.group, true)[0];
    assert.equal(hit, undefined, `the tower cuts through the lift cabin at height ${y}`);
  }
  lift.group.updateMatrixWorld(true);
  for (const x of [1, 1.8, 2.7, 3]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, HOTEL_SKY_HEIGHT + 1.7, -4.3), new THREE.Vector3(0, 0, -1), 0, 0.8);
    assert.ok(!ray.intersectObject(lift.group, true).length, `a window post crosses the lounge entrance at ${x}`);
  }
});

test('a distant observation hides detailed geometry without stopping the lift', () => {
  const { lift } = fixture();
  const passenger = new THREE.Vector3(2, HOTEL_LOBBY_HEIGHT + 1.7, -7.9);
  assert.equal(lift.interact(passenger).action, 'board');
  const remoteCamera = new THREE.Vector3(1000, 30, 1000);
  for (let tick = 0; tick < 40; tick += 1) lift.update(0.05, passenger, [], remoteCamera);
  assert.equal(lift.group.visible, false);
  assert.ok(lift.height > HOTEL_LOBBY_HEIGHT, 'the hidden lift stopped moving');
  lift.update(0, passenger, [], passenger);
  assert.equal(lift.group.visible, true);
  assert.ok(Math.abs(lift.group.getObjectByName('hotel lift cabin').position.y - lift.height) < 1e-6);
});

test('flight lands on real supported hotel levels instead of falling through roofs or the narrow terrace', () => {
  const { hotel, lift, controls } = fixture();
  assert.equal(lift.walkSurface(0, 0, 70), HOTEL_CROWN_HEIGHT);
  assert.equal(lift.walkSurface(0, 0, 53), HOTEL_ROOF_HEIGHT);
  assert.equal(lift.walkSurface(0, 0, 48), HOTEL_SKY_HEIGHT);
  assert.equal(lift.walkSurface(0, 0, 20), null, 'the hollow tower led straight down to the lobby');
  assert.equal(lift.walkSurface(9.25, -0.7, 70), null, 'the narrow terrace was treated as a full landing surface');
  assert.equal(lift.walkSurface(0, 8.6, 10), HOTEL_LOBBY_ROOF);
  hotel.group.updateMatrixWorld(true); lift.group.updateMatrixWorld(true);
  for (const [x, z, from, expected] of [[0, 0, 70, HOTEL_CROWN_HEIGHT], [0, 0, 54, HOTEL_ROOF_HEIGHT], [0, 0, 49.3, HOTEL_SKY_HEIGHT], [0, 8.6, 20, HOTEL_LOBBY_ROOF]]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, from, z), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObjects([hotel.group, lift.group], true)[0];
    assert.ok(hit && Math.abs(hit.point.y - expected) < 0.03, `rendered surface disagrees with landing height ${expected}`);
  }
  const passenger = new THREE.Vector3(2, HOTEL_LOBBY_HEIGHT + 1.7, -7.9);
  lift.interact(passenger);
  for (let tick = 0; tick < 100; tick += 1) lift.update(0.1, passenger, [], passenger);
  assert.equal(lift.height, HOTEL_SKY_HEIGHT);
  lift.group.updateMatrixWorld(true);
  for (const [z, feet] of [[-6.5, 51.5], [-7.9, 50.5]]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(2, feet, z), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObjects([hotel.group, lift.group], true)[0];
    const landing = lift.walkSurface(2, z, feet);
    assert.ok(hit && (landing === null || landing >= hit.point.y - 0.03), `flight would cross the roof at ${z}`);
  }
  for (const [feet, expected] of [[70, HOTEL_CROWN_HEIGHT], [53, HOTEL_ROOF_HEIGHT], [48, HOTEL_SKY_HEIGHT]]) {
    assert.equal(controls.toggleFlight(), true);
    controls.position.set(0, feet + 1.7, 0);
    assert.equal(controls.toggleFlight(), true);
    assert.ok(Math.abs(controls.position.y - expected - 1.7) < 0.01, `landed through the ${expected}m surface`);
  }
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(9.25, 71.7, -0.7);
  if (controls.toggleFlight()) {
    assert.ok(Math.hypot(controls.position.x - 9.25, controls.position.z + 0.7) > 0.3 || controls.position.y >= HOTEL_LOBBY_ROOF + 1.7,
      'flight fell through the narrow terrace to the lobby');
  } else assert.equal(controls.state.mode, 'fly');
});

test('the camera avoids the lobby sofa but can pass over it at lounge height', () => {
  const { hotel } = fixture();
  const camera = new THREE.PerspectiveCamera();
  const rig = createCameraRig(new THREE.Scene(), camera, () => hotel.colliders, 100, () => 0);
  const state = { view: 'third', mode: 'walk', yaw: Math.atan2(6.2, 5.8), pitch: 0, bodyYaw: 0, followDistance: 8.5, observing: false };
  const position = new THREE.Vector3(0, HOTEL_LOBBY_HEIGHT + 1.7, 0);
  rig.update(position, state, false, 0.05);
  const groundDistance = camera.position.distanceTo(new THREE.Vector3(position.x, position.y - 0.4, position.z));
  rig.reset(); position.y = HOTEL_SKY_HEIGHT + 1.7;
  rig.update(position, state, false, 0.05);
  const upperDistance = camera.position.distanceTo(new THREE.Vector3(position.x, position.y - 0.4, position.z));
  assert.ok(groundDistance < 8, 'the camera crossed the sofa at ground level');
  assert.ok(upperDistance > 8.4, 'the lobby sofa shortened the high-floor view');
});

test('flight cannot land through the elevator roof when the cabin is upstairs', () => {
  const { hotel, lift, controls } = fixture();
  const passenger = new THREE.Vector3(2, HOTEL_LOBBY_HEIGHT + 1.7, -7.9);
  lift.interact(passenger);
  for (let tick = 0; tick < 100; tick += 1) lift.update(0.1, passenger, [], passenger);
  assert.equal(lift.height, HOTEL_SKY_HEIGHT);
  hotel.group.updateMatrixWorld(true); lift.group.updateMatrixWorld(true);
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(2, 50.5 + 1.7, -7.9);
  if (controls.toggleFlight()) {
    const feet = controls.position.y - 1.7;
    const ray = new THREE.Raycaster(new THREE.Vector3(controls.position.x, 52.33, controls.position.z), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObjects([hotel.group, lift.group], true)[0];
    assert.ok(!hit || feet >= hit.point.y - 0.03, 'the player landed beneath a roof');
  } else assert.equal(controls.state.mode, 'fly');
});
