import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createPedestrians } from '../src/city/pedestrians.js';

test('rain opens umbrellas at the hands of outdoor pedestrians and roofs close them', () => {
  const scene = new THREE.Scene(), roofs = [];
  const people = createPedestrians(scene, {
    limit: 1000, coastX: 450, obstaclesAt: () => [], trafficAspect: () => 'red', sheltersAt: () => roofs,
  });
  const player = new THREE.Vector3(0, 1.7, 0), matrix = new THREE.Matrix4(), shaftMatrix = new THREE.Matrix4(), handMatrix = new THREE.Matrix4();
  const canopy = scene.getObjectByName('pedestrians umbrella canopies');
  const shaft = scene.getObjectByName('pedestrians umbrella shafts');
  const hands = scene.getObjectByName('pedestrians hands');
  const heads = scene.getObjectByName('pedestrians head');
  for (let frame = 0; frame < 30; frame += 1) people.update(frame * 0.1, 0.1, player, player, 0);
  assert.equal(canopy.visible, false, 'umbrellas appeared in dry weather');
  for (let frame = 0; frame < 40; frame += 1) people.update(frame * 0.1, 0.1, player, player, 1);
  assert.equal(canopy.visible, true, 'no pedestrian opened an umbrella in rain');
  let found = -1;
  for (let i = 0; i < canopy.count; i += 1) {
    canopy.getMatrixAt(i, matrix);
    const scale = new THREE.Vector3().setFromMatrixScale(matrix);
    if (scale.x < 0.3) continue;
    shaft.getMatrixAt(i, shaftMatrix);
    hands.getMatrixAt(i * 2 + (1 - i % 2), handMatrix);
    const bottom = new THREE.Vector3(0, -0.5, 0).applyMatrix4(shaftMatrix);
    const hand = new THREE.Vector3().setFromMatrixPosition(handMatrix);
    assert.ok(bottom.distanceTo(hand) < 0.001, `umbrella ${i} is detached from the hand`);
    const top = new THREE.Vector3().setFromMatrixPosition(matrix);
    heads.getMatrixAt(i, handMatrix);
    const head = new THREE.Vector3().setFromMatrixPosition(handMatrix);
    const atHead = bottom.clone().lerp(top, (head.y - bottom.y) / (top.y - bottom.y));
    assert.ok(Math.hypot(atHead.x - head.x, atHead.z - head.z) > 0.14 * scale.x, `umbrella ${i} passes through the head`);
    assert.ok(people.umbrellaShelters(top.x, top.z, 0.1).some((roof) => top.x >= roof.minX && top.x <= roof.maxX && top.z >= roof.minZ && top.z <= roof.maxZ),
      'the umbrella does not cover rain underneath');
    if (found < 0) { found = i; roofs.push({ minX: top.x - 4, maxX: top.x + 4, minZ: top.z - 4, maxZ: top.z + 4, flightMaxY: 5 }); }
  }
  assert.ok(found >= 0);
  people.update(5, 0.05, player, player, 1);
  canopy.getMatrixAt(found, matrix);
  assert.ok(new THREE.Vector3().setFromMatrixScale(matrix).x < 0.01, 'an umbrella stayed open under a roof');
  for (let frame = 0; frame < 40; frame += 1) people.update(6 + frame * 0.1, 0.1, player, player, 0);
  assert.equal(canopy.visible, false, 'umbrellas stayed open after the rain stopped');
});
