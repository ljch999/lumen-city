import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { COAST_X, WORLD_LIMIT } from '../src/city/districts.js';
import { createWorldOutskirts } from '../src/city/world-outskirts.js';

const group = createWorldOutskirts();
group.updateMatrixWorld(true);
const terrain = group.getObjectByName('distant land beyond playable city');
const ray = new THREE.Raycaster();
function heightAt(x, z) {
  ray.set(new THREE.Vector3(x, 500, z), new THREE.Vector3(0, -1, 0));
  return ray.intersectObject(terrain)[0]?.point.y;
}

test('the background joins the city edge and never covers the playable ground', () => {
  for (const [x, z] of [[-1000, 0], [0, 0], [400, 500], [600, 0]]) {
    assert.equal(heightAt(x, z), undefined, `background overlaps the playable area at ${x},${z}`);
  }
  for (const [x, z] of [[-WORLD_LIMIT - 0.01, 0], [0, -WORLD_LIMIT - 0.01], [0, WORLD_LIMIT + 0.01]]) {
    const height = heightAt(x, z);
    assert.ok(height !== undefined && Math.abs(height + 0.026) < 0.05, `the city edge has a gap at ${x},${z}: ${height}`);
  }
  for (const [x, z] of [[-1400, 0], [0, -1400], [0, 1400]]) {
    assert.ok(heightAt(x, z) > 0, `the rural background is missing at ${x},${z}`);
  }
  for (const z of [-WORLD_LIMIT - 5, WORLD_LIMIT + 5]) {
    assert.ok(heightAt(COAST_X + 200, z) < 0.02, 'land covered the sea immediately beyond the city boundary');
  }
});

test('background trees stay outside the city and are rooted on the terrain', () => {
  const trunks = group.children.find((child) => child.isInstancedMesh && child.geometry.type === 'CylinderGeometry');
  assert.ok(trunks && trunks.count > 0);
  const matrix = new THREE.Matrix4(), position = new THREE.Vector3(), scale = new THREE.Vector3(), rotation = new THREE.Quaternion();
  const interval = Math.max(1, Math.floor(trunks.count / 24));
  for (let index = 0; index < trunks.count; index += interval) {
    trunks.getMatrixAt(index, matrix); matrix.decompose(position, rotation, scale);
    assert.ok(position.x < -WORLD_LIMIT || Math.abs(position.z) > WORLD_LIMIT, 'a background tree occupies the playable city');
    const ground = heightAt(position.x, position.z);
    assert.ok(ground !== undefined && Math.abs(position.y - scale.y / 2 - ground) < 0.01, `a background tree is not rooted at ${position.x},${position.z}`);
  }
});
