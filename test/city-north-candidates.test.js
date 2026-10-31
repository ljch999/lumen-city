import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createTraffic } from '../src/city/traffic.js';

function fixture() {
  const traffic = createTraffic(new THREE.Scene(), [], { limit: 1079, coastX: 450 });
  const car = traffic.vehicles.find((item) => item.id === 26);
  traffic.vehicles.splice(0, traffic.vehicles.length, car);
  traffic.setPedestrianObstacles([]);
  const player = new THREE.Vector3(0, 1.7, 0);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.set(0, 6, 0);
  function place(axis, along, fixed) {
    const width = 1.1 * car.size.x, length = 2.3 * car.size.z;
    Object.assign(car, { axis, along, fixed, travelSpeed: 0, turn: null, plan: null, candidate: null,
      northCandidate: null, coastLoop: false, wrapPending: false, turnCount: 0, turnWait: 0 });
    Object.assign(car.obstacle, axis === 'x'
      ? { minX: along - length, maxX: along + length, minZ: fixed - width, maxZ: fixed + width }
      : { minX: fixed - width, maxX: fixed + width, minZ: along - length, maxZ: along + length });
  }
  const step = () => traffic.update(0.05, player, camera);
  return { traffic, car, player, camera, place, step };
}

test('a blocked north return retains its required direction after eight seconds and completes when clear', () => {
  const f = fixture();
  f.place('x', 392, -1038.4);
  Object.assign(f.car, { road: -1035, direction: 1, northLoop: true });
  const detour = { kind: 'player-vehicle', parked: true, minX: 419, maxX: 421, minZ: -1039.4, maxZ: -1037.4 };
  const blocker = { kind: 'prop', minX: 401.4, maxX: 401.8, minZ: -1026, maxZ: -1025.6 };
  f.traffic.addObstacle(detour);
  f.traffic.addObstacle(blocker);
  let waited = false;
  for (let tick = 0; tick < 500; tick += 1) {
    f.step();
    waited ||= f.car.turnWait >= 7.9;
    const plan = f.car.turn || f.car.plan;
    assert.ok(!plan || plan.direction === 1, `north return turned the wrong way: ${plan?.direction}`);
  }
  assert.ok(waited && !f.car.turn && !f.car.plan, 'the required turn was not held by the blocker');
  Object.assign(blocker, { minX: 5000, maxX: 5001, minZ: 5000, maxZ: 5001 });
  let completed = false;
  for (let tick = 0; tick < 1800 && !completed; tick += 1) {
    f.step();
    const plan = f.car.turn || f.car.plan;
    assert.ok(!plan || plan.direction === 1, `north return turned the wrong way: ${plan?.direction}`);
    completed = f.car.axis === 'z' && f.car.road === 405 && f.car.direction === 1 && !f.car.turn;
  }
  assert.ok(completed, 'the required return did not finish after the blocker left');
});

test('a blocked boundary turn does not choose the opposite exit after eight seconds', () => {
  const f = fixture();
  f.place('x', 373, -1075);
  Object.assign(f.car, { road: -1078.4, direction: -1, northLoop: true });
  const detour = { kind: 'player-vehicle', parked: true, minX: 347, maxX: 349, minZ: -1076, maxZ: -1074 };
  const blocker = { kind: 'prop', minX: 356.4, maxX: 356.8, minZ: -1068.9, maxZ: -1068.5 };
  f.traffic.addObstacle(detour);
  f.traffic.addObstacle(blocker);
  let waited = false;
  for (let tick = 0; tick < 500; tick += 1) {
    f.step();
    waited ||= f.car.turnWait >= 7.9;
    const plan = f.car.turn || f.car.plan;
    assert.ok(!plan || plan.direction === 1, `boundary return turned the wrong way: ${plan?.direction}`);
  }
  assert.ok(waited && !f.car.turn && !f.car.plan, 'the boundary turn was not held by the blocker');
  Object.assign(blocker, { minX: 5000, maxX: 5001, minZ: 5000, maxZ: 5001 });
  let completed = false;
  for (let tick = 0; tick < 1800 && !completed; tick += 1) {
    f.step();
    const plan = f.car.turn || f.car.plan;
    assert.ok(!plan || plan.direction === 1, `boundary return turned the wrong way: ${plan?.direction}`);
    completed = f.car.axis === 'z' && f.car.road === 360 && f.car.direction === 1 && !f.car.turn;
  }
  assert.ok(completed, 'the boundary turn did not finish after the blocker left');
});

test('a required return discards a cached turn in the opposite direction', () => {
  const f = fixture();
  f.place('x', 392, -1038.4);
  Object.assign(f.car, { id: 8, road: -1035, direction: 1, northLoop: false });
  const blocker = { kind: 'prop', minX: 408.2, maxX: 408.6, minZ: -1044.6, maxZ: -1044.2 };
  f.traffic.addObstacle(blocker);
  for (let tick = 0; tick < 100 && !f.car.candidate; tick += 1) f.step();
  assert.equal(f.car.candidate?.direction, -1, 'the original turn did not enter the pending state');
  f.car.northLoop = true;
  Object.assign(blocker, { minX: 5000, maxX: 5001, minZ: 5000, maxZ: 5001 });
  let completed = false;
  for (let tick = 0; tick < 1800 && !completed; tick += 1) {
    f.step();
    const plan = f.car.turn || f.car.plan;
    assert.ok(!plan || plan.direction === 1, `the cached turn went the wrong way: ${plan?.direction}`);
    completed = f.car.axis === 'z' && f.car.road === 405 && f.car.direction === 1 && !f.car.turn;
  }
  assert.ok(completed, 'the vehicle did not finish its required return');
});

test('an abandoned boundary return is cleared before the car wraps to the opposite end', () => {
  const f = fixture();
  f.place('z', -1070.3, 408.4);
  Object.assign(f.car, { road: 405, direction: -1, northLoop: false });
  f.player.set(399, 1.7, -1075);
  f.camera.position.set(399, 6, -1075);
  for (let tick = 0; tick < 100 && !f.car.northCandidate; tick += 1) f.step();
  assert.ok(f.car.northCandidate && !f.car.turn, 'the nearby player did not block the planned return');
  f.player.set(0, 1.7, 0);
  f.camera.position.set(0, 6, 0);
  let wrapped = false;
  for (let tick = 0; tick < 1000 && !wrapped; tick += 1) {
    f.step();
    wrapped = f.car.along > 1000;
  }
  assert.ok(wrapped, 'the car did not wrap after the player and camera left');
  assert.deepEqual({ pending: Boolean(f.car.northCandidate), northReturn: f.car.obstacle.trafficMovement.northReturn },
    { pending: false, northReturn: false }, 'the abandoned return survived the wrap');
});
