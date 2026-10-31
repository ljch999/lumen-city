import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createControls } from '../src/city/controls.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();

class Surface extends EventTarget {
  style = {};
  hidden = false;
  querySelector() { return { textContent: '' }; }
  setPointerCapture() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
}
function fixture() {
  globalThis.window = new Surface(); window.innerHeight = 800;
  globalThis.document = { pointerLockElement: null };
  globalThis.matchMedia = () => ({ matches: false });
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), start = new Surface();
  camera.position.set(4, 1.7, 35);
  const city = { hour: 12, limit: 1000, obstacles: [], pedestrianObstacles: [], traffic: { vehicles: [] },
    railService: { tryBoard: () => null }, busService: { tryBoard: () => null }, lifts: [{ interact: () => null }],
    basketball: { interact: () => null, drop: () => {} }, lightArt: { interact: () => null }, arcade: { interact: () => null },
    showroom: { interact: () => null }, library: { interact: () => null }, groundHeight: () => 0,
    addDynamicObstacle(box) { this.obstacles.push(box); } };
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(),
    touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0.05);
  return { controls, camera, city };
}
function key(type, code) {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}

for (const mode of ['walk', 'fly']) test(`looking at a map point from ${mode} preserves position, supports flight and returns to the player`, () => {
  const { controls, camera } = fixture();
  if (mode === 'fly') { controls.toggleFlight(); controls.position.y = 40; }
  controls.state.yaw = 0.4; controls.state.pitch = -0.2; controls.update(0.05);
  const saved = { yaw: controls.state.yaw, pitch: controls.state.pitch, horizontal: controls.state.horizontalFlight, view: controls.state.view };
  const player = controls.position.clone(), origin = camera.position.clone(), target = new THREE.Vector3(100, 28, -40);
  controls.state.started = false;
  assert.equal(controls.lookAtWaypoint(target.x, target.z, target.y), true);
  assert.equal(controls.state.observing, true);
  assert.ok(camera.position.distanceTo(origin) < 1e-8 && controls.position.distanceTo(player) < 1e-8);
  controls.state.started = true; controls.update(0);
  const direction = target.clone().sub(origin).normalize();
  assert.ok(camera.getWorldDirection(new THREE.Vector3()).dot(direction) > 0.99999, 'the view misses the selected place');
  assert.equal(controls.toggleHorizontalFlight(), true);
  key('keydown', 'KeyW'); controls.update(0.1); key('keyup', 'KeyW');
  const movement = camera.position.clone().sub(origin).normalize();
  assert.ok(movement.dot(direction) > 0.99999, 'directional flight did not approach the selected place');
  assert.ok(controls.position.distanceTo(player) < 1e-8, 'observation moved the player');
  assert.equal(controls.toggleObservation(), true); controls.update(0);
  assert.deepEqual([controls.state.yaw, controls.state.pitch, controls.state.horizontalFlight, controls.state.view], [saved.yaw, saved.pitch, saved.horizontal, saved.view]);
  assert.ok(controls.position.distanceTo(player) < 1e-8, 'returning moved the player');
});

test('map direction uses terrain, water and selected elevated floors without moving the camera', () => {
  const { controls, camera, city } = fixture();
  city.groundHeight = (x) => x > 300 ? null : 0;
  controls.toggleObservation(); camera.position.set(0, 30, 0);
  for (const target of [[20, 0, -30, undefined], [400, 0, -30, undefined], [20, 50, -30, 50]]) {
    const [x, y, z, height] = target, origin = camera.position.clone();
    assert.equal(controls.lookAtWaypoint(x, z, height), true);
    controls.update(0);
    const direction = new THREE.Vector3(x, y, z).sub(origin).normalize();
    assert.ok(camera.getWorldDirection(new THREE.Vector3()).dot(direction) > 0.99999, 'target elevation was ignored');
    assert.ok(camera.position.distanceTo(origin) < 1e-8);
  }
  const yaw = controls.state.yaw, origin = camera.position.clone();
  assert.equal(controls.lookAtWaypoint(origin.x, origin.z, origin.y - 10), true);
  controls.update(0);
  assert.equal(controls.state.yaw, yaw, 'a vertical target changed the horizontal direction');
  assert.ok(camera.getWorldDirection(new THREE.Vector3()).y < -0.9999);
  assert.equal(controls.lookAtWaypoint(origin.x, origin.z, origin.y), false);
  assert.match(controls.state.travelNotice, /重合|位于选点/);
  assert.equal(controls.lookAtWaypoint(1001, 0), false);
  assert.match(controls.state.travelNotice, /地图范围/);
  assert.ok(camera.position.distanceTo(origin) < 1e-8);
});

test('looking away from overhead leaves the overview, while moving vehicles and lifts stay protected', () => {
  const { controls, camera } = fixture();
  const player = controls.position.clone();
  assert.equal(controls.observeFromAbove(100, 100), true);
  assert.equal(controls.state.flightOverview, true);
  const origin = camera.position.clone();
  assert.equal(controls.lookAtWaypoint(200, 100), true);
  assert.equal(controls.state.flightOverview, false);
  assert.equal(controls.state.horizontalFlight, true);
  assert.ok(camera.position.distanceTo(origin) < 1e-8);
  assert.equal(controls.toggleObservation(), true);
  assert.ok(controls.position.distanceTo(player) < 1e-8);

  controls.position.set(controls.vehicle.group.position.x + 1.5, 1.7, controls.vehicle.group.position.z);
  assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
  key('keydown', 'KeyW'); for (let i = 0; i < 20; i += 1) controls.update(0.05); key('keyup', 'KeyW');
  const drivingPlayer = controls.position.clone(), drivingCamera = camera.position.clone();
  controls.state.started = false;
  assert.equal(controls.lookAtWaypoint(200, 100), false);
  assert.match(controls.state.driveNotice, /停稳/);
  assert.equal(controls.state.observing, false);
  assert.ok(controls.position.distanceTo(drivingPlayer) < 1e-8 && camera.position.distanceTo(drivingCamera) < 1e-8);
  controls.state.started = true;
  for (let i = 0; i < 100 && Math.abs(controls.vehicle.speed) > 0.05; i += 1) controls.update(0.05);
  const stopped = controls.position.clone(), vehicle = controls.vehicle.group;
  controls.state.started = false;
  assert.equal(controls.lookAtWaypoint(200, 100), true);
  assert.equal(controls.toggleObservation(), true);
  assert.equal(controls.state.mode, 'drive');
  assert.equal(controls.vehicle.group, vehicle);
  assert.ok(controls.position.distanceTo(stopped) < 1e-8, 'observation moved a stopped vehicle');
  controls.state.mode = 'lift';
  assert.equal(controls.lookAtWaypoint(200, 100), false);
  assert.match(controls.state.driveNotice, /电梯/);
});

test('coincident points leave walking mode intact and returning from a flying overview restores it', () => {
  const { controls, camera } = fixture();
  const origin = camera.position.clone(), player = controls.position.clone(), yaw = controls.state.yaw;
  assert.equal(controls.lookAtWaypoint(origin.x, origin.z, origin.y), false);
  assert.equal(controls.state.observing, false);
  assert.equal(controls.state.yaw, yaw);
  assert.ok(camera.position.distanceTo(origin) < 1e-8 && controls.position.distanceTo(player) < 1e-8);
  assert.equal(controls.toggleFlight(), true);
  assert.equal(controls.toggleFlightOverview(), true);
  const before = controls.position.clone(), savedPitch = controls.state.pitch;
  assert.equal(controls.lookAtWaypoint(200, 100, 18), true);
  assert.equal(controls.state.observing, true);
  assert.equal(controls.toggleObservation(), true);
  assert.equal(controls.state.mode, 'fly');
  assert.equal(controls.state.flightOverview, true);
  assert.equal(controls.state.pitch, savedPitch);
  assert.ok(controls.position.distanceTo(before) < 1e-8);
});
