import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { preloadTestAvatar } from './character-fixture.js';
import { createControls } from '../src/city/controls.js';

await preloadTestAvatar();

class Surface extends EventTarget {
  style = {};
  hidden = false;
  querySelector() { return { textContent: '' }; }
  setPointerCapture() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
}
function fixture() {
  globalThis.window = new Surface();
  window.innerHeight = 800;
  globalThis.document = { pointerLockElement: null };
  globalThis.matchMedia = () => ({ matches: false });
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), start = new Surface();
  camera.position.set(4, 1.7, 35);
  const obstacles = [{ minX: 290, maxX: 310, minZ: -210, maxZ: -190, kind: 'building', flightMaxY: 420 }];
  const city = { hour: 12, limit: 1000, obstacles, pedestrianObstacles: [], traffic: { vehicles: [] },
    railService: { tryBoard: () => null }, busService: { tryBoard: () => null }, lifts: [{ interact: () => null }],
    basketball: { interact: () => null, drop: () => {} }, lightArt: { interact: () => null }, arcade: { interact: () => null },
    showroom: { interact: () => null }, library: { interact: () => null }, groundHeight: (x) => x > 250 ? 180 : 0,
    nearbyObstacles: () => obstacles, addDynamicObstacle(box) { obstacles.push(box); } };
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(),
    touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  controls.update(0.05);
  return { controls, camera };
}
function key(type, code) {
  const event = new Event(type, { cancelable: true });
  Object.defineProperty(event, 'code', { value: code });
  window.dispatchEvent(event);
}

for (const mode of ['walk', 'fly']) test(`map enters a movable aerial view above a tall building from ${mode} and returns to the player`, () => {
  const { controls, camera } = fixture();
  if (mode === 'fly') { controls.toggleFlight(); controls.position.y = 70; }
  controls.state.yaw = 0.4;
  controls.state.pitch = -0.3;
  controls.update(0.05);
  const player = controls.position.clone();
  const saved = { yaw: controls.state.yaw, pitch: controls.state.pitch, view: controls.state.view, mode: controls.state.mode };
  controls.state.started = false;
  assert.equal(controls.observeFromAbove(300, -200), true);
  assert.equal(controls.state.observing, true);
  assert.equal(controls.state.flightOverview, true);
  assert.equal(controls.state.horizontalFlight, true);
  assert.deepEqual([camera.position.x, camera.position.y, camera.position.z], [300, 500, -200]);
  assert.ok(controls.position.distanceTo(player) < 1e-8, 'map moved the player');
  controls.state.started = true;
  controls.update(0);
  assert.ok(camera.getWorldDirection(new THREE.Vector3()).y < -0.99, 'camera is not looking down');
  const before = camera.position.clone();
  key('keydown', 'KeyW');
  controls.update(0.5);
  key('keyup', 'KeyW');
  assert.ok(camera.position.distanceTo(before) > 1, 'aerial camera cannot be moved');
  assert.ok(controls.position.distanceTo(player) < 1e-8, 'camera movement moved the player');
  assert.equal(controls.toggleObservation(), true);
  controls.update(0);
  assert.deepEqual([controls.state.yaw, controls.state.pitch, controls.state.view, controls.state.mode], [saved.yaw, saved.pitch, saved.view, saved.mode]);
  assert.ok(controls.position.distanceTo(player) < 1e-8, 'returning moved the player');
});

test('reselecting a point while already observing keeps the overview reversible', () => {
  const { controls, camera } = fixture();
  const player = controls.position.clone();
  assert.equal(controls.toggleObservation(), true);
  const oldPitch = controls.state.pitch;
  assert.equal(controls.observeFromAbove(300, -200), true);
  assert.equal(controls.observeFromAbove(-50, 60), true);
  assert.deepEqual([camera.position.x, camera.position.y, camera.position.z], [-50, 220, 60]);
  assert.equal(controls.state.flightOverview, true);
  assert.equal(controls.toggleFlightOverview(), true);
  assert.equal(controls.state.pitch, oldPitch);
  assert.equal(controls.toggleObservation(), true);
  assert.ok(controls.position.distanceTo(player) < 1e-8);
});

test('moving vehicles and lifts keep their existing safety restrictions', () => {
  const { controls, camera } = fixture();
  controls.position.set(controls.vehicle.group.position.x + 1.5, 1.7, controls.vehicle.group.position.z);
  assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
  key('keydown', 'KeyW');
  for (let i = 0; i < 20; i += 1) controls.update(0.05);
  key('keyup', 'KeyW');
  assert.ok(controls.vehicle.speed > 0.05);
  controls.state.started = false;
  const player = controls.position.clone(), originalCamera = camera.position.clone();
  assert.equal(controls.observeFromAbove(300, -200), false);
  assert.match(controls.state.driveNotice, /停稳/);
  assert.equal(controls.state.observing, false);
  assert.ok(controls.position.distanceTo(player) < 1e-8);
  assert.ok(camera.position.distanceTo(originalCamera) < 1e-8);
  controls.state.started = true;
  for (let i = 0; i < 100; i += 1) controls.update(0.05);
  const stopped = controls.position.clone();
  controls.state.started = false;
  assert.equal(controls.observeFromAbove(300, -200), true);
  assert.equal(controls.toggleObservation(), true);
  assert.equal(controls.state.mode, 'drive');
  assert.ok(controls.position.distanceTo(stopped) < 1e-8);
  controls.state.mode = 'lift';
  assert.equal(controls.observeFromAbove(300, -200), false);
  assert.match(controls.state.driveNotice, /电梯/);
});

test('out-of-bounds map targets do not change observation state', () => {
  const { controls, camera } = fixture();
  const player = controls.position.clone(), originalCamera = camera.position.clone();
  assert.equal(controls.observeFromAbove(1001, 0), false);
  assert.equal(controls.state.observing, false);
  assert.ok(controls.position.distanceTo(player) < 1e-8);
  assert.ok(camera.position.distanceTo(originalCamera) < 1e-8);
  assert.match(controls.state.travelNotice, /地图范围/);
});
