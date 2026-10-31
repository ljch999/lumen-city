import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { isWalkable } from '../src/city/navigation.js';
import { createResonanceHall, createResonanceHallProxy, resonanceLayeredArea, resonanceWalkSurface } from '../src/city/resonance-hall.js';

const context = { fillRect() {}, fillText() {} };
globalThis.document = { createElement: () => ({ getContext: () => context }) };

test('the music hall has a clear entrance and walkable routes to the counter and audience area', () => {
  const model = createResonanceHall();
  for (const route of model.routes) for (let i = 1; i < route.points.length; i += 1) {
    const a = route.points[i - 1], b = route.points[i];
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.05);
    for (let step = 0; step <= steps; step += 1) {
      const t = step / steps, x = THREE.MathUtils.lerp(a.x, b.x, t), z = THREE.MathUtils.lerp(a.z, b.z, t);
      assert.ok(isWalkable(x, z, model.colliders, 100), `visitor route blocked at ${x.toFixed(2)}, ${z.toFixed(2)}`);
    }
  }
  for (const x of [-1.3, 0, 1.3]) for (let z = 13; z >= 5.5; z -= 0.05) {
    assert.ok(isWalkable(x, z, model.colliders, 100), `entrance blocked at ${x}, ${z.toFixed(2)}`);
  }
  for (const [x, z] of [[-7, 4.5], [-9.9, -0.6], [5.7, 0.1], [0, -7.7]]) {
    assert.equal(isWalkable(x, z, model.colliders, 100), false, `visible counter, shelf, seat or stage has no collision at ${x}, ${z}`);
  }
  model.group.updateMatrixWorld(true);
  for (const x of [-1.3, 0, 1.3]) {
    const hit = new THREE.Raycaster(new THREE.Vector3(x, 1.7, 13), new THREE.Vector3(0, 0, -1)).intersectObject(model.group, true)[0];
    assert.ok(hit && hit.distance > 17, `the visible entrance is blocked by ${hit?.object.name}`);
  }
  const transom = new THREE.Raycaster(new THREE.Vector3(0, 5.3, 13), new THREE.Vector3(0, 0, -1)).intersectObject(model.group, true)[0];
  assert.ok(transom && transom.distance < 4.1, 'the entrance has no visible upper glazing');
  assert.ok(model.layerColliders.some((box) => box.minX <= 0 && box.maxX >= 0 && box.minZ <= 9.03 && box.maxZ >= 9.03 && box.minY <= 5.3 && box.maxY >= 5.3),
    'flight or camera can pass through the upper glazing');
});

test('hall roofs and upper features agree with the collision and landing surfaces', () => {
  const model = createResonanceHall();
  model.group.updateMatrixWorld(true);
  for (const [x, z] of [[0, 0], [0, 10], [0, -7.8], [0, -4.65]]) {
    const hit = new THREE.Raycaster(new THREE.Vector3(x, 20, z), new THREE.Vector3(0, -1, 0)).intersectObject(model.group, true)[0];
    assert.ok(hit && hit.point.y > 4, `no real roof above ${x}, ${z}`);
    assert.equal(resonanceLayeredArea(x, z), true);
    assert.equal(resonanceWalkSurface(x, z, 20), null, 'flight would land below a roof');
    assert.equal(resonanceWalkSurface(x, z, 0), 0, 'the hall floor is unavailable');
    assert.ok(model.layerColliders.some((box) => x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ && Math.abs(hit.point.y - box.maxY) < 0.04),
      `camera obstacle does not match the visible roof at ${x}, ${z}`);
  }
  assert.equal(resonanceLayeredArea(15, 15), false);
  const stage = model.colliders.find((box) => box.minX < -8 && box.maxX > 8 && box.minZ < -9 && box.maxZ > -6);
  assert.ok(stage && stage.cameraMaxY < 0.6 && stage.flightMaxY < 0.6, 'empty air above the stage is incorrectly blocked');
});

test('the detailed hall and its distant silhouette stay inside their allocated plot', () => {
  const model = createResonanceHall();
  model.group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model.group);
  assert.ok(bounds.min.x >= -model.width / 2 && bounds.max.x <= model.width / 2);
  assert.ok(bounds.min.z >= -model.depth / 2 && bounds.max.z <= model.depth / 2);
  assert.ok(bounds.max.y <= model.height + 0.001);
  for (const part of createResonanceHallProxy()) {
    assert.ok(Math.abs(part.x) + part.w / 2 <= model.width / 2);
    assert.ok(Math.abs(part.z) + part.d / 2 <= model.depth / 2);
    assert.ok(part.y + part.h / 2 <= model.height + 0.001);
  }
});
