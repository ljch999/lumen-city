import { preloadTestAvatar } from './character-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCameraRig } from '../src/city/camera.js';
import { createLayerSpatialIndex } from '../src/city/spatial.js';

await preloadTestAvatar();

function fixture(obstacles) {
  const camera = new THREE.PerspectiveCamera();
  const rig = createCameraRig(new THREE.Scene(), camera, () => obstacles, 100, () => 0);
  const state = { view: 'third', mode: 'fly', yaw: 0, pitch: -0.15, bodyYaw: 0, followDistance: 6.5 };
  return { camera, rig, state };
}

test('third-person flight keeps the player visible when a building is behind them', () => {
  const building = { minX: -5, maxX: 5, minZ: 3, maxZ: 13, kind: 'building', flightMaxY: 45 };
  const { camera, rig, state } = fixture([building]);
  rig.update(new THREE.Vector3(0, 3.7, 0), state, false, 0);
  assert.ok(camera.position.z < building.minZ - 0.34, 'the camera entered the building behind the player');
  assert.ok(camera.position.z > 1, 'the camera unnecessarily collapsed onto the player');
});

test('a building entering view immediately pulls a smoothly moving flight camera forward', () => {
  const obstacles = [], { camera, rig, state } = fixture(obstacles);
  const player = new THREE.Vector3(0, 3.7, 0);
  rig.update(player, state, false, 1 / 60);
  assert.ok(camera.position.z > 6);
  obstacles.push({ minX: -5, maxX: 5, minZ: 3, maxZ: 13, kind: 'building', flightMaxY: 45 });
  rig.update(player, state, false, 1 / 60);
  assert.ok(camera.position.z < 2.66, 'smoothing left the camera inside the building');
});

test('flight close to the outside of a wall still keeps the camera out of the building', () => {
  const building = { minX: -5, maxX: 5, minZ: 3, maxZ: 13, kind: 'building', flightMaxY: 45 };
  const { camera, rig, state } = fixture([building]);
  rig.update(new THREE.Vector3(0, 3.7, 2.9), state, false, 0);
  assert.ok(camera.position.z < building.minZ, 'a near-wall camera entered the building');
});

test('flight above and inside a building retains a free view', () => {
  const building = { minX: -5, maxX: 5, minZ: 3, maxZ: 13, kind: 'building', flightMaxY: 45 };
  const { camera, rig, state } = fixture([building]);
  state.pitch = 0;
  rig.update(new THREE.Vector3(0, 50, 0), state, false, 0);
  assert.ok(camera.position.z > 6, 'a rooftop below the player blocked the camera');
  rig.reset();
  rig.update(new THREE.Vector3(0, 10, 6), state, false, 0);
  assert.ok(camera.position.z > 12, 'the building containing the player trapped the camera');
  state.view = 'first';
  const inside = new THREE.Vector3(0, 10, 6);
  rig.update(inside, state, false, 0);
  assert.ok(camera.position.distanceTo(inside) < 1e-8, 'first-person flight was displaced');
});

test('a third-person camera descending from above the roof cannot enter a building', () => {
  const building = { minX: -5, maxX: 5, minZ: 2, maxZ: 10, kind: 'building', flightMaxY: 45 };
  const { camera, rig, state } = fixture([building]);
  state.pitch = 0.6;
  rig.update(new THREE.Vector3(0, 48, 0), state, false, 0);
  assert.ok(camera.position.y >= building.flightMaxY + 0.09, 'the camera fell below the roof inside the building');
  assert.ok(camera.position.z > building.minZ, 'the roof below did not allow the open part of the view');
});

test('flight camera retains vertical clearance and player radius at height index boundaries', () => {
  for (const [bottom, top, viewY] of [[2, 3.99, 4.05], [4.01, 6, 3.95]]) {
    const wall = { minX: 0.2, maxX: 5, minZ: 3, maxZ: 4, minY: bottom, maxY: top,
      cameraMinY: bottom, cameraMaxY: top, flightMaxY: top, kind: 'building' };
    const nearby = createLayerSpatialIndex([wall]);
    const camera = new THREE.PerspectiveCamera();
    const rig = createCameraRig(new THREE.Scene(), camera, nearby, 100, () => 0);
    const state = { view: 'third', mode: 'fly', yaw: 0, pitch: 0, bodyYaw: 0, followDistance: 6.5 };
    rig.update(new THREE.Vector3(0, viewY + 0.4, 0), state, false, 0);
    assert.ok(camera.position.z < 2.75, `camera passed the wall between heights ${bottom} and ${top}`);
  }
});

