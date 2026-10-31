import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { isWalkable } from '../src/city/navigation.js';
import { createPedestrians } from '../src/city/pedestrians.js';
import { createTransitStops } from '../src/city/transit-stops.js';

const noop = () => {};
const context = new Proxy({ measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop,
  set: (target, key, value) => (target[key] = value, true),
});
globalThis.document = { createElement: () => ({ getContext: () => context }) };

function point(stop, x, z) {
  const sin = Math.sin(stop.rotation), cos = Math.cos(stop.rotation);
  return { x: stop.x + cos * x + sin * z, z: stop.z - sin * x + cos * z };
}

test('a C1 passenger walks to the shelter bench, waits, and stands for the player', () => {
  const scene = new THREE.Scene(), fixed = [];
  const transit = createTransitStops(scene, fixed, []);
  const stop = transit.stops.find((item) => item.road === 135 && item.side === 1);
  const seat = point(stop, 0, -0.3), waiting = point(stop, 0, 0.42);
  const routes = transit.routes.filter((item) => Math.hypot(item.points.at(-1).x - waiting.x, item.points.at(-1).z - waiting.z) < 0.01);
  assert.equal(routes.length, 2, 'the served stop is not reachable from both directions');
  const pedestrians = createPedestrians(scene, {
    limit: 1079, coastX: 450, obstaclesAt: () => fixed, trafficAspect: () => 'red', canSpawn: () => false,
    routes,
  });
  const hips = scene.getObjectByName('pedestrians hips');
  const nose = scene.getObjectByName('pedestrians nose');
  const matrix = new THREE.Matrix4(), player = { ...point(stop, 7, 1.45), y: 1.7 };
  const seats = fixed.filter((box) => box.kind === 'transit-stop' && seat.x > box.minX && seat.x < box.maxX && seat.z > box.minZ && seat.z < box.maxZ);
  assert.equal(seats.length, 1, 'the waiting seat must have one collision box');
  const seatBox = seats[0], pathX = seat.x - waiting.x, pathZ = seat.z - waiting.z, pathLength = Math.hypot(pathX, pathZ);
  let tracked = -1, seated = 0, stood = false, last = null, seatingOverlaps = 0;
  for (let tick = 0; tick < 3500 && !stood; tick += 1) {
    pedestrians.update(tick * 0.1, 0.1, player);
    assert.ok(pedestrians.obstacles.length <= 1, 'the bench has more than one person assigned');
    for (const box of pedestrians.obstacles) {
      const x = (box.minX + box.maxX) / 2, z = (box.minZ + box.maxZ) / 2;
      const hits = fixed.filter((obstacle) => !isWalkable(x, z, [obstacle], 1079));
      if (hits.length) {
        let intentionalSeat = false;
        for (let i = 0; i < hips.count; i += 1) {
          if (hips.geometry.getAttribute('instanceFade').getX(i) < 0.01) continue;
          hips.getMatrixAt(i, matrix);
          const px = matrix.elements[12], py = matrix.elements[13], pz = matrix.elements[14];
          const lateral = Math.abs((px - waiting.x) * pathZ - (pz - waiting.z) * pathX) / pathLength;
          const progress = ((px - waiting.x) * pathX + (pz - waiting.z) * pathZ) / (pathLength * pathLength);
          intentionalSeat ||= Math.hypot(px - x, pz - z) <= 0.4 && Math.hypot(px - seat.x, pz - seat.z) <= 0.68 &&
            py >= 0.5 && py <= 1 && lateral <= 0.04 && progress >= 0 && progress <= 1.01;
        }
        assert.ok(intentionalSeat && hits.every((obstacle) => obstacle === seatBox), 'the person walked through the shelter');
        seatingOverlaps += 1;
      }
      assert.ok(Math.hypot(x - player.x, z - player.z) > 0.7, 'the person walked through the player');
    }
    for (let i = 0; i < hips.count; i += 1) {
      if (hips.geometry.getAttribute('instanceFade').getX(i) < 0.9 || tracked >= 0 && i !== tracked) continue;
      hips.getMatrixAt(i, matrix);
      const x = matrix.elements[12], y = matrix.elements[13], z = matrix.elements[14];
      if (tracked >= 0 && last) assert.ok(Math.hypot(x - last.x, y - last.y, z - last.z) < 0.25, 'the person jumped between positions');
      if (tracked < 0 && Math.hypot(x - seat.x, z - seat.z) < 0.03 && y < 0.68) tracked = i;
      if (i !== tracked) continue;
      last = { x, y, z };
      if (!seated) {
        nose.getMatrixAt(i, matrix);
        const outward = point(stop, 0, 1);
        assert.ok((matrix.elements[12] - x) * (outward.x - stop.x) + (matrix.elements[14] - z) * (outward.z - stop.z) > 0, 'the seated person does not face the street');
      }
      if (seated < 10) {
        assert.ok(Math.hypot(x - seat.x, z - seat.z) < 0.04 && y < 0.68, 'the person did not stay seated');
        seated += 1;
        if (seated === 10) Object.assign(player, point(stop, 0, 1.6));
      } else if (y > 0.8 && Math.hypot(x - seat.x, z - seat.z) > 0.3) stood = true;
    }
  }
  assert.ok(seated >= 10, 'no person sat on the shelter bench');
  assert.ok(stood, 'the person did not stand when the player approached');
  assert.ok(seatingOverlaps > 0, 'the seating overlap check was not exercised');
});

test('a passenger waits for a nearby blocked bus but eventually leaves if it stays blocked', () => {
  const scene = new THREE.Scene(), fixed = [];
  const transit = createTransitStops(scene, fixed, []);
  const stop = transit.stops.find((item) => item.road === 135 && item.side === 1);
  const seat = point(stop, 0, -0.3), waiting = point(stop, 0, 0.42);
  const routes = transit.routes.filter((item) => Math.hypot(item.points.at(-1).x - waiting.x, item.points.at(-1).z - waiting.z) < 0.01);
  const pedestrians = createPedestrians(scene, {
    limit: 1079, coastX: 450, obstaclesAt: () => fixed, trafficAspect: () => 'red', canSpawn: () => false, routes,
  });
  pedestrians.connectBusService({ buses: [{ target: stop, stops: [stop, {}], phase: 'running', riders: [],
    car: { direction: -1, along: stop.z + 5 } }] });
  const hips = scene.getObjectByName('pedestrians hips'), matrix = new THREE.Matrix4();
  const player = { ...point(stop, 7, 1.45), y: 1.7 };
  let tracked = -1, seatedAt, leftAt;
  for (let tick = 0; tick < 1500 && leftAt === undefined; tick += 1) {
    pedestrians.update(tick * 0.1, 0.1, player);
    for (let i = 0; i < hips.count; i += 1) {
      if (hips.geometry.getAttribute('instanceFade').getX(i) < 0.9 || tracked >= 0 && i !== tracked) continue;
      hips.getMatrixAt(i, matrix);
      const x = matrix.elements[12], y = matrix.elements[13], z = matrix.elements[14];
      if (tracked < 0 && Math.hypot(x - seat.x, z - seat.z) < 0.03 && y < 0.68) {
        tracked = i;
        seatedAt = tick * 0.1;
      } else if (i === tracked && y > 0.8 && Math.hypot(x - seat.x, z - seat.z) > 0.3) leftAt = tick * 0.1;
    }
  }
  assert.ok(seatedAt !== undefined && leftAt !== undefined, 'the passenger did not wait and leave');
  assert.ok(leftAt - seatedAt > 35 && leftAt - seatedAt < 65, `blocked bus held the passenger for ${leftAt - seatedAt} seconds`);
});
