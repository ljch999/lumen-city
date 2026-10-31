import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createPedestrians } from '../src/city/pedestrians.js';
import { roadWidth } from '../src/city/districts.js';

function phoneState(scene, index) {
  const phone = scene.getObjectByName('pedestrians phone');
  const torso = scene.getObjectByName('pedestrians torso');
  const hands = scene.getObjectByName('pedestrians hands');
  const matrix = new THREE.Matrix4(), position = new THREE.Vector3(), scale = new THREE.Vector3(), rotation = new THREE.Quaternion();
  phone.getMatrixAt(index, matrix);
  matrix.decompose(position, rotation, scale);
  const device = position.clone();
  torso.getMatrixAt(index, matrix);
  const x = matrix.elements[12], z = matrix.elements[14];
  const handDistances = [0, 1].map((side) => {
    hands.getMatrixAt(index * 2 + side, matrix);
    return device.distanceTo(position.setFromMatrixPosition(matrix));
  });
  return { x, z, size: scale.x, fade: phone.geometry.getAttribute('instanceFade').getX(index), handDistance: Math.min(...handDistances) };
}

test('sidewalk pedestrians pause with a phone away from roads and then resume walking', () => {
  const scene = new THREE.Scene();
  const pedestrians = createPedestrians(scene, { limit: 500, coastX: 500, obstaclesAt: () => [], trafficAspect: () => 'red' });
  const phone = scene.getObjectByName('pedestrians phone');
  const people = Array.from({ length: phone.count }, () => ({ checking: false, frames: 0, finished: false, resumed: false }));
  for (let tick = 0; tick < 1200; tick += 1) {
    pedestrians.update(tick * 0.1, 0.1, { x: 0, y: 1.7, z: 0 });
    for (let i = 0; i < phone.count; i += 1) {
      const state = phoneState(scene, i), person = people[i];
      if (state.fade < 0.9) continue;
      if (state.size > 0.5) {
        const roadX = Math.round(state.x / 45) * 45, roadZ = Math.round(state.z / 45) * 45;
        assert.ok(Math.abs(state.x - roadX) >= roadWidth(roadX) / 2 && Math.abs(state.z - roadZ) >= roadWidth(roadZ) / 2, 'someone stopped in the road');
        assert.ok(state.handDistance < 0.15, 'the phone is detached from the hand');
        if (!person.checking) Object.assign(person, { checking: true, x: state.x, z: state.z, frames: 0 });
        person.frames += 1;
        assert.ok(Math.hypot(state.x - person.x, state.z - person.z) < 0.5, 'a phone user kept walking');
      } else if (person.checking && state.size < 0.05) {
        person.checking = false;
        person.finished ||= person.frames >= 15;
      } else if (person.finished && Math.hypot(state.x - person.x, state.z - person.z) > 1) person.resumed = true;
    }
  }
  assert.ok(people.some((person) => person.finished && person.resumed), 'nobody completed a phone pause and resumed walking');
});

test('dedicated worker routes remain moving and never trigger sidewalk phone pauses', () => {
  const scene = new THREE.Scene();
  const pedestrians = createPedestrians(scene, {
    limit: 500, coastX: 500, obstaclesAt: () => [], trafficAspect: () => 'red', canSpawn: () => false,
    routes: [{ points: [{ x: 20, z: -20 }, { x: 20, z: 20 }], capacity: 1, workwear: true }],
  });
  const phone = scene.getObjectByName('pedestrians phone');
  const range = new Map();
  for (let tick = 0; tick < 800; tick += 1) {
    pedestrians.update(tick * 0.1, 0.1, { x: 0, y: 1.7, z: 0 });
    for (let i = 0; i < phone.count; i += 1) {
      const state = phoneState(scene, i);
      if (state.fade < 0.9) continue;
      assert.ok(state.size < 0.01, 'a worker stopped to check a phone on a dedicated route');
      const bounds = range.get(i) || { min: state.z, max: state.z };
      bounds.min = Math.min(bounds.min, state.z); bounds.max = Math.max(bounds.max, state.z);
      range.set(i, bounds);
    }
  }
  assert.ok([...range.values()].some((bounds) => bounds.max - bounds.min > 15), 'no worker travelled along the route');
});

test('a market visitor pauses facing the counter, gives way to the player, and walks away', () => {
  const scene = new THREE.Scene();
  const pedestrians = createPedestrians(scene, {
    limit: 500, coastX: 500, obstaclesAt: () => [], trafficAspect: () => 'red', canSpawn: () => false,
    routes: [{ points: [{ x: 20, z: -20 }, { x: 20, z: 20 }], capacity: 1, pauseEnd: 4 }],
  });
  const torso = scene.getObjectByName('pedestrians torso');
  const nose = scene.getObjectByName('pedestrians nose');
  const matrix = new THREE.Matrix4(), player = { x: 0, y: 1.7, z: 0 };
  let parked = 0, approached = false, departed = false;
  for (let tick = 0; tick < 1800 && !departed; tick += 1) {
    pedestrians.update(tick * 0.1, 0.1, player);
    for (let i = 0; i < torso.count; i += 1) {
      if (torso.geometry.getAttribute('instanceFade').getX(i) < 0.9) continue;
      torso.getMatrixAt(i, matrix);
      const x = matrix.elements[12], z = matrix.elements[14];
      if (Math.abs(x - 20) < 0.01 && Math.abs(z - 20) < 0.01) {
        parked += 1;
        if (parked > 15) {
          nose.getMatrixAt(i, matrix);
          assert.ok(matrix.elements[14] > z + 0.06, 'the visitor does not face the counter');
        }
        if (parked === 20) { player.x = 21.1; player.z = 20; approached = true; }
      } else if (approached && z < 19.5) departed = true;
    }
  }
  assert.ok(parked >= 20 && parked < 30, `the visitor paused for ${parked} frames despite the nearby player`);
  assert.ok(departed, 'the visitor did not depart');
});

test('a customer can sidestep a player behind them without entering the counter', () => {
  const scene = new THREE.Scene();
  const counter = { minX: 17, maxX: 23, minZ: 20.5, maxZ: 23, kind: 'landmark' };
  const pedestrians = createPedestrians(scene, {
    limit: 500, coastX: 500, obstaclesAt: () => [counter], trafficAspect: () => 'red', canSpawn: () => false,
    routes: [{ points: [{ x: 20, z: -20 }, { x: 20, z: 20 }], capacity: 1, pauseEnd: 4 }],
  });
  const torso = scene.getObjectByName('pedestrians torso'), matrix = new THREE.Matrix4();
  const player = { x: 0, y: 1.7, z: 0 };
  let tracked = -1, placed = false, seconds = 0, sideways = 0, passed = false;
  for (let tick = 0; tick < 1800 && !passed; tick += 1) {
    pedestrians.update(tick * 0.1, 0.1, player);
    for (let i = 0; i < torso.count; i += 1) {
      if (torso.geometry.getAttribute('instanceFade').getX(i) < 0.9 || tracked >= 0 && i !== tracked) continue;
      torso.getMatrixAt(i, matrix);
      const x = matrix.elements[12], z = matrix.elements[14];
      if (!placed && Math.abs(x - 20) < 0.01 && Math.abs(z - 20) < 0.01) {
        tracked = i; placed = true; player.x = 20; player.z = 18.9;
      } else if (placed) {
        seconds += 0.1;
        sideways = Math.max(sideways, Math.abs(x - 20));
        assert.ok(Math.hypot(x - player.x, z - player.z) >= 0.79, 'customer crossed the player');
        const nx = Math.max(counter.minX, Math.min(x, counter.maxX));
        const nz = Math.max(counter.minZ, Math.min(z, counter.maxZ));
        assert.ok(Math.hypot(x - nx, z - nz) >= 0.25 - 1e-6, 'customer entered the counter');
        if (z < 17.5) passed = true;
        if (seconds > 20) break;
      }
    }
    if (seconds > 20) break;
  }
  assert.ok(placed, 'customer did not reach the counter');
  assert.ok(passed && sideways > 0.8, `customer did not sidestep and pass the player after ${seconds.toFixed(1)} seconds (sideways ${sideways.toFixed(2)}m)`);
});

test('a route visitor retreats instead of waiting forever when the player occupies the endpoint', () => {
  const scene = new THREE.Scene(), player = { x: 0, y: 1.7, z: 0 };
  const pedestrians = createPedestrians(scene, {
    limit: 500, coastX: 500, obstaclesAt: () => [], trafficAspect: () => 'red', canSpawn: () => false,
    routes: [{ points: [{ x: 20, z: 0 }, { x: 20, z: 20 }], capacity: 1, pauseEnd: 4 }],
  });
  const torso = scene.getObjectByName('pedestrians torso'), matrix = new THREE.Matrix4();
  let tracked = -1, active = false, approached = false, recovered = false, last, still = 0, longest = 0;
  for (let tick = 0; tick < 3000 && !recovered; tick += 1) {
    pedestrians.update(tick * 0.1, 0.1, player);
    for (let i = 0; i < torso.count; i += 1) {
      if (torso.geometry.getAttribute('instanceFade').getX(i) < 0.9 || tracked >= 0 && i !== tracked) continue;
      torso.getMatrixAt(i, matrix);
      const x = matrix.elements[12], z = matrix.elements[14];
      if (!active && Math.abs(x - 20) < 0.01 && Math.abs(z - 20) < 0.01) {
        tracked = i; active = true; player.x = 20; player.z = 0; last = { x, z };
      } else if (active) {
        const step = Math.hypot(x - last.x, z - last.z);
        assert.ok(step < 0.16, 'visitor moved discontinuously');
        assert.ok(Math.hypot(x - player.x, z - player.z) >= 0.59, 'visitor crossed the player');
        still = step < 0.000001 ? still + 0.1 : 0;
        longest = Math.max(longest, still);
        if (z < 1.5) approached = true;
        if (approached && z > 5) recovered = true;
        last = { x, z };
      }
    }
  }
  assert.ok(active && approached, 'visitor never approached the occupied endpoint');
  assert.ok(recovered && longest < 10, `visitor did not recover from the occupied endpoint (longest stop ${longest.toFixed(1)}s)`);
});
