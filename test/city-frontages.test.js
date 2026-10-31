import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BLOCK_SIZE, RIVER_HALF_WIDTH, insideReserved, isArterial, isRailCorridor, riverCenter, roadWidth } from '../src/city/districts.js';
import { createArterialFrontage } from '../src/city/arterial-frontage.js';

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
const { loadTreeModels } = await import('../src/city/realistic-trees.js');
const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
const { createCity } = await import('../src/city/world.js');
await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);

function overlap(a, b) {
  return a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
}
function sameBox(a, b) {
  return a.kind === b.kind && ['minX', 'maxX', 'minZ', 'maxZ'].every((key) => Math.abs(a[key] - b[key]) < 1e-8);
}
function inWorld(box, site) {
  const direction = site.rotation === 0 ? 1 : -1;
  const x1 = site.x + direction * box.minX, x2 = site.x + direction * box.maxX;
  const z1 = site.z + direction * box.minZ, z2 = site.z + direction * box.maxZ;
  return { minX: Math.min(x1, x2), maxX: Math.max(x1, x2), minZ: Math.min(z1, z2), maxZ: Math.max(z1, z2), kind: box.kind };
}

test('frontage models and colliders fit their allocated land', () => {
  for (const type of ['frontageCharge', 'frontageInfo', 'frontageGarden']) {
    const model = createArterialFrontage(type);
    const geometry = new THREE.Box3().setFromObject(model.group);
    assert.ok(geometry.min.x >= -5 && geometry.max.x <= 5 && geometry.min.z >= -4 && geometry.max.z <= 4, `${type} geometry extends outside the plot`);
    for (const box of model.colliders) assert.ok(box.minX >= -5 && box.maxX <= 5 && box.minZ >= -4 && box.maxZ <= 4, `${type} collider extends outside the plot`);
  }
});

test('frontage plots leave roads, waterways and existing obstacles clear in the complete city', () => {
  const city = createCity(new THREE.Scene());
  const sites = city.map.frontages;
  assert.ok(sites.length > 0);
  assert.equal(new Set(sites.map((site) => site.type)).size, 3);
  assert.ok(sites.some((site) => site.pad.width > site.width || site.pad.depth > site.depth));
  for (const site of sites) {
    const plot = { minX: site.pad.x - site.pad.width / 2, maxX: site.pad.x + site.pad.width / 2, minZ: site.pad.z - site.pad.depth / 2, maxZ: site.pad.z + site.pad.depth / 2 };
    const own = createArterialFrontage(site.type).colliders.map((box) => inWorld(box, site));
    for (const tree of site.trees) own.push({ minX: tree.x - 0.3, maxX: tree.x + 0.3, minZ: tree.z - 0.3, maxZ: tree.z + 0.3, kind: 'prop' });
    const obstacles = city.nearbyObstacles(site.x, site.z).filter((box) => box.kind !== 'vehicle');
    for (const box of own) assert.ok(obstacles.some((item) => sameBox(item, box)), `${site.type} missing collider at ${site.x}, ${site.z}`);
    for (const box of obstacles) {
      assert.ok(!overlap(plot, box) || own.some((item) => sameBox(item, box)), `${site.type} intersects ${box.kind} at ${site.x}, ${site.z}`);
    }
    for (let x = plot.minX; x <= plot.maxX; x += 1) for (let z = plot.minZ; z <= plot.maxZ; z += 1) {
      const gridX = Math.round(x / BLOCK_SIZE) * BLOCK_SIZE, gridZ = Math.round(z / BLOCK_SIZE) * BLOCK_SIZE;
      assert.ok(Math.abs(x - gridX) > roadWidth(gridX) / 2 + 2, `${site.type} blocks a north-south street`);
      assert.ok(Math.abs(z - gridZ) > roadWidth(gridZ) / 2 + 2, `${site.type} blocks an east-west street`);
      assert.ok(!isArterial(x, z, 1) && !isRailCorridor(x, z, 2) && !insideReserved(x, z));
      assert.ok(Math.abs(z - riverCenter(x)) > RIVER_HALF_WIDTH + 2);
    }
  }
});
