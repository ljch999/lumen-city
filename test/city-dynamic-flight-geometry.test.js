import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createFlightBuildingSweep } from '../src/city/flight-building-collision.js';
import { flightPathMeetsMovingBox, flightPathMeetsMotion } from '../src/city/dynamic-flight-collision.js';
import { isWalkable } from '../src/city/navigation.js';

test('the actual collision-clipped flight path records each slide in frame time', () => {
  const wall = { minX: 0, maxX: 0.04, minZ: -30, maxZ: 30, kind: 'building', flightMaxY: 5, flightSweep: true };
  const city = { obstacles: [wall], nearbyLayerObstacles: () => [] };
  const position = new THREE.Vector3(-3, 2, -5), path = [];
  createFlightBuildingSweep(city, null)(position, new THREE.Vector3(7, 2, 5), path);
  assert.ok(position.x < -0.34 && position.z > 4.9 && path.length >= 2);
  assert.equal(path[0].t0, 0);
  assert.equal(path.at(-1).t1, 1);
  for (let i = 1; i < path.length; i += 1) {
    assert.ok(Math.abs(path[i].t0 - path[i - 1].t1) < 1e-9);
    assert.deepEqual(path[i].from, path[i - 1].to);
  }
  assert.ok(path.some((segment) => Math.abs(segment.to.x - segment.from.x) < 1e-6 && segment.to.z - segment.from.z > 1));
});

test('relative motion uses matching frame time and preserves rounded cabin corners', () => {
  const path = [{ from: { x: -3, y: 2, z: 0 }, to: { x: 3, y: 2, z: 0 }, t0: 0, t1: 1 }];
  const box = { minX: -0.5, maxX: 0.5, minZ: -0.5, maxZ: 0.5, minY: 4, maxY: 5 };
  assert.equal(flightPathMeetsMovingBox(path, box, { ...box, minY: 2, maxY: 3 }, 0.34), false);
  assert.equal(flightPathMeetsMovingBox(path, box, { ...box, minY: 0, maxY: 1 }, 0.34), true);
  const corner = [{ from: { x: 0.8, y: 4.5, z: 0.8 }, to: { x: 0.8, y: 4.5, z: 0.8 }, t0: 0, t1: 1 }];
  const low = { ...box, minY: 0, maxY: 3 };
  assert.equal(flightPathMeetsMovingBox(corner, low, { ...low, minY: 1, maxY: 4 }, 0.34), false);
});

test('a cabin arriving early remains at the destination for the rest of the frame', () => {
  const path = [{ from: { x: -1.5, y: 4.75, z: 0 }, to: { x: 8.5, y: 4.75, z: 0 }, t0: 0, t1: 1 }];
  const before = { minX: -0.5, maxX: 0.5, minZ: -0.5, maxZ: 0.5, minY: 0, maxY: 3 };
  const after = { ...before, minY: 0.1, maxY: 3.1 };
  assert.equal(flightPathMeetsMovingBox(path, before, after, 0.34), false);
  assert.equal(flightPathMeetsMotion(path, before, after, 0.34, true, 0, 1, 0.1), true);
});

test('a train that stays in its old position still blocks a crossing flyer', () => {
  const train = { minX: 0, maxX: 1, minZ: -3, maxZ: 3, minY: 0, maxY: 3, kind: 'vehicle', role: 'train' };
  const city = { obstacles: [], nearbyLayerObstacles: () => [] };
  const position = new THREE.Vector3(-2, 2, 0), path = [];
  createFlightBuildingSweep(city, train)(position, new THREE.Vector3(2, 2, 0), path);
  assert.ok(position.x <= -0.5, `crossed a stationary train: ${position.toArray()}`);
  assert.ok(path.length && path.at(-1).t1 === 1);
});

test('an embedded flyer enclosed by walls is not pushed through them', () => {
  const cabin = { minX: -1, maxX: 1, minZ: -1, maxZ: 1, minY: 0, maxY: 3, flightMaxY: 3, kind: 'lift-moving' };
  const walls = [
    { minX: -1.5, maxX: -1.4, minZ: -2, maxZ: 2 }, { minX: 1.4, maxX: 1.5, minZ: -2, maxZ: 2 },
    { minX: -2, maxX: 2, minZ: -1.5, maxZ: -1.4 }, { minX: -2, maxX: 2, minZ: 1.4, maxZ: 1.5 },
  ].map((box) => ({ ...box, kind: 'building', flightMaxY: 5, flightSweep: true }));
  const city = { obstacles: walls, nearbyLayerObstacles: () => [], movingFlightObstacles: () => [cabin] };
  const position = new THREE.Vector3(0, 2, 0), path = [];
  createFlightBuildingSweep(city, null)(position, new THREE.Vector3(2, 2, 2), path);
  assert.ok(isWalkable(position.x, position.z, walls, 100), `embedded player crossed a wall: ${position.toArray()}`);
  assert.equal(flightPathMeetsMovingBox(path, cabin, { ...cabin, minY: 0.3, maxY: 3.3 }, 0.34), true);
});
