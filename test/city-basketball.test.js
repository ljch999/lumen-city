import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createBasketballActivity } from '../src/city/basketball-activity.js';

const noop = () => {};
globalThis.document = { createElement() {
  const context = new Proxy({ text: [], fillText(value) { this.text.push(String(value)); } }, {
    get: (target, key) => key in target ? target[key] : noop,
    set: (target, key, value) => (target[key] = value, true),
  });
  return { getContext: () => context };
} };

function court() {
  const activity = createBasketballActivity(0, 0);
  const ball = activity.group.getObjectByName('basketball');
  const text = activity.group.getObjectByName('basketball live scoreboard').material.map.image.getContext('2d').text;
  const player = new THREE.Vector3(0, 1.82, 5.5);
  const update = (delta, people = []) => activity.update(delta, player, people, player, player, 0);
  return { activity, ball, text, player, update };
}

test('a correctly aimed shot travels through the rim and scores; a sideways shot misses', () => {
  const { activity, ball, text, player, update } = court();
  assert.ok(activity.interact(player, 0));
  update(0.01);
  assert.ok(activity.interact(player, 0));
  assert.deepEqual(text.slice(-2), ['0', '1']);
  let passedRim = false;
  for (let i = 0; i < 220; i += 1) {
    const before = ball.position.clone();
    update(0.01);
    if (before.y > 3.05 && ball.position.y <= 3.05 && Math.hypot(ball.position.x, ball.position.z + 7.35) < 0.11) passedRim = true;
  }
  assert.ok(passedRim, 'the ball did not pass through the hoop');
  assert.deepEqual(text.slice(-2), ['1', '1'], 'score should reflect the ball passing the rim');

  const other = court();
  other.activity.interact(other.player, Math.PI / 2);
  other.update(0.01);
  other.activity.interact(other.player, Math.PI / 2);
  for (let i = 0; i < 220; i += 1) other.update(0.01);
  assert.deepEqual(other.text.slice(-2), ['0', '1'], 'a shot away from the hoop was counted');
  assert.ok(other.ball.position.x < -1, 'shot did not follow player heading');
});

test('pedestrians and the court fence physically deflect the ball', () => {
  const { activity, ball, player, update } = court();
  player.set(0, 1.82, 5.5);
  activity.interact(player, Math.PI / 2);
  update(0.01);
  activity.interact(player, Math.PI / 2);
  const person = { minX: -2.2, maxX: -1.8, minZ: 5.3, maxZ: 5.7 };
  for (let i = 0; i < 80; i += 1) {
    update(0.01, [person]);
    if (ball.position.y < 1.8) assert.ok(Math.hypot(ball.position.x + 2, ball.position.z - 5.5) >= 0.459);
  }
  ball.position.set(-12.1, 0.24, 0);
  for (let i = 0; i < 30; i += 1) update(0.01);
  assert.ok(ball.position.x >= -12.13, 'the ball passed through the side fence');
});

test('the ball rebounds from the backboard when a shot misses the rim', () => {
  const { activity, ball, player, update } = court();
  player.set(1.5, 1.82, -5);
  ball.position.set(1.5, 0.24, -5);
  activity.interact(player, 0.25);
  update(0.01);
  activity.interact(player, 0.25);
  let previous = ball.position.z, bounced = false;
  for (let i = 0; i < 200; i += 1) {
    update(0.01);
    if (previous < -7.7 && ball.position.z > previous && ball.position.y > 2.6 && ball.position.y < 4) bounced = true;
    previous = ball.position.z;
  }
  assert.ok(bounced, 'the backboard did not turn the ball back toward the court');
});

test('crossing the hoop from below does not score', () => {
  const { activity, ball, text, player, update } = court();
  player.set(0, 1.82, -6.8);
  ball.position.set(0, 0.24, -6.8);
  activity.interact(player, 0);
  update(0.01);
  activity.interact(player, 0);
  let roseThroughRim = false;
  for (let i = 0; i < 100; i += 1) {
    const before = ball.position.y;
    update(0.01);
    if (before < 3.05 && ball.position.y >= 3.05) { roseThroughRim = true; break; }
  }
  assert.ok(roseThroughRim);
  assert.deepEqual(text.slice(-2), ['0', '1'], 'an upward crossing was counted');
});
