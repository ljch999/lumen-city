import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createCityHotel, createCityHotelProxy } from '../src/city/city-hotel.js';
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

test('the hotel lobby connects all four streets while glazing and furniture remain solid', () => {
  const { colliders } = createCityHotel();
  for (const direction of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    for (let distance = 16; distance >= 0; distance -= 0.05) {
      const [x, z] = direction.map((axis) => axis * distance);
      assert.ok(isWalkable(x, z, colliders, 100), `entrance blocked at ${x}, ${z}`);
    }
  }
  for (let t = 0; t <= 1; t += 0.01) {
    assert.ok(isWalkable(-5 * t, -4.2 * t, colliders, 100), 'reception cannot be reached');
  }
  for (const [x, z] of [[6.45, 9.35], [-6.45, -9.35], [10.3, 6.1], [-10.3, -6.1], [-6.2, -5.9], [6.2, 5.8]]) {
    assert.equal(isWalkable(x, z, colliders, 100), false, `missing wall or furniture at ${x}, ${z}`);
  }
});

test('the hotel and its simplified silhouette fit the city plot', () => {
  const { group, width, depth, height } = createCityHotel();
  group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(group);
  assert.ok(bounds.min.x >= -width / 2 && bounds.max.x <= width / 2);
  assert.ok(bounds.min.z >= -depth / 2 && bounds.max.z <= depth / 2);
  assert.ok(bounds.max.y <= height);
  const proxy = createCityHotelProxy();
  assert.ok(proxy.some((part) => part.shape === 'cylinder' && part.h > 35), 'the curved tower is missing from the far view');
  for (const part of proxy) {
    assert.ok(Math.abs(part.x) + part.w / 2 <= width / 2);
    assert.ok(Math.abs(part.z) + part.d / 2 <= depth / 2);
    assert.ok(part.y + part.h / 2 <= height);
  }
});

test('the hotel connects all four city streets and streams its lobby and distant silhouette', async () => {
  const { loadTreeModels } = await import('../src/city/realistic-trees.js');
  const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
  const { createCity } = await import('../src/city/world.js');
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const scene = new THREE.Scene(), city = createCity(scene);
  const hotels = city.buildings.filter((building) => building.type === 'cityHotel');
  assert.equal(hotels.length, 1);
  const hotel = hotels[0];
  assert.deepEqual([hotel.x, hotel.z], [202.5, -202.5]);
  assert.equal(city.districtAt(hotel.x, hotel.z), '极光酒店');
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    for (let distance = 0; distance <= 22; distance += 0.1) {
      const x = hotel.x + dx * distance, z = hotel.z + dz * distance;
      const obstacles = city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle');
      assert.ok(isWalkable(x, z, obstacles, city.limit), `hotel street connection is blocked at ${x}, ${z}`);
      assert.notEqual(city.groundHeight(x, z), null);
    }
  }
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), matrix = new THREE.Matrix4();
  camera.position.set(hotel.x, 2, hotel.z + 15);
  camera.updateMatrixWorld();
  city.update(1, 0.05, camera.position, camera.position, camera);
  assert.ok(scene.getObjectByName('hotel lobby light'), 'the detailed lobby did not load');
  const proxy = hotel.proxyParts.find((part) => part.shape === 'cylinder' && part.h > 35);
  proxy.proxy.getMatrixAt(proxy.index, matrix);
  assert.ok(matrix.elements[13] < -900, 'the distant hotel overlaps the detailed lobby');
  camera.position.set(500, 2, 500);
  camera.updateMatrixWorld();
  city.update(2, 0.05, camera.position, camera.position, camera);
  assert.equal(scene.getObjectByName('hotel lobby light'), undefined, 'the distant lobby remained loaded');
  proxy.proxy.getMatrixAt(proxy.index, matrix);
  assert.ok(matrix.elements[13] > 0, 'the distant hotel disappeared');
});
