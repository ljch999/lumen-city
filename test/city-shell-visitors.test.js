import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { SHELL_STATION as site, nearShellLocker } from '../src/city/shell-station.js';
import { createControls } from '../src/city/controls.js';
import { roadWidth } from '../src/city/districts.js';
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
  camera.position.set(site.x - 3, 5, site.z - 4); camera.lookAt(site.x, 1, site.z);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start,
    hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  controls.position.set(site.x + 2.2, 1.7, site.z + 4.5);
  const hips = scene.getObjectByName('pedestrians hips'), matrix = new THREE.Matrix4(), index = hips.count - 6;
  let time = 0;
  function frame(delta = 0.1) { city.update(time, delta, controls.position, camera.position, camera, camera.position); time += delta; }
  function visitor() {
    if (hips.geometry.getAttribute('instanceFade').getX(index) < 0.02) return null;
    hips.getMatrixAt(index, matrix);
    const position = new THREE.Vector3(), rotation = new THREE.Quaternion(), scale = new THREE.Vector3();
    matrix.decompose(position, rotation, scale);
    const box = city.pedestrianObstacles.find((item) => Math.abs((item.minX + item.maxX) / 2 - position.x) < 0.001 && Math.abs((item.minZ + item.maxZ) / 2 - position.z) < 0.001);
    assert.ok(box, 'a visible SHELL visitor lost their pedestrian collision');
    return { x: position.x, z: position.z, box, facing: new THREE.Vector3(0, 0, -1).applyQuaternion(rotation) };
  }
  return { city, camera, controls, frame, visitor };
}

function assertSafe(city, player, person) {
  assert.ok(person.z - 0.25 >= 450 + roadWidth(450) / 2 + 0.3 - 1e-7, 'visitor entered the north road');
  assert.ok(person.x + 0.25 <= 405 - roadWidth(405) / 2 - 0.3 + 1e-7, 'visitor entered the east road');
  assert.notEqual(city.groundHeight(person.x, person.z), null, 'visitor left walkable ground');
  for (const box of city.nearbyObstacles(person.x, person.z)) {
    const dx = Math.max(box.minX - person.x, 0, person.x - box.maxX), dz = Math.max(box.minZ - person.z, 0, person.z - box.maxZ);
    assert.ok(dx * dx + dz * dz >= 0.25 ** 2 - 1e-7, `visitor crossed an obstacle at ${person.x}, ${person.z}`);
  }
  assert.ok(Math.hypot(person.x - player.x, person.z - player.z) >= 0.79, 'visitor crossed the player');
  for (const other of city.pedestrianObstacles) if (other !== person.box) {
    assert.ok(Math.hypot(person.x - (other.minX + other.maxX) / 2, person.z - (other.minZ + other.maxZ) / 2) >= 0.5 - 1e-5, 'visitor crossed another pedestrian');
  }
}

const end = { x: site.x + 5.3, z: site.z + 4.7 };
test('a SHELL visitor reaches the lockers twice while the player operates the demo', () => {
  const { city, controls, frame, visitor } = fixture();
  let visits = 0, departures = 0, watching = false, stopped = 0, previous;
  for (let tick = 0; tick < 3600 && departures < 2; tick += 1) {
    frame(); const person = visitor(); if (!person) continue;
    assertSafe(city, controls.position, person);
    if (previous) assert.ok(Math.hypot(person.x - previous.x, person.z - previous.z) < 0.2, 'visitor teleported');
    const atEnd = Math.hypot(person.x - end.x, person.z - end.z) < 0.1;
    stopped = atEnd && previous && Math.hypot(person.x - previous.x, person.z - previous.z) < 0.001 ? stopped + 0.1 : 0;
    if (!watching && stopped >= 3) {
      assert.ok(person.facing.z > 0.9, 'visitor did not face the lockers');
      assert.ok(nearShellLocker(controls.position));
      assert.equal(controls.toggleDrive(), true);
      assert.match(controls.state.driveNotice, /模拟/);
      visits += 1; watching = true;
    }
    if (watching && person.z < 457 && person.x > 390) { departures += 1; watching = false; }
    previous = person;
  }
  assert.equal(visits, 2, 'visitor did not reach the lockers twice');
  assert.equal(departures, 2, 'visitor did not return to the sidewalk twice');
});

test('the player can walk from the entrance to the locker demo while the visitor is there', () => {
  const { city, controls, frame, visitor } = fixture();
  let watching = false;
  for (let tick = 0; tick < 1200 && !watching; tick += 1) {
    frame(); const person = visitor();
    watching = Boolean(person && Math.hypot(person.x - end.x, person.z - end.z) < 0.1);
  }
  assert.ok(watching, 'visitor did not reach the lockers');
  assert.equal(controls.travelTo(site.entranceX, site.entranceZ), true);
  const key = (type) => { const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: 'KeyW' }); window.dispatchEvent(event); };
  key('keydown');
  for (let tick = 0; tick < 400 && !nearShellLocker(controls.position); tick += 1) {
    controls.state.yaw = Math.atan2(controls.position.x - (site.x + 2.2), controls.position.z - (site.z + 4.5));
    controls.update(0.02); frame(0.02);
    const person = visitor(); if (person) assertSafe(city, controls.position, person);
  }
  key('keyup');
  assert.ok(nearShellLocker(controls.position), `player could not reach the locker demo: ${controls.position.toArray()}`);
  assert.equal(controls.toggleDrive(), true);
  assert.match(controls.state.driveNotice, /模拟/);
});

test('the SHELL visitor follows a nearby independent view and leaves when both are distant', () => {
  const { camera, controls, frame, visitor } = fixture();
  controls.position.set(500, 1.7, 500);
  let appeared = false;
  for (let tick = 0; tick < 200 && !appeared; tick += 1) { frame(); appeared = Boolean(visitor()); }
  assert.ok(appeared, 'visitor did not appear near the observing camera');
  camera.position.set(500, 6, 500);
  for (let tick = 0; tick < 20; tick += 1) frame();
  assert.equal(visitor(), null, 'visitor remained when neither player nor camera was nearby');
});

for (const obstruction of ['entrance', 'locker aisle']) test(`the SHELL visitor resumes after the player blocks the ${obstruction}`, () => {
  const { city, controls, frame, visitor } = fixture();
  let blocked = false, observed = 0, reached = false;
  for (let tick = 0; tick < 2000 && !reached; tick += 1) {
    frame(); const person = visitor(); if (!person) continue;
    assertSafe(city, controls.position, person);
    const atEntrance = person.z > 462.5 && person.z < 463.5 && Math.abs(person.x - site.x) < 0.2;
    const atAisle = person.z > 474.2 && person.z < 475 && Math.abs(person.x - end.x) < 0.2;
    if (!blocked && (obstruction === 'entrance' ? atEntrance : atAisle)) {
      controls.position.set(person.x, 1.7, person.z + 1.1); blocked = true;
    } else if (blocked && observed < 35) {
      observed += 1;
      if (observed === 35) controls.position.set(site.x + 2.2, 1.7, site.z + 4.5);
    }
    reached ||= observed === 35 && Math.hypot(person.x - end.x, person.z - end.z) < 0.15;
  }
  assert.ok(blocked && observed === 35, `the ${obstruction} obstruction was not exercised`);
  assert.ok(reached, 'visitor did not reach the lockers after the obstruction cleared');
});
