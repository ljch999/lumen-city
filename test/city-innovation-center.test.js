import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createInnovationCenter } from '../src/city/innovation-center.js';
import { isWalkable } from '../src/city/navigation.js';

const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop,
  set: (target, key, value) => (target[key] = value, true),
});
globalThis.document = { baseURI: new URL('../', import.meta.url).href, createElement: (tag) => tag === 'canvas' ? { getContext: () => context } : {} };
globalThis.window = {};
THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
GLTFLoader.prototype.loadAsync = async function (url) {
  const bytes = fs.readFileSync(fileURLToPath(url).replace('/city-assets/', '/public/city-assets/'));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
};

test('the innovation center lobby has an open entrance and solid walls and furniture', () => {
  const { group, colliders, width, depth, height } = createInnovationCenter();
  for (let z = 15; z >= -8; z -= 0.05) assert.ok(isWalkable(0, z, colliders, 100), `lobby route blocked at ${z}`);
  for (const [x, z] of [[6, 8.8], [0, -10.1], [-6.3, -3.8], [5.8, -5.5]]) {
    assert.equal(isWalkable(x, z, colliders, 100), false, `missing wall or furniture at ${x}, ${z}`);
  }
  group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(group);
  assert.ok(bounds.min.x >= -width / 2 && bounds.max.x <= width / 2);
  assert.ok(bounds.min.z >= -depth / 2 && bounds.max.z <= depth / 2);
  assert.ok(bounds.max.y <= height);
});

test('the innovation center replaces one city plot, connects to its street, and streams between detailed and far views', async () => {
  const { loadTreeModels } = await import('../src/city/realistic-trees.js');
  const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
  const { createCity } = await import('../src/city/world.js');
  const { roadWidth } = await import('../src/city/districts.js');
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const scene = new THREE.Scene(), city = createCity(scene);
  const records = city.buildings.filter((record) => record.type === 'innovationCenter');
  assert.equal(records.length, 1);
  const building = records[0], plot = building.obstacle;
  assert.equal(city.districtAt(building.x, building.z), '灵枢创新中心');
  assert.deepEqual([building.x, building.z, building.rotation], [112.5, -112.5, 0]);
  for (let z = -90; z >= building.z - 8; z -= 0.05) {
    const obstacles = city.nearbyObstacles(building.x, z).filter((box) => box.kind !== 'vehicle');
    assert.ok(isWalkable(building.x, z, obstacles, city.limit), `street entrance blocked at ${z}`);
    assert.notEqual(city.groundHeight(building.x, z), null);
  }
  const own = createInnovationCenter().colliders.map((box) => ({ minX: building.x + box.minX, maxX: building.x + box.maxX, minZ: building.z + box.minZ, maxZ: building.z + box.maxZ }));
  for (const box of city.nearbyObstacles(building.x, building.z).filter((item) => item.kind !== 'vehicle')) {
    const overlaps = plot.minX < box.maxX && plot.maxX > box.minX && plot.minZ < box.maxZ && plot.maxZ > box.minZ;
    const same = own.some((item) => ['minX', 'maxX', 'minZ', 'maxZ'].every((key) => Math.abs(item[key] - box[key]) < 1e-8));
    assert.ok(!overlaps || same, `innovation center plot overlaps ${box.kind}`);
  }
  assert.ok(plot.minX > 90 + roadWidth(90) / 2 && plot.maxX < 135 - roadWidth(135) / 2);
  assert.ok(plot.minZ > -135 + roadWidth(-135) / 2 && plot.maxZ < -90 - roadWidth(-90) / 2);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), matrix = new THREE.Matrix4();
  const detail = building.proxyParts.find((part) => part.y > 10 && part.h > 10);
  const halo = building.proxyParts.find((part) => part.shape === 'halo');
  assert.ok(halo, 'the far view lost the rooftop landmark');
  camera.position.set(building.x, 2, building.z + 20);
  camera.lookAt(building.x, 2, building.z);
  camera.updateMatrixWorld();
  city.update(0, 0.05, camera.position, camera.position, camera);
  assert.ok(scene.getObjectByName('innovation center interior light'));
  detail.proxy.getMatrixAt(detail.index, matrix);
  assert.ok(matrix.elements[13] < -900, 'far proxy is still visible over the detailed building');
  camera.position.set(500, 2, 500);
  camera.updateMatrixWorld();
  city.update(1, 0.05, camera.position, camera.position, camera);
  assert.equal(scene.getObjectByName('innovation center interior light'), undefined);
  detail.proxy.getMatrixAt(detail.index, matrix);
  assert.ok(matrix.elements[13] > 0, 'far proxy disappeared after leaving the block');
  halo.proxy.getMatrixAt(halo.index, matrix);
  assert.ok(matrix.elements[13] > 0, 'far rooftop landmark disappeared after leaving the block');
});
