import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createShoppingArcade, createShoppingArcadeProxy, setShoppingArcadeLighting } from '../src/city/shopping-arcade.js';
import { createPedestrians } from '../src/city/pedestrians.js';
import { isWalkable } from '../src/city/navigation.js';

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

test('all streets and shops connect through the arcade without crossing walls or counters', () => {
  const arcade = createShoppingArcade();
  const clear = (x, z) => isWalkable(x, z, arcade.colliders, 100);
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    for (let distance = 0; distance <= 16; distance += 0.05) assert.ok(clear(dx * distance, dz * distance), `entrance blocked at ${dx * distance}, ${dz * distance}`);
  }
  for (const route of arcade.routes) for (let i = 1; i < route.points.length; i += 1) {
    const a = route.points[i - 1], b = route.points[i], steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.05);
    for (let j = 0; j <= steps; j += 1) {
      const x = THREE.MathUtils.lerp(a.x, b.x, j / steps), z = THREE.MathUtils.lerp(a.z, b.z, j / steps);
      assert.ok(clear(x, z), `shop route blocked at ${x}, ${z}`);
    }
  }
  for (const [x, z] of [[7.2, 11.3], [-11.3, -7.2], [3, 9.4], [-9.4, -3], [9.55, 6.3], [-9.55, -6.3], [-6.25, 9]]) {
    assert.equal(clear(x, z), false, `glass or furniture did not block movement at ${x}, ${z}`);
  }
});

test('the detailed arcade and distant silhouette fit the plot and respond to night', () => {
  const arcade = createShoppingArcade();
  arcade.group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(arcade.group);
  assert.ok(bounds.min.x >= -arcade.width / 2 && bounds.max.x <= arcade.width / 2);
  assert.ok(bounds.min.z >= -arcade.depth / 2 && bounds.max.z <= arcade.depth / 2);
  assert.ok(bounds.max.y <= arcade.height);
  for (const part of createShoppingArcadeProxy()) {
    assert.ok(Math.abs(part.x) + part.w / 2 <= arcade.width / 2);
    assert.ok(Math.abs(part.z) + part.d / 2 <= arcade.depth / 2);
    assert.ok(part.y + part.h / 2 <= arcade.height);
  }
  const material = arcade.group.getObjectByName('arcade sign 0').material;
  setShoppingArcadeLighting(0);
  const daylight = material.emissiveIntensity;
  setShoppingArcadeLighting(1);
  assert.ok(material.emissiveIntensity > daylight, 'shop signs did not light up at night');
  assert.ok(arcade.group.getObjectByName('shopping arcade light'), 'the interior light is missing');
});

test('shoppers reach the four counters, pause to browse, and leave', () => {
  const arcade = createShoppingArcade(), scene = new THREE.Scene();
  const pedestrians = createPedestrians(scene, {
    limit: 500, coastX: 500, obstaclesAt: () => arcade.colliders, trafficAspect: () => 'red', canSpawn: () => false, routes: arcade.routes,
  });
  const player = { x: 0, y: 1.7, z: 30 }, visited = new Map(), dwell = new Map(), departed = new Set();
  for (let tick = 0; tick < 3000 && departed.size < 4; tick += 1) {
    pedestrians.update(tick * 0.1, 0.1, player);
    for (const person of pedestrians.obstacles) {
      const x = (person.minX + person.maxX) / 2, z = (person.minZ + person.maxZ) / 2;
      for (const route of arcade.routes) {
        const end = route.points[route.points.length - 1], key = `${end.x},${end.z}`;
        if (Math.hypot(x - end.x, z - end.z) < 0.05) {
          visited.set(key, person);
          dwell.set(key, (dwell.get(key) || 0) + 1);
        }
        if (visited.get(key) === person && Math.hypot(x - end.x, z - end.z) > 2) departed.add(key);
      }
      for (const box of arcade.colliders) {
        const nx = Math.max(box.minX, Math.min(x, box.maxX)), nz = Math.max(box.minZ, Math.min(z, box.maxZ));
        assert.ok(Math.hypot(x - nx, z - nz) >= 0.25 - 1e-6, 'a shopper entered glass or furniture');
      }
    }
  }
  assert.equal(visited.size, 4, 'one or more shops were not visited');
  assert.ok([...dwell.values()].every((ticks) => ticks >= 30), 'a shopper did not stop at a counter');
  assert.equal(departed.size, 4, 'a shopper did not leave the counter');
});

test('the arcade connects to real sidewalks and its shoppers use the city routes', async () => {
  const { loadTreeModels } = await import('../src/city/realistic-trees.js');
  const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
  const { createCity } = await import('../src/city/world.js');
  const { roadWidth } = await import('../src/city/districts.js');
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const scene = new THREE.Scene(), city = createCity(scene), arcade = createShoppingArcade();
  const records = city.buildings.filter((record) => record.type === 'shoppingArcade');
  assert.equal(records.length, 1);
  const site = records[0];
  assert.deepEqual([site.x, site.z], [157.5, -202.5]);
  assert.equal(city.districtAt(site.x, site.z), '星岸商业廊街');
  for (const route of arcade.routes) for (let i = 1; i < route.points.length; i += 1) {
    const a = route.points[i - 1], b = route.points[i];
    const count = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
    for (let j = 0; j <= count; j += 1) {
      const x = site.x + THREE.MathUtils.lerp(a.x, b.x, j / count);
      const z = site.z + THREE.MathUtils.lerp(a.z, b.z, j / count);
      const fixed = city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle');
      assert.ok(isWalkable(x, z, fixed, city.limit), `arcade route blocked at ${x}, ${z}`);
      assert.notEqual(city.groundHeight(x, z), null);
      const roadX = Math.round(x / 45) * 45, roadZ = Math.round(z / 45) * 45;
      assert.ok(Math.abs(x - roadX) >= roadWidth(roadX) / 2 + 0.25 && Math.abs(z - roadZ) >= roadWidth(roadZ) / 2 + 0.25, 'shopper route enters a vehicle lane');
    }
  }
  const player = new THREE.Vector3(site.x, 1.7, site.z + 22), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.copy(player);
  const reached = new Map(), departed = new Set();
  for (let tick = 0; tick < 1000 && departed.size < 4; tick += 1) {
    city.update(tick * 0.1, 0.1, player, camera.position, camera);
    for (const person of city.pedestrianObstacles) {
      const x = (person.minX + person.maxX) / 2, z = (person.minZ + person.maxZ) / 2;
      for (const [i, route] of arcade.routes.entries()) {
        const end = route.points.at(-1), distance = Math.hypot(x - site.x - end.x, z - site.z - end.z);
        if (distance < 0.06) reached.set(i, person);
        if (reached.get(i) === person && distance > 2) departed.add(i);
      }
    }
  }
  assert.equal(reached.size, 4, 'a shop did not attract a visitor in the city');
  assert.equal(departed.size, 4, 'a visitor did not leave a shop');
  const matrix = new THREE.Matrix4(), proxy = site.proxyParts[0];
  assert.ok(scene.getObjectByName('shopping arcade light'), 'the detailed arcade did not load');
  proxy.proxy.getMatrixAt(proxy.index, matrix);
  assert.ok(matrix.elements[13] < -900, 'far arcade overlaps the detailed model');
  camera.position.set(500, 2, 500);
  city.update(101, 0.05, camera.position, camera.position, camera);
  assert.equal(scene.getObjectByName('shopping arcade light'), undefined);
  proxy.proxy.getMatrixAt(proxy.index, matrix);
  assert.ok(matrix.elements[13] > 0, 'distant arcade disappeared');
});
