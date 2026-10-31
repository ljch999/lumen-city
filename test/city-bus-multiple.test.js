import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createBusPassengers } from '../src/city/bus-passengers.js';

function scenario() {
  const first = { road: 135, z: 0, side: 1 }, last = { road: 135, z: -45, side: 1 };
  const group = new THREE.Group(); group.position.set(141.35, 0, 0); group.updateMatrixWorld(true);
  const bus = { car: { road: 135, direction: -1, obstacle: { minX: 139.8, maxX: 142.9, minZ: -5.65, maxZ: 5.65 } },
    model: { group }, stops: [first, last], target: first, phase: 'dwell', doors: 1, riders: [], exchange: null };
  const waiting = (z) => ({ active: true, opacity: 1, x: 144.35, z, ground: 0, speed: 1.2, seatBlend: 0,
    route: { capacityGroup: '135:0:1', length: 1 }, progress: 1, direction: 1, turnWait: 2, phoneInterval: 20, transitHops: 1 });
  const people = [waiting(-3.4), waiting(1.4)];
  let obstacles = [];
  const passengers = createBusPassengers(people, { obstaclesAt: () => obstacles, groundAt: () => 0, limit: 1000 });
  passengers.connect({ buses: [bus] });
  const player = new THREE.Vector3(180, 1.7, 80);
  function update() {
    for (const person of people) {
      passengers.update(person, 0.1, player);
      const state = person.transit;
      const sitting = state && (state.phase === 'settle' || state.phase === 'ride' && state.seated);
      person.seatBlend = THREE.MathUtils.clamp(person.seatBlend + (sitting ? 0.1 : -0.1) / 1.2, 0, 1);
    }
    if (people.every((person) => person.transit) && Math.abs(people[0].ground - people[1].ground) < 1.6) {
      assert.ok(Math.hypot(people[0].x - people[1].x, people[0].z - people[1].z) >= 0.63, 'passengers crossed through each other');
    }
  }
  return { bus, people, first, last, update, setObstacles(value) { obstacles = value; } };
}

test('two people board in turn, occupy different seats, and both leave at the terminal', () => {
  const { bus, people, last, update } = scenario();
  for (let i = 0; i < 1200 && !people.every((person) => person.transit?.phase === 'ride'); i += 1) update();
  assert.ok(people.every((person) => person.transit?.phase === 'ride'), 'two waiting passengers did not both board');
  assert.ok(Math.hypot(people[0].x - people[1].x, people[0].z - people[1].z) >= 0.8, 'passengers share the same seat');
  bus.target = last;
  for (let i = 0; i < 1200 && people.some((person) => person.transit); i += 1) update();
  assert.ok(people.every((person) => person.transit === null), 'both passengers did not leave at the terminal');
  assert.equal(bus.exchange, null, 'a passenger retained the doors');
});

test('a passenger trapped on the ramp keeps the other aboard until the way clears', () => {
  const { bus, people, last, update, setObstacles } = scenario();
  for (let i = 0; i < 1200 && !people.every((person) => person.transit?.phase === 'ride'); i += 1) update();
  assert.ok(people.every((person) => person.transit?.phase === 'ride'), 'the passengers did not board');
  bus.target = last;
  const [first, second] = people;
  for (let i = 0; i < 500; i += 1) {
    update();
    const local = bus.model.group.worldToLocal(new THREE.Vector3(first.x, first.ground, first.z));
    if (first.transit.phase === 'exit' && local.x > 0.9 && local.x < 1.15) break;
  }
  assert.equal(first.transit.phase, 'exit');
  const { x, z } = first;
  setObstacles([{ minX: x - 0.45, maxX: x - 0.4, minZ: z - 0.4, maxZ: z + 0.4 },
    { minX: x + 0.4, maxX: x + 0.45, minZ: z - 0.4, maxZ: z + 0.4 }]);
  for (let i = 0; i < 120; i += 1) update();
  assert.equal(first.transit.phase, 'withdrawWait', 'the trapped passenger was not kept in the protected doorway');
  assert.equal(bus.exchange, first, 'another passenger took the occupied doorway');
  assert.equal(second.transit.phase, 'ride', 'the second passenger attempted to exit into the blocked doorway');
  setObstacles([]);
  for (let i = 0; i < 1200 && people.some((person) => person.transit); i += 1) update();
  assert.ok(people.every((person) => person.transit === null), 'the passengers did not exit after the doorway cleared');
  assert.equal(bus.exchange, null);
});
