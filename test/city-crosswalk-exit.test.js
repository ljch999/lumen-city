import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createPedestrians } from '../src/city/pedestrians.js';

const center = (box) => ({ x: (box.minX + box.maxX) / 2, z: (box.minZ + box.maxZ) / 2 });

test('a waiting pedestrian clears the crosswalk exit and both pedestrians continue safely', () => {
  let permit = false, open = false, initial = true, time = 0;
  const pedestrians = createPedestrians(new THREE.Scene(), {
    limit: 1079, coastX: 450, obstaclesAt: () => [],
    canSpawn(x, z) {
      if (x <= (initial ? 173.3 : 172.4) || x >= 175 || z <= -173.5 || z >= -96.5) return false;
      if (initial) return [-173.4, -144.6, -125.4, -96.6, -150, -120].some((value) => Math.abs(z - value) < 0.35);
      return Math.abs(z + 173.4) > 0.1 && Math.abs(z + 96.6) > 0.1;
    },
    trafficAspect(axis, x, z) {
      if (open) return 'red';
      if (permit && axis === 'x' && x === 180 && z === -135) { permit = false; return 'red'; }
      return 'green';
    },
  });
  const player = { x: 180, y: 1.7, z: -135 };
  const step = () => {
    pedestrians.update(time += 0.1, 0.1, player);
    if (initial && pedestrians.obstacles.length === 2) initial = false;
  };
  let waitingAtStart = false;
  for (let tick = 0; tick < 2000 && !waitingAtStart; tick += 1) {
    step();
    const positions = pedestrians.obstacles.map(center);
    waitingAtStart = positions.some((p) => Math.abs(p.z + 144.6) < 0.3) && positions.some((p) => Math.abs(p.z + 125.4) < 0.3);
  }
  assert.ok(waitingAtStart, 'pedestrians did not reach both sides of the crossing');
  permit = true;
  let walker;
  for (let tick = 0; tick < 20 && !walker; tick += 1) {
    step();
    walker = pedestrians.obstacles.find((box) => box.signalCrossing?.x === 180 && box.signalCrossing?.z === -135);
  }
  assert.ok(walker, 'no pedestrian entered the crosswalk');
  const start = center(walker), direction = start.z < -135 ? 1 : -1;
  const waiting = pedestrians.obstacles.find((box) => box !== walker && Math.abs(center(box).z - (direction > 0 ? -125.4 : -144.6)) < 0.8);
  assert.ok(waiting, 'no pedestrian was waiting at the exit');
  let previous = start, completed = false;
  for (let tick = 0; tick < 300 && !completed; tick += 1) {
    step();
    const point = center(walker), other = center(waiting);
    assert.ok(Math.hypot(point.x - other.x, point.z - other.z) >= 1.1 - 1e-8, 'pedestrians lost their safety distance');
    assert.ok((point.z - previous.z) * direction >= -0.001, 'the crossing pedestrian was forced to reverse');
    assert.ok(!waiting.signalCrossing, 'the waiting pedestrian entered against the signal');
    completed = !walker.signalCrossing && Math.abs(point.z - (direction > 0 ? -125.4 : -144.6)) < 0.5;
    previous = point;
  }
  assert.ok(completed, 'the crossing pedestrian did not reach the other sidewalk');
  open = true;
  let resumed = false;
  for (let tick = 0; tick < 300 && !resumed; tick += 1) {
    step();
    const point = center(walker), other = center(waiting);
    assert.ok(Math.hypot(point.x - other.x, point.z - other.z) >= 1.1 - 1e-8, 'pedestrians lost their safety distance after passing');
    resumed = direction > 0 ? other.z < -144.4 : other.z > -125.6;
  }
  assert.ok(resumed, 'the waiting pedestrian did not continue after the crossing cleared');
});
