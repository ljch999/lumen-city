import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createTransitHall, setTransitHallLighting } from '../src/city/transit-hall.js';
import { createCameraRig } from '../src/city/camera.js';
import { createControls } from '../src/city/controls.js';
import { isWalkable } from '../src/city/navigation.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
const noop = () => {};
const context = new Proxy({}, { get: () => noop, set: () => true });
globalThis.document = { createElement: () => ({ getContext: () => context }) };

function clearSegment(a, b, colliders) {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
  for (let index = 0; index <= steps; index += 1) {
    const t = index / steps;
    const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
    assert.ok(isWalkable(x, z, colliders, 100), `a hall route is blocked at ${x.toFixed(2)}, ${z.toFixed(2)}`);
  }
}

test('the street entrances and visitor routes remain walkable around the hall furnishings', () => {
  const hall = createTransitHall();
  for (const route of hall.routes) for (let i = 1; i < route.points.length; i += 1) {
    clearSegment(route.points[i - 1], route.points[i], hall.colliders);
  }
  clearSegment({ x: 0, z: 12.8 }, { x: 0, z: 0 }, hall.colliders);
  clearSegment({ x: -13.3, z: 5 }, { x: -3, z: 5 }, hall.colliders);
});

test('the transit hall signs and lights brighten at night and return to daylight', () => {
  const hall = createTransitHall();
  const sign = hall.group.getObjectByName('transit hall entrance sign');
  const lights = hall.group.children.filter((child) => child.isInstancedMesh && child.material.emissive?.getHex() !== 0);
  assert.ok(lights.length > 0);
  setTransitHallLighting(0);
  const day = [sign.material.emissiveIntensity, ...lights.map((item) => item.material.emissiveIntensity)];
  setTransitHallLighting(1);
  for (const [index, item] of [sign, ...lights].entries()) assert.ok(item.material.emissiveIntensity > day[index]);
  setTransitHallLighting(0);
  for (const [index, item] of [sign, ...lights].entries()) assert.equal(item.material.emissiveIntensity, day[index]);
});

test('the hall roof and tower block a camera without acting as a wall above the roof', () => {
  const hall = createTransitHall(), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const rig = createCameraRig(scene, camera, () => hall.layerColliders, 100, () => 0);
  const state = { mode: 'walk', view: 'third', yaw: 0, pitch: -0.8, bodyYaw: 0, followDistance: 10 };
  rig.update(new THREE.Vector3(0, 1.7, 0), state, false, 0);
  assert.ok(camera.position.y <= 6.1, 'the walking camera passed through the ceiling');
  state.mode = 'fly'; state.pitch = 0;
  rig.reset(); rig.update(new THREE.Vector3(0, 20, -9), state, false, 0);
  assert.ok(camera.position.z < -6.9, 'the camera passed through the tower wall');
  rig.reset(); rig.update(new THREE.Vector3(0, 60, -9), state, false, 0);
  assert.ok(camera.position.z < -6.1, 'the camera passed through the setback at the top');
  state.pitch = 0.8;
  rig.reset(); rig.update(new THREE.Vector3(0, 65, 0), state, false, 0);
  assert.ok(camera.position.y >= 63.32, 'the camera passed through the tower roof');
  state.pitch = 0;
  rig.reset(); rig.update(new THREE.Vector3(0, 70, -9), state, false, 0);
  assert.ok(camera.position.z > 0, 'the tower blocked the camera above its actual roof');
});

test('flight map travel avoids the upper tower but can arrive above it', () => {
  class Surface extends EventTarget {
    style = {};
    hidden = false;
    querySelector() { return { textContent: '' }; }
    setPointerCapture() {}
    getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
  }
  globalThis.window = new Surface(); window.innerHeight = 800;
  globalThis.matchMedia = () => ({ matches: false });
  const hall = createTransitHall(), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const obstacles = [...hall.colliders], canvas = new Surface(), start = new Surface();
  canvas.requestPointerLock = noop;
  camera.position.set(0, 1.7, 0);
  const city = { limit: 1000, hour: 12, obstacles, pedestrianObstacles: [], traffic: { vehicles: [] },
    railService: { tryBoard: () => null }, busService: { tryBoard: () => null },
    lifts: [{ interact: () => null }], basketball: { interact: () => null, drop: noop }, lightArt: { interact: () => null }, arcade: { interact: () => null }, showroom: { interact: () => null }, library: { interact: () => null },
    nearbyObstacles: () => obstacles, nearbyLayerObstacles: () => hall.layerColliders,
    groundHeight: () => 0, addDynamicObstacle(box) { obstacles.push(box); } };
  const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(),
    touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(0, 20, -15);
  assert.equal(controls.travelTo(0, 0), true);
  assert.ok(Math.abs(controls.position.x) > 6.6 || controls.position.z < -6.75 || controls.position.z > 4.82,
    'flight map travel placed the player inside the tower');
  controls.position.set(0, 60, -15);
  assert.equal(controls.travelTo(0, 0), true);
  assert.ok(controls.position.x < -3.7 || controls.position.x > 5.9 || controls.position.z < -5.95 || controls.position.z > 3.74,
    'flight map travel placed the player inside the tower setback');
  controls.position.set(0, 70, -15);
  assert.equal(controls.travelTo(0, 0), true);
  assert.ok(Math.abs(controls.position.x) < 1e-8 && Math.abs(controls.position.z) < 1e-8,
    'the player could not arrive above the tower');
});
