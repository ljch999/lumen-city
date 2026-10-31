import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createBuilding } from '../src/city/buildings.js';

const types = ['spire', 'terrace', 'ribbon', 'hub', 'office', 'twin', 'lantern'];

test('tower entrances have glazing in front of a recessed, furnished lobby', () => {
  for (const type of types) {
    const { group, width, depth } = createBuilding(type);
    group.updateMatrixWorld(true);
    const face = (depth - 2.4) / 2;
    const ray = new THREE.Raycaster(new THREE.Vector3(-0.85, 2.2, face + 3), new THREE.Vector3(0, 0, -1));
    const hits = ray.intersectObject(group, true);
    const glass = hits.find((hit) => hit.object.name === 'vestibule glazing');
    const opaque = hits.find((hit) => !hit.object.material.transparent);
    assert.ok(glass, `${type} has no glass across the entrance`);
    assert.ok(opaque && opaque.distance > 5.2, `${type} lobby is obscured by the exterior wall`);
    assert.ok(group.getObjectByName('reception desk'), `${type} has no reception desk`);
    assert.ok(group.getObjectByName('lobby plant leaves'), `${type} has no reception planting`);
    for (const name of ['vestibule glazing', 'reception desk', 'lobby planter', 'lobby plant leaves']) {
      const bounds = new THREE.Box3().setFromObject(group.getObjectByName(name));
      assert.ok(bounds.min.x >= -width / 2 && bounds.max.x <= width / 2, `${type} ${name} exceeds the plot width`);
      assert.ok(bounds.min.z >= -depth / 2 && bounds.max.z <= depth / 2, `${type} ${name} exceeds the plot depth`);
    }
  }
});

test('podium details stay inside each tower collision footprint', () => {
  for (const type of types) {
    const { group, width, depth } = createBuilding(type);
    group.updateMatrixWorld(true);
    for (const name of ['podium architectural trim', 'podium facade panels', 'podium facade lighting', 'planted facade shrubs']) {
      const object = group.getObjectByName(name);
      if (!object) continue;
      const bounds = new THREE.Box3().setFromObject(object);
      assert.ok(bounds.min.x >= -width / 2 && bounds.max.x <= width / 2, `${type} ${name} crosses its plot width`);
      assert.ok(bounds.min.z >= -depth / 2 && bounds.max.z <= depth / 2, `${type} ${name} crosses its plot depth`);
    }
  }
});
