import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { arterialPose } from '../src/city/arterial-traffic.js';
import { createTraffic } from '../src/city/traffic.js';

const overlaps = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
function placeArterial(car, along) {
  car.along = along; car.travelSpeed = 0;
  Object.assign(car.obstacle, arterialPose(along, car.direction, car.size).bounds);
}
function placeGrid(car, along) {
  car.along = along; car.travelSpeed = 0;
  car.fixed = car.road + (car.direction < 0 ? 3.4 : -3.4);
  const halfWidth = 1.1 * car.size.x, halfLength = 2.3 * car.size.z;
  Object.assign(car.obstacle, { minX: along - halfLength, maxX: along + halfLength, minZ: car.fixed - halfWidth, maxZ: car.fixed + halfWidth });
}

test('a blocked arterial vehicle resumes if the obstruction moves while a following grid vehicle limits its retreat', () => {
  const traffic = createTraffic(new THREE.Scene(), [], { limit: 1079, coastX: 450 });
  traffic.setPedestrianObstacles([]);
  const player = { x: 5000, y: 1.7, z: 5000 }, camera = new THREE.PerspectiveCamera();
  camera.position.set(5000, 30, 5000); camera.lookAt(0, 0, 0);
  const west = traffic.vehicles.find((car) => car.axis === 'arterial' && car.direction === -1);
  const east = traffic.vehicles.find((car) => car.axis === 'arterial' && car.direction === 1);
  const grid = traffic.vehicles.find((car) => car.axis === 'x' && car.road === -540 && car.direction === -1);
  traffic.vehicles.splice(0, traffic.vehicles.length, west);
  placeArterial(west, -650);
  for (let i = 0; i < 600 && west.along > -700; i += 1) traffic.update(0.05, player, camera);
  assert.ok(west.along < -700, 'the westbound car did not enter the shared road');
  const obstacle = { ...arterialPose(-750, -1, west.size).bounds, kind: 'player-vehicle' };
  traffic.addObstacle(obstacle);
  placeGrid(grid, -650); placeArterial(east, -930); traffic.vehicles.push(grid, east);
  const cars = [west, grid, east], enteredAt = west.along;
  function step() {
    traffic.update(0.05, player, camera);
    for (let i = 0; i < cars.length; i += 1) {
      assert.equal(overlaps(cars[i].obstacle, obstacle), false, 'a car hit the obstruction');
      for (let j = i + 1; j < cars.length; j += 1) assert.equal(overlaps(cars[i].obstacle, cars[j].obstacle), false, 'cars overlapped');
    }
  }
  for (let i = 0; i < 1200; i += 1) step();
  assert.ok(west.along > enteredAt + 5, 'the westbound car did not retreat');
  assert.ok(west.along < -665, 'the following grid car did not limit the retreat');
  Object.assign(obstacle, { minX: 5000, maxX: 5001, minZ: 5000, maxZ: 5001 });
  let westPassed = false, eastPassed = false;
  for (let i = 0; i < 6000 && !(westPassed && eastPassed); i += 1) {
    step();
    westPassed ||= west.along < -900;
    eastPassed ||= east.along > -650;
  }
  assert.ok(westPassed, `westbound traffic did not resume after the obstruction moved: ${west.along}`);
  assert.ok(eastPassed, `eastbound traffic did not resume after the obstruction moved: ${east.along}`);
});
