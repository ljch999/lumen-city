import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PLAYER_RADIUS, isWalkable } from '../src/city/navigation.js';
import { createSpatialIndex, createLayerSpatialIndex } from '../src/city/spatial.js';
import { createFlightBuildingSweep } from '../src/city/flight-building-collision.js';

const wall = { minX: 0, maxX: 0.04, minZ: -30, maxZ: 30, kind: 'building', flightMaxY: 5, flightSweep: true };
const roof = { minX: -4, maxX: 4, minZ: -4, maxZ: 4, minY: 4, maxY: 4.2, cameraMinY: 4, cameraMaxY: 4.2, flightMaxY: 4.2, kind: 'building', flightSweep: true };
function move(start, target, boxes = [], layers = [], train) {
  const position = new THREE.Vector3(...start);
  const city = { nearbyObstacles: createSpatialIndex(boxes), nearbyLayerObstacles: createLayerSpatialIndex(layers) };
  createFlightBuildingSweep(city, train)(position, new THREE.Vector3(...target));
  return position;
}

test('fast flight stops at thin walls but can slide along them or fly above them', () => {
  const straight = move([-100,2,0], [100,2,0], [wall]);
  assert.ok(straight.x <= -PLAYER_RADIUS && straight.x > -PLAYER_RADIUS - 0.02);
  const slide = move([-3,2,-5], [7,2,5], [wall]);
  assert.ok(slide.x <= -PLAYER_RADIUS && slide.z > 4.9, `sliding stopped at ${slide.toArray()}`);
  const above = move([-5,7,0], [5,7,0], [wall]);
  assert.ok(Math.abs(above.x - 5) < 1e-6);
});

test('vertical flight stops on each side of a raised floor without filling the space beside it', () => {
  const down = move([0,8,0], [0,2,0], [], [roof]);
  const up = move([0,2,0], [0,8,0], [], [roof]);
  assert.ok(down.y > 5.9 && down.y < 5.92, `descending stopped at ${down.y}`);
  assert.ok(up.y < 3.8 && up.y > 3.78, `ascending stopped at ${up.y}`);
  const air = move([5,8,0], [5,2,0], [], [roof]);
  assert.equal(air.y, 2);
});

test('flight approaches corners and two perpendicular walls without tunnelling', () => {
  const block = { minX: 0, maxX: 1, minZ: 0, maxZ: 1, kind: 'building', flightMaxY: 5, flightSweep: true };
  const closeAir = move([-0.3,2,-1], [-0.3,2,-0.2], [block]);
  assert.ok(Math.abs(closeAir.x + 0.3) < 1e-6 && Math.abs(closeAir.z + 0.2) < 1e-6);
  const cross = { minX: -30, maxX: 30, minZ: 0, maxZ: 0.04, kind: 'building', flightMaxY: 5, flightSweep: true };
  const corner = move([-2,2,-2], [5,2,5], [wall, cross]);
  assert.ok(corner.x <= -PLAYER_RADIUS && corner.z <= -PLAYER_RADIUS, `entered the corner at ${corner.toArray()}`);
});

test('flight may leave an existing overlap but cannot move deeper into the nearest face', () => {
  const out = move([-0.1,2,0], [-1,2,0], [wall]);
  const inward = move([-0.1,2,0], [1,2,0], [wall]);
  assert.ok(out.x < -0.9);
  assert.ok(inward.x <= -0.1 + 1e-6);
});

test('unverified colliders are left unchanged and the existing train escape still works without input', () => {
  const unverified = { ...wall, flightSweep: false };
  assert.equal(move([-3,2,0], [3,2,0], [unverified]).x, 3);
  const vehicle = { minX: 0, maxX: 0.04, minZ: -3, maxZ: 3, kind: 'vehicle', flightMaxY: 5 };
  assert.equal(move([-3,2,0], [3,2,0], [vehicle]).x, 3);
  const lift = { ...roof, kind: 'lift-moving', flightSweep: false };
  assert.equal(move([0,8,0], [0,2,0], [], [lift]).y, 2);
  const train = { minX: 0, maxX: 1, minZ: -5, maxZ: 5, minY: 0, maxY: 3, kind: 'vehicle', role: 'train' };
  const escaped = move([0.1,2,0], [0.1,2,0], [], [], train);
  assert.ok(escaped.x <= -0.5 || escaped.x >= 1.5);
});

test('escape from a train beside a solid wall or elevated slab chooses another clear face', () => {
  const train = { minX: 0, maxX: 1, minZ: -5, maxZ: 5, minY: 0, maxY: 3, kind: 'vehicle', role: 'train' };
  const side = { minX: -0.8, maxX: -0.7, minZ: -8, maxZ: 8, kind: 'building', flightMaxY: 5, flightSweep: true };
  for (const target of [[0.1,2,0], [-1,2,0], [1,2,2], [0.1,3,2]]) {
    const escaped = move([0.1,2,0], target, [side], [], train);
    assert.ok(escaped.x >= 1.5, `train pushed the player into the wall at ${escaped.toArray()}`);
  }
  const slab = { ...side, minY: 1.2, maxY: 2.3, cameraMinY: 1.2, cameraMaxY: 2.3, flightMaxY: 2.3 };
  const escaped = move([0.1,2,0], [0.1,2,0], [], [slab], train);
  assert.ok(escaped.x >= 1.5, `train pushed the player into the raised slab at ${escaped.toArray()}`);
  const opposite = { ...side, minX: 1.7, maxX: 1.8 };
  const rightBlocked = move([0.9,2,0], [0.9,2,0], [opposite], [], train);
  assert.ok(rightBlocked.x <= -0.5, `train pushed the player into the opposite wall at ${rightBlocked.toArray()}`);
  const ends = [-1, 1].map((sign) => ({ minX: -2, maxX: 3, minZ: sign < 0 ? -5.8 : 5.7, maxZ: sign < 0 ? -5.7 : 5.8,
    kind: 'building', flightMaxY: 5, flightSweep: true }));
  const surrounding = [side, opposite, ...ends];
  const blocked = move([0.1,2,0], [0.1,2,0], surrounding, [], train);
  assert.ok(isWalkable(blocked.x, blocked.z, surrounding, 100), `train pushed the player into an enclosed wall at ${blocked.toArray()}`);
  assert.ok(blocked.x > -0.7 + PLAYER_RADIUS && blocked.x < 1.7 - PLAYER_RADIUS && Math.abs(blocked.z) < 5.7 - PLAYER_RADIUS,
    `train pushed the player through an enclosed wall at ${blocked.toArray()}`);
});
