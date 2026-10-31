import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createPulseFitness, createPulseFitnessProxy, setPulseFitnessLighting } from '../src/city/pulse-fitness.js';
import { isWalkable, movePlayer } from '../src/city/navigation.js';

const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop,
  set: (target, key, value) => { target[key] = value; return true; },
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
const { loadTreeModels } = await import('../src/city/realistic-trees.js');
const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
const { createCity } = await import('../src/city/world.js');
await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);

function sampleRoute(route, visit) {
  for (let i = 1; i < route.points.length; i += 1) {
    const a = route.points[i - 1], b = route.points[i], count = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
    for (let j = 0; j <= count; j += 1) visit(THREE.MathUtils.lerp(a.x, b.x, j / count), THREE.MathUtils.lerp(a.z, b.z, j / count));
  }
}

test('fitness center entrance, exercise aisles and equipment match their visible layout', () => {
  const fitness = createPulseFitness(), clear = (x, z) => isWalkable(x, z, fitness.colliders, 100);
  for (const x of [-1, 0, 1]) for (let z = 14; z > -7; z -= 0.1) assert.ok(clear(x, z), `main aisle blocked at ${x}, ${z}`);
  for (const route of fitness.routes) sampleRoute(route, (x, z) => assert.ok(clear(x, z), `visitor route blocked at ${x}, ${z}`));
  for (const [x, z] of [[-5.5, 3.8], [-5.7, -4.2], [6.25, -6.6], [4.2, -3.3], [9.55, 2], [7.4, 6.5], [10.1, 0]]) {
    assert.equal(clear(x, z), false, `solid equipment or wall missing at ${x}, ${z}`);
  }
  fitness.group.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(new THREE.Vector3(0, 1.6, 13), new THREE.Vector3(0, 0, -1));
  const hit = ray.intersectObject(fitness.group, true)[0];
  assert.ok(hit && hit.distance > 20, `the entrance is visually blocked by ${hit?.object.name}`);
  const bounds = new THREE.Box3().setFromObject(fitness.group);
  assert.ok(bounds.min.x >= -12 && bounds.max.x <= 12 && bounds.min.z >= -12 && bounds.max.z <= 12 && bounds.max.y <= fitness.height);
  for (const part of createPulseFitnessProxy()) assert.ok(Math.abs(part.x) + part.w / 2 <= 12 && Math.abs(part.z) + part.d / 2 <= 12 && part.y + part.h / 2 <= fitness.height);
  const sign = fitness.group.getObjectByName('Pulse fitness sign').material;
  setPulseFitnessLighting(0); const day = sign.emissiveIntensity;
  setPulseFitnessLighting(1); assert.ok(sign.emissiveIntensity > day);
});

test('the fitness center connects to the real city and shelters its entrance and interior', () => {
  const scene = new THREE.Scene(), city = createCity(scene), fitness = createPulseFitness();
  const site = city.buildings.find((record) => record.type === 'pulseFitness');
  assert.ok(site, 'the fitness center is missing from the city');
  assert.deepEqual([site.x, site.z], [-112.5, -112.5]);
  assert.equal(city.districtAt(site.x, site.z), '脉动健身中心');
  for (const route of fitness.routes) sampleRoute(route, (dx, dz) => {
    const x = site.x + dx, z = site.z + dz;
    assert.ok(isWalkable(x, z, city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle'), city.limit), `real visitor route blocked at ${x}, ${z}`);
    assert.equal(city.groundHeight(x, z), 0);
  });
  const fixed = city.obstacles.filter((box) => box.kind !== 'vehicle');
  for (const dx of [-1, 0, 1]) for (let dz = 16.15; dz > 7; dz -= 0.1) {
    assert.ok(isWalkable(site.x + dx, site.z + dz, fixed, city.limit), `sidewalk connection blocked at ${dx}, ${dz}`);
  }
  const player = new THREE.Vector3(site.x, 1.7, site.z + 16.15);
  movePlayer(player, 0, -21.15, fixed, city.limit, (x, z) => city.groundHeight(x, z) !== null);
  assert.ok(player.z < site.z - 4.9, `street-to-gym path blocked at ${player.z}`);
  movePlayer(player, 3, 0, fixed, city.limit);
  movePlayer(player, 0, 7.65, fixed, city.limit);
  movePlayer(player, 5.5, 0, fixed, city.limit);
  movePlayer(player, 0, 1, fixed, city.limit);
  assert.ok(player.x > site.x + 8.4 && player.z > site.z + 3.5, 'equipment and locker aisles are disconnected');
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  city.toggleWeather();
  for (const [name, x, z] of [['interior', site.x, site.z], ['awning', site.x, site.z + 9]]) {
    player.set(x, 1.7, z); camera.position.copy(player);
    for (let tick = 0; tick < 25; tick += 1) city.update(tick * 0.1, 0.1, player, camera.position, camera);
    assert.equal(city.underRainRoof, true, `${name} does not provide shelter`);
  }
  const rain = scene.getObjectByName('city rainfall'), vertices = rain.geometry.getAttribute('position');
  let interiorDrops = 0, awningDrops = 0, outsideDrops = 0;
  for (let i = 0; i < vertices.count; i += 2) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
    const length = Math.hypot(vertices.getX(i + 1) - x, vertices.getY(i + 1) - y, vertices.getZ(i + 1) - z);
    if (Math.abs(x - site.x) < 9 && z > site.z - 8.8 && z < site.z + 7.5 && y > 0 && y < 5) {
      interiorDrops += 1; assert.ok(length < 1e-5, 'rain appears inside the fitness center');
    } else if (Math.abs(x - site.x) < 9 && z > site.z + 8.2 && z < site.z + 10.8 && y > 0 && y < 3.9) {
      awningDrops += 1; assert.ok(length < 1e-5, 'rain appears beneath the entrance awning');
    } else if (length > 0.1) outsideDrops += 1;
  }
  assert.ok(rain.visible && interiorDrops > 0 && awningDrops > 0 && outsideDrops > 0);
  player.set(site.x, 1.7, site.z + 14); camera.position.copy(player); city.update(3, 0.5, player, camera.position, camera);
  assert.equal(city.underRainRoof, false, 'the roof shelters an uncovered sidewalk');
  assert.ok(scene.getObjectByName('Pulse fitness interior light'));
  const texture = scene.getObjectByName('Pulse fitness training display').material.map;
  const currentFrame = texture.version;
  city.update(3.1, 0.1, player, camera.position, camera);
  assert.equal(texture.version, currentFrame, 'the screen updated more than four times per second');
  city.update(3.3, 0.1, player, camera.position, camera);
  assert.ok(texture.version > currentFrame, 'the nearby training display did not animate');
  const matrix = new THREE.Matrix4(), proxy = site.proxyParts[0];
  proxy.proxy.getMatrixAt(proxy.index, matrix); assert.ok(matrix.elements[13] < -900);
  player.set(site.x + 95, 1.7, site.z); camera.position.copy(player); city.update(4, 0.1, player, camera.position, camera);
  assert.ok(scene.getObjectByName('Pulse fitness training display'), 'the nearby chunk unexpectedly unloaded');
  const distantFrame = texture.version;
  city.update(5, 0.1, player, camera.position, camera);
  assert.equal(texture.version, distantFrame, 'the training display updated beyond its viewing range');
  player.set(site.x, 1.7, site.z); camera.position.copy(player);
  city.update(6, 0.1, player, camera.position, camera);
  city.update(6.3, 0.1, player, camera.position, camera);
  assert.ok(texture.version > distantFrame, 'the training display did not resume when approached');
  player.set(500, 1.7, 500); camera.position.copy(player); city.update(7, 0.1, player, camera.position, camera);
  assert.equal(scene.getObjectByName('Pulse fitness interior light'), undefined);
  proxy.proxy.getMatrixAt(proxy.index, matrix); assert.ok(matrix.elements[13] > -1);
  const awayFrame = texture.version;
  city.update(8, 0.1, player, camera.position, camera);
  assert.equal(texture.version, awayFrame, 'the unloaded training display kept updating');
  player.set(site.x, 1.7, site.z); camera.position.copy(player);
  city.update(9, 0.1, player, camera.position, camera);
  city.update(9.3, 0.1, player, camera.position, camera);
  assert.ok(texture.version > awayFrame, 'the training display did not resume after returning');
  player.set(site.x + 115, 20, site.z);
  camera.position.set(site.x, 1.7, site.z);
  city.update(10, 0.1, player, camera.position, camera);
  const followFrame = texture.version;
  city.update(10.3, 0.1, player, camera.position, camera);
  assert.ok(texture.version > followFrame, 'the display froze near the distant follow camera');
  camera.position.copy(player);
  city.update(10.6, 0.1, player, camera.position, camera);
  const returnedFrame = texture.version;
  city.update(11, 0.1, player, camera.position, camera);
  assert.equal(texture.version, returnedFrame, 'the display kept updating after the camera moved away');
});

test('city visitors reach the fitness center and return to the street', () => {
  const scene = new THREE.Scene(), city = createCity(scene), fitness = createPulseFitness();
  const viewer = new THREE.Vector3(-104, 1.7, -98), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.copy(viewer);
  const reached = new Map(), dwell = new Map(), departed = new Set();
  for (let tick = 0; tick < 3000 && departed.size < fitness.routes.length; tick += 1) {
    city.update(tick * 0.1, 0.1, viewer, camera.position, camera);
    for (const person of city.pedestrianObstacles) {
      const x = (person.minX + person.maxX) / 2, z = (person.minZ + person.maxZ) / 2;
      for (const [i, route] of fitness.routes.entries()) {
        const end = route.points.at(-1), distance = Math.hypot(x + 112.5 - end.x, z + 112.5 - end.z);
        if (distance < 0.06) { reached.set(i, person); dwell.set(i, (dwell.get(i) || 0) + 1); }
        if (reached.get(i) === person && distance > 2) departed.add(i);
      }
    }
  }
  assert.equal(reached.size, fitness.routes.length, 'a fitness destination was not visited');
  assert.ok([...dwell.values()].every((ticks) => ticks >= 20), 'a fitness visitor did not pause at a destination');
  assert.equal(departed.size, fitness.routes.length, 'a fitness visitor did not return to the street');
});
