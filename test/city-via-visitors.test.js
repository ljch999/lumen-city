import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VIA_HALL as site } from '../src/city/via-rest-hall.js';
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

function fixture(playerPosition = [334.5, 1.7, 338.5]) {
  const scene = new THREE.Scene(), city = createCity(scene);
  const player = new THREE.Vector3(...playerPosition), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.set(334.5, 6, 337); camera.lookAt(site.x, 1, site.z);
  const hips = scene.getObjectByName('pedestrians hips'), matrix = new THREE.Matrix4();
  let time = 0;
  function frame() { city.update(time, 0.1, player, camera.position, camera, camera.position); time += 0.1; }
  function visitor(offset = 1) {
    const index = hips.count - offset - 7;
    if (hips.geometry.getAttribute('instanceFade').getX(index) < 0.02) return null;
    hips.getMatrixAt(index, matrix);
    const x = matrix.elements[12], z = matrix.elements[14];
    const box = city.pedestrianObstacles.find((item) => Math.abs((item.minX + item.maxX) / 2 - x) < 0.001 && Math.abs((item.minZ + item.maxZ) / 2 - z) < 0.001);
    assert.ok(box, 'a visible rest hall visitor lost their pedestrian collision');
    const position = new THREE.Vector3(), rotation = new THREE.Quaternion(), scale = new THREE.Vector3();
    matrix.decompose(position, rotation, scale);
    return { x, z, box, facing: new THREE.Vector3(0, 0, -1).applyQuaternion(rotation) };
  }
  return { city, player, camera, frame, visitor };
}

function outsideObstacle(x, z, box) {
  const dx = Math.max(box.minX - x, 0, x - box.maxX), dz = Math.max(box.minZ - z, 0, z - box.maxZ);
  return dx * dx + dz * dz >= 0.25 ** 2 - 1e-7;
}

function assertSafe(city, player, person) {
  assert.ok(person.z - 0.25 >= 315 + roadWidth(315) / 2 + 0.3 - 1e-7, 'visitor approached the north road');
  assert.ok(person.x - 0.25 >= 315 + roadWidth(315) / 2 + 0.3 - 1e-7, 'visitor approached the west cross street');
  assert.ok(person.x + 0.25 <= 360 - roadWidth(360) / 2 - 0.3 + 1e-7, 'visitor approached the east cross street');
  assert.notEqual(city.groundHeight(person.x, person.z), null, 'visitor stepped off walkable ground');
  for (const box of city.nearbyObstacles(person.x, person.z)) {
    assert.ok(outsideObstacle(person.x, person.z, box), `visitor crossed an obstacle at ${person.x}, ${person.z}`);
  }
  assert.ok(Math.hypot(person.x - player.x, person.z - player.z) >= 0.79, 'visitor crossed the player');
  for (const other of city.pedestrianObstacles) if (other !== person.box) {
    assert.ok(Math.hypot(person.x - (other.minX + other.maxX) / 2, person.z - (other.minZ + other.maxZ) / 2) >= 0.5 - 1e-5, 'visitor crossed another pedestrian');
  }
}

test('a hall visitor faces the guide and returns twice while the player stays at the lighting marker', () => {
  const { city, player, frame, visitor } = fixture();
  let visits = 0, departures = 0, watching = false, stopped = 0, longestPause = 0, sidewalk = false, previous;
  for (let tick = 0; tick < 3200 && departures < 2; tick += 1) {
    frame(); const person = visitor(); if (!person) continue;
    assertSafe(city, player, person);
    if (previous) assert.ok(Math.hypot(person.x - previous.x, person.z - previous.z) < 0.2, 'visitor teleported');
    sidewalk ||= person.z < 322 && person.x < 330.5;
    const atEnd = Math.hypot(person.x - 339.5, person.z - 341.7) < 0.1;
    stopped = atEnd && previous && Math.hypot(person.x - previous.x, person.z - previous.z) < 0.001 ? stopped + 0.1 : 0;
    longestPause = Math.max(longestPause, stopped);
    if (!watching && stopped >= 4) {
      const towardGuide = new THREE.Vector3(341.5 - person.x, 0, 346.54 - person.z).normalize();
      assert.ok(person.facing.dot(towardGuide) > 0.9, 'visitor did not face the walking guide');
      visits += 1; watching = true;
    }
    if (watching && person.z < 322 && person.x < 330) { departures += 1; watching = false; }
    previous = person;
  }
  assert.ok(sidewalk, 'visitor did not use the pavement');
  assert.equal(visits, 2, 'visitor did not reach the walking guide twice');
  assert.equal(departures, 2, 'visitor did not return to the pavement twice');
  assert.ok(longestPause >= 4 && longestPause <= 7.2, `unexpected observation pause ${longestPause.toFixed(1)}s`);
});

for (const obstruction of ['sidewalk', 'entrance', 'hall aisle']) test(`the visitor avoids a player in the ${obstruction} and resumes the visit`, () => {
  const { city, player, frame, visitor } = fixture();
  let blocked = false, observed = 0, reached = false, diverted = false;
  for (let tick = 0; tick < 1800 && !reached; tick += 1) {
    frame(); const person = visitor(); if (!person) continue;
    assertSafe(city, player, person);
    const atSidewalk = person.x > 331 && person.x < 331.6 && person.z < 322;
    const atEntrance = person.z > 324 && person.z < 324.6 && Math.abs(person.x - site.x) < 0.2;
    const atHallAisle = person.z > 337.8 && person.z < 338.4 && Math.abs(person.x - 339.5) < 0.2;
    if (!blocked && (obstruction === 'sidewalk' ? atSidewalk : obstruction === 'entrance' ? atEntrance : atHallAisle)) {
      if (obstruction === 'sidewalk') player.set(person.x + 1.1, 1.7, person.z);
      else player.set(person.x, 1.7, person.z + 1.1);
      blocked = true;
    } else if (blocked && observed < 35) {
      observed += 1;
      diverted ||= obstruction === 'sidewalk' ? person.z > 322 : Math.abs(person.x - (obstruction === 'entrance' ? site.x : 339.5)) > 0.5;
      if (observed === 35) player.set(334.5, 1.7, 338.5);
    }
    reached ||= observed === 35 && Math.hypot(person.x - 339.5, person.z - 341.7) < 0.15;
  }
  assert.ok(blocked && observed === 35, `the ${obstruction} obstruction was not exercised`);
  assert.ok(diverted, `the visitor did not divert in the ${obstruction}`);
  assert.ok(reached, 'the visitor did not reach the guide after the obstruction cleared');
});

test('the hall visitor loads for a nearby player or observer and fades when both leave', () => {
  const { player, camera, frame, visitor } = fixture();
  let appeared = false;
  for (let i = 0; i < 150 && !appeared; i += 1) { frame(); appeared = Boolean(visitor()); }
  assert.ok(appeared, 'visitor did not appear near the player');
  player.set(500, 1.7, 500); camera.position.set(500, 6, 500);
  for (let i = 0; i < 20; i += 1) frame();
  assert.equal(visitor(), null, 'visitor remained near neither player nor observer');
  camera.position.set(334.5, 6, 337);
  let returned = false;
  for (let i = 0; i < 200 && !returned; i += 1) { frame(); returned = Boolean(visitor()); }
  assert.ok(returned, 'visitor did not load near the observer');
  player.set(334.5, 1.7, 338.5); camera.position.set(500, 6, 500);
  for (let i = 0; i < 20; i += 1) frame();
  assert.ok(visitor(), 'a distant observer removed the visitor near the player');
});

test('the VIA and SPOKE visitors can enter their buildings in the same scene', () => {
  const { city, player, camera, frame, visitor } = fixture([340, 1.7, 303]);
  camera.position.set(340, 6, 303);
  let together = 0;
  for (let tick = 0; tick < 2400 && together < 20; tick += 1) {
    frame(); const via = visitor(1), spoke = visitor(2);
    if (via) assertSafe(city, player, via);
    if (via && spoke && via.z > 328.5 && spoke.z > 283.5) together += 1;
  }
  assert.ok(together >= 20, 'the hall and cycle service visitors were not simultaneously inside');
});
