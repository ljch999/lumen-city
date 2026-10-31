import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRIFT_ROBOTICS as site } from '../src/city/drift-robotics.js';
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

function fixture(playerPosition = [379, 1.7, 242]) {
  const scene = new THREE.Scene(), city = createCity(scene);
  const player = new THREE.Vector3(...playerPosition), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.set(site.x - 5, 6, site.z - 7); camera.lookAt(site.x, 1, site.z);
  const hips = scene.getObjectByName('pedestrians hips'), matrix = new THREE.Matrix4();
  let time = 0;
  function frame() { city.update(time, 0.1, player, camera.position, camera, camera.position); time += 0.1; }
  function visitor(offset = 6) {
    const index = hips.count - offset - 7;
    if (hips.geometry.getAttribute('instanceFade').getX(index) < 0.02) return null;
    hips.getMatrixAt(index, matrix);
    const x = matrix.elements[12], z = matrix.elements[14];
    const box = city.pedestrianObstacles.find((item) => Math.abs((item.minX + item.maxX) / 2 - x) < 0.001 && Math.abs((item.minZ + item.maxZ) / 2 - z) < 0.001);
    assert.ok(box, 'a visible visitor lost their pedestrian collision');
    return { x, z, box };
  }
  return { city, player, camera, frame, visitor };
}

function outsideObstacle(x, z, box) {
  const dx = Math.max(box.minX - x, 0, x - box.maxX), dz = Math.max(box.minZ - z, 0, z - box.maxZ);
  return dx * dx + dz * dz >= 0.25 ** 2 - 1e-7;
}

function assertSafe(city, player, person) {
  assert.ok(person.z - 0.25 >= 225 + roadWidth(225) / 2 + 0.3 - 1e-7, 'the visitor left insufficient clearance to the road');
  assert.notEqual(city.groundHeight(person.x, person.z), null, 'visitor stepped off walkable ground');
  for (const box of city.nearbyObstacles(person.x, person.z)) {
    assert.ok(outsideObstacle(person.x, person.z, box), `visitor crossed an obstacle at ${person.x}, ${person.z}`);
  }
  assert.ok(Math.hypot(person.x - player.x, person.z - player.z) >= 0.79, 'visitor crossed the player');
  for (const other of city.pedestrianObstacles) if (other !== person.box) {
    assert.ok(Math.hypot(person.x - (other.minX + other.maxX) / 2, person.z - (other.minZ + other.maxZ) / 2) >= 0.5 - 1e-5, 'visitor crossed another pedestrian');
  }
}

test('a coastal workshop visitor enters, watches the ROV, and returns to the pavement twice', () => {
  const { city, player, frame, visitor } = fixture();
  let visits = 0, departures = 0, watching = false, stopped = 0, longestPause = 0, sidewalk = false, previous;
  for (let tick = 0; tick < 2600 && departures < 2; tick += 1) {
    frame();
    const person = visitor();
    if (!person) continue;
    assertSafe(city, player, person);
    if (previous) assert.ok(Math.hypot(person.x - previous.x, person.z - previous.z) < 0.2, 'visitor teleported');
    sidewalk ||= person.z < site.z - 15;
    const atEnd = Math.hypot(person.x - site.x - 1.8, person.z - site.z - 0.7) < 0.1;
    stopped = atEnd && previous && Math.hypot(person.x - previous.x, person.z - previous.z) < 0.001 ? stopped + 0.1 : 0;
    longestPause = Math.max(longestPause, stopped);
    if (!watching && stopped >= 4) { visits += 1; watching = true; }
    if (watching && person.z < site.z - 15 && person.x < site.x - 7.5) { departures += 1; watching = false; }
    previous = person;
  }
  assert.ok(sidewalk, 'the visitor did not use the pavement');
  assert.equal(visits, 2, 'the visitor did not reach the ROV twice');
  assert.equal(departures, 2, 'the visitor did not return to the pavement twice');
  assert.ok(longestPause >= 4 && longestPause <= 7.2, `unexpected observation pause ${longestPause.toFixed(1)}s`);
});

test('the workshop visitor avoids a player at the entrance and resumes the visit', () => {
  const { city, player, frame, visitor } = fixture();
  let blocked = false, observed = 0, entered = false, diverted = false;
  for (let tick = 0; tick < 1700 && !entered; tick += 1) {
    frame();
    const person = visitor();
    if (!person) continue;
    assertSafe(city, player, person);
    if (!blocked && person.z > site.z - 11.8 && person.z < site.z - 11 && Math.abs(person.x - site.x) < 0.2) {
      player.set(person.x, 1.7, person.z + 1.1); blocked = true;
    } else if (blocked && observed < 35) {
      observed += 1;
      diverted ||= Math.abs(person.x - site.x) > 0.5;
      if (observed === 35) player.set(379, 1.7, 242);
    }
    entered ||= observed === 35 && Math.hypot(person.x - site.x - 1.8, person.z - site.z - 0.7) < 0.15;
  }
  assert.ok(blocked && observed === 35, 'the player did not block the entrance route');
  assert.ok(diverted, 'the visitor did not divert around the player');
  assert.ok(entered, 'the visitor did not reach the ROV after the obstruction cleared');
});

test('a visitor blocked on the pavement detours away from the road', () => {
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
      if (observed === 45) player.set(379, 1.7, 242);
    }
  }
  assert.ok(blocked && observed === 45, 'the pavement obstruction was not exercised');
  assert.ok(diverted, 'the visitor did not divert into the forecourt');
});

test('the workshop visitor loads for a nearby player or observer and fades when both leave', () => {
  const { player, camera, frame, visitor } = fixture();
  let appeared = false;
  for (let i = 0; i < 150 && !appeared; i += 1) { frame(); appeared = Boolean(visitor()); }
  assert.ok(appeared, 'visitor did not appear near the player');
  player.set(500, 1.7, 500); camera.position.set(500, 6, 500);
  for (let i = 0; i < 20; i += 1) frame();
  assert.equal(visitor(), null, 'visitor remained near neither player nor observer');
  camera.position.set(site.x - 5, 6, site.z - 7);
  let returned = false;
  for (let i = 0; i < 200 && !returned; i += 1) { frame(); returned = Boolean(visitor()); }
  assert.ok(returned, 'visitor did not load near the observer');
  player.set(379, 1.7, 242); camera.position.set(500, 6, 500);
  for (let i = 0; i < 20; i += 1) frame();
  assert.ok(visitor(), 'a distant observer removed the visitor near the player');
});

test('the workshop and harbor visitors both enter their buildings in the same scene', () => {
  const { city, player, camera, frame, visitor } = fixture([380.5, 1.7, 218.5]);
  camera.position.set(380.5, 6, 218.5);
  let bothInsideFrames = 0, workshopEntered = false, harborEntered = false;
  for (let tick = 0; tick < 1500 && bothInsideFrames < 20; tick += 1) {
    frame();
    const workshop = visitor(6), harbor = visitor(7);
    if (workshop) { assertSafe(city, player, workshop); workshopEntered ||= workshop.z > site.z - 9; }
    if (harbor) harborEntered ||= harbor.z > 193.5;
    if (workshop && harbor && workshop.z > site.z - 9 && harbor.z > 193.5) bothInsideFrames += 1;
  }
  assert.ok(workshopEntered && harborEntered, 'both visitors did not enter their buildings');
  assert.ok(bothInsideFrames >= 20, 'visitors were not simultaneously inside');
});
