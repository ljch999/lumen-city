import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createBicycle } from '../src/city/bicycle.js';
import { createDriving } from '../src/city/driving.js';
import { createTraffic } from '../src/city/traffic.js';
import { isWalkable } from '../src/city/navigation.js';
import { createRideBicycle } from '../src/standing-ride/ride-bicycle.js';
import { RIDE_RIGS } from '../src/standing-ride/ride-rig.js';
import { sampleRidePose } from '../src/standing-ride/ride-motion.js';

function fixture(groundHeight = () => 0, limit = 100) {
  const obstacles = [], pedestrianObstacles = [], registered = [];
  const city = { limit, obstacles, pedestrianObstacles, nearbyObstacles: () => obstacles,
    addDynamicObstacle(obstacle) { obstacles.push(obstacle); registered.push(obstacle); } };
  const scene = new THREE.Scene();
  const bike = createBicycle(scene, city, groundHeight);
  return { scene, city, bike, obstacles, pedestrianObstacles, registered, groundHeight };
}

function board(bike) {
  return bike.enter({ x: bike.group.position.x - 1.5, y: bike.group.position.y + 1.7, z: bike.group.position.z });
}

test('boarding, riding and parking keep the same obstacle and animate the bicycle', () => {
  const { bike, registered, city } = fixture();
  const box = bike.obstacle;
  bike.group.updateMatrixWorld(true);
  const visible = new THREE.Box3().setFromObject(bike.group);
  assert.ok(visible.min.x >= box.minX && visible.max.x <= box.maxX && visible.min.z >= box.minZ && visible.max.z <= box.maxZ, 'the collision envelope is smaller than the parked bicycle');
  assert.equal(registered[0], box);
  assert.equal(box.parked, true);
  assert.equal(board(bike).ok, true);
  assert.equal(box.parked, false);
  const wheel = bike.group.getObjectByName('ride-bicycle-wheel-front');
  const crank = bike.group.getObjectByName('ride-bicycle-crank');
  const startZ = bike.group.position.z, startAngle = wheel.rotation.z;
  for (let i = 0; i < 30; i += 1) bike.update(0.05, 1, 0, false);
  assert.ok(bike.group.position.z < startZ - 2);
  assert.notEqual(wheel.rotation.z, startAngle);
  assert.equal(crank.rotation.z, bike.pedalPhase);
  const reference = createRideBicycle(RIDE_RIGS.tall);
  const referenceTime = -bike.pedalPhase * RIDE_RIGS.tall.timing.crankPeriod / (Math.PI * 2);
  reference.update(sampleRidePose(referenceTime, RIDE_RIGS.tall));
  const actualLink = new THREE.Matrix4(), referenceLink = new THREE.Matrix4();
  bike.group.getObjectByName('ride-bicycle-chain').getMatrixAt(0, actualLink);
  reference.group.getObjectByName('ride-bicycle-chain').getMatrixAt(0, referenceLink);
  assert.ok(actualLink.elements.every((value, i) => Math.abs(value - referenceLink.elements[i]) < 1e-6), 'the chain turns against the bicycle crank');
  reference.dispose();
  assert.equal(bike.obstacle, box);
  assert.ok(box.minZ < bike.group.position.z && box.maxZ > bike.group.position.z);
  assert.equal(bike.findExit(), null, 'a moving bicycle allowed dismounting');
  assert.equal(bike.park(), false, 'a moving bicycle parked instantly');
  let lastSpeed = Math.abs(bike.speed);
  for (let i = 0; i < 30; i += 1) {
    bike.update(0.05, 0, 0, false, true);
    assert.ok(Math.abs(bike.speed) <= lastSpeed, 'braking increased speed');
    lastSpeed = Math.abs(bike.speed);
  }
  assert.equal(bike.speed, 0);
  const exit = bike.findExit();
  assert.ok(exit && isWalkable(exit.x, exit.z, city.obstacles, city.limit));
  assert.equal(bike.park(), true);
  assert.equal(box.parked, true);
  assert.equal(registered[0], box);
  assert.equal(bike.enter(exit).ok, true, 'parked bicycle could not be mounted again');
  assert.equal(box.parked, false);
});

test('moving traffic stops for a parked bicycle before and after it has been ridden', () => {
  const scene = new THREE.Scene();
  const traffic = createTraffic(scene, [], { limit: 1079, coastX: 450 });
  const car = traffic.vehicles.find((item) => item.axis === 'z' && item.direction === 1 && item.road === 0);
  traffic.vehicles.splice(0, traffic.vehicles.length, car);
  const obstacles = [], pedestrians = [];
  const city = { limit: 1079, obstacles, pedestrianObstacles: pedestrians,
    nearbyObstacles: () => obstacles.concat(traffic.vehicles.map((item) => item.obstacle)),
    addDynamicObstacle(box) { obstacles.push(box); traffic.addObstacle(box); } };
  traffic.setPedestrianObstacles(pedestrians);
  function resetCar(along) {
    car.fixed = 11.5; car.along = along; car.travelSpeed = 0;
    const width = 1.1 * car.size.x, length = 2.3 * car.size.z;
    Object.assign(car.obstacle, { minX: car.fixed - width, maxX: car.fixed + width, minZ: along - length, maxZ: along + length });
  }
  resetCar(10);
  const bike = createBicycle(scene, city, () => 0), original = bike.obstacle;
  const player = new THREE.Vector3(1000, 1.7, 1000), camera = new THREE.PerspectiveCamera();
  camera.position.set(1000, 5, 1000);
  function approach() {
    const before = car.along;
    for (let i = 0; i < 200; i += 1) {
      traffic.update(0.05, player, camera);
      assert.ok(car.obstacle.maxZ <= bike.obstacle.minZ || car.obstacle.minZ >= bike.obstacle.maxZ || car.obstacle.maxX <= bike.obstacle.minX || car.obstacle.minX >= bike.obstacle.maxX, 'traffic crossed the parked bicycle');
    }
    assert.ok(car.along > before + 2, 'traffic did not approach the bicycle');
    assert.ok(car.obstacle.maxZ < bike.obstacle.minZ, 'traffic failed to stop behind the bicycle');
  }
  approach();
  assert.equal(board(bike).ok, true);
  for (let i = 0; i < 40; i += 1) bike.update(0.05, -1, 0, false);
  for (let i = 0; i < 20; i += 1) bike.update(0.05, 0, 0, false, true);
  assert.ok(bike.group.position.z > 32);
  assert.equal(bike.park(), true);
  assert.equal(bike.obstacle, original);
  resetCar(bike.group.position.z - 18);
  approach();
});

test('boarding rejects blocked approaches and ignores bicycles outside interaction range', () => {
  const { bike, obstacles } = fixture();
  assert.equal(bike.enter({ x: 0, y: 1.7, z: 30 }), null);
  obstacles.push({ minX: 10.35, maxX: 10.55, minZ: 29, maxZ: 31, kind: 'building' });
  assert.equal(board(bike).ok, false);
  assert.equal(bike.obstacle.parked, true);
});

test('the moving bicycle stops at buildings and pedestrians even with a large update step', () => {
  for (const kind of ['building', 'pedestrian']) {
    const { bike, obstacles, pedestrianObstacles } = fixture();
    assert.equal(board(bike).ok, true);
    const blocker = { minX: 8, maxX: 15, minZ: 23.9, maxZ: 24.1, kind };
    (kind === 'pedestrian' ? pedestrianObstacles : obstacles).push(blocker);
    for (let i = 0; i < 20; i += 1) bike.update(0.5, 1, 0, true);
    assert.ok(bike.group.position.z >= blocker.maxZ + 1.12, `${kind} was crossed`);
    assert.equal(bike.speed, 0);
  }
});

test('steering changes the travel direction and reverses while backing up', () => {
  const forward = fixture().bike, reverse = fixture().bike;
  assert.equal(board(forward).ok, true);
  assert.equal(board(reverse).ok, true);
  for (let i = 0; i < 30; i += 1) {
    forward.update(0.05, 1, 1, false);
    reverse.update(0.05, -1, 1, false);
  }
  assert.ok(forward.heading < -0.2 && forward.group.position.x > 11.5);
  assert.ok(reverse.heading > 0.2 && reverse.group.position.x > 11.5);
  assert.ok(forward.lean < -0.05 && reverse.lean < -0.03, 'the bicycle did not bank into the turn in both directions');
  for (let i = 0; i < 100; i += 1) { forward.update(0.05, 0, 0, false); reverse.update(0.05, 0, 0, false); }
  assert.ok(Math.abs(forward.lean) < 0.001 && Math.abs(reverse.lean) < 0.001, 'the bicycle did not level after stopping');
});

test('the entire bicycle footprint stays on safe ground and inside map bounds', () => {
  const water = fixture((_x, z) => z < 26 ? null : 0);
  assert.equal(board(water.bike).ok, true);
  for (let i = 0; i < 50; i += 1) water.bike.update(0.1, 1, 0, false);
  assert.ok(water.bike.group.position.z - 1.12 >= 26);
  assert.equal(water.bike.speed, 0);
  const edge = fixture(() => 0, 32);
  assert.equal(board(edge.bike).ok, true);
  for (let i = 0; i < 50; i += 1) edge.bike.update(0.1, -1, 0, false);
  assert.ok(edge.bike.group.position.z + 1.12 <= 32);
  assert.equal(edge.bike.speed, 0);
});

test('dismount checks the bicycle, pedestrians and a clear route to supported ground', () => {
  const { bike, obstacles, pedestrianObstacles } = fixture();
  assert.equal(board(bike).ok, true);
  const left = { minX: 7, maxX: 11, minZ: 27, maxZ: 33, kind: 'building' };
  const right = { minX: 12, maxX: 16, minZ: 27, maxZ: 33, kind: 'pedestrian' };
  obstacles.push(left);
  pedestrianObstacles.push(right);
  assert.equal(bike.findExit(), null, 'dismount crossed a blocked side');
  pedestrianObstacles.length = 0;
  const exit = bike.findExit();
  assert.ok(exit);
  assert.ok(isWalkable(exit.x, exit.z, obstacles.concat(pedestrianObstacles), 100));
  assert.ok(exit.x > bike.obstacle.maxX);
});

test('the real city spawn clears nearby visible obstacles and registers the same parked bicycle', async () => {
  const noop = () => {};
  const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
    get: (target, key) => key in target ? target[key] : noop,
    set: (target, key, value) => (target[key] = value, true),
  });
  globalThis.document = { baseURI: new URL('../', import.meta.url).href, createElement: (type) => type === 'canvas' ? { getContext: () => context } : {} };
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
  const scene = new THREE.Scene(), city = createCity(scene);
  createDriving(scene, city, city.groundHeight);
  const bike = createBicycle(scene, city, city.groundHeight);
  bike.group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(bike.group);
  const others = city.nearbyObstacles(bike.group.position.x, bike.group.position.z).concat(city.pedestrianObstacles).filter((item) => item !== bike.obstacle);
  assert.ok(box.min.x >= bike.obstacle.minX && box.max.x <= bike.obstacle.maxX && box.min.z >= bike.obstacle.minZ && box.max.z <= bike.obstacle.maxZ);
  assert.equal(others.some((item) => box.min.x < item.maxX && box.max.x > item.minX && box.min.z < item.maxZ && box.max.z > item.minZ), false, 'visible bicycle overlaps an existing city obstacle');
  assert.ok(city.nearbyObstacles(bike.group.position.x, bike.group.position.z).includes(bike.obstacle));
  assert.equal(bike.obstacle.parked, true);
});
