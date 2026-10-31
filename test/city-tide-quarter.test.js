import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { isWalkable } from '../src/city/navigation.js';
import { createTideQuarter, createTideQuarterProxy, tideQuarterLayeredArea, tideQuarterWalkSurface } from '../src/city/tide-quarter.js';

const context = { fillRect() {}, fillText() {} };
globalThis.document = { createElement: () => ({ getContext: () => context }) };
const TYPES = ['tideLab', 'tideCafe', 'tidePlaza', 'tideGallery'];

for (const type of TYPES) test(`${type} has clear public routes and an entrance from its street`, () => {
  const model = createTideQuarter(type);
  for (const route of model.routes) for (let i = 1; i < route.points.length; i += 1) {
    const a = route.points[i - 1], b = route.points[i];
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.05);
    for (let step = 0; step <= steps; step += 1) {
      const t = step / steps, x = THREE.MathUtils.lerp(a.x, b.x, t), z = THREE.MathUtils.lerp(a.z, b.z, t);
      assert.ok(isWalkable(x, z, model.colliders, 100), `${type} route blocked at ${x.toFixed(2)}, ${z.toFixed(2)}`);
    }
  }
  for (const x of [-1.1, 0, 1.1]) for (let z = 15.5; z >= 7; z -= 0.1) {
    assert.ok(isWalkable(x, z, model.colliders, 100), `${type} entrance blocked at ${x}, ${z.toFixed(2)}`);
  }
  model.group.updateMatrixWorld(true);
  for (const x of [-1.1, 0, 1.1]) {
    const hit = new THREE.Raycaster(new THREE.Vector3(x, 1.7, 13), new THREE.Vector3(0, 0, -1)).intersectObject(model.group, true)[0];
    assert.ok(!hit || hit.distance > 4.0, `visible ${type} entrance is blocked by ${hit?.object.name}`);
  }
});

for (const type of TYPES) test(`${type} remains inside its plot and rejects landing through roofs`, () => {
  const model = createTideQuarter(type);
  model.group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model.group);
  assert.ok(bounds.min.x >= -12.01 && bounds.max.x <= 12.01, `x bounds exceed plot: ${bounds.min.x}, ${bounds.max.x}`);
  assert.ok(bounds.min.z >= -12.01 && bounds.max.z <= 12.01, `z bounds exceed plot: ${bounds.min.z}, ${bounds.max.z}`);
  assert.ok(bounds.max.y <= model.height + 0.05, `height exceeds declaration: ${bounds.max.y}, ${model.height}`);
  for (const part of createTideQuarterProxy(type)) {
    assert.ok(Math.abs(part.x) + part.w / 2 <= 12.01);
    assert.ok(Math.abs(part.z) + part.d / 2 <= 12.01);
    assert.ok(part.y + part.h / 2 <= model.height + 0.05);
  }
  const x = type === 'tidePlaza' ? -5.75 : 0, z = type === 'tidePlaza' ? -3.5 : 2;
  assert.equal(tideQuarterLayeredArea(x, z), true);
  assert.equal(tideQuarterWalkSurface(type, x, z, 0), 0);
  assert.equal(tideQuarterWalkSurface(type, x, z, 15), null);
  const hit = new THREE.Raycaster(new THREE.Vector3(x, 15, z), new THREE.Vector3(0, -1, 0)).intersectObject(model.group, true)[0];
  assert.ok(hit && hit.point.y > 3, 'the visible roof is missing');
  assert.ok(model.layerColliders.some((box) => x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ && hit.point.y <= box.maxY + 0.14),
    'the camera and flight bounds do not cover the roof');
  if (type !== 'tidePlaza') {
    assert.ok(model.layerColliders.some((box) => box.minX <= 0 && box.maxX >= 0 && box.minZ <= 8.98 && box.maxZ >= 8.98 && box.minY <= 6.1 && box.maxY >= 7.9),
      'the camera and flight bounds do not cover the front sign');
  }
});
