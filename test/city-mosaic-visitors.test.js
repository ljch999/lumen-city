import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MOSAIC_MARKET as site, nearMosaicCheckout, nearMosaicGrow } from '../src/city/mosaic-market.js';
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
  controls.position.set(386.6, 1.7, 652.1);
  const hips = scene.getObjectByName('pedestrians hips'), matrix = new THREE.Matrix4();
  let time = 0;
  function frame(delta = 0.1) {
    controls.update(delta);
    city.update(time, delta, controls.position, camera.position, camera, controls.focusPosition, false, controls.state.mode, controls.flightPath);
    controls.syncPassengerCamera(delta); time += delta;
  }
  function visitor(offset = 1) {
    const index = hips.count - offset - 3;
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
  assert.ok(person.z - 0.25 >= 630 + roadWidth(630) / 2 + 0.3 - 1e-7, 'visitor entered the north road');
  assert.ok(person.z + 0.25 <= 675 - roadWidth(675) / 2 - 0.3 + 1e-7, 'visitor entered the south road');
  assert.ok(person.x - 0.25 >= 360 + roadWidth(360) / 2 + 0.3 - 1e-7, 'visitor entered the west road');
  assert.ok(person.x + 0.25 <= 405 - roadWidth(405) / 2 - 0.3 + 1e-7, 'visitor entered the east road');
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

const end = { x: site.x - 3.2, z: site.z + 2.5 };
function key(type, code = 'KeyW') {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}

test('a customer walks in, faces the produce and returns to the sidewalk twice', () => {
  const { city, controls, frame, visitor } = fixture();
  let visits = 0, departures = 0, watching = false, stopped = 0, previous;
  for (let tick = 0; tick < 3600 && departures < 2; tick += 1) {
    frame(); const person = visitor(); if (!person) continue;
    assertSafe(city, controls.position, person);
    if (previous) assert.ok(Math.hypot(person.x - previous.x, person.z - previous.z) < 0.2, 'customer teleported');
    const atEnd = Math.hypot(person.x - end.x, person.z - end.z) < 0.1;
    stopped = atEnd && previous && Math.hypot(person.x - previous.x, person.z - previous.z) < 0.001 ? stopped + 0.1 : 0;
    if (!watching && stopped >= 3) {
      assert.ok(person.facing.x > 0.9, 'customer did not face the produce island');
      visits += 1; watching = true;
    }
    if (watching && person.z < 641 && person.x > 390.5) { departures += 1; watching = false; }
    previous = person;
  }
  assert.equal(visits, 2, 'customer did not stop at the produce twice');
  assert.equal(departures, 2, 'customer did not return to the sidewalk twice');
});

test('the player can walk in and use both demonstrations while the customer visits', () => {
  const { city, controls, frame, visitor } = fixture();
  let watching = false;
  for (let tick = 0; tick < 1600 && !watching; tick += 1) {
    frame(); const person = visitor(); if (person) { assertSafe(city, controls.position, person); watching = Math.hypot(person.x - end.x, person.z - end.z) < 0.1; }
  }
  assert.ok(watching, 'customer did not reach the produce');
  assert.equal(controls.travelTo(site.entranceX, site.entranceZ), true);
  function walkTo(x, z) {
    key('keydown');
    for (let tick = 0; tick < 700 && Math.hypot(x - controls.position.x, z - controls.position.z) > 0.11; tick += 1) {
      controls.state.yaw = Math.atan2(controls.position.x - x, controls.position.z - z); frame(0.02);
      const person = visitor(); if (person) assertSafe(city, controls.position, person);
    }
    key('keyup');
    assert.ok(Math.hypot(x - controls.position.x, z - controls.position.z) <= 0.11, `player could not reach ${x},${z}: ${controls.position.toArray()}`);
  }
  for (const point of [[382.5,646.5], [387.5,646.5], [387.5,648.15]]) walkTo(...point);
  assert.ok(nearMosaicCheckout(controls.position)); assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /模拟/);
  for (const point of [[387.5,646.5], [382.5,646.5], [377.5,646.5], [377.5,648.15]]) walkTo(...point);
  assert.ok(nearMosaicGrow(controls.position)); assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /模拟/);
});

for (const obstruction of ['sidewalk', 'entrance']) test(`the customer avoids or waits for a player blocking the ${obstruction} and resumes`, () => {
  const { city, controls, frame, visitor } = fixture();
  let blocked = false, observed = 0, reached = false;
  for (let tick = 0; tick < 2200 && !reached; tick += 1) {
    frame(); const person = visitor(); if (!person) continue;
    assertSafe(city, controls.position, person);
    const atSidewalk = person.x > 387.8 && person.x < 388.4 && Math.abs(person.z - 640.5) < 0.1;
    const atEntrance = person.z > 642.7 && person.z < 643.4 && Math.abs(person.x - 383.7) < 0.2;
    if (!blocked && (obstruction === 'sidewalk' ? atSidewalk : atEntrance)) {
      controls.position.set(person.x + (obstruction === 'sidewalk' ? -1.1 : 0), 1.7, person.z + (obstruction === 'entrance' ? 1.1 : 0));
      blocked = true;
    } else if (blocked && observed < 35) {
      observed += 1;
      if (observed === 35) controls.position.set(386.6, 1.7, 652.1);
    }
    reached ||= observed === 35 && Math.hypot(person.x - end.x, person.z - end.z) < 0.15;
  }
  assert.ok(blocked && observed === 35, `the ${obstruction} obstruction was not exercised`);
  assert.ok(reached, 'customer did not reach the produce after the obstruction cleared');
});

test('the customer and AERO visitor coexist around the player and an independent observer', () => {
  const { city, camera, controls, frame, visitor } = fixture();
  assert.equal(controls.toggleObservation(), true);
  camera.position.set(379.5, 6, 513.5);
  let together = 0;
  for (let tick = 0; tick < 2500 && together < 20; tick += 1) {
    frame(); const customer = visitor(), aero = visitor(2);
    if (customer) assertSafe(city, controls.position, customer);
    if (customer && aero && customer.z > 644 && aero.z > 504) together += 1;
  }
  assert.ok(together >= 20, 'both visitors were not simultaneously active in their locations');
});
