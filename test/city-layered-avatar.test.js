import { preloadTestAvatar, shoeSamples } from './character-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCameraRig } from '../src/city/camera.js';

await preloadTestAvatar();

test('a walking avatar fits its feet to the sloped support on the current upper storey', () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const surface = (x, z, feet) => feet >= 4 ? 4.28 + 0.5 * x : 0;
  const rig = createCameraRig(scene, camera, () => [], 100, () => 0, undefined, [], surface);
  const state = { view: 'third', mode: 'walk', yaw: 0, pitch: -0.15, bodyYaw: 0, followDistance: 6.5 };
  rig.update(new THREE.Vector3(0, 5.98, 0), state, false, 0.05);
  const soles = shoeSamples(scene.getObjectByName('city explorer')).bottoms();
  const clearances = soles.map((sole) => sole.y - (4.28 + 0.5 * sole.x));
  assert.ok(clearances.every((gap) => gap > -0.02), 'a shoe sank into the elevated support');
  assert.ok(clearances.some((gap) => Math.abs(gap) < 0.015), 'neither shoe reached the elevated support');
});
