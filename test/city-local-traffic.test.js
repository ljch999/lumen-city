import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createTraffic } from '../src/city/traffic.js';
import { createDriving } from '../src/city/driving.js';
import { createPedestrians } from '../src/city/pedestrians.js';
import { insideReserved, isRiver, roadWidth } from '../src/city/districts.js';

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

const overlap = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
const center = (box) => ({ x: (box.minX + box.maxX) / 2, z: (box.minZ + box.maxZ) / 2 });

test('local cars keep circulating on real streets around the service station in the complete city', (t) => {
  const city = createCity(new THREE.Scene()), player = new THREE.Vector3(202.5, 1.7, -157.5);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.set(202.5, 6, -138); camera.lookAt(202.5, 1, -158);
  const cars = city.traffic.vehicles.filter((car) => car.localTraffic);
  assert.ok(cars.length > 0, 'no vehicles entered the local street network');
  const last = cars.map((car) => center(car.obstacle)), distance = cars.map(() => 0);
  const stopped = cars.map(() => 0), longestStop = cars.map(() => 0), updateTimes = [];
  const trafficUpdate = city.traffic.update;
  city.traffic.update = (...args) => {
    const started = performance.now();
    trafficUpdate(...args);
    updateTimes.push(performance.now() - started);
  };
  let stationPasses = 0, visibleFrames = 0;
  for (let tick = 0; tick < 10000; tick += 1) {
    city.update(tick * 0.1, 0.1, player, camera.position, camera);
    cars.forEach((car, index) => {
      const { x, z } = center(car.obstacle), step = Math.hypot(x - last[index].x, z - last[index].z);
      assert.ok(step < 2, `local car ${car.id} jumped ${step.toFixed(2)} m`);
      distance[index] += step;
      stopped[index] = step < 0.0001 ? stopped[index] + 0.1 : 0;
      longestStop[index] = Math.max(longestStop[index], stopped[index]);
      assert.ok(x > 125 && x < 280 && z > -190 && z < -80, `local car ${car.id} left the bounded streets at ${x}, ${z}`);
      const onStreet = [135, 180, 225, 270].some((road) => Math.abs(x - road) < roadWidth(road) / 2) ||
        [-180, -135, -90].some((road) => Math.abs(z - road) < roadWidth(road) / 2);
      assert.ok(onStreet && !insideReserved(x, z) && !isRiver(x, z), `local car ${car.id} left a real road at ${x}, ${z}`);
      for (const obstacle of city.nearbyObstacles(x, z).concat(city.pedestrianObstacles)) {
        if (obstacle !== car.obstacle) assert.ok(!overlap(car.obstacle, obstacle), `local car ${car.id} overlapped ${obstacle.kind} at ${x}, ${z}`);
      }
      if ((x - 202.5) * (last[index].x - 202.5) < 0 && (Math.abs(z + 135) < 6 || Math.abs(z + 180) < 6)) stationPasses += 1;
      if (car.visualFade > 0 && Math.hypot(x - 202.5, z + 157.5) < 35) visibleFrames += 1;
      last[index] = { x, z };
    });
  }
  assert.ok(distance.every((meters) => meters > 200), `a local car became stuck: ${distance.map(Math.round)}`);
  assert.ok(longestStop.every((seconds) => seconds < 120), `a local car stopped too long: ${longestStop.map(Math.round)}`);
  assert.ok(cars.every((car) => car.turnCount > 0), 'a local car did not turn');
  assert.ok(stationPasses >= 2 && visibleFrames > 0, 'cars did not repeatedly pass the visible station streets');
  updateTimes.sort((a, b) => a - b);
  const mean = updateTimes.reduce((sum, time) => sum + time, 0) / updateTimes.length, p95 = updateTimes[Math.floor(updateTimes.length * 0.95)];
  t.diagnostic(`1000 s; local cars ${cars.length}; travel ${distance.map(Math.round).join(', ')} m; longest stops ${longestStop.map((value) => value.toFixed(1)).join(', ')} s; station passes ${stationPasses}; visible frames ${visibleFrames}; traffic.update mean ${mean.toFixed(3)} ms, p95 ${p95.toFixed(3)} ms per 0.1 s simulation step`);
});

test('a local car can be taken over and parked while traffic and pedestrians remain active', () => {
  const scene = new THREE.Scene(), city = createCity(scene), driving = createDriving(scene, city, city.groundHeight);
  const car = city.traffic.vehicles.find((item) => item.localTraffic && item.axis === 'x' && item.road === -135 && item.direction === 1);
  const start = center(car.obstacle), player = new THREE.Vector3(start.x, 1.7, start.z);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  assert.equal(driving.enter(player).ok, true);
  assert.equal(driving.group, car.model);
  for (let tick = 0; tick < 80; tick += 1) {
    driving.update(0.05, 1, 0, false);
    player.set(driving.group.position.x, driving.group.position.y + 1.25, driving.group.position.z);
    camera.position.set(player.x + 6, player.y + 7, player.z + 8); camera.lookAt(player);
    city.update(tick * 0.05, 0.05, player, camera.position, camera);
  }
  assert.ok(Math.hypot(player.x - start.x, player.z - start.z) > 3, 'the taken-over car could not drive');
  const exit = driving.findExit();
  assert.ok(exit, 'the player could not leave the parked car');
  driving.park();
  player.set(exit.x, exit.y, exit.z);
  assert.ok(car.parked && !car.controlled, 'the taken-over car was not safely parked');
  const others = city.traffic.vehicles.filter((item) => item.localTraffic), last = others.map((item) => center(item.obstacle)), distance = others.map(() => 0);
  for (let tick = 80; tick < 2080; tick += 1) {
    city.update(tick * 0.05, 0.05, player, camera.position, camera);
    assert.ok(city.traffic.vehicles.every((other) => other === car || !overlap(car.obstacle, other.obstacle)), 'traffic drove through the parked car');
    others.forEach((other, index) => {
      const point = center(other.obstacle);
      distance[index] += Math.hypot(point.x - last[index].x, point.z - last[index].z);
      last[index] = point;
    });
  }
  assert.ok(distance.every((meters) => meters > 20), `parked car trapped local traffic: ${distance.map(Math.round)}`);
});

test('only a car actually travelling through the neighborhood fills a takeover vacancy', () => {
  const traffic = createTraffic(new THREE.Scene(), [], { limit: 1079, coastX: 450 });
  traffic.setPedestrianObstacles([]);
  const local = traffic.vehicles.find((car) => car.localTraffic && car.axis === 'x' && car.road === -180);
  const through = traffic.vehicles.find((car) => !car.localTraffic && car.axis === 'z' && car.road === 135 && car.direction === 1);
  traffic.vehicles.splice(0, traffic.vehicles.length, local, through);
  const player = { x: 5000, y: 1.7, z: 5000 }, camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.set(5000, 8, 5000);
  const halfWidth = 1.1 * through.size.x, halfLength = 2.3 * through.size.z;
  through.along = -157.5; through.travelSpeed = 0;
  Object.assign(through.obstacle, { minX: through.fixed - halfWidth, maxX: through.fixed + halfWidth, minZ: through.along - halfLength, maxZ: through.along + halfLength });
  traffic.update(0.05, player, camera);
  assert.ok(!through.localTraffic, 'a through car was diverted despite a full local fleet');

  through.parked = true;
  for (let i = 0; i < 400; i += 1) traffic.update(0.05, player, camera);
  local.travelSpeed = 0;
  assert.equal(traffic.takeControl(local), true);
  traffic.releaseControl(local);
  through.parked = false;
  const before = through.along, count = traffic.vehicles.length;
  traffic.update(0.05, player, camera);
  assert.ok(through.localTraffic, 'the real through car did not fill the vacancy');
  assert.equal(traffic.vehicles.length, count, 'filling a vacancy changed the vehicle count');
  assert.ok(through.axis === 'z' && through.road === 135 && through.along >= before && through.along - before < 1, 'the through car changed position or direction when joining');
  assert.ok(local.parked && !local.controlled && !local.localTraffic, 'the player car was not left parked');

  let waited = false, crossed = false;
  for (let tick = 0; tick < 1200; tick += 1) {
    const red = traffic.aspect('z', 135, -135) !== 'green';
    traffic.update(0.05, player, camera);
    if (red && through.axis === 'z' && through.road === 135 && through.along < -135 && through.along > -160) {
      assert.ok(through.along <= -148 + 0.05, 'the joining car passed the red signal');
      if (through.travelSpeed === 0) waited = true;
    }
    if (through.turnCount > 0 || through.axis === 'z' && through.road === 135 && through.along > -135) crossed = true;
  }
  assert.ok(waited && crossed, 'the joining car did not wait for and proceed through the signal');

  const normal = createTraffic(new THREE.Scene(), [], { limit: 1079, coastX: 450 });
  normal.setPedestrianObstacles([]);
  const passing = normal.vehicles.find((car) => !car.localTraffic && car.axis === 'z' && car.road === 135 && car.direction === 1);
  normal.vehicles.splice(0, normal.vehicles.length, passing);
  passing.id = 1; passing.along = -105; passing.travelSpeed = 0;
  const width = 1.1 * passing.size.x, length = 2.3 * passing.size.z;
  Object.assign(passing.obstacle, { minX: passing.fixed - width, maxX: passing.fixed + width, minZ: passing.along - length, maxZ: passing.along + length });
  for (let tick = 0; tick < 200; tick += 1) normal.update(0.05, player, camera);
  assert.ok(!passing.localTraffic && passing.axis === 'z' && passing.along > -90, 'ordinary traffic could not leave the neighborhood');
});

test('pedestrians wait for the local signal and cross when cars are stopped', () => {
  let aspect = 'green', checks = 0;
  const pedestrians = createPedestrians(new THREE.Scene(), {
    limit: 500, coastX: 500, obstaclesAt: () => [],
    trafficAspect(axis, x, z) { if (axis === 'x' && x === 180 && z === -135) checks += 1; return aspect; },
    canSpawn: (x, z) => Math.abs(x - 180) < 12 && Math.abs(z + 135) < 40,
  });
  const previous = new Map(), player = { x: 180, y: 1.7, z: -135 };
  function run() {
    let crossed = 0;
    for (let frame = 0; frame < 1000; frame += 1) {
      pedestrians.update(frame * 0.1, 0.1, player);
      for (const box of pedestrians.obstacles) {
        const point = center(box), before = previous.get(box);
        if (before && Math.hypot(point.x - before.x, point.z - before.z) < 1 && (point.z < -135) !== (before.z < -135)) crossed += 1;
        previous.set(box, point);
      }
    }
    return crossed;
  }
  assert.equal(run(), 0, 'pedestrians crossed while local vehicles had green');
  assert.ok(checks > 0, 'no pedestrian reached the local signal');
  aspect = 'red'; previous.clear();
  assert.ok(run() > 5, 'pedestrians did not cross once local vehicles stopped');
});

for (const controlled of [false, true]) test(`traffic respects ${controlled ? 'a taken-over' : 'the default'} player car around its safety margin`, () => {
  function setup(box) {
    const traffic = createTraffic(new THREE.Scene(), [], { limit: 1079, coastX: 450 });
    traffic.setPedestrianObstacles([]);
    const car = traffic.vehicles.find((item) => item.localTraffic && item.axis === 'x' && item.road === -180 && item.direction === 1);
    const playerCar = traffic.vehicles.find((item) => item !== car);
    traffic.vehicles.splice(0, traffic.vehicles.length, car, ...(controlled ? [playerCar] : []));
    car.along = 202.5; car.travelSpeed = 4;
    const halfWidth = 1.1 * car.size.x, halfLength = 2.3 * car.size.z;
    Object.assign(car.obstacle, { minX: car.along - halfLength, maxX: car.along + halfLength, minZ: car.fixed - halfWidth, maxZ: car.fixed + halfWidth });
    const obstacle = box(car.obstacle);
    if (controlled) { playerCar.controlled = playerCar.parked = true; Object.assign(playerCar.obstacle, obstacle); }
    else traffic.addObstacle({ ...obstacle, kind: 'player-vehicle' });
    const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), player = { x: 5000, y: 1.7, z: 5000 };
    camera.position.set(5000, 8, 5000);
    return { car, obstacle: controlled ? playerCar.obstacle : obstacle, step() { traffic.update(0.05, player, camera); } };
  }
  const behind = setup((box) => ({ minX: box.minX - 4.6, maxX: box.minX - 0.05, minZ: box.minZ, maxZ: box.maxZ }));
  const before = behind.car.along;
  for (let i = 0; i < 10; i += 1) { behind.step(); assert.ok(!overlap(behind.car.obstacle, behind.obstacle)); }
  assert.ok(behind.car.along > before + 1, 'the front car could not move away from the player behind it');

  const ahead = setup((box) => ({ minX: box.maxX + 0.05, maxX: box.maxX + 4.6, minZ: box.minZ, maxZ: box.maxZ }));
  for (let i = 0; i < 10; i += 1) { ahead.step(); assert.ok(!overlap(ahead.car.obstacle, ahead.obstacle)); }
  assert.equal(ahead.car.along, 202.5, 'traffic drove into the player ahead');

  const diagonal = setup((box) => ({ minX: box.maxX + 0.05, maxX: box.maxX + 4.6, minZ: box.maxZ - 0.2, maxZ: box.maxZ + 2 }));
  for (let i = 0; i < 10; i += 1) { diagonal.step(); assert.ok(!overlap(diagonal.car.obstacle, diagonal.obstacle)); }
  assert.equal(diagonal.car.along, 202.5, 'traffic drove into the diagonally positioned player');

  const intersecting = setup((box) => ({ minX: box.minX - 4, maxX: box.minX + 0.1, minZ: box.minZ, maxZ: box.maxZ }));
  for (let i = 0; i < 10; i += 1) intersecting.step();
  assert.equal(intersecting.car.along, 202.5, 'traffic moved through an already overlapping player car');
});
