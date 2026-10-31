import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createTraffic } from '../src/city/traffic.js';
import { movePlayer } from '../src/city/navigation.js';

const gap = (a, b) => Math.hypot(Math.max(a.minX - b.maxX, b.minX - a.maxX, 0), Math.max(a.minZ - b.maxZ, b.minZ - a.maxZ, 0));
function place(car) {
  const w = 1.1 * car.size.x, l = 2.3 * car.size.z;
  Object.assign(car.obstacle, car.axis === 'x'
    ? { minX: car.along - l, maxX: car.along + l, minZ: car.fixed - w, maxZ: car.fixed + w }
    : { minX: car.fixed - w, maxX: car.fixed + w, minZ: car.along - l, maxZ: car.along + l });
}

function reverseFixture() {
  const traffic = createTraffic(new THREE.Scene(), [], { limit: 1079, coastX: 450 });
  const leader = traffic.vehicles.find(car => car.id === 26);
  const cross = traffic.vehicles.find(car => car.id === 25);
  const playerCar = traffic.vehicles.find(car => car.id === 33);
  traffic.vehicles.splice(0, traffic.vehicles.length, leader, cross);
  Object.assign(leader, { axis: 'z', road: 360, direction: 1, fixed: 356.6, along: -1048.2, travelSpeed: 0,
    turn: null, plan: null, candidate: null, wrapPending: false, northLoop: true });
  Object.assign(cross, { parked: true, controlled: false, axis: 'x', road: -1035, direction: 1,
    fixed: -1038.4, along: 300, travelSpeed: 0, turn: null, plan: null, candidate: null, wrapPending: false });
  place(leader); place(cross);
  const pedestrians = [];
  traffic.setPedestrianObstacles(pedestrians);
  const player = new THREE.Vector3(369, 1.7, -1045.5);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.set(372, 6, -1050); camera.lookAt(player);
  let started = false, arrived = false, time = 0;
  function step() {
    traffic.update(0.05, player, camera);
    time += 0.05;
    if (leader.turn) started = true;
    if (started && !arrived) {
      movePlayer(player, 0, Math.min(0.2, -1040.5 - player.z), [leader.obstacle], 1079);
      arrived = player.z >= -1040.50001;
    }
  }
  return { traffic, leader, cross, playerCar, pedestrians, player, step, get time() { return time; }, get arrived() { return arrived; } };
}

function stopForRearPedestrian(f) {
  for (let i = 0; i < 1600 && !f.leader.turn?.reversing; i += 1) f.step();
  assert.ok(f.arrived && f.leader.turn?.reversing, 'player did not trigger the reverse');
  const person = { kind: 'pedestrian', minX: 356.35, maxX: 356.85, minZ: -1051.05, maxZ: -1050.55 };
  assert.ok(gap(f.leader.obstacle, person) >= 1, 'rear pedestrian was placed too close');
  f.pedestrians.push(person);
  let stopped = false, minimum = Infinity;
  for (let i = 0; i < 800; i += 1) {
    f.step();
    minimum = Math.min(minimum, gap(f.leader.obstacle, person));
    if (f.leader.turn?.reversing && f.leader.travelSpeed === 0 && gap(f.leader.obstacle, person) < 1.2) { stopped = true; break; }
  }
  assert.ok(stopped && minimum >= 1 - 1e-6, `reverse did not stop safely for pedestrian: gap=${minimum}`);
  return { person, minimum };
}

test('a pedestrian on the reverse path stops the car and it clears after the pedestrian leaves', () => {
  const f = reverseFixture(), { person, minimum } = stopForRearPedestrian(f);
  const stoppedAt = { x: f.leader.fixed, z: f.leader.along, time: f.time };
  for (let i = 0; i < 200; i += 1) {
    f.step();
    assert.ok(f.leader.turn?.reversing && gap(f.leader.obstacle, person) >= 1 - 1e-6);
  }
  f.pedestrians.length = 0;
  let released = false;
  for (let i = 0; i < 1000 && !released; i += 1) { f.step(); released = !f.leader.turn; }
  assert.ok(released && f.leader.along < -1048, 'the vehicle did not reverse to its stop line');
  console.log('reverse pedestrian', JSON.stringify({ stoppedAt, minimum, releasedAt: f.time, finalAlong: f.leader.along }));
});

test('taking a reversing car releases its reserved junction for cross traffic', () => {
  const f = reverseFixture();
  stopForRearPedestrian(f);
  Object.assign(f.cross, { parked: false, along: 340, speed: 5.5 }); place(f.cross);
  let waited = false;
  for (let i = 0; i < 700; i += 1) {
    f.step();
    assert.ok(gap(f.leader.obstacle, f.cross.obstacle) >= 1 - 1e-6, 'cross traffic overlapped the reversing car');
    waited ||= f.cross.along >= 346 && f.cross.along <= 347.01 && f.cross.travelSpeed === 0;
  }
  assert.ok(waited && f.leader.turn?.reversing, 'cross traffic was not waiting while the junction was reserved');
  assert.equal(f.traffic.takeControl(f.leader), true, 'stopped reversing car could not be taken over');
  assert.equal(f.leader.turn, null);
  assert.equal(f.leader.northLoop, false);
  Object.assign(f.leader.obstacle, { minX: 5000, maxX: 5001, minZ: 5000, maxZ: 5001 });
  f.leader.model.position.set(5000, 0, 5000);
  f.player.set(500, 1.7, -1000);
  f.pedestrians.length = 0;
  let passed = false;
  for (let i = 0; i < 1400 && !passed; i += 1) { f.step(); passed = f.cross.axis === 'x' && f.cross.along > 370; }
  assert.ok(passed, 'cross traffic did not proceed after takeover cleared the reserved junction');
  console.log('reverse takeover', JSON.stringify({ waited, passed, time: f.time, crossAlong: f.cross.along }));
});

test('a bus-sized follower and reversing car wait safely and the reverse resumes when the follower leaves', () => {
  const f = reverseFixture();
  for (let i = 0; i < 1600 && !f.leader.turn?.reversing; i += 1) f.step();
  assert.ok(f.arrived && f.leader.turn?.reversing, 'player did not trigger the reverse');
  Object.assign(f.cross, { role: 'bus', axis: 'z', road: 360, direction: 1, fixed: 356.6, along: -1062,
    size: { x: 1.55 / 1.1, y: 1, z: 5.65 / 2.3 }, speed: 6.5, travelSpeed: 0, parked: false });
  place(f.cross);
  let minimum = Infinity, stoppedAt = null;
  for (let i = 0; i < 2000 && stoppedAt === null; i += 1) {
    f.step();
    const distance = gap(f.leader.obstacle, f.cross.obstacle);
    minimum = Math.min(minimum, distance);
    assert.ok(distance >= 1 - 1e-6, 'the reversing car and bus-sized follower approached within one meter');
    if (f.leader.turn?.reversing && f.leader.travelSpeed === 0 && f.cross.travelSpeed === 0 && distance < 1.2) stoppedAt = f.time;
  }
  assert.notEqual(stoppedAt, null, 'the reverse and bus-sized follower did not stop behind one another');
  for (let i = 0; i < 200; i += 1) {
    f.step();
    assert.ok(f.leader.turn?.reversing && gap(f.leader.obstacle, f.cross.obstacle) >= 1 - 1e-6);
  }
  f.cross.parked = true;
  Object.assign(f.cross.obstacle, { minX: 5000, maxX: 5001, minZ: 5000, maxZ: 5001 });
  let released = false;
  for (let i = 0; i < 1000 && !released; i += 1) { f.step(); released = !f.leader.turn; }
  assert.ok(released && f.leader.along < -1048, 'the car did not reverse after the follower moved');
  console.log('reverse bus-sized follower', JSON.stringify({ stoppedAt, minimum, releasedAt: f.time, busWidth: 3.1, busLength: 11.3 }));
});

test('a player vehicle blocking the exit triggers a safe reverse and releases the junction', () => {
  const f = reverseFixture();
  f.player.set(420, 1.7, -1060);
  for (let i = 0; i < 1000 && !(f.leader.turn?.progress > 0.1); i += 1) f.step();
  assert.ok(f.leader.turn?.progress > 0.1, 'the north turn did not start');
  const endpoint = f.leader.turn.samples.at(-1);
  const blocker = { kind: 'player-vehicle', minX: endpoint.minX, maxX: endpoint.maxX,
    minZ: endpoint.minZ, maxZ: endpoint.maxZ };
  assert.ok(gap(f.leader.obstacle, blocker) >= 1, 'the blocker was placed too close');
  f.traffic.addObstacle(blocker);
  Object.assign(f.cross, { parked: false, along: 340, speed: 5.5 }); place(f.cross);
  let stopped = false, crossWaited = false, reversed = false, cleared = false, advanced = false;
  for (let i = 0; i < 3000 && !advanced; i += 1) {
    f.step();
    assert.ok(gap(f.leader.obstacle, blocker) >= 1 - 1e-6, 'the turning car overlapped the blocker');
    assert.ok(gap(f.leader.obstacle, f.cross.obstacle) >= 1 - 1e-6, 'cross traffic overlapped the turning car');
    assert.ok(gap(f.cross.obstacle, blocker) >= 1 - 1e-6, 'cross traffic overlapped the blocker');
    stopped ||= f.leader.turn && f.leader.travelSpeed === 0;
    crossWaited ||= f.cross.along >= 346 && f.cross.along <= 347.01 && f.cross.travelSpeed === 0;
    reversed ||= Boolean(f.leader.turn?.reversing);
    cleared ||= reversed && !f.leader.turn && f.leader.along < -1048;
    advanced = cleared && f.cross.along > 348;
  }
  assert.ok(stopped && crossWaited && reversed && cleared && advanced,
    'the blocked turn did not reverse and release the junction');
  Object.assign(blocker, { minX: 5000, maxX: 5001, minZ: 5000, maxZ: 5001 });
  let passed = false;
  for (let i = 0; i < 1600 && !passed; i += 1) { f.step(); passed = f.cross.axis === 'x' && f.cross.along > 370; }
  assert.ok(passed, 'cross traffic did not resume after the exit was cleared');
  console.log('reverse player-vehicle exit', JSON.stringify({ stopped, crossWaited, reversed, cleared, advanced, passed, time: f.time }));
});

for (const release of [false, true]) test(`a ${release ? 'released parked' : 'controlled'} traffic vehicle at the exit and a bus-sized follower keep safe gaps during recovery`, () => {
  const f = reverseFixture();
  f.player.set(420, 1.7, -1060);
  for (let i = 0; i < 1000 && !(f.leader.turn?.progress > 0.1); i += 1) f.step();
  assert.ok(f.leader.turn?.progress > 0.1, 'the north turn did not start');
  const endpoint = f.leader.turn.samples.at(-1);
  f.traffic.vehicles.push(f.playerCar);
  f.playerCar.travelSpeed = 0;
  assert.equal(f.traffic.takeControl(f.playerCar), true, 'the stopped traffic car could not be taken over');
  Object.assign(f.playerCar.obstacle, { minX: endpoint.minX, maxX: endpoint.maxX, minZ: endpoint.minZ, maxZ: endpoint.maxZ });
  if (release) f.traffic.releaseControl(f.playerCar);
  assert.equal(f.playerCar.parked, true);
  assert.equal(f.playerCar.controlled, !release);
  assert.equal(f.playerCar.obstacle.kind, 'vehicle');
  assert.ok(gap(f.leader.obstacle, f.playerCar.obstacle) >= 1, 'the controlled car was placed too close');
  Object.assign(f.cross, { role: 'bus', axis: 'z', road: 360, direction: 1, fixed: 356.6, along: -1062,
    size: { x: 1.55 / 1.1, y: 1, z: 5.65 / 2.3 }, speed: 6.5, travelSpeed: 0, parked: false });
  place(f.cross);
  let reversed = false, bothStopped = false, minimum = Infinity;
  for (let i = 0; i < 3000 && !bothStopped; i += 1) {
    f.step();
    const distance = gap(f.leader.obstacle, f.cross.obstacle);
    minimum = Math.min(minimum, distance);
    assert.ok(distance >= 1 - 1e-6, 'the reversing car and bus-sized follower approached within one meter');
    assert.ok(gap(f.leader.obstacle, f.playerCar.obstacle) >= 1 - 1e-6, 'the turning car approached the controlled vehicle');
    reversed ||= Boolean(f.leader.turn?.reversing);
    bothStopped = reversed && f.leader.turn?.reversing && f.leader.travelSpeed === 0 && f.cross.travelSpeed === 0 && distance < 1.2;
  }
  assert.ok(reversed && bothStopped, 'the reverse did not wait for the bus-sized follower');
  for (let i = 0; i < 200; i += 1) {
    f.step();
    assert.ok(f.leader.turn?.reversing && gap(f.leader.obstacle, f.cross.obstacle) >= 1 - 1e-6);
  }
  f.cross.parked = true;
  let cleared = false, completed = false;
  if (release) {
    Object.assign(f.playerCar.obstacle, { minX: 5000, maxX: 5001, minZ: 5000, maxZ: 5001 });
    for (let i = 0; i < 1400 && !completed; i += 1) {
      f.step();
      assert.ok(gap(f.leader.obstacle, f.cross.obstacle) >= 1 - 1e-6, 'the car approached the parked bus while resuming');
      completed = f.leader.axis === 'x' && f.leader.road === -1035 && !f.leader.turn;
    }
    if (!completed) {
      const turn = f.leader.turn, from = Math.floor(turn.progress * (turn.samples.length - 1));
      const blocks = turn.samples.slice(from).map((box) => ({
        x: Math.max(box.minX - f.cross.obstacle.maxX, f.cross.obstacle.minX - box.maxX, 0),
        z: Math.max(box.minZ - f.cross.obstacle.maxZ, f.cross.obstacle.minZ - box.maxZ, 0),
      })).findIndex((distance) => distance.x < 1 && distance.z < 1);
      const box = ({ minX, maxX, minZ, maxZ }) => ({ minX, maxX, minZ, maxZ });
      console.log('parked follower recovery blocked', JSON.stringify({ time: f.time, progress: turn.progress,
        reversing: turn.reversing, speed: f.leader.travelSpeed, leader: box(f.leader.obstacle),
        bus: box(f.cross.obstacle), firstBlockingOffset: blocks, from }));
    }
    assert.ok(completed, 'a parked bus behind prevented forward recovery after the exit cleared');
  } else {
    Object.assign(f.cross.obstacle, { minX: 5000, maxX: 5001, minZ: 5000, maxZ: 5001 });
    for (let i = 0; i < 1000 && !cleared; i += 1) { f.step(); cleared = !f.leader.turn && f.leader.along < -1048; }
    assert.ok(cleared, 'the car did not reverse after the follower moved');
    Object.assign(f.playerCar.obstacle, { minX: 5000, maxX: 5001, minZ: 5000, maxZ: 5001 });
    for (let i = 0; i < 1400 && !completed; i += 1) {
      f.step();
      completed = f.leader.axis === 'x' && f.leader.road === -1035 && !f.leader.turn;
    }
    assert.ok(completed, 'the north turn did not complete after both blockers left');
  }
  console.log('reverse traffic car and bus', JSON.stringify({ release, reversed, bothStopped, minimum, cleared, completed, time: f.time }));
});

test('a player vehicle moving away during a reverse lets the turn finish', () => {
  const f = reverseFixture();
  f.player.set(420, 1.7, -1060);
  for (let i = 0; i < 1000 && !(f.leader.turn?.progress > 0.1); i += 1) f.step();
  assert.ok(f.leader.turn?.progress > 0.1, 'the north turn did not start');
  const endpoint = f.leader.turn.samples.at(-1);
  const blocker = { kind: 'player-vehicle', minX: endpoint.minX, maxX: endpoint.maxX,
    minZ: endpoint.minZ, maxZ: endpoint.maxZ };
  f.traffic.addObstacle(blocker);
  for (let i = 0; i < 1800 && !f.leader.turn?.reversing; i += 1) f.step();
  assert.ok(f.leader.turn?.reversing, 'the player vehicle did not trigger reverse');
  const progress = f.leader.turn.progress;
  for (let i = 0; i < 40; i += 1) {
    f.step();
    assert.ok(f.leader.turn?.reversing, 'the reverse stopped while the exit remained blocked');
    assert.ok(gap(f.leader.obstacle, blocker) >= 1 - 1e-6, 'the reversing car approached the player vehicle');
  }
  assert.ok(f.leader.turn.progress < progress, 'the vehicle did not move backward');
  Object.assign(blocker, { minX: 5000, maxX: 5001, minZ: 5000, maxZ: 5001 });
  let completed = false;
  for (let i = 0; i < 1200 && !completed; i += 1) {
    f.step();
    completed = f.leader.axis === 'x' && f.leader.road === -1035 && !f.leader.turn;
  }
  assert.ok(completed, 'the vehicle did not finish after the exit blocker moved');
});
