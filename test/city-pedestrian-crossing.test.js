import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createPedestrians } from '../src/city/pedestrians.js';

function crossingScenario(along, obstaclesAt) {
  let aspect = 'green', calls = 0;
  const scene = new THREE.Scene();
  const pedestrians = createPedestrians(scene, {
    limit: 500,
    coastX: 500,
    obstaclesAt,
    trafficAspect(axis, x, z) {
      assert.equal(axis, along === 'z' ? 'x' : 'z');
      assert.ok(x === 0 && z === 0);
      calls += 1;
      return aspect;
    },
    canSpawn: (x, z) => along === 'z' ? Math.abs(x) < 12 && Math.abs(z) < 40 : Math.abs(z) < 12 && Math.abs(x) < 40,
  });
  const previous = new Map(), crossedAt = [];
  return {
    scene,
    pedestrians,
    setAspect(value) { aspect = value; previous.clear(); },
    get calls() { return calls; },
    get crossedAt() { return crossedAt; },
    run(seconds, blocked = null) {
      let crossed = 0;
      for (let frame = 0; frame < seconds * 10; frame += 1) {
        pedestrians.update(frame / 10, 0.1, { x: 0, y: 1.7, z: 0 });
        for (const box of pedestrians.obstacles) {
          if (blocked) assert.ok(box.maxX <= blocked.minX || box.minX >= blocked.maxX || box.maxZ <= blocked.minZ || box.minZ >= blocked.maxZ, 'pedestrian entered the stopped vehicle');
          const point = { x: (box.minX + box.maxX) / 2, z: (box.minZ + box.maxZ) / 2 };
          const before = previous.get(box);
          if (before && Math.hypot(point.x - before.x, point.z - before.z) < 1 && (point[along] < 0) !== (before[along] < 0)) {
            crossed += 1;
            crossedAt.push(Math.abs(point[along === 'z' ? 'x' : 'z']));
          }
          previous.set(box, point);
        }
      }
      return crossed;
    },
  };
}

function assertVisiblePedestrians(scene) {
  const torso = scene.getObjectByName('pedestrians torso'), matrix = new THREE.Matrix4();
  let visible = 0;
  for (let i = 0; i < torso.count; i += 1) {
    if (torso.geometry.getAttribute('instanceFade').getX(i) < 0.9) continue;
    torso.getMatrixAt(i, matrix);
    assert.ok(matrix.elements.every(Number.isFinite), 'a visible pedestrian lost its position or orientation');
    visible += 1;
  }
  assert.ok(visible > 0, 'no pedestrians were visible');
}

for (const along of ['x', 'z']) test(`pedestrians wait for cross traffic before walking across ${along} intersections`, () => {
  const scenario = crossingScenario(along, () => []);
  assert.equal(scenario.run(100), 0, 'pedestrians entered against cross traffic');
  assert.ok(scenario.calls > 0, 'no one reached the signal');
  scenario.setAspect('red');
  assert.ok(scenario.run(100) > 5, 'pedestrians failed to continue into the next block');
  assert.ok(scenario.crossedAt.every((lateral) => lateral >= 8.4 && lateral <= 10.6), 'pedestrians crossed outside the marked path');
  assertVisiblePedestrians(scenario.scene);
});

test('pedestrians avoid a stopped vehicle and cross after it leaves', () => {
  const vehicle = { minX: -12, maxX: 12, minZ: -1, maxZ: 1, kind: 'vehicle' };
  let blocked = true;
  const scenario = crossingScenario('z', () => blocked ? [vehicle] : []);
  scenario.setAspect('red');
  assert.equal(scenario.run(80, vehicle), 0, 'pedestrians walked through a stopped vehicle');
  blocked = false;
  assert.ok(scenario.run(120) > 5, 'pedestrians did not resume after the road cleared');
});

test('pedestrians can turn onto the adjacent sidewalk at a corner', () => {
  const scene = new THREE.Scene();
  const pedestrians = createPedestrians(scene, {
    limit: 500,
    coastX: 500,
    obstaclesAt: () => [],
    trafficAspect: () => 'red',
    canSpawn: (x, z) => x > 0 && x < 40 && z < 0 && z > -40,
  });
  const ranges = new Map();
  for (let frame = 0; frame < 1800; frame += 1) {
    pedestrians.update(frame / 10, 0.1, { x: 0, y: 1.7, z: 0 });
    for (const box of pedestrians.obstacles) {
      const x = (box.minX + box.maxX) / 2, z = (box.minZ + box.maxZ) / 2;
      const range = ranges.get(box) || { minX: x, maxX: x, minZ: z, maxZ: z };
      range.minX = Math.min(range.minX, x); range.maxX = Math.max(range.maxX, x);
      range.minZ = Math.min(range.minZ, z); range.maxZ = Math.max(range.maxZ, z);
      ranges.set(box, range);
    }
  }
  assert.ok([...ranges.values()].filter((range) => range.maxX - range.minX > 6 && range.maxZ - range.minZ > 6).length > 3, 'pedestrians did not turn onto the next sidewalk');
  assertVisiblePedestrians(scene);
});

test('pedestrians cross real city blocks without entering traffic, trains, or static scenery', async () => {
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
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  const player = new THREE.Vector3(-3, 1.7, -30);
  const previous = new Map();
  let crossings = 0, checked = 0, longestStop = 0, crowdTotal = 0, crowdSamples = 0;
  for (let tick = 0; tick < 20000; tick += 1) {
    if (tick === 10000) { player.set(0, 1.7, -615); previous.clear(); }
    camera.position.copy(player);
    camera.lookAt(player.x, player.y, player.z - 10);
    city.update(tick * 0.05, 0.05, player, camera.position, camera);
    if (tick >= 200 && tick < 600 && tick % 20 === 0) {
      crowdTotal += city.pedestrianObstacles.filter((box) => Math.hypot((box.minX + box.maxX) / 2 - player.x, (box.minZ + box.maxZ) / 2 - player.z) < 40).length;
      crowdSamples += 1;
    }
    for (const pedestrian of city.pedestrianObstacles) {
      const x = (pedestrian.minX + pedestrian.maxX) / 2, z = (pedestrian.minZ + pedestrian.maxZ) / 2;
      const before = previous.get(pedestrian);
      const distance = before ? Math.hypot(x - before.x, z - before.z) : Infinity;
      if (before && distance < 1 && (Math.floor(x / 45) !== Math.floor(before.x / 45) || Math.floor(z / 45) !== Math.floor(before.z / 45))) crossings += 1;
      const stop = before && distance < 0.00001 ? before.stop + 0.05 : 0;
      longestStop = Math.max(longestStop, stop);
      previous.set(pedestrian, { x, z, stop });
      assert.ok(Math.hypot(x - player.x, z - player.z) >= 0.59, 'pedestrian entered the player');
      for (const obstacle of city.nearbyObstacles(x, z)) {
        const nx = Math.max(obstacle.minX, Math.min(x, obstacle.maxX));
        const nz = Math.max(obstacle.minZ, Math.min(z, obstacle.maxZ));
        assert.ok(Math.hypot(x - nx, z - nz) >= 0.25 - 1e-8, `pedestrian entered ${obstacle.role || obstacle.kind}`);
        checked += 1;
      }
    }
  }
  assert.ok(crossings > 100, `pedestrians rarely reached the next block: ${crossings}`);
  assert.ok(checked > 100000, 'too few collision checks ran');
  assert.ok(longestStop < 60, `a pedestrian was stuck for ${longestStop.toFixed(1)} seconds`);
  assert.ok(crowdTotal / crowdSamples >= 4, `the central streets are too empty near the player: ${crowdTotal / crowdSamples}`);
});
