import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createTraffic } from '../src/city/traffic.js';

function trafficAtJunction() {
  const traffic = createTraffic(new THREE.Scene(), [], { limit: 1079, coastX: 450 });
  const pedestrians = [];
  traffic.setPedestrianObstacles(pedestrians);
  const car = traffic.vehicles.find((item) => item.axis === 'z' && item.road === 0 && item.direction === 1);
  traffic.vehicles.splice(0, traffic.vehicles.length, car);
  car.id = 0;
  const player = { x: 5000, y: 1.7, z: 5000 };
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 100);
  camera.position.set(0, 40, 0);
  camera.lookAt(0, 0, 0);
  function positionCar(along) {
    car.along = along;
    car.travelSpeed = car.speed;
    const width = 1.1 * car.size.x, length = 2.3 * car.size.z;
    Object.assign(car.obstacle, { minX: car.fixed - width, maxX: car.fixed + width, minZ: along - length, maxZ: along + length });
  }
  const step = (count) => { for (let i = 0; i < count; i += 1) traffic.update(0.05, player, camera); };
  return { traffic, pedestrians, car, positionCar, step };
}

const overlap = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;

test('a vehicle waits for the green signal before turning into the next lane', () => {
  const { traffic, car, positionCar, step } = trafficAtJunction();
  positionCar(-700);
  step(400);
  positionCar(-14);
  step(100);
  assert.notEqual(traffic.aspect('z', 0, 0), 'green');
  assert.ok(car.along <= -13);
  assert.equal(car.turnCount, 0);

  for (let i = 0; i < 800 && car.turnCount === 0; i += 1) step(1);
  assert.equal(car.turnCount, 1);
  assert.equal(car.axis, 'x');
  assert.equal(car.direction, -1);
  assert.equal(car.fixed, 3.4);
});

for (const order of ['bus-first', 'turner-first']) test(`a long bus and an opposing turn clear the junction when ${order}`, () => {
  const traffic = createTraffic(new THREE.Scene(), [], { limit: 1079, coastX: 450 });
  traffic.setPedestrianObstacles([]);
  const bus = traffic.vehicles.find((car) => car.id === 12), turner = traffic.vehicles.find((car) => car.id === 80);
  traffic.vehicles.splice(0, traffic.vehicles.length, ...(order === 'bus-first' ? [bus, turner] : [turner, bus]));
  bus.parked = turner.parked = true;
  const player = { x: 5000, y: 1.7, z: 5000 }, camera = new THREE.PerspectiveCamera(70, 1, 0.1, 3000);
  camera.position.set(5000, 10, 5000);
  for (let i = 0; i < 120; i += 1) traffic.update(0.05, player, camera);
  Object.assign(bus, { parked: false, role: 'bus', axis: 'z', road: 135, direction: -1, fixed: 138.4, along: -389.39, speed: 6.5, travelSpeed: 0, size: { x: 1.55 / 1.1, y: 1, z: 5.65 / 2.3 } });
  Object.assign(bus.obstacle, { minX: 136.85, maxX: 139.95, minZ: bus.along - 5.65, maxZ: bus.along + 5.65 });
  Object.assign(turner, { parked: false, axis: 'z', road: 135, direction: 1, fixed: 131.6, along: -418.01, speed: 5.5, travelSpeed: 0, turnCount: 2 });
  const width = 1.1 * turner.size.x, length = 2.3 * turner.size.z;
  Object.assign(turner.obstacle, { minX: turner.fixed - width, maxX: turner.fixed + width, minZ: turner.along - length, maxZ: turner.along + length });
  let first, busCleared = false, turnerCleared = false;
  for (let i = 0; i < 600 && !(busCleared && turnerCleared); i += 1) {
    traffic.update(0.05, player, camera);
    if (!first && (bus.along < -389.4 || turner.plan || turner.turn)) first = { busZ: bus.along, reserved: Boolean(turner.plan || turner.turn) };
    busCleared ||= bus.axis === 'z' && bus.along < -414;
    turnerCleared ||= turner.axis === 'x' && turner.along > 146;
    assert.equal(overlap(bus.obstacle, turner.obstacle), false, 'the bus and turning car collided');
  }
  assert.ok(busCleared && turnerCleared, 'the bus and turning car blocked one another');
  if (order === 'bus-first') assert.ok(first.busZ < -389.4 && !first.reserved, 'a turn cut off the committed bus');
  else assert.ok(first.busZ > -389.4 && first.reserved, 'the bus entered a reserved turn');
});

test('a red-light bus stays clear of the crosswalk while cross traffic turns', () => {
  const traffic = createTraffic(new THREE.Scene(), [], { limit: 1079, coastX: 450 });
  traffic.setPedestrianObstacles([]);
  const bus = traffic.vehicles.find((car) => car.id === 12), turner = traffic.vehicles.find((car) => car.id === 80);
  traffic.vehicles.splice(0, traffic.vehicles.length, bus, turner);
  Object.assign(bus, { role: 'bus', axis: 'z', road: 135, direction: -1, fixed: 138.4, along: -389.39, speed: 6.5, travelSpeed: 0, size: { x: 1.55 / 1.1, y: 1, z: 5.65 / 2.3 } });
  Object.assign(bus.obstacle, { minX: 136.85, maxX: 139.95, minZ: bus.along - 5.65, maxZ: bus.along + 5.65 });
  Object.assign(turner, { axis: 'x', road: -405, direction: 1, fixed: -408.4, along: 121.98, speed: 5.5, travelSpeed: 0, turnCount: 0 });
  const width = 1.1 * turner.size.x, length = 2.3 * turner.size.z;
  Object.assign(turner.obstacle, { minX: turner.along - length, maxX: turner.along + length, minZ: turner.fixed - width, maxZ: turner.fixed + width });
  const player = { x: 5000, y: 1.7, z: 5000 }, camera = new THREE.PerspectiveCamera(70, 1, 0.1, 3000);
  camera.position.set(5000, 10, 5000);
  let turned = false, minimumClearance = Infinity;
  for (let i = 0; i < 300; i += 1) {
    traffic.update(0.05, player, camera);
    turned ||= turner.turnCount > 0;
    if (traffic.aspect('z', 135, -405) !== 'green' && bus.along > -389.4) minimumClearance = Math.min(minimumClearance, bus.obstacle.minZ - (-395.4));
    assert.equal(overlap(bus.obstacle, turner.obstacle), false, 'the red-light bus and turning car collided');
  }
  assert.ok(turned, 'the waiting bus blocked cross traffic');
  assert.ok(minimumClearance >= 0.34, 'the bus stopped on the crosswalk');
  assert.ok(bus.along < -405, 'the bus did not continue after the signal changed');
});

for (const kind of ['pedestrian', 'player-vehicle']) {
  test(`a turning vehicle yields to a ${kind} and resumes after it moves`, () => {
    const { traffic, pedestrians, car, positionCar, step } = trafficAtJunction();
    positionCar(-14);
    for (let i = 0; i < 100 && !car.turn; i += 1) step(1);
    assert.ok(car.turn);
    const blocker = { minX: -5, maxX: -4.5, minZ: -2.8, maxZ: -2.3, kind };
    if (kind === 'pedestrian') pedestrians.push(blocker);
    else traffic.addObstacle(blocker);
    let stopped = false;
    for (let i = 0; i < 200; i += 1) {
      step(1);
      assert.equal(overlap(car.obstacle, blocker), false);
      stopped ||= car.travelSpeed === 0;
    }
    assert.ok(stopped);
    assert.equal(car.turnCount, 0);
    if (kind === 'pedestrian') pedestrians.length = 0;
    else Object.assign(blocker, { minX: 5000, maxX: 5001, minZ: 5000, maxZ: 5001 });
    for (let i = 0; i < 200 && car.turnCount === 0; i += 1) step(1);
    assert.equal(car.turnCount, 1);
    assert.equal(car.axis, 'x');
    assert.equal(car.direction, -1);
  });
}

test('traffic can wrap outside the rendered distance even when the distant road is in the camera frustum', () => {
  const scene = new THREE.Scene(), traffic = createTraffic(scene, [], { limit: 1079, coastX: 450 });
  traffic.setPedestrianObstacles([]);
  const car = traffic.vehicles.find((item) => item.axis === 'z' && item.road === 0 && item.direction === -1);
  traffic.vehicles.splice(0, traffic.vehicles.length, car);
  car.along = car.begin + 0.05;
  car.travelSpeed = car.speed;
  const width = 1.1 * car.size.x, length = 2.3 * car.size.z;
  Object.assign(car.obstacle, { minX: car.fixed - width, maxX: car.fixed + width, minZ: car.along - length, maxZ: car.along + length });
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 3000);
  const player = { x: 0, y: 1.7, z: -615 };
  camera.position.set(0, 4, -615);
  camera.lookAt(0, 2, -700);
  traffic.update(0.05, player, camera);
  assert.ok(car.along > 1000, 'distant but fogged-in boundary prevented traffic from wrapping');
  assert.ok(scene.children.filter((mesh) => mesh.name.includes(' body')).every((mesh) => mesh.count === 0), 'wrapped vehicle was drawn beyond the visibility range');
});

test('traffic never wraps from or into the area around the player', () => {
  const traffic = createTraffic(new THREE.Scene(), [], { limit: 1079, coastX: 450 });
  traffic.setPedestrianObstacles([]);
  const car = traffic.vehicles.find((item) => item.axis === 'z' && item.road === 0 && item.direction === -1);
  traffic.vehicles.splice(0, traffic.vehicles.length, car);
  const width = 1.1 * car.size.x, length = 2.3 * car.size.z;
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 3000);
  for (const z of [car.begin + 20, car.end - 20]) {
    car.along = car.begin + 0.05;
    car.travelSpeed = car.speed;
    Object.assign(car.obstacle, { minX: car.fixed - width, maxX: car.fixed + width, minZ: car.along - length, maxZ: car.along + length });
    const player = { x: 0, y: 1.7, z };
    camera.position.set(0, 4, z);
    camera.lookAt(0, 2, z - 20);
    traffic.update(0.05, player, camera);
    assert.ok(car.along < -1000, 'vehicle wrapped near the player');
  }
});

test('traffic never wraps near the camera, even behind it or when the player is far away', () => {
  const traffic = createTraffic(new THREE.Scene(), [], { limit: 1079, coastX: 450 });
  traffic.setPedestrianObstacles([]);
  const car = traffic.vehicles.find((item) => item.axis === 'z' && item.road === 0 && item.direction === -1);
  traffic.vehicles.splice(0, traffic.vehicles.length, car);
  const width = 1.1 * car.size.x, length = 2.3 * car.size.z;
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 3000), player = { x: 5000, y: 1.7, z: 5000 };
  for (const [z, facing] of [[car.begin + 20, car.begin], [car.begin + 20, car.end], [car.end - 20, car.end], [car.end - 20, car.begin]]) {
    car.along = car.begin + 0.05;
    car.travelSpeed = car.speed;
    Object.assign(car.obstacle, { minX: car.fixed - width, maxX: car.fixed + width, minZ: car.along - length, maxZ: car.along + length });
    camera.position.set(0, 4, z);
    camera.lookAt(0, 2, facing);
    traffic.update(0.05, player, camera);
    assert.ok(car.along < -1000, 'vehicle wrapped close to the camera');
  }
});

test('distant traffic fades gradually before leaving the rendered area', () => {
  const scene = new THREE.Scene(), traffic = createTraffic(scene, [], { limit: 1079, coastX: 450 });
  traffic.setPedestrianObstacles([]);
  const car = traffic.vehicles.find((item) => item.axis === 'z' && item.road === 0 && item.direction === -1);
  traffic.vehicles.splice(0, traffic.vehicles.length, car);
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 3000), player = { x: 0, y: 1.7, z: 0 };
  camera.position.set(0, 4, 0);
  camera.lookAt(0, 2, -100);
  const width = 1.1 * car.size.x, length = 2.3 * car.size.z;
  function fadeAt(z) {
    car.along = z;
    Object.assign(car.obstacle, { minX: car.fixed - width, maxX: car.fixed + width, minZ: z - length, maxZ: z + length });
    traffic.update(0, player, camera);
    const body = scene.children.find((mesh) => mesh.name === 'traffic sedan body' && mesh.count > 0);
    return body ? body.geometry.getAttribute('instanceFade').getX(0) : 0;
  }
  const near = fadeAt(-335), middle = fadeAt(-362), far = fadeAt(-388), hidden = fadeAt(-400);
  assert.ok(near > 0.98 && middle > far && far > hidden && hidden === 0, `unexpected fade values ${near}, ${middle}, ${far}, ${hidden}`);
});

test('visible boundary traffic fades out before wrapping and fades in at a visible destination', () => {
  function setup(cameraZ, targetZ) {
    const scene = new THREE.Scene(), traffic = createTraffic(scene, [], { limit: 1079, coastX: 450 });
    traffic.setPedestrianObstacles([]);
    const car = traffic.vehicles.find((item) => item.axis === 'z' && item.road === 0 && item.direction === -1);
    traffic.vehicles.splice(0, traffic.vehicles.length, car);
    car.along = car.begin + 0.05;
    car.travelSpeed = car.speed;
    const width = 1.1 * car.size.x, length = 2.3 * car.size.z;
    Object.assign(car.obstacle, { minX: car.fixed - width, maxX: car.fixed + width, minZ: car.along - length, maxZ: car.along + length });
    const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 3000), player = { x: 5000, y: 1.7, z: 5000 };
    camera.position.set(0, 4, cameraZ);
    camera.lookAt(0, 2, targetZ);
    return { traffic, car, camera, player };
  }
  const outgoing = setup(-760, -1000);
  let sawFading = false, hiddenBeforeWrap = false;
  for (let i = 0; i < 100 && outgoing.car.along < 0; i += 1) {
    const previous = outgoing.car.wrapOpacity;
    outgoing.traffic.update(0.05, outgoing.player, outgoing.camera);
    if (outgoing.car.along < 0) {
      assert.ok(outgoing.car.wrapOpacity <= previous);
      sawFading ||= outgoing.car.wrapOpacity > 0 && outgoing.car.wrapOpacity < 1;
      hiddenBeforeWrap ||= outgoing.car.wrapOpacity === 0;
    } else assert.equal(previous, 0, 'vehicle wrapped before disappearing');
  }
  assert.ok(sawFading && hiddenBeforeWrap && outgoing.car.along > 1000);

  const incoming = setup(760, 1000);
  incoming.traffic.update(0.05, incoming.player, incoming.camera);
  assert.ok(incoming.car.along > 1000);
  assert.equal(incoming.car.wrapOpacity, 0, 'vehicle appeared at full opacity at the destination');
  for (let i = 0; i < 20; i += 1) incoming.traffic.update(0.05, incoming.player, incoming.camera);
  assert.ok(incoming.car.wrapOpacity > 0 && incoming.car.wrapOpacity < 1, 'vehicle did not fade in gradually');
});

test('traffic cannot wrap into a train, a pedestrian, or a parked car', () => {
  for (const kind of ['train', 'pedestrian', 'parked car']) {
    const traffic = createTraffic(new THREE.Scene(), [], { limit: 1079, coastX: 450 });
    const pedestrians = [];
    traffic.setPedestrianObstacles(pedestrians);
    const car = traffic.vehicles.find((item) => item.axis === 'z' && item.road === 0 && item.direction === -1);
    const parked = traffic.vehicles.find((item) => item !== car);
    traffic.vehicles.splice(0, traffic.vehicles.length, car);
    car.along = car.begin + 0.05;
    car.travelSpeed = car.speed;
    const width = 1.1 * car.size.x, length = 2.3 * car.size.z;
    Object.assign(car.obstacle, { minX: car.fixed - width, maxX: car.fixed + width, minZ: car.along - length, maxZ: car.along + length });
    const blocker = { minX: car.fixed - 1, maxX: car.fixed + 1, minZ: car.end - 1, maxZ: car.end + 1 };
    if (kind === 'train') traffic.addObstacle({ ...blocker, kind: 'vehicle', role: 'train' });
    else if (kind === 'pedestrian') pedestrians.push(blocker);
    else { Object.assign(parked.obstacle, blocker); parked.parked = true; traffic.vehicles.push(parked); }
    const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 3000), player = { x: 5000, y: 1.7, z: 5000 };
    camera.position.set(5000, 4, 5000);
    camera.lookAt(5001, 2, 5000);
    for (let i = 0; i < 80; i += 1) traffic.update(0.05, player, camera);
    assert.ok(car.along < -1000, `vehicle wrapped into a ${kind}`);
  }
});
