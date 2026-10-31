import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createBuilding } from '../src/city/buildings.js';
import { createBuildingProxy, createGableGeometry } from '../src/city/building-proxies.js';

const types = ['rowhouse', 'rowhouseCafe', 'rowhouseStudio', 'industrial', 'garage', 'residential', 'residentialGarden', 'residentialRiver', 'hotel', 'office', 'lantern', 'ribbon', 'mall', 'gallery'];
const close = (actual, expected, tolerance = 0.001) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} differs from ${expected}`);

test('typed proxies keep their geometry within the actual scaled building plot', () => {
  for (const type of types) {
    const model = createBuilding(type);
    for (const [sx, sy, sz] of [[1, 1, 1], [0.62, 1.12, 0.8], [0.5, 0.88, 1]]) {
      const record = { type, width: model.width * sx, height: model.height * sy, depth: model.depth * sz };
      const parts = createBuildingProxy(record);
      assert.ok(parts.length > 0, `${type} has no proxy`);
      for (const part of parts) {
        assert.ok(part.w > 0 && part.h > 0 && part.d > 0, `${type} has an empty part`);
        assert.ok(Math.abs(part.x) + part.w / 2 <= record.width / 2 + 0.001, `${type} exceeds plot width`);
        assert.ok(Math.abs(part.z) + part.d / 2 <= record.depth / 2 + 0.001, `${type} exceeds plot depth`);
        assert.ok(part.y - part.h / 2 >= -0.001 && part.y + part.h / 2 <= record.height + 0.001, `${type} exceeds its height`);
      }
      assert.ok(Math.max(...parts.map((part) => part.y + part.h / 2)) >= record.height * 0.98, `${type} loses its top silhouette`);
    }
  }
  assert.equal(createBuildingProxy({ type: 'library', width: 23, height: 9, depth: 23 }), null);
});

test('rowhouse roof ridges line up with the detailed buildings', () => {
  const model = createBuilding('rowhouse');
  const near = [];
  model.group.updateMatrixWorld(true);
  model.group.traverse((mesh) => { if (mesh.name === 'pitched roof') near.push(new THREE.Box3().setFromObject(mesh)); });
  const proxy = createBuildingProxy({ type: 'rowhouse', width: model.width, height: model.height, depth: model.depth }).filter((part) => part.shape === 'gable');
  assert.equal(near.length, 3);
  assert.equal(proxy.length, 3);
  near.sort((a, b) => a.min.x - b.min.x);
  proxy.sort((a, b) => a.x - b.x);
  for (let i = 0; i < 3; i += 1) {
    close(proxy[i].x - proxy[i].w / 2, near[i].min.x);
    close(proxy[i].x + proxy[i].w / 2, near[i].max.x);
    close(proxy[i].y - proxy[i].h / 2, near[i].min.y);
    close(proxy[i].y + proxy[i].h / 2, near[i].max.y);
    close(proxy[i].d, near[i].max.z - near[i].min.z);
  }
  const gable = createGableGeometry();
  gable.computeBoundingBox();
  assert.deepEqual(gable.boundingBox.min.toArray(), [-0.5, -0.5, -0.5]);
  assert.deepEqual(gable.boundingBox.max.toArray(), [0.5, 0.5, 0.5]);
});

test('factory keeps a low hall and two accurately placed stacks instead of becoming a tower', () => {
  const model = createBuilding('industrial');
  const near = [];
  model.group.updateMatrixWorld(true);
  model.group.traverse((mesh) => { if (mesh.name === 'factory stack') near.push(new THREE.Box3().setFromObject(mesh)); });
  const parts = createBuildingProxy({ type: 'industrial', width: model.width, height: model.height, depth: model.depth });
  const hall = parts.find((part) => part.palette === 'industrialWall');
  assert.ok(hall.h < model.height * 0.36 && hall.w > model.width * 0.9);
  const stacks = parts.filter((part) => part.shape === 'cylinder' && part.palette === 'industrialWall');
  assert.equal(stacks.length, 2);
  near.sort((a, b) => a.min.x - b.min.x);
  stacks.sort((a, b) => a.x - b.x);
  for (let i = 0; i < 2; i += 1) {
    close(stacks[i].x, (near[i].min.x + near[i].max.x) / 2);
    close(stacks[i].z, (near[i].min.z + near[i].max.z) / 2);
    close(stacks[i].y - stacks[i].h / 2, near[i].min.y);
    close(stacks[i].y + stacks[i].h / 2, near[i].max.y);
  }
});

test('garage remains open between decks and towers preserve their distinct tops', () => {
  const garage = createBuilding('garage');
  const decks = createBuildingProxy({ type: 'garage', width: garage.width, height: garage.height, depth: garage.depth });
  assert.equal(decks.filter((part) => part.w > garage.width * 0.8 && part.d > garage.depth * 0.8).length, 6);
  assert.ok(decks.every((part) => !(part.w > garage.width * 0.5 && part.d > garage.depth * 0.5 && part.h > garage.height * 0.1)));
  const office = createBuildingProxy({ type: 'office', width: 20, height: 45.68, depth: 18 });
  const officeMain = office.find((part) => part.palette === 'glass');
  const officeTop = office.filter((part) => part.palette === 'glass').at(-1);
  assert.ok(officeTop.w < officeMain.w && officeTop.d < officeMain.d);
  const lantern = createBuildingProxy({ type: 'lantern', width: 20, height: 51, depth: 20 });
  assert.ok(lantern.some((part) => part.shape === 'crown'));
  const ribbon = createBuildingProxy({ type: 'ribbon', width: 20, height: 46.68, depth: 20 });
  assert.ok(ribbon.filter((part) => part.palette === 'glass').length >= 5);
});
