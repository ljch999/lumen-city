import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCentralTowerLift, TOWER_DECK_HEIGHT } from '../src/city/central-tower-lift.js';
import { isWalkable } from '../src/city/navigation.js';

const context = new Proxy({}, { get: () => () => {}, set: () => true });
globalThis.document = { createElement: () => ({ getContext: () => context }) };
const X = -22.5, Z = -22.5;

function advanceTo(lift, phase, player, pedestrians = [], limit = 20) {
  let elapsed = 0;
  while (lift.phase !== phase && elapsed < limit) { lift.update(0.05, player, pedestrians); elapsed += 0.05; }
  assert.equal(lift.phase, phase, `lift did not reach ${phase} after ${limit} seconds`);
}

test('the scenic elevator closes, carries a passenger continuously, and opens at each real floor', () => {
  const lift = createCentralTowerLift(X, Z), person = new THREE.Vector3(X + 2.9, 1.7, Z - 9.5);
  assert.equal(lift.interact(person).action, 'board');
  let previous = 0;
  for (let i = 0; i < 180 && lift.phase !== 'opening'; i += 1) {
    lift.update(0.05, person, []);
    assert.ok(lift.height >= previous && lift.height - previous <= 0.35 + 1e-8, 'the cabin jumped upward');
    assert.ok(Math.abs(person.y - lift.height - 1.7) < 1e-8, 'the passenger did not follow the cabin');
    if (lift.phase === 'travel') assert.equal(lift.movePassenger(person, 0, 0.5, () => true), false, 'the passenger left through a closed door');
    previous = lift.height;
  }
  assert.equal(lift.phase, 'opening');
  assert.equal(lift.height, TOWER_DECK_HEIGHT);
  advanceTo(lift, 'open', person);
  assert.equal(lift.walkSurface(X + 2.9, Z - 7.5, TOWER_DECK_HEIGHT), TOWER_DECK_HEIGHT);
  assert.equal(lift.movePassenger(person, 0, 1, () => false), false, 'a blocked landing let the passenger exit');
  assert.ok(person.z <= Z - 8.6 - 0.34 + 1e-8, 'a blocked exit allowed the passenger into an obstacle');
  for (let i = 0; i < 20 && person.z < Z - 8.26; i += 1) lift.movePassenger(person, 0, 0.1, () => true);
  assert.ok(person.z >= Z - 8.26, 'the passenger could not step out onto the deck');
  person.z = Z - 9.5;
  assert.equal(lift.interact(person).action, 'board');
  previous = TOWER_DECK_HEIGHT;
  for (let i = 0; i < 180 && lift.phase !== 'opening'; i += 1) {
    lift.update(0.05, person, []);
    assert.ok(lift.height <= previous && previous - lift.height <= 0.35 + 1e-8, 'the cabin jumped downward');
    assert.ok(Math.abs(person.y - lift.height - 1.7) < 1e-8, 'the passenger did not follow the descent');
    previous = lift.height;
  }
  assert.equal(lift.height, 0);
  advanceTo(lift, 'open', person);
  let exited = false;
  for (let i = 0; i < 20 && !exited; i += 1) exited = lift.movePassenger(person, 0, 0.1, () => true);
  assert.equal(exited, true, 'the passenger could not leave at the lobby');
  assert.ok(Math.abs(person.y - 1.7) < 1e-8);
});

test('a closed landing protects the empty shaft and calls an absent cabin back', () => {
  const lift = createCentralTowerLift(X, Z), rider = new THREE.Vector3(X + 2.9, 1.7, Z - 9.5);
  assert.equal(lift.walkSurface(X + 2.9, Z - 9.5, TOWER_DECK_HEIGHT), 0, 'an absent cabin created a phantom roof floor');
  assert.equal(lift.interact(rider).action, 'board');
  advanceTo(lift, 'open', rider);
  assert.equal(lift.height, TOWER_DECK_HEIGHT);
  for (let i = 0; i < 20; i += 1) {
    if (lift.movePassenger(rider, 0, 0.1, () => true)) break;
  }
  const ground = new THREE.Vector3(X + 2.9, 1.7, Z - 7.6);
  const groundBoxes = lift.layerObstacles().filter((box) => box.minY < 1.7 && box.maxY > 0);
  assert.equal(isWalkable(ground.x, Z - 8.6, groundBoxes, 100), false, 'the empty ground shaft has no closed gate');
  assert.equal(lift.interact(ground).action, 'wait');
  advanceTo(lift, 'open', ground);
  assert.equal(lift.height, 0);
  const openBoxes = lift.layerObstacles().filter((box) => box.minY < 1.7 && box.maxY > 0);
  assert.equal(isWalkable(ground.x, Z - 8.6, openBoxes, 100), true, 'the returned cabin gate did not clear the entrance');
  const roofBoxes = lift.layerObstacles().filter((box) => box.minY < TOWER_DECK_HEIGHT + 1.7 && box.maxY > TOWER_DECK_HEIGHT);
  assert.equal(isWalkable(X + 2.9, Z - 8.6, roofBoxes, 100), false, 'the empty roof shaft has no closed gate');
});

test('a departure can be cancelled before the elevator moves', () => {
  const lift = createCentralTowerLift(X, Z), person = new THREE.Vector3(X + 2.9, 1.7, Z - 9.5);
  assert.equal(lift.interact(person).action, 'board');
  lift.update(0.4, person, []);
  assert.equal(lift.interact(person).action, 'wait');
  advanceTo(lift, 'open', person);
  assert.equal(lift.height, 0);
  assert.ok(Math.abs(person.y - 1.7) < 1e-8);
});

test('a person or pedestrian at the landing reverses closing doors and allows recovery', () => {
  for (const blocker of ['player', 'pedestrian']) {
    const lift = createCentralTowerLift(X, Z), rider = new THREE.Vector3(X + 2.9, 1.7, Z - 9.5);
    assert.equal(lift.interact(rider).action, 'board');
    lift.update(0.2, rider, []);
    const player = blocker === 'player' ? new THREE.Vector3(X + 2.9, 1.7, Z - 8.6) : rider;
    const pedestrians = blocker === 'pedestrian' ? [{ minX: X + 2.7, maxX: X + 3.1, minZ: Z - 8.8, maxZ: Z - 8.4 }] : [];
    lift.update(0.05, player, pedestrians);
    assert.equal(lift.phase, 'opening', `${blocker} was ignored by the closing door`);
    advanceTo(lift, 'open', rider);
    assert.equal(lift.height, 0, 'the cabin moved with a blocked doorway');
    assert.equal(lift.interact(rider).action, 'wait');
    advanceTo(lift, 'travel', rider);
  }
});
