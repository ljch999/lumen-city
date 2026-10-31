import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createTraffic } from '../src/city/traffic.js';
import { createBusService } from '../src/city/bus-service.js';

const noop = () => {};
const context = new Proxy({}, { get: () => noop, set: () => true });
globalThis.document = { createElement: () => ({ getContext: () => context }) };

function fixture(axis = 'z', direction = 1, vehicleType) {
  const scene = new THREE.Scene(), obstacles = [];
  const traffic = createTraffic(scene, obstacles, { limit: 1079, coastX: 450 });
  traffic.setPedestrianObstacles([]);
  const car = traffic.vehicles.find((item) => item.axis === axis && item.direction === direction &&
    (vehicleType === undefined ? item.road === 0 : item.vehicleType === vehicleType));
  traffic.vehicles.splice(0, traffic.vehicles.length, car);
  car.road = 0; car.fixed = direction < 0 ? 3.4 : -3.4;
  car.id = 0; car.along = -14 * direction; car.travelSpeed = 0;
  const width = 1.1 * car.size.x, length = 2.3 * car.size.z;
  Object.assign(car.obstacle, axis === 'z'
    ? { minX: car.fixed - width, maxX: car.fixed + width, minZ: car.along - length, maxZ: car.along + length }
    : { minX: car.along - length, maxX: car.along + length, minZ: car.fixed - width, maxZ: car.fixed + width });
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 500);
  camera.position.set(0, 80, 0); camera.lookAt(0, 0, 0);
  const player = { x: 900, y: 1.7, z: 900 };
  const update = (delta = 0) => traffic.update(delta, player, camera);
  const lamp = (name) => scene.children.find((item) => item.userData.trafficLamp === name && item.count > 0);
  const level = (name) => lamp(name).geometry.getAttribute('instanceLamp').getX(0);
  return { scene, traffic, car, update, lamp, level };
}

test('traffic headlamps follow daylight and brake lights respond to stopping and control', () => {
  const { traffic, car, update, lamp, level } = fixture();
  car.travelSpeed = 5;
  update();
  assert.equal(level('head'), 0, 'headlamps glow during the day');
  assert.equal(level('tail'), 0, 'a moving car shows a daytime brake light');
  car.travelSpeed = 0;
  update();
  assert.ok(level('tail') > 0, 'a stopped car does not show braking');
  traffic.setNight(1);
  car.travelSpeed = 5;
  update();
  assert.ok(level('head') > 0 && level('tail') > 0, 'head and tail lamps did not turn on at night');
  const runningTail = level('tail');
  assert.equal(lamp('head').geometry.getAttribute('instanceFade').getX(0), lamp('tail').geometry.getAttribute('instanceFade').getX(0), 'light and body fade differ');
  car.travelSpeed = 0;
  assert.equal(traffic.takeControl(car), true);
  update();
  assert.equal(level('tail'), runningTail, 'the taken-over car still shows automatic braking');
  traffic.releaseControl(car);
  update();
  assert.equal(level('head'), 0, 'parked headlamps remained on');
  assert.equal(level('tail'), 0, 'parked tail lamps remained on');
});

for (const [type, name] of [[3, 'SUV'], [4, 'taxi']]) test(`${name} traffic lights respond to day, night, braking, and turn signals`, () => {
  const { traffic, car, update, lamp, level } = fixture('z', 1, type);
  car.travelSpeed = 5; update();
  assert.equal(level('head'), 0);
  assert.equal(level('tail'), 0);
  car.travelSpeed = 0; update();
  assert.ok(level('tail') > 0);
  traffic.setNight(1); car.travelSpeed = 5; update();
  assert.ok(level('head') > 0 && level('tail') > 0);
  for (const name of ['head', 'tail', 'indicator']) {
    const geometry = lamp(name).geometry;
    geometry.computeBoundingBox();
    assert.ok(geometry.boundingBox.min.x < 0 && geometry.boundingBox.max.x > 0, `${name} missing on a side of the vehicle`);
    if (name === 'indicator') assert.ok(geometry.boundingBox.min.z < 0 && geometry.boundingBox.max.z > 0, 'indicators missing at an end');
  }
  car.travelSpeed = 0;
  const start = car.model.position.clone();
  let lit = false, dark = false;
  for (let tick = 0; tick < 300; tick += 1) {
    update(0.05);
    if (!car.plan && !car.turn) continue;
    const signal = level('indicator');
    if (signal === 1) lit = true;
    else if (signal === 0) dark = true;
    else assert.fail('vehicle signalled the wrong direction');
  }
  assert.ok(lit && dark, 'turn indicators did not flash');
  assert.ok(start.distanceTo(car.model.position) > 1, 'traffic vehicle did not move');
});

test('a traffic car flashes only its intended indicator while turning', () => {
  for (const [axis, direction, turnDirection, expected] of [
    ['z', 1, -1, 1], ['z', 1, 1, -1], ['z', -1, -1, -1], ['z', -1, 1, 1],
    ['x', 1, -1, -1], ['x', 1, 1, 1], ['x', -1, -1, 1], ['x', -1, 1, -1],
  ]) {
    const { car, update, level } = fixture(axis, direction);
    car.id = turnDirection < 0 ? 0 : 5;
    if (axis === 'x') { car.parked = true; update(20); car.parked = false; }
    let lit = 0, dark = 0;
    for (let tick = 0; tick < 300; tick += 1) {
      update(0.05);
      if (!car.plan && !car.turn) continue;
      const signal = level('indicator');
      if (signal === expected) lit += 1;
      else if (signal === 0) dark += 1;
      else assert.fail(`${axis} car signalled the wrong direction`);
    }
    assert.ok(lit > 0 && dark > 0, `${axis} turn indicator did not flash`);
  }
});

test('each bus has independent day, night and brake lamp states', () => {
  const scene = new THREE.Scene(), traffic = createTraffic(scene, [], { limit: 1079, coastX: 450 });
  traffic.setPedestrianObstacles([]);
  const stops = [-472.5, -22.5, 382.5].flatMap((z) => [-1, 1].map((side) => ({ road: 135, side, z, name: 'STOP' })));
  const service = createBusService(scene, { traffic, stops, obstaclesAt: () => [], pedestrians: [], groundHeight: () => 0 });
  const [moving, stopped] = service.buses;
  moving.car.travelSpeed = 5; stopped.car.travelSpeed = 0;
  const camera = new THREE.PerspectiveCamera(), player = { x: 5000, y: 1.7, z: 5000 };
  service.update(0, player, camera);
  assert.equal(moving.fade.lamps.head.emissiveIntensity, 0);
  assert.equal(moving.fade.lamps.tail.emissiveIntensity, 0);
  assert.ok(stopped.fade.lamps.tail.emissiveIntensity > 0, 'stopped bus has no brake light');
  traffic.setNight(1);
  service.update(0, player, camera);
  assert.ok(moving.fade.lamps.head.emissiveIntensity > 0 && moving.fade.lamps.tail.emissiveIntensity > 0);
  assert.ok(stopped.fade.lamps.tail.emissiveIntensity > moving.fade.lamps.tail.emissiveIntensity, 'braking bus is indistinguishable from a moving bus');
  assert.notEqual(moving.fade.lamps.tail, stopped.fade.lamps.tail, 'the buses share a brake light material');
});

for (const [type, name] of [[3, 'suv'], [4, 'taxi']]) test(`a bus replacing a ${name} hides its body and all four wheels`, () => {
  const scene = new THREE.Scene(), traffic = createTraffic(scene, [], { limit: 1079, coastX: 450 });
  traffic.setPedestrianObstacles([]);
  for (const car of traffic.vehicles) if (car.axis === 'z' && car.road === 135) car.vehicleType = type;
  const stops = [-472.5, -22.5, 382.5].flatMap((z) => [-1, 1].map((side) => ({ road: 135, side, z, name: 'STOP' })));
  const service = createBusService(scene, { traffic, stops, obstaclesAt: () => [], pedestrians: [], groundHeight: () => 0 });
  traffic.vehicles.splice(0, traffic.vehicles.length, ...service.buses.map((bus) => bus.car));
  for (const { car } of service.buses) {
    car.along = 0;
    Object.assign(car.obstacle, { minX: car.fixed - 1.55, maxX: car.fixed + 1.55, minZ: -5.65, maxZ: 5.65 });
  }
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 500), player = { x: 5000, y: 1.7, z: 5000 };
  camera.position.set(135, 80, 0); camera.lookAt(135, 0, 0);
  traffic.update(0, player, camera);
  const parts = scene.children.filter((mesh) => mesh.visible && (mesh.name === `traffic ${name} body` || mesh.name.startsWith('traffic wheel')));
  assert.ok(parts.some((mesh) => mesh.name === `traffic ${name} body`) && parts.some((mesh) => mesh.name.startsWith('traffic wheel')));
  const matrix = new THREE.Matrix4();
  for (const part of parts) for (let i = 0; i < part.count; i += 1) {
    part.getMatrixAt(i, matrix);
    assert.ok([0, 1, 2, 4, 5, 6, 8, 9, 10].every((index) => Math.abs(matrix.elements[index]) < 1e-6), 'a replaced vehicle part remained visible');
  }
  assert.ok(service.buses.every((bus) => bus.model.group.parent === scene && bus.car.role === 'bus'));
});
