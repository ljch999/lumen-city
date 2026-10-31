import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createPedestrians } from '../src/city/pedestrians.js';

test('a visitor sits on the bench, stands for the player, and walks around them', () => {
  const scene = new THREE.Scene();
  const bench = { minX: 19, maxX: 21, minZ: 20.1, maxZ: 20.9, kind: 'landmark' };
  const pedestrians = createPedestrians(scene, {
    limit: 500, coastX: 500, obstaclesAt: () => [bench], trafficAspect: () => 'red', canSpawn: () => false,
    routes: [{ points: [{ x: 20, z: 35 }, { x: 20, z: 21.26 }], capacity: 1, pauseEnd: 12, seat: true }],
  });
  const hips = scene.getObjectByName('pedestrians hips');
  const shoes = scene.getObjectByName('pedestrians shoes');
  const nose = scene.getObjectByName('pedestrians nose');
  const matrix = new THREE.Matrix4(), player = { x: 0, y: 1.7, z: 0 };
  let tracked = -1, seated = 0, approached = false, passed = false, last;
  for (let tick = 0; tick < 3000 && !passed; tick += 1) {
    pedestrians.update(tick * 0.1, 0.1, player);
    for (let i = 0; i < hips.count; i += 1) {
      if (hips.geometry.getAttribute('instanceFade').getX(i) < 0.9 || tracked >= 0 && i !== tracked) continue;
      hips.getMatrixAt(i, matrix);
      const x = matrix.elements[12], y = matrix.elements[13], z = matrix.elements[14];
      if (last) assert.ok(Math.hypot(x - last.x, y - last.y, z - last.z) < 0.23, 'visitor moved discontinuously');
      if (tracked < 0 && Math.abs(x - 20) < 0.03 && Math.abs(z - 20.54) < 0.03 && y < 0.64) tracked = i;
      if (i !== tracked) continue;
      last = { x, y, z };
      if (!approached) {
        seated += 1;
        assert.ok(Math.abs(y - 0.61) < 0.05, 'hips do not rest at the bench seat');
        nose.getMatrixAt(i, matrix);
        assert.ok(matrix.elements[14] > z + 0.05, 'visitor faces the wrong way');
        for (const side of [0, 1]) {
          shoes.getMatrixAt(i * 2 + side, matrix);
          assert.ok(matrix.elements[13] > 0.03 && matrix.elements[13] < 0.1, 'feet do not rest on the ground');
        }
        assert.ok(pedestrians.obstacles.some((box) => box.minX <= x && box.maxX >= x && box.minZ <= z && box.maxZ >= 21.26), 'the seated collision does not protect the visitor and their standing space');
        if (seated === 10) { player.x = 20; player.z = 22.4; approached = true; }
      } else {
        assert.ok(Math.hypot(x - player.x, z - player.z) > 0.7, 'visitor crossed the player');
        if (z > 23 && Math.abs(x - 20) > 0.4) passed = true;
      }
    }
  }
  assert.ok(seated >= 10, 'nobody sat down');
  assert.ok(passed, 'visitor did not stand and pass the player');
});
