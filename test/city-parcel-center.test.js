import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createParcelCenter, createParcelCenterProxy, parcelLayeredArea, parcelWalkSurface } from '../src/city/parcel-center.js';
import { isWalkable } from '../src/city/navigation.js';

const context = { fillRect() {}, fillText() {} };
globalThis.document = { createElement: () => ({ getContext: () => context }) };

function sampleRoute(route, visit) {
  for (let i = 1; i < route.points.length; i += 1) {
    const a = route.points[i - 1], b = route.points[i];
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.05);
    for (let step = 0; step <= steps; step += 1) {
      const t = step / steps;
      visit(THREE.MathUtils.lerp(a.x, b.x, t), THREE.MathUtils.lerp(a.z, b.z, t));
    }
  }
}

test('parcel visitors and players can reach the counter and lockers through the visible entrance', () => {
  const model = createParcelCenter();
  for (const route of model.routes) sampleRoute(route, (x, z) => {
    assert.ok(isWalkable(x, z, model.colliders, 100), `parcel route blocked at ${x.toFixed(2)}, ${z.toFixed(2)}`);
  });
  for (const x of [-1.25, 0, 1.25]) for (let z = 13; z >= 5; z -= 0.05) {
    assert.ok(isWalkable(x, z, model.colliders, 100), `parcel entrance blocked at ${x}, ${z.toFixed(2)}`);
  }
  for (const [x, z] of [[-4.9, -1.8], [8.8, 1.5], [-5.6, 4.2], [0, -3.7]]) {
    assert.equal(isWalkable(x, z, model.colliders, 100), false, `visible furniture or partition has no collision at ${x}, ${z}`);
  }
  model.group.updateMatrixWorld(true);
  for (const x of [-1.25, 0, 1.25]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, 1.7, 13), new THREE.Vector3(0, 0, -1));
    const hit = ray.intersectObject(model.group, true)[0];
    assert.ok(hit && hit.distance > 15, `the visible doorway is blocked by ${hit?.object.name}`);
  }
});

test('parcel roofs prevent unsafe high landings and camera obstacles follow actual heights', () => {
  const model = createParcelCenter();
  model.group.updateMatrixWorld(true);
  for (const [x, z] of [[0, 0], [0, 10], [0, -7]]) {
    const hit = new THREE.Raycaster(new THREE.Vector3(x, 20, z), new THREE.Vector3(0, -1, 0)).intersectObject(model.group, true)[0];
    assert.ok(hit && hit.point.y > 4, `no actual roof above ${x}, ${z}`);
    assert.equal(parcelLayeredArea(x, z), true);
    assert.equal(parcelWalkSurface(x, z, 20), null, 'flight would land below a roof');
    assert.equal(parcelWalkSurface(x, z, 0), 0, 'the hall floor is unavailable');
    assert.ok(model.layerColliders.some((box) => x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ && Math.abs(hit.point.y - box.maxY) < 0.04),
      `camera obstacle does not match the roof at ${x}, ${z}`);
  }
  assert.equal(parcelLayeredArea(15, 15), false);
  const counter = model.colliders.find((box) => box.minX < -4.9 && box.maxX > -4.9 && box.minZ < -1.8 && box.maxZ > -1.8);
  assert.ok(counter && counter.cameraMaxY < 1.75 && counter.flightMaxY < 1.75, 'the counter blocks cameras above its actual height');
});

test('the parcel landmark and its distant silhouette fit their allocated plot', () => {
  const model = createParcelCenter();
  model.group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model.group);
  assert.ok(bounds.min.x >= -model.width / 2 && bounds.max.x <= model.width / 2);
  assert.ok(bounds.min.z >= -model.depth / 2 && bounds.max.z <= model.depth / 2);
  assert.ok(bounds.max.y <= model.height + 0.001);
  for (const part of createParcelCenterProxy()) {
    assert.ok(Math.abs(part.x) + part.w / 2 <= model.width / 2);
    assert.ok(Math.abs(part.z) + part.d / 2 <= model.depth / 2);
    assert.ok(part.y + part.h / 2 <= model.height + 0.001);
  }
});
