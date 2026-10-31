import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCameraRig } from '../src/city/camera.js';
import { createControls } from '../src/city/controls.js';
import { createHorizonFlorist, HORIZON_FLORIST } from '../src/city/horizon-florist.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();

globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {}, fillText() {} }) }) };
const material = new THREE.MeshBasicMaterial();
const florist = createHorizonFlorist(Object.fromEntries(
  ['dark', 'frame', 'stone', 'lobbyGlass', 'lobbyWall', 'lobbyWood', 'cool', 'warm'].map((name) => [name, material]),
));
const side = florist.colliders.find((box) => box.kind === 'building' && box.minX > 9 && box.maxZ > 9);
const wall = {
  ...side,
  minX: side.minX + HORIZON_FLORIST.x,
  maxX: side.maxX + HORIZON_FLORIST.x,
  minZ: side.minZ + HORIZON_FLORIST.z,
  maxZ: side.maxZ + HORIZON_FLORIST.z,
  flightMaxY: side.cameraMaxY,
};

function fixture(x = wall.maxX + 0.2, obstacles = [wall]) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(65, 1);
  const rig = createCameraRig(scene, camera, () => obstacles, 1000, () => 0, null);
  const position = new THREE.Vector3(x, 3.3, HORIZON_FLORIST.z);
  const state = { mode: 'fly', view: 'third', yaw: Math.PI / 2, pitch: 0, bodyYaw: 0, followDistance: 6.5 };
  return { scene, camera, rig, position, state };
}

test('a flyer near the florist window keeps a clear camera looking away from it', () => {
  for (const distance of [0, 0.2, 0.34]) {
    const { scene, camera, rig, position, state } = fixture(wall.maxX + distance);
    rig.update(position, state, false, 0);
    assert.ok(camera.position.x > position.x + 6, `camera was pulled into the player: ${camera.position.toArray()}`);
    assert.equal(scene.getObjectByName('city explorer').visible, true);
  }
});

test('a camera looking through the florist window remains outside the glass', () => {
  for (const distance of [0, 0.2, 0.34]) {
    const { camera, rig, position, state } = fixture(wall.maxX + distance);
    state.yaw = -Math.PI / 2;
    rig.update(position, state, false, 0);
    assert.ok(camera.position.x >= wall.maxX, `camera crossed the wall: ${camera.position.toArray()}`);
  }
});

test('a flyer clears the corner but still cannot look back through the wall', () => {
  const { camera, rig, position, state } = fixture();
  position.z = wall.maxZ + 0.2;
  state.yaw = Math.PI / 4;
  rig.update(position, state, false, 0);
  assert.ok(camera.position.distanceTo(position) > 6, `camera was pulled into the corner: ${camera.position.toArray()}`);
  state.yaw = -3 * Math.PI / 4;
  rig.reset();
  rig.update(position, state, false, 0);
  assert.ok(camera.position.x >= wall.maxX && camera.position.z >= wall.maxZ, `camera crossed the corner: ${camera.position.toArray()}`);
});

test('turning away from the glass restores the follow distance without crossing it', () => {
  const { camera, rig, position, state } = fixture();
  state.yaw = -Math.PI / 2;
  rig.update(position, state, false, 0);
  assert.ok(camera.position.x >= wall.maxX);
  state.yaw = Math.PI / 2;
  for (let i = 0; i < 20; i += 1) {
    rig.update(position, state, false, 0.05);
    assert.ok(camera.position.x >= wall.maxX);
  }
  assert.ok(camera.position.x > position.x + 6);
  assert.equal(state.yaw, Math.PI / 2);
});

test('escaping the nearby wall does not disable collision with another wall', () => {
  const otherWall = { ...wall, minX: wall.maxX + 3, maxX: wall.maxX + 3.2 };
  const { camera, rig, position, state } = fixture(wall.maxX + 0.2, [wall, otherWall]);
  rig.update(position, state, false, 0);
  assert.ok(camera.position.x > position.x + 2, 'near wall still trapped the camera');
  assert.ok(camera.position.x < otherWall.minX - 0.33, 'camera crossed the other wall');
});

test('first-person view remains anchored to the flyer near the window', () => {
  const { camera, rig, position, state } = fixture();
  state.view = 'first';
  rig.update(position, state, false, 0);
  assert.ok(camera.position.distanceTo(position) < 1e-8);
});

test('flying view and observation switches retain the clear florist-side camera', () => {
  class Surface extends EventTarget {
    style = {}; hidden = false;
    querySelector() { return { textContent: '' }; }
    setPointerCapture() {}
    getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
  }
  globalThis.window = new Surface(); window.innerHeight = 800;
  globalThis.document.pointerLockElement = null;
  globalThis.matchMedia = () => ({ matches: false });
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(65, 1), start = new Surface();
  camera.position.set(wall.maxX + 0.2, 3.3, HORIZON_FLORIST.z);
  const city = { limit: 1000, obstacles: [wall], pedestrianObstacles: [], traffic: { vehicles: [] },
    railService: { tryBoard: () => null }, busService: { tryBoard: () => null }, lifts: [{ interact: () => null }],
    basketball: { interact: () => null, drop() {} }, lightArt: { interact: () => null }, arcade: { interact: () => null },
    showroom: { interact: () => null }, library: { interact: () => null }, groundHeight: () => 0,
    addDynamicObstacle(box) { this.obstacles.push(box); } };
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start,
    hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  assert.equal(controls.toggleFlight(), true);
  controls.toggleView();
  controls.state.yaw = Math.PI / 2; controls.state.pitch = 0;
  controls.update(0);
  assert.ok(camera.position.x > controls.position.x + 6);
  const player = controls.position.clone();
  assert.equal(controls.toggleObservation(), true);
  controls.update(0);
  assert.equal(controls.toggleObservation(), true);
  controls.update(0);
  assert.ok(controls.position.distanceTo(player) < 1e-8);
  assert.ok(camera.position.x > player.x + 6);
  controls.toggleView(); controls.update(0);
  assert.ok(camera.position.distanceTo(player) < 1e-8);
  controls.toggleView(); controls.update(0);
  assert.ok(camera.position.x > player.x + 6);
});
