import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createDriving } from '../src/city/driving.js';
import { createTraffic } from '../src/city/traffic.js';
import { createTrafficVehicle } from '../src/city/traffic-vehicles.js';
import { railCrossingHeight, RAIL_Z, riverCenter } from '../src/city/districts.js';
import { bridgeGroundHeight } from '../src/city/waterways.js';
import { terracedParkingGround } from '../src/city/terraced-parking.js';

const options = { limit: 1079, coastX: 450 };
const observer = { x: 10000, y: 10000, z: 10000 };
function camera() {
  const view = new THREE.PerspectiveCamera(65, 1, 0.1, 300);
  view.position.set(10000, 10000, 10000);
  view.lookAt(11000, 10000, 10000);
  return view;
}
function place(car, along) {
  car.along = along;
  car.fixed = car.road + (car.direction < 0 ? 3.4 : -3.4);
  car.travelSpeed = 0;
  const width = 1.1 * car.size.x, length = 2.3 * car.size.z;
  Object.assign(car.obstacle, car.axis === 'z'
    ? { minX: car.fixed - width, maxX: car.fixed + width, minZ: along - length, maxZ: along + length }
    : { minX: along - length, maxX: along + length, minZ: car.fixed - width, maxZ: car.fixed + width });
}
function overlaps(a, b) {
  return a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
}

for (const [type, name] of ['sedan', 'hatchback', 'service', 'suv', 'taxi'].entries()) test(`${name} wheels follow bridge, rail, and parking slopes when driven straight`, () => {
  const scenarios = [
    { name: 'bridge', x: 3.4, edge: riverCenter(0) - 29.5, slope: 1, ground: (x, z) => bridgeGroundHeight(x, z) ?? 0 },
    { name: 'rail', x: 3.4, edge: RAIL_Z - 5.5, slope: 1, ground: (x, z) => railCrossingHeight(x, z) ?? 0 },
    { name: 'parking', x: 59.5, edge: -194.5, slope: -1, ground: (x, z) => terracedParkingGround(x - 67.5, z + 202.5) ?? 0 },
  ];
  for (const scenario of scenarios) for (const fromSlope of [false, true]) {
    const scene = new THREE.Scene(), obstacles = [], traffic = createTraffic(scene, obstacles, options);
    traffic.setPedestrianObstacles([]);
    const car = traffic.vehicles.find((item) => item.axis === 'z' && item.vehicleType === type && !item.role);
    traffic.vehicles.splice(0, traffic.vehicles.length, car);
    obstacles.splice(0, obstacles.length, car.obstacle);
    const direction = scenario.slope * (fromSlope ? -1 : 1);
    const z = scenario.edge + scenario.slope * (fromSlope ? 2.6 : -2.6), heading = direction > 0 ? Math.PI : 0;
    const pitch = Math.atan2(scenario.ground(scenario.x, z + direction) - scenario.ground(scenario.x, z - direction), 2);
    car.parked = true; car.travelSpeed = 0;
    car.model.position.set(scenario.x, scenario.ground(scenario.x, z), z);
    car.model.rotation.set(pitch, heading, 0, 'YXZ');
    const width = 1.1 * car.size.x, length = 2.3 * car.size.z;
    Object.assign(car.obstacle, { minX: scenario.x - width, maxX: scenario.x + width, minZ: z - length, maxZ: z + length });
    const city = { traffic, obstacles, hour: 12, limit: 1079, pedestrianObstacles: [], nearbyObstacles: () => obstacles,
      addDynamicObstacle(box) { obstacles.push(box); traffic.addObstacle(box); } };
    const driving = createDriving(scene, city, scenario.ground);
    const walker = { x: scenario.x - 1.8, y: scenario.ground(scenario.x - 1.8, z) + 1.7, z };
    assert.equal(driving.enter(walker).ok, true, `${name} could not be taken over at the ${scenario.name}`);
    const wheels = createTrafficVehicle(name).wheels, point = new THREE.Vector3();
    for (let tick = 0; tick < 35; tick += 1) {
      driving.update(0.05, 1, 0, false);
      driving.group.updateMatrixWorld(true);
      for (const wheel of wheels) {
        point.set(wheel.x, 0, wheel.z).applyMatrix4(driving.group.matrixWorld);
        const difference = point.y - scenario.ground(point.x, point.z);
        assert.ok(Math.abs(difference) < 0.015, `${name} ${scenario.name} wheel missed the ground by ${difference} m`);
      }
    }
  }
});

test('the player car stays on the ground when entering the parking ramp', () => {
  const scene = new THREE.Scene(), obstacles = [], traffic = createTraffic(scene, obstacles, options);
  traffic.setPedestrianObstacles([]);
  traffic.vehicles.splice(0, traffic.vehicles.length);
  obstacles.length = 0;
  const ground = (x, z) => terracedParkingGround(x - 67.5, z + 202.5) ?? 0;
  const city = { traffic, obstacles, hour: 12, limit: 1079, pedestrianObstacles: [], nearbyObstacles: () => obstacles,
    addDynamicObstacle(box) { obstacles.push(box); traffic.addObstacle(box); } };
  const driving = createDriving(scene, city, ground), startZ = -191.9;
  driving.group.position.set(59.5, ground(59.5, startZ), startZ);
  Object.assign(driving.obstacle, { minX: 58.38, maxX: 60.62, minZ: startZ - 2.27, maxZ: startZ + 2.27 });
  assert.equal(driving.enter({ x: 57.7, y: ground(57.7, startZ) + 1.7, z: startZ }).ok, true);
  const wheels = [];
  driving.group.traverse((part) => { if (part.isGroup && part.name.startsWith('wheel-')) wheels.push(part); });
  const point = new THREE.Vector3();
  for (let tick = 0; tick < 35; tick += 1) {
    driving.update(0.05, 1, 0, false);
    driving.group.updateMatrixWorld(true);
    for (const wheel of wheels) {
      point.set(wheel.position.x, 0, wheel.position.z).applyMatrix4(driving.group.matrixWorld);
      assert.ok(Math.abs(point.y - ground(point.x, point.z)) < 0.015, 'the player car missed the parking ramp');
    }
  }
});

test('taking over and re-entering a car on a bridge does not make it jump vertically', () => {
  const scene = new THREE.Scene(), obstacles = [], traffic = createTraffic(scene, obstacles, options);
  traffic.setPedestrianObstacles([]);
  const car = traffic.vehicles.find((item) => item.axis === 'z' && item.vehicleType === 3);
  traffic.vehicles.splice(0, traffic.vehicles.length, car);
  obstacles.splice(0, obstacles.length, car.obstacle);
  car.road = 0; car.direction = 1; car.fixed = -3.4; car.along = riverCenter(0) - 29;
  car.travelSpeed = 0;
  const width = 1.1 * car.size.x, length = 2.3 * car.size.z;
  Object.assign(car.obstacle, { minX: car.fixed - width, maxX: car.fixed + width, minZ: car.along - length, maxZ: car.along + length });
  const ground = (x, z) => bridgeGroundHeight(x, z) ?? 0;
  const city = { traffic, obstacles, hour: 12, limit: 1079, pedestrianObstacles: [], nearbyObstacles: () => obstacles,
    addDynamicObstacle(box) { obstacles.push(box); traffic.addObstacle(box); } };
  const driving = createDriving(scene, city, ground), model = traffic.pose(car);
  const walker = () => ({ x: model.position.x - 1.8, y: ground(model.position.x - 1.8, model.position.z) + 1.7, z: model.position.z });
  for (let i = 0; i < 2; i += 1) {
    const before = model.position.y;
    assert.equal(driving.enter(walker()).ok, true);
    assert.equal(model.position.y, before, 'takeover moved the vehicle vertically');
    driving.update(0.05, 1, 0, false);
    assert.ok(Math.abs(model.position.y - before) < 0.01, 'the vehicle jumped when it began moving');
    driving.park();
  }
});

for (const [type, name] of [[0, 'sedan'], [4, 'taxi']]) test(`${name} takeover preserves the same vehicle and parked collision across repeated exits`, () => {
  const scene = new THREE.Scene(), obstacles = [], traffic = createTraffic(scene, obstacles, options);
  traffic.setPedestrianObstacles([]);
  const car = traffic.vehicles.find((item) => item.axis === 'z' && item.vehicleType === type && !item.role);
  traffic.vehicles.splice(0, traffic.vehicles.length, car);
  obstacles.splice(0, obstacles.length, car.obstacle);
  car.road = 0; car.direction = 1;
  place(car, 100);
  const city = { traffic, obstacles, hour: 12, limit: options.limit, pedestrianObstacles: [], nearbyObstacles: () => obstacles,
    addDynamicObstacle(box) { obstacles.push(box); traffic.addObstacle(box); } };
  const driving = createDriving(scene, city, () => 0), home = driving.group, homeBox = driving.obstacle;
  const homePosition = home.position.clone(), model = traffic.pose(car), position = model.position.clone(), collider = car.obstacle;
  const player = { x: car.fixed - 1.8, y: 1.7, z: car.along };
  car.travelSpeed = 2;
  assert.match(driving.enter(player).reason, /停稳/);
  car.travelSpeed = 0;
  assert.equal(driving.enter(player).ok, true);
  assert.equal(driving.group, model);
  assert.equal(driving.obstacle, collider);
  assert.deepEqual(model.position.toArray(), position.toArray());
  assert.deepEqual(home.position.toArray(), homePosition.toArray());
  for (let i = 0; i < 40; i += 1) driving.update(0.05, 1, 0, false);
  assert.ok(model.position.distanceTo(position) > 1);
  for (let i = 0; i < 80 && Math.abs(driving.speed) > 0.05; i += 1) driving.update(0.05, 0, 0, false, true);
  const exit = driving.findExit(), parkedPosition = model.position.clone();
  assert.ok(exit);
  driving.park();
  assert.equal(driving.group, home);
  assert.equal(driving.obstacle, homeBox);
  assert.equal(obstacles.filter((box) => box === collider).length, 1);
  const view = camera();
  for (let i = 0; i < 200; i += 1) traffic.update(0.05, exit, view);
  assert.deepEqual(model.position.toArray(), parkedPosition.toArray());
  for (let i = 0; i < 4; i += 1) {
    assert.equal(driving.enter(exit).ok, true);
    assert.equal(driving.group, model);
    assert.equal(driving.obstacle, collider);
    driving.park();
    assert.equal(obstacles.filter((box) => box === collider).length, 1);
  }
});

for (const [type, name] of [[0, 'sedan'], [4, 'taxi']]) test(`cars safely pass a parked ${name} and let oncoming traffic resume`, () => {
  const traffic = createTraffic(new THREE.Scene(), [], options), view = camera();
  traffic.setPedestrianObstacles([]);
  const parked = traffic.vehicles.find((car) => car.axis === 'x' && car.vehicleType === type && !car.role);
  const follower = traffic.vehicles.find((car) => car !== parked && car.axis === 'x' && car.road === -1035 && car.direction === 1);
  const oncoming = traffic.vehicles.find((car) => car !== parked && car.axis === 'x' && car.road === -1035 && car.direction === -1);
  traffic.vehicles.splice(0, traffic.vehicles.length, parked, follower, oncoming);
  parked.road = -1035; parked.direction = 1;
  place(parked, 76); place(follower, 56); place(oncoming, 130);
  assert.equal(traffic.takeControl(parked), true);
  traffic.releaseControl(parked);
  let passed = false, completed = false, oncomingWaited = false, minimum = Infinity;
  for (let i = 0; i < 800; i += 1) {
    traffic.update(0.05, observer, view);
    minimum = Math.min(minimum, follower.along);
    assert.ok(!overlaps(follower.obstacle, parked.obstacle));
    assert.ok(!overlaps(oncoming.obstacle, parked.obstacle));
    assert.ok(!overlaps(follower.obstacle, oncoming.obstacle));
    if (follower.bypass) {
      passed = true;
      const pass = follower.bypass, heading = pass.heading, c = Math.cos(heading), s = Math.sin(heading);
      for (const x of [-1.1 * follower.size.x, 1.1 * follower.size.x]) for (const z of [-2.3 * follower.size.z, 2.3 * follower.size.z]) {
        assert.ok(Math.abs(follower.fixed - s * x + c * z - follower.road) <= 5 + 1e-6);
      }
      assert.ok(oncoming.along >= pass.high - 1e-6);
      if (oncoming.travelSpeed === 0) oncomingWaited = true;
    } else if (passed) completed = true;
  }
  assert.ok(passed && completed && oncomingWaited);
  assert.ok(minimum < 52);
  assert.ok(follower.along > 112 && oncoming.along < 50);
  assert.equal(parked.along, 76);
});

test('a blocked detour can choose the other turn and leave the junction', () => {
  const traffic = createTraffic(new THREE.Scene(), [], options), view = camera();
  traffic.setPedestrianObstacles([]);
  const car = traffic.vehicles.find((item) => item.axis === 'z' && item.road === 0 && item.direction === 1);
  const parked = traffic.vehicles.find((item) => item !== car);
  traffic.vehicles.splice(0, traffic.vehicles.length, car, parked);
  place(car, -14); car.id = 1;
  parked.parked = true;
  Object.assign(parked.obstacle, { minX: car.fixed - 1, maxX: car.fixed + 1, minZ: 49, maxZ: 51 });
  const blocker = { minX: -11.4, maxX: -10.6, minZ: 3, maxZ: 3.8, kind: 'player-vehicle' };
  traffic.addObstacle(blocker);
  for (let i = 0; i < 1200 && car.turnCount === 0; i += 1) {
    traffic.update(0.05, observer, view);
    assert.ok(!overlaps(car.obstacle, blocker));
  }
  assert.ok(car.turnCount > 0);
  assert.equal(car.axis, 'x');
  assert.equal(car.direction, 1);
});
