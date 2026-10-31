import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { arterialPose } from '../src/city/arterial-traffic.js';
import { arterialZ } from '../src/city/districts.js';
import { createTraffic } from '../src/city/traffic.js';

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
const overlap = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;

test('all junction directions transfer without touching the actual city scenery', async () => {
  const { loadTreeModels } = await import('../src/city/realistic-trees.js');
  const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
  const { createCity } = await import('../src/city/world.js');
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const city = createCity(new THREE.Scene()), fixed = city.obstacles.filter((box) => box.kind !== 'vehicle');
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 3000), player = { x: 5000, y: 1.7, z: 5000 };
  camera.position.set(5000, 30, 5000);
  for (const road of [-540, 0, 135, 270, 405]) for (const axis of ['arterial', 'z']) for (const direction of [-1, 1]) {
    const traffic = createTraffic(new THREE.Scene(), fixed.slice(), { limit: 1079, coastX: 450 });
    traffic.setPedestrianObstacles([]);
    const car = traffic.vehicles.find((item) => item.axis === axis && item.direction === direction && item.id % 4 === 3);
    traffic.vehicles.splice(0, traffic.vehicles.length, car);
    if (axis === 'arterial') {
      car.along = road - direction * (road === 405 ? 25 : 40);
      Object.assign(car.obstacle, arterialPose(car.along, direction, car.size).bounds);
    } else {
      car.road = road;
      car.fixed = road + (direction < 0 ? 3.4 : -3.4);
      car.along = arterialZ(road) - direction * 25;
      const width = 1.1 * car.size.x, length = 2.3 * car.size.z;
      Object.assign(car.obstacle, { minX: car.fixed - width, maxX: car.fixed + width, minZ: car.along - length, maxZ: car.along + length });
    }
    car.travelSpeed = 0;
    if (road === -540) {
      car.parked = true;
      while (traffic.aspect('z', road, -540) !== 'green') traffic.update(0.05, player, camera);
      car.parked = false;
    }
    let started = false;
    for (let tick = 0; tick < 600 && car.axis === axis; tick += 1) {
      traffic.update(0.05, player, camera);
      const x = (car.obstacle.minX + car.obstacle.maxX) / 2, z = (car.obstacle.minZ + car.obstacle.maxZ) / 2;
      for (const box of city.nearbyObstacles(x, z)) if (box.kind !== 'vehicle') {
        assert.equal(overlap(car.obstacle, box), false, `${road} ${axis} ${direction} hit ${box.kind}`);
      }
      started ||= Boolean(car.interchange);
    }
    assert.ok(started && car.axis !== axis, `road ${road} ${axis} ${direction} did not complete a real-scene transfer`);
  }
});
