import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createNeonArcade, createNeonArcadeProxy, createArcadeActivity, arcadeLayeredArea, arcadeWalkSurface } from '../src/city/neon-arcade.js';
import { isWalkable } from '../src/city/navigation.js';

const context = { fillRect() {}, fillText() {} };
globalThis.document = { createElement: () => ({ getContext: () => context }) };

test('the arcade entrance and guest paths remain open while cabinets are solid', () => {
  const model = createNeonArcade();
  for (const route of model.routes) for (let i = 1; i < route.points.length; i += 1) {
    const a = route.points[i - 1], b = route.points[i];
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.05);
    for (let step = 0; step <= steps; step += 1) {
      const x = THREE.MathUtils.lerp(a.x, b.x, step / steps), z = THREE.MathUtils.lerp(a.z, b.z, step / steps);
      assert.ok(isWalkable(x, z, model.colliders, 100), `arcade route blocked at ${x.toFixed(2)}, ${z.toFixed(2)}`);
    }
  }
  for (const [x, z] of [[0, -6.5], [-3.5, -6.5], [3.5, -6.5], [7.6, -1.6]]) {
    assert.equal(isWalkable(x, z, model.colliders, 100), false, `arcade furniture has no collision at ${x}, ${z}`);
  }
  model.group.updateMatrixWorld(true);
  for (const x of [-1.25, 0, 1.25]) {
    const hit = new THREE.Raycaster(new THREE.Vector3(x, 1.7, 13), new THREE.Vector3(0, 0, -1)).intersectObject(model.group, true)[0];
    assert.ok(hit && hit.distance > 12, 'the arcade entrance is visually blocked');
  }
});

test('the arcade roof and canopy stop high landings while the model stays in its plot', () => {
  const model = createNeonArcade(); model.group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model.group);
  assert.ok(bounds.min.x >= -model.width / 2 && bounds.max.x <= model.width / 2);
  assert.ok(bounds.min.z >= -model.depth / 2 && bounds.max.z <= model.depth / 2);
  assert.ok(bounds.max.y <= model.height + 0.001);
  for (const part of createNeonArcadeProxy()) {
    assert.ok(Math.abs(part.x) + part.w / 2 <= model.width / 2);
    assert.ok(Math.abs(part.z) + part.d / 2 <= model.depth / 2);
    assert.ok(part.y + part.h / 2 <= model.height + 0.001);
  }
  for (const [x, z] of [[0, 0], [0, 10.5], [4, -6]]) {
    const hit = new THREE.Raycaster(new THREE.Vector3(x, 20, z), new THREE.Vector3(0, -1, 0)).intersectObject(model.group, true)[0];
    assert.ok(hit && hit.point.y > 4.5, `no actual roof above ${x}, ${z}`);
    assert.equal(arcadeLayeredArea(x, z), true);
    assert.equal(arcadeWalkSurface(x, z, 20), null);
    assert.equal(arcadeWalkSurface(x, z, 0), 0);
    assert.ok(model.layerColliders.some((box) => x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ && Math.abs(hit.point.y - box.maxY) < 0.08),
      `camera obstacle does not match roof at ${x}, ${z}`);
  }
});

test('the rhythm game scores timing, rejects distant use and cancels when the player leaves', () => {
  const activity = createArcadeActivity(-157.5, -157.5), near = new THREE.Vector3(-157.5, 1.7, -162.1);
  const far = new THREE.Vector3(-150, 1.7, -160);
  assert.equal(activity.interact(far), null);
  assert.equal(activity.hint(far), '');
  assert.match(activity.hint(near), /开始/);
  assert.match(activity.interact(near).message, /已开始/);
  activity.update(Math.PI / 4.2, near, near, near);
  assert.match(activity.interact(near).message, /命中 · 1\/1/);
  activity.interact(near);
  assert.match(activity.interact(near).message, /未中 · 1\/2/);
  activity.interact(near);
  activity.update(0.1, far, far, far);
  assert.match(activity.interact(near).message, /已开始/, 'leaving did not cancel the round');
  activity.update(0.1, near, new THREE.Vector3(1000, 2, 1000), new THREE.Vector3(1000, 2, 1000));
  assert.equal(activity.group.visible, false);
  activity.update(0.1, near, near, near);
  assert.equal(activity.group.visible, true);
});
