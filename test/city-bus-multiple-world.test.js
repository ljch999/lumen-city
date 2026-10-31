import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop,
  set: (target, key, value) => (target[key] = value, true),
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
const [{ loadTreeModels }, { loadUrbanLandmarks }, { createCity }, { createDriving }, { createBicycle }] = await Promise.all([
  import('../src/city/realistic-trees.js'), import('../src/city/urban-landmarks.js'), import('../src/city/world.js'),
  import('../src/city/driving.js'), import('../src/city/bicycle.js'),
]);
await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);

for (const direction of [1, -1]) test(`the ${direction > 0 ? 'southbound' : 'northbound'} city bus carries two passengers and releases both`, () => {
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  createDriving(scene, city, city.groundHeight);
  createBicycle(scene, city, city.groundHeight);
  const bus = city.busService.buses.find((item) => item.car.direction === direction), first = bus.stops[0];
  const player = new THREE.Vector3(first.road + first.side * 27, 1.7, first.z), hips = scene.getObjectByName('pedestrians hips');
  const matrix = new THREE.Matrix4(); camera.position.copy(player);
  let waiting = false, time = 0;
  for (; time < 80 && !waiting; time += 0.1) {
    city.update(time, 0.1, player, camera.position, camera);
    for (let i = 0; i < hips.count; i += 1) {
      if (hips.geometry.getAttribute('instanceFade').getX(i) < 0.9) continue;
      hips.getMatrixAt(i, matrix);
      if (Math.hypot(matrix.elements[12] - (first.x + first.side * 0.3), matrix.elements[14] - first.z) < 0.05 && matrix.elements[13] < 0.68) waiting = true;
    }
  }
  assert.ok(waiting, 'no passenger was waiting at the first stop');
  bus.car.fixed = bus.car.road - direction * 3.4;
  bus.car.along = first.z - direction * 15;
  bus.car.travelSpeed = 0;
  Object.assign(bus.car.obstacle, { minX: bus.car.fixed - 1.55, maxX: bus.car.fixed + 1.55, minZ: bus.car.along - 5.65, maxZ: bus.car.along + 5.65 });
  Object.assign(bus, { phase: 'running', served: null, target: null, lastX: bus.car.fixed, lastZ: bus.car.along });
  let pair, departed = false;
  for (let tick = 0; tick < 6000 && !departed; tick += 1) {
    player.set(first.road + first.side * 27, 1.7, bus.car.along + direction * 25);
    camera.position.copy(player);
    city.update(time + tick * 0.1, 0.1, player, camera.position, camera);
    if (bus.riders.length === 2 && bus.riders.every((rider) => rider.transit.phase === 'ride')) pair ||= [...bus.riders];
    if (!pair) continue;
    if (pair.every((person) => person.transit)) {
      const [a, b] = pair;
      if (Math.abs(a.ground - b.ground) < 1.6) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 0.63, 'passengers overlapped');
    }
    departed = pair.every((person) => !person.transit);
  }
  assert.ok(pair, 'two passengers did not ride together');
  assert.ok(departed, 'both passengers did not get off');
});
