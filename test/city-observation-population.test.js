import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createPedestrians } from '../src/city/pedestrians.js';
import { createWaterfrontCyclists } from '../src/city/waterfront-cyclists.js';

const center = (box) => ({ x: (box.minX + box.maxX) / 2, z: (box.minZ + box.maxZ) / 2 });
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function pedestrianFixture(options = {}) {
  const scene = new THREE.Scene();
  const pedestrians = createPedestrians(scene, { limit: 1000, coastX: 1000, obstaclesAt: () => [], trafficAspect: () => 'red', ...options });
  return { scene, pedestrians };
}
function run(pedestrians, seconds, player, viewer = player) {
  for (let tick = 0; tick < seconds * 10; tick += 1) pedestrians.update(tick / 10, 0.1, player, viewer);
}

test('a distant observer receives a share of pedestrians while the player keeps a local population', () => {
  const { pedestrians } = pedestrianFixture(), player = { x: 0, y: 1.7, z: 0 }, viewer = { x: 400, y: 1.7, z: 400 };
  run(pedestrians, 5, player);
  const before = pedestrians.obstacles.filter((box) => distance(center(box), player) < 140).length;
  const positions = new Map(pedestrians.obstacles.map((box) => [box, center(box)]));
  assert.ok(before >= 40, `too few pedestrians near the player: ${before}`);
  run(pedestrians, 5, player, viewer);
  const local = pedestrians.obstacles.filter((box) => distance(center(box), player) < 140);
  const nearPlayer = local.length;
  const nearViewer = pedestrians.obstacles.filter((box) => distance(center(box), viewer) < 140).length;
  assert.ok(nearPlayer >= 28, `remote observing removed the player's crowd: ${nearPlayer}`);
  const retained = local.filter((box) => positions.has(box) && distance(center(box), positions.get(box)) < 8);
  assert.ok(retained.length >= 28, `remote observing replaced nearby pedestrians: ${retained.length}`);
  assert.ok(nearViewer >= 10 && nearViewer <= 16, `observer crowd outside the intended share: ${nearViewer}`);
  run(pedestrians, 5, player);
  assert.ok(pedestrians.obstacles.filter((box) => distance(center(box), player) < 140).length >= 40, 'returning did not restore the local crowd');
  assert.equal(pedestrians.obstacles.filter((box) => distance(center(box), viewer) < 140).length, 0, 'remote crowd remained after return');
});

test('a ground-level observer sees pedestrians when the player is high above the same location', () => {
  const { pedestrians } = pedestrianFixture(), player = { x: 0, y: 200, z: 0 }, viewer = { x: 0, y: 1.7, z: 0 };
  run(pedestrians, 5, player, viewer);
  assert.ok(pedestrians.obstacles.length >= 40, `the player's altitude suppressed ground pedestrians: ${pedestrians.obstacles.length}`);
  player.y = 1.7;
  viewer.y = 200;
  run(pedestrians, 3, player, viewer);
  assert.ok(pedestrians.obstacles.length >= 40, 'an overhead observer removed the crowd near the ground player');
});

test('spawned observers do not appear on the real player even when a remote route crosses the player', () => {
  const viewer = { x: 105, y: 1.7, z: 0 };
  for (const height of [1.7, 3.4, 3.6]) {
    const player = { x: 0, y: height, z: 0 };
    const { pedestrians } = pedestrianFixture({ canSpawn: () => false, routes: [{ points: [{ x: 0, z: 0 }, { x: 0.5, z: 0 }], capacity: 1 }] });
    run(pedestrians, 10, player, viewer);
    assert.equal(pedestrians.obstacles.length, 0, `a pedestrian spawned onto the player at eye height ${height}`);
  }
  const player = { x: 0, y: 3.8, z: 0 };
  const { pedestrians } = pedestrianFixture({ canSpawn: () => false, routes: [{ points: [{ x: 0, z: 0 }, { x: 0.5, z: 0 }], capacity: 1 }] });
  run(pedestrians, 10, player, viewer);
  assert.equal(pedestrians.obstacles.length, 1, 'a player safely above the route prevented pedestrian spawning');
});

test('pedestrians avoid the player while the observer itself is not a collision obstacle', () => {
  const player = { x: 0, y: 1.7, z: 0 }, viewer = { x: 400, y: 1.7, z: 0 };
  const { pedestrians } = pedestrianFixture({ canSpawn: () => false, routes: [
    { points: [{ x: -25, z: 0 }, { x: 25, z: 0 }], capacity: 1 },
    { points: [{ x: 375, z: 0 }, { x: 425, z: 0 }], capacity: 1 },
  ] });
  let playerMinimum = Infinity, viewerMinimum = Infinity;
  for (let tick = 0; tick < 1400; tick += 1) {
    pedestrians.update(tick * 0.1, 0.1, player, viewer);
    for (const box of pedestrians.obstacles) {
      const position = center(box);
      if (distance(position, player) < 100) playerMinimum = Math.min(playerMinimum, distance(position, player));
      if (distance(position, viewer) < 100) viewerMinimum = Math.min(viewerMinimum, distance(position, viewer));
    }
  }
  assert.ok(playerMinimum >= 0.79 && playerMinimum < 5, `pedestrian did not safely approach the player: ${playerMinimum}`);
  assert.ok(viewerMinimum < 0.4, `pedestrian treated the camera as an obstacle: ${viewerMinimum}`);
});

test('a bus passenger remains active while both player and observer move away', () => {
  const scene = new THREE.Scene(), first = { road: 0, z: 0, side: 1 }, next = { road: 0, z: 45, side: 1 };
  const bus = { model: { group: new THREE.Group() }, phase: 'dwell', doors: 1, target: first, stops: [first, next],
    car: { road: 0, direction: 1, obstacle: { minX: -1.5, maxX: 1.5, minZ: -5, maxZ: 5 } }, riders: [], exchange: null };
  const pedestrians = createPedestrians(scene, { limit: 1000, coastX: 1000, obstaclesAt: () => [], trafficAspect: () => 'red', canSpawn: () => false,
    routes: [{ points: [{ x: 3, z: 25 }, { x: 3, z: 0.42 }], capacity: 1, pauseEnd: 20, seat: true, capacityGroup: '0:0:1' }] });
  const player = { x: 12, y: 1.7, z: 0 };
  pedestrians.connectBusService({ buses: [bus] });
  for (let tick = 0; tick < 3000 && bus.riders[0]?.transit.phase !== 'ride'; tick += 1) pedestrians.update(tick / 10, 0.1, player);
  const passenger = bus.riders[0];
  assert.equal(passenger?.transit.phase, 'ride', 'no passenger boarded');
  bus.phase = 'running';
  player.x = 500; player.z = 500;
  const viewer = { x: -500, y: 1.7, z: -500 };
  for (let tick = 0; tick < 60; tick += 1) {
    bus.model.group.position.z += 0.1;
    pedestrians.update(tick / 10, 0.1, player, viewer);
    assert.ok(bus.riders.includes(passenger), 'the bus lost its passenger while observed from elsewhere');
    assert.ok(passenger.opacity > 0.95, 'the passenger faded away while riding');
  }
});

test('waterfront cyclist visibility follows the observer while avoidance follows the player', () => {
  const scene = new THREE.Scene(), vehicles = [];
  const cyclists = createWaterfrontCyclists(scene, { centerX: 0, minZ: -100, maxZ: 100, obstaclesAt: () => vehicles, pedestrians: [], groundHeight: () => 0,
    registerObstacle(box) { vehicles.push(box); } });
  const player = { x: 800, y: 1.7, z: 800 }, viewer = { x: 0, y: 1.7, z: -75 };
  cyclists.update(0.05, player, viewer);
  const groups = scene.children.filter((item) => item.name === 'waterfront cyclist');
  assert.ok(groups.some((group) => group.visible), 'cyclist near observer was hidden by distant player');
  const bike = groups[0], start = bike.position.z;
  viewer.x = bike.position.x; viewer.z = bike.position.z + 4;
  for (let tick = 0; tick < 100; tick += 1) cyclists.update(0.05, player, viewer);
  assert.ok(bike.position.z > start + 4.5, 'the cyclist stopped for the camera');
  const next = bike.position.z;
  player.x = bike.position.x; player.z = next + 4;
  for (let tick = 0; tick < 100; tick += 1) cyclists.update(0.05, player, viewer);
  assert.ok(bike.position.z < player.z - 1.3, 'the cyclist crossed the real player');
  viewer.x = 800; viewer.z = 800;
  cyclists.update(0.05, player, viewer);
  assert.ok(groups.every((group) => !group.visible), 'distant cyclists stayed visible');
});
