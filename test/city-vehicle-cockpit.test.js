import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createDriving } from '../src/city/driving.js';
import { createTraffic } from '../src/city/traffic.js';

function setup(trafficVehicle = false) {
  const scene = new THREE.Scene(), obstacles = [];
  const traffic = createTraffic(scene, obstacles, { limit: 1079, coastX: 450 });
  traffic.setPedestrianObstacles([]);
  const car = trafficVehicle ? traffic.vehicles.find((item) => item.axis === 'z' && item.vehicleType === 4) : null;
  traffic.vehicles.splice(0, traffic.vehicles.length, ...(car ? [car] : []));
  obstacles.splice(0, obstacles.length, ...(car ? [car.obstacle] : []));
  if (car) {
    car.parked = true;
    car.model.position.set(30, 0, 100);
    car.model.rotation.set(0, 0.4, 0, 'YXZ');
    Object.assign(car.obstacle, { minX: 28.8, maxX: 31.2, minZ: 97.5, maxZ: 102.5 });
  }
  const city = { traffic, obstacles, hour: 12, limit: 1079, pedestrianObstacles: [], nearbyObstacles: () => obstacles,
    addDynamicObstacle(box) { obstacles.push(box); traffic.addObstacle(box); } };
  const driving = createDriving(scene, city, () => 0);
  return { scene, driving, car };
}

for (const trafficVehicle of [false, true]) test(`the ${trafficVehicle ? 'taken-over traffic car' : 'player car'} cockpit follows driving and disappears on exit`, () => {
  const { scene, driving, car } = setup(trafficVehicle);
  const cockpit = scene.getObjectByName('player vehicle cockpit');
  const wheel = cockpit.getObjectByName('steering wheel');
  const speed = cockpit.getObjectByName('dashboard speed bars');
  assert.equal(cockpit.visible, false);
  assert.equal(driving.enter(car ? { x: 28, y: 1.7, z: 100 } : { x: 4, y: 1.7, z: 35 }).ok, true);
  assert.equal(cockpit.visible, true);
  assert.ok(cockpit.position.distanceTo(driving.group.position) < 1e-8);
  assert.ok(cockpit.quaternion.angleTo(driving.group.quaternion) < 1e-8);
  assert.ok(cockpit.scale.distanceTo(driving.group.scale) < 1e-8);
  driving.update(0.05, 0, 1, false);
  assert.ok(wheel.rotation.z < -0.1, 'turning the wheel while stopped did not move the steering wheel');
  for (let i = 0; i < 20; i += 1) driving.update(0.05, 1, 0, false);
  assert.ok(cockpit.position.distanceTo(driving.group.position) < 1e-8, 'the cockpit was left behind while driving');
  assert.ok(speed.count > 0, 'the dashboard did not respond to speed');
  driving.park();
  assert.equal(cockpit.visible, false, 'the cockpit remained visible after leaving the car');
});

test('the driven car clears its glass only for first-person viewing', () => {
  const scene = new THREE.Scene(), obstacles = [];
  const traffic = createTraffic(scene, obstacles, { limit: 1079, coastX: 450 });
  traffic.setPedestrianObstacles([]);
  const cars = traffic.vehicles.filter((car) => car.axis === 'z' && car.vehicleType === 4).slice(0, 2);
  traffic.vehicles.splice(0, traffic.vehicles.length, ...cars);
  obstacles.splice(0, obstacles.length, ...cars.map((car) => car.obstacle));
  cars.forEach((car, index) => {
    const x = 30 + index * 10;
    car.parked = true;
    car.model.position.set(x, 0, 100);
    Object.assign(car.obstacle, { minX: x - 1.2, maxX: x + 1.2, minZ: 97.5, maxZ: 102.5 });
  });
  const city = { traffic, obstacles, hour: 12, limit: 1079, pedestrianObstacles: [], nearbyObstacles: () => obstacles,
    addDynamicObstacle(box) { obstacles.push(box); traffic.addObstacle(box); } };
  const driving = createDriving(scene, city, () => 0), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 300);
  camera.position.set(35, 15, 115); camera.lookAt(35, 0, 100);
  const player = { x: 28, y: 1.7, z: 100 };
  assert.equal(driving.enter(player).ok, true);
  const glass = scene.children.find((object) => object.name === 'traffic taxi body' && object.material.userData.vehicleGlass);
  assert.ok(glass, 'the fleet has no window geometry');
  const fades = glass.geometry.getAttribute('instanceFade');
  driving.setCockpitView(true);
  traffic.update(0, player, camera);
  assert.equal(glass.count, 2);
  assert.equal(fades.getX(0), 0, 'the driven car blocks its own first-person view');
  assert.equal(fades.getX(1), 1, 'another car lost its windows');
  driving.setCockpitView(false);
  traffic.update(0, player, camera);
  assert.equal(fades.getX(0), 1, 'the windows did not return in third person');
  driving.setCockpitView(true);
  driving.park();
  traffic.update(0, player, camera);
  assert.equal(fades.getX(0), 1, 'the parked car lost its windows after exit');
});
