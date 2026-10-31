import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createCivicLandmark } from '../src/city/civic-landmarks.js';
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
const center = { x: -315, z: 382.5 };
const point = (person) => ({ x: (person.minX + person.maxX) / 2, z: (person.minZ + person.maxZ) / 2 });

async function fixture() {
  const { loadTreeModels } = await import('../src/city/realistic-trees.js');
  const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
  const { createCity } = await import('../src/city/world.js');
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  const player = new THREE.Vector3(-340, 1.7, 442.5);
  camera.position.set(player.x, 4, player.z + 4); camera.lookAt(center.x, 1, center.z + 65);
  const routes = createCivicLandmark('stadium').routes.map((route) => ({ ...route, points: route.points.map((p) => ({ x: center.x + p.x, z: center.z + p.z })) }));
  return { city, camera, player, routes };
}

function routePosition(route, position) {
  const a = route.points[0], b = route.points.at(-1), horizontal = a.z === b.z;
  const along = horizontal ? position.x : position.z, cross = horizontal ? position.z : position.x;
  const line = horizontal ? a.z : a.x, low = Math.min(horizontal ? a.x : a.z, horizontal ? b.x : b.z);
  const high = Math.max(horizontal ? a.x : a.z, horizontal ? b.x : b.z);
  return { horizontal, along, cross, line, low, high };
}

test('real stadium visitors use both plaza and entrance paths in both directions', async () => {
  assert.ok(createCivicLandmark('airport').routes.every(Array.isArray), 'airport routes no longer use the supported array form');
  const { city, camera, player, routes } = await fixture();
  for (const route of routes) {
    const a = route.points[0], b = route.points.at(-1), steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
    for (let i = 0; i <= steps; i += 1) {
      const x = THREE.MathUtils.lerp(a.x, b.x, i / steps), z = THREE.MathUtils.lerp(a.z, b.z, i / steps);
      assert.ok(isWalkable(x, z, city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle'), city.limit), `stadium route blocked at ${x}, ${z}`);
      assert.notEqual(city.groundHeight(x, z), null);
    }
  }
  const visitors = routes.map(() => new Map());
  const completed = new Set();
  for (let tick = 0; tick < 4000 && completed.size < routes.length; tick += 1) {
    city.update(tick * 0.1, 0.1, player, camera.position, camera);
    for (const person of city.pedestrianObstacles) for (const [index, route] of routes.entries()) {
      const { along, cross, line, low, high } = routePosition(route, point(person));
      if (Math.abs(cross - line) > 0.04 || along < low - 0.05 || along > high + 0.05) continue;
      const state = visitors[index].get(person) || { low: false, high: false, leftLow: false, leftHigh: false };
      if (along < low + 0.3) state.low = true;
      if (along > high - 0.3) state.high = true;
      if (state.low && along > low + 2) state.leftLow = true;
      if (state.high && along < high - 2) state.leftHigh = true;
      visitors[index].set(person, state);
      if (state.low && state.high && state.leftLow && state.leftHigh) completed.add(index);
    }
  }
  assert.equal(completed.size, routes.length, `stadium routes did not complete a return journey: ${[...completed]}`);
});

test('stadium visitors walk around a player on both the plaza and entrance routes', async () => {
  for (const routeIndex of [0, 2]) {
    const { city, camera, player, routes } = await fixture(), route = routes[routeIndex], previous = new Map();
    let person, direction, blocker, startTick;
    for (let tick = 0; tick < 800 && !person; tick += 1) {
      city.update(tick * 0.1, 0.1, player, camera.position, camera);
      for (const candidate of city.pedestrianObstacles) {
        const position = point(candidate), p = routePosition(route, position), old = previous.get(candidate);
        if (old && Math.abs(p.cross - p.line) < 0.03 && p.along > p.low + 15 && p.along < p.high - 15 && Math.abs(p.along - old.along) > 0.03) {
          const nearby = city.pedestrianObstacles.some((other) => other !== candidate && Math.hypot(point(other).x - position.x, point(other).z - position.z) < 4);
          if (!nearby) {
            person = candidate; direction = Math.sign(p.along - old.along); blocker = p.along + direction * 1.5; startTick = tick;
            if (p.horizontal) player.set(blocker, 1.7, p.line); else player.set(p.line, 1.7, blocker);
            break;
          }
        }
        previous.set(candidate, p);
      }
    }
    assert.ok(person, `no moving visitor on stadium route ${routeIndex}`);
    let maxOffset = 0, passed = false;
    for (let tick = 0; tick < 400; tick += 1) {
      city.update((startTick + tick + 1) * 0.1, 0.1, player, camera.position, camera);
      assert.ok(city.pedestrianObstacles.includes(person), 'the tracked visitor disappeared');
      const position = point(person), p = routePosition(route, position);
      assert.ok(Math.hypot(position.x - player.x, position.z - player.z) >= 0.79, 'a visitor walked into the player');
      maxOffset = Math.max(maxOffset, Math.abs(p.cross - p.line));
      if ((p.along - blocker) * direction > 1 && maxOffset > 0.5 && Math.abs(p.cross - p.line) < 0.05) { passed = true; break; }
    }
    assert.ok(passed, `visitor failed to pass the player and rejoin stadium route ${routeIndex}`);
  }
});
