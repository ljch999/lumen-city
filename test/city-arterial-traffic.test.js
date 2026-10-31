import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { arterialPose } from '../src/city/arterial-traffic.js';
import { arterialZ } from '../src/city/districts.js';
import { createDriving } from '../src/city/driving.js';
import { createTraffic } from '../src/city/traffic.js';

const overlap = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;

function fixture() {
  const scene = new THREE.Scene(), obstacles = [];
  const traffic = createTraffic(scene, obstacles, { limit: 1079, coastX: 450 });
  const pedestrians = [];
  traffic.setPedestrianObstacles(pedestrians);
  const player = { x: 5000, y: 1.7, z: 5000 };
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 3000);
  camera.position.set(5000, 30, 5000);
  camera.lookAt(0, 0, 0);
  return { scene, traffic, obstacles, pedestrians, player, camera };
}

function placeArterial(car, along) {
  car.along = along;
  car.travelSpeed = 0;
  Object.assign(car.obstacle, arterialPose(along, car.direction, car.size).bounds);
}

function placeGrid(car, along) {
  car.along = along;
  car.travelSpeed = 0;
  car.fixed = car.road + (car.direction < 0 ? 3.4 : -3.4);
  const width = 1.1 * car.size.x, length = 2.3 * car.size.z;
  Object.assign(car.obstacle, car.axis === 'z'
    ? { minX: car.fixed - width, maxX: car.fixed + width, minZ: along - length, maxZ: along + length }
    : { minX: along - length, maxX: along + length, minZ: car.fixed - width, maxZ: car.fixed + width });
}

test('both directions use the curved arterial and share collision objects with the city', () => {
  const { traffic, obstacles, player, camera } = fixture();
  const cars = traffic.vehicles.filter((car) => car.axis === 'arterial');
  assert.ok(cars.length >= 4 && cars.some((car) => car.direction === 1) && cars.some((car) => car.direction === -1));
  assert.ok(cars.every((car) => obstacles.includes(car.obstacle)));
  const before = cars.map((car) => car.along);
  for (let i = 0; i < 200; i += 1) traffic.update(0.05, player, camera);
  assert.ok(cars.some((car, i) => car.direction > 0 && car.along > before[i] + 10));
  assert.ok(cars.some((car, i) => car.direction < 0 && car.along < before[i] - 10));
  for (const car of cars) {
    if (car.axis !== 'arterial' || car.interchange) continue;
    const pose = arterialPose(car.along, car.direction, car.size), model = traffic.pose(car);
    assert.ok(Math.hypot(model.position.x - pose.x, model.position.z - pose.z) < 1e-8);
    assert.ok(Math.abs(model.position.y - 0.17) < 0.01);
    assert.ok(Math.abs(model.rotation.y - pose.heading) < 1e-8);
  }
});

test('grid vehicles rise onto the arterial surface and descend after crossing', () => {
  const { traffic } = fixture();
  const car = traffic.vehicles.find((item) => item.axis === 'z' && item.road === -540 && item.direction === 1);
  const crossing = arterialZ(car.fixed);
  car.along = crossing - 25;
  assert.ok(Math.abs(traffic.pose(car).position.y) < 0.001);
  car.along = crossing;
  assert.ok(Math.abs(traffic.pose(car).position.y - 0.17) < 0.001);
  car.along = crossing + 25;
  assert.ok(Math.abs(traffic.pose(car).position.y) < 0.001);
});

for (const [road, gridStart, arterialStart] of [[-540, -980, -560], [-405, -220, -80]]) {
  test(`grid and arterial cars pass the ${road} merging area without an opposing deadlock`, () => {
    const { traffic, player, camera } = fixture();
    const grid = traffic.vehicles.find((car) => car.axis === 'x' && car.road === road && car.direction === 1);
    const arterial = traffic.vehicles.find((car) => car.axis === 'arterial' && car.direction === -1);
    traffic.vehicles.splice(0, traffic.vehicles.length, grid, arterial);
    placeGrid(grid, gridStart); placeArterial(arterial, arterialStart);
    let gridPassed = false, arterialPassed = false;
    for (let i = 0; i < 6000; i += 1) {
      traffic.update(0.05, player, camera);
      assert.equal(overlap(grid.obstacle, arterial.obstacle), false, 'vehicles overlapped in the merging area');
      gridPassed ||= grid.axis === 'x' && grid.along > arterialStart + 20;
      arterialPassed ||= arterial.along < gridStart - 20;
      if (gridPassed && arterialPassed) break;
    }
    assert.ok(gridPassed && arterialPassed, `opposing traffic failed to clear: grid ${grid.along.toFixed(1)}, arterial ${arterial.along.toFixed(1)}`);
  });
}

test('a parked car off the arterial lane does not hold the entire merging area closed', () => {
  const { traffic, player, camera } = fixture();
  const grid = traffic.vehicles.find((car) => car.axis === 'x' && car.road === -540 && car.direction === 1);
  const arterial = traffic.vehicles.find((car) => car.axis === 'arterial' && car.direction === -1);
  traffic.vehicles.splice(0, traffic.vehicles.length, grid, arterial);
  placeGrid(grid, -865); placeArterial(arterial, -650);
  assert.equal(traffic.takeControl(grid), true);
  traffic.releaseControl(grid);
  for (let i = 0; i < 2000 && arterial.along > -900; i += 1) {
    traffic.update(0.05, player, camera);
    assert.equal(overlap(grid.obstacle, arterial.obstacle), false);
  }
  assert.ok(arterial.along < -900, 'off-lane parked car stopped the arterial traffic');
});

test('a grid car ahead in the same direction can clear an arterial reservation', () => {
  const { traffic, player, camera } = fixture();
  const grid = traffic.vehicles.find((car) => car.axis === 'x' && car.road === -540 && car.direction === -1);
  const arterial = traffic.vehicles.find((car) => car.axis === 'arterial' && car.direction === -1);
  traffic.vehicles.splice(0, traffic.vehicles.length, arterial);
  placeArterial(arterial, -650);
  for (let i = 0; i < 4; i += 1) traffic.update(0.05, player, camera);
  placeGrid(grid, -662);
  traffic.vehicles.push(grid);
  for (let i = 0; i < 2000 && (grid.along > -900 || arterial.along > -900); i += 1) {
    traffic.update(0.05, player, camera);
    assert.equal(overlap(grid.obstacle, arterial.obstacle), false);
  }
  assert.ok(grid.along < -900 && arterial.along < -900, 'same-direction cars blocked each other at the gate');
});

test('a waiting opposite car gets the shared stretch before new grid followers enter', () => {
  const { traffic, player, camera } = fixture();
  const west = traffic.vehicles.find((car) => car.axis === 'arterial' && car.direction === -1);
  const east = traffic.vehicles.find((car) => car.axis === 'arterial' && car.direction === 1);
  const grid = traffic.vehicles.find((car) => car.axis === 'x' && car.road === -540 && car.direction === -1);
  traffic.vehicles.splice(0, traffic.vehicles.length, west, east);
  placeArterial(west, -650); placeArterial(east, -1040);
  for (let tick = 0; tick < 600 && west.along > -700; tick += 1) traffic.update(0.05, player, camera);
  assert.ok(west.along < -700, 'the first car did not enter the shared stretch');
  placeArterial(east, -885); placeGrid(grid, -640);
  traffic.vehicles.push(grid);
  for (let tick = 0; tick < 200; tick += 1) {
    traffic.update(0.05, player, camera);
    assert.ok(!overlap(west.obstacle, east.obstacle) && !overlap(grid.obstacle, west.obstacle) && !overlap(grid.obstacle, east.obstacle));
  }
  assert.ok(grid.along > -665, 'a new grid car entered while opposing traffic was waiting');
  let oppositePassed = false;
  for (let tick = 0; tick < 6000 && grid.along > -700; tick += 1) {
    traffic.update(0.05, player, camera);
    assert.ok(!overlap(west.obstacle, east.obstacle) && !overlap(grid.obstacle, west.obstacle) && !overlap(grid.obstacle, east.obstacle));
    oppositePassed ||= east.along > -650;
  }
  assert.ok(oppositePassed && grid.along < -700, 'the opposing car or the grid car failed to resume');
});

test('a parked car blocking one arterial lane leaves the other direction open', () => {
  const { traffic, player, camera } = fixture();
  const parked = traffic.vehicles.find((car) => car.axis === 'x' && car.road === -540 && car.direction === 1);
  const west = traffic.vehicles.find((car) => car.axis === 'arterial' && car.direction === -1);
  const east = traffic.vehicles.find((car) => car.axis === 'arterial' && car.direction === 1);
  traffic.vehicles.splice(0, traffic.vehicles.length, parked, west, east);
  placeGrid(parked, -700); placeArterial(west, -650); placeArterial(east, -900);
  assert.equal(traffic.takeControl(parked), true);
  traffic.releaseControl(parked);
  for (let i = 0; i < 2000 && east.along < -650; i += 1) {
    traffic.update(0.05, player, camera);
    assert.equal(overlap(parked.obstacle, west.obstacle), false);
    assert.equal(overlap(parked.obstacle, east.obstacle), false);
    assert.equal(overlap(west.obstacle, east.obstacle), false);
  }
  assert.ok(east.along > -650, 'the clear lane was blocked by a car in the other lane');
  Object.assign(parked.obstacle, { minX: 5000, maxX: 5001, minZ: 5000, maxZ: 5001 });
  for (let i = 0; i < 2000 && west.along > -900; i += 1) traffic.update(0.05, player, camera);
  assert.ok(west.along < -900, 'traffic did not resume after the parked car left');
});

test('a vehicle parked ahead after entry does not trap traffic in both directions', () => {
  const { traffic, pedestrians, player, camera } = fixture();
  const parked = traffic.vehicles.find((car) => car.axis === 'x' && car.road === -540 && car.direction === 1);
  const west = traffic.vehicles.find((car) => car.axis === 'arterial' && car.direction === -1);
  const follower = traffic.vehicles.find((car) => car !== west && car.axis === 'arterial' && car.direction === -1);
  const east = traffic.vehicles.find((car) => car.axis === 'arterial' && car.direction === 1);
  traffic.vehicles.splice(0, traffic.vehicles.length, parked, west, follower, east);
  placeGrid(parked, -1000); placeArterial(west, -650); placeArterial(follower, -635); placeArterial(east, -930);
  assert.equal(traffic.takeControl(parked), true);
  traffic.releaseControl(parked);
  for (let i = 0; i < 500 && west.along > -690; i += 1) traffic.update(0.05, player, camera);
  assert.ok(west.along < -690);
  assert.ok(follower.along < -670, 'the following car had not entered the shared stretch');
  placeGrid(parked, -730);
  const rear = arterialPose(west.along - west.direction * 8, west.direction, west.size);
  Object.assign(player, { x: rear.x, z: rear.z });
  let heldStopped = false;
  for (let i = 0; i < 400; i += 1) {
    const previous = follower.along;
    traffic.update(0.05, player, camera);
    const x = Math.max(west.obstacle.minX, Math.min(player.x, west.obstacle.maxX));
    const z = Math.max(west.obstacle.minZ, Math.min(player.z, west.obstacle.maxZ));
    assert.ok(Math.hypot(player.x - x, player.z - z) >= 0.8, 'reversing car hit the player');
    if (follower.retreating && follower.along === previous) {
      assert.equal(follower.travelSpeed, 0, 'a stationary reversing car reported motion');
      heldStopped = true;
    }
  }
  assert.ok(west.travelSpeed < 0.01, 'reversing car did not stop for the player');
  assert.ok(heldStopped, 'the rear car did not wait for the rest of the platoon');
  Object.assign(player, { x: 5000, z: 5000 });
  const point = arterialPose(west.along - west.direction * 6, west.direction, west.size);
  const person = { minX: point.x - 0.25, maxX: point.x + 0.25, minZ: point.z - 0.25, maxZ: point.z + 0.25, kind: 'pedestrian' };
  pedestrians.push(person);
  for (let i = 0; i < 150; i += 1) {
    traffic.update(0.05, player, camera);
    assert.equal(overlap(west.obstacle, person), false, 'reversing car hit a pedestrian');
  }
  assert.ok(west.travelSpeed < 0.01, 'reversing car did not stop for the pedestrian');
  pedestrians.length = 0;
  for (let i = 0; i < 3000 && east.along < -650; i += 1) {
    traffic.update(0.05, player, camera);
    assert.equal(overlap(parked.obstacle, west.obstacle), false);
    assert.equal(overlap(parked.obstacle, east.obstacle), false);
    assert.equal(overlap(follower.obstacle, west.obstacle), false);
    assert.equal(overlap(follower.obstacle, east.obstacle), false);
    assert.equal(overlap(west.obstacle, east.obstacle), false);
  }
  assert.ok(east.along > -650, `a blocked reservation did not let the other direction through: ${[west, follower, east].map((car) => [car.along, car.retreating, car.travelSpeed])}`);
  Object.assign(parked.obstacle, { minX: 5000, maxX: 5001, minZ: 5000, maxZ: 5001 });
  for (let i = 0; i < 2500 && (west.along > -900 || follower.along > -900); i += 1) {
    traffic.update(0.05, player, camera);
    assert.equal(overlap(west.obstacle, follower.obstacle), false);
    assert.equal(overlap(west.obstacle, east.obstacle), false);
    assert.equal(overlap(follower.obstacle, east.obstacle), false);
  }
  assert.ok(west.along < -900 && follower.along < -900, 'the blocked cars did not resume after the obstruction moved');
});

test('arterial vehicles stop for pedestrians and resume after they move', () => {
  const { traffic, pedestrians, player, camera } = fixture();
  const car = traffic.vehicles.find((item) => item.axis === 'arterial' && item.direction === 1);
  traffic.vehicles.splice(0, traffic.vehicles.length, car);
  placeArterial(car, -350);
  const point = arterialPose(-325, car.direction, car.size);
  const person = { minX: point.x - 0.25, maxX: point.x + 0.25, minZ: point.z - 0.25, maxZ: point.z + 0.25, kind: 'pedestrian' };
  pedestrians.push(person);
  let stopped = false;
  for (let i = 0; i < 300; i += 1) {
    traffic.update(0.05, player, camera);
    assert.equal(overlap(car.obstacle, person), false, 'arterial car hit a pedestrian');
    stopped ||= i > 100 && car.travelSpeed < 0.01;
  }
  assert.ok(stopped && car.along < -325);
  pedestrians.length = 0;
  for (let i = 0; i < 300 && car.along < -315; i += 1) traffic.update(0.05, player, camera);
  assert.ok(car.along > -315, 'arterial car did not resume');
});

test('arterial vehicles yield to a controlled vehicle and continue when it leaves', () => {
  const { traffic, player, camera } = fixture();
  const car = traffic.vehicles.find((item) => item.axis === 'arterial' && item.direction === 1);
  traffic.vehicles.splice(0, traffic.vehicles.length, car);
  placeArterial(car, -350);
  const blocker = { ...arterialPose(-325, car.direction, car.size).bounds, kind: 'player-vehicle' };
  traffic.addObstacle(blocker);
  for (let i = 0; i < 300; i += 1) {
    traffic.update(0.05, player, camera);
    assert.equal(overlap(car.obstacle, blocker), false);
  }
  const stoppedAt = car.along;
  assert.ok(stoppedAt < -325 && car.travelSpeed < 0.01);
  Object.assign(blocker, { minX: 5000, maxX: 5001, minZ: 5000, maxZ: 5001 });
  for (let i = 0; i < 300 && car.along < -315; i += 1) traffic.update(0.05, player, camera);
  assert.ok(car.along > -315, 'arterial car did not resume after the vehicle left');
});

test('arterial vehicles stop for the player and resume after the player moves', () => {
  const { traffic, player, camera } = fixture();
  const car = traffic.vehicles.find((item) => item.axis === 'arterial' && item.direction === 1);
  traffic.vehicles.splice(0, traffic.vehicles.length, car);
  placeArterial(car, -350);
  const point = arterialPose(-325, car.direction, car.size);
  Object.assign(player, { x: point.x, z: point.z });
  for (let i = 0; i < 300; i += 1) {
    traffic.update(0.05, player, camera);
    const x = Math.max(car.obstacle.minX, Math.min(player.x, car.obstacle.maxX));
    const z = Math.max(car.obstacle.minZ, Math.min(player.z, car.obstacle.maxZ));
    assert.ok(Math.hypot(player.x - x, player.z - z) >= 0.8, 'arterial car hit the player');
  }
  assert.ok(car.along < -325 && car.travelSpeed < 0.01);
  Object.assign(player, { x: 5000, z: 5000 });
  for (let i = 0; i < 300 && car.along < -315; i += 1) traffic.update(0.05, player, camera);
  assert.ok(car.along > -315, 'arterial car did not resume after the player moved');
});

test('a stationary arterial car can be taken over and driven using its actual collision object', () => {
  const { scene, traffic, obstacles, pedestrians, camera } = fixture();
  const car = traffic.vehicles.find((item) => item.axis === 'arterial' && item.direction === 1);
  traffic.vehicles.splice(0, traffic.vehicles.length, car);
  obstacles.splice(0, obstacles.length, car.obstacle);
  placeArterial(car, -350);
  const city = { traffic, obstacles, pedestrianObstacles: pedestrians, limit: 1079, hour: 12,
    nearbyObstacles: () => obstacles,
    addDynamicObstacle(box) { obstacles.push(box); traffic.addObstacle(box); } };
  const driving = createDriving(scene, city, () => 0.17);
  const pose = arterialPose(car.along, car.direction, car.size);
  const walker = { x: pose.x + Math.cos(pose.heading) * 1.8, y: 1.87, z: pose.z - Math.sin(pose.heading) * 1.8 };
  assert.equal(driving.enter(walker).ok, true);
  assert.equal(driving.obstacle, car.obstacle);
  assert.equal(driving.group, car.model);
  for (let i = 0; i < 60; i += 1) {
    driving.update(0.05, 1, 0.2, false);
    traffic.update(0.05, { x: driving.group.position.x, y: 1.87, z: driving.group.position.z }, camera);
  }
  assert.ok(Math.hypot(car.model.position.x - pose.x, car.model.position.z - pose.z) > 10);
  assert.ok(Math.abs((car.obstacle.minX + car.obstacle.maxX) / 2 - car.model.position.x) < 1e-8);
  driving.park();
  assert.equal(car.controlled, false);
  assert.equal(car.parked, true);
});

for (const direction of [-1, 1]) test(`arterial cars wrap safely at the ${direction > 0 ? 'coast' : 'western'} edge`, () => {
  const { traffic, player, camera } = fixture();
  const car = traffic.vehicles.find((item) => item.axis === 'arterial' && item.direction === direction);
  traffic.vehicles.splice(0, traffic.vehicles.length, car);
  placeArterial(car, direction > 0 ? car.end - 0.1 : car.begin + 0.1);
  car.travelSpeed = 10;
  const origin = arterialPose(car.along, direction, car.size);
  const target = arterialPose(direction > 0 ? car.begin : car.end, direction, car.size);
  assert.ok(origin.bounds.minX > -1079 && origin.bounds.maxX < 450);
  Object.assign(player, { x: origin.x, z: origin.z + 50 });
  for (let i = 0; i < 100; i += 1) traffic.update(0.05, player, camera);
  assert.ok(Math.abs(car.along - (direction > 0 ? car.end : car.begin)) < 2, 'wrapped near the player');
  Object.assign(player, { x: 5000, z: 5000 });
  camera.position.set(target.x, 20, target.z + 50);
  for (let i = 0; i < 100; i += 1) traffic.update(0.05, player, camera);
  assert.ok(Math.abs(car.along - (direction > 0 ? car.end : car.begin)) < 2, 'wrapped near the camera');
  camera.position.set(5000, 30, 5000);
  const blocker = { ...target.bounds, kind: 'player-vehicle' };
  traffic.addObstacle(blocker);
  for (let i = 0; i < 100; i += 1) traffic.update(0.05, player, camera);
  assert.ok(Math.abs(car.along - (direction > 0 ? car.end : car.begin)) < 2, 'wrapped into an occupied destination');
  Object.assign(blocker, { minX: 5000, maxX: 5001, minZ: 5000, maxZ: 5001 });
  for (let i = 0; i < 100 && Math.abs(car.along - (direction > 0 ? car.end : car.begin)) < 2; i += 1) traffic.update(0.05, player, camera);
  assert.ok(Math.abs(car.along - (direction > 0 ? car.begin : car.end)) < 15, 'did not wrap after the edge cleared');
});

test('arterial and city traffic continue without collisions during a full-city simulation', async () => {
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
  const city = createCity(new THREE.Scene()), cars = city.traffic.vehicles;
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 3000), player = new THREE.Vector3(0, 1.7, 0);
  camera.position.set(0, 8, 15); camera.lookAt(0, 1, 0);
  const last = cars.map((car) => ({ x: (car.obstacle.minX + car.obstacle.maxX) / 2, z: (car.obstacle.minZ + car.obstacle.maxZ) / 2 }));
  const travel = cars.map(() => 0), stopped = cars.map(() => 0), longest = cars.map(() => 0);
  const axes = cars.map((car) => car.axis), transfers = { toArterial: 0, toGrid: 0 }, transferRoads = new Map();
  for (let tick = 0; tick < 10000; tick += 1) {
    city.update(tick * 0.1, 0.1, player, camera.position, camera);
    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i], x = (car.obstacle.minX + car.obstacle.maxX) / 2, z = (car.obstacle.minZ + car.obstacle.maxZ) / 2;
      if (axes[i] === 'z' && car.axis === 'arterial' || axes[i] === 'arterial' && car.axis === 'z') {
        transfers[car.axis === 'arterial' ? 'toArterial' : 'toGrid'] += 1;
        transferRoads.set(car.road, (transferRoads.get(car.road) || 0) + 1);
      }
      axes[i] = car.axis;
      for (const other of city.nearbyObstacles(x, z).concat(city.pedestrianObstacles)) {
        if (other !== car.obstacle) assert.equal(overlap(car.obstacle, other), false, `car ${car.id} hit ${other.role || other.kind} at ${tick / 10}s`);
      }
      const distance = Math.hypot(x - last[i].x, z - last[i].z);
      if (distance < 100) travel[i] += distance;
      stopped[i] = distance < 0.001 ? stopped[i] + 0.1 : 0;
      longest[i] = Math.max(longest[i], stopped[i]);
      last[i] = { x, z };
    }
  }
  const slow = cars.map((car, i) => ({ id: car.id, axis: car.axis, travel: travel[i], longest: longest[i], x: last[i].x, z: last[i].z }))
    .filter((item) => item.travel < 100 || item.longest >= 90);
  console.log(`City transfers: ${JSON.stringify(transfers)}; roads: ${JSON.stringify(Object.fromEntries(transferRoads))}; longest stop: ${Math.max(...longest).toFixed(1)}s`);
  assert.deepEqual(slow, [], `city traffic became stuck: ${JSON.stringify(slow)}`);
  assert.ok(transfers.toArterial > 0 && transfers.toGrid > 0, `real city traffic did not transfer both ways: ${JSON.stringify(transfers)}`);
  assert.ok(transferRoads.size >= 2, `real city traffic did not use multiple junctions: ${JSON.stringify(Object.fromEntries(transferRoads))}`);
});
