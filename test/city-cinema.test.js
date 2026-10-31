import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createCinema } from '../src/city/cinema.js';
import { isWalkable } from '../src/city/navigation.js';
import { roadWidth } from '../src/city/districts.js';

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

test('cinema visitors can walk from the street through the lobby to the screen', () => {
  const cinema = createCinema();
  for (let z = 15; z >= -8.6; z -= 0.05) {
    assert.ok(isWalkable(0, z, cinema.colliders, 100), `cinema aisle is blocked at ${z.toFixed(2)}`);
  }
  for (const [x, z] of [[7, 9], [11.1, -2], [0, -10.8], [-6.5, 5.5], [5.4, -4.8]]) {
    assert.equal(isWalkable(x, z, cinema.colliders, 100), false, `missing wall or furniture at ${x},${z}`);
  }
  cinema.group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(cinema.group);
  assert.ok(bounds.min.x >= -cinema.width / 2 && bounds.max.x <= cinema.width / 2);
  assert.ok(bounds.min.z >= -cinema.depth / 2 && bounds.max.z <= cinema.depth / 2);
  assert.ok(bounds.max.y <= cinema.height);
});

test('the cinema connects to the real city and streams its animated screen with the building', async () => {
  const { loadTreeModels } = await import('../src/city/realistic-trees.js');
  const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
  const { createCity } = await import('../src/city/world.js');
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const scene = new THREE.Scene(), city = createCity(scene);
  const records = city.buildings.filter((record) => record.type === 'cityCinema');
  assert.equal(records.length, 1);
  const cinema = records[0], plot = cinema.obstacle;
  assert.equal(city.districtAt(cinema.x, cinema.z), '霓光影城');
  assert.deepEqual([cinema.x, cinema.z, cinema.rotation], [112.5, 22.5, Math.PI]);
  for (let z = 10; z <= 31; z += 0.05) {
    const obstacles = city.nearbyObstacles(cinema.x, z).filter((box) => box.kind !== 'vehicle');
    assert.ok(isWalkable(cinema.x, z, obstacles, city.limit), `cinema street connection is blocked at ${z.toFixed(2)}`);
    assert.notEqual(city.groundHeight(cinema.x, z), null);
  }
  assert.ok(plot.minX > 90 + roadWidth(90) / 2 && plot.maxX < 135 - roadWidth(135) / 2);
  assert.ok(plot.minZ > roadWidth(0) / 2 && plot.maxZ < 45 - roadWidth(45) / 2);
  const own = createCinema().colliders.map((box) => ({ minX: cinema.x - box.maxX, maxX: cinema.x - box.minX, minZ: cinema.z - box.maxZ, maxZ: cinema.z - box.minZ }));
  for (const box of city.nearbyObstacles(cinema.x, cinema.z).filter((item) => item.kind !== 'vehicle')) {
    const overlaps = plot.minX < box.maxX && plot.maxX > box.minX && plot.minZ < box.maxZ && plot.maxZ > box.minZ;
    const same = own.some((item) => ['minX', 'maxX', 'minZ', 'maxZ'].every((key) => Math.abs(item[key] - box[key]) < 1e-8));
    assert.ok(!overlaps || same, `cinema plot overlaps ${box.kind}`);
  }
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), matrix = new THREE.Matrix4();
  camera.position.set(cinema.x, 2, 10);
  camera.lookAt(cinema.x, 2, cinema.z);
  camera.updateMatrixWorld();
  city.update(4, 0.05, camera.position, camera.position, camera);
  const screen = scene.getObjectByName('cinema animated screen');
  assert.ok(screen, 'near cinema did not load its screen');
  city.update(11, 0.05, camera.position, camera.position, camera);
  assert.equal(screen.material.uniforms.time.value, 11, 'the film stopped updating');
  const proxy = cinema.proxyParts.find((part) => part.h > 8);
  proxy.proxy.getMatrixAt(proxy.index, matrix);
  assert.ok(matrix.elements[13] < -900, 'far cinema overlaps the detailed building');
  camera.position.set(500, 2, 500);
  camera.updateMatrixWorld();
  city.update(12, 0.05, camera.position, camera.position, camera);
  assert.equal(scene.getObjectByName('cinema animated screen'), undefined);
  proxy.proxy.getMatrixAt(proxy.index, matrix);
  assert.ok(matrix.elements[13] > 0, 'far cinema disappeared after leaving the block');
});
