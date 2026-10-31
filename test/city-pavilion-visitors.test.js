import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createFuturePavilion } from '../src/city/future-pavilion.js';
import { futurePavilionVisitorRoutes } from '../src/city/future-pavilion-visitors.js';
import { isWalkable } from '../src/city/navigation.js';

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

test('the exhibit visitor paths fit the pavilion entrance and ground-floor furniture', () => {
  const pavilion = createFuturePavilion();
  const groundFurniture = pavilion.layerColliders.filter((box) => box.minY < 1.8 && box.maxY > 0);
  for (const route of futurePavilionVisitorRoutes(0, 0)) {
    for (let i = 1; i < route.points.length; i += 1) {
      const a = route.points[i - 1], b = route.points[i];
      const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
      for (let step = 0; step <= steps; step += 1) {
        const x = THREE.MathUtils.lerp(a.x, b.x, step / steps), z = THREE.MathUtils.lerp(a.z, b.z, step / steps);
        assert.ok(isWalkable(x, z, [...pavilion.colliders, ...groundFurniture], 100), `visitor path blocked at ${x}, ${z}`);
      }
    }
  }
});

test('city visitors enter, pause at the exhibits, and return to the sidewalk without crossing furniture', () => {
  const scene = new THREE.Scene(), city = createCity(scene);
  const site = city.buildings.find((record) => record.type === 'futurePavilion');
  assert.ok(site, 'the pavilion is missing');
  const routes = futurePavilionVisitorRoutes(site.x, site.z);
  const viewer = new THREE.Vector3(site.x - 13, 1.7, site.z + 8);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.copy(viewer);
  const outside = new Set(), entered = new Set(), reached = new Map(), dwell = new Map(), departed = new Set();
  for (let tick = 0; tick < 6000 && departed.size < routes.length; tick += 1) {
    city.update(tick * 0.1, 0.1, viewer, camera.position, camera);
    for (const person of city.pedestrianObstacles) {
      const x = (person.minX + person.maxX) / 2, z = (person.minZ + person.maxZ) / 2;
      if (Math.abs(x - site.x) > 11 || Math.abs(z - site.z) > 18) continue;
      if (Math.abs(x - site.x) < 1.7 && z > site.z + 12.2 && z < site.z + 17) outside.add(person);
      if (outside.has(person) && Math.abs(x - site.x) < 1.7 && z < site.z + 10.5) entered.add(person);
      for (const box of city.nearbyLayerObstacles(x, z)) {
        if (box.minY >= 1.8 || box.maxY <= 0) continue;
        const dx = Math.max(box.minX - x, 0, x - box.maxX), dz = Math.max(box.minZ - z, 0, z - box.maxZ);
        assert.ok(Math.hypot(dx, dz) >= 0.25 - 1e-6, 'a visitor walked through ground-floor furniture');
      }
      for (const [index, route] of routes.entries()) {
        const end = route.points.at(-1), distance = Math.hypot(x - end.x, z - end.z);
        if (entered.has(person) && distance < 0.06) {
          reached.set(index, person);
          dwell.set(index, (dwell.get(index) || 0) + 1);
        }
        if (reached.get(index) === person && z > site.z + 12.2) departed.add(index);
      }
    }
  }
  assert.equal(reached.size, routes.length, 'not every exhibit received a visitor from the street');
  assert.ok([...dwell.values()].every((ticks) => ticks >= 20), 'a visitor did not pause at an exhibit');
  assert.equal(departed.size, routes.length, 'a visitor did not return to the sidewalk');
});

test('a visitor can get around a player standing in the pavilion aisle', () => {
  const scene = new THREE.Scene(), city = createCity(scene);
  const site = city.buildings.find((record) => record.type === 'futurePavilion');
  const player = new THREE.Vector3(site.x, 1.78, site.z + 5);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.copy(player);
  const outside = new Set(), entered = new Set();
  let passed = false;
  for (let tick = 0; tick < 4000 && !passed; tick += 1) {
    city.update(tick * 0.1, 0.1, player, camera.position, camera);
    for (const person of city.pedestrianObstacles) {
      const x = (person.minX + person.maxX) / 2, z = (person.minZ + person.maxZ) / 2;
      if (Math.abs(x - site.x) > 11 || Math.abs(z - site.z) > 18) continue;
      if (Math.abs(x - site.x) < 1.7 && z > site.z + 12.2 && z < site.z + 17) outside.add(person);
      if (outside.has(person) && Math.abs(x - site.x) < 1.7 && z < site.z + 10.5) entered.add(person);
      if (entered.has(person)) assert.ok(Math.hypot(x - player.x, z - player.z) >= 0.8 - 1e-6, 'a visitor walked into the player');
      for (const box of city.nearbyLayerObstacles(x, z)) {
        if (box.minY >= 1.8 || box.maxY <= 0) continue;
        const dx = Math.max(box.minX - x, 0, x - box.maxX), dz = Math.max(box.minZ - z, 0, z - box.maxZ);
        assert.ok(Math.hypot(dx, dz) >= 0.25 - 1e-6, 'a detouring visitor walked through furniture');
      }
      if (entered.has(person) && z < site.z + 4 && Math.hypot(x - player.x, z - player.z) >= 0.8) passed = true;
    }
  }
  assert.ok(passed, 'no visitor got past the player blocking the aisle');
});

test('opposing visitors pass through the pavilion entrance without a prolonged stalemate', () => {
  const scene = new THREE.Scene(), city = createCity(scene);
  const site = city.buildings.find((record) => record.type === 'futurePavilion');
  const player = new THREE.Vector3(site.x - 13, 1.7, site.z + 8);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.copy(player);
  const history = new Map(), outside = new Set(), exhibited = new Set();
  let encounter = null, passed = false;
  for (let tick = 0; tick < 1500 && !passed; tick += 1) {
    city.update(tick * 0.1, 0.1, player, camera.position, camera);
    const nearby = [];
    for (const person of city.pedestrianObstacles) {
      const x = (person.minX + person.maxX) / 2 - site.x, z = (person.minZ + person.maxZ) / 2 - site.z;
      if (Math.abs(x) > 15 || Math.abs(z) > 20) { history.delete(person); continue; }
      if (z > 12.2 && z < 17 && Math.abs(x) < 2) outside.add(person);
      if (Math.abs(z - 1.35) < 0.15 && [0, 4, 8].some((dest) => Math.abs(x - dest) < 0.15)) exhibited.add(person);
      const previous = history.get(person) || [];
      previous.push({ tick, z });
      while (previous.length && previous[0].tick < tick - 10) previous.shift();
      history.set(person, previous);
      const dz = previous.length >= 6 ? z - previous[0].z : 0;
      if (z > 8.5 && z < 17 && Math.abs(x) < 3) nearby.push({ person, x, z, dz });
    }
    for (let i = 0; i < nearby.length; i += 1) for (let j = i + 1; j < nearby.length; j += 1) {
      const a = nearby[i], b = nearby[j], distance = Math.hypot(a.x - b.x, a.z - b.z);
      assert.ok(distance >= 1.1 - 1e-6, 'visitors overlapped at the entrance');
      const low = a.z < b.z ? a : b, high = a.z < b.z ? b : a;
      if (!encounter && distance < 3.5 && low.dz > 0.2 && high.dz < -0.2 && exhibited.has(low.person) && outside.has(high.person)) {
        encounter = { outgoing: low.person, incoming: high.person, tick };
      }
      if (encounter && [a.person, b.person].includes(encounter.outgoing) && [a.person, b.person].includes(encounter.incoming)) {
        const outgoing = a.person === encounter.outgoing ? a : b, incoming = a.person === encounter.incoming ? a : b;
        if (outgoing.z > incoming.z + 0.5) passed = true;
      }
    }
    if (encounter) assert.ok(tick - encounter.tick <= 80, 'opposing visitors remained stuck at the entrance');
  }
  assert.ok(encounter && passed, 'no pair of opposing visitors passed at the entrance');
});
