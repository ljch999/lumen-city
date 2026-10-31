import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createBuilding } from '../src/city/buildings.js';
import { isWalkable } from '../src/city/navigation.js';
import { createShopLighting } from '../src/city/shop-lighting.js';

const types = ['rowhouse', 'rowhouseCafe', 'rowhouseStudio'];

test('shop furniture and the ground-floor walls fit their collision footprints', () => {
  const parts = {
    rowhouse: ['market side wall', 'market rear wall', 'market entrance pier', 'market wall shelves', 'market products', 'market counter top'],
    rowhouseCafe: ['market side wall', 'market rear wall', 'market entrance pier', 'cafe wall wainscot', 'cafe wall trim', 'cafe banquette', 'cafe table', 'cafe chair seat', 'cafe chair back', 'cafe chair leg', 'cafe bar', 'cafe bar top', 'espresso machine', 'espresso group head'],
    rowhouseStudio: ['market side wall', 'market rear wall', 'market entrance pier', 'studio storage', 'studio material sample', 'studio worktable', 'studio display plinth'],
  };
  for (const type of types) parts[type].push('storefront side return');
  for (const type of types) {
    const model = createBuilding(type);
    model.group.updateMatrixWorld(true);
    const checked = new Set();
    model.group.traverse((mesh) => {
      if (!mesh.isMesh || !parts[type].includes(mesh.name)) return;
      const bounds = new THREE.Box3().setFromObject(mesh), tolerance = 0.0001;
      const covered = model.colliders.some((collider) => bounds.min.x >= collider.minX - tolerance && bounds.max.x <= collider.maxX + tolerance && bounds.min.z >= collider.minZ - tolerance && bounds.max.z <= collider.maxZ + tolerance);
      assert.ok(covered, `${type}: ${mesh.name} extends outside its collision footprint`);
      checked.add(mesh.name);
    });
    assert.deepEqual([...checked].sort(), [...parts[type]].sort());
  }
});

test('one pooled interior light follows each shop variant and switches off outside', () => {
  const scene = new THREE.Scene();
  const records = types.map((type, index) => ({ type, x: index * 40, z: 0, rotation: index === 1 ? Math.PI : 0, scaleX: index === 2 ? 0.5 : 1, scaleY: 1, scaleZ: 1 }));
  const update = createShopLighting(scene, records);
  const light = scene.children.find((object) => object.isPointLight);
  assert.equal(scene.children.filter((object) => object.isPointLight).length, 1);
  for (const record of records) {
    update({ x: record.x, y: 1.7, z: record.z });
    assert.equal(light.visible, true);
    assert.equal(light.position.x, record.x);
  }
  update({ x: 1000, y: 1.7, z: 1000 });
  assert.equal(light.visible, false);
});

test('every shop remains reachable in the complete city after scaling and rotation', async () => {
  const noop = () => {};
  const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
    get: (object, key) => key in object ? object[key] : noop,
    set: (object, key, value) => (object[key] = value, true),
  });
  const root = fileURLToPath(new URL('../', import.meta.url));
  globalThis.document = { baseURI: new URL('../', import.meta.url).href, createElement: (tag) => tag === 'canvas' ? { getContext: () => context } : {} };
  globalThis.window = {};
  THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
  GLTFLoader.prototype.loadAsync = async function (url) {
    const path = join(root, 'public', relative(root, fileURLToPath(new URL(url))));
    const buffer = fs.readFileSync(path);
    const loader = new GLTFLoader();
    loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
    return loader.parseAsync(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength), '');
  };
  const { loadTreeModels } = await import('../src/city/realistic-trees.js');
  const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const { createCity } = await import('../src/city/world.js');
  const city = createCity(new THREE.Scene());
  const shops = city.buildings.filter((record) => types.includes(record.type));
  assert.ok(types.every((type) => shops.some((record) => record.type === type)), 'each shop type should occur in the city');
  assert.ok(shops.some((record) => record.rotation === Math.PI) && shops.some((record) => record.rotation === 0));
  assert.ok(shops.some((record) => record.scaleX < 1) && shops.some((record) => record.scaleX === 1));
  for (const shop of shops) {
    const direction = shop.rotation === 0 ? 1 : -1;
    for (let z = 10; z >= -5; z -= 0.05) {
      const x = shop.x + direction * 2.1 * shop.scaleX;
      const worldZ = shop.z + direction * z * shop.scaleZ;
      assert.notEqual(city.groundHeight(x, worldZ), null, `${shop.type} has no floor at ${shop.x}, ${shop.z}`);
      const obstacles = city.nearbyObstacles(x, worldZ).filter((obstacle) => obstacle.kind !== 'vehicle');
      assert.ok(isWalkable(x, worldZ, obstacles, city.limit), `${shop.type} entrance blocked at ${shop.x}, ${shop.z}, local z ${z}`);
    }
  }
});
