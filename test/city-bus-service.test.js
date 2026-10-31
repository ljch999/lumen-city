import { preloadTestAvatar } from './character-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createBusModel } from '../src/city/bus-model.js';
import { createBusService } from '../src/city/bus-service.js';
import { createTraffic } from '../src/city/traffic.js';
import { createDriving } from '../src/city/driving.js';
import { createTransitStops } from '../src/city/transit-stops.js';
import { createControls } from '../src/city/controls.js';
import { isWalkable } from '../src/city/navigation.js';

await preloadTestAvatar();

const noop = () => {};
const context = new Proxy({}, { get: () => noop, set: () => true });
globalThis.document = { createElement: () => ({ getContext: () => context }) };
const overlap = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
const lineStops = [-472.5, -22.5, 382.5].flatMap((z, index) => [-1, 1].map((side) => ({ road: 135, side, x: 135 + side * 10.8, z, name: ['NORTH', 'CENTRAL', 'SOUTH'][index] })));

function fixture(groundHeight = () => 0) {
  const scene = new THREE.Scene(), obstacles = [], pedestrians = [];
  const traffic = createTraffic(scene, obstacles, { limit: 1079, coastX: 450 });
  traffic.setPedestrianObstacles(pedestrians);
  const external = [];
  const nearby = () => traffic.vehicles.map((car) => car.obstacle).concat(external);
  const service = createBusService(scene, { traffic, stops: lineStops, obstaclesAt: nearby, pedestrians, groundHeight });
  const otherCars = traffic.vehicles.filter((car) => !service.buses.some((bus) => bus.car === car));
  traffic.vehicles.splice(0, traffic.vehicles.length, ...service.buses.map((bus) => bus.car));
  const player = new THREE.Vector3(5000, 1.7, 5000), camera = new THREE.PerspectiveCamera(70, 1, 0.1, 3000);
  camera.position.set(5000, 5, 5000);
  camera.lookAt(5001, 2, 5000);
  const step = (delta = 0.1) => { traffic.update(delta, player, camera); service.update(delta, player, camera); };
  return { scene, service, traffic, pedestrians, external, player, camera, step, otherCars };
}

test('the bus model fits its road collision envelope', () => {
  const model = createBusModel(), { group, wheels } = model;
  for (const openness of [0, 0.5, 1]) for (const angle of [-0.03, 0, 0.03]) {
    model.setDoors(openness);
    group.rotation.y = angle;
    group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(group);
    assert.ok(box.min.x >= -1.55 && box.max.x <= 1.55);
    assert.ok(box.min.z >= -5.65 && box.max.z <= 5.65);
    assert.ok(box.max.y > 3 && box.max.y < 4);
  }
  assert.equal(wheels.length, 4);
});

test('opening a bus door creates a visible passage instead of leaving a glass wall behind it', () => {
  const model = createBusModel(), ray = new THREE.Raycaster();
  ray.far = 2.15;
  const blocked = (z) => {
    model.group.updateMatrixWorld(true);
    ray.set(new THREE.Vector3(3, 2.2, z), new THREE.Vector3(-1, 0, 0));
    return ray.intersectObject(model.group, true).length > 0;
  };
  for (const z of [-3.4, 1.4]) assert.equal(blocked(z), true, 'closed door did not block the doorway');
  model.setDoors(1);
  for (const z of [-3.4, 1.4]) assert.equal(blocked(z), false, 'an open door remained visually blocked');
  model.setDoors(0);
  for (const z of [-3.4, 1.4]) assert.equal(blocked(z), true, 'door did not close again');
});

test('both open bus doors leave the boarding passage clear at leg height in either direction', () => {
  const model = createBusModel(), ray = new THREE.Raycaster();
  ray.far = 1.26;
  model.setDoors(1);
  for (const heading of [0, Math.PI]) {
    model.group.rotation.y = heading;
    model.group.updateMatrixWorld(true);
    const direction = new THREE.Vector3(-1, 0, 0).transformDirection(model.group.matrixWorld);
    for (const door of [-3.4, 1.4]) for (const offset of [-0.4, 0, 0.4]) for (const y of [0.3, 0.55, 0.8, 0.98, 1.2, 2.2]) {
      const origin = model.group.localToWorld(new THREE.Vector3(2.4, y, door + offset));
      ray.set(origin, direction);
      const hit = ray.intersectObject(model.group, true)[0];
      assert.ok(!hit, `door ${door} is blocked at height ${y}, offset ${offset}, heading ${heading}`);
    }
  }
});

test('closed doors cover the lower entrance while the opening leaves keep the front wheel clear', () => {
  const model = createBusModel(), ray = new THREE.Raycaster();
  ray.far = 1.26;
  model.group.updateMatrixWorld(true);
  for (const door of [-3.4, 1.4]) for (const y of [0.3, 0.98, 2.2]) {
    ray.set(new THREE.Vector3(2.4, y, door), new THREE.Vector3(-1, 0, 0));
    assert.ok(ray.intersectObject(model.group, true).length, `closed door ${door} left a hole at height ${y}`);
  }
  const frontWheel = model.wheels.find((wheel) => wheel.front && wheel.steering.position.x > 0).steering;
  for (const openness of [0, 0.25, 0.5, 0.75, 1]) {
    model.setDoors(openness);
    model.group.updateMatrixWorld(true);
    ray.set(new THREE.Vector3(2.4, 0.5, frontWheel.position.z), new THREE.Vector3(-1, 0, 0));
    let part = ray.intersectObject(model.group, true)[0]?.object;
    while (part && part !== frontWheel) part = part.parent;
    assert.equal(part, frontWheel, `door panel covered the front wheel at openness ${openness}`);
  }
});

test('both bus axles remain on a changing road slope in either travel direction', () => {
  const groundHeight = (x, z) => z * 0.12 + z * z * 0.02;
  const { service, player, camera } = fixture(groundHeight);
  for (const bus of service.buses) bus.car.along = 0;
  service.update(0, player, camera);
  for (const bus of service.buses) {
    bus.model.group.updateMatrixWorld(true);
    for (const wheel of bus.model.wheels) {
      const contact = wheel.steering.localToWorld(new THREE.Vector3(0, -0.5, 0));
      assert.ok(Math.abs(contact.y - groundHeight(contact.x, contact.z)) < 0.02,
        `wheel lifted away from the road in direction ${bus.car.direction}`);
    }
  }
});

test('a passenger can board, ride to the terminal and exit without being stranded at the map edge', () => {
  const { service, traffic, pedestrians, external, player, camera, step } = fixture();
  const bus = service.buses.find((item) => item.car.direction > 0);
  const obstacles = () => traffic.vehicles.map((car) => car.obstacle).concat(external, pedestrians);
  for (let tick = 0; tick < 12000 && !(bus.phase === 'dwell' && bus.target !== bus.stops.at(-1) && bus.doors >= 0.95); tick += 1) step(0.05);
  assert.equal(bus.phase, 'dwell', 'bus did not reach a boardable stop');
  bus.model.group.updateWorldMatrix(true, false);
  const outside = bus.model.group.localToWorld(new THREE.Vector3(2.4, 0, -3.4));
  player.set(outside.x, 1.7, outside.z);
  const doorway = bus.model.group.localToWorld(new THREE.Vector3(1.8, 0, -3.4));
  external.push({ minX: doorway.x - 0.15, maxX: doorway.x + 0.15, minZ: doorway.z - 0.15, maxZ: doorway.z + 0.15 });
  assert.equal(service.tryBoard(player, obstacles, 1079)?.ok, false, 'boarded through a blocked doorway');
  external.length = 0;
  assert.equal(service.tryBoard(player, obstacles, 1079)?.ok, true);
  assert.equal(bus.car.passenger, player);
  external.push({ minX: doorway.x - 0.15, maxX: doorway.x + 0.15, minZ: doorway.z - 0.15, maxZ: doorway.z + 0.15 });
  assert.equal(service.tryExit(player, () => 0, obstacles, 1079).ok, false, 'exited through a blocked doorway');
  external.length = 0;
  const localBefore = bus.model.group.worldToLocal(player.clone());
  const start = bus.car.along;
  for (let tick = 0; tick < 1200 && Math.abs(bus.car.along - start) < 10; tick += 1) step(0.05);
  assert.ok(Math.abs(bus.car.along - start) >= 10, 'passenger blocked their own bus');
  bus.model.group.updateWorldMatrix(true, false);
  const localAfter = bus.model.group.worldToLocal(player.clone());
  assert.ok(localAfter.distanceTo(localBefore) < 0.001, 'passenger did not move with the bus');
  assert.equal(service.tryExit(player, () => 0, obstacles, 1079).ok, false, 'passenger exited a moving bus');
  for (let tick = 0; tick < 20000 && !(bus.phase === 'dwell' && bus.target === bus.stops.at(-1) && bus.doors >= 0.95); tick += 1) step(0.05);
  assert.ok(bus.phase === 'dwell' && bus.target === bus.stops.at(-1), 'occupied bus did not reach its terminal');
  const terminal = bus.car.along;
  for (let tick = 0; tick < 600; tick += 1) step(0.05);
  assert.equal(bus.car.along, terminal, 'occupied bus left its terminal before the passenger exited');
  assert.equal(service.doorsOpen, true);
  assert.equal(service.tryExit(player, () => 0, obstacles, 1079).ok, true);
  assert.equal(bus.car.passenger, null);
  assert.ok(!overlap({ minX: player.x - 0.34, maxX: player.x + 0.34, minZ: player.z - 0.34, maxZ: player.z + 0.34 }, bus.car.obstacle), 'exit landed inside the bus');
  player.set(5000, 1.7, 5000);
  camera.position.set(5000, 5, 5000);
  for (let tick = 0; tick < 200 && bus.phase === 'dwell'; tick += 1) step(0.05);
  assert.notEqual(bus.phase, 'dwell', 'bus did not resume after the passenger exited');
});

test('both directions accept boarding only from the platform side at either door', () => {
  for (const direction of [-1, 1]) {
    const { service, traffic, pedestrians, external, player, step } = fixture();
    const bus = service.buses.find((item) => item.car.direction === direction);
    const obstacles = () => traffic.vehicles.map((car) => car.obstacle).concat(external, pedestrians);
    for (let tick = 0; tick < 12000 && !(bus.phase === 'dwell' && bus.target !== bus.stops.at(-1) && bus.doors >= 0.95); tick += 1) step(0.05);
    assert.ok(bus.phase === 'dwell' && bus.target !== bus.stops.at(-1));
    bus.model.group.updateWorldMatrix(true, false);
    const place = (x, z) => {
      const point = bus.model.group.localToWorld(new THREE.Vector3(x, 0, z));
      player.set(point.x, 1.7, point.z);
    };
    place(-2.4, -3.4);
    assert.match(service.tryBoard(player, obstacles, 1079).reason, /站台一侧/);
    for (const door of [-3.4, 1.4]) {
      place(2.4, door);
      assert.equal(service.tryBoard(player, obstacles, 1079).ok, true, `could not board door ${door} in direction ${direction}`);
      assert.equal(service.tryExit(player, () => 0, obstacles, 1079).ok, true, `could not exit door ${door} in direction ${direction}`);
    }
  }
});

test('a passenger can exit at a closer safe point when the usual landing spot is occupied', () => {
  for (const direction of [-1, 1]) for (const door of [-3.4, 1.4]) {
    const { service, traffic, pedestrians, external, player, step } = fixture();
    const bus = service.buses.find((item) => item.car.direction === direction);
    const obstacles = () => traffic.vehicles.map((car) => car.obstacle).concat(external, pedestrians);
    for (let tick = 0; tick < 12000 && !(bus.phase === 'dwell' && bus.target !== bus.stops.at(-1) && bus.doors >= 0.95); tick += 1) step(0.05);
    assert.ok(bus.phase === 'dwell' && bus.target !== bus.stops.at(-1), 'the bus did not reach a boardable stop');
    bus.model.group.updateWorldMatrix(true, false);
    player.copy(bus.model.group.localToWorld(new THREE.Vector3(2.4, 1.7, door)));
    assert.equal(service.tryBoard(player, obstacles, 1079)?.ok, true);
    const occupied = bus.model.group.localToWorld(new THREE.Vector3(2.45, 0, door));
    external.push({ minX: occupied.x - 0.05, maxX: occupied.x + 0.05, minZ: occupied.z - 0.05, maxZ: occupied.z + 0.05 });
    assert.equal(service.tryExit(player, () => 0, obstacles, 1079).ok, true, `door ${door} could not use the closer landing`);
    const local = bus.model.group.worldToLocal(player.clone());
    assert.ok(Math.abs(local.x - 2) < 0.01, 'the passenger did not use the safe landing');
    assert.ok(isWalkable(player.x, player.z, obstacles(), 1079), 'the landing overlaps an obstacle');
  }
});

test('the bus remains open briefly after another passenger finishes boarding', () => {
  for (const direction of [-1, 1]) {
    const { service, traffic, pedestrians, external, player, step } = fixture();
    const bus = service.buses.find((item) => item.car.direction === direction);
    const obstacles = () => traffic.vehicles.map((car) => car.obstacle).concat(external, pedestrians);
    for (let tick = 0; tick < 12000 && !(bus.phase === 'dwell' && bus.target !== bus.stops.at(-1) && bus.doors >= 0.95); tick += 1) step(0.05);
    assert.ok(bus.phase === 'dwell' && bus.target !== bus.stops.at(-1), 'the bus did not reach a boardable stop');
    bus.exchange = {};
    for (let tick = 0; tick < 240; tick += 1) step(0.05);
    assert.ok(bus.phase === 'dwell' && bus.doors >= 0.95, 'the bus left while a passenger was boarding');
    bus.exchange = null;
    for (let tick = 0; tick < 40; tick += 1) step(0.05);
    assert.ok(bus.phase === 'dwell' && bus.doors >= 0.95, 'the bus closed immediately after boarding ended');
    bus.model.group.updateWorldMatrix(true, false);
    player.copy(bus.model.group.localToWorld(new THREE.Vector3(2.4, 1.7, 1.4)));
    assert.equal(service.tryBoard(player, obstacles, 1079)?.ok, true, 'a waiting player could not board after the passenger');
    const origin = bus.car.along;
    for (let tick = 0; tick < 2000 && Math.abs(bus.car.along - origin) < 10; tick += 1) step(0.05);
    assert.ok(Math.abs(bus.car.along - origin) >= 10, 'the bus stayed at the stop after the grace period');
  }
});

test('both buses stop at all three line stops, leave again, and avoid one another', () => {
  const { service, step } = fixture();
  const visits = service.buses.map(() => new Set()), last = service.buses.map(() => '');
  for (let tick = 0; tick < 12000; tick += 1) {
    step();
    service.buses.forEach((bus, index) => {
      assert.equal(bus.car.axis, 'z');
      assert.equal(bus.car.road, 135);
      if (bus.phase === 'dwell' && last[index] !== 'dwell') {
        visits[index].add(bus.target.name);
        assert.ok(Math.abs(bus.car.along - bus.target.z) < 0.01);
        assert.ok(Math.abs(bus.car.fixed - (135 + bus.target.side * 6.35)) < 0.16);
      }
      last[index] = bus.phase;
    });
    assert.equal(overlap(service.buses[0].car.obstacle, service.buses[1].car.obstacle), false);
  }
  assert.deepEqual(visits.map((value) => [...value].sort()), [['CENTRAL', 'NORTH', 'SOUTH'], ['CENTRAL', 'NORTH', 'SOUTH']]);
  for (const bus of service.buses) assert.equal(bus.car.parked && bus.phase === 'running', false);
});

test('a pedestrian blocking a bus is never hit, and the bus resumes when the road clears', () => {
  const { service, pedestrians, step } = fixture();
  const bus = service.buses.find((item) => item.car.direction > 0), car = bus.car;
  car.fixed = 131.6; car.along = -70; car.travelSpeed = 0;
  Object.assign(car.obstacle, { minX: 130.05, maxX: 133.15, minZ: -75.65, maxZ: -64.35 });
  bus.lastX = car.fixed; bus.lastZ = car.along;
  const person = { minX: 131.25, maxX: 131.95, minZ: -60.35, maxZ: -59.65, kind: 'pedestrian' };
  pedestrians.push(person);
  for (let i = 0; i < 200; i += 1) {
    step();
    assert.equal(overlap(car.obstacle, person), false, 'bus crossed a pedestrian');
  }
  assert.ok(car.along < -65, 'bus did not stop for the pedestrian');
  pedestrians.length = 0;
  let stoppedAtStation = false, resumed = false;
  for (let i = 0; i < 1000; i += 1) {
    step();
    stoppedAtStation ||= bus.phase === 'dwell' && bus.target.name === 'CENTRAL';
    resumed ||= stoppedAtStation && bus.phase === 'running' && car.along > -22;
    if (resumed) break;
  }
  assert.ok(stoppedAtStation && resumed, 'bus did not stop and resume after the obstruction cleared');
});

test('a bus waits rather than wrapping into an occupied destination', () => {
  const { service, traffic, external, player, camera, step } = fixture();
  const bus = service.buses.find((item) => item.car.direction > 0), car = bus.car;
  car.along = car.end - 0.05; car.travelSpeed = 6.5;
  Object.assign(car.obstacle, { minX: car.fixed - 1.55, maxX: car.fixed + 1.55, minZ: car.along - 5.65, maxZ: car.along + 5.65 });
  bus.lastZ = car.along;
  const blocker = { minX: car.fixed - 2, maxX: car.fixed + 2, minZ: car.begin - 2, maxZ: car.begin + 2, kind: 'vehicle' };
  external.push(blocker);
  traffic.addObstacle(blocker);
  player.set(5000, 1.7, 5000);
  camera.position.set(0, 4, car.end - 250);
  camera.lookAt(car.fixed, 2, car.end);
  for (let i = 0; i < 60; i += 1) step();
  assert.ok(car.along > 1000, 'bus wrapped into the occupied destination');
  Object.assign(blocker, { minX: 5000, maxX: 5001, minZ: 5000, maxZ: 5001 });
  for (let i = 0; i < 100 && car.along > 0; i += 1) step();
  assert.ok(car.along < -1000, 'bus did not wrap after its destination cleared');
  assert.equal(overlap(car.obstacle, blocker), false);
});

test('a car behind a stopped bus can safely continue after the stop', () => {
  const { service, traffic, otherCars, step } = fixture();
  const bus = service.buses.find((item) => item.car.direction > 0), car = bus.car;
  const follower = otherCars.find((other) => other.axis === 'z' && other.road === 135 && other.direction > 0);
  car.fixed = 131.6; car.along = -490; car.travelSpeed = 0;
  Object.assign(car.obstacle, { minX: 130.05, maxX: 133.15, minZ: -495.65, maxZ: -484.35 });
  bus.lastX = car.fixed; bus.lastZ = car.along;
  follower.fixed = 131.6; follower.along = -520; follower.travelSpeed = 0;
  const width = 1.1 * follower.size.x, length = 2.3 * follower.size.z;
  Object.assign(follower.obstacle, { minX: follower.fixed - width, maxX: follower.fixed + width, minZ: follower.along - length, maxZ: follower.along + length });
  traffic.vehicles.push(follower);
  let stopped = false, bypassed = false;
  for (let i = 0; i < 1200; i += 1) {
    step();
    stopped ||= bus.phase === 'dwell';
    bypassed ||= Boolean(follower.bypass);
    assert.equal(overlap(car.obstacle, follower.obstacle), false, 'following car hit the bus');
    if (stopped && follower.along > -430) break;
  }
  assert.ok(stopped, 'bus did not stop at the station');
  assert.ok(bypassed, 'following car did not begin a safe passing maneuver');
  assert.ok(follower.along > -430, 'following car did not continue after the bus stopped');
});

test('the vehicle interaction directs passengers to the bus stop instead of taking over the bus', () => {
  const { scene, service, traffic } = fixture();
  const city = { traffic, obstacles: [], pedestrianObstacles: [], limit: 1079,
    nearbyObstacles: () => traffic.vehicles.map((car) => car.obstacle),
    addDynamicObstacle(box) { this.obstacles.push(box); traffic.addObstacle(box); } };
  const driving = createDriving(scene, city, () => 0);
  const bus = service.buses[0].car;
  bus.travelSpeed = 0;
  for (const z of [bus.along, bus.along - 5.3, bus.along + 5.3]) {
    const result = driving.enter({ x: bus.fixed + 3, y: 1.7, z });
    assert.equal(result.ok, false);
    assert.match(result.reason, /公交停稳后上车/);
  }
  assert.equal(bus.controlled, undefined);
});

class Surface extends EventTarget {
  style = {};
  hidden = false;
  querySelector() { return { textContent: '' }; }
  setPointerCapture() {}
}

async function cityFixture() {
  const drawing = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
    get: (target, key) => key in target ? target[key] : noop,
    set: (target, key, value) => (target[key] = value, true),
  });
  globalThis.document = { baseURI: new URL('../', import.meta.url).href, pointerLockElement: null, createElement: (type) => type === 'canvas' ? { getContext: () => drawing } : {} };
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
  return { scene, city, camera };
}

test('the passenger camera avoids the real bus shelter without colliding with its own bus', async () => {
  const { scene, city, camera } = await cityFixture();
  const start = new Surface();
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  const bus = city.busService.buses.find((item) => item.car.direction > 0);
  let time = 0;
  function frame() {
    controls.update(0.05);
    city.update(time, 0.05, controls.position, camera.position, camera);
    controls.syncPassengerCamera(0.05);
    time += 0.05;
  }
  for (let tick = 0; tick < 12000 && !(bus.phase === 'dwell' && bus.target !== bus.stops.at(-1) && bus.doors >= 0.95); tick += 1) frame();
  assert.equal(bus.phase, 'dwell', 'real bus did not reach a boardable stop');
  bus.model.group.updateWorldMatrix(true, false);
  const outside = bus.model.group.localToWorld(new THREE.Vector3(2.4, 0, -3.4));
  controls.position.set(outside.x, city.groundHeight(outside.x, outside.z) + 1.7, outside.z);
  assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
  controls.state.yaw = 0;
  const down = new Event('keydown'), up = new Event('keyup');
  Object.defineProperty(down, 'code', { value: 'KeyW' });
  Object.defineProperty(up, 'code', { value: 'KeyW' });
  window.dispatchEvent(down);
  for (let tick = 0; tick < 18; tick += 1) frame();
  window.dispatchEvent(up);
  controls.toggleView();
  controls.state.yaw = -Math.PI / 2;
  controls.state.pitch = 0;
  for (let i = 0; i < 30; i += 1) controls.update(0.05);
  const solids = city.nearbyObstacles(controls.position.x, controls.position.z).filter((box) => box !== bus.car.obstacle && box.kind !== 'water');
  for (let i = 1; i <= 100; i += 1) {
    const t = i / 100, x = THREE.MathUtils.lerp(controls.position.x, camera.position.x, t), z = THREE.MathUtils.lerp(controls.position.z, camera.position.z, t);
    assert.ok(isWalkable(x, z, solids, city.limit), 'the passenger camera passed through the station or a building');
  }
  assert.ok(camera.position.distanceTo(controls.position) > 1, 'the bus body blocked its own passenger camera');
});

test('a player boards a real city bus, rides to the next stop and exits safely', async () => {
  const { scene, city, camera } = await cityFixture();
  const start = new Surface();
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  const bus = city.busService.buses.find((item) => item.car.direction > 0);
  let time = 0;
  function frame() {
    controls.update(0.05);
    city.update(time, 0.05, controls.position, camera.position, camera);
    controls.syncPassengerCamera(0.05);
    if (controls.state.mode === 'bus') {
      for (const other of city.nearbyObstacles(bus.car.fixed, bus.car.along).concat(city.pedestrianObstacles)) {
        if (other !== bus.car.obstacle) assert.equal(overlap(bus.car.obstacle, other), false, `occupied bus hit ${other.role || other.kind}`);
      }
    }
    time += 0.05;
  }
  for (let tick = 0; tick < 12000 && !(bus.phase === 'dwell' && bus.target !== bus.stops.at(-1) && bus.doors >= 0.95); tick += 1) frame();
  assert.ok(bus.phase === 'dwell' && bus.target !== bus.stops.at(-1), 'real bus did not reach a boardable stop');
  bus.model.group.updateWorldMatrix(true, false);
  const outside = bus.model.group.localToWorld(new THREE.Vector3(2.4, 0, -3.4));
  controls.position.set(outside.x, city.groundHeight(outside.x, outside.z) + 1.7, outside.z);
  assert.equal(isWalkable(outside.x, outside.z, city.nearbyObstacles(outside.x, outside.z).concat(city.pedestrianObstacles), city.limit), true, 'the stop has no accessible doorway');
  controls.state.pitch = -0.65;
  controls.state.followDistance = 11;
  controls.toggleFlightOverview();
  assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
  assert.equal(controls.state.mode, 'bus');
  assert.equal(controls.state.groundOverview, false, 'boarding left the walking overview active');
  assert.equal(controls.state.view, 'first');
  controls.state.pitch = 0.3;
  assert.equal(controls.toggleFlight(), false, 'flight allowed leaving the bus');
  assert.equal(controls.travelTo(0, 0), false, 'map travel allowed leaving the bus');
  controls.state.yaw = 0;
  const down = new Event('keydown'), up = new Event('keyup');
  Object.defineProperty(down, 'code', { value: 'KeyW' });
  Object.defineProperty(up, 'code', { value: 'KeyW' });
  window.dispatchEvent(down);
  for (let tick = 0; tick < 18; tick += 1) frame();
  window.dispatchEvent(up);
  bus.model.group.updateWorldMatrix(true, false);
  assert.ok(bus.model.group.worldToLocal(controls.position.clone()).z > 1, 'passenger could not walk to the other door');
  controls.toggleView();
  controls.update(0.05);
  assert.equal(controls.state.view, 'third', 'third-person view was not available in the bus');
  controls.toggleView();
  const local = bus.model.group.worldToLocal(controls.position.clone());
  const origin = bus.car.along;
  for (let tick = 0; tick < 3000 && Math.abs(bus.car.along - origin) < 10; tick += 1) frame();
  assert.ok(Math.abs(bus.car.along - origin) >= 10, 'real bus did not carry its passenger away from the stop');
  bus.model.group.updateWorldMatrix(true, false);
  assert.ok(bus.model.group.worldToLocal(controls.position.clone()).distanceTo(local) < 0.001, 'passenger slipped out of the moving bus');
  assert.ok(camera.position.distanceTo(controls.position) < 0.001, 'camera did not follow the passenger');
  assert.equal(controls.toggleDrive(), false, 'passenger exited while the bus was moving');
  assert.equal(controls.state.pitch, 0.3, 'a rejected exit changed the view');
  for (let tick = 0; tick < 12000 && !(bus.phase === 'dwell' && bus.doors >= 0.95); tick += 1) frame();
  assert.equal(bus.phase, 'dwell', 'real bus did not reach the next stop');
  const waitingPosition = controls.position.clone();
  const riderInWay = bus.riders.some((rider) => Math.abs(rider.ground - (waitingPosition.y - 1.7)) < 1.6 &&
    Math.hypot(rider.x - waitingPosition.x, rider.z - waitingPosition.z) < 0.8);
  let exited = controls.toggleDrive();
  if (riderInWay) {
    assert.equal(exited, false, 'the player passed through a passenger at the door');
    assert.ok(controls.position.distanceTo(waitingPosition) < 0.001, 'a rejected exit moved the player');
  }
  if (!exited) assert.match(controls.state.driveNotice, /没有安全的下车位置/);
  for (let tick = 0; tick < 200 && !exited && bus.phase === 'dwell'; tick += 1) {
    frame();
    for (const rider of bus.riders) if (Math.abs(rider.ground - (controls.position.y - 1.7)) < 1.6) {
      assert.ok(Math.hypot(rider.x - controls.position.x, rider.z - controls.position.z) >= 0.63, 'the passenger crossed the waiting player');
    }
    if (bus.doors >= 0.95) exited = controls.toggleDrive();
  }
  assert.equal(exited, true, controls.state.driveNotice || 'the player could not exit after the door cleared');
  assert.equal(controls.state.mode, 'walk');
  assert.equal(controls.state.view, 'third');
  assert.equal(controls.state.pitch, -0.65, 'bus exit did not restore the walking view');
  assert.equal(controls.state.followDistance, 11, 'bus exit did not restore the walking distance');
  assert.equal(controls.state.yaw, 0, 'bus exit changed the horizontal heading');
  assert.equal(isWalkable(controls.position.x, controls.position.z, city.nearbyObstacles(controls.position.x, controls.position.z).concat(city.pedestrianObstacles), city.limit), true, 'exit overlaps the bus or other city obstacles');
  assert.equal(controls.position.y, city.groundHeight(controls.position.x, controls.position.z) + 1.7);
});

test('buses serve their real city stops without blocking the wider traffic network', async () => {
  const { city, camera } = await cityFixture();
  const fixed = city.obstacles.filter((box) => box.kind !== 'vehicle' && box.kind !== 'transit-stop');
  const stops = createTransitStops(new THREE.Scene(), fixed, city.buildings).stops;
  const buses = city.traffic.vehicles.filter((car) => car.role === 'bus');
  assert.equal(buses.length, 2, 'the buses are not attached to the city');
  const visits = buses.map(() => new Set());
  const cars = city.traffic.vehicles;
  const centers = cars.map((car) => ({ x: (car.obstacle.minX + car.obstacle.maxX) / 2, z: (car.obstacle.minZ + car.obstacle.maxZ) / 2 }));
  const travelled = cars.map(() => 0), pauses = cars.map(() => 0), longest = cars.map(() => 0);
  const player = new THREE.Vector3(0, 1.7, -615);
  camera.position.copy(player);
  camera.lookAt(0, 2, -700);
  for (let tick = 0; tick < 20000; tick += 1) {
    city.update(tick * 0.05, 0.05, player, camera.position, camera);
    buses.forEach((bus, index) => {
      for (const other of city.nearbyObstacles(bus.fixed, bus.along).concat(city.pedestrianObstacles)) {
        if (other !== bus.obstacle) assert.equal(overlap(bus.obstacle, other), false, `bus hit ${other.role || other.kind}`);
      }
      if (bus.parked) for (const stop of stops) {
        if (stop.road === bus.road && stop.side === -bus.direction && Math.abs(stop.z - bus.along) < 0.1) visits[index].add(stop.name);
      }
    });
    cars.forEach((car, index) => {
      const point = { x: (car.obstacle.minX + car.obstacle.maxX) / 2, z: (car.obstacle.minZ + car.obstacle.maxZ) / 2 };
      const distance = Math.hypot(point.x - centers[index].x, point.z - centers[index].z);
      if (distance > 0.00001) { if (distance < 100) travelled[index] += distance; pauses[index] = 0; }
      else { pauses[index] += 0.05; longest[index] = Math.max(longest[index], pauses[index]); }
      centers[index] = point;
    });
  }
  assert.ok(visits.every((value) => value.size >= 3), `a bus missed a stop: ${visits.map((value) => [...value])}`);
  assert.ok(travelled.every((distance) => distance > 100), 'some traffic stopped circulating');
  assert.ok(longest.every((seconds) => seconds < 90), `traffic remained stopped: ${longest}`);
});
