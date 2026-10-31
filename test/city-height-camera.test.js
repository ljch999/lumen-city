import { preloadTestAvatar } from './character-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCameraRig } from '../src/city/camera.js';

await preloadTestAvatar();

function fixture(obstacles, slabs = []) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const rig = createCameraRig(scene, camera, () => obstacles, 100, () => 0, undefined, slabs);
  const state = { view: 'third', mode: 'walk', yaw: 0, pitch: 0, bodyYaw: 0, followDistance: 6.5 };
  return { scene, camera, rig, state };
}

test('an upper-storey wall does not block a camera below it but blocks the same-storey view', () => {
  const wall = { minX: -20, maxX: 20, minZ: 3, maxZ: 4, cameraMinY: 4.28, cameraMaxY: 9.5 };
  const { camera, rig, state } = fixture([wall]);
  rig.update(new THREE.Vector3(0, 1.7, 0), state, false, 0);
  assert.ok(camera.position.z > 6, 'an upper wall blocked the ground-floor camera');

  rig.reset();
  rig.update(new THREE.Vector3(0, 5.98, 0), state, false, 0);
  assert.ok(camera.position.z < 2.66, 'the upper wall did not block the same-storey camera');
});

test('a floor slab stops the camera from crossing in either vertical direction', () => {
  for (const mode of ['walk', 'fly']) {
    const slab = { minX: -20, maxX: 20, minZ: -20, maxZ: 20, minY: 4.2, maxY: 4.28 };
    const { scene, camera, rig, state } = fixture([], [slab]);
    state.mode = mode;
    state.pitch = -0.8;
    rig.update(new THREE.Vector3(0, 1.7, 0), state, false, 0);
    assert.ok(camera.position.y <= 4.11, `${mode}: a ground-floor camera rose through the floor`);

    state.pitch = 0.8;
    rig.reset();
    rig.update(new THREE.Vector3(0, 5.98, 0), state, false, 0);
    assert.ok(camera.position.y >= 4.37, `${mode}: an upper-floor camera sank through the floor`);
    assert.equal(scene.getObjectByName('city explorer').visible, false, `${mode}: the nearby avatar blocked the upper-floor view`);

    state.pitch = Math.PI / 2;
    rig.reset();
    rig.update(new THREE.Vector3(0, 5.98, 0), state, false, 0);
    assert.ok(camera.position.y >= 4.37 && camera.position.y < 5, `${mode}: a vertical camera ray did not stop at the floor`);
  }
});

test('a rising camera only hits an upper wall if it reaches that height inside the wall footprint', () => {
  const wall = { minX: -20, maxX: 20, minZ: 3, maxZ: 5, cameraMinY: 4.7, cameraMaxY: 9.5 };
  const { camera, rig, state } = fixture([wall]);
  state.pitch = -0.8;
  rig.update(new THREE.Vector3(0, 1.7, 0), state, false, 0);
  assert.ok(camera.position.z > 3 && camera.position.y <= 4.61, 'camera passed through the underside of the wall');

  wall.minZ = 1;
  wall.maxZ = 2;
  rig.reset();
  rig.update(new THREE.Vector3(0, 1.7, 0), state, false, 0);
  assert.ok(camera.position.z > 4, 'a wall was treated as infinite below its actual height');
});

test('walking cameras use the building height and still stop at its roof and walls', () => {
  const building = { minX: -5, maxX: 5, minZ: 3, maxZ: 13, kind: 'building', flightMaxY: 45 };
  const { camera, rig, state } = fixture([building]);
  state.pitch = 0.6;
  rig.update(new THREE.Vector3(0, 48, 0), state, false, 0);
  assert.ok(camera.position.z > 3 && camera.position.y >= 45.09, 'the camera did not stop at the roof');

  state.pitch = 0;
  rig.reset();
  rig.update(new THREE.Vector3(0, 3.7, 0), state, false, 0);
  assert.ok(camera.position.z < 2.66, 'the camera passed through the wall');

  building.cameraMaxY = 10;
  rig.reset();
  rig.update(new THREE.Vector3(0, 20, 0), state, false, 0);
  assert.ok(camera.position.z > 6, 'the camera ignored the more precise obstacle height');
});

test('an obstacle with unknown height continues to protect the camera above ground', () => {
  const obstacle = { minX: -5, maxX: 5, minZ: 3, maxZ: 13, kind: 'prop' };
  const { camera, rig, state } = fixture([obstacle]);
  rig.update(new THREE.Vector3(0, 50, 0), state, false, 0);
  assert.ok(camera.position.z < 2.66, 'an unknown-height object was treated as transparent');
});
