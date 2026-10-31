import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createTransitHallLive } from '../src/city/transit-hall-live.js';
import { createTransitHall } from '../src/city/transit-hall.js';
import { isWalkable } from '../src/city/navigation.js';

const texts = [];
const context = new Proxy({ fillText(text) { texts.push(text); } }, { get: (target, key) => key in target ? target[key] : () => {}, set: (target, key, value) => (target[key] = value, true) });
globalThis.document = { createElement: () => ({ getContext: () => context }) };

function service(direction) {
  const stops = [
    { name: 'NORTH EAST', z: -472.5 },
    { name: 'CENTRAL EAST', z: -22.5 },
    { name: 'RIVER SOUTH', z: 382.5 },
  ];
  return { car: { direction, along: direction > 0 ? -100 : 100, wrapPending: false }, stops, phase: 'running', target: null, served: null, doors: 0, wait: 0 };
}

test('the hall board shows actual C1 service and follows a walking visitor between stations', () => {
  const south = service(1), north = service(-1), activity = createTransitHallLive(157.5, -22.5, [south, north]);
  const screen = activity.group.getObjectByName('transit hall live display');
  const version = screen.material.map.version;
  assert.ok(texts.includes('中央东区') && texts.includes('约 80 米') && texts.includes('约 130 米'), 'the current station did not show each bus position');
  const center = new THREE.Vector3(157.5, 1.7, -27.85);
  const previousHint = activity.hint(center);
  south.car.along = -50;
  activity.update(0.05, center, true, true);
  assert.equal(activity.hint(center), previousHint, 'the interface moved ahead of the board');
  activity.update(0.5, center, true, true);
  assert.ok(activity.hint(center).includes('约 30 米'), 'the board and interface did not update together');
  south.car.along = -100;
  const position = new THREE.Vector3(156.05, 1.7, -27.85);
  assert.ok(isWalkable(-1.45, -5.35, createTransitHall().colliders, 100), 'the north marker is blocked');
  texts.length = 0;
  activity.update(0.05, position, true, true);
  assert.ok(activity.hint(position).includes('约 580 米'));
  assert.ok(texts.includes('约 580 米'), 'the board did not follow the selected station');
  assert.ok(screen.material.map.version > version);
  const stop = south.stops[0];
  south.target = stop; south.phase = 'dwell'; south.doors = 1; south.wait = 3;
  texts.length = 0;
  activity.update(0.5, position, true, true);
  assert.ok(texts.includes('车辆已到站') && texts.includes('请从站台侧上车'), 'a stopped bus did not appear on the board');
  assert.ok(activity.hint(position).includes('车辆已到站'), 'the nearby player did not receive the live status in the interface');
  const stoppedHint = activity.hint(position);
  position.x = 158.95;
  texts.length = 0;
  activity.update(0.5, position, true, false);
  assert.equal(activity.hint(position), stoppedHint, 'a non-walking state changed the station');
  activity.update(0.05, position, true, true);
  assert.ok(activity.hint(position).includes('河南区') && texts.includes('河南区'), 'the visitor could not select the southern station');
  for (const x of [-1.45, 0, 1.45]) assert.ok(isWalkable(x, -5.35, createTransitHall().colliders, 100), 'a floor marker is blocked');
  activity.update(0.05, position, false, true);
  assert.equal(activity.group.visible, false, 'the live board remained visible without its building');
});
