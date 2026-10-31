import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BLOCK_SIZE, insideReserved, isArterial, isRailCorridor, isRiver, roadWidth } from '../src/city/districts.js';
import { createStreetCorners } from '../src/city/street-corners.js';
import { createTraffic } from '../src/city/traffic.js';

const noop = () => {};
const context = new Proxy({}, { get: () => noop, set: () => true });
globalThis.document = { createElement: () => ({ getContext: () => context }) };

function matrices(mesh) {
  const result = [], matrix = new THREE.Matrix4();
  for (let i = 0; i < mesh.count; i += 1) { mesh.getMatrixAt(i, matrix); result.push(matrix.clone()); }
  return result;
}

function closest(items, x, z) {
  return items.reduce((best, item) => Math.hypot(item.elements[12] - x, item.elements[14] - z) < Math.hypot(best.elements[12] - x, best.elements[14] - z) ? item : best);
}

test('stop lines match vehicle stopping and arrows point in the real lane directions', () => {
  const scene = new THREE.Scene();
  createStreetCorners(scene, [], []);
  const lines = matrices(scene.getObjectByName('signal stop lines'));
  const arrows = matrices(scene.getObjectByName('road direction arrows'));
  assert.ok(lines.length > 80 && arrows.length > 80, 'traffic-controlled streets lack markings');
  for (const [x, z, direction] of [[-3.4, -19, [0, 0, 1]], [3.4, 19, [0, 0, -1]], [-19, -3.4, [1, 0, 0]], [19, 3.4, [-1, 0, 0]]]) {
    const arrow = closest(arrows, x, z);
    assert.ok(Math.hypot(arrow.elements[12] - x, arrow.elements[14] - z) < 0.01, 'missing central intersection approach');
    const heading = new THREE.Vector3(0, 0, -1).transformDirection(arrow);
    assert.ok(heading.dot(new THREE.Vector3(...direction)) > 0.999, 'direction arrow points against traffic');
  }
  const traffic = createTraffic(new THREE.Scene(), [], { limit: 1079, coastX: 450 });
  traffic.setPedestrianObstacles([]);
  const car = traffic.vehicles.find((item) => item.axis === 'z' && item.road === 0 && item.direction === 1);
  traffic.vehicles.splice(0, traffic.vehicles.length, car);
  const player = { x: 5000, y: 1.7, z: 5000 }, camera = new THREE.PerspectiveCamera(70, 1, 0.1, 100);
  camera.position.set(0, 40, 0); camera.lookAt(0, 0, 0);
  car.along = -700;
  for (let i = 0; i < 400; i += 1) traffic.update(0.05, player, camera);
  car.along = -14; car.travelSpeed = car.speed;
  const width = 1.1 * car.size.x, length = 2.3 * car.size.z;
  Object.assign(car.obstacle, { minX: car.fixed - width, maxX: car.fixed + width, minZ: car.along - length, maxZ: car.along + length });
  for (let i = 0; i < 60; i += 1) traffic.update(0.05, player, camera);
  assert.notEqual(traffic.aspect('z', 0, 0), 'green');
  const line = closest(lines, car.fixed, -10.9);
  assert.ok(Math.abs(line.elements[14] + 10.9) < 0.01);
  assert.ok(line.elements[12] < 0 && car.obstacle.maxZ <= line.elements[14] && line.elements[14] - car.obstacle.maxZ < 1.5, 'the stopped vehicle does not line up with the painted stop');

  car.role = 'bus';
  car.size = { x: 1.55 / 1.1, y: 1, z: 5.65 / 2.3 };
  car.along = -22; car.travelSpeed = car.speed;
  Object.assign(car.obstacle, { minX: car.fixed - 1.55, maxX: car.fixed + 1.55, minZ: car.along - 5.65, maxZ: car.along + 5.65 });
  for (let i = 0; i < 60; i += 1) traffic.update(0.05, player, camera);
  assert.notEqual(traffic.aspect('z', 0, 0), 'green');
  assert.ok(car.obstacle.maxZ <= line.elements[14], 'the longer bus stops across the crosswalk');
});

test('flush utility covers stay on existing streets and away from special terrain', () => {
  const scene = new THREE.Scene();
  createStreetCorners(scene, [], []);
  const covers = matrices(scene.getObjectByName('street utility covers'));
  assert.ok(covers.length > 200);
  for (const cover of covers) {
    const x = cover.elements[12], z = cover.elements[14];
    const roadX = Math.round(x / BLOCK_SIZE) * BLOCK_SIZE, roadZ = Math.round(z / BLOCK_SIZE) * BLOCK_SIZE;
    assert.ok(Math.abs(x - roadX) < roadWidth(roadX) / 2 || Math.abs(z - roadZ) < roadWidth(roadZ) / 2, `utility cover is off-road at ${x},${z}`);
    const roadIsPresent = Math.abs(x - roadX) < roadWidth(roadX) / 2 ? !insideReserved(roadX, z) : !insideReserved(x, roadZ);
    assert.ok(roadIsPresent, `utility cover is on a removed road at ${x},${z}`);
    assert.ok(!insideReserved(x, z) && !isRiver(x, z) && !isArterial(x, z, 5) && !isRailCorridor(x, z, 8), `utility cover entered special terrain at ${x},${z}`);
    assert.ok(Math.abs(cover.elements[13] - 0.008) < 0.0001, 'utility cover is not flush with the road');
  }
});
