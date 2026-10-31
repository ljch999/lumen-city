import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createTraffic, SIGNAL_INTERSECTIONS } from '../src/city/traffic.js';
import { createTrafficSignals } from '../src/city/traffic-signals.js';

const noop = () => {};
const context = new Proxy({}, { get: () => noop, set: () => true });
globalThis.document = { createElement: () => ({ getContext: () => context }) };

test('pedestrian signals face their crossing and follow the corresponding vehicle phase', () => {
  const scene = new THREE.Scene(), obstacles = [];
  const signals = createTrafficSignals(scene, obstacles, []);
  const traffic = createTraffic(new THREE.Scene(), [], { limit: 1079, coastX: 450 });
  traffic.vehicles.length = 0;
  traffic.setPedestrianObstacles([]);
  const camera = new THREE.PerspectiveCamera();
  const player = { x: 5000, y: 1.7, z: 5000 };
  const group = scene.getObjectByName('city traffic signals');
  const stopMeshes = group.children.filter((mesh) => mesh.name === 'pedestrian stop signals');
  const walkMeshes = group.children.filter((mesh) => mesh.name === 'pedestrian walk signals');
  assert.ok(stopMeshes.length > 0 && stopMeshes.length === walkMeshes.length, 'pedestrian signals are missing');
  const matrix = new THREE.Matrix4(), light = new THREE.Color();
  for (const elapsed of [0, 7, 9, 5, 15, 8]) {
    traffic.update(elapsed, player, camera);
    signals.update(traffic);
    let shown = 0;
    for (let batch = 0; batch < stopMeshes.length; batch += 1) {
      const stop = stopMeshes[batch], walk = walkMeshes[batch];
      assert.equal(stop.count, walk.count);
      for (let i = 0; i < stop.count; i += 1) {
        stop.getMatrixAt(i, matrix);
        const position = new THREE.Vector3().setFromMatrixPosition(matrix);
        const normal = new THREE.Vector3(0, 0, 1).transformDirection(matrix);
        const junction = SIGNAL_INTERSECTIONS.reduce((best, candidate) =>
          Math.hypot(candidate.x - position.x, candidate.z - position.z) < Math.hypot(best.x - position.x, best.z - position.z) ? candidate : best);
        assert.ok(Math.hypot(junction.x - position.x, junction.z - position.z) < 22, 'a signal is away from its intersection');
        const axis = Math.abs(normal.x) > 0.9 ? 'x' : 'z';
        const expected = i % 2 ? -1 : 1;
        assert.ok(axis === 'x' ? Math.sign(normal.x) === expected * Math.sign(position.x - junction.x) : Math.sign(normal.z) === expected * Math.sign(position.z - junction.z),
          'a crossing approach cannot see its signal');
        const crossingTraffic = axis === 'x' ? 'z' : 'x';
        const mayCross = traffic.aspect(crossingTraffic, junction.x, junction.z) === 'red';
        stop.getColorAt(i, light); const stopLit = light.r > 0.5;
        walk.getColorAt(i, light); const walkLit = light.g > 0.5;
        assert.equal(walkLit, mayCross, `walking signal disagrees with ${crossingTraffic} traffic at (${junction.x}, ${junction.z})`);
        assert.equal(stopLit, !mayCross, `stop signal disagrees with ${crossingTraffic} traffic at (${junction.x}, ${junction.z})`);
        shown += 1;
      }
    }
    assert.ok(shown > 800, 'intersections lack pedestrian signals');
  }
});

test('a crossing signal waits for a vehicle in the crosswalk and clears again after it leaves', () => {
  const scene = new THREE.Scene(), obstacles = [];
  const signals = createTrafficSignals(scene, obstacles, []);
  const traffic = createTraffic(new THREE.Scene(), [], { limit: 1079, coastX: 450 });
  traffic.vehicles.length = 0;
  traffic.setPedestrianObstacles([]);
  const matrix = new THREE.Matrix4(), color = new THREE.Color();
  const group = scene.getObjectByName('city traffic signals');
  const stops = group.children.filter((mesh) => mesh.name === 'pedestrian stop signals');
  const walks = group.children.filter((mesh) => mesh.name === 'pedestrian walk signals');
  let chosen;
  for (let batch = 0; batch < stops.length; batch += 1) for (let i = 0; i < stops[batch].count; i += 1) {
    stops[batch].getMatrixAt(i, matrix);
    const p = new THREE.Vector3().setFromMatrixPosition(matrix);
    const normal = new THREE.Vector3(0, 0, 1).transformDirection(matrix);
    if (p.x > 9 && p.x < 15 && p.z > 9 && p.z < 15 && normal.z > 0.9) chosen = { stop: stops[batch], walk: walks[batch], index: i };
  }
  assert.ok(chosen, 'missing south approach signal');
  const state = () => {
    chosen.stop.getColorAt(chosen.index, color); const red = color.r, amber = color.g;
    chosen.walk.getColorAt(chosen.index, color); return { red, amber, green: color.g };
  };
  signals.update(traffic);
  assert.ok(state().green > 0.5 && state().red < 0.5, 'clear crosswalk did not permit entry');
  const vehicle = { minX: 9, maxX: 10, minZ: -0.5, maxZ: 0.5, kind: 'player-vehicle' };
  obstacles.push(vehicle);
  signals.update(traffic);
  assert.ok(state().green < 0.5 && state().red > 0.5 && state().amber > 0.4, 'occupied crosswalk did not show waiting');
  Object.assign(vehicle, { minX: 90, maxX: 91, minZ: 90, maxZ: 91 });
  signals.update(traffic);
  assert.ok(state().green > 0.5 && state().red < 0.5, 'signal did not clear when the vehicle left');
  Object.assign(vehicle, { minX: 14, maxX: 17, minZ: -25, maxZ: -21, kind: 'vehicle',
    trafficMovement: { controlled: false, parked: false, turn: { x: 0, z: 0, progress: 0,
      samples: [{ minX: 9, maxX: 10, minZ: -0.5, maxZ: 0.5 }] } } });
  signals.update(traffic);
  assert.ok(state().green < 0.5 && state().amber > 0.4, 'reserved turning path did not hold the signal');
  Object.assign(vehicle, { minX: -1, maxX: 1, minZ: -1, maxZ: 1,
    trafficMovement: { axis: 'x', road: 0, direction: 1, parked: true, controlled: false, turn: null } });
  const bus = { obstacle: vehicle, axis: 'x', road: 0, direction: 1, parked: false, controlled: false, turn: null, plan: null };
  traffic.vehicles.push(bus);
  signals.update(traffic);
  assert.ok(state().green < 0.5 && state().amber > 0.4, 'a bus moving after its earlier traffic update did not hold the signal');
  assert.equal(vehicle.trafficMovement.parked, true, 'signal rendering changed the traffic snapshot');
  bus.parked = true;
  vehicle.trafficMovement.parked = false;
  signals.update(traffic);
  assert.ok(state().green > 0.5, 'a stopped bus outside the crossing incorrectly held the signal');
  assert.equal(vehicle.trafficMovement.parked, false, 'signal rendering changed the traffic snapshot');
  traffic.vehicles.pop();
  Object.assign(vehicle, { minX: 90, maxX: 91, minZ: 90, maxZ: 91 });
  traffic.update(20.1, { x: 5000, y: 1.7, z: 5000 }, new THREE.PerspectiveCamera());
  signals.update(traffic);
  assert.ok(state().green < 0.5 && state().red > 0.5 && state().amber < 0.3, 'signal did not stop entry for crossing traffic');
});

test('a blocked crosswalk changes the signs on both approaches without blocking its parallel crossing', () => {
  const scene = new THREE.Scene(), obstacles = [];
  const signals = createTrafficSignals(scene, obstacles, []);
  const traffic = { vehicles: [], redAxis: 'x', aspect(axis) { return axis === this.redAxis ? 'red' : 'green'; } };
  const group = scene.getObjectByName('city traffic signals');
  const stops = group.children.filter((mesh) => mesh.name === 'pedestrian stop signals');
  const walks = group.children.filter((mesh) => mesh.name === 'pedestrian walk signals');
  const matrix = new THREE.Matrix4(), color = new THREE.Color();
  const vehicle = { kind: 'vehicle', trafficMovement: { parked: true, controlled: false } };
  obstacles.push(vehicle);
  for (const axis of ['x', 'z']) for (const side of [-1, 1]) {
    traffic.redAxis = axis === 'x' ? 'z' : 'x';
    const lateral = side * 9.5;
    Object.assign(vehicle, axis === 'z'
      ? { minX: lateral - 0.4, maxX: lateral + 0.4, minZ: -0.4, maxZ: 0.4 }
      : { minX: -0.4, maxX: 0.4, minZ: lateral - 0.4, maxZ: lateral + 0.4 });
    signals.update(traffic);
    let blocked = 0, clear = 0;
    for (let batch = 0; batch < stops.length; batch += 1) for (let i = 0; i < stops[batch].count; i += 1) {
      stops[batch].getMatrixAt(i, matrix);
      const p = new THREE.Vector3().setFromMatrixPosition(matrix);
      const normal = new THREE.Vector3(0, 0, 1).transformDirection(matrix);
      const signAxis = Math.abs(normal.x) > 0.9 ? 'x' : 'z';
      if (signAxis !== axis || Math.abs(p.x) > 16 || Math.abs(p.z) > 16) continue;
      const signSide = Math.sign(axis === 'z' ? p.x : p.z);
      stops[batch].getColorAt(i, color); const amber = color.g > 0.4;
      walks[batch].getColorAt(i, color); const walking = color.g > 0.5;
      assert.equal(amber, signSide === side, `${axis} crossing sign missed the blocked side`);
      assert.equal(walking, signSide !== side, `${axis} crossing sign blocked the clear side`);
      if (signSide === side) blocked += 1; else clear += 1;
    }
    assert.equal(blocked, 4, 'the blocked crossing must be visible from both sides');
    assert.equal(clear, 4, 'the parallel crossing must remain available');
  }
});

test('coastal corner signals serve only the two roads and marked crossings', () => {
  const scene = new THREE.Scene();
  createTrafficSignals(scene, [], []);
  const group = scene.getObjectByName('city traffic signals'), matrix = new THREE.Matrix4();
  for (const junctionZ of [-1035, -990]) {
    const inner = junctionZ === -1035 ? 1 : -1;
    const near = (point) => Math.abs(point.x - 435) < 12 && Math.abs(point.z - junctionZ) < 12;
    const bases = [];
    for (const mesh of group.children.filter((item) => item.name === 'traffic signal bases')) {
      for (let i = 0; i < mesh.count; i += 1) {
        mesh.getMatrixAt(i, matrix);
        const p = new THREE.Vector3().setFromMatrixPosition(matrix);
        if (near(p)) bases.push(p);
      }
    }
    assert.equal(bases.length, 4, 'the coastal corner is missing a pole');
    const counts = { x: 0, z: 0 };
    for (const mesh of group.children.filter((item) => item.name === 'pedestrian stop signals')) {
      for (let i = 0; i < mesh.count; i += 1) {
        mesh.getMatrixAt(i, matrix);
        const p = new THREE.Vector3().setFromMatrixPosition(matrix);
        if (!near(p)) continue;
        const normal = new THREE.Vector3(0, 0, 1).transformDirection(matrix);
        const axis = Math.abs(normal.x) > 0.9 ? 'x' : 'z';
        assert.ok(axis === 'z' ? p.x < 435 : Math.sign(p.z - junctionZ) === inner,
          `pedestrian signal faces a missing road at ${p.x},${p.z}`);
        counts[axis] += 1;
      }
    }
    assert.deepEqual(counts, { x: 4, z: 4 });
    const approaches = { x: 0, z: 0 };
    for (const mesh of group.children.filter((item) => item.name === 'traffic signal bulbs')) {
      for (let i = 0; i < mesh.count; i += 3) {
        mesh.getMatrixAt(i, matrix);
        const p = new THREE.Vector3().setFromMatrixPosition(matrix);
        if (!near(p)) continue;
        const pole = bases.reduce((best, candidate) =>
          Math.hypot(candidate.x - p.x, candidate.z - p.z) < Math.hypot(best.x - p.x, best.z - p.z) ? candidate : best);
        const axis = Math.abs(p.x - pole.x) > Math.abs(p.z - pole.z) ? 'x' : 'z';
        assert.ok(axis === 'x' ? pole.x < 435 : Math.sign(pole.z - junctionZ) === inner,
          `vehicle signal faces a missing road at ${p.x},${p.z}`);
        approaches[axis] += 1;
      }
    }
    assert.deepEqual(approaches, { x: 2, z: 2 });
  }
});
