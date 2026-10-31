import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createTraffic, crosswalkOccupied, crosswalkPath } from '../src/city/traffic.js';
import { createPedestrians } from '../src/city/pedestrians.js';

const overlap = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
const center = (box) => ({ x: (box.minX + box.maxX) / 2, z: (box.minZ + box.maxZ) / 2 });

function setup(axis = 'x') {
  const scene = new THREE.Scene(), traffic = createTraffic(scene, [], { limit: 1079, coastX: 450 });
  const car = traffic.vehicles.find((item) => item.localTraffic && (axis === 'x'
    ? item.axis === 'x' && item.road === -180 && item.direction === 1
    : item.axis === 'z' && item.road === 180 && item.direction === 1));
  traffic.vehicles.splice(0, traffic.vehicles.length, car);
  const player = new THREE.Vector3(180, 1.7, -112), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.set(180, 6, -112); camera.lookAt(180, 0, -135);
  let first = true, now = 0;
  const pedestrians = createPedestrians(scene, {
    limit: 1079, coastX: 450,
    obstaclesAt: () => traffic.vehicles.map((item) => item.obstacle),
    trafficAspect: (direction, x, z) => traffic.aspect(direction, x, z),
    canSpawn(x, z) {
      if (x < 173.3 || x > 175) return false;
      if (!first) return z > -172.5 && z < -97.5;
      return Math.abs(z + 173.4) < 0.2 || Math.abs(z + 144.6) < 0.2 || z > -153.5 && z < -152.5;
    },
  });
  traffic.setPedestrianObstacles(pedestrians.obstacles);
  function place(along) {
    car.along = along; car.travelSpeed = 0;
    const width = 1.1 * car.size.x, length = 2.3 * car.size.z;
    Object.assign(car.obstacle, car.axis === 'x'
      ? { minX: along - length, maxX: along + length, minZ: car.fixed - width, maxZ: car.fixed + width }
      : { minX: car.fixed - width, maxX: car.fixed + width, minZ: along - length, maxZ: along + length });
  }
  return {
    traffic, pedestrians, car, player, camera, place,
    advanceTraffic(delta) { now += delta; traffic.update(delta, player, camera); },
    step(moveCar = true) {
      now += 0.05;
      if (moveCar) traffic.update(0.05, player, camera);
      pedestrians.update(now, 0.05, player, camera.position);
      first = false;
    },
  };
}

test('a late pedestrian clears the crossing before the green car enters and the car later resumes', () => {
  const f = setup();
  Object.assign(f.car, { road: -135, fixed: -138.4, begin: 135, end: 270 });
  f.place(162);
  f.advanceTraffic(10);
  let pedestrian, started = false, waitedOnGreen = false, finished = false, resumed = false, lastZ = -Infinity;
  for (let frame = 0; frame < 1200; frame += 1) {
    f.step();
    pedestrian ||= f.pedestrians.obstacles[0];
    if (!pedestrian) continue;
    const position = center(pedestrian), crossing = pedestrian.signalCrossing;
    if (crossing && crossing.x === 180 && crossing.z === -135) {
      started = true;
      assert.ok(position.z >= lastZ - 0.001, 'the pedestrian was forced to retreat');
      lastZ = position.z;
      if (f.traffic.aspect('x', 180, -135) === 'green') {
        waitedOnGreen = true;
        assert.ok(f.car.obstacle.maxX < 173.4, 'the green car entered the active crosswalk');
      }
    } else if (started && position.z > -126) finished = true;
    if (finished && f.car.along > 180) resumed = true;
    assert.ok(!overlap(f.car.obstacle, pedestrian), 'the car hit the pedestrian');
  }
  assert.ok(started && waitedOnGreen && finished && resumed, 'the pedestrian or the car did not complete its movement');
});

test('a moving parallel car does not prevent a pedestrian from entering a separate crosswalk', () => {
  const f = setup('z');
  Object.assign(f.car, { direction: -1, fixed: 183.4, speed: 0.3, begin: -180, end: -90 });
  f.place(-128);
  let joined = false, distance = 0, previous = f.car.along;
  for (let frame = 0; frame < 240; frame += 1) {
    f.step();
    distance += Math.abs(f.car.along - previous); previous = f.car.along;
    const person = f.pedestrians.obstacles[0];
    if (person?.signalCrossing && f.car.obstacle.minZ < -125.4 && f.car.obstacle.maxZ > -144.6) joined = true;
    if (person) assert.ok(!overlap(f.car.obstacle, person));
  }
  assert.ok(joined && distance > 1, 'a non-conflicting moving car prevented the pedestrian from starting');
});

test('a conflicting green turn yields to an active crossing while a parallel straight car proceeds', () => {
  function approaching(id) {
    const f = setup('z');
    f.car.id = id; f.place(-149);
    const points = [{ x: 173.65, z: -144.6 }, { x: 174.5, z: -143.5 }, { x: 174.5, z: -126.5 }, { x: 173.65, z: -125.4 }];
    const pedestrian = { minX: 173.4, maxX: 173.9, minZ: -145.1, maxZ: -144.6, kind: 'pedestrian',
      signalCrossing: { x: 180, z: -135, axis: 'x', zebra: 174.5, paths: crosswalkPath(points) } };
    f.traffic.setPedestrianObstacles([pedestrian]);
    return { ...f, pedestrian };
  }
  const turning = approaching(5), straight = approaching(0);
  for (let frame = 0; frame < 160; frame += 1) { turning.advanceTraffic(0.05); straight.advanceTraffic(0.05); }
  assert.equal(turning.traffic.aspect('z', 180, -135), 'green');
  assert.ok(!turning.car.turn && turning.car.along <= -148, 'a conflicting turn entered the active crossing');
  assert.ok(straight.car.axis === 'z' && straight.car.along > -135, 'a parallel straight vehicle was held by a non-conflicting crossing');
  turning.pedestrian.signalCrossing = null;
  Object.assign(turning.pedestrian, { minX: 5000, maxX: 5000.5, minZ: 5000, maxZ: 5000.5 });
  for (let frame = 0; frame < 300 && turning.car.turnCount === 0; frame += 1) turning.advanceTraffic(0.05);
  assert.ok(turning.car.turnCount > 0, 'the turn did not resume after the crossing cleared');
});

for (const kind of ['vehicle', 'player-vehicle']) test(`a pedestrian waits for a ${kind} occupying the target crossing and resumes after it leaves`, () => {
  const f = setup();
  Object.assign(f.car, { road: -135, fixed: -138.4, parked: true });
  f.place(174.5);
  f.car.obstacle.kind = kind;
  f.advanceTraffic(0);
  for (let frame = 0; frame < 220; frame += 1) f.step(false);
  const person = f.pedestrians.obstacles[0];
  assert.ok(person && !person.signalCrossing, 'the pedestrian entered an occupied crossing');
  Object.assign(f.car.obstacle, { minX: 5000, maxX: 5005, minZ: 5000, maxZ: 5005 });
  let started = false;
  for (let frame = 0; frame < 120; frame += 1) { f.step(false); started ||= Boolean(person.signalCrossing); }
  assert.ok(started, 'the pedestrian did not enter after the crossing cleared');
});

for (const kind of ['default', 'controlled']) test(`a pedestrian treats a ${kind} player car inside the junction conservatively`, () => {
  const f = setup('z');
  Object.assign(f.car, { direction: -1, fixed: 183.4, parked: true });
  f.place(-135);
  f.advanceTraffic(0);
  if (kind === 'default') { f.car.obstacle.kind = 'player-vehicle'; delete f.car.obstacle.trafficMovement; }
  else f.car.obstacle.trafficMovement.controlled = true;
  for (let frame = 0; frame < 220; frame += 1) f.step(false);
  const person = f.pedestrians.obstacles[0];
  assert.ok(person && !person.signalCrossing, 'the pedestrian ignored a player-controlled car in the junction');
  Object.assign(f.car.obstacle, { minX: 5000, maxX: 5005, minZ: 5000, maxZ: 5005 });
  let started = false;
  for (let frame = 0; frame < 120; frame += 1) { f.step(false); started ||= Boolean(person.signalCrossing); }
  assert.ok(started, 'the pedestrian did not cross after the player car left');
});

test('a pedestrian waits for the remaining sweep of a committed turn, then enters after it clears', () => {
  const f = setup('z');
  f.car.id = 5;
  f.place(-149);
  for (let tick = 0; tick < 500 && !f.car.turn; tick += 1) f.advanceTraffic(0.05);
  assert.ok(f.car.turn, 'the car did not reserve the turn');
  for (let frame = 0; frame < 220; frame += 1) f.step(false);
  const person = f.pedestrians.obstacles[0];
  assert.ok(person && !person.signalCrossing, 'the pedestrian entered a reserved turn');
  let started = false, cleared = false, startedWhileTurning = false, previous = f.car.turn.progress;
  for (let frame = 0; frame < 500; frame += 1) {
    f.step();
    if (!cleared && f.car.turn) { assert.ok(f.car.turn.progress >= previous, 'the reserved turn reversed'); previous = f.car.turn.progress; }
    else if (!f.car.turn) cleared = true;
    if (person.signalCrossing) { started = true; startedWhileTurning ||= Boolean(f.car.turn); }
    assert.ok(!overlap(f.car.obstacle, person));
    if (started && cleared) break;
  }
  assert.ok(started && cleared, 'the pedestrian did not cross after the turn cleared');
  assert.ok(startedWhileTurning, 'the pedestrian kept waiting after the turn passed the crossing');
});

test('a pedestrian waits for a conflicting turn reserved before the car reaches the junction', () => {
  const f = setup('z');
  f.car.id = 5;
  f.place(-149);
  for (let tick = 0; tick < 500 && !f.car.plan; tick += 1) f.advanceTraffic(0.05);
  assert.ok(f.car.plan && !f.car.turn, 'the car did not reserve a turn before entering');
  assert.ok(f.car.obstacle.maxZ < -144.6, 'the car had already reached the junction');
  for (let frame = 0; frame < 220; frame += 1) f.step(false);
  const person = f.pedestrians.obstacles[0];
  assert.ok(person && !person.signalCrossing, 'the pedestrian started into a reserved turn');
  let started = false, cleared = false;
  for (let frame = 0; frame < 500; frame += 1) {
    f.step();
    started ||= Boolean(person.signalCrossing);
    cleared ||= f.car.turnCount > 0;
    assert.ok(!overlap(f.car.obstacle, person));
    if (started && cleared) break;
  }
  assert.ok(started && cleared, 'the vehicle or pedestrian did not continue after the reservation');
});

test('an unreserved turn candidate does not claim the pedestrian crossing', () => {
  const f = setup('z');
  Object.assign(f.car, { id: 87, road: 180, direction: -1, fixed: 183.4, turnCount: 1, size: { x: 1, y: 1, z: 1 } });
  f.place(-166.9975);
  const sidewalk = { minX: 185.5585739633, maxX: 186.0585739633, minZ: -168.0103, maxZ: -167.5103, kind: 'pedestrian', signalCrossing: null };
  const otherCrossing = { minX: 185.25, maxX: 185.75, minZ: -188.5, maxZ: -188, kind: 'pedestrian',
    signalCrossing: { x: 180, z: -180, axis: 'x', zebra: 185.5, paths: crosswalkPath([{ x: 185.5, z: -185.5 }, { x: 185.5, z: -174.5 }]) } };
  f.traffic.setPedestrianObstacles([sidewalk, otherCrossing]);
  for (let frame = 0; frame < 100 && !f.car.candidate; frame += 1) f.advanceTraffic(0.05);
  assert.ok(f.car.candidate && !f.car.plan && !f.car.turn, 'the blocked turn was not merely a candidate');
  const crossing = { x: 180, z: -180, axis: 'x', paths: crosswalkPath([{ x: 174.5, z: -185.5 }, { x: 174.5, z: -174.5 }]) };
  assert.ok(f.car.candidate.samples.some((box) => crossing.paths.some((path) => overlap(box, path))), 'the candidate did not approach the crossing');
  assert.equal(crosswalkOccupied(crossing, [f.car.obstacle]), false, 'a candidate claimed right of way before it was reserved');
  f.traffic.setPedestrianObstacles([]);
  for (let frame = 0; frame < 100 && !f.car.plan; frame += 1) f.advanceTraffic(0.05);
  assert.ok(f.car.plan, 'the vehicle did not reserve the turn after the obstacle cleared');
  assert.equal(crosswalkOccupied(crossing, [f.car.obstacle]), true, 'a reserved turn did not protect its remaining path');
});

test('a vehicle just outside the junction still blocks the crosswalk approach it occupies', () => {
  const crossing = { x: 180, z: -135, axis: 'x', paths: crosswalkPath([
    { x: 173.65, z: -144.6 }, { x: 174.5, z: -143.5 }, { x: 174.5, z: -126.5 }, { x: 173.65, z: -125.4 },
  ]) };
  const car = { minX: 173.4, maxX: 173.9, minZ: -145.6, maxZ: -144.8, kind: 'vehicle', trafficMovement: { parked: true } };
  assert.ok(crosswalkOccupied(crossing, [car]), 'the occupied approach was ignored because it lay outside the junction');
});

test('a waiting pedestrian on the sidewalk does not hold a green vehicle', () => {
  const f = setup();
  Object.assign(f.car, { road: -135, fixed: -138.4, begin: 135, end: 270 });
  f.place(162);
  f.traffic.setPedestrianObstacles([]);
  f.advanceTraffic(20);
  const waiting = { minX: 173.4, maxX: 173.9, minZ: -154, maxZ: -153.5, kind: 'pedestrian', signalCrossing: null };
  f.traffic.setPedestrianObstacles([waiting]);
  for (let frame = 0; frame < 120; frame += 1) f.advanceTraffic(0.05);
  assert.ok(f.car.along > 180, 'a sidewalk pedestrian stopped the green vehicle');
});

test('a forced turn uses the other safe direction while a sidewalk pedestrian blocks its first choice', () => {
  const f = setup('z');
  Object.assign(f.car, { id: 87, road: 180, direction: -1, fixed: 183.4, turnCount: 1, size: { x: 1, y: 1, z: 1 } });
  f.place(-166.9975);
  const pedestrian = { minX: 185.5585739633, maxX: 186.0585739633, minZ: -168.0103, maxZ: -167.5103, kind: 'pedestrian', signalCrossing: null };
  f.traffic.setPedestrianObstacles([pedestrian]);
  let selectedDirection;
  for (let frame = 0; frame < 100; frame += 1) {
    f.advanceTraffic(0.05);
    const a = f.car.obstacle, b = pedestrian;
    assert.ok(a.minX - 1 >= b.maxX || a.maxX + 1 <= b.minX || a.minZ - 1 >= b.maxZ || a.maxZ + 1 <= b.minZ, 'the car lost its pedestrian safety margin');
    selectedDirection ??= f.car.plan?.direction ?? f.car.turn?.direction;
  }
  assert.equal(selectedDirection, 1, 'the car missed the other clear turn');
});

test('a forced turn waits when the alternate direction has an active crosswalk', () => {
  const f = setup('z');
  Object.assign(f.car, { id: 87, road: 180, direction: -1, fixed: 183.4, turnCount: 1, size: { x: 1, y: 1, z: 1 } });
  f.place(-166.9975);
  const sidewalk = { minX: 185.5585739633, maxX: 186.0585739633, minZ: -168.0103, maxZ: -167.5103, kind: 'pedestrian', signalCrossing: null };
  const crossing = { minX: 185.25, maxX: 185.75, minZ: -188.5, maxZ: -188, kind: 'pedestrian',
    signalCrossing: { x: 180, z: -180, axis: 'x', zebra: 185.5, paths: crosswalkPath([{ x: 185.5, z: -185.5 }, { x: 185.5, z: -174.5 }]) } };
  f.traffic.setPedestrianObstacles([sidewalk, crossing]);
  for (let frame = 0; frame < 100; frame += 1) f.advanceTraffic(0.05);
  assert.ok(!f.car.plan && !f.car.turn && f.car.along > -168, 'the car turned into an active alternate crossing');
  const preferred = f.car.candidate, alternative = preferred?.alternative;
  assert.ok(preferred?.direction === -1 && alternative?.direction === 1, 'both expected turns were not evaluated');
  assert.ok(preferred.samples.some((box) => boxDistance(box, sidewalk) < 1), 'the preferred turn was not blocked by the sidewalk pedestrian');
  assert.ok(alternative.samples.every((box) => boxDistance(box, sidewalk) > 1), 'the alternate turn was blocked by the sidewalk pedestrian');
  assert.ok(!preferred.samples.some((box) => crossing.signalCrossing.paths.some((path) => overlap(box, path))), 'the preferred turn also touched the active crossing');
  assert.ok(alternative.samples.some((box) => crossing.signalCrossing.paths.some((path) => overlap(box, path))), 'the active crossing did not block the alternate turn');
  crossing.signalCrossing = null;
  Object.assign(crossing, { minX: 5000, maxX: 5000.5, minZ: 5000, maxZ: 5000.5 });
  let committed = false;
  for (let frame = 0; frame < 100; frame += 1) { f.advanceTraffic(0.05); committed ||= Boolean(f.car.plan || f.car.turn || f.car.axis === 'x'); }
  assert.ok(committed, 'the alternate turn did not resume after the crossing cleared');
});

function turningNearSidewalk() {
  const f = setup('z');
  Object.assign(f.car, { id: 84, road: 180, direction: 1, fixed: 176.6, turnCount: 1, size: { x: 1, y: 1, z: 1 } });
  f.place(-104);
  for (let frame = 0; frame < 500 && !f.car.turn; frame += 1) f.advanceTraffic(0.05);
  assert.ok(f.car.turn && f.car.turn.direction === 1, 'the vehicle did not enter the expected turn');
  for (let frame = 0; frame < 5000 && f.car.turn.progress < 0.5491; frame += 1) f.advanceTraffic(0.001);
  assert.ok(f.car.turn && f.car.turn.progress >= 0.5491, 'the vehicle did not reach the corner');
  f.car.travelSpeed = 0;
  return f;
}

function boxDistance(a, b) {
  return Math.hypot(Math.max(0, a.minX - b.maxX, b.minX - a.maxX), Math.max(0, a.minZ - b.maxZ, b.minZ - a.maxZ));
}

test('a turn can be planned when its full sweep keeps a diagonal pedestrian more than one meter away', () => {
  const f = setup('z');
  Object.assign(f.car, { id: 84, road: 180, direction: 1, fixed: 176.6, turnCount: 1, size: { x: 1, y: 1, z: 1 } });
  f.place(-104);
  const pedestrian = { minX: 185.9, maxX: 186.4, minZ: -97.0415726294, maxZ: -96.5415726294, kind: 'pedestrian', signalCrossing: null };
  f.traffic.setPedestrianObstacles([pedestrian]);
  for (let frame = 0; frame < 120 && !f.car.plan && !f.car.turn; frame += 1) f.advanceTraffic(0.05);
  const turn = f.car.plan || f.car.turn;
  assert.ok(turn && turn.direction === 1, 'the safe preferred turn was rejected');
  assert.ok(turn.samples.every((box) => boxDistance(box, pedestrian) > 1), 'a planned turn sample was too close to the pedestrian');
  for (let frame = 0; frame < 500 && f.car.turnCount === 1; frame += 1) {
    f.advanceTraffic(0.05);
    assert.ok(boxDistance(f.car.obstacle, pedestrian) >= 1 - 1e-6, 'the car came within one meter of the pedestrian');
  }
  assert.equal(f.car.turnCount, 2, 'the planned turn did not complete');
});

test('a turning car passes a diagonal sidewalk pedestrian while keeping one meter of clearance', () => {
  const f = turningNearSidewalk();
  const pedestrian = { minX: 186.1, maxX: 186.6, minZ: -96.9415726294, maxZ: -96.4415726294, kind: 'pedestrian', signalCrossing: null };
  f.traffic.setPedestrianObstacles([pedestrian]);
  assert.ok(boxDistance(f.car.obstacle, pedestrian) > 1.35 && boxDistance(f.car.obstacle, pedestrian) < 1.4, 'the test did not reach the observed geometry');
  for (let frame = 0; frame < 300 && f.car.turn; frame += 1) {
    f.advanceTraffic(0.05);
    assert.ok(boxDistance(f.car.obstacle, pedestrian) >= 1 - 1e-6, 'the car came within one meter of the pedestrian');
  }
  assert.ok(!f.car.turn, 'the diagonal pedestrian falsely trapped the turning car');
});

test('a turning car still waits within one meter and for an active crossing', () => {
  const f = turningNearSidewalk();
  const pedestrian = { minX: 185.55, maxX: 186.05, minZ: -96.35, maxZ: -95.85, kind: 'pedestrian', signalCrossing: null };
  f.traffic.setPedestrianObstacles([pedestrian]);
  assert.ok(boxDistance(f.car.obstacle, pedestrian) < 1);
  const before = f.car.turn.progress;
  for (let frame = 0; frame < 40; frame += 1) f.advanceTraffic(0.05);
  assert.equal(f.car.turn.progress, before, 'the car approached a pedestrian within one meter');
  Object.assign(pedestrian, { minX: 185.25, maxX: 185.75, minZ: -97.4, maxZ: -96.9,
    signalCrossing: { x: 180, z: -90, axis: 'x', paths: crosswalkPath([{ x: 185.5, z: -95.5 }, { x: 185.5, z: -84.5 }]) } });
  assert.ok(boxDistance(f.car.obstacle, pedestrian) > 1);
  for (let frame = 0; frame < 40; frame += 1) f.advanceTraffic(0.05);
  assert.equal(f.car.turn.progress, before, 'the car ignored an active crosswalk');
  pedestrian.signalCrossing = null;
  Object.assign(pedestrian, { minX: 5000, maxX: 5000.5, minZ: 5000, maxZ: 5000.5 });
  for (let frame = 0; frame < 300 && f.car.turn; frame += 1) f.advanceTraffic(0.05);
  assert.ok(!f.car.turn, 'the car did not resume after the pedestrian cleared');
});
