import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createBuilding } from '../src/city/buildings.js';
import { isWalkable } from '../src/city/navigation.js';
import { createShopLighting } from '../src/city/shop-lighting.js';

const types = ['residential', 'residentialGarden', 'residentialRiver'];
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

test('apartment entrances have open sight lines and walkable lobbies with solid walls and furnishings', () => {
  for (const type of types) {
    const model = createBuilding(type);
    model.group.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model.group);
    assert.ok(bounds.min.x >= -model.width / 2 && bounds.max.x <= model.width / 2);
    assert.ok(bounds.min.z >= -model.depth / 2 && bounds.max.z <= model.depth / 2);
    assert.ok(bounds.max.y <= model.height);
    for (let z = 12; z >= -8; z -= 0.05) assert.ok(isWalkable(0, z, model.colliders, 100), `${type} entrance blocked at ${z.toFixed(2)}`);
    const ray = new THREE.Raycaster(new THREE.Vector3(0, 1.7, 12), new THREE.Vector3(0, 0, -1));
    const hit = ray.intersectObject(model.group, true)[0];
    assert.ok(hit && hit.distance > 20, `${type} entrance is visually closed`);
    for (const [x, z] of [[5, 9.6], [0, -9.5]]) {
      assert.equal(isWalkable(x, z, model.colliders, 100), false, `${type} wall or furniture missing at ${x},${z}`);
    }
    for (const name of ['lobby reception desk', 'lobby bench seat']) {
      const furniture = model.group.getObjectByName(name);
      const point = furniture.getWorldPosition(new THREE.Vector3());
      assert.equal(isWalkable(point.x, point.z, model.colliders, 100), false, `${type} ${name} has no collision`);
    }
  }
});

test('one pooled interior light follows all apartment styles and turns off outdoors', () => {
  const scene = new THREE.Scene();
  const records = types.map((type, i) => ({ type, x: i * 40, z: 0, rotation: i === 1 ? Math.PI : 0, scaleX: 1, scaleY: 1, scaleZ: 1 }));
  const update = createShopLighting(scene, records);
  const lights = scene.children.filter((item) => item.isPointLight);
  assert.equal(lights.length, 1);
  for (const record of records) {
    update({ x: record.x, y: 1.7, z: record.z });
    assert.ok(lights[0].visible);
    assert.equal(lights[0].position.x, record.x);
  }
  update({ x: 1000, y: 1.7, z: 1000 });
  assert.equal(lights[0].visible, false);
});

test('each apartment entrance connects to the street throughout the real city', async () => {
  const { loadTreeModels } = await import('../src/city/realistic-trees.js');
  const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
  const { createCity } = await import('../src/city/world.js');
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const city = createCity(new THREE.Scene());
  const records = city.buildings.filter((record) => types.includes(record.type));
  assert.ok(records.length > 100);
  assert.ok(types.every((type) => records.some((record) => record.type === type)));
  assert.ok(records.some((record) => record.rotation === Math.PI) && records.some((record) => record.rotation === 0));
  for (const record of records) {
    const direction = record.rotation === 0 ? 1 : -1;
    for (let localZ = 20; localZ >= -8; localZ -= 0.1) {
      const x = record.x, z = record.z + direction * localZ * record.scaleZ;
      const fixed = city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle');
      assert.ok(isWalkable(x, z, fixed, city.limit), `${record.type} entrance blocked at ${record.x},${record.z}, local z ${localZ.toFixed(1)}`);
      assert.notEqual(city.groundHeight(x, z), null);
    }
  }
});
