import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createLibraryLandmark } from '../src/city/library-landmark.js';
import { isWalkable } from '../src/city/navigation.js';

test('library entrance and reading hall remain accessible around furnishings', () => {
  globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {}, fillText() {} }) }) };
  const { group, colliders, width, depth, height } = createLibraryLandmark();
  const walkable = (x, z) => isWalkable(x, z, colliders, 100);
  const route = (a, b) => {
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    for (let distance = 0; distance <= length; distance += 0.05) {
      const x = a.x + (b.x - a.x) * distance / length, z = a.z + (b.z - a.z) * distance / length;
      assert.ok(walkable(x, z), `blocked at (${x.toFixed(2)}, ${z.toFixed(2)})`);
    }
  };
  route({ x: 0, z: 13 }, { x: 0, z: -7.0 });
  route({ x: 0, z: 3 }, { x: -4.7, z: 3 });
  route({ x: 0, z: 2 }, { x: 4.3, z: 2 });
  assert.equal(walkable(5, 9.35), false, 'glazing should block passage');
  assert.equal(walkable(11.05, 0), false, 'side wall should block passage');
  assert.equal(walkable(-4.5, -4.9), false, 'reading table should block passage');
  assert.equal(walkable(8, -2.8), false, 'bookcase should block passage');
  group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(group);
  assert.ok(bounds.min.x >= -width / 2 && bounds.max.x <= width / 2);
  assert.ok(bounds.min.z >= -depth / 2 && bounds.max.z <= depth / 2);
  assert.ok(bounds.max.y <= height);
});

test('the library is reachable from the street in the complete city', async () => {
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
  const { loadTreeModels } = await import('../src/city/realistic-trees.js');
  const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
  const { createCity } = await import('../src/city/world.js');
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const scene = new THREE.Scene(), city = createCity(scene);
  const libraries = city.buildings.filter((record) => record.type === 'library');
  assert.equal(libraries.length, 1);
  const library = libraries[0];
  assert.equal(library.rotation, Math.PI);
  assert.equal(city.districtAt(library.x, library.z), '霓光图书馆');
  for (let z = 0; z <= library.z + 7; z += 0.05) {
    const obstacles = city.nearbyObstacles(library.x, z).filter((box) => box.kind !== 'vehicle');
    assert.ok(isWalkable(library.x, z, obstacles, city.limit), `library entrance blocked at (${library.x}, ${z.toFixed(2)})`);
    assert.notEqual(city.groundHeight(library.x, z), null);
  }
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.set(library.x, 2, library.z - 18);
  camera.lookAt(library.x, 1, library.z);
  camera.updateMatrixWorld();
  city.update(0, 0.05, camera.position, camera.position, camera);
  assert.ok(scene.getObjectByName('library interior light'));
  camera.position.set(-500, 2, -500);
  camera.updateMatrixWorld();
  city.update(1, 0.05, camera.position, camera.position, camera);
  assert.equal(scene.getObjectByName('library interior light'), undefined);
});
