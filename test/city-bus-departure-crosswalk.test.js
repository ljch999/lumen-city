import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createTraffic } from '../src/city/traffic.js';
import { createTrafficSignals } from '../src/city/traffic-signals.js';
import { createBusService } from '../src/city/bus-service.js';
import { createPedestrians } from '../src/city/pedestrians.js';

const noop = () => {};
const context = new Proxy({}, { get: () => noop, set: () => true });
globalThis.document = { createElement: () => ({ getContext: () => context }) };

for (const mode of ['departing', 'arriving']) test(`an ${mode} bus and the pedestrian signal share the same crossing decision`, () => {
  const arriving = mode === 'arriving';
  const scene = new THREE.Scene(), obstacles = [], pedestrians = [];
  const signals = createTrafficSignals(scene, obstacles, []);
  const traffic = createTraffic(new THREE.Scene(), [], { limit: 1079, coastX: 450 });
  traffic.setPedestrianObstacles(pedestrians);
  const stops = [-472.5, -22.5, 382.5].flatMap((z, index) => [-1, 1].map((side) => ({ road: 135, side, z, name: `stop ${index}` })));
  const service = createBusService(new THREE.Scene(), { traffic, stops, obstaclesAt: () => [], pedestrians, groundHeight: () => 0 });
  traffic.vehicles.splice(0, traffic.vehicles.length, ...service.buses.map((bus) => bus.car));
  const player = new THREE.Vector3(112, 1.7, -135), camera = new THREE.PerspectiveCamera();
  camera.position.set(112, 6, -135);
  traffic.update(27, player, camera);
  assert.equal(traffic.aspect('z', 135, -135), 'red');
  const bus = service.buses.find((item) => item.car.direction === -1), car = bus.car;
  Object.assign(car, { fixed: arriving ? 141.35 : 138.4, along: -130.5, parked: !arriving, travelSpeed: 0 });
  Object.assign(car.obstacle, { minX: car.fixed - 1.55, maxX: car.fixed + 1.55, minZ: -136.15, maxZ: -124.85 });
  Object.assign(car.obstacle.trafficMovement, { axis: 'z', road: 135, direction: -1, parked: !arriving, controlled: false, turn: null });
  if (arriving) bus.stops = [{ road: 135, side: 1, z: -130.5, name: 'near crossing' }];
  bus.phase = arriving ? 'running' : 'dwell'; bus.target = bus.stops[0]; bus.lastX = car.fixed; bus.lastZ = car.along;
  obstacles.push(car.obstacle);

  const group = scene.getObjectByName('city traffic signals');
  const stopsMeshes = group.children.filter((mesh) => mesh.name === 'pedestrian stop signals');
  const walks = group.children.filter((mesh) => mesh.name === 'pedestrian walk signals');
  const matrix = new THREE.Matrix4(), color = new THREE.Color();
  let chosen;
  for (let batch = 0; batch < stopsMeshes.length; batch += 1) for (let index = 0; index < stopsMeshes[batch].count; index += 1) {
    stopsMeshes[batch].getMatrixAt(index, matrix);
    const p = new THREE.Vector3().setFromMatrixPosition(matrix);
    const normal = new THREE.Vector3(0, 0, 1).transformDirection(matrix);
    if (p.x > 135 && p.x < 155 && p.z > -155 && p.z < -135 && normal.x > 0.9) chosen = { stop: stopsMeshes[batch], walk: walks[batch], index };
  }
  assert.ok(chosen, 'the crossing signal was not found');
  signals.update(traffic);
  chosen.walk.getColorAt(chosen.index, color);
  assert.equal(color.g > 0.5, !arriving, 'the initial signal does not match the bus state');

  let first = true;
  const people = createPedestrians(new THREE.Scene(), {
    limit: 1079, coastX: 450, obstaclesAt: () => [car.obstacle],
    trafficAspect: (axis, x, z) => traffic.aspect(axis, x, z),
    canSpawn(x, z) {
      if (z < -145 || z > -143) return false;
      if (!first) return x > 97.5 && x < 172.5;
      return Math.abs(x - 173.4) < 0.2 || Math.abs(x - 144.6) < 0.2 || x > 152.5 && x < 153.5;
    },
  });
  let pedestrian, started = false;
  for (let tick = 0; tick < 230; tick += 1) {
    if (tick === 159) {
      if (!arriving) bus.phase = 'leaving';
      service.update(0.05, player, camera);
      assert.equal(car.parked, arriving, 'the bus did not change state');
      signals.update(traffic);
      chosen.walk.getColorAt(chosen.index, color);
      assert.equal(color.g > 0.5, arriving, 'the signal did not detect the changed bus state');
    }
    people.update(tick * 0.05, 0.05, player, camera.position); first = false;
    pedestrian ||= people.obstacles[0];
    if (pedestrian?.signalCrossing) {
      const { x, z, axis } = pedestrian.signalCrossing;
      assert.deepEqual({ x, z, axis }, { x: 135, z: -135, axis: 'z' }, 'the pedestrian reached a different crossing');
      assert.ok((pedestrian.minZ + pedestrian.maxZ) / 2 < -135, 'the pedestrian reached the opposite side');
      assert.ok(arriving && tick >= 159, `a pedestrian entered on frame ${tick} while the signal stopped entry`);
      started = true;
      break;
    }
  }
  assert.ok(pedestrian, 'no pedestrian reached the crossing');
  assert.equal(started, arriving, 'the pedestrian did not follow the changed bus state');
});
