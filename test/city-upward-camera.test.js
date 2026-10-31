import { preloadTestAvatar } from './character-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCameraRig } from '../src/city/camera.js';

await preloadTestAvatar();

for (const mode of ['walk', 'fly']) {
  test(`${mode} third-person upward look keeps the requested direction without entering the avatar`, () => {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
    const rig = createCameraRig(scene, camera, () => [], 100, () => 0);
    const player = new THREE.Vector3(0, 1.7, 0);
    const state = { view: 'third', mode, yaw: 0, pitch: 0.8, bodyYaw: 0, followDistance: 6.5 };
    rig.update(player, state, false, 0);
    assert.ok(camera.position.y >= 0.3, 'the camera entered the ground');
    assert.ok(Math.abs(camera.getWorldDirection(new THREE.Vector3()).y - Math.sin(state.pitch)) < 0.01,
      'the ground prevented the camera from looking in the requested direction');

    state.pitch = 1.48;
    rig.reset();
    rig.update(player, state, false, 0);
    assert.ok(camera.getWorldDirection(new THREE.Vector3()).y > 0.99, 'the camera cannot look up at the sky');
    assert.equal(scene.getObjectByName('city explorer').visible, false, 'the avatar blocks the camera at the upward limit');

    state.pitch = 0;
    rig.reset();
    rig.update(player, state, false, 0);
    assert.equal(scene.getObjectByName('city explorer').visible, true, 'the avatar did not return after looking forward');
  });
}
