import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createBusPassengers } from '../src/city/bus-passengers.js';
import { createPedestrians } from '../src/city/pedestrians.js';

const overlap = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
const center = (box) => ({ x: (box.minX + box.maxX) / 2, z: (box.minZ + box.maxZ) / 2 });

for (const kind of ['vehicle', 'player-vehicle']) for (const reverse of [false, true]) for (const side of [-1, 1]) {
  test(`a route pedestrian avoids a ${kind} corner (${reverse ? 'west' : 'east'} approach, side ${side}) and resumes`, () => {
    const points = reverse ? [{ x: 30, z: 0 }, { x: -30, z: 0 }] : [{ x: -30, z: 0 }, { x: 30, z: 0 }];
    let vehicle;
    const pedestrians = createPedestrians(new THREE.Scene(), {
      limit: 500, coastX: 500, routes: [{ points, capacity: 1 }],
      obstaclesAt: () => vehicle ? [vehicle] : [], trafficAspect: () => 'red', canSpawn: () => false,
    });
    const player = { x: 0, y: 1.7, z: 40 };
    let time = 0, person, direction = 0;
    for (let tick = 0; tick < 100 && !direction; tick += 1) {
      const before = person && center(person);
      pedestrians.update(time += 0.05, 0.05, player);
      person ||= pedestrians.obstacles[0];
      if (before && pedestrians.obstacles.includes(person)) direction = Math.sign(center(person).x - before.x);
    }
    assert.ok(person && direction, 'no route pedestrian began walking');
    assert.equal(direction, reverse ? -1 : 1, 'the pedestrian approached from the wrong direction');
    const start = center(person);
    vehicle = {
      minX: direction > 0 ? start.x + 0.8 : start.x - 5.4,
      maxX: direction > 0 ? start.x + 5.4 : start.x - 0.8,
      minZ: side > 0 ? start.z + 0.21 : start.z - 2.41,
      maxZ: side > 0 ? start.z + 2.41 : start.z - 0.21,
      kind,
    };
    let stopped = 0, previous = start.x;
    for (let tick = 0; tick < 30; tick += 1) {
      pedestrians.update(time += 0.05, 0.05, player);
      assert.ok(!overlap(person, vehicle), 'the pedestrian walked into the vehicle corner');
      const x = center(person).x;
      if (Math.abs(x - previous) < 1e-8) stopped += 1;
      previous = x;
    }
    assert.ok((previous - start.x) * direction > 0.2 && stopped > 5, 'the pedestrian did not approach and wait at the vehicle');
    vehicle = null;
    for (let tick = 0; tick < 10; tick += 1) pedestrians.update(time += 0.05, 0.05, player);
    assert.ok((center(person).x - previous) * direction > 0.2, 'the pedestrian did not resume when the vehicle left');
  });
}

for (const kind of ['vehicle', 'player-vehicle']) test(`an alighting passenger avoids another ${kind} corner and continues when it leaves`, () => {
  const group = new THREE.Group();
  const bus = { model: { group }, stops: [{}], target: {}, phase: 'dwell', doors: 1,
    car: { road: 0, direction: -1, obstacle: { minX: -1.55, maxX: 1.55, minZ: -5.65, maxZ: 5.65, kind: 'vehicle' } } };
  const person = { active: true, opacity: 1, x: 1, z: -3.4, ground: 0, speed: 1.1, obstacle: {}, phoneInterval: 20 };
  person.transit = { bus, phase: 'exit', points: [new THREE.Vector3(3, 0, -3.4)], index: 0, blocked: 0, switched: true };
  bus.riders = [person];
  bus.exchange = person;
  let vehicle = { minX: 2.345, maxX: 5, minZ: -3.155, maxZ: -1, kind };
  const passengers = createBusPassengers([person], { obstaclesAt: () => [bus.car.obstacle, ...(vehicle ? [vehicle] : [])], groundAt: () => 0, limit: 500 });
  const player = { x: 100, y: 1.7, z: 100 };
  for (let tick = 0; tick < 16; tick += 1) {
    passengers.update(person, 0.1, player);
    const box = { minX: person.x - 0.25, maxX: person.x + 0.25, minZ: person.z - 0.25, maxZ: person.z + 0.25 };
    assert.ok(!overlap(box, vehicle), 'the passenger walked into another vehicle corner');
  }
  assert.ok(person.x > 1.8 && person.x < 2.1 && !passengers.insideVehicle(person), 'the passenger did not wait outside their bus');
  const before = person.x;
  vehicle = null;
  for (let tick = 0; tick < 5; tick += 1) passengers.update(person, 0.1, player);
  assert.ok(person.x > before + 0.2, 'the passenger did not continue after the other vehicle left');
});
