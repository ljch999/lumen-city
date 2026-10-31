import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createDriving } from '../src/city/driving.js';
import { createTraffic } from '../src/city/traffic.js';

test('a driven car illuminates the road at night, signals braking and switches off when parked', () => {
  const scene = new THREE.Scene(), obstacles = [];
  const city = { hour: 12, limit: 1079, obstacles, pedestrianObstacles: [], traffic: { vehicles: [] },
    nearbyObstacles: () => obstacles, addDynamicObstacle(box) { obstacles.push(box); } };
  const car = createDriving(scene, city, () => 0);
  assert.equal(car.enter({ x: 9.5, y: 1.7, z: 35 }).ok, true);
  const lighting = scene.getObjectByName('driven vehicle lighting');
  const headlights = lighting.children.filter((part) => part.isSpotLight);
  const brake = scene.getObjectByName('vehicle brake lights');
  assert.ok(headlights.every((light) => !light.visible), 'headlights remained on in daylight');
  city.hour = 21;
  for (let i = 0; i < 10; i += 1) car.update(0.05, 1, 0.5, false);
  scene.updateMatrixWorld(true);
  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(car.group.quaternion);
  for (const light of headlights) {
    const direction = light.target.getWorldPosition(new THREE.Vector3()).sub(light.getWorldPosition(new THREE.Vector3())).normalize();
    assert.ok(light.visible && light.intensity > 0, 'headlight was not on at night');
    assert.ok(direction.dot(forward) > 0.98, 'headlight did not follow the car direction');
  }
  assert.ok(lighting.position.distanceTo(car.group.position) < 0.001);
  car.update(0.05, -1, 0, false);
  assert.equal(brake.visible, true, 'brake lights did not respond to braking');
  car.update(0.05, 1, 0, false);
  assert.equal(brake.visible, false, 'brake lights stayed on while accelerating');
  car.park();
  assert.equal(lighting.visible, false, 'lights stayed on after the driver parked');
});

test('headlights follow a traffic car after it is taken over', () => {
  const scene = new THREE.Scene(), obstacles = [];
  const traffic = createTraffic(scene, obstacles, { limit: 1079, coastX: 450 });
  traffic.setPedestrianObstacles([]);
  const other = traffic.vehicles.find((car) => car.axis === 'z' && car.road === 0 && car.direction === 1);
  traffic.vehicles.splice(0, traffic.vehicles.length, other);
  obstacles.splice(0, obstacles.length, other.obstacle);
  other.fixed = -3.4;
  other.along = 100;
  other.travelSpeed = 0;
  Object.assign(other.obstacle, { minX: -4.5, maxX: -2.3, minZ: 97.7, maxZ: 102.3 });
  const city = { hour: 21, limit: 1079, obstacles, pedestrianObstacles: [], traffic,
    nearbyObstacles: () => obstacles, addDynamicObstacle(box) { obstacles.push(box); traffic.addObstacle(box); } };
  const car = createDriving(scene, city, () => 0);
  assert.equal(car.enter({ x: -5.2, y: 1.7, z: 100 }).ok, true);
  for (let i = 0; i < 20; i += 1) car.update(0.05, 1, 0.4, false);
  const lighting = scene.getObjectByName('driven vehicle lighting');
  assert.equal(car.group, other.model);
  assert.ok(lighting.visible && lighting.position.distanceTo(other.model.position) < 0.001);
  assert.ok(lighting.children.filter((part) => part.isSpotLight).every((light) => light.visible));
  car.park();
  assert.equal(lighting.visible, false);
});
