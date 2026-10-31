import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { addArterial } from '../src/city/arterial.js';
import { createCameraRig } from '../src/city/camera.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();

test('a raised arterial streetlight fades for walking and blocks passenger cameras at its actual height', () => {
  const scene = new THREE.Scene(), obstacles = [];
  addArterial(scene, obstacles, () => {}, new THREE.MeshStandardMaterial());
  const pole = obstacles[0];
  assert.ok(pole, 'the arterial street has no lights');
  const x = (pole.minX + pole.maxX) / 2, z = (pole.minZ + pole.maxZ) / 2;
  const lamp = scene.children.flatMap((child) => child.isGroup ? child.children : [])
    .find((child) => Math.abs(child.position.x - x) < 1e-6 && Math.abs(child.position.z - z) < 1e-6);
  assert.ok(lamp, 'the streetlight model is missing');
  const modelTop = new THREE.Box3().setFromObject(lamp).max.y;
  assert.ok(pole.cameraMaxY >= modelTop && pole.cameraMaxY < modelTop + 0.1, 'the streetlight collision height does not cover its raised model');

  const camera = new THREE.PerspectiveCamera();
  const rig = createCameraRig(new THREE.Scene(), camera, () => [pole], 2000, () => 0);
  const state = { mode: 'walk', view: 'third', yaw: 0, pitch: 0, bodyYaw: 0, followDistance: 6.5 };
  rig.update(new THREE.Vector3(x, modelTop + 0.35, z - 3), state, false, 0);
  assert.ok(camera.position.z > pole.maxZ, 'the raised lamp pulled in the walking camera');
  state.mode = 'train'; rig.reset();
  rig.update(new THREE.Vector3(x, modelTop + 0.35, z - 3), state, false, 0);
  assert.ok(camera.position.z < pole.minZ - 0.34, 'the passenger camera crossed the upper part of the raised streetlight');
});
