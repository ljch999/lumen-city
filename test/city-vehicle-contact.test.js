import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createDriving } from '../src/city/driving.js';
import { createTraffic } from '../src/city/traffic.js';

function fixture() {
  const scene = new THREE.Scene(), obstacles = [], pedestrianObstacles = [];
  const city = { hour: 12, limit: 100, obstacles, pedestrianObstacles, traffic: { vehicles: [] },
    nearbyObstacles: () => obstacles, addDynamicObstacle(box) { obstacles.push(box); } };
  const driving = createDriving(scene, city, () => 0);
  assert.equal(driving.enter({ x: 4, y: 1.7, z: 35 }).ok, true);
  return { driving, obstacles, pedestrianObstacles };
}

test('a car scraping a wall can move alongside it without crossing it', () => {
  const { driving, obstacles } = fixture();
  const wall = { minX: 8.2, maxX: 9, minZ: 15, maxZ: 45, kind: 'building' };
  obstacles.push(wall);
  const start = driving.group.position.z;
  for (let i = 0; i < 60; i += 1) {
    driving.update(0.05, 1, 0.2, false);
    assert.ok(driving.obstacle.maxX <= wall.minX, 'car crossed the wall');
  }
  assert.ok(driving.group.position.z < start - 3, 'car stopped instead of moving along the wall');
});

test('a car still stops for a head-on wall and for a pedestrian while scraping', () => {
  for (const [kind, wetness] of [['building', 0], ['pedestrian', 0], ['building', 1], ['pedestrian', 1]]) {
    const { driving, obstacles, pedestrianObstacles } = fixture();
    const wall = { minX: 8.2, maxX: 9, minZ: 15, maxZ: 45, kind: 'building' };
    const blocker = { minX: 4, maxX: 8.2, minZ: 27.5, maxZ: 28.5, kind };
    obstacles.push(wall);
    (kind === 'pedestrian' ? pedestrianObstacles : obstacles).push(blocker);
    for (let i = 0; i < 200; i += 1) {
      driving.update(0.05, 1, 0.2, false, false, wetness);
      assert.ok(driving.obstacle.minZ >= blocker.maxZ, `car crossed the ${kind}`);
      assert.ok(driving.obstacle.maxX <= wall.minX, 'car crossed the side wall');
    }
    assert.equal(driving.speed, 0, `car failed to stop for ${kind}`);
  }
});

test('a nearly head-on impact stops instead of showing speed while barely moving sideways', () => {
  const { driving, obstacles } = fixture();
  for (let i = 0; i < 5; i += 1) driving.update(0.05, 1, 0.2, false);
  const wall = { minX: -20, maxX: 20, minZ: 29, maxZ: 30, kind: 'building' };
  obstacles.push(wall);
  for (let i = 0; i < 120; i += 1) {
    driving.update(0.05, 1, 0, false);
    assert.ok(driving.obstacle.minZ >= wall.maxZ, 'car crossed the front wall');
  }
  assert.equal(driving.speed, 0, 'car kept reporting speed against a nearly head-on wall');
});

test('a claimed traffic car can also move alongside a wall without crossing it', () => {
  const scene = new THREE.Scene(), obstacles = [], traffic = createTraffic(scene, obstacles, { limit: 1079, coastX: 450 });
  traffic.setPedestrianObstacles([]);
  const car = traffic.vehicles.find((item) => item.axis === 'z' && item.road === 0 && item.direction === 1);
  traffic.vehicles.splice(0, traffic.vehicles.length, car);
  obstacles.splice(0, obstacles.length, car.obstacle);
  car.along = 100; car.travelSpeed = 0;
  const width = 1.1 * car.size.x, length = 2.3 * car.size.z;
  Object.assign(car.obstacle, { minX: car.fixed - width, maxX: car.fixed + width, minZ: car.along - length, maxZ: car.along + length });
  const city = { hour: 12, limit: 1079, obstacles, pedestrianObstacles: [], traffic,
    nearbyObstacles: () => obstacles, addDynamicObstacle(box) { obstacles.push(box); traffic.addObstacle(box); } };
  const driving = createDriving(scene, city, () => 0);
  assert.equal(driving.enter({ x: car.fixed + 1.8, y: 1.7, z: 100 }).ok, true);
  const wall = { minX: car.fixed - width - 0.88, maxX: car.fixed - width - 0.08, minZ: 90, maxZ: 120, kind: 'building' };
  obstacles.push(wall);
  for (let i = 0; i < 60; i += 1) {
    driving.update(0.05, 1, 0.2, false);
    assert.ok(driving.obstacle.minX >= wall.maxX, 'claimed car crossed the wall');
  }
  assert.ok(driving.group.position.z > 103, 'claimed car stopped beside the wall');
});
