import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createHorizonFloristBuilding } from '../src/city/buildings.js';
import { HORIZON_FLORIST } from '../src/city/horizon-florist.js';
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

test('the florist keeps a clear entrance while windows and displays block movement', () => {
  const building = createHorizonFloristBuilding(); building.group.updateMatrixWorld(true);
  const hit = new THREE.Raycaster(new THREE.Vector3(0, 1.7, 12), new THREE.Vector3(0, 0, -1)).intersectObject(building.group, true)[0];
  assert.ok(hit && hit.distance > 8, 'a visible surface closes the entrance');
  for (const [x, z] of [[0, 9.1], [0, 3], [0, -4]]) assert.equal(isWalkable(x, z, building.colliders, 100), true);
  for (const [x, z] of [[5, 9.1], [9.5, 0], [0, -9.1], [6, -2.3], [-6.2, 0.2], [6.3, 6.65]]) assert.equal(isWalkable(x, z, building.colliders, 100), false);
});

test('the player can enter the florist from the mapped street entrance and walk back out', () => {
  const { city, controls } = fixture(), site = HORIZON_FLORIST;
  const place = cityPlaces(city).find(([name]) => name === 'HORIZON 城市花店·入口');
  assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  controls.state.yaw = 0;
  walkUntil(controls, 'KeyW', () => controls.position.z < site.z - 2);
  walkUntil(controls, 'KeyS', () => controls.position.z > site.z + 10);
});

test('the florist shelters its interior without blocking open air alongside the tower', () => {
  const { city, camera, controls } = fixture(), site = HORIZON_FLORIST;
  const player = controls.position.clone(); city.toggleWeather();
  for (const [x, z, sheltered] of [[0, 0, true], [0, 9.5, true], [0, 11.8, false]]) {
    camera.position.set(site.x + x, 1.7, site.z + z);
    city.update(0.5, 0.5, player, camera.position, camera);
    assert.equal(city.underRainRoof, sheltered, `wrong rain shelter at ${x}, ${z}`);
  }
  camera.position.set(site.x + 8, 8, site.z + 8); city.update(1, 0.5, player, camera.position, camera);
  assert.equal(city.underRainRoof, false);
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(site.x + 25, 8, site.z);
  assert.equal(controls.travelTo(site.x + 8, site.z + 8), true);
  assert.ok(Math.abs(controls.position.x - site.x - 8) < 0.05 && Math.abs(controls.position.z - site.z - 8) < 0.05);
  controls.position.set(site.x + 25, 8, site.z);
  assert.equal(controls.travelTo(site.x, site.z), true);
  assert.ok(Math.abs(controls.position.x - site.x) > 6.5 || Math.abs(controls.position.z - site.z) > 6.5);
});
