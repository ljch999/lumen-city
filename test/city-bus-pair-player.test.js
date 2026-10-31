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

for (const direction of [1, -1]) test(`a player shares the ${direction > 0 ? 'southbound' : 'northbound'} bus with two riders, blocks a door, and exits after them`, () => {
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  createDriving(scene, city, city.groundHeight);
  createBicycle(scene, city, city.groundHeight);
  const bus = city.busService.buses.find((item) => item.car.direction === direction), first = bus.stops[0];
  const player = new THREE.Vector3(first.road + first.side * 27, 1.7, first.z), hips = scene.getObjectByName('pedestrians hips');
  const matrix = new THREE.Matrix4(), obstacles = (x, z) => city.nearbyObstacles(x, z).concat(city.pedestrianObstacles);
  camera.position.copy(player);
  let waiting = false, time = 0;
  for (; time < 80 && !waiting; time += 0.1) {
    city.update(time, 0.1, player, camera.position, camera);
    for (let i = 0; i < hips.count; i += 1) {
      if (hips.geometry.getAttribute('instanceFade').getX(i) < 0.9) continue;
      hips.getMatrixAt(i, matrix);
      if (Math.hypot(matrix.elements[12] - (first.x + first.side * 0.3), matrix.elements[14] - first.z) < 0.05 && matrix.elements[13] < 0.68) waiting = true;
    }
  }
  assert.ok(waiting, 'no passenger reached the first stop');
  bus.car.fixed = bus.car.road - direction * 3.4;
  bus.car.along = first.z - direction * 15;
  bus.car.travelSpeed = 0;
  Object.assign(bus.car.obstacle, { minX: bus.car.fixed - 1.55, maxX: bus.car.fixed + 1.55, minZ: bus.car.along - 5.65, maxZ: bus.car.along + 5.65 });
  Object.assign(bus, { phase: 'running', served: null, target: null, lastX: bus.car.fixed, lastZ: bus.car.along });
  let pair, boarded = false, deniedExit = false, cleared = false;
  function moveAlong(target) {
    for (let step = 0; step < 100; step += 1) {
      bus.model.group.updateWorldMatrix(true, false);
      const local = bus.model.group.worldToLocal(player.clone());
      const remaining = target - local.z;
      if (Math.abs(remaining) < 0.1) return;
      const displacement = new THREE.Vector3(0, 0, Math.sign(remaining) * 0.1).applyQuaternion(bus.model.group.quaternion);
      city.busService.movePassenger(player, displacement.x, displacement.z);
      for (const rider of pair) if (rider.transit && Math.abs(rider.ground - (player.y - 1.7)) < 1.6) {
        assert.ok(Math.hypot(rider.x - player.x, rider.z - player.z) >= 0.63, 'the player walked through a rider');
      }
    }
    assert.fail('a seated rider blocked the aisle');
  }
  for (let tick = 0; tick < 6000 && !cleared; tick += 1) {
    if (!boarded) player.set(first.road + first.side * 27, 1.7, bus.car.along + direction * 25);
    camera.position.copy(player);
    city.update(time + tick * 0.1, 0.1, player, camera.position, camera);
    if (!boarded && bus.phase === 'dwell' && bus.target !== bus.stops.at(-1) && bus.riders.length === 2 && bus.riders.every((rider) => rider.transit.phase === 'ride')) {
      pair = [...bus.riders];
      bus.model.group.updateWorldMatrix(true, false);
      player.copy(bus.model.group.localToWorld(new THREE.Vector3(2.4, 1.7, -3.4)));
      assert.equal(city.busService.tryBoard(player, obstacles, city.limit)?.ok, true, 'the player could not board with two seated riders');
      boarded = true;
      moveAlong(1.4);
    }
    if (!boarded) continue;
    for (const rider of pair) if (rider.transit && Math.abs(rider.ground - (player.y - 1.7)) < 1.6) {
      const gap = Math.hypot(rider.x - player.x, rider.z - player.z);
      assert.ok(gap >= 0.63, 'a rider crossed the player');
      if (!deniedExit && bus.phase === 'dwell' && rider.transit.phase === 'exit' && gap < 0.8) {
        const before = player.clone();
        const rejected = city.busService.tryExit(player, city.groundHeight, () => [], city.limit);
        assert.equal(rejected?.ok, false, 'the player exited through a rider');
        assert.match(rejected.reason, /没有安全的下车位置/);
        assert.equal(city.busService.tryExit(player, city.groundHeight, obstacles, city.limit)?.ok, false, 'the real doorway did not protect the rider');
        assert.ok(player.distanceTo(before) < 0.001, 'a rejected exit moved the player');
        deniedExit = true;
        moveAlong(-3.4);
      }
    }
    cleared = deniedExit && pair.every((rider) => !rider.transit);
  }
  assert.ok(boarded, 'two riders did not settle before the player boarded');
  assert.ok(deniedExit, 'no rider reached the player at the doorway');
  assert.ok(cleared, 'the riders did not exit after the player cleared the aisle');
  assert.equal(city.busService.tryExit(player, city.groundHeight, obstacles, city.limit)?.ok, true, 'the player could not leave after the riders');
});
