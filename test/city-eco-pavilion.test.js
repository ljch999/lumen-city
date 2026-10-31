import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createEcoPavilion, createEcoPavilionProxy, setEcoPavilionLighting } from '../src/city/eco-pavilion.js';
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

test('both entrances, central aisle and exhibition aisles are walkable without entering glass or furniture', () => {
  const pavilion = createEcoPavilion(), clear = (x, z) => isWalkable(x, z, pavilion.colliders, 100);
  const paths = [
    [{ x: 0, z: -16 }, { x: 0, z: 16 }],
    ...pavilion.routes.map((route) => route.points),
  ];
  for (const side of [-1, 1]) for (const direction of [-1, 1]) paths.push([
    { x: 0, z: 0 }, { x: side * 8, z: 0 }, { x: side * 8, z: direction * 2.4 },
    { x: side * 9.2, z: direction * 2.4 }, { x: side * 9.2, z: direction * 8.8 },
  ]);
  for (const path of paths) eachPoint(path, (x, z) => assert.ok(clear(x, z), `exhibition path blocked at ${x}, ${z}`));
  for (const [x, z] of [[10.8, 0], [6.6, 10.8], [-6.25, 5.2], [6.25, -5.2], [9.55, 0], [3.62, 5.2]]) {
    assert.equal(clear(x, z), false, `glass or exhibition furniture did not block movement at ${x}, ${z}`);
  }
});

test('the greenhouse silhouette fits its plot, lights up at night, and has actual interior light', () => {
  const pavilion = createEcoPavilion();
  pavilion.group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(pavilion.group);
  assert.ok(bounds.min.x >= -pavilion.width / 2 && bounds.max.x <= pavilion.width / 2);
  assert.ok(bounds.min.z >= -pavilion.depth / 2 && bounds.max.z <= pavilion.depth / 2);
  assert.ok(bounds.max.y <= pavilion.height);
  for (const part of createEcoPavilionProxy()) {
    assert.ok(Math.abs(part.x) + part.w / 2 <= pavilion.width / 2);
    assert.ok(Math.abs(part.z) + part.d / 2 <= pavilion.depth / 2);
    assert.ok(part.y + part.h / 2 <= pavilion.height);
  }
  const sign = pavilion.group.getObjectByName('eco pavilion sign').material;
  setEcoPavilionLighting(0);
  const day = sign.emissiveIntensity;
  setEcoPavilionLighting(1);
  assert.ok(sign.emissiveIntensity > day);
  assert.ok(pavilion.group.getObjectByName('eco pavilion light'));
});

test('the pavilion connects to real sidewalks, hosts visitors and switches between near and distant models', async () => {
  const { loadTreeModels } = await import('../src/city/realistic-trees.js');
  const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
  const { createCity } = await import('../src/city/world.js');
  const { roadWidth } = await import('../src/city/districts.js');
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const scene = new THREE.Scene(), city = createCity(scene), pavilion = createEcoPavilion();
  const sites = city.buildings.filter((record) => record.type === 'ecoPavilion');
  assert.equal(sites.length, 1);
  const site = sites[0];
  assert.deepEqual([site.x, site.z], [247.5, -202.5]);
  assert.equal(city.districtAt(site.x, site.z), '绿境生态展览馆');
  const display = city.nearbyObstacles(site.x + 3.62, site.z + 5.2).find((box) => Math.abs(box.minX - (site.x + 3.26)) < 0.001 && Math.abs(box.minZ - (site.z + 4.775)) < 0.001);
  assert.ok(display, 'the exhibit collision is missing');
  assert.equal(display.cameraMaxY, 1.74);
  assert.equal(display.flightMaxY, 1.74);
  assert.equal(city.groundHeight(site.x, site.z), 0.105);
  assert.equal(city.groundHeight(site.x + 11.5, site.z), 0.05);
  assert.equal(city.groundHeight(site.x + 12.6, site.z), 0);
  for (const route of pavilion.routes) eachPoint(route.points, (dx, dz) => {
    const x = site.x + dx, z = site.z + dz;
    const fixed = city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle');
    assert.ok(isWalkable(x, z, fixed, city.limit), `visitor route blocked at ${x}, ${z}`);
    assert.notEqual(city.groundHeight(x, z), null);
    const roadX = Math.round(x / 45) * 45, roadZ = Math.round(z / 45) * 45;
    assert.ok(Math.abs(x - roadX) >= roadWidth(roadX) / 2 + 0.34 && Math.abs(z - roadZ) >= roadWidth(roadZ) / 2 + 0.34, 'visitor route enters traffic');
  });
  const player = new THREE.Vector3(site.x, 1.7, site.z + 19), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.copy(player);
  const reached = new Map(), departed = new Set();
  for (let tick = 0; tick < 1200 && departed.size < pavilion.routes.length; tick += 1) {
    city.update(tick * 0.1, 0.1, player, camera.position, camera);
    for (const person of city.pedestrianObstacles) {
      const x = (person.minX + person.maxX) / 2, z = (person.minZ + person.maxZ) / 2;
      for (const [index, route] of pavilion.routes.entries()) {
        const end = route.points.at(-1), distance = Math.hypot(x - site.x - end.x, z - site.z - end.z);
        if (distance < 0.06) reached.set(index, person);
        if (reached.get(index) === person && distance > 2) departed.add(index);
      }
    }
  }
  assert.equal(reached.size, pavilion.routes.length, 'an exhibit was never visited');
  assert.equal(departed.size, pavilion.routes.length, 'a visitor did not leave');
  const matrix = new THREE.Matrix4(), proxy = site.proxyParts[0];
  assert.ok(scene.getObjectByName('eco pavilion light'));
  proxy.proxy.getMatrixAt(proxy.index, matrix);
  assert.ok(matrix.elements[13] < -900, 'far model overlaps the detailed pavilion');
  camera.position.set(500, 2, 500);
  city.update(121, 0.05, camera.position, camera.position, camera);
  assert.equal(scene.getObjectByName('eco pavilion light'), undefined);
  proxy.proxy.getMatrixAt(proxy.index, matrix);
  assert.ok(matrix.elements[13] > 0, 'the distant silhouette disappeared');
  city.toggleWeather();
  camera.position.set(site.x + 10, 9, site.z);
  city.update(122, 0.4, camera.position, camera.position, camera);
  const rain = scene.getObjectByName('city rainfall').geometry.attributes.position.array;
  let inside = 0, above = 0;
  for (let i = 0; i < rain.length; i += 6) {
    const x = rain[i] - site.x, y = rain[i + 1], z = rain[i + 2] - site.z;
    if (Math.abs(x) >= 10.8 || Math.abs(z) >= 10.8) continue;
    const roof = 11.65 - 5 * Math.abs(x) / 10.8;
    const visible = Math.hypot(rain[i + 3] - rain[i], rain[i + 4] - y, rain[i + 5] - rain[i + 2]) > 0.1;
    if (y < roof - 0.1) { inside += 1; assert.equal(visible, false, 'rain entered the pavilion'); }
    if (y > roof + 0.4 && y < 11.5) { above += 1; assert.equal(visible, true, 'rain disappeared above the roof'); }
  }
  assert.ok(inside > 0 && above > 0, 'rain sampling missed the pavilion');
});
