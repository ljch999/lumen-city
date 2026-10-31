import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createNexusShowroom, createNexusShowroomProxy, createShowroomActivity, showroomLayeredArea, showroomWalkSurface } from '../src/city/nexus-showroom.js';
import { isWalkable } from '../src/city/navigation.js';

const context = { fillRect() {}, fillText() {} };
globalThis.document = { createElement: () => ({ getContext: () => context }) };

test('the showroom entrance and visitor routes are open while its displays remain solid', () => {
  const model = createNexusShowroom();
  for (const route of model.routes) for (let i = 1; i < route.points.length; i += 1) {
    const a = route.points[i - 1], b = route.points[i];
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.05);
    for (let step = 0; step <= steps; step += 1) {
      const x = THREE.MathUtils.lerp(a.x, b.x, step / steps), z = THREE.MathUtils.lerp(a.z, b.z, step / steps);
      assert.ok(isWalkable(x, z, model.colliders, 100), `showroom route blocked at ${x.toFixed(2)}, ${z.toFixed(2)}`);
    }
  }
  for (const [x, z] of [[0, 0], [-5.6, -7.1], [5.6, -7.1], [8.05, 3.2]]) {
    assert.equal(isWalkable(x, z, model.colliders, 100), false, `showroom furnishing has no collision at ${x}, ${z}`);
  }
  model.group.updateMatrixWorld(true);
  for (const x of [-1.1, 0, 1.1]) {
    const hit = new THREE.Raycaster(new THREE.Vector3(x, 2, 13), new THREE.Vector3(0, 0, -1)).intersectObject(model.group, true)[0];
    assert.ok(hit && hit.distance > 11, 'the glass entrance is visually blocked');
  }
});

test('the showroom roofs and distant model stay within the actual plot', () => {
  const model = createNexusShowroom(); model.group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model.group);
  assert.ok(bounds.min.x >= -model.width / 2 && bounds.max.x <= model.width / 2);
  assert.ok(bounds.min.z >= -model.depth / 2 && bounds.max.z <= model.depth / 2);
  assert.ok(bounds.max.y <= model.height + 0.001);
  for (const part of createNexusShowroomProxy()) {
    assert.ok(Math.abs(part.x) + part.w / 2 <= model.width / 2);
    assert.ok(Math.abs(part.z) + part.d / 2 <= model.depth / 2);
    assert.ok(part.y + part.h / 2 <= model.height + 0.001);
  }
  for (const [x, z] of [[0, 0], [0, 10.25], [-5, -5.8]]) {
    const hit = new THREE.Raycaster(new THREE.Vector3(x, 20, z), new THREE.Vector3(0, -1, 0)).intersectObject(model.group, true)[0];
    assert.ok(hit && hit.point.y > 4.5, `no roof above ${x}, ${z}`);
    assert.equal(showroomLayeredArea(x, z), true);
    assert.equal(showroomWalkSurface(x, z, 20), null);
    assert.equal(showroomWalkSurface(x, z, 0), 0);
    assert.ok(model.layerColliders.some((box) => x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ && Math.abs(hit.point.y - box.maxY) < 0.08),
      `camera obstacle does not match the roof at ${x}, ${z}`);
  }
});

test('the city model changes physical exhibits only when a nearby player interacts', () => {
  const activity = createShowroomActivity(67.5, -157.5), near = new THREE.Vector3(67.5, 1.7, -155), far = new THREE.Vector3(70, 1.7, -155);
  const mobility = activity.group.getObjectByName('nexus mobility model'), energy = activity.group.getObjectByName('nexus energy model');
  const garden = activity.group.getObjectByName('nexus garden model'), train = activity.group.getObjectByName('nexus model train');
  const turbine = activity.group.getObjectByName('nexus model turbine');
  assert.equal(activity.interact(far), null);
  assert.ok(mobility.visible && !energy.visible && !garden.visible);
  const trainX = train.position.x;
  activity.update(1, true);
  assert.notEqual(train.position.x, trainX, 'the model train does not move');
  assert.ok(activity.interact(near));
  assert.ok(!mobility.visible && energy.visible && !garden.visible);
  activity.update(1, true);
  assert.notEqual(turbine.rotation.z, 0, 'the model turbine does not turn');
  activity.interact(near);
  assert.ok(!mobility.visible && !energy.visible && garden.visible);
  activity.interact(near);
  assert.ok(mobility.visible && !energy.visible && !garden.visible);
  activity.update(0.1, false);
  assert.equal(activity.group.visible, false);
  activity.update(0.1, true);
  assert.equal(activity.group.visible, true);
});
