import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createFireStation } from '../src/city/fire-station.js';
import { isWalkable } from '../src/city/navigation.js';

test('the lobby and garage remain reachable while their walls and vehicle block movement', () => {
  const context = { fillRect() {}, fillText() {} };
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  const { group, colliders } = createFireStation();
  const walkable = (x, z) => isWalkable(x, z, colliders, 100);
  const route = (a, b) => {
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    for (let t = 0; t <= 1; t += 0.05 / length) {
      const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
      assert.ok(walkable(x, z), `blocked at (${x.toFixed(2)}, ${z.toFixed(2)})`);
    }
  };
  route({ x: -7.6, z: 13 }, { x: -7.6, z: 0 });
  route({ x: -7.6, z: 0 }, { x: 1, z: 0 });
  route({ x: 1, z: 13 }, { x: 1, z: -6.5 });
  assert.equal(walkable(-10.1, 10.55), false, 'shopfront glazing should block passage');
  assert.equal(walkable(11.1, 0), false, 'side wall should block passage');
  assert.equal(walkable(7.35, -3.25), false, 'parked engine should block passage');
  group.updateMatrixWorld(true);
  const size = new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3());
  assert.ok(size.x < 24 && size.z < 24, `station exceeds the plot: ${size.toArray()}`);
});

test('the station is placed once in the city and reached from the street', async () => {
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
  const stations = city.buildings.filter((record) => record.type === 'fireStation');
  assert.equal(stations.length, 1);
  const station = stations[0];
  assert.equal(city.districtAt(station.x, station.z), '霓光消防站');
  for (const [localX, end] of [[-7.6, 0], [1, -6.5]]) for (let z = -90; z >= station.z + end; z -= 0.05) {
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
  assert.ok(scene.getObjectByName('fire station interior light'));
  camera.position.set(500, 2, 500);
  camera.updateMatrixWorld();
  city.update(1, 0.05, camera.position, camera.position, camera);
  assert.equal(scene.getObjectByName('fire station interior light'), undefined);
});
