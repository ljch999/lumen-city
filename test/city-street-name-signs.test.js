import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createControls } from '../src/city/controls.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (value) => ({ width: value.length * 9 }) }, {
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

test('a street sign lets pedestrians pass below while map relocation avoids it at sign height', () => {
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(), start = new Surface();
  camera.position.set(4, 1.7, 35);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  const signs = city.nearbyLayerObstacles(12, 12).filter((box) => box.kind === 'street-name-sign');
  assert.ok(signs.length, 'the central junction has no street sign');
  const sign = signs.find((box) => box.maxX - box.minX > 1);
  assert.ok(sign, 'the street sign has no horizontal panel');
  const x = sign.minX + 0.1, z = (sign.minZ + sign.maxZ) / 2;
  controls.state.started = false;
  assert.equal(controls.travelTo(x, z), true);
  assert.ok(Math.hypot(controls.position.x - x, controls.position.z - z) < 0.1, 'the sign blocked a pedestrian below it');
  controls.state.started = true;
  assert.equal(controls.toggleFlight(), true);
  controls.position.y = (sign.minY + sign.maxY) / 2;
  controls.state.started = false;
  assert.equal(controls.travelTo(x, z), true);
  assert.ok(Math.hypot(controls.position.x - x, controls.position.z - z) > 0.1, 'flight relocation passed through the street sign');
  assert.ok(city.nearbyLayerObstacles(x, z).includes(sign), 'the sign disappeared from nearby elevated obstacles');
});
