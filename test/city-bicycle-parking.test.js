import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createBicycle } from '../src/city/bicycle.js';
import { roadWidth, BLOCK_SIZE } from '../src/city/districts.js';
import { isWalkable } from '../src/city/navigation.js';
import { loadTreeModels } from '../src/city/realistic-trees.js';
import { loadUrbanLandmarks } from '../src/city/urban-landmarks.js';
import { createCity } from '../src/city/world.js';

const noop = () => {};
const context = new Proxy({
  createLinearGradient: () => ({ addColorStop: noop }),
  createRadialGradient: () => ({ addColorStop: noop }),
  measureText: (text) => ({ width: text.length * 9 }),
}, { get: (target, key) => key in target ? target[key] : noop, set: (target, key, value) => (target[key] = value, true) });
globalThis.document = { baseURI: new URL('../', import.meta.url).href, createElement: () => ({ getContext: () => context }) };
globalThis.window = {};
THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
GLTFLoader.prototype.loadAsync = async function (url) {
  const bytes = fs.readFileSync(fileURLToPath(url).replace('/city-assets/', '/public/city-assets/'));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
};
await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);

test('street bicycle parking preserves pedestrian routes and covers the visible models', () => {
  const scene = new THREE.Scene(), city = createCity(scene);
  const racks = scene.getObjectByName('bicycle parking racks'), parking = city.obstacles.filter((box) => box.kind === 'bike-parking');
  assert.ok(racks && racks.count >= 12, 'the real city has too few parking racks');
  assert.equal(parking.length, racks.count * 1.5, 'each two-rack site needs a sign and matching collision');
  const existing = city.obstacles.filter((box) => box.kind !== 'bike-parking' && box.kind !== 'vehicle');
  for (const box of parking) {
    for (const other of existing) {
      assert.ok(box.maxX <= other.minX || box.minX >= other.maxX || box.maxZ <= other.minZ || box.minZ >= other.maxZ,
        `parking overlaps ${other.kind} at ${box.minX},${box.minZ}`);
    }
  }

  const transform = new THREE.Matrix4(), next = new THREE.Matrix4(), tangent = new THREE.Vector3();
  for (let i = 0; i < racks.count; i += 2) {
    racks.getMatrixAt(i, transform); racks.getMatrixAt(i + 1, next);
    const centerX = (transform.elements[12] + next.elements[12]) / 2;
    const centerZ = (transform.elements[14] + next.elements[14]) / 2;
    tangent.set(1, 0, 0).transformDirection(transform);
    const alongX = Math.abs(tangent.x) > 0.5, lateral = alongX ? centerZ : centerX;
    const road = Math.round(lateral / BLOCK_SIZE) * BLOCK_SIZE, side = Math.sign(lateral - road);
    const walkway = road + side * (roadWidth(road) / 2 + 1.35);
    for (let t = -3; t <= 3; t += 0.1) {
      const x = alongX ? centerX + t : walkway, z = alongX ? walkway : centerZ + t;
      const nearby = city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle');
      assert.ok(isWalkable(x, z, nearby, city.limit), `sidewalk blocked beside bicycle parking at ${x},${z}`);
    }
    for (const matrix of [transform, next]) {
      const x = matrix.elements[12], z = matrix.elements[14];
      assert.equal(isWalkable(x, z, parking, city.limit), false, 'a rack can be walked through');
    }
  }

  const group = scene.getObjectByName('street bicycle parking');
  group.traverse((mesh) => {
    if (!mesh.isInstancedMesh) return;
    mesh.geometry.computeBoundingBox();
    for (let i = 0; i < mesh.count; i += 1) {
      mesh.getMatrixAt(i, transform);
      const bounds = mesh.geometry.boundingBox.clone().applyMatrix4(transform);
      assert.ok(parking.some((box) => bounds.min.x >= box.minX - 0.01 && bounds.max.x <= box.maxX + 0.01 &&
        bounds.min.z >= box.minZ - 0.01 && bounds.max.z <= box.maxZ + 0.01), `${mesh.name} extends beyond its collision`);
    }
  });
  assert.doesNotThrow(() => createBicycle(scene, city, city.groundHeight), 'a parking site blocked the playable bicycle at the starting plaza');
});
