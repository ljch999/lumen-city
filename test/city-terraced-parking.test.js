import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createTerracedParking, terracedParkingGround } from '../src/city/terraced-parking.js';
import { createDriving } from '../src/city/driving.js';
import { isWalkable, movePlayer } from '../src/city/navigation.js';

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

test('the visible ramp and parking deck support feet at the same height throughout the route', () => {
  const parking = createTerracedParking();
  parking.group.updateMatrixWorld(true);
  for (let z = 13; z >= -11; z -= 0.2) {
    const height = terracedParkingGround(-8, z);
    const ray = new THREE.Raycaster(new THREE.Vector3(-8, height + 0.4, z), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObject(parking.group, true)[0];
    assert.ok(hit && Math.abs(hit.point.y - height) < 0.04, `walkable surface and visual ramp differ at ${z}`);
  }
  const position = { x: -8, z: 15 };
  let previous = 0;
  for (let i = 0; i < 116; i += 1) {
    movePlayer(position, 0, -0.2, parking.colliders, 100);
    const height = terracedParkingGround(position.x, position.z) ?? 0;
    assert.ok(Math.abs(height - previous) < 0.06, 'the ramp has an abrupt change in height');
    previous = height;
  }
  assert.ok(position.z < -8 && previous > 2.7, 'the footpath cannot reach the upper deck');
  for (const [x, z] of [[-12.15, 0], [-3.85, 0], [0, -5.85], [0.5, -14.15], [13.15, -10]]) {
    assert.equal(isWalkable(x, z, parking.colliders, 100), false, 'an unprotected height edge is walkable');
  }
});

test('a driven car can climb the ramp and turn onto the upper parking deck', () => {
  const parking = createTerracedParking(), scene = new THREE.Scene();
  const obstacles = parking.colliders.map((box) => ({ ...box, minX: box.minX + 15, maxX: box.maxX + 15, minZ: box.minZ + 20, maxZ: box.maxZ + 20 }));
  const city = { hour: 12, limit: 100, obstacles, pedestrianObstacles: [], traffic: { vehicles: [] },
    nearbyObstacles: () => obstacles, addDynamicObstacle(box) { obstacles.push(box); } };
  const ground = (x, z) => terracedParkingGround(x - 15, z - 20) ?? 0;
  const driving = createDriving(scene, city, ground);
  assert.equal(driving.enter({ x: 4, y: 1.7, z: 35 }).ok, true);
  for (let i = 0; i < 500 && driving.group.position.z - 20 > -7; i += 1) {
    driving.update(0.05, driving.speed < 2 ? 0.4 : 0, 0, false);
  }
  assert.ok(driving.group.position.z - 20 <= -7, 'the car cannot reach the top of the ramp');
  assert.ok(driving.group.position.y > 2.7, 'the car did not rise with the ramp');
  for (let i = 0; i < 100 && driving.heading > -1.45; i += 1) {
    driving.update(0.05, driving.speed < 2 ? 0.4 : 0, 1, false);
  }
  assert.ok(driving.heading < -1.4 && driving.group.position.x - 15 > -4, 'the car cannot turn into the upper parking area');
  assert.ok(driving.group.position.z - 20 > -13, 'the car crossed the back railing');
});

test('the parking center occupies a street plot and has an actual near and distant model', async () => {
  const { loadTreeModels } = await import('../src/city/realistic-trees.js');
  const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
  const { createCity } = await import('../src/city/world.js');
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const scene = new THREE.Scene(), city = createCity(scene);
  const sites = city.buildings.filter((record) => record.type === 'terracedParking');
  assert.equal(sites.length, 1);
  const site = sites[0], camera = new THREE.PerspectiveCamera();
  assert.equal(city.districtAt(site.x, site.z), '星环停车中心');
  const start = new THREE.Vector3(site.x - 8, 1.7, site.z + 20);
  camera.position.copy(start); city.update(0.1, 0.1, start, camera.position, camera);
  for (let z = 20; z >= -9; z -= 0.1) {
    const x = site.x - 8, worldZ = site.z + z;
    assert.ok(isWalkable(x, worldZ, city.nearbyObstacles(x, worldZ).filter((box) => box.kind !== 'vehicle'), city.limit), `street access blocked at ${z}`);
    assert.ok(Math.abs(city.groundHeight(x, worldZ) - (terracedParkingGround(-8, z) ?? 0)) < 0.001);
  }
  const offsetX = site.x - 15, offsetZ = site.z - 15, dynamic = [];
  const drivingCity = { hour: 12, limit: 100, obstacles: dynamic, pedestrianObstacles: [], traffic: { vehicles: [] },
    nearbyObstacles: (x, z) => city.nearbyObstacles(x + offsetX, z + offsetZ).filter((box) => box.kind !== 'vehicle').map((box) => ({
      ...box, minX: box.minX - offsetX, maxX: box.maxX - offsetX, minZ: box.minZ - offsetZ, maxZ: box.maxZ - offsetZ,
    })).concat(dynamic),
    addDynamicObstacle(box) { dynamic.push(box); } };
  const driver = createDriving(scene, drivingCity, (x, z) => city.groundHeight(x + offsetX, z + offsetZ));
  assert.equal(driver.enter({ x: 4, y: 1.7, z: 35 }).ok, true);
  for (let i = 0; i < 600 && driver.group.position.z + offsetZ > site.z - 7; i += 1) {
    driver.update(0.05, driver.speed < 2 ? 0.4 : 0, 0, false);
  }
  assert.ok(driver.group.position.z + offsetZ <= site.z - 7 && driver.group.position.y > 2.7,
    'a car cannot drive from the real street to the upper level');
  assert.ok(scene.getObjectByName('parking access ramp'), 'detailed ramp missing near the player');
  city.toggleWeather();
  camera.position.set(site.x + 5, 1.7, site.z + 3);
  city.update(0.2, 0.5, camera.position, camera.position, camera);
  assert.equal(city.underRainRoof, true, 'the covered parking is not sheltered');
  camera.position.set(site.x + 4, 4.5, site.z - 10);
  city.update(0.7, 0.5, camera.position, camera.position, camera);
  assert.equal(city.underRainRoof, false, 'the uncovered upper deck is sheltered');
  const matrix = new THREE.Matrix4(), proxy = site.proxyParts[0];
  proxy.proxy.getMatrixAt(proxy.index, matrix);
  assert.ok(matrix.elements[13] < -900, 'far model overlaps the detailed parking center');
  camera.position.set(500, 2, 500); city.update(1.2, 0.1, camera.position, camera.position, camera);
  proxy.proxy.getMatrixAt(proxy.index, matrix);
  assert.ok(matrix.elements[13] > 0, 'parking center disappears in the distance');
});
