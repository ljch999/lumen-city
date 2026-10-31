import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createPedestrians } from '../src/city/pedestrians.js';
import { updatePedestrianAttention } from '../src/city/pedestrian-attention.js';

function sceneWithVisitor() {
  const scene = new THREE.Scene(), obstacles = [], player = { x: 0, y: 1.7, z: 0 };
  const visitors = createPedestrians(scene, {
    limit: 500, coastX: 500, obstaclesAt: () => obstacles, trafficAspect: () => 'red', canSpawn: () => false,
    routes: [{ points: [{ x: 20, z: -12 }, { x: 20, z: 12 }], capacity: 1, pauseEnd: 30 }],
  });
  const torso = scene.getObjectByName('pedestrians torso'), head = scene.getObjectByName('pedestrians head');
  const nose = scene.getObjectByName('pedestrians nose'), matrix = new THREE.Matrix4();
  let index = -1, time = 0;
  for (; time < 80 && index < 0; time += 0.05) {
    visitors.update(time, 0.05, player);
    for (let i = 0; i < torso.count; i += 1) {
      if (torso.geometry.getAttribute('instanceFade').getX(i) < 0.9) continue;
      torso.getMatrixAt(i, matrix);
      if (Math.abs(matrix.elements[12] - 20) < 0.01 && Math.abs(matrix.elements[14] - 12) < 0.01) index = i;
    }
  }
  assert.ok(index >= 0, 'visitor did not reach the waiting point');
  const position = () => {
    torso.getMatrixAt(index, matrix);
    const origin = new THREE.Vector3().setFromMatrixPosition(matrix);
    const forward = new THREE.Vector3(0, 0, -1).transformDirection(matrix);
    const side = new THREE.Vector3(-forward.z, 0, forward.x);
    return { origin, forward, side };
  };
  const face = () => {
    head.getMatrixAt(index, matrix);
    const center = new THREE.Vector3().setFromMatrixPosition(matrix);
    nose.getMatrixAt(index, matrix);
    const direction = new THREE.Vector3().setFromMatrixPosition(matrix).sub(center);
    direction.y = 0;
    return direction.normalize();
  };
  const near = () => {
    const { origin, forward, side } = position();
    player.x = origin.x + forward.x * 1.8 + side.x * 1.2;
    player.z = origin.z + forward.z * 1.8 + side.z * 1.2;
  };
  return { player, obstacles, position, face, near, honk: visitors.honk, step(delta = 0.05, viewer = player) { time += delta; visitors.update(time, delta, player, viewer); } };
}

test('a nearby visible player gets a brief glance, then the visitor looks forward again', () => {
  const { player, position, face, near, step } = sceneWithVisitor();
  near();
  const initial = face(), target = new THREE.Vector3(player.x - position().origin.x, 0, player.z - position().origin.z).normalize();
  let previous = initial.clone();
  for (let i = 0; i < 20; i += 1) {
    step();
    const current = face();
    assert.ok(Math.acos(THREE.MathUtils.clamp(current.dot(previous), -1, 1)) < 0.15, 'the head snapped between frames');
    previous = current;
  }
  assert.ok(face().dot(target) > initial.dot(target) + 0.1, 'the visitor did not glance toward the nearby player');
  assert.ok(face().angleTo(position().forward) < 0.61, 'the head turned beyond a natural range');
  for (let i = 0; i < 70; i += 1) step();
  assert.ok(face().angleTo(position().forward) < 0.05, 'the visitor kept staring instead of looking forward');
});

test('a wall or a remote observation camera does not make a visitor look at the player', () => {
  const { player, obstacles, position, face, near, step } = sceneWithVisitor();
  near();
  const { origin, forward } = position(), x = (origin.x + player.x) / 2, z = (origin.z + player.z) / 2;
  obstacles.push({ minX: x - 0.2, maxX: x + 0.2, minZ: z - 0.2, maxZ: z + 0.2, kind: 'building', cameraMaxY: 4 });
  for (let i = 0; i < 30; i += 1) step();
  assert.ok(face().angleTo(forward) < 0.05, 'the visitor looked through a building wall');
  obstacles.length = 0;
  player.x = -100; player.z = -100;
  const camera = { x: origin.x + forward.x * 1.8 + 1.2, y: 1.7, z: origin.z + forward.z * 1.8 };
  for (let i = 0; i < 30; i += 1) step(0.05, camera);
  assert.ok(face().angleTo(position().forward) < 0.05, 'the visitor reacted to the remote camera instead of the player');
});

test('phone and transit activities take priority over a glance', () => {
  const player = { x: 0, y: 1.7, z: 0 };
  for (const activity of ['phone', 'bus']) {
    const person = { x: 1.2, z: 1.8, yaw: 0, ground: 0, height: 1, active: true,
      phoneBlend: activity === 'phone' ? 1 : 0, transit: activity === 'bus' ? {} : null,
      glanceYaw: 0.5, glanceTime: 1, glanceWait: 0 };
    const horn = { x: 5, y: 1.7, z: -3 };
    for (let i = 0; i < 30; i += 1) updatePedestrianAttention(person, 0, player, 0.05, () => [], horn);
    assert.ok(Math.abs(person.glanceYaw) < 0.01, `${activity} was interrupted by looking at the player`);
  }
});

test('a nearby horn briefly draws a visitor’s attention without looking through a wall', () => {
  const { obstacles, position, face, honk, step } = sceneWithVisitor();
  const { origin, forward, side } = position();
  const horn = { x: origin.x + forward.x * 4 + side.x * 5, y: 1.7, z: origin.z + forward.z * 4 + side.z * 5 };
  const target = new THREE.Vector3(horn.x - origin.x, 0, horn.z - origin.z).normalize();
  const initial = face();
  honk(horn);
  for (let i = 0; i < 15; i += 1) step();
  assert.ok(face().dot(target) > initial.dot(target) + 0.1, 'the visitor did not turn toward the horn');
  for (let i = 0; i < 50; i += 1) step();
  assert.ok(face().angleTo(position().forward) < 0.05, 'the visitor kept looking after the horn stopped');
  const x = (origin.x + horn.x) / 2, z = (origin.z + horn.z) / 2;
  obstacles.push({ minX: x - 0.3, maxX: x + 0.3, minZ: z - 0.3, maxZ: z + 0.3, kind: 'building', cameraMaxY: 4 });
  honk(horn);
  for (let i = 0; i < 15; i += 1) step();
  assert.ok(face().angleTo(position().forward) < 0.05, 'the visitor turned toward a horn behind a wall');
});
