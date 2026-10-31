import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createCentralOfficeTower } from '../src/city/buildings.js';
import { isWalkable } from '../src/city/navigation.js';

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

test('the central office entrance and scenic lift are open, with solid walls and furnishings', () => {
  const building = createCentralOfficeTower();
  building.group.updateMatrixWorld(true);
  for (const x of [-1.1, 0, 1.1]) for (let z = 12; z >= -7.5; z -= 0.1) {
    assert.ok(isWalkable(x, z, building.colliders, 100), `office entry is blocked at ${x}, ${z}`);
  }
  for (const x of [-1.35, 0, 1.35]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, 1.7, 12), new THREE.Vector3(0, 0, -1));
    const hit = ray.intersectObject(building.group, true)[0];
    assert.ok(hit && hit.distance > 20, `the entrance has an unexpected visible obstruction at ${x}: ${hit?.object.name}`);
  }
  for (const name of ['office reception desk', 'office waiting bench base', 'office coffee table', 'office lobby planter']) {
    const item = building.group.getObjectByName(name), position = item.getWorldPosition(new THREE.Vector3());
    assert.equal(isWalkable(position.x, position.z, building.colliders, 100), false, `${name} has no collision`);
  }
  assert.equal(isWalkable(2.9, -8.7, building.colliders, 100), true, 'the scenic lift doorway is blocked');
  assert.equal(isWalkable(6.1, -8.7, building.colliders, 100), false, 'the closed office lift is walkable');
  assert.ok(building.group.getObjectByName('open office glass door'));
  assert.ok(building.group.getObjectByName('office lobby ceiling'));
});

test('the real city connects the central office to the sidewalk and shelters its lobby from rain', async () => {
  const { loadTreeModels } = await import('../src/city/realistic-trees.js');
  const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
  const { createCity } = await import('../src/city/world.js');
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  const tower = createCentralOfficeTower();
  const exclusions = city.flightTravelExclusions.filter((box) => box.minX < -22.5 && box.maxX > -22.5 && box.minZ < -22.5 && box.maxZ > -22.5);
  for (const y of [4.5, 10, 20, 30, 40, 50, 55, 60, 63]) {
    assert.ok(exclusions.some((box) => y >= box.minY && y <= box.maxY), `tower interior is not excluded at ${y} m`);
  }
  assert.equal(exclusions[0].minY, tower.ceilingBottom);
  assert.equal(exclusions.at(-1).maxY, tower.height);
  assert.ok(!exclusions.some((box) => box.minX < -19.6 && box.maxX > -19.6 && box.minZ < -30 && box.maxZ > -30 && box.minY <= 54.83 && box.maxY >= 53),
    'tower solid excludes the outdoor sky deck');
  for (const dx of [-1.1, 0, 1.1]) for (let localZ = 15; localZ >= -7.5; localZ -= 0.1) {
    const x = -22.5 + dx, z = -22.5 + localZ;
    const obstacles = city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle');
    assert.ok(isWalkable(x, z, obstacles, city.limit), `street-to-office route is blocked at ${x}, ${z}`);
    assert.equal(city.groundHeight(x, z), 0, 'lobby floor differs from standing height');
  }
  const light = scene.getObjectByName('office lobby light');
  const inside = new THREE.Vector3(-22.5, 1.7, -22.5), outside = new THREE.Vector3(-22.5, 1.7, -9.5);
  city.toggleWeather();
  camera.position.copy(inside); camera.lookAt(-22.5, 1.7, -31);
  for (let i = 0; i < 25; i += 1) city.update(i * 0.1, 0.1, inside, camera.position, camera);
  assert.equal(city.underRainRoof, true, 'rain enters the office lobby');
  assert.equal(light.visible, true, 'lobby light is missing near the entrance');
  const rain = scene.getObjectByName('city rainfall'), positions = rain.geometry.getAttribute('position');
  let protectedDrops = 0, outsideDrops = 0;
  for (let i = 0; i < positions.count; i += 2) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
    const length = Math.hypot(positions.getX(i + 1) - x, positions.getY(i + 1) - y, positions.getZ(i + 1) - z);
    if (x > -32.5 && x < -12.5 && z > -32.5 && z < -12.5 && y > 0 && y < tower.ceilingBottom) {
      protectedDrops += 1;
      assert.ok(length < 1e-5, 'a rain streak is visible inside the office');
    } else if (length > 0.1) outsideDrops += 1;
  }
  assert.ok(rain.visible && protectedDrops > 0 && outsideDrops > 0, 'rain should remain visible outside the dry office');
  camera.position.copy(outside);
  city.update(1, 0.5, outside, camera.position, camera);
  assert.equal(city.underRainRoof, false, 'office roof shelters the open street');
  const distant = new THREE.Vector3(200, 1.7, 200);
  camera.position.copy(distant);
  city.update(2, 0.5, distant, camera.position, camera);
  assert.equal(light.visible, false, 'office light remained active across the city');
});
