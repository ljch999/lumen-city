import { preloadTestAvatar } from './character-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createRailLandmark } from '../src/city/rail-landmark.js';
import { createRailService } from '../src/city/rail-service.js';
import { createSpatialIndex } from '../src/city/spatial.js';
import { isWalkable } from '../src/city/navigation.js';
import { createControls } from '../src/city/controls.js';

await preloadTestAvatar();

const overlap = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
const centerX = (box) => (box.minX + box.maxX) / 2;
const playerCircleOverlaps = (box, player, radius) => {
  const x = Math.max(box.minX, Math.min(player.x, box.maxX));
  const z = Math.max(box.minZ, Math.min(player.z, box.maxZ));
  return Math.hypot(player.x - x, player.z - z) < radius;
};

function isolatedTrain() {
  const scene = new THREE.Scene(), vehicles = [], pedestrians = [];
  const train = createRailService(scene, createRailLandmark().train, {
    stationX: -360, stationZ: -585, fixedAt: () => [], vehicles, pedestrians,
    registerObstacle(box) { vehicles.push(box); },
  });
  return { train, box: vehicles[0], vehicles, pedestrians };
}

test('the train waits for a parked vehicle, then reverses rather than crossing it', () => {
  const { train, box, vehicles } = isolatedTrain();
  const parked = { minX: -270, maxX: -266, minZ: -621, maxZ: -617, kind: 'vehicle', parked: true };
  vehicles.push(parked);
  const player = { x: 2000, y: 1.7, z: 2000 };
  let closest = Infinity, farthest = -Infinity;
  for (let i = 0; i < 1200; i += 1) {
    train.update(0.05, player);
    assert.equal(overlap(box, parked), false, 'train crossed the parked vehicle');
    closest = Math.min(closest, parked.minX - box.maxX);
    farthest = Math.max(farthest, centerX(box));
  }
  assert.ok(closest >= 1.24 && closest < 2, `train did not stop at the vehicle: ${closest}`);
  assert.ok(farthest > -340 && centerX(box) < -400, 'train did not reverse away from the blockage');
});

test('a player or pedestrian suddenly ahead causes the train to stop and resume safely', () => {
  for (const type of ['player', 'pedestrian']) {
    const { train, box, pedestrians } = isolatedTrain();
    const player = { x: 2000, y: 1.7, z: 2000 };
    for (let i = 0; i < 300; i += 1) train.update(0.05, player);
    const x = box.maxX + 5;
    if (type === 'player') Object.assign(player, { x, z: -619 });
    else pedestrians.push({ minX: x - 0.25, maxX: x + 0.25, minZ: -619.25, maxZ: -618.75, kind: 'pedestrian' });
    for (let i = 0; i < 100; i += 1) {
      train.update(0.05, player);
      if (type === 'player') assert.equal(playerCircleOverlaps(box, player, 0.5), false);
      else assert.equal(overlap(box, pedestrians[0]), false);
    }
    const stopped = centerX(box);
    Object.assign(player, { x: 2000, z: 2000 });
    pedestrians.length = 0;
    for (let i = 0; i < 100; i += 1) train.update(0.05, player);
    assert.ok(centerX(box) > stopped + 10, `train did not resume after ${type} moved`);
  }
});

test('the train yields to a flying character whose feet overlap the roof', () => {
  const { train, box } = isolatedTrain();
  const player = { x: -295, y: 5.1, z: -619 };
  for (let i = 0; i < 300; i += 1) {
    train.update(0.05, player);
    assert.equal(playerCircleOverlaps(box, player, 0.34), false, 'train passed through the flying character');
  }
  const before = centerX(box);
  player.y = box.maxY + 1.8;
  for (let i = 0; i < 400; i += 1) train.update(0.05, player);
  assert.ok(centerX(box) > before + 80, 'train failed to pass below a safely elevated character');
});

test('train wheels roll with travel and stay still at the station', () => {
  const scene = new THREE.Scene(), vehicles = [], model = createRailLandmark().train;
  const wheels = model.group.getObjectByName('train wheels');
  assert.ok(wheels?.isInstancedMesh);
  const rail = createRailService(scene, model, {
    stationX: -360, stationZ: -585, fixedAt: () => [], vehicles, pedestrians: [],
    registerObstacle(box) { vehicles.push(box); },
  });
  const player = { x: -360, y: 1.7, z: -605 }, before = new THREE.Matrix4(), after = new THREE.Matrix4();
  wheels.getMatrixAt(0, before);
  rail.update(8, player);
  wheels.getMatrixAt(0, after);
  assert.ok(before.equals(after), 'wheels turned while the train was stopped');
  rail.update(1.8, player);
  wheels.getMatrixAt(0, after);
  assert.equal(before.equals(after), false, 'wheels did not turn when the train departed');
});

test('only doors aligned with the current platform open', () => {
  const model = createRailLandmark().train;
  const doors = model.group.children.filter((child) => child.name === 'train sliding doors');
  model.group.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  ray.far = 2;
  const blocked = (x, side) => {
    ray.set(new THREE.Vector3(x, 2, -34 + side * 3), new THREE.Vector3(0, 0, -side));
    return ray.intersectObjects(doors).length > 0;
  };
  model.setDoors(1, false, true);
  assert.equal(blocked(6.9, 1), false, 'central station platform door stayed closed');
  assert.equal(blocked(6.9, -1), true, 'door opened on the side without a platform');
  model.setDoors(1, true, true);
  assert.equal(blocked(6.9, 1), false, 'terminal platform door stayed closed');
  assert.equal(blocked(18.9, 1), true, 'door opened beyond the terminal platform');
  assert.equal(blocked(6.9, -1), true, 'terminal door opened on the wrong side');
  model.setDoors(0, true, true);
  assert.equal(blocked(6.9, 1), true, 'terminal door did not close before departure');
});

test('a blocked doorway prevents boarding and disembarking through obstacles', () => {
  const { train, box, vehicles } = isolatedTrain();
  const player = new THREE.Vector3(-366.9, 1.7, -616.8);
  const blocking = [
    { minX: -367.25, maxX: -366.55, minZ: -617.8, maxZ: -617.65 },
    { minX: -367.25, maxX: -366.55, minZ: -620.35, maxZ: -620.2 },
  ];
  const obstaclesAt = () => vehicles.concat(blocking);
  train.update(1, player);
  assert.equal(train.tryBoard(player, obstaclesAt, 1080).ok, false, 'boarded through a blocked doorway');
  blocking.length = 0;
  assert.equal(train.tryBoard(player, obstaclesAt, 1080).ok, true);
  blocking.push(
    { minX: -367.25, maxX: -366.55, minZ: -617.8, maxZ: -617.65 },
    { minX: -367.25, maxX: -366.55, minZ: -620.35, maxZ: -620.2 },
  );
  assert.equal(train.tryExit(player, () => 0, obstaclesAt, 1080).ok, false, 'exited through a blocked doorway');
  assert.ok(playerCircleOverlaps(box, player, 0.34), 'passenger was removed after a failed exit');
  blocking.length = 0;
  assert.equal(train.tryExit(player, () => 0, obstaclesAt, 1080).ok, true);
  assert.equal(playerCircleOverlaps(box, player, 0.34), false);
});

test('both terminal platforms have walkable ramps matching their visible surfaces', async () => {
  const { scene, city } = await cityFixture();
  scene.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0);
  assert.equal(city.map.railTerminals.length, 2);
  for (const terminal of city.map.railTerminals) {
    const ramp = scene.getObjectByName(`${terminal.name} railway terminal`).getObjectByName('accessible terminal ramp');
    for (let z = terminal.maxZ - 0.05; z >= terminal.minZ + 0.05; z -= 0.1) {
      ray.set(new THREE.Vector3(terminal.doorX, 10, z), down);
      const hit = ray.intersectObject(ramp)[0];
      assert.ok(hit, `${terminal.name} ramp has a gap`);
      assert.ok(Math.abs(city.groundHeight(terminal.doorX, z) - hit.point.y) < 0.001, `${terminal.name} player height differs from its visible ramp`);
      assert.ok(isWalkable(terminal.doorX, z, city.nearbyObstacles(terminal.doorX, z), city.limit), `${terminal.name} ramp is blocked`);
      for (const side of [-1, 1]) assert.equal(isWalkable(terminal.doorX + side * 2.45, z, city.nearbyObstacles(terminal.doorX + side * 2.45, z), city.limit), false, `${terminal.name} is missing its side barrier`);
    }
  }
});

class Surface extends EventTarget {
  style = {};
  hidden = false;
  querySelector() { return { textContent: '' }; }
  setPointerCapture() {}
}

async function cityFixture() {
  const noop = () => {};
  const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
    get: (target, key) => key in target ? target[key] : noop,
    set: (target, key, value) => (target[key] = value, true),
  });
  globalThis.document = { baseURI: new URL('../', import.meta.url).href, pointerLockElement: null, createElement: (tag) => tag === 'canvas' ? { getContext: () => context } : {} };
  globalThis.window = new Surface();
  window.innerHeight = 800;
  globalThis.matchMedia = () => ({ matches: false });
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
  camera.position.set(4, 1.7, 35);
  camera.lookAt(4, 1, 0);
  return { scene, city, camera, train: city.obstacles.find((box) => box.role === 'train') };
}

test('the live city train reaches both ends and returns to the station without collisions', async () => {
  const { scene, city, camera, train } = await cityFixture();
  const start = new Surface();
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  controls.position.set(0, 1.7, -615);
  assert.ok(train);
  const fixedAt = createSpatialIndex(city.obstacles.filter((box) => box.kind !== 'vehicle'));
  const vehicles = city.obstacles.filter((box) => (box.kind === 'vehicle' || box.kind === 'player-vehicle') && box !== train);
  const cars = city.traffic.vehicles;
  const carCenters = cars.map((car) => ({ x: (car.obstacle.minX + car.obstacle.maxX) / 2, z: (car.obstacle.minZ + car.obstacle.maxZ) / 2 }));
  const carTravel = cars.map(() => 0), carStop = cars.map(() => 0), carLongest = cars.map(() => 0);
  let longestCarStop = 0;
  const player = controls.position;
  let previous = centerX(train), travel = 0, minimum = previous, maximum = previous, stationReturns = 0, stopped = 0, longestStop = 0;
  for (let tick = 0; tick < 20000; tick += 1) {
    controls.update(0.05);
    city.update(tick * 0.05, 0.05, player, camera.position, camera);
    const x = centerX(train), moved = Math.abs(x - previous);
    travel += moved;
    if (moved < 0.00001) { stopped += 0.05; longestStop = Math.max(longestStop, stopped); } else stopped = 0;
    if (Math.abs(x + 360) < 0.000001 && Math.abs(previous + 360) > 0.000001) stationReturns += 1;
    minimum = Math.min(minimum, x); maximum = Math.max(maximum, x);
    assert.equal(playerCircleOverlaps(train, player, 0.34), false, 'train hit the player');
    for (const box of fixedAt(x, -619, 60)) assert.equal(overlap(train, box), false, `train hit fixed ${box.kind}`);
    for (const box of vehicles) assert.equal(overlap(train, box), false, `train hit ${box.role || box.kind}`);
    cars.forEach((car, index) => {
      const point = { x: (car.obstacle.minX + car.obstacle.maxX) / 2, z: (car.obstacle.minZ + car.obstacle.maxZ) / 2 };
      const moved = Math.hypot(point.x - carCenters[index].x, point.z - carCenters[index].z);
      if (moved < 0.00001) { carStop[index] += 0.05; carLongest[index] = Math.max(carLongest[index], carStop[index]); longestCarStop = Math.max(longestCarStop, carStop[index]); }
      else { if (moved < 100) carTravel[index] += moved; carStop[index] = 0; }
      carCenters[index] = point;
    });
    for (const pedestrian of city.pedestrianObstacles) {
      const point = { x: (pedestrian.minX + pedestrian.maxX) / 2, z: (pedestrian.minZ + pedestrian.maxZ) / 2 };
      assert.equal(playerCircleOverlaps(train, point, 0.25 - 1e-9), false, 'train hit a pedestrian');
    }
    previous = x;
  }
  assert.ok(travel > 5000, `train travelled too little: ${travel}`);
  assert.ok(minimum < -1014 && maximum > 384, `train did not reach both ends: ${minimum}, ${maximum}`);
  assert.ok(stationReturns >= 3, `train did not return to the station: ${stationReturns}`);
  assert.ok(longestStop < 20, `train stopped too long: ${longestStop}`);
  assert.ok(carTravel.every((distance) => distance > 100), `some traffic vehicles did not travel: ${carTravel}`);
  const stuck = cars.map((car, index) => ({ id: car.id, stop: carStop[index], longest: carLongest[index], x: carCenters[index].x, z: carCenters[index].z, axis: car.axis, direction: car.direction, road: car.road })).filter((car) => car.longest >= 90);
  assert.ok(longestCarStop < 90, `a traffic vehicle stopped too long: ${JSON.stringify(stuck)}`);
});

test('traffic continues to circulate for 1000 seconds under a fixed high-altitude camera', async () => {
  const { scene, city, camera, train } = await cityFixture();
  const start = new Surface();
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  controls.toggleFlight();
  controls.position.set(0, 420, 0);
  controls.state.pitch = -Math.atan2(420, 1000);
  const player = controls.position;
  const cars = city.traffic.vehicles, centers = cars.map((car) => ({ x: (car.obstacle.minX + car.obstacle.maxX) / 2, z: (car.obstacle.minZ + car.obstacle.maxZ) / 2 }));
  const travel = cars.map(() => 0), stops = cars.map(() => 0), longest = cars.map(() => 0);
  for (let tick = 0; tick < 20000; tick += 1) {
    controls.update(0.05);
    city.update(tick * 0.05, 0.05, player, camera.position, camera);
    cars.forEach((car, index) => {
      const point = { x: (car.obstacle.minX + car.obstacle.maxX) / 2, z: (car.obstacle.minZ + car.obstacle.maxZ) / 2 };
      const moved = Math.hypot(point.x - centers[index].x, point.z - centers[index].z);
      if (moved < 0.00001) { stops[index] += 0.05; longest[index] = Math.max(longest[index], stops[index]); }
      else { if (moved < 100) travel[index] += moved; stops[index] = 0; }
      centers[index] = point;
      assert.equal(overlap(train, car.obstacle), false, 'train crossed a traffic vehicle');
    });
  }
  const stuck = cars.map((car, index) => ({ id: car.id, travel: travel[index], longest: longest[index], x: centers[index].x, z: centers[index].z })).filter((car) => car.travel < 100 || car.longest >= 90);
  assert.deepEqual(stuck, [], `traffic stalled under a high camera: ${JSON.stringify(stuck)}`);
});

test('map travel and a controlled vehicle respect the live train at the crossing', async () => {
  const { scene, city, camera, train } = await cityFixture();
  const start = new Surface();
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  assert.equal(controls.travelTo(-360, -619), true);
  assert.equal(isWalkable(controls.position.x, controls.position.z, [train], city.limit), true, 'teleport placed the player inside the train');
  assert.equal(controls.travelTo(100, 800), true);
  const distant = controls.position;
  for (let tick = 0; tick < 3000 && centerX(train) < -95; tick += 1) city.update(tick * 0.05, 0.05, distant, camera.position, camera);
  assert.ok(centerX(train) >= -95 && centerX(train) < -90, 'train did not approach the crossing');
  const car = controls.vehicle;
  car.group.position.set(3.4, city.groundHeight(3.4, -611), -611);
  Object.assign(car.obstacle, { minX: 2.28, maxX: 4.52, minZ: -613.27, maxZ: -608.73 });
  controls.position.set(1.4, 1.7, -611);
  assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
  const forward = new Event('keydown');
  Object.defineProperty(forward, 'code', { value: 'KeyW' });
  window.dispatchEvent(forward);
  for (let tick = 0; tick < 240; tick += 1) {
    controls.update(0.05);
    city.update(tick * 0.05, 0.05, controls.position, camera.position, camera);
    assert.equal(overlap(train, car.obstacle), false, 'train crossed the player vehicle');
  }
});

test('flight sweeps against the train at high speed while leaving other buildings free to cross', async () => {
  const { scene, city, camera, train } = await cityFixture();
  const start = new Surface();
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  controls.toggleFlight();
  controls.state.flySpeed = 100;
  controls.state.pitch = 0;
  controls.state.yaw = 0;
  function key(code) {
    const event = new Event('keydown');
    Object.defineProperty(event, 'code', { value: code });
    window.dispatchEvent(event);
  }
  function crossAt(height) {
    controls.clearInput();
    controls.position.set(centerX(train), height, train.maxZ + 9);
    key('KeyW'); key('ShiftLeft');
    controls.update(0.05);
    return controls.position.z;
  }
  const trainBox = new THREE.Box3(new THREE.Vector3(train.minX, train.minY, train.minZ), new THREE.Vector3(train.maxX, train.maxY, train.maxZ));
  function checkVisiblePlayer(view) {
    if (view === 'first') assert.ok(!trainBox.containsPoint(camera.position), 'first-person camera entered the train');
    else {
      const body = scene.getObjectByName('city explorer').getObjectByName('animated body');
      assert.equal(new THREE.Box3().setFromObject(body, true).intersectsBox(trainBox), false, 'third-person body entered the train');
    }
  }
  for (const view of ['first', 'third']) {
    if (controls.state.view !== view) controls.toggleView();
    assert.ok(crossAt(2) >= train.maxZ + 0.5, `${view} flew through the side of the train`);
    checkVisiblePlayer(view);
    assert.ok(crossAt(train.maxY + 1.69) >= train.maxZ + 0.5, `${view} clipped the roof`);
    checkVisiblePlayer(view);
    assert.ok(crossAt(train.maxY + 1.71) < train.minZ, `${view} could not fly just above the roof`);
    checkVisiblePlayer(view);
    controls.clearInput();
    controls.position.set(centerX(train), 12, (train.minZ + train.maxZ) / 2);
    controls.setVertical(-1); key('ShiftLeft');
    controls.update(0.05);
    assert.ok(controls.position.y >= train.maxY + 1.7 && controls.position.y < 12, `${view} flew down through the roof`);
    checkVisiblePlayer(view);
    controls.clearInput();
    controls.position.set(centerX(train), 12, train.maxZ + 9);
    controls.state.pitch = -Math.PI / 4;
    key('KeyW'); key('ShiftLeft');
    controls.update(0.05);
    assert.ok(controls.position.z >= train.maxZ + 0.5 || controls.position.y >= train.maxY + 1.7, `${view} flew diagonally through the train`);
    checkVisiblePlayer(view);
    controls.state.pitch = 0;
  }
  controls.clearInput();
  controls.toggleFlight();
  controls.position.set(train.minX - 0.25, 1.7, train.maxZ + 0.25);
  assert.equal(isWalkable(controls.position.x, controls.position.z, [train], city.limit), true);
  controls.toggleFlight();
  key('KeyS'); key('ShiftLeft');
  controls.update(0.05);
  assert.ok(controls.position.z > train.maxZ + 2, 'switching modes at a train corner trapped the player');
  assert.equal(isWalkable(controls.position.x, controls.position.z, [train], city.limit), true);

  controls.clearInput();
  city.obstacles.push({ minX: 198, maxX: 202, minZ: 299, maxZ: 301, kind: 'building' });
  controls.position.set(200, 2, 310);
  key('KeyW'); key('ShiftLeft');
  controls.update(0.05);
  assert.ok(controls.position.z < 299, 'flight was blocked by a normal building');
  controls.clearInput();
  assert.equal(controls.travelTo(centerX(train), (train.minZ + train.maxZ) / 2), true);
  controls.update(0);
  assert.equal(isWalkable(controls.position.x, controls.position.z, [train], city.limit), true, 'flight teleport placed the player in the train');
  checkVisiblePlayer('first');
});

test('a passenger can board, walk between cars, ride to the terminus and exit safely', async () => {
  const { scene, city, camera, train } = await cityFixture();
  const start = new Surface();
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  const doorX = -366.9, platformZ = -616.8;
  controls.position.set(doorX, city.groundHeight(doorX, platformZ) + 1.7, platformZ);
  controls.state.pitch = -0.65;
  controls.state.followDistance = 11;
  controls.toggleFlightOverview();
  assert.ok(isWalkable(doorX, platformZ, city.nearbyObstacles(doorX, platformZ), city.limit), 'station door is unreachable');
  assert.equal(controls.toggleDrive(), false, 'boarded before the doors opened');
  assert.equal(controls.state.groundOverview, true, 'a rejected boarding discarded the overview');
  let time = 0;
  function frame() {
    controls.update(0.05);
    city.update(time, 0.05, controls.position, camera.position, camera);
    controls.syncPassengerCamera(0.05);
    time += 0.05;
  }
  for (let i = 0; i < 20; i += 1) frame();
  assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
  assert.equal(controls.state.mode, 'train');
  assert.equal(controls.state.groundOverview, false, 'boarding left the walking overview active');
  controls.state.pitch = 0.3;
  assert.equal(controls.toggleFlight(), false, 'flight allowed leaving through a moving train');
  assert.equal(controls.travelTo(0, 0), false, 'map travel left the train without exiting');
  controls.state.yaw = -Math.PI / 2;
  const down = new Event('keydown'), up = new Event('keyup');
  Object.defineProperty(down, 'code', { value: 'KeyW' });
  Object.defineProperty(up, 'code', { value: 'KeyW' });
  window.dispatchEvent(down);
  for (let i = 0; i < 100; i += 1) frame();
  window.dispatchEvent(up);
  assert.ok(controls.position.x - centerX(train) > 18.5, 'the passenger could not walk to the next carriage');
  const offset = controls.position.x - centerX(train);
  for (let i = 0; i < 200 && centerX(train) < -355; i += 1) frame();
  assert.ok(centerX(train) > -355, 'the passenger blocked their own train');
  assert.ok(Math.abs(controls.position.x - centerX(train) - offset) < 1e-6, 'the passenger did not travel with the train');
  assert.ok(camera.position.distanceTo(controls.position) < 1e-6, 'the first-person camera did not follow the train');
  assert.equal(controls.toggleDrive(), false, 'passenger exited while the train was moving');
  assert.equal(controls.state.pitch, 0.3, 'a rejected exit changed the view');
  let stopped = 0, previous = centerX(train);
  for (let i = 0; i < 4000 && stopped < 20; i += 1) {
    frame();
    const x = centerX(train);
    stopped = x > 380 && Math.abs(x - previous) < 1e-7 ? stopped + 1 : 0;
    previous = x;
  }
  assert.ok(stopped >= 20, 'the occupied train did not reach the eastern terminus');
  assert.equal(controls.toggleDrive(), false, 'passenger exited where there is no terminus platform');
  const reverseDown = new Event('keydown'), reverseUp = new Event('keyup');
  Object.defineProperty(reverseDown, 'code', { value: 'KeyS' });
  Object.defineProperty(reverseUp, 'code', { value: 'KeyS' });
  window.dispatchEvent(reverseDown);
  for (let i = 0; i < 47; i += 1) frame();
  window.dispatchEvent(reverseUp);
  assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
  assert.equal(controls.state.mode, 'walk');
  assert.equal(controls.state.pitch, -0.65, 'train exit did not restore the walking view');
  assert.equal(controls.state.followDistance, 11, 'train exit did not restore the walking distance');
  assert.equal(controls.state.yaw, -Math.PI / 2, 'train exit changed the horizontal heading');
  assert.ok(isWalkable(controls.position.x, controls.position.z, city.nearbyObstacles(controls.position.x, controls.position.z), city.limit), 'exit overlaps the train or scenery');
  assert.equal(controls.position.y, city.groundHeight(controls.position.x, controls.position.z) + 1.7);
  assert.ok(controls.position.y > 2.5, 'passenger did not exit onto the raised platform');
  controls.state.yaw = Math.PI;
  controls.update(0.05);
  assert.ok(scene.getObjectByName('city explorer').visible, 'the camera hid the passenger immediately after exiting');
  controls.state.yaw = 0;
  window.dispatchEvent(reverseDown);
  let previousHeight = controls.position.y;
  for (let i = 0; i < 18; i += 1) {
    frame();
    assert.ok(Math.abs(controls.position.y - previousHeight) < 0.16, 'terminal ramp has a discontinuous step');
    previousHeight = controls.position.y;
  }
  window.dispatchEvent(reverseUp);
  assert.ok(controls.position.z > -613.55 && controls.position.y < 1.75, 'passenger could not leave the platform for the street');
});
