import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createTraffic } from '../src/city/traffic.js';

const overlap = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;

function fixture() {
  const traffic = createTraffic(new THREE.Scene(), [], { limit: 1079, coastX: 450 });
  traffic.setPedestrianObstacles([]);
  const player = { x: 5000, y: 1.25, z: 5000 }, camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.set(5000, 8, 5000);
  return { traffic, player, step(delta = 0.05) { traffic.update(delta, player, camera); } };
}

function place(car, along) {
  car.along = along; car.travelSpeed = 0;
  const width = 1.1 * car.size.x, length = 2.3 * car.size.z;
  Object.assign(car.obstacle, car.axis === 'x'
    ? { minX: along - length, maxX: along + length, minZ: car.fixed - width, maxZ: car.fixed + width }
    : { minX: car.fixed - width, maxX: car.fixed + width, minZ: along - length, maxZ: along + length });
}

function addPlayerCar(f, car, kind, box) {
  let obstacle;
  if (kind === 'default') {
    obstacle = { ...box, kind: 'player-vehicle' };
    f.traffic.addObstacle(obstacle);
  } else {
    const driven = f.driven || f.traffic.vehicles.find((item) => item !== car);
    driven.controlled = driven.parked = true;
    Object.assign(driven.obstacle, box);
    obstacle = driven.obstacle;
  }
  f.player.x = (obstacle.minX + obstacle.maxX) / 2;
  f.player.z = (obstacle.minZ + obstacle.maxZ) / 2;
  return obstacle;
}

function turning(axis, kind) {
  const f = fixture();
  const car = f.traffic.vehicles.find((item) => item.localTraffic && (axis === 'x'
    ? item.axis === 'x' && item.road === -180 && item.direction === 1
    : item.axis === 'z' && item.road === 225 && item.direction === -1));
  const driven = f.traffic.vehicles.find((item) => item !== car);
  f.driven = driven;
  f.traffic.vehicles.splice(0, f.traffic.vehicles.length, car, ...(kind === 'controlled' ? [driven] : []));
  if (kind === 'controlled') driven.parked = true;
  if (axis === 'x') { car.parked = true; f.step(20); car.parked = false; place(car, 256.99); }
  else place(car, -166.99);
  for (let tick = 0; tick < 500 && !car.turn; tick += 1) f.step();
  assert.ok(car.turn, 'the car did not enter its turn');
  return { ...f, car };
}

function obstacleAt(car, position) {
  const box = car.obstacle, length = 4.54, width = 2.24, gap = 0.5;
  if (car.axis === 'x') {
    if (position === 'behind') return { minX: box.minX - gap - length, maxX: box.minX - gap, minZ: car.fixed - width / 2, maxZ: car.fixed + width / 2 };
    if (position === 'ahead') return { minX: box.maxX + gap, maxX: box.maxX + gap + length, minZ: car.fixed - width / 2, maxZ: car.fixed + width / 2 };
    if (position === 'side') return { minX: box.minX, maxX: box.maxX, minZ: box.maxZ + gap, maxZ: box.maxZ + gap + width };
    return { minX: box.minX - length, maxX: box.minX + 0.1, minZ: car.fixed - width / 2, maxZ: car.fixed + width / 2 };
  }
  if (position === 'behind') return { minX: car.fixed - width / 2, maxX: car.fixed + width / 2, minZ: box.maxZ + gap, maxZ: box.maxZ + gap + length };
  if (position === 'ahead') return { minX: car.fixed - width / 2, maxX: car.fixed + width / 2, minZ: box.minZ - gap - length, maxZ: box.minZ - gap };
  if (position === 'side') return { minX: box.maxX + gap, maxX: box.maxX + gap + width, minZ: box.minZ, maxZ: box.maxZ };
  return { minX: car.fixed - width / 2, maxX: car.fixed + width / 2, minZ: box.maxZ - 0.1, maxZ: box.maxZ + length };
}

for (const kind of ['default', 'controlled']) for (const axis of ['x', 'z']) test(`${kind} player car behind a turning ${axis} vehicle allows it to move safely away`, () => {
  const f = turning(axis, kind), obstacle = addPlayerCar(f, f.car, kind, obstacleAt(f.car, 'behind'));
  const initial = f.car.turn.progress;
  for (let tick = 0; tick < 500 && f.car.turn; tick += 1) {
    f.step();
    assert.ok(!overlap(f.car.obstacle, obstacle), 'the turning car hit the player behind');
  }
  assert.ok(!f.car.turn && f.car.turnCount > 0, `the turn remained stuck at ${initial}`);
});

for (const kind of ['default', 'controlled']) for (const position of ['ahead', 'side', 'overlapping']) test(`a turning car stays blocked by a ${kind} player car ${position}`, () => {
  const f = turning('x', kind), obstacle = addPlayerCar(f, f.car, kind, obstacleAt(f.car, position));
  const initial = f.car.turn.progress;
  assert.equal(overlap(f.car.obstacle, obstacle), position === 'overlapping');
  for (let tick = 0; tick < 40; tick += 1) f.step();
  assert.equal(f.car.turn.progress, initial, 'the turning car moved into a player car');
  if (position !== 'overlapping') assert.ok(!overlap(f.car.obstacle, obstacle));
});

for (const kind of ['default', 'controlled']) test(`a car reversing to pass does not move toward a ${kind} player car behind`, () => {
  const f = fixture();
  const car = f.traffic.vehicles.find((item) => item.axis === 'z' && item.road === 0 && item.direction === 1);
  const parked = f.traffic.vehicles.find((item) => item !== car);
  const driven = f.traffic.vehicles.find((item) => item !== car && item !== parked);
  f.driven = driven;
  f.traffic.vehicles.splice(0, f.traffic.vehicles.length, car, parked, ...(kind === 'controlled' ? [driven] : []));
  place(car, -200); parked.parked = true;
  Object.assign(parked.obstacle, { minX: car.fixed - 1.1, maxX: car.fixed + 1.1, minZ: -182.3, maxZ: -177.7 });
  if (kind === 'controlled') driven.parked = true;
  for (let tick = 0; tick < 50 && !car.bypass; tick += 1) f.step();
  assert.ok(car.bypass && car.bypass.reverse > 0, 'the car did not start a reversing maneuver');
  const box = { minX: car.fixed - 1.12, maxX: car.fixed + 1.12, minZ: car.obstacle.minZ - 5.04, maxZ: car.obstacle.minZ - 0.5 };
  const obstacle = addPlayerCar(f, car, kind, box), before = car.along;
  for (let tick = 0; tick < 40; tick += 1) { f.step(); assert.ok(!overlap(car.obstacle, obstacle)); }
  assert.equal(car.along, before, 'the car reversed toward the nearby player');
  obstacle.minZ -= 8; obstacle.maxZ -= 8; f.player.z -= 8;
  for (let tick = 0; tick < 20; tick += 1) f.step();
  assert.ok(car.along < before, 'the car did not reverse after the player moved away');
});

for (const direction of [-1, 1]) test(`a passing car keeps its full envelope outside a signal in direction ${direction}`, () => {
  function scenario(close) {
    const f = fixture();
    const car = f.traffic.vehicles.find((item) => item.axis === 'z' && item.road === 0 && item.direction === direction);
    const parked = f.traffic.vehicles.find((item) => item !== car);
    f.traffic.vehicles.splice(0, f.traffic.vehicles.length, car, parked);
    const cross = direction > 0 ? -135 : -405;
    const start = direction > 0 ? (close ? -170 : -200) : (close ? -370 : -340);
    const target = start + direction * 20;
    place(car, start); parked.parked = true;
    Object.assign(parked.obstacle, { minX: car.fixed - 1.1, maxX: car.fixed + 1.1, minZ: target - 2.3, maxZ: target + 2.3 });
    return { ...f, car, parked, line: cross - direction * 10.9 };
  }
  const clear = scenario(false);
  let started = false, finished = false;
  for (let tick = 0; tick < 1000 && !finished; tick += 1) {
    clear.step();
    assert.ok(!overlap(clear.car.obstacle, clear.parked.obstacle), 'the bypass crossed the parked vehicle');
    if (clear.car.bypass) {
      started = true;
      assert.ok(direction > 0 ? clear.car.obstacle.maxZ <= clear.line : clear.car.obstacle.minZ >= clear.line,
        'the bypass crossed the signal stop line');
    } else if (started) finished = true;
  }
  assert.ok(started && finished, 'a bypass with room before the signal did not finish');
  const blocked = scenario(true);
  for (let tick = 0; tick < 200; tick += 1) {
    blocked.step();
    assert.ok(!blocked.car.bypass, 'a bypass entered the signal stop-line area');
    assert.ok(!overlap(blocked.car.obstacle, blocked.parked.obstacle));
  }
});
