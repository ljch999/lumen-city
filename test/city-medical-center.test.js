import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createMedicalCenter } from '../src/city/medical-center.js';
import { isWalkable } from '../src/city/navigation.js';

test('the medical center connects its street entrance, clinic and emergency bay', () => {
  globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {}, fillText() {} }) }) };
  const { group, colliders, width, depth, height } = createMedicalCenter();
  const route = (a, b) => {
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    for (let distance = 0; distance <= length; distance += 0.05) {
      const x = a.x + (b.x - a.x) * distance / length;
      const z = a.z + (b.z - a.z) * distance / length;
      assert.ok(isWalkable(x, z, colliders, 100), `medical route blocked at (${x.toFixed(2)}, ${z.toFixed(2)})`);
    }
  };
  route({ x: -6.5, z: 13 }, { x: -6.5, z: -8 });
  route({ x: -6.5, z: 0 }, { x: 4, z: 0 });
  route({ x: 4, z: 0 }, { x: 4, z: 13 });
  for (const [x, z] of [[-9.55, 10.42], [-9.1, -7.3], [-1.45, 3], [7.2, -5.5]]) {
    assert.equal(isWalkable(x, z, colliders, 100), false, `missing medical furniture collision at ${x}, ${z}`);
  }
  group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(group);
  assert.ok(bounds.min.x >= -width / 2 && bounds.max.x <= width / 2);
  assert.ok(bounds.min.z >= -depth / 2 && bounds.max.z <= depth / 2);
  assert.ok(bounds.max.y <= height);
});

test('the medical center is uniquely placed and reachable from the city street', async () => {
  const noop = () => {};
  const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
    get: (target, key) => key in target ? target[key] : noop,
    set: (target, key, value) => (target[key] = value, true),
  });
  globalThis.document = { baseURI: new URL('../', import.meta.url).href, createElement: (type) => type === 'canvas' ? { getContext: () => context } : {} };
  globalThis.window = {};
  THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
  GLTFLoader.prototype.loadAsync = async function (url) {
    const bytes = fs.readFileSync(fileURLToPath(url).replace('/city-assets/', '/public/city-assets/'));
    const loader = new GLTFLoader();
    loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
    return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  };
  const { loadTreeModels, createRealisticTree } = await import('../src/city/realistic-trees.js');
  const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
  const { createCity } = await import('../src/city/world.js');
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const scene = new THREE.Scene(), city = createCity(scene);
  const facilities = city.buildings.filter((record) => record.type === 'medicalCenter');
  assert.equal(facilities.length, 1);
  const medical = facilities[0];
  assert.equal(city.districtAt(medical.x, medical.z), '霓光医疗中心');
  assert.equal(medical.rotation, 0);
  for (const localX of [-6.5, 4]) for (let z = -90; z >= medical.z; z -= 0.05) {
    const x = medical.x + localX;
    const obstacles = city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle');
    assert.ok(isWalkable(x, z, obstacles, city.limit), `medical entrance blocked at (${x.toFixed(2)}, ${z.toFixed(2)})`);
    assert.notEqual(city.groundHeight(x, z), null);
  }
  const own = createMedicalCenter().colliders.map((box) => ({
    minX: medical.x + box.minX, maxX: medical.x + box.maxX,
    minZ: medical.z + box.minZ, maxZ: medical.z + box.maxZ, kind: 'building',
  }));
  const plot = medical.obstacle;
  for (const box of city.nearbyObstacles(medical.x, medical.z).filter((item) => item.kind !== 'vehicle')) {
    const overlaps = plot.minX < box.maxX && plot.maxX > box.minX && plot.minZ < box.maxZ && plot.maxZ > box.minZ;
    const same = own.some((item) => item.kind === box.kind && ['minX', 'maxX', 'minZ', 'maxZ'].every((key) => Math.abs(item[key] - box[key]) < 1e-8));
    assert.ok(!overlaps || same, `medical plot overlaps ${box.kind}`);
  }
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.set(medical.x, 2, medical.z + 18);
  camera.lookAt(medical.x, 1, medical.z);
  camera.updateMatrixWorld();
  city.update(0, 0.05, camera.position, camera.position, camera);
  assert.ok(scene.getObjectByName('medical center interior light'));
  scene.updateMatrixWorld(true);
  const treeBounds = new THREE.Box3().setFromObject(createRealisticTree('broadleaf'));
  const interior = new THREE.Box3(new THREE.Vector3(medical.x - 10.8, 0.1, medical.z - 10.2), new THREE.Vector3(medical.x + 10.8, 4.8, medical.z + 10.2));
  scene.traverse((object) => {
    if (object.name !== 'city broadleaf tree') return;
    const canopy = treeBounds.clone().applyMatrix4(object.matrixWorld);
    assert.equal(interior.intersectsBox(canopy), false, 'street tree extends through a medical center wall');
  });
  camera.position.set(500, 2, 500);
  camera.updateMatrixWorld();
  city.update(1, 0.05, camera.position, camera.position, camera);
  assert.equal(scene.getObjectByName('medical center interior light'), undefined);
});
