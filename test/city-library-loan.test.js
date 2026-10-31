import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createControls } from '../src/city/controls.js';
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

test('the walkable library station lends and accepts the same atlas through player controls', () => {
  const scene = new THREE.Scene(), city = createCity(scene);
  const site = city.buildings.find((record) => record.type === 'library');
  const approach = new THREE.Vector3(site.x + 3.05, 1.7, site.z - 8.65);
  for (let x = 0; x <= 3.05; x += 0.05) {
    const worldX = site.x + x, worldZ = site.z - 8.65;
    assert.ok(isWalkable(worldX, worldZ, city.nearbyObstacles(worldX, worldZ).filter((box) => box.kind !== 'vehicle'), city.limit));
  }
  const camera = new THREE.PerspectiveCamera(), start = new Surface(), canvas = new Surface();
  canvas.requestPointerLock = noop; camera.position.copy(approach);
  const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  const avatar = scene.getObjectByName('city explorer');
  avatar.add(city.library.book);
  start.dispatchEvent(new Event('click'));
  const key = (type) => { const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: 'KeyE' }); window.dispatchEvent(event); };
  const stationBook = city.library.group.getObjectByName('library available city atlas');
  assert.equal(city.library.interact(new THREE.Vector3(site.x, 1.7, site.z)), null);
  assert.equal(city.library.interact(new THREE.Vector3(approach.x, 9, approach.z)), null);
  key('keydown'); key('keyup');
  assert.equal(city.library.borrowed, true);
  assert.equal(stationBook.visible, false);
  assert.equal(city.library.book.visible, true);
  assert.match(controls.state.driveNotice, /已借出/);
  controls.update(0.05);
  const before = city.library.book.getWorldPosition(new THREE.Vector3());
  controls.position.x -= 2;
  controls.update(0.05);
  const after = city.library.book.getWorldPosition(new THREE.Vector3());
  assert.ok(after.x - before.x < -1.9, 'the borrowed book did not follow the explorer');
  assert.equal(city.library.interact(controls.position), null, 'the book can be returned away from the station');
  city.library.update(false, 'fly');
  assert.equal(city.library.group.visible, false);
  assert.equal(city.library.book.visible, false);
  assert.equal(city.library.borrowed, true, 'switching mode lost the loan');
  city.library.update(true, 'walk');
  assert.equal(city.library.book.visible, true);
  controls.position.copy(approach);
  assert.equal(controls.toggleDrive(), true);
  assert.equal(city.library.borrowed, false);
  assert.equal(city.library.book.visible, false);
  assert.equal(stationBook.visible, true);
  assert.match(controls.state.driveNotice, /已归还/);
});
