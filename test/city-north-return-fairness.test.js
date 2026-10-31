import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createTraffic, crosswalkOccupied, crosswalkPath } from '../src/city/traffic.js';
import { movePlayer } from '../src/city/navigation.js';

const crossing = { x: 360, z: -1035, axis: 'x', paths: crosswalkPath([
  { x: 365.35, z: -1041.6 }, { x: 365.5, z: -1040.5 }, { x: 365.5, z: -1029.5 }, { x: 365.35, z: -1028.4 },
]) };
const gap = (a, b) => Math.hypot(Math.max(a.minX - b.maxX, b.minX - a.maxX, 0), Math.max(a.minZ - b.maxZ, b.minZ - a.maxZ, 0));
const place = (car, x, z) => {
  const width = 1.1 * car.size.x, length = 2.3 * car.size.z;
  Object.assign(car.obstacle, { minX: x - width, maxX: x + width, minZ: z - length, maxZ: z + length });
};

function setup(withRear = false) {
  const traffic = createTraffic(new THREE.Scene(), [], { limit: 1079, coastX: 450 });
  const car = traffic.vehicles.find((item) => item.id === 26);
  const rear = withRear && traffic.vehicles.find((item) => item.id === 25);
  assert.ok(car && (!withRear || rear));
  traffic.vehicles.splice(0, traffic.vehicles.length, ...[car, rear].filter(Boolean));
  Object.assign(car, { axis: 'z', road: 360, direction: 1, fixed: 356.6, along: -1048.2, travelSpeed: 0,
    turn: null, plan: null, candidate: null, wrapPending: false, northLoop: true });
  place(car, car.fixed, car.along);
  if (rear) {
    Object.assign(rear, { parked: true, controlled: true, axis: 'z', road: 360, direction: 1, fixed: 356.6, along: 5000, travelSpeed: 0, turn: null });
    Object.assign(rear.obstacle, { minX: 5000, maxX: 5001, minZ: 5000, maxZ: 5001 });
  }
  const player = new THREE.Vector3(369, 1.7, -1045.5), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.set(372, 6, -1050);
  const pedestrians = [];
  traffic.setPedestrianObstacles(pedestrians);
  let time = 0, turnStarted = false, arrived = false;
  return {
    traffic, car, rear, player, pedestrians,
    step() {
      time += 0.05;
      traffic.update(0.05, player, camera);
      if (car.turn) turnStarted = true;
      if (turnStarted && !arrived) {
        movePlayer(player, 0, Math.min(0.2, -1040.5 - player.z), [car.obstacle], 1079);
        if (player.z >= -1040.50001) arrived = true;
      }
    },
    get time() { return time; },
    get arrived() { return arrived; },
  };
}

test('a blocked north return reverses clear of the crossing and later continues', () => {
  const f = setup();
  const path = [{ x: 365.5, z: -1040.5 }, { x: 365.5, z: -1029.5 }, { x: 366.35, z: -1028.4 }];
  let reverse = false, crossingFree = false, walker = null, finished = false, point = { x: 367.2, z: -1041.6 }, next = 0;
  for (let tick = 0; tick < 2200 && !finished; tick += 1) {
    f.step();
    reverse ||= Boolean(f.car.turn?.reversing);
    if (reverse && f.traffic.aspect('x', 360, -1035) === 'red' && !crosswalkOccupied(crossing, [f.car.obstacle])) crossingFree = true;
    if (crossingFree && !walker) {
      walker = { minX: point.x - 0.25, maxX: point.x + 0.25, minZ: point.z - 0.25, maxZ: point.z + 0.25, kind: 'pedestrian', signalCrossing: crossing };
      f.pedestrians.push(walker);
    }
    if (walker && !finished) {
      const target = path[next], dx = target.x - point.x, dz = target.z - point.z, length = Math.hypot(dx, dz);
      const portion = Math.min(1, 1.1 * 0.05 / length);
      point = { x: point.x + dx * portion, z: point.z + dz * portion };
      if (portion === 1) next += 1;
      Object.assign(walker, { minX: point.x - 0.25, maxX: point.x + 0.25, minZ: point.z - 0.25, maxZ: point.z + 0.25 });
      assert.ok(gap(walker, f.car.obstacle) >= 0.95, 'the reversing car approached the pedestrian');
      if (next === path.length) { finished = true; f.pedestrians.length = 0; }
    }
  }
  assert.ok(f.arrived && reverse && crossingFree && finished, 'the blocked turn did not free the crossing');
  assert.equal(f.player.z, -1040.5, 'the player did not remain at the blocking point');
  for (let tick = 0; tick < 800 && f.player.z > -1045.5; tick += 1) {
    movePlayer(f.player, 0, -0.2, [f.car.obstacle], 1079);
    f.step();
  }
  let resumed = false;
  for (let tick = 0; tick < 1600 && !resumed; tick += 1) {
    f.step();
    resumed = f.car.axis === 'x' && f.car.road === -1035 && !f.car.turn;
  }
  assert.ok(resumed, 'the car did not resume after the player left');
});

test('a blocked north return stops for a vehicle behind and resumes when it leaves', () => {
  const f = setup(true);
  let inserted = false, stoppedAt = null, clearing = false, reversedClear = false;
  for (let tick = 0; tick < 2400; tick += 1) {
    f.step();
    if (!inserted && f.arrived && f.car.turn && f.car.travelSpeed === 0) {
      inserted = true;
      f.rear.along = -1051.5;
      place(f.rear, f.rear.fixed, f.rear.along);
      assert.ok(gap(f.car.obstacle, f.rear.obstacle) >= 1, 'the rear vehicle was placed too close');
    }
    if (inserted && !clearing) {
      const distance = gap(f.car.obstacle, f.rear.obstacle);
      assert.ok(distance >= 1 - 1e-6, 'the car reversed too close to the vehicle behind');
      if (f.car.turn?.reversing && f.car.travelSpeed === 0 && distance < 1.2 && stoppedAt === null) stoppedAt = f.time;
      if (stoppedAt !== null && f.time >= stoppedAt + 10) {
        clearing = true;
        Object.assign(f.rear.obstacle, { minX: 5000, maxX: 5001, minZ: 5000, maxZ: 5001 });
      }
    }
    if (clearing && !f.car.turn && f.car.along < -1048) { reversedClear = true; break; }
  }
  assert.ok(inserted && stoppedAt !== null && clearing && reversedClear, 'the reverse did not wait for and clear the rear vehicle');
});

test('a reversing north return and a moving follower recover when the player leaves', () => {
  const f = setup(true);
  let inserted = false, stoppedAt = null, released = false, leaderFinished = false, followerFinished = false;
  for (let tick = 0; tick < 4200 && !followerFinished; tick += 1) {
    f.step();
    if (!inserted && f.arrived && f.car.turn && f.car.travelSpeed === 0) {
      inserted = true;
      Object.assign(f.rear, { parked: false, controlled: false, travelSpeed: 3, northLoop: true, along: -1060, plan: null, candidate: null, wrapPending: false });
      place(f.rear, f.rear.fixed, f.rear.along);
    }
    if (!inserted) continue;
    const distance = gap(f.car.obstacle, f.rear.obstacle);
    assert.ok(distance >= 1 - 1e-6, 'the cars approached within one meter');
    if (f.car.turn?.reversing && f.car.travelSpeed === 0 && f.rear.travelSpeed === 0 && distance < 1.2 && stoppedAt === null) stoppedAt = f.time;
    if (stoppedAt !== null && f.time >= stoppedAt + 6 && !released) {
      movePlayer(f.player, 0, -0.2, [f.car.obstacle, f.rear.obstacle], 1079);
      released = f.player.z <= -1045.5;
    }
    leaderFinished ||= released && !f.car.turn && f.car.axis === 'x' && f.car.road === -1035;
    followerFinished = leaderFinished && !f.rear.turn && f.rear.axis === 'x' && f.rear.road === -1035;
  }
  assert.ok(inserted && stoppedAt !== null && released && leaderFinished && followerFinished, 'the cars did not recover after the player left');
});

test('cross traffic waits for a reversing turn and proceeds after its junction clears', () => {
  const f = setup(true);
  let inserted = false, waiting = 0, passed = false;
  for (let tick = 0; tick < 2200 && !passed; tick += 1) {
    f.step();
    if (!inserted && f.time >= 25 && f.car.turn) {
      inserted = true;
      Object.assign(f.rear, { id: 24, parked: false, controlled: false, travelSpeed: 3, axis: 'x', road: -1035, fixed: -1038.4,
        along: 340, direction: 1, turnCount: 0, northLoop: false, plan: null, candidate: null, wrapPending: false });
      const width = 1.1 * f.rear.size.x, length = 2.3 * f.rear.size.z;
      Object.assign(f.rear.obstacle, { minX: f.rear.along - length, maxX: f.rear.along + length, minZ: f.rear.fixed - width, maxZ: f.rear.fixed + width });
    }
    if (!inserted) continue;
    assert.ok(gap(f.car.obstacle, f.rear.obstacle) > 1, 'cross traffic approached the reversing vehicle');
    if (f.car.turn?.reversing && f.rear.travelSpeed === 0 && f.rear.axis === 'x' && f.rear.along < 347.01) waiting += 1;
    passed = !f.car.turn && f.rear.axis === 'x' && f.rear.along > 360;
  }
  assert.ok(waiting >= 20 && passed, 'cross traffic did not wait for the junction and continue afterward');
});
