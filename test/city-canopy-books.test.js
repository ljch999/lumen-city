import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createCanopyBooksBuilding } from '../src/city/buildings.js';
import { CANOPY_BOOKS } from '../src/city/canopy-books.js';
import { canReadCanopyBooks } from '../src/city/canopy-reading.js';
import { createControls } from '../src/city/controls.js';
import { cityPlaces } from '../src/city/city-places.js';
import { isWalkable } from '../src/city/navigation.js';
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
globalThis.window = new Surface(); window.innerHeight = 800;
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
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), start = new Surface();
  camera.position.set(10.5, 1.7, 35);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  return { city, camera, controls };
}
function walkUntil(controls, code, arrived) {
  const send = (type) => { const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event); };
  send('keydown');
  for (let i = 0; i < 250 && !arrived(); i += 1) controls.update(0.05);
  send('keyup');
  assert.ok(arrived(), `walking was blocked at ${controls.position.toArray()}`);
}

test('the display opens reading through the real walking controls and excludes other modes', () => {
  const { city, controls } = fixture(), site = CANOPY_BOOKS;
  const place = cityPlaces(city).find(([name]) => name === 'CANOPY BOOKS 书店·入口');
  assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  controls.state.yaw = 0;
  walkUntil(controls, 'KeyW', () => controls.position.z < site.z + 5.1);
  assert.equal(canReadCanopyBooks(controls.position), true);
  assert.equal(canReadCanopyBooks(new THREE.Vector3(site.x, 1.7, site.z + 9)), false);
  assert.equal(canReadCanopyBooks(new THREE.Vector3(site.x, 9, site.z + 5)), false);
  assert.equal(canReadCanopyBooks(new THREE.Vector3(site.x + 2.2, 1.7, site.z + 3.5)), true);

  let opened = 0;
  window.addEventListener('city-canopy-reading', () => { opened += 1; });
  const key = (code, repeat = false) => {
    const event = new Event('keydown', { cancelable: true });
    Object.defineProperties(event, { code: { value: code }, repeat: { value: repeat } });
    window.dispatchEvent(event);
    window.dispatchEvent(Object.assign(new Event('keyup'), { code }));
    return event;
  };
  assert.equal(key('KeyE').defaultPrevented, true);
  assert.equal(opened, 1);
  key('KeyE', true);
  assert.equal(opened, 1, 'holding the key must not reopen the reader');
  controls.state.started = false;
  key('KeyE');
  assert.equal(opened, 1, 'paused controls must not trigger an interaction');
  controls.state.started = true;
  assert.equal(controls.toggleObservation(), true);
  key('KeyE');
  assert.equal(opened, 1, 'observation must not trigger an interaction');
  assert.equal(controls.toggleObservation(), true);
  assert.equal(controls.toggleFlight(), true);
  key('KeyE');
  assert.equal(opened, 1, 'flight ascent must not trigger an interaction');
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(site.x, 1.7, site.z + 5);
  assert.equal(controls.toggleDrive(), true);
  assert.equal(opened, 2, 'the shared interaction button must open the reader');
});

test('the bookshop has a clear entrance and its shelves, table, glazing and counter block passage', () => {
  const building = createCanopyBooksBuilding(); building.group.updateMatrixWorld(true);
  const hit = new THREE.Raycaster(new THREE.Vector3(0, 1.7, 12), new THREE.Vector3(0, 0, -1)).intersectObject(building.group, true)[0];
  assert.ok(hit && hit.distance > 6, 'a visible surface closes the entrance');
  for (const [x, z] of [[0, 9.2], [0, 5], [5, -4]]) assert.equal(isWalkable(x, z, building.colliders, 100), true);
  for (const [x, z] of [[6, 9.2], [10.1, 0], [0, -9.2], [0, 3.5], [3.25, -2.1], [-6.55, 6.1], [6.4, 6.1]]) {
    assert.equal(isWalkable(x, z, building.colliders, 100), false, `the fixture at ${x}, ${z} does not block movement`);
  }
});

test('the player can walk from the mapped entrance around the display, down an aisle and back out', () => {
  const { city, controls } = fixture(), site = CANOPY_BOOKS;
  const place = cityPlaces(city).find(([name]) => name === 'CANOPY BOOKS 书店·入口');
  assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  controls.state.yaw = 0;
  walkUntil(controls, 'KeyW', () => controls.position.z < site.z + 5);
  walkUntil(controls, 'KeyD', () => controls.position.x > site.x + 4.7);
  walkUntil(controls, 'KeyW', () => controls.position.z < site.z - 6);
  walkUntil(controls, 'KeyS', () => controls.position.z > site.z + 5);
  walkUntil(controls, 'KeyA', () => controls.position.x < site.x + 0.2);
  walkUntil(controls, 'KeyS', () => controls.position.z > site.z + 10.2);
});

test('the tower and its fins remain covered by layered camera and flight obstacles', () => {
  const { city } = fixture(), site = CANOPY_BOOKS, building = createCanopyBooksBuilding();
  building.group.updateMatrixWorld(true);
  const instance = new THREE.Matrix4(), matrix = new THREE.Matrix4(), point = new THREE.Vector3();
  building.group.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const positions = mesh.geometry.getAttribute('position'), count = mesh.isInstancedMesh ? mesh.count : 1;
    for (let index = 0; index < count; index += 1) {
      if (mesh.isInstancedMesh) { mesh.getMatrixAt(index, instance); matrix.multiplyMatrices(mesh.matrixWorld, instance); }
      else matrix.copy(mesh.matrixWorld);
      for (let vertex = 0; vertex < positions.count; vertex += 1) {
        point.fromBufferAttribute(positions, vertex).applyMatrix4(matrix);
        if (point.y < 4.75 - 0.001) continue;
        const x = site.x + point.x, z = site.z + point.z;
        const covered = city.nearbyLayerObstacles(x, z).some((volume) => point.y >= volume.minY - 0.001 && point.y <= volume.maxY + 0.001 &&
          x >= volume.minX - 0.001 && x <= volume.maxX + 0.001 && z >= volume.minZ - 0.001 && z <= volume.maxZ + 0.001);
        assert.ok(covered, `tower vertex is outside its collision volumes at ${x}, ${point.y}, ${z}`);
      }
    }
  });
});

test('the bookshop and canopy shelter rain without occupying open air beside the tower', () => {
  const { city, camera, controls } = fixture(), site = CANOPY_BOOKS, player = controls.position.clone();
  city.toggleWeather();
  for (const [x, z, sheltered] of [[0, 0, true], [0, 9.7, true], [0, 11.5, false]]) {
    camera.position.set(site.x + x, 1.7, site.z + z);
    city.update(0.5, 0.5, player, camera.position, camera);
    assert.equal(city.underRainRoof, sheltered, `wrong rain shelter at ${x}, ${z}`);
  }
  camera.position.set(site.x + 10, 8, site.z + 10); city.update(1, 0.5, player, camera.position, camera);
  assert.equal(city.underRainRoof, false);
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(site.x + 25, 8, site.z);
  assert.equal(controls.travelTo(site.x + 10, site.z + 10), true);
  assert.ok(Math.abs(controls.position.x - site.x - 10) < 0.05 && Math.abs(controls.position.z - site.z - 10) < 0.05);
  controls.position.set(site.x + 25, 8, site.z);
  assert.equal(controls.travelTo(site.x, site.z), true);
  assert.ok(Math.abs(controls.position.x - site.x) > 9.45 || Math.abs(controls.position.z - site.z) > 9.35);
});
