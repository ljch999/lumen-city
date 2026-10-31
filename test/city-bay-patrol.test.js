import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createBayPatrol } from '../src/city/bay-patrol.js';
import { createDriving } from '../src/city/driving.js';
import { createTraffic } from '../src/city/traffic.js';
import { createTrafficVehicle } from '../src/city/traffic-vehicles.js';
import { createPedestrians } from '../src/city/pedestrians.js';

const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (value) => ({ width: value.length * 9 }) }, {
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
const [{ loadTreeModels }, { loadUrbanLandmarks }, { createCity }] = await Promise.all([
  import('../src/city/realistic-trees.js'), import('../src/city/urban-landmarks.js'), import('../src/city/world.js'),
]);
await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
const overlap = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;

test('the patrol travels from the bridge around the island and returns to the mainland road', () => {
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera();
  const player = new THREE.Vector3(560, city.groundHeight(560, -440) + 1.7, -440);
  camera.position.copy(player);
  const car = scene.getObjectByName('Bay Island patrol vehicle');
  const obstacle = city.obstacles.find((item) => item.role === 'bay-patrol');
  assert.ok(car && obstacle, 'patrol vehicle is not in the city');
  scene.updateMatrixWorld(true);
  const island = scene.getObjectByName('Bay Island coastal district');
  const roads = [island.getObjectByName('Bay Island bridge road'), island.getObjectByName('Bay Island loop road')];
  const ray = new THREE.Raycaster();
  let east = false, bridgeReturn = false, mainland = false, outboundAgain = false, previous = car.position.x, motion = 0;
  for (let tick = 0; tick < 4500 && !outboundAgain; tick += 1) {
    city.update(tick * 0.1, 0.1, player, camera.position, camera);
    assert.notEqual(city.groundHeight(car.position.x, car.position.z), null, 'the patrol left its ground');
    if (tick % 10 === 0) for (const side of [-1, 1]) for (const end of [-1, 1]) {
      const angle = car.rotation.y, x = car.position.x + Math.cos(angle) * side * 0.8 - Math.sin(angle) * end * 1.25;
      const z = car.position.z - Math.sin(angle) * side * 0.8 - Math.cos(angle) * end * 1.25;
      ray.set(new THREE.Vector3(x, 100, z), new THREE.Vector3(0, -1, 0));
      assert.ok(ray.intersectObjects(roads).length, `the patrol wheel left the paved road at ${x}, ${z}`);
    }
    for (const other of city.nearbyObstacles(car.position.x, car.position.z)) {
      if (other !== obstacle) assert.ok(!overlap(obstacle, other), 'the patrol overlapped a city obstacle');
    }
    for (const person of city.pedestrianObstacles) assert.ok(!overlap(obstacle, person), 'the patrol overlapped a pedestrian');
    if (car.position.x > 930) east = true;
    if (east && car.position.x < 620) bridgeReturn = true;
    if (bridgeReturn && car.position.x < 440) mainland = true;
    if (mainland && car.position.x > 455) outboundAgain = true;
    motion += Math.abs(car.position.x - previous); previous = car.position.x;
  }
  assert.ok(east && bridgeReturn && mainland && outboundAgain, `patrol did not complete its route (x ${car.position.x.toFixed(1)}, motion ${motion.toFixed(1)})`);
});

test('the patrol waits for a stopped vehicle and continues once it clears', () => {
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera();
  const player = new THREE.Vector3(520, city.groundHeight(520, -440) + 1.7, -440);
  camera.position.copy(player);
  const car = scene.getObjectByName('Bay Island patrol vehicle');
  const obstacle = city.obstacles.find((item) => item.role === 'bay-patrol');
  const parked = { minX: 540, maxX: 544.5, minZ: -454.3, maxZ: -452.1, kind: 'player-vehicle', parked: true };
  city.addDynamicObstacle(parked);
  let prior = car.position.x, still = 0;
  for (let tick = 0; tick < 250; tick += 1) {
    city.update(tick * 0.1, 0.1, player, camera.position, camera);
    assert.ok(!overlap(obstacle, parked), 'the patrol entered the parked car');
    still = Math.abs(car.position.x - prior) < 0.001 ? still + 1 : 0;
    prior = car.position.x;
  }
  assert.ok(car.position.x > 525 && car.position.x < 540 && still > 10, `the patrol did not wait: ${car.position.x}`);
  Object.assign(parked, { minX: 2000, maxX: 2005, minZ: 2000, maxZ: 2005 });
  for (let tick = 0; tick < 150 && car.position.x < 550; tick += 1) city.update(25 + tick * 0.1, 0.1, player, camera.position, camera);
  assert.ok(car.position.x > 545, 'the patrol did not resume after the road cleared');
});

for (const blockedBy of ['pedestrian', 'player']) test(`the patrol yields to a ${blockedBy} and then continues`, () => {
  const scene = new THREE.Scene(), pedestrians = [];
  const person = { minX: 539.75, maxX: 540.25, minZ: -453.45, maxZ: -452.95, kind: 'pedestrian' };
  const player = new THREE.Vector3(540, 1.7, -440);
  if (blockedBy === 'pedestrian') pedestrians.push(person); else player.z = -453.2;
  let obstacle;
  const patrol = createBayPatrol(scene, { groundHeight: () => 0, obstaclesAt: () => [], pedestrians, registerObstacle(box) { obstacle = box; } });
  const car = scene.getObjectByName('Bay Island patrol vehicle');
  let previous = car.position.x, still = 0;
  for (let tick = 0; tick < 250; tick += 1) {
    patrol.update(0.1, player);
    if (blockedBy === 'pedestrian') assert.ok(!overlap(obstacle, person), 'the patrol overlapped the pedestrian');
    else assert.ok(player.x < obstacle.minX - 0.34 || player.x > obstacle.maxX + 0.34 || player.z < obstacle.minZ - 0.34 || player.z > obstacle.maxZ + 0.34, 'the patrol overlapped the player');
    still = Math.abs(car.position.x - previous) < 0.001 ? still + 1 : 0;
    previous = car.position.x;
  }
  assert.ok(car.position.x > 525 && car.position.x < 540 && still > 10, 'the patrol did not wait');
  pedestrians.length = 0; player.z = -440;
  for (let tick = 0; tick < 150 && car.position.x < 550; tick += 1) patrol.update(0.1, player);
  assert.ok(car.position.x > 545, 'the patrol did not continue after the path cleared');
});

test('the patrol and a player car stop safely head-on while visitors use the bridge', () => {
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera();
  const patrol = scene.getObjectByName('Bay Island patrol vehicle');
  const patrolBox = city.obstacles.find((item) => item.role === 'bay-patrol');
  const car = createDriving(scene, city, city.groundHeight);
  car.group.position.set(550, city.groundHeight(550, -453.2), -453.2);
  car.group.rotation.y = Math.PI / 2;
  const player = new THREE.Vector3(550, car.group.position.y + 1.7, -453.2);
  assert.equal(car.enter(player).ok, true, 'the player could not enter their car');
  let near = false, visitors = false, still = 0, stopped = false, prior = patrol.position.x;
  for (let tick = 0; tick < 500 && !stopped; tick += 1) {
    player.set(car.group.position.x, car.group.position.y + 1.7, car.group.position.z); camera.position.copy(player);
    city.update(tick * 0.05, 0.05, player, camera.position, camera, player, false, 'drive');
    car.update(0.05, 1, 0, false);
    assert.ok(!overlap(patrolBox, car.obstacle), 'the patrol and player car overlapped');
    for (const person of city.pedestrianObstacles) {
      assert.ok(!overlap(patrolBox, person) && !overlap(car.obstacle, person), 'a bridge vehicle overlapped a visitor');
      const x = (person.minX + person.maxX) / 2, z = (person.minZ + person.maxZ) / 2;
      if (x > 450 && x < 630 && z > -442.5 && z < -438.3) visitors = true;
    }
    const gap = Math.abs(car.group.position.x - patrol.position.x);
    near ||= gap < 9;
    still = Math.abs(prior - patrol.position.x) < 0.001 && Math.abs(car.speed) < 0.01 ? still + 1 : 0;
    prior = patrol.position.x;
    stopped = near && visitors && still >= 10;
  }
  assert.ok(stopped, 'the vehicles did not encounter and stop near visitors');
  const before = patrol.position.x;
  for (let tick = 0; tick < 240 && patrol.position.x < before + 4; tick += 1) {
    player.set(car.group.position.x, car.group.position.y + 1.7, car.group.position.z); camera.position.copy(player);
    city.update(30 + tick * 0.05, 0.05, player, camera.position, camera, player, false, 'drive');
    car.update(0.05, -1, 0, false);
    assert.ok(!overlap(patrolBox, car.obstacle), 'the vehicles overlapped while separating');
  }
  assert.ok(patrol.position.x > before + 4, 'the patrol did not resume as the player backed away');
});

test('the patrol stops for a real parked player car at the ring crossing and resumes', () => {
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera();
  const patrol = scene.getObjectByName('Bay Island patrol vehicle');
  const patrolBox = city.obstacles.find((item) => item.role === 'bay-patrol');
  const car = createDriving(scene, city, city.groundHeight);
  car.group.position.set(820, city.groundHeight(820, -340), -340);
  car.group.rotation.y = 0;
  const entry = new THREE.Vector3(820, car.group.position.y + 1.7, -340);
  assert.equal(car.enter(entry).ok, true, 'the player could not enter their car');
  car.update(0.05, 1, 0, false); car.park();
  const observer = new THREE.Vector3(825, city.groundHeight(825, -315) + 1.7, -315);
  camera.position.copy(observer);
  let visitor = false, near = false, still = 0, prior = patrol.position.x;
  for (let tick = 0; tick < 3000 && still < 10; tick += 1) {
    city.update(tick * 0.1, 0.1, observer, camera.position, camera);
    assert.ok(!overlap(patrolBox, car.obstacle), 'the patrol overlapped the parked car');
    for (const person of city.pedestrianObstacles) {
      assert.ok(!overlap(patrolBox, person) && !overlap(car.obstacle, person), 'a vehicle overlapped a ring visitor');
      const x = (person.minX + person.maxX) / 2, z = (person.minZ + person.maxZ) / 2;
      if (Math.abs(x - 820) < 5 && Math.abs(z + 340) < 20) visitor = true;
    }
    near ||= Math.hypot(patrol.position.x - 820, patrol.position.z + 340) < 15;
    still = near && Math.abs(patrol.position.x - prior) < 0.001 ? still + 1 : 0;
    prior = patrol.position.x;
  }
  assert.ok(near && still >= 10 && visitor, 'the patrol did not wait near a visitor and the parked car');
  const before = patrol.position.x;
  const driver = new THREE.Vector3(818, city.groundHeight(818, -340) + 1.7, -340);
  assert.equal(car.enter(driver).ok, true, 'the player could not return to their parked car');
  for (let tick = 0; tick < 300 && patrol.position.x > before - 4; tick += 1) {
    driver.set(car.group.position.x, car.group.position.y + 1.7, car.group.position.z);
    city.update(300 + tick * 0.05, 0.05, driver, camera.position, camera, driver, false, 'drive');
    car.update(0.05, 1, 0, false);
    assert.ok(!overlap(patrolBox, car.obstacle), 'the vehicles overlapped after the player moved');
  }
  assert.ok(patrol.position.x < before - 4, 'the patrol did not resume after the player drove away');
});

test('a stopped patrol can be driven and parked without returning to its automatic path', () => {
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera();
  const patrol = city.bayPatrol, model = patrol.group, car = createDriving(scene, city, city.groundHeight);
  const player = new THREE.Vector3(520, city.groundHeight(520, -440) + 1.7, -440);
  camera.position.copy(player);
  for (let tick = 0; tick < 20; tick += 1) city.update(tick * 0.1, 0.1, player, camera.position, camera);
  assert.ok(patrol.travelSpeed > 0.5, 'the patrol did not start moving');
  player.set(model.position.x, model.position.y + 1.7, model.position.z + 3);
  assert.match(car.enter(player).reason, /停稳/, 'a moving patrol should not be claimable');
  player.set(model.position.x + 12, city.groundHeight(model.position.x + 12, model.position.z) + 1.7, model.position.z);
  for (let tick = 0; tick < 150 && patrol.travelSpeed > 0.05; tick += 1) {
    city.update(2 + tick * 0.1, 0.1, player, camera.position, camera);
  }
  assert.ok(patrol.travelSpeed <= 0.05, 'the patrol did not stop for the player');
  assert.ok(Math.hypot(player.x - model.position.x, player.z - model.position.z) <= 4, 'the stopped car is out of reach');
  assert.equal(car.enter(player).ok, true, 'the player could not enter the stopped patrol');
  assert.equal(car.group, model);
  assert.equal(car.obstacle, patrol.obstacle);
  assert.equal(patrol.controlled, true);
  assert.equal(model.getObjectByName('traffic driver').visible, false);
  assert.equal(city.obstacles.filter((box) => box === patrol.obstacle).length, 1, 'the patrol collider was duplicated');
  const windows = [];
  model.traverse((part) => { if (part.isMesh && part.material.userData.vehicleGlass) windows.push(part); });
  assert.ok(windows.length > 0, 'the patrol has no glass to check');
  car.setCockpitView(true);
  assert.ok(windows.every((part) => !part.visible), 'the cockpit view is blocked by the patrol windows');
  car.setCockpitView(false);
  assert.ok(windows.every((part) => part.visible), 'the patrol windows did not return');
  const start = model.position.clone(), wheel = model.children[1].children[0], spin = wheel.rotation.x;
  for (let tick = 0; tick < 120; tick += 1) {
    car.update(0.05, 1, 0, false);
    player.set(model.position.x, model.position.y + 1.7, model.position.z);
    camera.position.copy(player);
    city.update(20 + tick * 0.05, 0.05, player, camera.position, camera, player, false, 'drive');
    assert.ok(Math.abs((patrol.obstacle.minX + patrol.obstacle.maxX) / 2 - model.position.x) < 0.001, 'the collider did not follow the driven patrol');
    assert.ok(city.nearbyObstacles(model.position.x, model.position.z).includes(patrol.obstacle), 'the moved patrol disappeared from nearby obstacles');
    for (const person of city.pedestrianObstacles) assert.ok(!overlap(patrol.obstacle, person), 'the driven patrol overlapped a pedestrian');
  }
  assert.ok(model.position.distanceTo(start) > 60, 'the taken vehicle did not travel far from the takeover point');
  assert.notEqual(Math.floor(model.position.x / 45), Math.floor(start.x / 45), 'the patrol did not cross a spatial cell');
  assert.notEqual(wheel.rotation.x, spin, 'the taken vehicle wheels did not roll');
  for (let tick = 0; tick < 100 && Math.abs(car.speed) > 0.01; tick += 1) car.update(0.05, 0, 0, false, true);
  const exit = car.findExit();
  assert.ok(exit, 'there is no safe way out of the patrol');
  car.park();
  assert.equal(patrol.parked, true);
  assert.equal(patrol.controlled, false);
  const parked = model.position.clone();
  player.set(exit.x, exit.y, exit.z); camera.position.copy(player);
  assert.ok(city.nearbyObstacles(parked.x, parked.z).includes(patrol.obstacle), 'the parked patrol is absent from its new location');
  const walkers = createPedestrians(new THREE.Scene(), {
    limit: city.limit, coastX: city.limit, groundHeight: city.groundHeight,
    obstaclesAt: city.nearbyObstacles, trafficAspect: () => 'red', canSpawn: () => true,
    routes: [{ points: [{ x: parked.x - 22, z: parked.z }, { x: parked.x + 22, z: parked.z }], capacity: 1 }],
  });
  const observer = new THREE.Vector3(parked.x, parked.y + 1.7, parked.z + 12);
  let person, previous, waiting = 0, approached = false;
  for (let tick = 0; tick < 500 && waiting < 10; tick += 1) {
    walkers.update(tick * 0.1, 0.1, observer);
    if (!person || !walkers.obstacles.includes(person)) {
      person = walkers.obstacles.find((box) => Math.abs((box.minZ + box.maxZ) / 2 - parked.z) < 0.3);
    }
    if (!person) continue;
    assert.ok(!overlap(patrol.obstacle, person), 'a pedestrian crossed the remotely parked patrol');
    const x = (person.minX + person.maxX) / 2;
    const gap = Math.max(patrol.obstacle.minX - person.maxX, person.minX - patrol.obstacle.maxX);
    if (gap < 2) approached = true;
    waiting = approached && previous !== undefined && Math.abs(x - previous) < 0.001 ? waiting + 1 : 0;
    previous = x;
  }
  assert.ok(approached && waiting >= 10, 'the pedestrian did not approach and wait for the remotely parked patrol');
  for (let tick = 0; tick < 60; tick += 1) city.update(30 + tick * 0.1, 0.1, player, camera.position, camera);
  assert.ok(model.position.distanceTo(parked) < 0.001, 'the parked patrol returned to the automatic route');
  assert.equal(model.getObjectByName('traffic driver').visible, false, 'the driver returned to a parked car');
  assert.equal(car.enter(player).ok, true, 'the player could not return to the parked patrol');
  assert.equal(car.group, model);
  car.park();
});

test('traffic passes a taken patrol parked in its lane and both directions recover', () => {
  const scene = new THREE.Scene(), traffic = createTraffic(scene, [], { limit: 1079, coastX: 450 });
  traffic.setPedestrianObstacles([]);
  const patrol = createBayPatrol(scene, { groundHeight: () => 0, obstaclesAt: () => [], pedestrians: [], registerObstacle: traffic.addObstacle });
  assert.equal(patrol.takeControl(), true);
  patrol.group.position.set(76, 0, -1038.4);
  Object.assign(patrol.obstacle, { minX: 73.7, maxX: 78.3, minZ: -1039.5, maxZ: -1037.3 });
  patrol.releaseControl();
  const follower = traffic.vehicles.find((car) => car.axis === 'x' && car.road === -1035 && car.direction === 1);
  const oncoming = traffic.vehicles.find((car) => car.axis === 'x' && car.road === -1035 && car.direction === -1);
  traffic.vehicles.splice(0, traffic.vehicles.length, follower, oncoming);
  for (const [car, along] of [[follower, 56], [oncoming, 130]]) {
    car.along = along;
    car.fixed = car.road + (car.direction < 0 ? 3.4 : -3.4);
    car.travelSpeed = 0;
    const width = 1.1 * car.size.x, length = 2.3 * car.size.z;
    Object.assign(car.obstacle, { minX: along - length, maxX: along + length, minZ: car.fixed - width, maxZ: car.fixed + width });
  }
  const observer = new THREE.Vector3(10000, 10000, 10000), camera = new THREE.PerspectiveCamera();
  camera.position.copy(observer);
  let passing = false, completed = false, oncomingWaited = false;
  for (let tick = 0; tick < 800; tick += 1) {
    traffic.update(0.05, observer, camera);
    assert.ok(!overlap(follower.obstacle, patrol.obstacle), 'following traffic overlapped the parked patrol');
    assert.ok(!overlap(oncoming.obstacle, patrol.obstacle), 'oncoming traffic overlapped the parked patrol');
    assert.ok(!overlap(follower.obstacle, oncoming.obstacle), 'the two directions overlapped');
    if (follower.bypass) {
      passing = true;
      if (oncoming.travelSpeed === 0) oncomingWaited = true;
    } else if (passing) completed = true;
  }
  assert.ok(passing && completed && oncomingWaited, 'traffic did not safely coordinate the pass');
  assert.ok(follower.along > 112 && oncoming.along < 50, 'both directions did not resume');
});

test('patrol lamps respond to night and braking without changing other car materials', () => {
  const scene = new THREE.Scene(), player = new THREE.Vector3(520, 1.7, -440);
  const patrol = createBayPatrol(scene, { groundHeight: () => 0, obstaclesAt: () => [], pedestrians: [], registerObstacle() {} });
  const lampMaterials = (body) => {
    const lamps = {};
    body.traverse((part) => { if (part.isMesh && part.material.userData.trafficLamp) lamps[part.material.userData.trafficLamp] = part.material; });
    return lamps;
  };
  const lamps = lampMaterials(patrol.group), other = lampMaterials(createTrafficVehicle('sedan').body);
  const otherHead = other.head.emissiveIntensity, otherTail = other.tail.emissiveIntensity;
  for (let tick = 0; tick < 20; tick += 1) patrol.update(0.1, player, player, 1);
  assert.ok(lamps.head.emissiveIntensity > 0 && lamps.tail.emissiveIntensity > 0, 'night lamps did not illuminate');
  const tailWhileMoving = lamps.tail.emissiveIntensity;
  player.set(patrol.group.position.x + 12, 1.7, patrol.group.position.z);
  for (let tick = 0; tick < 150 && patrol.travelSpeed > 0.05; tick += 1) patrol.update(0.1, player, player, 1);
  assert.ok(patrol.travelSpeed <= 0.05 && lamps.tail.emissiveIntensity > tailWhileMoving, 'the patrol did not signal braking');
  assert.equal(patrol.takeControl(), true);
  patrol.braking = true;
  patrol.update(0.05, player, player, 1);
  assert.ok(lamps.tail.emissiveIntensity > tailWhileMoving, 'player braking did not illuminate the patrol brake lamps');
  patrol.releaseControl(); patrol.update(0.05, player, player, 1);
  assert.equal(lamps.head.emissiveIntensity, 0);
  assert.equal(lamps.tail.emissiveIntensity, 0);
  assert.equal(other.head.emissiveIntensity, otherHead);
  assert.equal(other.tail.emissiveIntensity, otherTail);
});
