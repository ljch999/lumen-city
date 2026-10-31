import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MARKET } from '../src/city/districts.js';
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
const { loadTreeModels } = await import('../src/city/realistic-trees.js');
const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
const { createMarketDistrict } = await import('../src/city/market-district.js');
const { createCity } = await import('../src/city/world.js');
await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);

function assertPedestrianClear(x, z, boxes) {
  for (const box of boxes) {
    const nearestX = Math.max(box.minX, Math.min(x, box.maxX));
    const nearestZ = Math.max(box.minZ, Math.min(z, box.maxZ));
    assert.ok(Math.hypot(x - nearestX, z - nearestZ) >= 0.25 - 1e-8, 'shopper entered an obstacle');
  }
}

test('market visitors can reach stalls and browse without entering obstacles or one another', () => {
  const scene = new THREE.Scene(), city = createCity(scene), market = createMarketDistrict();
  const cx = (MARKET.minX + MARKET.maxX) / 2, cz = (MARKET.minZ + MARKET.maxZ) / 2;
  const fixedAt = (x, z) => city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle');
  const endpoints = market.customerRoutes.map((route) => ({ x: cx + route.points.at(-1).x, z: cz + route.points.at(-1).z }));
  for (const route of [...market.routes.map((points) => ({ points })), ...market.customerRoutes]) {
    for (let i = 1; i < route.points.length; i += 1) {
      const a = route.points[i - 1], b = route.points[i];
      const count = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2);
      for (let j = 0; j <= count; j += 1) {
        const x = cx + THREE.MathUtils.lerp(a.x, b.x, j / count), z = cz + THREE.MathUtils.lerp(a.z, b.z, j / count);
        assert.ok(isWalkable(x, z, fixedAt(x, z), city.limit), `market route blocked at ${x.toFixed(1)},${z.toFixed(1)}`);
        assert.notEqual(city.groundHeight(x, z), null);
      }
    }
  }
  const player = new THREE.Vector3(cx - 15, 1.7, cz + 8);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.copy(player);
  camera.lookAt(cx - 41, 1.7, cz + 40);
  const light = scene.getObjectByName('market stall night light');
  city.advanceTime();
  city.update(0, 0.1, player, camera.position, camera);
  assert.ok(light.visible && light.intensity > 0, 'nearby market did not light up at night');
  market.update({ x: -41, y: 1.7, z: 40.5 }, 0);
  assert.equal(market.group.getObjectByName('market stall night light').visible, false, 'market light stays on during the day');
  market.update({ x: 100, y: 1.7, z: 0 }, 1);
  assert.equal(market.group.getObjectByName('market stall night light').visible, false, 'distant market light stays on');
  const stays = new Map(), browsed = new Set(), shoppers = new Map(), positions = new Map(), snapshots = [];
  let simultaneous = 0, longestSimultaneous = 0;
  for (let tick = 0; tick < 6000; tick += 1) {
    city.update(tick * 0.1, 0.1, player, camera.position, camera);
    const people = city.pedestrianObstacles.map((box) => ({ box, x: (box.minX + box.maxX) / 2, z: (box.minZ + box.maxZ) / 2 }));
    if (tick % 1000 === 0) snapshots.push(people.filter((person) => person.x > cx - 47 && person.x < cx - 35 && person.z > cz + 20 && person.z < cz + 52).map((person) => [+(person.x - cx).toFixed(1), +(person.z - cz).toFixed(1)]));
    let browsing = 0;
    for (const person of people) {
      if (person.x < MARKET.minX || person.x > MARKET.maxX || person.z < MARKET.minZ || person.z > MARKET.maxZ) continue;
      const previousPosition = positions.get(person.box);
      if (previousPosition?.tick === tick - 1) {
        assert.ok(Math.hypot(person.x - previousPosition.x, person.z - previousPosition.z) < 0.16, 'visitor moved discontinuously');
      }
      positions.set(person.box, { x: person.x, z: person.z, tick });
      if (shoppers.has(person.box)) {
        assert.ok(Math.abs(person.x - cx) <= 59 && Math.abs(person.z - cz) <= 59, 'shopper entered the perimeter road');
      }
      assert.ok(Math.hypot(person.x - player.x, person.z - player.z) >= 0.59, 'visitor entered player');
      assertPedestrianClear(person.x, person.z, fixedAt(person.x, person.z));
      for (const other of people) if (other !== person) {
        assert.ok(Math.hypot(person.x - other.x, person.z - other.z) >= 0.5, 'market visitors overlapped');
      }
      const index = endpoints.findIndex((point) => Math.hypot(person.x - point.x, person.z - point.z) < 0.02);
      const previous = stays.get(person.box);
      const frames = index >= 0 && previous?.index === index && previous.tick === tick - 1 ? previous.frames + 1 : index >= 0 ? 1 : 0;
      stays.set(person.box, { index, frames, tick });
      if (frames >= 10) browsing += 1;
      if (frames >= 30) {
        browsed.add(index);
        if (!shoppers.has(person.box)) shoppers.set(person.box, new Set());
        shoppers.get(person.box).add(index);
      }
    }
    simultaneous = browsing >= 2 ? simultaneous + 1 : 0;
    longestSimultaneous = Math.max(longestSimultaneous, simultaneous);
  }
  assert.equal(browsed.size, 4, `visitors browsed stalls ${[...browsed]}: ${JSON.stringify(snapshots)}`);
  assert.ok([...shoppers.values()].some((visited) => visited.size === 4), 'no shopper changed among all four stalls');
  assert.ok(longestSimultaneous >= 5, `two customers never browsed together (longest ${longestSimultaneous} frames)`);
});

test('a real market shopper sidesteps a player behind them and rejoins the route', () => {
  const scene = new THREE.Scene(), city = createCity(scene), market = createMarketDistrict();
  const cx = (MARKET.minX + MARKET.maxX) / 2, cz = (MARKET.minZ + MARKET.maxZ) / 2;
  const endpoints = market.customerRoutes.map((route) => ({ x: cx + route.points.at(-1).x, z: cz + route.points.at(-1).z }));
  const player = new THREE.Vector3(cx - 15, 1.7, cz + 8);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.copy(player); camera.lookAt(cx - 41, 1.7, cz + 40);
  let tracked, destination, side, previous, lateral = 0, passed = false, departed = false, placedAt = -1;
  for (let tick = 0; tick < 3000 && !departed; tick += 1) {
    city.update(tick * 0.1, 0.1, player, camera.position, camera);
    const people = city.pedestrianObstacles.map((box) => ({ box, x: (box.minX + box.maxX) / 2, z: (box.minZ + box.maxZ) / 2 }));
    if (!tracked) for (const person of people) {
      const endpoint = endpoints.find((point) => Math.hypot(person.x - point.x, person.z - point.z) < 0.02);
      if (!endpoint) continue;
      const direction = endpoint.x < cx - 41 ? 1 : -1;
      const x = endpoint.x + direction * 1.1, z = endpoint.z;
      if (!isWalkable(x, z, city.nearbyObstacles(x, z), city.limit) || people.some((other) => other !== person && Math.hypot(other.x - x, other.z - z) < 1.2)) continue;
      tracked = person.box; destination = endpoint; side = direction; previous = { x: person.x, z: person.z };
      player.set(x, 1.7, z); camera.position.copy(player); camera.lookAt(endpoint.x, 1.7, endpoint.z);
      placedAt = tick;
      break;
    }
    if (tracked && tick > placedAt) {
      const person = people.find((item) => item.box === tracked);
      assert.ok(person, 'the shopper disappeared while avoiding the player');
      assert.ok(Math.hypot(person.x - previous.x, person.z - previous.z) < 0.16, 'the shopper moved discontinuously');
      assert.ok(Math.hypot(person.x - player.x, person.z - player.z) >= 0.59, 'the shopper crossed the player');
      assertPedestrianClear(person.x, person.z, city.nearbyObstacles(person.x, person.z).filter((box) => box.kind !== 'vehicle'));
      assert.ok(Math.abs(person.x - cx) <= 59 && Math.abs(person.z - cz) <= 59, 'the shopper entered the road while avoiding the player');
      for (const other of people) if (other !== person) assert.ok(Math.hypot(person.x - other.x, person.z - other.z) >= 0.5, 'the shopper crossed another pedestrian');
      lateral = Math.max(lateral, Math.abs(person.z - destination.z));
      if (side * (person.x - player.x) > 0.6 && lateral > 0.8) passed = true;
      if (passed && Math.hypot(person.x - destination.x, person.z - destination.z) > 6) departed = true;
      previous = { x: person.x, z: person.z };
      if (tick - placedAt > 600) break;
    }
  }
  assert.ok(tracked, 'no shopper reached a stall');
  assert.ok(departed, `shopper did not safely pass and rejoin after player approached (passed: ${passed}, sideways: ${lateral.toFixed(2)}m)`);
});

test('a real shopper recovers when the player occupies the common market route endpoint', () => {
  const scene = new THREE.Scene(), city = createCity(scene), market = createMarketDistrict();
  const cx = (MARKET.minX + MARKET.maxX) / 2, cz = (MARKET.minZ + MARKET.maxZ) / 2;
  const endpoint = market.customerRoutes[2].points.at(-1);
  const destination = { x: cx + endpoint.x, z: cz + endpoint.z };
  const origin = { x: cx - 41, z: cz + 40.5 };
  const player = new THREE.Vector3(cx - 15, 1.7, cz + 8);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.copy(player); camera.lookAt(cx - 41, 1.7, cz + 40);
  let tracked, previous, placedAt = -1, still = 0, longest = 0, minZ = Infinity, maxZ = -Infinity;
  for (let tick = 0; tick < 6600; tick += 1) {
    city.update(tick * 0.1, 0.1, player, camera.position, camera);
    const people = city.pedestrianObstacles.map((box) => ({ box, x: (box.minX + box.maxX) / 2, z: (box.minZ + box.maxZ) / 2 }));
    if (!tracked) for (const person of people) {
      if (Math.hypot(person.x - destination.x, person.z - destination.z) >= 0.02) continue;
      if (people.some((other) => other !== person && Math.hypot(other.x - origin.x, other.z - origin.z) < 0.65)) continue;
      tracked = person.box; previous = { x: person.x, z: person.z }; placedAt = tick;
      player.set(origin.x, 1.7, origin.z); camera.position.copy(player);
      break;
    }
    if (tracked && tick > placedAt) {
      const person = people.find((item) => item.box === tracked);
      assert.ok(person, 'shopper disappeared');
      const step = Math.hypot(person.x - previous.x, person.z - previous.z);
      assert.ok(step < 0.16, 'shopper moved discontinuously');
      assert.ok(Math.hypot(person.x - player.x, person.z - player.z) >= 0.59, 'shopper crossed player');
      assertPedestrianClear(person.x, person.z, city.nearbyObstacles(person.x, person.z).filter((box) => box.kind !== 'vehicle'));
      assert.ok(Math.abs(person.x - cx) <= 59 && Math.abs(person.z - cz) <= 59, 'shopper entered the road');
      for (const other of people) if (other !== person) assert.ok(Math.hypot(person.x - other.x, person.z - other.z) >= 0.5, 'shopper crossed another pedestrian');
      still = step < 0.000001 ? still + 0.1 : 0;
      longest = Math.max(longest, still);
      minZ = Math.min(minZ, person.z); maxZ = Math.max(maxZ, person.z);
      previous = { x: person.x, z: person.z };
      if (tick - placedAt === 600) break;
    }
  }
  assert.ok(tracked, 'no customer reached flower stall');
  assert.ok(maxZ - minZ > 4 && longest < 12, `shopper stuck near origin (longest stop ${longest.toFixed(1)}s; z range ${(maxZ-minZ).toFixed(1)}m)`);
});
