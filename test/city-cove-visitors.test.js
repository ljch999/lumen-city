import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { COVE_CAFE as site } from '../src/city/cove-cafe.js';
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

function fixture(playerPosition = [421, 1.7, 245]) {
  const scene = new THREE.Scene(), city = createCity(scene);
  const player = new THREE.Vector3(...playerPosition), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.set(421, 6, 242); camera.lookAt(site.x, 1, site.z);
  const hips = scene.getObjectByName('pedestrians hips'), matrix = new THREE.Matrix4();
  let time = 0;
  function frame() { city.update(time, 0.1, player, camera.position, camera, camera.position); time += 0.1; }
  function visitor(offset = 5) {
    const index = hips.count - offset - 7;
    if (hips.geometry.getAttribute('instanceFade').getX(index) < 0.02) return null;
    hips.getMatrixAt(index, matrix);
    const x = matrix.elements[12], z = matrix.elements[14];
    const box = city.pedestrianObstacles.find((item) => Math.abs((item.minX + item.maxX) / 2 - x) < 0.001 && Math.abs((item.minZ + item.maxZ) / 2 - z) < 0.001);
    assert.ok(box, 'a visible cafe visitor lost their pedestrian collision');
    return { x, z, box };
  }
  return { city, player, camera, frame, visitor };
}

function outsideObstacle(x, z, box) {
  const dx = Math.max(box.minX - x, 0, x - box.maxX), dz = Math.max(box.minZ - z, 0, z - box.maxZ);
  return dx * dx + dz * dz >= 0.25 ** 2 - 1e-7;
}

function assertSafe(city, player, person) {
  assert.ok(person.z - 0.25 >= 225 + roadWidth(225) / 2 + 0.3 - 1e-7, 'visitor approached the road');
  assert.ok(person.x - 0.25 >= 405 + roadWidth(405) / 2 + 0.3 - 1e-7, 'visitor approached the cross street');
  assert.notEqual(city.groundHeight(person.x, person.z), null, 'visitor stepped off walkable ground');
  for (const box of city.nearbyObstacles(person.x, person.z)) {
    assert.ok(outsideObstacle(person.x, person.z, box), `visitor crossed an obstacle at ${person.x}, ${person.z}`);
  }
  assert.ok(Math.hypot(person.x - player.x, person.z - player.z) >= 0.79, 'visitor crossed the player');
  for (const other of city.pedestrianObstacles) if (other !== person.box) {
    assert.ok(Math.hypot(person.x - (other.minX + other.maxX) / 2, person.z - (other.minZ + other.maxZ) / 2) >= 0.5 - 1e-5, 'visitor crossed another pedestrian');
  }
}

test('a cafe visitor enters from the pavement, pauses at the bar and returns twice', () => {
  const { city, player, frame, visitor } = fixture();
  let visits = 0, departures = 0, watching = false, stopped = 0, longestPause = 0, sidewalk = false, previous;
  for (let tick = 0; tick < 2800 && departures < 2; tick += 1) {
    frame(); const person = visitor(); if (!person) continue;
    assertSafe(city, player, person);
    if (previous) assert.ok(Math.hypot(person.x - previous.x, person.z - previous.z) < 0.2, 'visitor teleported');
    sidewalk ||= person.z < 232 && person.x < 418;
    const atEnd = Math.hypot(person.x - site.x, person.z - 251.9) < 0.1;
    stopped = atEnd && previous && Math.hypot(person.x - previous.x, person.z - previous.z) < 0.001 ? stopped + 0.1 : 0;
    longestPause = Math.max(longestPause, stopped);
    if (!watching && stopped >= 4) { visits += 1; watching = true; }
    if (watching && person.z < 232 && person.x < 416.6) { departures += 1; watching = false; }
    previous = person;
  }
  assert.ok(sidewalk, 'visitor did not use the pavement');
  assert.equal(visits, 2, 'visitor did not reach the bar twice');
  assert.equal(departures, 2, 'visitor did not return to the pavement twice');
  assert.ok(longestPause >= 4 && longestPause <= 8.2, `unexpected observation pause ${longestPause.toFixed(1)}s`);
});

test('the cafe visitor avoids a player at the entrance and resumes the visit', () => {
  const { city, player, frame, visitor } = fixture();
  let blocked = false, observed = 0, entered = false, diverted = false;
  for (let tick = 0; tick < 1800 && !entered; tick += 1) {
    frame(); const person = visitor(); if (!person) continue;
    assertSafe(city, player, person);
    if (!blocked && person.z > 236.9 && person.z < 237.5 && Math.abs(person.x - site.x) < 0.2) {
      player.set(person.x, 1.7, person.z + 1.1); blocked = true;
    } else if (blocked && observed < 35) {
      observed += 1; diverted ||= Math.abs(person.x - site.x) > 0.5;
      if (observed === 35) player.set(421, 1.7, 245);
    }
    entered ||= observed === 35 && Math.hypot(person.x - site.x, person.z - 251.9) < 0.15;
  }
  assert.ok(blocked && observed === 35, 'the player did not block the entrance route');
  assert.ok(diverted, 'the visitor did not divert around the player');
  assert.ok(entered, 'the visitor did not reach the bar after the obstruction cleared');
});

test('a cafe visitor blocked on the pavement stays clear of both roads', () => {
  const { city, player, frame, visitor } = fixture();
  let blocked = false, observed = 0, diverted = false;
  for (let tick = 0; tick < 400 && observed < 45; tick += 1) {
    frame(); const person = visitor(); if (!person) continue;
    assertSafe(city, player, person);
    if (!blocked && person.x > 417 && person.x < 419 && person.z < 232) {
      player.set(person.x + 1.1, 1.7, person.z); blocked = true;
    } else if (blocked) {
      observed += 1; diverted ||= person.z > 232;
      if (observed === 45) player.set(421, 1.7, 245);
    }
  }
  assert.ok(blocked && observed === 45, 'the pavement obstruction was not exercised');
  assert.ok(diverted, 'the visitor did not divert into the forecourt');
});

test('the cafe visitor loads for a nearby player or observer and fades when both leave', () => {
  const { player, camera, frame, visitor } = fixture();
  let appeared = false;
  for (let i = 0; i < 150 && !appeared; i += 1) { frame(); appeared = Boolean(visitor()); }
  assert.ok(appeared, 'visitor did not appear near the player');
  player.set(500, 1.7, 500); camera.position.set(500, 6, 500);
  for (let i = 0; i < 20; i += 1) frame();
  assert.equal(visitor(), null, 'visitor remained near neither player nor observer');
  camera.position.set(421, 6, 242);
  let returned = false;
  for (let i = 0; i < 200 && !returned; i += 1) { frame(); returned = Boolean(visitor()); }
  assert.ok(returned, 'visitor did not load near the observer');
  player.set(421, 1.7, 245); camera.position.set(500, 6, 500);
  for (let i = 0; i < 20; i += 1) frame();
  assert.ok(visitor(), 'a distant observer removed the visitor near the player');
});

test('the cafe, workshop and harbor visitors can enter their buildings in the same scene', () => {
  const { city, player, camera, frame, visitor } = fixture([395, 1.7, 218]);
  camera.position.set(395, 6, 218);
  let bothInside = 0, cafeEntered = false, workshopEntered = false, harborEntered = false;
  for (let tick = 0; tick < 1800 && bothInside < 20; tick += 1) {
    frame(); const cafe = visitor(5), workshop = visitor(6), harbor = visitor(7);
    if (cafe) { assertSafe(city, player, cafe); cafeEntered ||= cafe.z > 240; }
    if (workshop) workshopEntered ||= workshop.z > 238.5;
    if (harbor) harborEntered ||= harbor.z > 193.5;
    if (cafe && workshop && harbor && cafe.z > 240 && workshop.z > 238.5 && harbor.z > 193.5) bothInside += 1;
  }
  assert.ok(cafeEntered && workshopEntered && harborEntered, 'all three visitors did not enter their buildings');
  assert.ok(bothInside >= 20, 'the three visitors were not simultaneously inside');
});
