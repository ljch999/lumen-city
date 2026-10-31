import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createBusModel } from '../src/city/bus-model.js';
import { isWalkable } from '../src/city/navigation.js';

const noop = () => {};
const nearestDoor = (z) => Math.abs(z + 3.4) < Math.abs(z - 1.4) ? -3.4 : 1.4;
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

async function cityFixture({ direction = 1, x = 108, z = -22.5 } = {}) {
  const { loadTreeModels } = await import('../src/city/realistic-trees.js');
  const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
  const { createCity } = await import('../src/city/world.js');
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  const player = new THREE.Vector3(x, 1.7, z), bus = city.busService.buses.find((item) => item.car.direction === direction);
  camera.position.copy(player);
  return { scene, city, camera, player, bus };
}

function primeFirstStop({ scene, city, camera, player, bus }) {
  const stop = bus.stops[0], hips = scene.getObjectByName('pedestrians hips'), matrix = new THREE.Matrix4();
  let waiting = false, warmup = 0;
  for (; warmup < 800 && !waiting; warmup += 1) {
    city.update(warmup * 0.1, 0.1, player, camera.position, camera);
    for (let i = 0; i < hips.count; i += 1) {
      if (hips.geometry.getAttribute('instanceFade').getX(i) < 0.9) continue;
      hips.getMatrixAt(i, matrix);
      if (Math.hypot(matrix.elements[12] - (stop.x + stop.side * 0.3), matrix.elements[14] - stop.z) < 0.05 && matrix.elements[13] < 0.68) waiting = true;
    }
  }
  assert.ok(waiting, 'no person was waiting at the first stop');
  bus.car.fixed = bus.car.road + (bus.car.direction < 0 ? 3.4 : -3.4);
  bus.car.along = stop.z - bus.car.direction * 15;
  bus.car.travelSpeed = 0;
  Object.assign(bus.car.obstacle, { minX: bus.car.fixed - 1.55, maxX: bus.car.fixed + 1.55, minZ: bus.car.along - 5.65, maxZ: bus.car.along + 5.65 });
  Object.assign(bus, { phase: 'running', served: null, target: null, lastX: bus.car.fixed, lastZ: bus.car.along });
  return warmup;
}

test('open bus doorways expose the entrance instead of an opaque lower body panel', () => {
  const bus = createBusModel();
  bus.setDoors(1);
  bus.group.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(new THREE.Vector3(2, 1.1, -3.4), new THREE.Vector3(-1, 0, 0));
  const entrance = ray.intersectObject(bus.group, true)[0];
  assert.ok(entrance && entrance.point.x < 1, 'an opaque side panel blocks the doorway');
  ray.ray.origin.z = -1;
  const side = ray.intersectObject(bus.group, true)[0];
  assert.ok(side && side.point.x > 1.15, 'the body panel disappeared away from the doorway');
});

for (const scenario of [{ direction: 1, x: 108, z: -22.5 }, { direction: -1, x: 160, z: 382.5 }]) test(`a waiting pedestrian boards, rides and exits the ${scenario.direction > 0 ? 'southbound' : 'northbound'} bus`, async () => {
  const { scene, city, camera, player, bus } = await cityFixture(scenario);
  const warmup = scenario.direction < 0 ? primeFirstStop({ scene, city, camera, player, bus }) : 0;
  let rider, last, rode = false, exited = false, origin, destination, boardedAtDoor = false, exitedAtDoor = false, seated = false;
  for (let tick = 0; tick < 4500 && !exited; tick += 1) {
    city.update((warmup + tick) * 0.1, 0.1, player, camera.position, camera);
    const person = bus.riders[0];
    if (rider && rode && !bus.riders.includes(rider)) {
      exited = true;
      assert.equal(bus.target, destination, 'the passenger left at a different stop');
      assert.notEqual(origin, destination);
      assert.equal(rider.transit, null);
      assert.equal(rider.route, null);
      assert.ok(rider.ground < 0.2, 'the passenger did not return to the sidewalk');
      const start = new THREE.Vector3(rider.x, rider.ground, rider.z);
      for (let i = 1; i <= 30; i += 1) city.update((warmup + tick + i) * 0.1, 0.1, player, camera.position, camera);
      assert.ok(Math.hypot(rider.x - start.x, rider.z - start.z) > 1, 'the passenger did not walk away');
    } else if (person) {
      if (!rode && person !== rider) {
        rider = person;
        last = null;
        boardedAtDoor = false;
      }
      assert.ok(person === rider, 'a different person appeared before the original passenger boarded');
      const state = person.transit;
      const position = new THREE.Vector3(person.x, person.ground, person.z);
      if (last) assert.ok(position.distanceTo(last) < 0.9, 'the passenger jumped instead of moving');
      last = position;
      if (state.phase === 'board' || state.phase === 'exit') {
        if (person.ground < 1.6) for (const other of city.pedestrianObstacles) {
          if (other === person.obstacle) continue;
          const x = (other.minX + other.maxX) / 2, z = (other.minZ + other.maxZ) / 2;
          assert.ok(Math.hypot(person.x - x, person.z - z) >= 0.79, 'the passenger passed through another pedestrian');
        }
        const local = bus.model.group.worldToLocal(position.clone());
        if (local.x < 1.25 && local.x > 0.2 && Math.abs(local.z - nearestDoor(local.z)) < 0.1) {
          if (state.phase === 'board') boardedAtDoor = true;
          else exitedAtDoor = true;
          assert.ok(bus.doors >= 0.95 && bus.phase === 'dwell', 'the passenger crossed a closed or moving door');
          assert.ok(Math.abs(local.y - (1.3 - local.x) * 1.35 / 1.15) < 0.12, 'the passenger did not walk up the entry ramp');
        }
      }
      if (state.phase === 'ride') {
        rode = true;
        seated ||= person.seatBlend > 0.9;
        origin ||= state.bus.served || state.bus.target;
        destination ||= state.destination;
        player.set(bus.car.fixed + 25, 1.7, bus.car.along + 20);
        camera.position.copy(player);
      }
    }
  }
  assert.ok(boardedAtDoor && exitedAtDoor && seated && rode && exited, `the full boarding and alighting cycle did not occur: ${JSON.stringify({ boardedAtDoor, exitedAtDoor, seated, rode, exited, phase: bus.phase, stop: bus.target?.name })}`);
});

test('a blocked platform does not hold a bus indefinitely before a pedestrian boards', async () => {
  const { city, camera, player, bus } = await cityFixture();
  let rider, blockedAt, releasedAt;
  for (let tick = 0; tick < 3000 && releasedAt === undefined; tick += 1) {
    city.update(tick * 0.1, 0.1, player, camera.position, camera);
    if (bus.riders[0]?.transit?.phase === 'board' && !rider) {
      rider = bus.riders[0];
      bus.model.group.updateWorldMatrix(true, false);
      const local = bus.model.group.worldToLocal(new THREE.Vector3(rider.x, rider.ground, rider.z));
      const blocking = bus.model.group.localToWorld(new THREE.Vector3(3, 1.7, nearestDoor(local.z)));
      player.copy(blocking);
      camera.position.copy(player);
      blockedAt = tick * 0.1;
    }
    if (rider && !bus.riders.includes(rider)) releasedAt = tick * 0.1;
  }
  assert.ok(rider && releasedAt - blockedAt >= 8 && releasedAt - blockedAt < 30, 'the blocked passenger did not safely give up boarding');
  assert.equal(rider.transit, null);
  assert.equal(bus.exchange, null);
  assert.equal(bus.car.parked, true, 'the bus left before the passenger cleared its path');
  player.set(108, 1.7, -22.5);
  camera.position.copy(player);
  for (let tick = 0; tick < 500 && bus.phase !== 'running'; tick += 1) city.update(releasedAt + tick * 0.1, 0.1, player, camera.position, camera);
  assert.equal(bus.phase, 'running', 'the bus did not resume after the blocked platform cleared');
});

test('the station seat becomes available again after a passenger boards', async () => {
  const { scene, city, camera, player, bus } = await cityFixture();
  const stop = bus.stops[1], hips = scene.getObjectByName('pedestrians hips'), matrix = new THREE.Matrix4();
  let carried = false, anotherWaiting = false;
  for (let tick = 0; tick < 3500 && !anotherWaiting; tick += 1) {
    city.update(tick * 0.1, 0.1, player, camera.position, camera);
    if (!carried) {
      if (bus.riders[0]?.transit?.phase !== 'ride' || bus.car.along < stop.z + 20) continue;
      carried = true;
    }
    for (let i = 0; i < hips.count; i += 1) {
      if (hips.geometry.getAttribute('instanceFade').getX(i) < 0.9) continue;
      hips.getMatrixAt(i, matrix);
      if (Math.hypot(matrix.elements[12] - (stop.x - 0.3), matrix.elements[14] - stop.z) < 0.05 && matrix.elements[13] < 0.68) anotherWaiting = true;
    }
  }
  assert.ok(carried && anotherWaiting, 'the departing passenger kept the waiting seat occupied');
});

test('a player can share the bus without walking through its passenger', async () => {
  const { city, camera, player, bus } = await cityFixture();
  let person, tick = 0;
  for (; tick < 3000 && !person; tick += 1) {
    city.update(tick * 0.1, 0.1, player, camera.position, camera);
    if (bus.riders[0]?.transit?.phase === 'settle') person = bus.riders[0];
  }
  assert.ok(person, 'a passenger did not reach a seat');
  bus.model.group.updateWorldMatrix(true, false);
  player.copy(bus.model.group.localToWorld(new THREE.Vector3(2, 1.7, 1.4)));
  const obstacles = (x, z) => city.nearbyObstacles(x, z).concat(city.pedestrianObstacles);
  assert.equal(isWalkable(player.x, player.z, obstacles(player.x, player.z), city.limit), true, 'the player starts inside another obstacle');
  for (let i = 0; i < 32; i += 1) city.update((tick + i) * 0.1, 0.1, player, camera.position, camera);
  assert.equal(person.transit.phase, 'ride', 'the other passenger did not finish boarding');
  assert.equal(city.busService.tryBoard(player, obstacles, city.limit).ok, true, 'the player could not board through the other door');
  for (let i = 0; i < 45; i += 1) {
    city.busService.movePassenger(player, 0, 0.1);
    assert.ok(Math.hypot(player.x - person.x, player.z - person.z) >= 0.64, 'the player passed through the passenger');
  }
  assert.ok(bus.model.group.worldToLocal(player.clone()).z < -1.5, 'the seated passenger blocked the aisle');
  for (let i = 0; i < 80 && bus.model.group.worldToLocal(player.clone()).z < 1.4; i += 1) city.busService.movePassenger(player, 0, -0.1);
  assert.equal(city.busService.tryExit(player, city.groundHeight, obstacles, city.limit).ok, true, 'the player could not exit after sharing the bus');
});

for (const { blockZ, door } of [{ blockZ: -2.1, door: 1.4 }, { blockZ: -1.35, door: -3.4 }]) test(`a player at aisle ${blockZ} does not strand a passenger at an intermediate stop`, async () => {
  const fixture = await cityFixture({ direction: 1, x: 108, z: -472.5 });
  const { city, camera, player, bus } = fixture, warmup = primeFirstStop(fixture);
  const obstacles = (x, z) => city.nearbyObstacles(x, z).concat(city.pedestrianObstacles);
  let rider, boarded = false, exited = false, usedDoor = false, last;
  for (let tick = 0; tick < 2800; tick += 1) {
    city.update((warmup + tick) * 0.1, 0.1, player, camera.position, camera);
    if (!boarded && bus.riders[0]?.transit?.phase === 'settle') {
      rider = bus.riders[0];
      bus.model.group.updateWorldMatrix(true, false);
      player.copy(bus.model.group.localToWorld(new THREE.Vector3(2.4, 1.7, 1.4)));
      assert.equal(city.busService.tryBoard(player, obstacles, city.limit).ok, true);
      for (let i = 0; i < 45 && bus.model.group.worldToLocal(player.clone()).z > blockZ; i += 1) city.busService.movePassenger(player, 0, 0.1);
      assert.ok(Math.abs(bus.model.group.worldToLocal(player.clone()).z - blockZ) < 0.12);
      boarded = true;
    }
    if (!rider) continue;
    const position = new THREE.Vector3(rider.x, rider.ground, rider.z);
    if (last) assert.ok(position.distanceTo(last) < 0.9, 'the passenger teleported');
    last = position;
    if (rider.transit) {
      if (Math.abs(rider.ground - (player.y - 1.7)) < 1.6) assert.ok(Math.hypot(rider.x - player.x, rider.z - player.z) >= 0.63, 'the passenger passed through the player');
      const local = bus.model.group.worldToLocal(position.clone());
      if (rider.transit.phase === 'exit' && Math.abs(local.z - door) < 0.12 && local.x > 0.3 && local.x < 1.2) usedDoor = true;
    } else exited = true;
    if (exited && bus.phase === 'running' && bus.car.along > bus.stops[1].z + 10) break;
  }
  assert.ok(boarded && exited && usedDoor, 'the passenger did not use the unblocked door');
  assert.ok(bus.car.along > bus.stops[1].z + 10, 'the bus remained at the intermediate stop');
});

test('a player blocking the aisle during boarding cannot hold the bus at the stop', async () => {
  const fixture = await cityFixture({ direction: 1, x: 108, z: -472.5 });
  const { city, camera, player, bus } = fixture, warmup = primeFirstStop(fixture);
  const obstacles = (x, z) => city.nearbyObstacles(x, z).concat(city.pedestrianObstacles);
  let rider, boarded = false, last;
  for (let tick = 0; tick < 1300; tick += 1) {
    city.update((warmup + tick) * 0.1, 0.1, player, camera.position, camera);
    const person = bus.riders[0];
    if (!boarded && person?.transit?.phase === 'board') {
      const local = bus.model.group.worldToLocal(new THREE.Vector3(person.x, person.ground, person.z));
      const door = nearestDoor(local.z);
      if (local.x > 0.3 && local.x < 1.2 && Math.abs(local.z - door) < 0.1) {
        rider = person;
        const playerDoor = door === 1.4 ? -3.4 : 1.4;
        player.copy(bus.model.group.localToWorld(new THREE.Vector3(2.4, 1.7, playerDoor)));
        assert.equal(city.busService.tryBoard(player, obstacles, city.limit).ok, true);
        for (let i = 0; i < 45 && Math.abs(bus.model.group.worldToLocal(player.clone()).z + 2.1) > 0.1; i += 1) city.busService.movePassenger(player, 0, playerDoor < -2.1 ? -0.1 : 0.1);
        assert.ok(Math.abs(bus.model.group.worldToLocal(player.clone()).z + 2.1) < 0.12);
        boarded = true;
      }
    }
    if (!rider) continue;
    const position = new THREE.Vector3(rider.x, rider.ground, rider.z);
    if (last) assert.ok(position.distanceTo(last) < 0.9, 'the passenger teleported while resolving the blockage');
    last = position;
    if (rider.transit && Math.abs(rider.ground - (player.y - 1.7)) < 1.6) assert.ok(Math.hypot(rider.x - player.x, rider.z - player.z) >= 0.63, 'the passenger overlapped the player');
    if (bus.phase === 'running' && bus.car.along > bus.stops[0].z + 10) break;
  }
  assert.ok(boarded && bus.phase === 'running' && bus.car.along > bus.stops[0].z + 10, 'the blocked boarding held the bus indefinitely');
  assert.ok(rider.active, 'the blocked passenger disappeared');
});

test('a player cannot board into an NPC occupying the same door', async () => {
  const fixture = await cityFixture({ direction: 1, x: 108, z: -472.5 });
  const { city, camera, player, bus } = fixture, warmup = primeFirstStop(fixture);
  let checked = false;
  for (let tick = 0; tick < 500 && !checked; tick += 1) {
    city.update((warmup + tick) * 0.1, 0.1, player, camera.position, camera);
    const person = bus.riders[0];
    if (person?.transit?.phase !== 'board') continue;
    const local = bus.model.group.worldToLocal(new THREE.Vector3(person.x, person.ground, person.z));
    const door = nearestDoor(local.z);
    if (local.x < 0.15 || local.x > 0.22 || Math.abs(local.z - door) > 0.05) continue;
    const outside = bus.model.group.localToWorld(new THREE.Vector3(2.4, 1.7, door));
    player.copy(outside);
    const result = city.busService.tryBoard(player, (x, z) => city.nearbyObstacles(x, z).concat(city.pedestrianObstacles), city.limit);
    assert.equal(result?.ok, false, 'the player boarded into the NPC');
    assert.ok(player.distanceTo(outside) < 0.001, 'failed boarding moved the player');
    checked = true;
  }
  assert.ok(checked, 'no NPC reached a door');
});

test('a flying player inside the doorway does not trap an NPC on the boarding ramp', async () => {
  const fixture = await cityFixture({ direction: 1, x: 108, z: -472.5 });
  const { city, camera, player, bus } = fixture, warmup = primeFirstStop(fixture);
  let rider, blocked = false, last, cleared = false;
  for (let tick = 0; tick < 800 && !cleared; tick += 1) {
    city.update((warmup + tick) * 0.1, 0.1, player, camera.position, camera);
    const person = bus.riders[0];
    if (!blocked && person?.transit?.phase === 'board') {
      const local = bus.model.group.worldToLocal(new THREE.Vector3(person.x, person.ground, person.z));
      const door = nearestDoor(local.z);
      if (local.x > 1.08 && local.x < 1.2 && Math.abs(local.z - door) < 0.05) {
        rider = person;
        player.copy(bus.model.group.localToWorld(new THREE.Vector3(0.4, 3.05, door)));
        blocked = true;
      }
    }
    if (!rider) continue;
    const position = new THREE.Vector3(rider.x, rider.ground, rider.z);
    if (last) assert.ok(position.distanceTo(last) < 0.2, 'the passenger teleported on the ramp');
    last = position;
    if (rider.transit) assert.ok(Math.hypot(rider.x - player.x, rider.z - player.z) >= 0.63, 'the passenger passed through the flying player');
    else cleared = true;
  }
  assert.ok(blocked && cleared, 'the passenger stayed trapped on the ramp');
  assert.ok(rider.active && bus.exchange === null, 'the passenger vanished or retained the door');
  player.set(108, 1.7, -472.5);
  camera.position.copy(player);
  for (let tick = 0; tick < 500 && bus.phase !== 'running'; tick += 1) city.update((warmup + 800 + tick) * 0.1, 0.1, player, camera.position, camera);
  assert.equal(bus.phase, 'running', 'the bus did not leave after the doorway cleared');
});
