import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { isWalkable } from '../src/city/navigation.js';
import { createTransitStops } from '../src/city/transit-stops.js';

const noop = () => {};
const context = new Proxy({
  createLinearGradient: () => ({ addColorStop: noop }),
  createRadialGradient: () => ({ addColorStop: noop }),
  measureText: (text) => ({ width: text.length * 9 }),
}, {
  get: (target, key) => key in target ? target[key] : noop,
  set: (target, key, value) => (target[key] = value, true),
});
globalThis.document = { baseURI: new URL('../', import.meta.url).href, createElement: (type) => type === 'canvas' ? { getContext: () => context } : {} };
globalThis.window = {};
THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
GLTFLoader.prototype.loadAsync = async function (url) {
  const bytes = fs.readFileSync(fileURLToPath(url).replace('/city-assets/', '/public/city-assets/'));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
};

function worldPoint(stop, x, z) {
  const sin = Math.sin(stop.rotation), cos = Math.cos(stop.rotation);
  return { x: stop.x + cos * x + sin * z, z: stop.z - sin * x + cos * z };
}

test('transit shelters leave landmark street entrances open', async () => {
  const { loadTreeModels } = await import('../src/city/realistic-trees.js');
  const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
  const { createCity } = await import('../src/city/world.js');
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const city = createCity(new THREE.Scene());
  const locations = [
    ['cityHotel', [[1, 0], [-1, 0], [0, 1], [0, -1]]],
    ['shoppingArcade', [[1, 0], [-1, 0], [0, 1], [0, -1]]],
    ['ecoPavilion', [[0, 1], [0, -1]]],
    ['library', [[0, -1]]],
  ];
  for (const [type, directions] of locations) {
    const building = city.buildings.find((item) => item.type === type);
    assert.ok(building, `${type} is missing`);
    for (const [dx, dz] of directions) for (let distance = 12; distance <= 22; distance += 0.1) {
      for (const offset of [-1.5, 0, 1.5]) {
        const x = building.x + dx * distance - dz * offset;
        const z = building.z + dz * distance + dx * offset;
        const shelters = city.nearbyObstacles(x, z).filter((box) => box.kind === 'transit-stop');
        assert.ok(isWalkable(x, z, shelters, city.limit), `${type} entrance blocked by a transit shelter at ${x}, ${z}`);
      }
    }
  }
});

test('each transit shelter stays reachable without blocking the sidewalk in the complete city', async () => {
  const { loadTreeModels } = await import('../src/city/realistic-trees.js');
  const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
  const { createCity } = await import('../src/city/world.js');
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const cityScene = new THREE.Scene();
  const city = createCity(cityScene);
  assert.ok(cityScene.getObjectByName('city transit stops'));
  assert.equal(city.obstacles.filter((box) => box.kind === 'transit-stop').length, 80);
  const fixed = city.obstacles.filter((box) => box.kind !== 'vehicle' && box.kind !== 'transit-stop');
  const scene = new THREE.Scene();
  const transit = createTransitStops(scene, fixed, city.buildings);
  assert.equal(transit.stops.length, 20);
  for (const stop of transit.stops) {
    const walkable = (x, z) => {
      const point = worldPoint(stop, x, z);
      const obstacles = city.nearbyObstacles(point.x, point.z).filter((box) => box.kind !== 'vehicle');
      return city.groundHeight(point.x, point.z) !== null && isWalkable(point.x, point.z, obstacles, city.limit);
    };
    for (let z = 2; z >= 0.5; z -= 0.05) assert.ok(walkable(0, z), `${stop.name}: entrance blocked at ${z}`);
    for (let x = -2.45; x <= 2.45; x += 0.05) assert.ok(walkable(x, 1.45), `${stop.name}: sidewalk blocked at ${x}`);
    assert.equal(walkable(0, -0.74), false, `${stop.name}: back wall missing`);
    assert.equal(walkable(0, -0.2), false, `${stop.name}: bench missing`);
    assert.equal(walkable(2.2, 0), false, `${stop.name}: side wall missing`);
  }
  assert.equal(transit.routes.length, city.map.busStops.length * 2);
  for (const route of transit.routes) {
    const endpoint = route.points.at(-1);
    assert.ok(city.map.busStops.some((stop) => {
      const p = worldPoint(stop, 0, 0.42);
      return Math.hypot(endpoint.x - p.x, endpoint.z - p.z) < 0.01;
    }), 'the walking route does not match an actual C1 stop');
    for (let i = 1; i < route.points.length; i += 1) {
      const a = route.points[i - 1], b = route.points[i];
      const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.15);
      for (let step = 0; step <= steps; step += 1) {
        const x = THREE.MathUtils.lerp(a.x, b.x, step / steps), z = THREE.MathUtils.lerp(a.z, b.z, step / steps);
        const obstacles = city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle');
        assert.ok(city.groundHeight(x, z) !== null && isWalkable(x, z, obstacles, city.limit), `waiting route is blocked at ${x}, ${z}: ${JSON.stringify(obstacles.filter((box) => !isWalkable(x, z, [box], city.limit)))}`);
      }
    }
  }
  const hips = cityScene.getObjectByName('pedestrians hips');
  const matrix = new THREE.Matrix4(), camera = new THREE.PerspectiveCamera();
  let time = 0, busStopped = false;
  for (const stop of city.map.busStops.filter((item) => item.side === 1)) {
    const seat = worldPoint(stop, 0, -0.3);
    const player = { ...worldPoint(stop, -7, 1.45), y: 1.7 };
    camera.position.set(player.x, player.y + 2, player.z + 4);
    let seated = false;
    for (let tick = 0; tick < 1700; tick += 1) {
      time += 0.2;
      city.update(time, 0.2, player, camera.position, camera);
      for (const bus of city.busService.buses) {
        if (bus.phase === 'dwell') busStopped = true;
        const vehicle = bus.car.obstacle;
        for (const person of city.pedestrianObstacles) {
          assert.ok(vehicle.maxX <= person.minX || vehicle.minX >= person.maxX || vehicle.maxZ <= person.minZ || vehicle.minZ >= person.maxZ, 'a bus passed through a pedestrian');
        }
      }
      for (let i = 0; i < hips.count; i += 1) {
        if (hips.geometry.getAttribute('instanceFade').getX(i) < 0.9) continue;
        hips.getMatrixAt(i, matrix);
        if (Math.hypot(matrix.elements[12] - seat.x, matrix.elements[14] - seat.z) < 0.04 && matrix.elements[13] < 0.68) seated = true;
      }
    }
    assert.ok(seated, `${stop.name} never had a visible person waiting`);
  }
  assert.ok(busStopped, 'no bus stopped during the city simulation');
  const group = scene.getObjectByName('city transit stops');
  const lights = group.children.filter((child) => child.isPointLight);
  const point = transit.stops[0];
  transit.update({ x: point.x, y: 2.5, z: point.z }, 1);
  assert.equal(lights.filter((light) => light.visible && light.intensity > 0).length, 2);
  transit.update({ x: point.x, y: 2.5, z: point.z }, 0);
  assert.ok(lights.every((light) => !light.visible && light.intensity === 0));
  transit.update({ x: point.x, y: 500, z: point.z }, 1);
  assert.ok(lights.every((light) => !light.visible && light.intensity === 0));
});
