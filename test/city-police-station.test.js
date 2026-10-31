import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createPoliceStation } from '../src/city/police-station.js';
import { isWalkable } from '../src/city/navigation.js';

test('police station provides walkable routes to the lobby and vehicle bay', () => {
  globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {}, fillText() {} }) }) };
  const { group, colliders, width, depth, height } = createPoliceStation();
  const route = (a, b) => {
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    for (let distance = 0; distance <= length; distance += 0.05) {
      const x = a.x + (b.x - a.x) * distance / length;
      const z = a.z + (b.z - a.z) * distance / length;
      assert.ok(isWalkable(x, z, colliders, 100), `blocked at (${x.toFixed(2)}, ${z.toFixed(2)})`);
    }
  };
  route({ x: -5.7, z: 13 }, { x: -5.7, z: 0 });
  route({ x: -5.7, z: 0 }, { x: 4, z: 0 });
  route({ x: 4, z: 0 }, { x: 4, z: 13 });
  for (const [x, z] of [[-9.2, 10.48], [11.1, 0], [-8.6, -6.5], [7.4, -4]]) {
    assert.equal(isWalkable(x, z, colliders, 100), false);
  }
  group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(group);
  assert.ok(bounds.min.x >= -width / 2 && bounds.max.x <= width / 2);
  assert.ok(bounds.min.z >= -depth / 2 && bounds.max.z <= depth / 2);
  assert.ok(bounds.max.y <= height);
});

test('police station integrates once and can be entered from the city street', async () => {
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
  const stations = city.buildings.filter((record) => record.type === 'policeStation');
  assert.equal(stations.length, 1);
  const station = stations[0];
  assert.equal(city.districtAt(station.x, station.z), '霓光警察局');
  assert.equal(station.rotation, 0);
  for (const localX of [-5.7, 4]) for (let z = -90; z >= station.z; z -= 0.05) {
    const x = station.x + localX;
    const obstacles = city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle');
    assert.ok(isWalkable(x, z, obstacles, city.limit), `station entrance blocked at (${x.toFixed(2)}, ${z.toFixed(2)})`);
    assert.notEqual(city.groundHeight(x, z), null);
  }
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.set(station.x, 2, station.z + 18);
  camera.lookAt(station.x, 1, station.z);
  camera.updateMatrixWorld();
  city.update(0, 0.05, camera.position, camera.position, camera);
  assert.ok(scene.getObjectByName('police station interior light'));
  camera.position.set(500, 2, 500);
  camera.updateMatrixWorld();
  city.update(1, 0.05, camera.position, camera.position, camera);
  assert.equal(scene.getObjectByName('police station interior light'), undefined);
});
