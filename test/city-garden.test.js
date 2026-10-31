import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CITY_GARDEN, roadWidth } from '../src/city/districts.js';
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
const { createCity } = await import('../src/city/world.js');
await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);

test('garden paths and the bridge connect to the city while the pond stays impassable', () => {
  const scene = new THREE.Scene(), city = createCity(scene);
  const centerX = (CITY_GARDEN.minX + CITY_GARDEN.maxX) / 2;
  const centerZ = (CITY_GARDEN.minZ + CITY_GARDEN.maxZ) / 2;
  assert.equal(city.districtAt(centerX, centerZ), '南岸水景公园');
  const fixedAt = (x, z) => city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle');
  let samples = 0;
  for (const route of city.map.gardenRoutes) for (let i = 1; i < route.points.length; i += 1) {
    const a = route.points[i - 1], b = route.points[i];
    const count = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2);
    for (let j = 0; j <= count; j += 1) {
      const x = THREE.MathUtils.lerp(a.x, b.x, j / count), z = THREE.MathUtils.lerp(a.z, b.z, j / count);
      assert.notEqual(city.groundHeight(x, z), null, `garden route has no ground at ${x.toFixed(1)},${z.toFixed(1)}`);
      assert.ok(isWalkable(x, z, fixedAt(x, z), city.limit), `garden route is blocked at ${x.toFixed(1)},${z.toFixed(1)}`);
      samples += 1;
    }
  }
  assert.ok(samples > 2000);
  assert.equal(city.groundHeight(centerX, centerZ + 6), null, 'pond was treated as safe ground');
  assert.equal(isWalkable(centerX, centerZ + 6, fixedAt(centerX, centerZ + 6), city.limit), false, 'pond has no collision');
  for (const side of [-1, 1]) for (const xSide of [-1, 1]) {
    const x = centerX + xSide * 4, z = centerZ + side * 12.2;
    assert.ok(isWalkable(x, z, fixedAt(x, z), city.limit), 'water collision unnecessarily blocks the dry pond edge');
  }
  for (const x of [CITY_GARDEN.minX - 3.4, CITY_GARDEN.minX + 3.4, CITY_GARDEN.maxX - 3.4, CITY_GARDEN.maxX + 3.4]) {
    for (let z = CITY_GARDEN.minZ + 12; z < CITY_GARDEN.maxZ - 12; z += 1) {
      assert.ok(isWalkable(x, z, fixedAt(x, z), city.limit), `garden blocks boundary traffic at ${x},${z}`);
      assert.notEqual(city.groundHeight(x, z), null);
    }
  }
  assert.equal(roadWidth(CITY_GARDEN.minX), 16);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.set(centerX - 30, 2, centerZ);
  camera.lookAt(centerX, 2, centerZ);
  camera.updateMatrixWorld();
  city.update(0, 0.05, camera.position, camera.position, camera);
  const deck = scene.getObjectByName('garden pedestrian bridge deck');
  assert.ok(deck);
  scene.updateMatrixWorld(true);
  let previous = 0;
  for (let dx = -20; dx <= 20; dx += 0.1) {
    const height = city.groundHeight(centerX + dx, centerZ);
    assert.ok(Math.abs(height - previous) < 0.02, `bridge ground jumps at ${dx.toFixed(1)}`);
    const ray = new THREE.Raycaster(new THREE.Vector3(centerX + dx, 10, centerZ), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObject(deck)[0];
    assert.ok(hit && Math.abs(hit.point.y - height - 0.025) < 0.005, `bridge surface differs from walk height at ${dx.toFixed(1)}`);
    previous = height;
  }
});

test('visitors use the garden paths and footbridge without entering the water', () => {
  const scene = new THREE.Scene(), city = createCity(scene);
  const centerX = (CITY_GARDEN.minX + CITY_GARDEN.maxX) / 2;
  const centerZ = (CITY_GARDEN.minZ + CITY_GARDEN.maxZ) / 2;
  const player = new THREE.Vector3(centerX - 28, 1.7, centerZ + 18);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.copy(player);
  camera.lookAt(centerX, 1.7, centerZ);
  const seen = new Set();
  let onBridge = false;
  for (let tick = 0; tick < 1200; tick += 1) {
    city.update(tick * 0.1, 0.1, player, camera.position, camera);
    for (const person of city.pedestrianObstacles) {
      const x = (person.minX + person.maxX) / 2, z = (person.minZ + person.maxZ) / 2;
      if (x <= CITY_GARDEN.minX || x >= CITY_GARDEN.maxX || z <= CITY_GARDEN.minZ || z >= CITY_GARDEN.maxZ) continue;
      seen.add(person);
      assert.notEqual(city.groundHeight(x, z), null, 'a garden visitor entered the pond');
      if (Math.abs(x - centerX) < 15 && Math.abs(z - centerZ) < 0.01) onBridge = true;
    }
  }
  assert.ok(seen.size >= 3, 'garden paths did not attract visitors');
  assert.ok(onBridge, 'no visitor used the footbridge');
});

test('visitors reach both pavilion benches, rest, and leave through the real garden', () => {
  const scene = new THREE.Scene(), city = createCity(scene);
  const centerX = (CITY_GARDEN.minX + CITY_GARDEN.maxX) / 2;
  const centerZ = (CITY_GARDEN.minZ + CITY_GARDEN.maxZ) / 2;
  const player = new THREE.Vector3(centerX - 28, 1.7, centerZ + 30);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.copy(player);
  camera.lookAt(centerX - 28, 1.7, centerZ + 20);
  const hips = scene.getObjectByName('pedestrians hips'), matrix = new THREE.Matrix4();
  const seated = new Map(), departed = new Set();
  for (let tick = 0; tick < 3000 && departed.size < 2; tick += 1) {
    city.update(tick * 0.1, 0.1, player, camera.position, camera);
    for (let i = 0; i < hips.count; i += 1) {
      if (hips.geometry.getAttribute('instanceFade').getX(i) < 0.9) continue;
      hips.getMatrixAt(i, matrix);
      const x = matrix.elements[12] - centerX, y = matrix.elements[13], z = matrix.elements[14] - centerZ;
      for (const benchX of [-32, -24]) {
        if (Math.abs(x - benchX) < 0.03 && Math.abs(z - 20.54) < 0.03 && y < 0.64) seated.set(benchX, i);
        if (seated.get(benchX) === i && Math.hypot(x - benchX, z - 20.54) > 3) departed.add(benchX);
      }
    }
  }
  assert.equal(seated.size, 2, 'both benches did not attract visitors');
  assert.equal(departed.size, 2, 'a seated visitor did not leave');
});

test('a seated garden visitor stands and passes a player blocking the way out', () => {
  const scene = new THREE.Scene(), city = createCity(scene);
  const cx = (CITY_GARDEN.minX + CITY_GARDEN.maxX) / 2, cz = (CITY_GARDEN.minZ + CITY_GARDEN.maxZ) / 2;
  const player = new THREE.Vector3(cx - 28, 1.7, cz + 30);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  const hips = scene.getObjectByName('pedestrians hips'), matrix = new THREE.Matrix4();
  let visitor, seatX, previous, placedAt = -1, passed = false;
  for (let tick = 0; tick < 2500 && !passed; tick += 1) {
    camera.position.copy(player); camera.lookAt(cx - 28, 1.7, cz + 20);
    city.update(tick * 0.1, 0.1, player, camera.position, camera);
    if (!visitor) for (let i = 0; i < hips.count; i += 1) {
      if (hips.geometry.getAttribute('instanceFade').getX(i) < 0.9) continue;
      hips.getMatrixAt(i, matrix);
      const x = matrix.elements[12], y = matrix.elements[13], z = matrix.elements[14];
      const benchX = [-32, -24].find((offset) => Math.abs(x - cx - offset) < 0.03);
      if (benchX === undefined || Math.abs(z - cz - 20.54) > 0.03 || y >= 0.64) continue;
      const candidate = city.pedestrianObstacles.find((box) => box.minX <= x && box.maxX >= x && box.minZ <= z && box.maxZ >= z);
      const px = cx + benchX, pz = cz + 21.9;
      if (!candidate || city.pedestrianObstacles.some((box) => box !== candidate && Math.hypot((box.minX + box.maxX) / 2 - px, (box.minZ + box.maxZ) / 2 - pz) < 1.2)) continue;
      assert.ok(isWalkable(px, pz, [...city.nearbyObstacles(px, pz), ...city.pedestrianObstacles], city.limit), 'the player starts inside an obstacle');
      visitor = candidate; seatX = px; previous = { x: (candidate.minX + candidate.maxX) / 2, z: (candidate.minZ + candidate.maxZ) / 2 }; placedAt = tick;
      player.set(px, 1.7, pz);
      break;
    }
    if (visitor && tick > placedAt) {
      assert.ok(city.pedestrianObstacles.includes(visitor), 'visitor disappeared while the player was nearby');
      const x = (visitor.minX + visitor.maxX) / 2, z = (visitor.minZ + visitor.maxZ) / 2;
      assert.ok(Math.hypot(x - previous.x, z - previous.z) < 0.16, 'visitor moved discontinuously');
      assert.ok(Math.hypot(x - player.x, z - player.z) >= 0.59, 'visitor crossed the player');
      for (const box of city.nearbyObstacles(x, z)) {
        if (box.minX <= seatX && box.maxX >= seatX && box.minZ <= cz + 20.54 && box.maxZ >= cz + 20.54 && z < cz + 21.26) continue;
        const nx = Math.max(box.minX, Math.min(x, box.maxX)), nz = Math.max(box.minZ, Math.min(z, box.maxZ));
        assert.ok(Math.hypot(x - nx, z - nz) >= 0.25 - 1e-6, 'visitor crossed park furniture');
      }
      if (z > cz + 23 && Math.abs(x - seatX) > 0.4) passed = true;
      previous = { x, z };
      if (tick - placedAt > 400) break;
    }
  }
  assert.ok(visitor, 'no visitor sat down');
  assert.ok(passed, 'visitor did not stand and pass the player');
});
