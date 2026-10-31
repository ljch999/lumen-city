import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createAuraCafe, createAuraCafeProxy, setAuraCafeLighting } from '../src/city/aura-cafe.js';
import { createPedestrians } from '../src/city/pedestrians.js';
import { isWalkable } from '../src/city/navigation.js';

const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop,
  set: (target, key, value) => (target[key] = value, true),
});
globalThis.document = { baseURI: new URL('../', import.meta.url).href, createElement: () => ({ getContext: () => context }) };
globalThis.window = {};
THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
GLTFLoader.prototype.loadAsync = async function (url) {
  const bytes = fs.readFileSync(fileURLToPath(url).replace('/city-assets/', '/public/city-assets/'));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
};

function sampleRoute(route, visit) {
  for (let i = 1; i < route.points.length; i += 1) {
    const a = route.points[i - 1], b = route.points[i], count = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
    for (let j = 0; j <= count; j += 1) visit(THREE.MathUtils.lerp(a.x, b.x, j / count), THREE.MathUtils.lerp(a.z, b.z, j / count));
  }
}

function distanceToVisitor(person, point) {
  const x = Math.max(person.minX, Math.min(point.x, person.maxX)), z = Math.max(person.minZ, Math.min(point.z, person.maxZ));
  return Math.hypot(x - point.x, z - point.z);
}

function seatPoint(route) {
  const end = route.points.at(-1), before = route.points.at(-2), length = Math.hypot(end.x - before.x, end.z - before.z);
  return { x: end.x + (end.x - before.x) / length * 0.72, z: end.z + (end.z - before.z) / length * 0.72 };
}

test('the cafe entrance, service counter, seating and distant silhouette have consistent boundaries', () => {
  const cafe = createAuraCafe(), clear = (x, z) => isWalkable(x, z, cafe.colliders, 100);
  cafe.group.updateMatrixWorld(true);
  for (const x of [-1.1, 0, 1.1]) for (let z = 15; z >= -7.5; z -= 0.1) assert.ok(clear(x, z), `entrance blocked at ${x}, ${z}`);
  for (const route of cafe.routes) sampleRoute(route, (x, z) => assert.ok(clear(x, z), `customer route blocked at ${x}, ${z}`));
  for (const [x, z] of [[-5.1, -5.9], [5.5, 0], [5.5, 2], [-6.3, 8], [9.5, 8.9], [9.95, 0], [5.95, 5.1]]) assert.equal(clear(x, z), false, `furniture or wall has no collision at ${x}, ${z}`);
  const ray = new THREE.Raycaster(new THREE.Vector3(0, 1.6, 13), new THREE.Vector3(0, 0, -1));
  const hit = ray.intersectObject(cafe.group, true)[0];
  assert.ok(hit && hit.distance > 20, `the doorway is visually blocked by ${hit?.object.name}`);
  const bounds = new THREE.Box3().setFromObject(cafe.group);
  assert.ok(bounds.min.x >= -cafe.width / 2 && bounds.max.x <= cafe.width / 2);
  assert.ok(bounds.min.z >= -cafe.depth / 2 && bounds.max.z <= cafe.depth / 2);
  assert.ok(bounds.max.y <= cafe.height);
  for (const part of createAuraCafeProxy()) {
    assert.ok(Math.abs(part.x) + part.w / 2 <= cafe.width / 2 && Math.abs(part.z) + part.d / 2 <= cafe.depth / 2);
    assert.ok(part.y + part.h / 2 <= cafe.height);
  }
  const material = cafe.group.getObjectByName('Aura cafe sign').material;
  setAuraCafeLighting(0); const day = material.emissiveIntensity;
  setAuraCafeLighting(1); assert.ok(material.emissiveIntensity > day);
});

test('customers reach the counter and seat, pause and leave without passing through furniture', () => {
  const cafe = createAuraCafe(), scene = new THREE.Scene();
  const pedestrians = createPedestrians(scene, { limit: 500, coastX: 500, obstaclesAt: () => cafe.colliders, trafficAspect: () => 'red', canSpawn: () => false, routes: cafe.routes });
  const player = { x: 0, y: 1.7, z: 30 }, reached = new Map(), dwell = new Map(), departed = new Set();
  for (let tick = 0; tick < 3000 && departed.size < cafe.routes.length; tick += 1) {
    pedestrians.update(tick * 0.1, 0.1, player);
    for (const person of pedestrians.obstacles) {
      const x = (person.minX + person.maxX) / 2, z = (person.minZ + person.maxZ) / 2;
      for (const [i, route] of cafe.routes.entries()) {
        const end = route.points.at(-1), distance = route.seat ? distanceToVisitor(person, end) : Math.hypot(x - end.x, z - end.z);
        if (distance < 0.06) { reached.set(i, person); dwell.set(i, (dwell.get(i) || 0) + 1); }
        if (reached.get(i) === person && distance > 2) departed.add(i);
      }
      for (const box of cafe.colliders) {
        const seatedRoute = cafe.routes.find((route, index) => route.seat && reached.get(index) === person);
        if (seatedRoute) {
          const seat = seatPoint(seatedRoute);
          if (seat.x >= box.minX && seat.x <= box.maxX && seat.z >= box.minZ && seat.z <= box.maxZ) continue;
        }
        const nx = Math.max(box.minX, Math.min(x, box.maxX)), nz = Math.max(box.minZ, Math.min(z, box.maxZ));
        assert.ok(Math.hypot(x - nx, z - nz) >= 0.25 - 1e-6, 'a customer entered the cafe furniture');
      }
    }
  }
  assert.equal(reached.size, cafe.routes.length, 'a cafe destination was not visited');
  assert.ok([...dwell.values()].every((ticks) => ticks >= 30), 'a cafe customer did not pause');
  assert.equal(departed.size, cafe.routes.length, 'a customer could not leave');
});

test('the cafe connects to real sidewalks, protects its visitors from rain, and streams correctly', async () => {
  const { loadTreeModels } = await import('../src/city/realistic-trees.js');
  const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
  const { createCity } = await import('../src/city/world.js');
  const { roadWidth } = await import('../src/city/districts.js');
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const scene = new THREE.Scene(), city = createCity(scene), cafe = createAuraCafe();
  const records = city.buildings.filter((record) => record.type === 'auraCafe');
  assert.equal(records.length, 1);
  const site = records[0];
  assert.deepEqual([site.x, site.z], [157.5, -157.5]);
  assert.equal(city.districtAt(site.x, site.z), '曙光咖啡馆');
  for (const dx of [-1.1, 0, 1.1]) for (let dz = 13.8; dz >= -4; dz -= 0.1) {
    const x = site.x + dx, z = site.z + dz;
    assert.ok(isWalkable(x, z, city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle'), city.limit), `street entrance blocked at ${x}, ${z}`);
  }
  for (const route of cafe.routes) sampleRoute(route, (dx, dz) => {
    const x = site.x + dx, z = site.z + dz;
    const fixed = city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle');
    assert.ok(isWalkable(x, z, fixed, city.limit), `real cafe route blocked at ${x}, ${z}`);
    assert.equal(city.groundHeight(x, z), 0, 'cafe floor is not level with the sidewalk');
    const roadX = Math.round(x / 45) * 45, roadZ = Math.round(z / 45) * 45;
    assert.ok(Math.abs(x - roadX) >= roadWidth(roadX) / 2 + 0.25 && Math.abs(z - roadZ) >= roadWidth(roadZ) / 2 + 0.25, 'cafe route enters a road lane');
  });
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), inside = new THREE.Vector3(site.x, 1.7, site.z), outside = new THREE.Vector3(site.x, 1.7, site.z + 13.5);
  // Keep pedestrians away so the building and its awning are tested independently of umbrellas.
  const remotePlayer = new THREE.Vector3(0, 1.7, 0);
  city.toggleWeather(); camera.position.copy(inside);
  for (let i = 0; i < 25; i += 1) city.update(i * 0.1, 0.1, remotePlayer, camera.position, camera, remotePlayer);
  assert.equal(city.underRainRoof, true);
  const rain = scene.getObjectByName('city rainfall'), vertices = rain.geometry.getAttribute('position');
  let protectedDrops = 0, awningDrops = 0, outsideDrops = 0;
  for (let i = 0; i < vertices.count; i += 2) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
    const length = Math.hypot(vertices.getX(i + 1) - x, vertices.getY(i + 1) - y, vertices.getZ(i + 1) - z);
    if (Math.abs(x - site.x) < 9 && z > site.z - 9 && z < site.z + 5 && y > 0 && y < 4.2) {
      protectedDrops += 1; assert.ok(length < 1e-5, 'rain is visible inside the cafe');
    } else if (Math.abs(x - site.x) < 9 && z > site.z + 5.2 && z < site.z + 9.2 && y > 0 && y < 3.7) {
      awningDrops += 1; assert.ok(length < 1e-5, 'rain is visible below the cafe awning');
    } else if (length > 0.1) outsideDrops += 1;
  }
  assert.ok(rain.visible && protectedDrops > 0 && awningDrops > 0 && outsideDrops > 0);
  assert.ok(scene.getObjectByName('Aura cafe interior light'));
  camera.position.copy(outside); city.update(3, 0.5, remotePlayer, camera.position, camera, remotePlayer);
  assert.equal(city.underRainRoof, false, 'the cafe roof sheltered an open sidewalk');
  const viewer = new THREE.Vector3(site.x + 10, 1.7, site.z + 12), reached = new Map(), departed = new Set();
  const encounters = [];
  camera.position.copy(viewer); city.toggleWeather();
  for (let tick = 0; tick < 1500 && departed.size < cafe.routes.length; tick += 1) {
    city.update(4 + tick * 0.1, 0.1, viewer, camera.position, camera);
    const corridor = [];
    for (const person of city.pedestrianObstacles) {
      const x = (person.minX + person.maxX) / 2, z = (person.minZ + person.maxZ) / 2;
      if (Math.abs(x - site.x) < 2.5 && z > site.z + 4 && z < site.z + 14) corridor.push({ person, x, z });
      for (const [i, route] of cafe.routes.entries()) {
        const end = route.points.at(-1), distance = route.seat ? distanceToVisitor(person, {x:site.x + end.x,z:site.z + end.z}) : Math.hypot(x - site.x - end.x, z - site.z - end.z);
        if (distance < 0.06) reached.set(i, person);
        if (reached.get(i) === person && distance > 2) departed.add(i);
      }
    }
    for (let i = 0; i < corridor.length; i += 1) for (let j = i + 1; j < corridor.length; j += 1) {
      const a = corridor[i], b = corridor[j], separation = Math.hypot(a.x - b.x, a.z - b.z);
      assert.ok(separation >= 0.5 - 1e-6, 'visitors overlapped in the cafe entrance');
      if (separation < 1.6 && !encounters.some(([first, second]) => first === a.person && second === b.person || first === b.person && second === a.person)) encounters.push([a.person, b.person]);
    }
  }
  assert.equal(reached.size, cafe.routes.length, 'real city customers did not reach the cafe destinations');
  assert.equal(departed.size, cafe.routes.length, 'real city customers did not leave the cafe');
  assert.ok(encounters.some(([a, b]) => a === reached.get(0) && b === reached.get(1) || a === reached.get(1) && b === reached.get(0)), 'customers did not pass each other in the entrance');
  const matrix = new THREE.Matrix4(), proxy = site.proxyParts[0];
  proxy.proxy.getMatrixAt(proxy.index, matrix); assert.ok(matrix.elements[13] < -900, 'cafe proxy overlaps the detailed building');
  const distant = new THREE.Vector3(500, 2, 500); camera.position.copy(distant); city.update(200, 0.1, distant, camera.position, camera);
  assert.equal(scene.getObjectByName('Aura cafe interior light'), undefined);
  proxy.proxy.getMatrixAt(proxy.index, matrix); assert.ok(matrix.elements[13] > -1, 'distant cafe disappeared');
});
