import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HARBOR_STATION as site } from '../src/city/harbor-station.js';
import { roadWidth } from '../src/city/districts.js';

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
const [{ loadTreeModels }, { loadUrbanLandmarks }, { createCity }] = await Promise.all([
  import('../src/city/realistic-trees.js'), import('../src/city/urban-landmarks.js'), import('../src/city/world.js'),
]);
await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);

function fixture() {
  const scene = new THREE.Scene(), city = createCity(scene);
  const player = new THREE.Vector3(site.x + 3.5, 1.7, site.z + 0.5);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.set(site.x - 4, 6, site.z - 3); camera.lookAt(site.x, 1, site.z - 5);
  const hips = scene.getObjectByName('pedestrians hips'), index = hips.count - 14, matrix = new THREE.Matrix4();
  let time = 0;
  function frame() { city.update(time, 0.1, player, camera.position, camera, camera.position); time += 0.1; }
  function visitor() {
    if (hips.geometry.getAttribute('instanceFade').getX(index) < 0.02) return null;
    hips.getMatrixAt(index, matrix);
    const x = matrix.elements[12], z = matrix.elements[14];
    const box = city.pedestrianObstacles.find((item) => Math.abs((item.minX + item.maxX) / 2 - x) < 0.001 && Math.abs((item.minZ + item.maxZ) / 2 - z) < 0.001);
    assert.ok(box, 'a visible harbor visitor lost their pedestrian collision');
    return { x, z, box };
  }
  return { scene, city, player, camera, frame, visitor };
}

function outsideObstacle(x, z, box) {
  const dx = Math.max(box.minX - x, 0, x - box.maxX), dz = Math.max(box.minZ - z, 0, z - box.maxZ);
  return dx * dx + dz * dz >= 0.25 ** 2 - 1e-7;
}

function assertSafe(city, player, person) {
  assert.ok(person.z - 0.25 >= 180 + roadWidth(180) / 2 + 0.3 - 1e-7, 'the visitor left insufficient clearance to the road');
  for (const box of city.nearbyObstacles(person.x, person.z)) {
    assert.ok(outsideObstacle(person.x, person.z, box), `the visitor crossed an obstacle at ${person.x}, ${person.z}`);
  }
  assert.ok(Math.hypot(person.x - player.x, person.z - player.z) >= 0.79, 'the visitor crossed the player');
  for (const other of city.pedestrianObstacles) if (other !== person.box) {
    assert.ok(Math.hypot(person.x - (other.minX + other.maxX) / 2, person.z - (other.minZ + other.maxZ) / 2) >= 0.5 - 1e-5, 'the visitor crossed another pedestrian');
  }
}

test('a local visitor walks in from the pavement, watches the display, and returns twice', () => {
  const { city, player, frame, visitor } = fixture();
  let visits = 0, departures = 0, atDisplay = false, stopped = 0, longestPause = 0, sidewalk = false, previous;
  for (let tick = 0; tick < 2400 && departures < 2; tick += 1) {
    frame();
    const person = visitor();
    if (!person) continue;
    assertSafe(city, player, person);
    if (previous) assert.ok(Math.hypot(person.x - previous.x, person.z - previous.z) < 0.2, 'the visitor teleported');
    sidewalk ||= person.z < site.z - 15;
    const atEnd = Math.hypot(person.x - site.x, person.z - site.z - 3.8) < 0.1;
    stopped = atEnd && previous && Math.hypot(person.x - previous.x, person.z - previous.z) < 0.001 ? stopped + 0.1 : 0;
    longestPause = Math.max(longestPause, stopped);
    if (!atDisplay && stopped >= 4) { visits += 1; atDisplay = true; }
    if (atDisplay && person.z < site.z - 15 && person.x < site.x - 7.5) { departures += 1; atDisplay = false; }
    previous = person;
  }
  assert.ok(sidewalk, 'the visitor did not use the pavement');
  assert.equal(visits, 2, 'the visitor did not reach the display twice');
  assert.equal(departures, 2, 'the visitor did not return to the pavement twice');
  assert.ok(longestPause >= 4 && longestPause <= 7.2, `unexpected viewing pause ${longestPause.toFixed(1)}s`);
});

test('the visitor avoids a player blocking the entrance and continues into the hall', () => {
  const { city, player, frame, visitor } = fixture();
  let blocked = false, observed = 0, entered = false, diverted = false;
  for (let tick = 0; tick < 1600 && !entered; tick += 1) {
    frame();
    const person = visitor();
    if (!person) continue;
    assertSafe(city, player, person);
    if (!blocked && person.z > site.z - 11 && person.z < site.z - 10.4 && Math.abs(person.x - site.x) < 0.2) {
      player.set(person.x, 1.7, person.z + 1.1); blocked = true;
    } else if (blocked && observed < 35) {
      observed += 1;
      diverted ||= Math.abs(person.x - site.x) > 0.5;
      if (observed === 35) player.set(site.x + 3.5, 1.7, site.z + 0.5);
    }
    entered ||= observed === 35 && person.z > site.z + 3.6 && Math.abs(person.x - site.x) < 0.2;
  }
  assert.ok(blocked && observed === 35, 'the player did not block the visitor route');
  assert.ok(diverted, 'the visitor did not move around the player');
  assert.ok(entered, 'the visitor did not reach the display after the obstruction cleared');
});

test('a blocked visitor diverts toward the forecourt without approaching the road', () => {
  const { city, player, frame, visitor } = fixture();
  let blocked = false, observed = 0, diverted = false;
  for (let tick = 0; tick < 300 && observed < 45; tick += 1) {
    frame();
    const person = visitor();
    if (!person) continue;
    assertSafe(city, player, person);
    if (!blocked && person.x > site.x - 7.5 && person.x < site.x - 5.5 && person.z < site.z - 15.8) {
      player.set(person.x + 1.1, 1.7, person.z); blocked = true;
    } else if (blocked) {
      observed += 1;
      diverted ||= person.z > site.z - 15;
      if (observed === 45) player.set(site.x + 3.5, 1.7, site.z + 0.5);
    }
  }
  assert.ok(blocked && observed === 45, 'the sidewalk obstruction was not exercised');
  assert.ok(diverted, 'the visitor did not divert into the forecourt');
});

test('the harbor visitor follows the player or observer and fades when both leave', () => {
  const { player, camera, frame, visitor } = fixture();
  let appeared = false;
  for (let i = 0; i < 150 && !appeared; i += 1) { frame(); appeared = Boolean(visitor()); }
  assert.ok(appeared, 'the visitor did not appear near the player');
  player.set(500, 1.7, 500); camera.position.set(500, 6, 500);
  for (let i = 0; i < 20; i += 1) frame();
  assert.equal(visitor(), null, 'the visitor remained nearby after both viewpoints left');
  camera.position.set(site.x - 4, 6, site.z - 3);
  let returned = false;
  for (let i = 0; i < 200 && !returned; i += 1) { frame(); returned = Boolean(visitor()); }
  assert.ok(returned, 'the visitor did not load near the observer');
  player.set(site.x + 3.5, 1.7, site.z + 0.5); camera.position.set(500, 6, 500);
  for (let i = 0; i < 20; i += 1) frame();
  assert.ok(visitor(), 'a distant observer removed the visitor near the player');
});
