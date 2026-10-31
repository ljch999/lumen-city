import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop,
  set: (target, key, value) => { target[key] = value; return true; },
});
globalThis.document = { baseURI: new URL('../', import.meta.url).href, createElement: () => ({ getContext: () => context }) };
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

test('the real city renders an NPC driver and removes it on takeover and parking', () => {
  const scene = new THREE.Scene(), city = createCity(scene);
  const car = city.traffic.vehicles.find((item) => item.role !== 'bus' && item.vehicleType === 2);
  city.traffic.vehicles.splice(0, city.traffic.vehicles.length, car);
  const x = (car.obstacle.minX + car.obstacle.maxX) / 2, z = (car.obstacle.minZ + car.obstacle.maxZ) / 2;
  const viewer = new THREE.Vector3(x + 18, 1.7, z + 18), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.set(x + 5, 2.5, z + 5); camera.lookAt(x, 1, z);
  city.update(0, 0, viewer, camera.position, camera);
  const drivers = scene.getObjectByName('traffic drivers');
  assert.ok(car.visualFade > 0 && drivers.visible && drivers.count === 1, 'a nearby service van has no rendered driver');
  assert.equal(city.traffic.takeControl(car), true);
  city.update(0.05, 0.05, viewer, camera.position, camera);
  assert.equal(drivers.count, 0, 'the NPC remained after the player took control');
  city.traffic.releaseControl(car);
  city.update(0.1, 0.05, viewer, camera.position, camera);
  assert.equal(drivers.count, 0, 'the NPC returned to a parked car');
});
