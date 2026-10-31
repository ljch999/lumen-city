import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createMobilityCenter, createMobilityCenterProxy, setMobilityCenterLighting } from '../src/city/mobility-center.js';
import { isWalkable } from '../src/city/navigation.js';

const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop,
  set: (target, key, value) => (target[key] = value, true),
});
globalThis.document = { baseURI: new URL('../', import.meta.url).href, createElement: (tag) => tag === 'canvas' ? { getContext: () => context } : {} };
globalThis.window = {};
THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
GLTFLoader.prototype.loadAsync = async function (url) {
  const bytes = fs.readFileSync(fileURLToPath(url).replace('/city-assets/', '/public/city-assets/'));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
};

function eachPoint(points, fn) {
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1], b = points[i], count = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.05);
    for (let j = 0; j <= count; j += 1) fn(THREE.MathUtils.lerp(a.x, b.x, j / count), THREE.MathUtils.lerp(a.z, b.z, j / count));
  }
}

test('the center connects its two entrances and protects cars, glazing and workshop furniture', () => {
  const model = createMobilityCenter();
  for (const route of [[{ x: 0, z: -16 }, { x: 0, z: 16 }], ...model.routes.map((item) => item.points)]) {
    eachPoint(route, (x, z) => assert.ok(isWalkable(x, z, model.colliders, 100), `visitor route blocked at ${x}, ${z}`));
  }
  for (const [x, z] of [[10.5, 0], [-6.5, 10.5], [-6, -1.7], [6, -1.7], [-6.3, 7.2], [6, -8.75]]) {
    assert.equal(isWalkable(x, z, model.colliders, 100), false, `missing glass or exhibit collision at ${x}, ${z}`);
  }
  assert.ok(model.group.getObjectByName('electric sedan exhibit'));
  assert.ok(model.group.getObjectByName('electric hatchback exhibit'));
  model.group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model.group);
  assert.ok(bounds.min.x >= -model.width / 2 && bounds.max.x <= model.width / 2);
  assert.ok(bounds.min.z >= -model.depth / 2 && bounds.max.z <= model.depth / 2);
  assert.ok(bounds.max.y <= model.height);
  assert.equal(createMobilityCenterProxy().filter((part) => part.shape === 'sawtooth').length, 3);
  const sign = model.group.getObjectByName('mobility center sign').material;
  setMobilityCenterLighting(0); const day = sign.emissiveIntensity;
  setMobilityCenterLighting(1); assert.ok(sign.emissiveIntensity > day);
});

test('the center reaches real sidewalks, shelters visitors and streams its roof correctly', async () => {
  const { loadTreeModels } = await import('../src/city/realistic-trees.js');
  const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
  const { createCity } = await import('../src/city/world.js');
  const { roadWidth } = await import('../src/city/districts.js');
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const scene = new THREE.Scene(), city = createCity(scene), model = createMobilityCenter();
  const sites = city.buildings.filter((record) => record.type === 'mobilityCenter');
  assert.equal(sites.length, 1);
  const site = sites[0];
  assert.deepEqual([site.x, site.z, site.rotation], [-472.5, 607.5, Math.PI]);
  assert.equal(city.districtAt(site.x, site.z), '西港出行体验中心');
  assert.equal(city.groundHeight(site.x, site.z), 0.1);
  assert.equal(city.groundHeight(site.x + 11.5, site.z), 0.05);
  assert.equal(city.groundHeight(site.x + 12.6, site.z), 0);
  const own = model.colliders.map((box) => ({ minX: site.x - box.maxX, maxX: site.x - box.minX, minZ: site.z - box.maxZ, maxZ: site.z - box.minZ }));
  for (const box of city.nearbyObstacles(site.x, site.z).filter((item) => item.kind !== 'vehicle')) {
    const plot = site.obstacle;
    const overlaps = plot.minX < box.maxX && plot.maxX > box.minX && plot.minZ < box.maxZ && plot.maxZ > box.minZ;
    const same = own.some((item) => ['minX', 'maxX', 'minZ', 'maxZ'].every((key) => Math.abs(item[key] - box[key]) < 1e-8));
    assert.ok(!overlaps || same, `the mobility center overlaps ${box.kind}`);
  }
  for (const route of model.routes) eachPoint(route.points, (dx, dz) => {
    const x = site.x - dx, z = site.z - dz;
    const obstacles = city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle');
    assert.ok(isWalkable(x, z, obstacles, city.limit), `street or exhibit blocks route at ${x}, ${z}`);
    assert.notEqual(city.groundHeight(x, z), null);
    const roadX = Math.round(x / 45) * 45, roadZ = Math.round(z / 45) * 45;
    assert.ok(Math.abs(x - roadX) >= roadWidth(roadX) / 2 + 0.34 && Math.abs(z - roadZ) >= roadWidth(roadZ) / 2 + 0.34, 'visitor route enters traffic');
  });
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), matrix = new THREE.Matrix4();
  camera.position.set(site.x, 1.7, site.z + 18);
  city.update(0, 0.05, camera.position, camera.position, camera);
  assert.ok(scene.getObjectByName('mobility center light'));
  for (const part of site.proxyParts) {
    part.proxy.getMatrixAt(part.index, matrix);
    assert.ok(matrix.elements[13] < -900, 'far roof overlaps the detailed building');
  }
  city.toggleWeather();
  camera.position.set(site.x, 6.5, site.z);
  city.update(1, 0.4, camera.position, camera.position, camera);
  assert.equal(city.underRainRoof, true);
  const rain = scene.getObjectByName('city rainfall').geometry.attributes.position.array;
  let inside = 0, above = 0;
  for (let i = 0; i < rain.length; i += 6) {
    const x = site.x - rain[i], y = rain[i + 1], z = site.z - rain[i + 2];
    if (Math.abs(x) >= 10.4 || Math.abs(z) >= 10.4) continue;
    const inBay = ((x + 10.5) % 7 + 7) % 7, roof = 6.1 + 1.9 * (1 - inBay / 7);
    const visible = Math.hypot(rain[i + 3] - rain[i], rain[i + 4] - y, rain[i + 5] - rain[i + 2]) > 0.1;
    if (y < roof - 0.15) { inside += 1; assert.equal(visible, false, 'rain entered the showroom'); }
    if (y > roof + 0.3 && y < roof + 2) { above += 1; assert.equal(visible, true, 'rain disappeared above the roof'); }
  }
  assert.ok(inside > 0 && above > 0, 'rain sampling missed the showroom roof');
  camera.position.set(500, 2, 500);
  city.update(2, 0.05, camera.position, camera.position, camera);
  assert.equal(scene.getObjectByName('mobility center light'), undefined);
  for (const part of site.proxyParts) {
    part.proxy.getMatrixAt(part.index, matrix);
    assert.ok(matrix.elements[13] >= 0, 'distant building disappeared');
  }
});

test('visitors reach both exhibits and leave the showroom', async () => {
  const { createCity } = await import('../src/city/world.js');
  const scene = new THREE.Scene(), city = createCity(scene), model = createMobilityCenter();
  const site = city.buildings.find((record) => record.type === 'mobilityCenter');
  const player = new THREE.Vector3(site.x + 9, 1.7, site.z + 18), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.copy(player);
  const reached = new Map(), departed = new Set();
  for (let tick = 0; tick < 1200 && departed.size < model.routes.length; tick += 1) {
    city.update(tick * 0.1, 0.1, player, camera.position, camera);
    for (const person of city.pedestrianObstacles) {
      const x = (person.minX + person.maxX) / 2, z = (person.minZ + person.maxZ) / 2;
      for (const [index, route] of model.routes.entries()) {
        const end = route.points.at(-1), distance = Math.hypot(x - site.x + end.x, z - site.z + end.z);
        if (distance < 0.06) reached.set(index, person);
        if (reached.get(index) === person && distance > 2) departed.add(index);
      }
    }
  }
  assert.equal(reached.size, model.routes.length, 'an exhibit was never visited');
  assert.equal(departed.size, model.routes.length, 'a visitor did not leave');
});
