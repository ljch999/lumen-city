import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createCivicGalleryBuilding } from '../src/city/buildings.js';
import { CIVIC_GALLERY } from '../src/city/civic-gallery.js';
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
  style = {};
  hidden = false;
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
  camera.position.set(4, 1.7, 35);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  return { scene, city, camera, controls };
}
function key(type, code) {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function walkUntil(controls, code, arrived) {
  key('keydown', code);
  for (let i = 0; i < 250 && !arrived(); i += 1) controls.update(0.05);
  key('keyup', code);
  assert.ok(arrived(), `walk was blocked at ${controls.position.toArray()}`);
}

test('the exhibition doors are visually open and the exhibits and wall remain solid', () => {
  const building = createCivicGalleryBuilding(); building.group.updateMatrixWorld(true);
  for (const [origin, direction] of [
    [new THREE.Vector3(0, 1.7, 12), new THREE.Vector3(0, 0, -1)],
    [new THREE.Vector3(-12, 1.7, 0), new THREE.Vector3(1, 0, 0)],
  ]) {
    const hit = new THREE.Raycaster(origin, direction).intersectObject(building.group, true)[0];
    assert.ok(hit && hit.distance > 5, 'a visible surface closes an entrance');
  }
  for (const [x, z] of [[0, 9.5], [-10.3, 0], [0, 6.5]]) assert.equal(isWalkable(x, z, building.colliders, 100), true);
  for (const [x, z] of [[6, 9.5], [-10.3, 6], [10.3, 0], [0, -9.4], [0, -2], [-5.8, -2], [6.2, -2]]) {
    assert.equal(isWalkable(x, z, building.colliders, 100), false, `visible wall or artwork has no collision at ${x}, ${z}`);
  }
});

test('a player walks between both entrances from the actual city sidewalks', () => {
  const { city, controls } = fixture(), site = CIVIC_GALLERY;
  const place = cityPlaces(city).find(([name]) => name === '街心艺术馆·入口');
  assert.deepEqual(place.slice(1, 3), [site.x, site.z + 10.8]);
  assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  controls.state.yaw = 0;
  walkUntil(controls, 'KeyW', () => controls.position.z < site.z + 4);
  walkUntil(controls, 'KeyS', () => controls.position.z > site.z + 10.8);
  assert.equal(controls.travelTo(site.x - 11.2, site.z), true);
  controls.state.yaw = -Math.PI / 2;
  walkUntil(controls, 'KeyW', () => controls.position.x > site.x - 5);
  walkUntil(controls, 'KeyS', () => controls.position.x < site.x - 10.8);
});

test('rain, map flight and the follow camera respect the gallery roof and upper floors', () => {
  const { city, camera, controls } = fixture(), site = CIVIC_GALLERY;
  const player = controls.position.clone(); city.toggleWeather();
  for (const [x, z, sheltered] of [[0, 0, true], [0, 10.2, true], [-10.56, 0, true], [0, 12.1, false]]) {
    camera.position.set(site.x + x, 1.7, site.z + z);
    city.update(0.5, 0.1, player, camera.position, camera);
    assert.equal(city.underRainRoof, sheltered, `wrong rain shelter at ${x}, ${z}`);
  }
  assert.equal(city.walkSurface(site.x, site.z, 0), 0);
  assert.equal(city.walkSurface(site.x, site.z, 8), null);
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(site.x + 25, 8, site.z);
  assert.equal(controls.travelTo(site.x, site.z), true);
  assert.ok(Math.abs(controls.position.x - site.x) > 8 || Math.abs(controls.position.z - site.z) > 7, 'flight map travel entered the upper floor');
  controls.toggleView();
  controls.position.set(site.x - 9.5, 8, site.z);
  controls.state.pitch = 0; controls.state.yaw = Math.PI / 2;
  for (let frame = 0; frame < 30; frame += 1) controls.update(0.05);
  assert.ok(camera.position.x < site.x - 8.5, 'the follow camera passed through the upper gallery');
});

test('the sculpture reacts to the player rather than the independent camera', () => {
  const { scene, city, camera } = fixture(), site = CIVIC_GALLERY;
  const sculpture = scene.getObjectByName('Kinetic current');
  const far = new THREE.Vector3(site.x + 20, 1.7, site.z), near = new THREE.Vector3(site.x + 3, 1.7, site.z - 2);
  const cameraAtArtwork = new THREE.Vector3(site.x, 1.7, site.z - 2);
  const start = sculpture.rotation.y;
  city.update(1, 1, far, cameraAtArtwork, camera, cameraAtArtwork);
  const distantSpeed = sculpture.rotation.y - start;
  city.update(2, 1, near, cameraAtArtwork, camera, cameraAtArtwork);
  const closeSpeed = sculpture.rotation.y - start - distantSpeed;
  assert.ok(closeSpeed > distantSpeed * 2, 'approaching the artwork did not change its movement');
});

