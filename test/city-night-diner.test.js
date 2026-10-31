import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createNightDiner, createNightDinerProxy, dinerLayeredArea, dinerWalkSurface } from '../src/city/night-diner.js';
import { isWalkable } from '../src/city/navigation.js';

const context = { fillRect() {}, fillText() {} };
globalThis.document = { createElement: () => ({ getContext: () => context }) };

test('the diner door and visitor paths remain open while tables and benches are solid', () => {
  const model = createNightDiner();
  for (const route of model.routes) for (let i = 1; i < route.points.length; i += 1) {
    const a = route.points[i - 1], b = route.points[i];
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.05);
    for (let step = 0; step <= steps; step += 1) {
      const x = THREE.MathUtils.lerp(a.x, b.x, step / steps), z = THREE.MathUtils.lerp(a.z, b.z, step / steps);
      assert.ok(isWalkable(x, z, model.colliders, 100), `diner route blocked at ${x.toFixed(2)}, ${z.toFixed(2)}`);
    }
  }
  for (const [x, z] of [[0, -4.9], [-6.8, 6.4], [6.8, 4.5], [0, -7.95]]) {
    assert.equal(isWalkable(x, z, model.colliders, 100), false, `diner furnishing has no collision at ${x}, ${z}`);
  }
  model.group.updateMatrixWorld(true);
  for (const x of [-1.25, 0, 1.25]) {
    const hit = new THREE.Raycaster(new THREE.Vector3(x, 1.7, 13), new THREE.Vector3(0, 0, -1)).intersectObject(model.group, true)[0];
    assert.ok(hit && hit.distance > 12, `the diner entrance is visually blocked by ${hit?.object.name}`);
  }
});

test('the diner roofs prevent falling through and the full model stays inside its plot', () => {
  const model = createNightDiner();
  model.group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model.group);
  assert.ok(bounds.min.x >= -model.width / 2 && bounds.max.x <= model.width / 2);
  assert.ok(bounds.min.z >= -model.depth / 2 && bounds.max.z <= model.depth / 2);
  assert.ok(bounds.max.y <= model.height + 0.001);
  for (const part of createNightDinerProxy()) {
    assert.ok(Math.abs(part.x) + part.w / 2 <= model.width / 2);
    assert.ok(Math.abs(part.z) + part.d / 2 <= model.depth / 2);
    assert.ok(part.y + part.h / 2 <= model.height + 0.001);
  }
  for (const [x, z] of [[0, 0], [0, 10], [4, -6]]) {
    const hit = new THREE.Raycaster(new THREE.Vector3(x, 20, z), new THREE.Vector3(0, -1, 0)).intersectObject(model.group, true)[0];
    assert.ok(hit && hit.point.y > 3.8, `no actual roof above ${x}, ${z}`);
    assert.equal(dinerLayeredArea(x, z), true);
    assert.equal(dinerWalkSurface(x, z, 20), null);
    assert.equal(dinerWalkSurface(x, z, 0), 0);
    assert.ok(model.layerColliders.some((box) => x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ && Math.abs(hit.point.y - box.maxY) < 0.08),
      `camera obstacle does not match the roof at ${x}, ${z}`);
  }
});
