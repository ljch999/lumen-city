import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HOVER_DELIVERY as site, nearHoverControl } from '../src/city/hover-delivery.js';
import { HOVER_VISITOR_ROUTES } from '../src/city/hover-visitors.js';
import { MOSAIC_VISITOR_ROUTES } from '../src/city/mosaic-visitors.js';
import { roadWidth } from '../src/city/districts.js';
import { createControls } from '../src/city/controls.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop,
  set: (target, key, value) => (target[key] = value, true),
});
class Surface extends EventTarget {
  style = {}; hidden = false;
  querySelector() { return { textContent: '' }; }
  setPointerCapture() {}
  requestPointerLock() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
}
globalThis.document = { baseURI: new URL('../', import.meta.url).href, pointerLockElement: null, createElement: () => ({ getContext: () => context }) };
globalThis.matchMedia = () => ({ matches: false });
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
  globalThis.window = new Surface(); window.innerHeight = 800;
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), start = new Surface();
  camera.position.set(site.x - 3, 6, site.z - 18); camera.lookAt(site.x, 1, site.z);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start,
    hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  controls.position.set(site.x - 5.6, 1.7, site.z - 6);
  const hips = scene.getObjectByName('pedestrians hips'), matrix = new THREE.Matrix4();
  let time = 0;
  function frame(delta = 0.1) {
    controls.update(delta);
    city.update(time, delta, controls.position, camera.position, camera, controls.focusPosition, false, controls.state.mode, controls.flightPath);
    controls.syncPassengerCamera(delta); time += delta;
  }
  function visitor(offset = 1) {
    const index = hips.count - offset - 2;
    if (hips.geometry.getAttribute('instanceFade').getX(index) < 0.02) return null;
    hips.getMatrixAt(index, matrix);
    const position = new THREE.Vector3(), rotation = new THREE.Quaternion(), scale = new THREE.Vector3();
    matrix.decompose(position, rotation, scale);
    const box = city.pedestrianObstacles.find((item) => Math.abs((item.minX + item.maxX) / 2 - position.x) < 0.001 && Math.abs((item.minZ + item.maxZ) / 2 - position.z) < 0.001);
    assert.ok(box, 'a visible visitor lost their pedestrian collision');
    return { x: position.x, z: position.z, box, facing: new THREE.Vector3(0, 0, -1).applyQuaternion(rotation) };
  }
  return { city, camera, controls, frame, visitor };
}

function assertSafe(city, player, person) {
  assert.ok(person.z - 0.25 >= 765 + roadWidth(765) / 2 + 0.3 - 1e-7, 'visitor entered the north road');
  assert.ok(person.z + 0.25 <= 810 - roadWidth(810) / 2 - 0.3 + 1e-7, 'visitor entered the south road');
  assert.ok(person.x - 0.25 >= 315 + roadWidth(315) / 2 + 0.3 - 1e-7, 'visitor entered the west road');
  assert.ok(person.x + 0.25 <= 360 - roadWidth(360) / 2 - 0.3 + 1e-7, 'visitor entered the east road');
  assert.notEqual(city.groundHeight(person.x, person.z), null, 'visitor left walkable ground');
  for (const box of city.nearbyObstacles(person.x, person.z)) {
    const dx = Math.max(box.minX - person.x, 0, person.x - box.maxX), dz = Math.max(box.minZ - person.z, 0, person.z - box.maxZ);
    assert.ok(dx * dx + dz * dz >= 0.25 ** 2 - 1e-7, `visitor crossed an obstacle at ${person.x}, ${person.z}`);
  }
  assert.ok(Math.hypot(person.x - player.x, person.z - player.z) >= 0.79,
    `visitor and player too close: ${person.x},${person.z} and ${player.x},${player.z}`);
  for (const other of city.pedestrianObstacles) if (other !== person.box) {
    assert.ok(Math.hypot(person.x - (other.minX + other.maxX) / 2, person.z - (other.minZ + other.maxZ) / 2) >= 0.5 - 1e-5, 'visitor crossed another pedestrian');
  }
}

const end = { x: site.x + 2.3, z: site.z - 2.4 };

test('a visitor enters, faces the drone enclosure and returns to the sidewalk twice', () => {
  const { city, controls, frame, visitor } = fixture();
  let visits = 0, departures = 0, watching = false, stopped = 0, previous;
  for (let tick = 0; tick < 3600 && departures < 2; tick += 1) {
    frame(); const person = visitor(); if (!person) continue;
    assertSafe(city, controls.position, person);
    if (previous) assert.ok(Math.hypot(person.x - previous.x, person.z - previous.z) < 0.2, 'visitor teleported');
    const atEnd = Math.hypot(person.x - end.x, person.z - end.z) < 0.1;
    stopped = atEnd && previous && Math.hypot(person.x - previous.x, person.z - previous.z) < 0.001 ? stopped + 0.1 : 0;
    if (!watching && stopped >= 3) {
      assert.ok(person.facing.z > 0.9, 'visitor did not face the enclosure');
      visits += 1; watching = true;
    }
    if (watching && person.z < site.z - 12.4 && person.x > site.x + 9) { departures += 1; watching = false; }
    previous = person;
  }
  assert.equal(visits, 2, 'visitor did not watch the enclosure twice');
  assert.equal(departures, 2, 'visitor did not return to the sidewalk twice');
});

test('the player can operate the drone demonstration while a visitor watches', () => {
  const { city, controls, frame, visitor } = fixture();
  let watching = false;
  for (let tick = 0; tick < 1600 && !watching; tick += 1) {
    frame(); const person = visitor(); if (person) { assertSafe(city, controls.position, person); watching = Math.hypot(person.x - end.x, person.z - end.z) < 0.1; }
  }
  assert.ok(watching, 'visitor did not reach the enclosure');
  assert.ok(nearHoverControl(controls.position));
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /启动.*模拟/);
  for (let tick = 0; tick < 20; tick += 1) { frame(); const person = visitor(); if (person) assertSafe(city, controls.position, person); }
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /暂停.*模拟/);
});

for (const obstruction of ['sidewalk', 'entrance']) test(`the visitor avoids or waits for a player blocking the ${obstruction} and resumes`, () => {
  const { city, controls, frame, visitor } = fixture();
  let blocked = false, observed = 0, reached = false;
  for (let tick = 0; tick < 2200 && !reached; tick += 1) {
    frame(); const person = visitor(); if (!person) continue;
    assertSafe(city, controls.position, person);
    const atSidewalk = person.x > site.x + 6 && person.x < site.x + 6.6 && Math.abs(person.z - (site.z - 12.5)) < 0.1;
    const atEntrance = person.z > site.z - 10.3 && person.z < site.z - 9.7 && Math.abs(person.x - site.x) < 0.2;
    if (!blocked && (obstruction === 'sidewalk' ? atSidewalk : atEntrance)) {
      controls.position.set(person.x + (obstruction === 'sidewalk' ? -1.1 : 0), 1.7, person.z + (obstruction === 'entrance' ? 1.1 : 0));
      blocked = true;
    } else if (blocked && observed < 35) {
      observed += 1;
      if (observed === 35) controls.position.set(site.x - 5.6, 1.7, site.z - 6);
    }
    reached ||= observed === 35 && Math.hypot(person.x - end.x, person.z - end.z) < 0.15;
  }
  assert.ok(blocked && observed === 35, `the ${obstruction} obstruction was not exercised`);
  assert.ok(reached, 'visitor did not reach the enclosure after the obstruction cleared');
});

test('two visitors approaching each other keep clear and continue to their destinations', () => {
  const originalRoutes = MOSAIC_VISITOR_ROUTES.slice();
  const route = HOVER_VISITOR_ROUTES[0];
  MOSAIC_VISITOR_ROUTES.splice(0, MOSAIC_VISITOR_ROUTES.length, { ...route, points: [...route.points].reverse() });
  let current;
  try { current = fixture(); } finally { MOSAIC_VISITOR_ROUTES.splice(0, MOSAIC_VISITOR_ROUTES.length, ...originalRoutes); }
  const { city, controls, frame, visitor } = current;
  controls.position.set(site.x - 11.5, 1.7, site.z - 3);
  let closest = Infinity, hoverReached = false, otherReached = false;
  for (let tick = 0; tick < 2600 && !(hoverReached && otherReached); tick += 1) {
    frame(); const hover = visitor(), other = visitor(2);
    if (hover) assertSafe(city, controls.position, hover);
    if (other) assertSafe(city, controls.position, other);
    if (!hover || !other) continue;
    closest = Math.min(closest, Math.hypot(hover.x - other.x, hover.z - other.z));
    hoverReached ||= Math.hypot(hover.x - end.x, hover.z - end.z) < 0.15;
    otherReached ||= Math.hypot(other.x - route.points[0].x, other.z - route.points[0].z) < 0.15;
  }
  assert.ok(closest > 1.09 && closest < 1.3, `visitors did not safely pass at close range: ${closest}`);
  assert.ok(hoverReached && otherReached, 'visitors did not both continue after meeting');
});

test('HOVER and MOSAIC visitors coexist around the player and an independent observer', () => {
  const { city, camera, controls, frame, visitor } = fixture();
  assert.equal(controls.toggleObservation(), true);
  camera.position.set(379.5, 6, 634.25);
  let together = 0;
  for (let tick = 0; tick < 2500 && together < 20; tick += 1) {
    frame(); const hover = visitor(), mosaic = visitor(2);
    if (hover) assertSafe(city, controls.position, hover);
    if (hover && mosaic && hover.z > site.z - 9 && mosaic.z > 644) together += 1;
  }
  assert.ok(together >= 20, 'both visitors were not simultaneously active in their locations');
});
