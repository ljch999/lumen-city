import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { arterialPose } from '../src/city/arterial-traffic.js';
import { arterialZ, isArterial, roadWidth } from '../src/city/districts.js';
import { createTraffic } from '../src/city/traffic.js';

const overlap = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
const center = (box) => ({ x: (box.minX + box.maxX) / 2, z: (box.minZ + box.maxZ) / 2 });

function fixture(axis, direction, road = 0, waitForGreen = true) {
  const scene = new THREE.Scene(), traffic = createTraffic(scene, [], { limit: 1079, coastX: 450 });
  const pedestrians = [];
  traffic.setPedestrianObstacles(pedestrians);
  const car = traffic.vehicles.find((item) => item.axis === axis && item.direction === direction && item.id % 4 === 3 && (axis !== 'z' || item.road === 0));
  traffic.vehicles.splice(0, traffic.vehicles.length, car);
  if (axis === 'arterial') {
    car.along = road - direction * (road === 405 ? 25 : 40);
    Object.assign(car.obstacle, arterialPose(car.along, direction, car.size).bounds);
  } else {
    car.road = road;
    car.fixed = road + (direction < 0 ? 3.4 : -3.4);
    car.along = arterialZ(road) - direction * 25;
    const width = 1.1 * car.size.x, length = 2.3 * car.size.z;
    Object.assign(car.obstacle, { minX: car.fixed - width, maxX: car.fixed + width, minZ: car.along - length, maxZ: car.along + length });
  }
  car.travelSpeed = 0;
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 3000);
  camera.position.set(5000, 30, 5000);
  camera.lookAt(0, 0, 0);
  const player = { x: 5000, y: 1.7, z: 5000 };
  const step = () => traffic.update(0.05, player, camera);
  if (road === -540 && waitForGreen) {
    car.parked = true;
    while (traffic.aspect('z', road, -540) !== 'green') step();
    car.parked = false;
  }
  return { scene, traffic, pedestrians, car, player, camera, step };
}

for (const road of [-540, 135, 270, 405]) for (const axis of ['arterial', 'z']) for (const direction of [-1, 1]) {
  test(`traffic transfers smoothly at road ${road} from ${axis}, direction ${direction}`, () => {
    const { traffic, car, step } = fixture(axis, direction, road);
    let last = center(car.obstacle), previous = traffic.pose(car).rotation.y, moved = false;
    for (let i = 0; i < 500 && car.axis === axis; i += 1) {
      step();
      const point = center(car.obstacle), model = traffic.pose(car);
      const change = Math.atan2(Math.sin(model.rotation.y - previous), Math.cos(model.rotation.y - previous));
      assert.ok(Math.hypot(point.x - last.x, point.z - last.z) < 0.3, 'vehicle jumped during the maneuver');
      assert.ok(Math.abs(change) < 0.12, 'vehicle heading jumped during the maneuver');
      if (car.interchange) {
        for (const across of [-1, 1]) for (const along of [-1, 1]) {
          const x = point.x + across * 1.1 * car.size.x * Math.cos(model.rotation.y) - along * 2.3 * car.size.z * Math.sin(model.rotation.y);
          const z = point.z - across * 1.1 * car.size.x * Math.sin(model.rotation.y) - along * 2.3 * car.size.z * Math.cos(model.rotation.y);
          const roadX = Math.round(x / 45) * 45, roadZ = Math.round(z / 45) * 45;
          assert.ok(isArterial(x, z) || Math.abs(x - roadX) <= roadWidth(roadX) / 2 || Math.abs(z - roadZ) <= roadWidth(roadZ) / 2, 'a vehicle corner left the road surface');
        }
      }
      moved ||= !!car.interchange;
      last = point;
      previous = model.rotation.y;
    }
    assert.ok(moved, 'vehicle did not start the transfer');
    assert.equal(car.axis, axis === 'z' ? 'arterial' : 'z');
    assert.equal(car.direction, direction);
    assert.ok(car.along >= car.begin && car.along <= car.end, 'the turn ended beyond the road boundary');
    if (car.axis === 'arterial') {
      const pose = arterialPose(car.along, car.direction, car.size);
      assert.ok(Math.hypot(last.x - pose.x, last.z - pose.z) < 1e-8);
    } else {
      assert.equal(car.road, road);
      assert.equal(car.fixed, road + (direction < 0 ? 3.4 : -3.4));
    }
  });
}

test('a transfer crossing the western traffic lights does not start on a red or yellow signal', () => {
  const { traffic, car, step } = fixture('arterial', -1, -540, false);
  assert.notEqual(traffic.aspect('z', -540, -540), 'green');
  for (let i = 0; i < 10; i += 1) {
    step();
    assert.equal(car.interchange, undefined, 'a transfer started against the traffic lights');
  }
});

test('a crossing stays reserved until a transfer vehicle clears, even after the lights change', () => {
  const { traffic, car, step } = fixture('arterial', -1, -540);
  car.parked = true;
  for (let i = 0; i < 270; i += 1) step();
  car.parked = false;
  assert.equal(traffic.aspect('z', -540, -540), 'green');
  const another = createTraffic(new THREE.Scene(), [], { limit: 1079, coastX: 450 });
  const crossing = another.vehicles.find((item) => item.axis === 'x' && item.road === -540 && item.direction === 1);
  crossing.along = -590;
  crossing.fixed = -543.4;
  crossing.travelSpeed = 0;
  const width = 1.1 * crossing.size.x, length = 2.3 * crossing.size.z;
  Object.assign(crossing.obstacle, { minX: crossing.along - length, maxX: crossing.along + length, minZ: crossing.fixed - width, maxZ: crossing.fixed + width });
  traffic.vehicles.push(crossing);
  let started = false, waitedOnGreen = false, completed = false;
  for (let i = 0; i < 1200 && crossing.along < -520; i += 1) {
    step();
    assert.equal(overlap(car.obstacle, crossing.obstacle), false, 'vehicles collided at the signal');
    started ||= Boolean(car.interchange);
    if (started && !car.interchange && car.axis === 'z') completed = true;
    if (car.interchange && traffic.aspect('x', -540, -540) === 'green' && crossing.travelSpeed < 0.01) waitedOnGreen = true;
  }
  assert.ok(started && completed, 'the transferring vehicle did not complete its turn');
  assert.ok(waitedOnGreen, 'the crossing car did not wait for the turning vehicle after the lights changed');
  assert.ok(crossing.along > -520, 'the crossing did not open after the transfer cleared');
});

test('taking over a stopped vehicle releases its signal reservation after the turn', () => {
  const { traffic, pedestrians, car, step } = fixture('arterial', -1, -540);
  for (let i = 0; i < 500 && car.axis === 'arterial'; i += 1) step();
  assert.equal(car.axis, 'z');
  assert.ok(car.interchangeCrossings?.length, 'the junction should remain reserved until the vehicle has cleared');
  const point = { x: car.fixed, z: car.along - 5 };
  pedestrians.push({ minX: point.x - 0.3, maxX: point.x + 0.3, minZ: point.z - 0.3, maxZ: point.z + 0.3, kind: 'pedestrian' });
  for (let i = 0; i < 300 && car.travelSpeed > 0.05; i += 1) step();
  assert.ok(car.interchangeCrossings?.length && car.travelSpeed <= 0.05, 'the vehicle did not stop inside the crossing');
  assert.equal(traffic.takeControl(car), true);
  assert.equal(car.interchangeCrossings, null);
  traffic.releaseControl(car);
  Object.assign(car.obstacle, { minX: 5000, maxX: 5001, minZ: 5000, maxZ: 5001 });
  pedestrians.length = 0;
  const another = createTraffic(new THREE.Scene(), [], { limit: 1079, coastX: 450 });
  const crossing = another.vehicles.find((item) => item.axis === 'x' && item.road === -540 && item.direction === 1);
  crossing.along = -590;
  crossing.fixed = -543.4;
  crossing.travelSpeed = 0;
  const width = 1.1 * crossing.size.x, length = 2.3 * crossing.size.z;
  Object.assign(crossing.obstacle, { minX: crossing.along - length, maxX: crossing.along + length, minZ: crossing.fixed - width, maxZ: crossing.fixed + width });
  traffic.vehicles.push(crossing);
  for (let i = 0; i < 1200 && crossing.along < -520; i += 1) step();
  assert.ok(crossing.along > -520, 'the taken-over vehicle retained the signal reservation');
});

for (const axis of ['arterial', 'z']) for (const direction of [-1, 1]) {
  test(`${axis} ${direction} traffic joins the other road without a position or heading jump`, () => {
    const { traffic, car, step } = fixture(axis, direction);
    let last = center(car.obstacle), previous = traffic.pose(car).rotation.y, moved = false;
    for (let i = 0; i < 500 && car.axis === axis; i += 1) {
      step();
      const point = center(car.obstacle), model = traffic.pose(car);
      const change = Math.atan2(Math.sin(model.rotation.y - previous), Math.cos(model.rotation.y - previous));
      assert.ok(Math.hypot(point.x - last.x, point.z - last.z) < 0.3, 'vehicle jumped during the maneuver');
      assert.ok(Math.abs(change) < 0.12, 'vehicle heading jumped during the maneuver');
      assert.ok(Math.hypot(model.position.x - point.x, model.position.z - point.z) < 1e-8);
      moved ||= !!car.interchange;
      last = point;
      previous = model.rotation.y;
    }
    assert.ok(moved, 'vehicle did not begin a real maneuver');
    assert.equal(car.axis, axis === 'z' ? 'arterial' : 'z');
    assert.equal(car.direction, direction);
    if (car.axis === 'arterial') {
      const pose = arterialPose(car.along, car.direction, car.size);
      assert.ok(Math.hypot(last.x - pose.x, last.z - pose.z) < 1e-8);
    } else assert.equal(car.fixed, direction < 0 ? 3.4 : -3.4);
  });
}

test('joining and leaving the arterial flash the appropriate turn indicator', () => {
  for (const [axis, expected] of [['z', -1], ['arterial', 1]]) {
    const { scene, car, camera, step } = fixture(axis, 1);
    camera.position.set(0, 80, -350);
    camera.lookAt(0, 0, -350);
    let lit = false, dark = false;
    for (let i = 0; i < 300 && car.axis === axis; i += 1) {
      step();
      if (!car.interchange) continue;
      const lamp = scene.children.find((item) => item.userData.trafficLamp === 'indicator' && item.count > 0);
      const signal = lamp.geometry.getAttribute('instanceLamp').getX(0);
      lit ||= signal === expected;
      dark ||= signal === 0;
    }
    assert.ok(lit && dark, `${axis} turn did not flash the proper indicator`);
  }
});

test('a blocked turn reverses only when its route behind is clear and releases the junction', () => {
  const { traffic, pedestrians, car, step } = fixture('arterial', 1);
  for (let i = 0; i < 200 && (!car.interchange || car.interchange.progress < 0.4); i += 1) step();
  assert.ok(car.interchange && car.interchange.progress >= 0.4);
  const boxAt = (progress) => {
    const point = car.interchange.curve.getPointAt(progress);
    return { minX: point.x - 0.3, maxX: point.x + 0.3, minZ: point.z - 0.3, maxZ: point.z + 0.3, kind: 'pedestrian' };
  };
  const rear = boxAt(0.08), front = boxAt(0.8);
  pedestrians.push(rear, front);
  let reversing = false, held = false;
  for (let i = 0; i < 600; i += 1) {
    const before = car.interchange?.progress;
    step();
    assert.equal(overlap(car.obstacle, rear), false);
    assert.equal(overlap(car.obstacle, front), false);
    reversing ||= !!car.interchange?.reversing;
    held ||= !!car.interchange?.reversing && car.interchange.progress === before;
  }
  assert.ok(reversing && held && car.interchange, 'turn did not wait for the blocked retreat');
  pedestrians.splice(0, 1);
  for (let i = 0; i < 800 && car.interchange; i += 1) {
    step();
    assert.equal(overlap(car.obstacle, front), false);
  }
  assert.equal(car.interchange, null);
  assert.equal(car.axis, 'arterial');
  pedestrians.length = 0;
  const before = car.along;
  for (let i = 0; i < 500 && car.along < before + 30; i += 1) step();
  assert.ok(car.along > before + 30, 'vehicle did not resume after releasing the reservation');
});

test('a following vehicle does not occupy the retreat path of a blocked turn', () => {
  const { traffic, pedestrians, car, step } = fixture('arterial', 1);
  const another = createTraffic(new THREE.Scene(), [], { limit: 1079, coastX: 450 });
  const follower = another.vehicles.find((item) => item.axis === 'arterial' && item.direction === 1 && item.id !== car.id);
  follower.along = -70;
  follower.travelSpeed = 0;
  Object.assign(follower.obstacle, arterialPose(follower.along, follower.direction, follower.size).bounds);
  traffic.vehicles.push(follower);
  for (let i = 0; i < 200 && (!car.interchange || car.interchange.progress < 0.4); i += 1) step();
  assert.ok(car.interchange && car.interchange.progress >= 0.4);
  const point = car.interchange.curve.getPointAt(0.8);
  pedestrians.push({ minX: point.x - 0.3, maxX: point.x + 0.3, minZ: point.z - 0.3, maxZ: point.z + 0.3, kind: 'pedestrian' });
  for (let i = 0; i < 900 && car.interchange; i += 1) {
    step();
    assert.equal(overlap(car.obstacle, follower.obstacle), false);
  }
  assert.equal(car.interchange, null, 'a following car blocked the entire retreat');
  pedestrians.length = 0;
  for (let i = 0; i < 900 && follower.along < 30; i += 1) {
    step();
    assert.equal(overlap(car.obstacle, follower.obstacle), false);
  }
  assert.ok(follower.along > 30, 'the following car did not clear the junction');
});

for (const kind of ['player', 'player-vehicle']) test(`a turn yields to a ${kind} and resumes`, () => {
  const { traffic, car, player, step } = fixture('z', 1);
  for (let i = 0; i < 200 && (!car.interchange || car.interchange.progress < 0.2); i += 1) step();
  const point = car.interchange.curve.getPointAt(0.65);
  const blocker = { minX: point.x - 0.3, maxX: point.x + 0.3, minZ: point.z - 0.3, maxZ: point.z + 0.3, kind };
  if (kind === 'player') Object.assign(player, point);
  else traffic.addObstacle(blocker);
  let stopped = false;
  for (let i = 0; i < 200 && !stopped; i += 1) {
    step();
    if (kind === 'player') {
      const x = Math.max(car.obstacle.minX, Math.min(player.x, car.obstacle.maxX));
      const z = Math.max(car.obstacle.minZ, Math.min(player.z, car.obstacle.maxZ));
      assert.ok(Math.hypot(player.x - x, player.z - z) >= 0.8);
    } else assert.equal(overlap(car.obstacle, blocker), false);
    stopped = car.travelSpeed === 0;
  }
  assert.ok(stopped && car.interchange);
  Object.assign(player, { x: 5000, z: 5000 });
  Object.assign(blocker, { minX: 5000, maxX: 5001, minZ: 5000, maxZ: 5001 });
  for (let i = 0; i < 500 && car.interchange; i += 1) step();
  assert.equal(car.axis, 'arterial');
});

test('a stopped car can be taken over during the maneuver without retaining the junction', () => {
  const { traffic, pedestrians, car, step } = fixture('z', 1);
  for (let i = 0; i < 200 && (!car.interchange || car.interchange.progress < 0.2); i += 1) step();
  const point = car.interchange.curve.getPointAt(0.7);
  pedestrians.push({ minX: point.x - 0.3, maxX: point.x + 0.3, minZ: point.z - 0.3, maxZ: point.z + 0.3, kind: 'pedestrian' });
  for (let i = 0; i < 200 && car.travelSpeed > 0; i += 1) step();
  assert.equal(car.travelSpeed, 0);
  const before = center(car.obstacle);
  assert.equal(traffic.takeControl(car), true);
  assert.equal(car.interchange, null);
  assert.equal(car.controlled, true);
  assert.ok(Math.hypot(car.model.position.x - before.x, car.model.position.z - before.z) < 1e-8);
  traffic.releaseControl(car);
  assert.equal(car.parked, true);
  assert.equal(car.controlled, false);
  pedestrians.length = 0;
  Object.assign(car.obstacle, { minX: 5000, maxX: 5001, minZ: 5000, maxZ: 5001 });
  const another = createTraffic(new THREE.Scene(), [], { limit: 1079, coastX: 450 });
  const crossing = another.vehicles.find((item) => item.axis === 'arterial' && item.direction === -1 && item.id % 4 !== 3);
  crossing.along = 80;
  crossing.travelSpeed = 0;
  Object.assign(crossing.obstacle, arterialPose(crossing.along, crossing.direction, crossing.size).bounds);
  traffic.vehicles.push(crossing);
  for (let i = 0; i < 700 && crossing.along > -50; i += 1) step();
  assert.ok(crossing.along < -50, 'a taken-over car retained the junction reservation');
});

test('same-direction vehicles can clear a shallow overlap without contact', () => {
  const { traffic, player, camera } = fixture('arterial', -1);
  const gridTraffic = createTraffic(new THREE.Scene(), [], { limit: 1079, coastX: 450 });
  const grid = gridTraffic.vehicles.find((car) => car.id === 37);
  const arterial = gridTraffic.vehicles.find((car) => car.axis === 'arterial' && car.direction === -1 && car.id % 3 === 2);
  traffic.vehicles.splice(0, traffic.vehicles.length, grid, arterial);
  grid.along = -621.8;
  const width = 1.1 * grid.size.x, length = 2.3 * grid.size.z;
  Object.assign(grid.obstacle, { minX: grid.along - length, maxX: grid.along + length, minZ: grid.fixed - width, maxZ: grid.fixed + width });
  arterial.along = -620.75;
  Object.assign(arterial.obstacle, arterialPose(arterial.along, arterial.direction, arterial.size).bounds);
  grid.travelSpeed = arterial.travelSpeed = 0;
  for (let i = 0; i < 2400 && (grid.along > -650 || arterial.along > -650); i += 1) {
    traffic.update(0.05, player, camera);
    assert.equal(overlap(grid.obstacle, arterial.obstacle), false);
  }
  assert.ok(grid.along < -650 && arterial.along < -650, `traffic stayed side by side: ${grid.along}, ${arterial.along}`);
});
