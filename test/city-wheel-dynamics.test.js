import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createDriving } from '../src/city/driving.js';
import { createTraffic } from '../src/city/traffic.js';

function homeCar(ground = () => 0) {
  const scene = new THREE.Scene(), obstacles = [];
  const city = { hour: 12, limit: 1000, obstacles, pedestrianObstacles: [], traffic: { vehicles: [] },
    nearbyObstacles: () => obstacles, addDynamicObstacle(box) { obstacles.push(box); } };
  const car = createDriving(scene, city, ground);
  assert.equal(car.enter({ x: 4, y: 1.7, z: 35 }).ok, true);
  return car;
}

function axleDirection(wheel) {
  return new THREE.Vector3(1, 0, 0).applyQuaternion(wheel.quaternion);
}

test('front tires stay upright and follow their turning circles while rolling in either direction', () => {
  for (const [throttle, steering, frames, wetness] of [[1, 1, 60, 0], [1, -1, 160, 0], [-1, 1, 60, 0], [1, 1, 60, 1]]) {
    const car = homeCar();
    for (let i = 0; i < frames; i += 1) car.update(0.025, throttle, steering, false, false, wetness);
    const before = car.group.position.clone(), heading = car.heading;
    car.update(0.025, throttle, steering, false, false, wetness);
    const distance = car.group.position.distanceTo(before) * Math.sign(car.speed);
    const curvature = (car.heading - heading) / distance;
    for (const side of ['left', 'right']) {
      const front = car.group.getObjectByName(`wheel-front-${side}`);
      const rear = car.group.getObjectByName(`wheel-rear-${side}`);
      const axis = axleDirection(front);
      assert.ok(Math.abs(axis.y) < 1e-6, `front ${side} wheel is tilted by its own rotation`);
      const actual = Math.atan2(-axis.z, axis.x);
      const expected = Math.atan((rear.position.z - front.position.z) * curvature / (1 + front.position.x * curvature));
      assert.ok(Math.abs(actual - expected) < 0.015, `front ${side} wheel points away from its turning circle`);
    }
  }
});

test('each tire rolls with its own movement through a turn and up a slope', () => {
  for (const [ground, throttle] of [[() => 0, 1], [() => 0, -1], [(x, z) => 0.12 * (x - 7) - 0.18 * (z - 35), 1]]) {
    const car = homeCar(ground);
    for (let i = 0; i < 75; i += 1) car.update(0.02, throttle, 0.8, false);
    const wheels = ['wheel-front-left', 'wheel-front-right', 'wheel-rear-left', 'wheel-rear-right'].map((name) => car.group.getObjectByName(name));
    car.group.updateMatrixWorld(true);
    const before = wheels.map((wheel) => ({ position: wheel.getWorldPosition(new THREE.Vector3()), roll: wheel.rotation.x, steer: wheel.rotation.y }));
    const orientation = car.group.quaternion.clone();
    car.update(0.02, throttle, 0.8, false);
    car.group.updateMatrixWorld(true);
    orientation.slerp(car.group.quaternion, 0.5);
    wheels.forEach((wheel, i) => {
      const displacement = wheel.getWorldPosition(new THREE.Vector3()).sub(before[i].position);
      const steer = (before[i].steer + wheel.rotation.y) / 2;
      const direction = new THREE.Vector3(-Math.sin(steer), 0, -Math.cos(steer)).applyQuaternion(orientation);
      const radius = wheel.getObjectByName('tire').geometry.parameters.radiusTop;
      const rollingDistance = -(wheel.rotation.x - before[i].roll) * radius;
      assert.ok(Math.abs(rollingDistance - displacement.dot(direction)) < 0.004, `${wheel.name} slips against its own path`);
    });
  }
});

test('steering a stopped car turns its front tires without rolling them', () => {
  const car = homeCar(), wheel = car.group.getObjectByName('wheel-front-right');
  const start = wheel.rotation.x;
  car.update(0.05, 0, 1, false);
  assert.equal(car.speed, 0);
  assert.equal(wheel.rotation.x, start, 'a stationary wheel rolled');
  assert.ok(Math.atan2(-axleDirection(wheel).z, axleDirection(wheel).x) < -0.1, 'the parked front wheel did not turn right');
});

test('driving steering builds and returns gradually, while an exit stop keeps its heading', () => {
  const car = homeCar();
  for (let i = 0; i < 90; i += 1) car.update(0.05, 1, 0, false);
  const turnRate = (steering, stopping = false) => {
    const previous = car.heading;
    car.update(0.05, 1, steering, false, stopping);
    return (car.heading - previous) / 0.05;
  };
  const first = Math.abs(turnRate(1));
  let settled = first;
  for (let i = 0; i < 8; i += 1) settled = Math.abs(turnRate(1));
  assert.ok(first > 0.1 && first < settled * 0.65, 'steering jumped immediately to its full turning rate');
  const released = Math.abs(turnRate(0));
  assert.ok(released > 0.05 && released < settled, 'steering did not return gradually after release');
  for (let i = 0; i < 20; i += 1) settled = Math.abs(turnRate(0));
  assert.ok(settled < 0.01, 'the car kept turning after the steering centered');
  for (let i = 0; i < 8; i += 1) turnRate(1);
  assert.ok(Math.abs(turnRate(1, true)) < 1e-8, 'the car turned while stopping to exit');
});

test('releasing boost while accelerating reduces speed gradually', () => {
  const car = homeCar();
  for (let i = 0; i < 120; i += 1) car.update(0.05, 1, 0, true);
  const boosted = car.speed;
  assert.ok(boosted > 25, 'the car did not reach boosted speed');
  car.update(0.05, 1, 0, false);
  assert.ok(car.speed > 20 && boosted - car.speed > 0 && boosted - car.speed < 1, 'releasing boost caused an abrupt speed change');
  for (let i = 0; i < 80; i += 1) car.update(0.05, 1, 0, false);
  assert.ok(car.speed > 19 && car.speed <= 20.01, 'the car did not settle at normal speed');
});

test('a controlled traffic car steers while stopped and its wheels roll as it moves', () => {
  const scene = new THREE.Scene(), obstacles = [];
  const traffic = createTraffic(scene, obstacles, { limit: 1079, coastX: 450 });
  traffic.setPedestrianObstacles([]);
  const other = traffic.vehicles.find((car) => car.axis === 'z' && car.road === 0 && car.direction === 1);
  traffic.vehicles.splice(0, traffic.vehicles.length, other);
  obstacles.splice(0, obstacles.length, other.obstacle);
  other.along = 100; other.travelSpeed = 0;
  const width = 1.1 * other.size.x, length = 2.3 * other.size.z;
  Object.assign(other.obstacle, { minX: other.fixed - width, maxX: other.fixed + width, minZ: 100 - length, maxZ: 100 + length });
  other.wheelX = other.fixed; other.wheelZ = 100;
  const city = { hour: 12, limit: 1079, obstacles, pedestrianObstacles: [], traffic,
    nearbyObstacles: () => obstacles, addDynamicObstacle(box) { obstacles.push(box); traffic.addObstacle(box); } };
  const car = createDriving(scene, city, () => 0);
  assert.equal(car.enter({ x: other.fixed + 1.8, y: 1.7, z: 100 }).ok, true);
  const spin = other.wheelSpin;
  car.update(0.05, 0, 1, false);
  assert.ok(other.wheelSteer < -0.1, 'the controlled car could not turn its wheels while stopped');
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 300);
  camera.position.set(other.fixed, 6, 115); camera.lookAt(other.fixed, 0, 100);
  for (let i = 0; i < 30; i += 1) {
    car.update(0.05, 1, 1, false);
    traffic.update(0.05, car.group.position, camera);
  }
  assert.ok(Math.abs(other.wheelSpin - spin) > 0.5, 'the controlled traffic car wheels did not roll');
});
