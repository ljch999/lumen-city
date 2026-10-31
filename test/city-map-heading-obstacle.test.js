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
class Surface extends EventTarget {
  style = {};
  hidden = false;
  querySelector() { return { textContent: '' }; }
  setPointerCapture() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
}
function makeControls(city, scene) {
  const camera = new THREE.PerspectiveCamera(), start = new Surface(), canvas = new Surface();
  camera.position.set(4, 1.7, 35);
  const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  controls.state.yaw = 0; controls.state.pitch = 0;
  return { controls, camera };
}
function key(type, code) {
  const event = new Event(type, { cancelable: true });
  Object.defineProperty(event, 'code', { value: code });
  window.dispatchEvent(event);
}

for (const initialView of ['first', 'third']) test(`a map relocation from ${initialView} person keeps the selected walking heading beside a wall`, () => {
  globalThis.window = new Surface(); window.innerHeight = 800;
  globalThis.document = { pointerLockElement: null };
  globalThis.matchMedia = () => ({ matches: false });
  const wall = { minX: -10, maxX: 10, minZ: 0.7, maxZ: 1, kind: 'building', cameraMaxY: 5 };
  const obstacles = [wall];
  const city = { limit: 1000, obstacles, pedestrianObstacles: [], traffic: { vehicles: [] }, railService: { tryBoard: () => null }, busService: { tryBoard: () => null },
    lifts: [{ interact: () => null }], basketball: { interact: () => null, drop: () => {} }, lightArt: { interact: () => null }, arcade: { interact: () => null }, showroom: { interact: () => null }, library: { interact: () => null },
    groundHeight: () => 0, nearbyObstacles: () => obstacles, addDynamicObstacle(box) { obstacles.push(box); } };
  const { controls, camera } = makeControls(city, new THREE.Scene());
  if (initialView === 'first') controls.toggleView();
  controls.state.started = false;
  assert.equal(controls.travelTo(0, 0), true);
  controls.update(0.05);
  controls.state.started = true;
  if (initialView === 'first') controls.toggleView();
  for (let i = 0; i < 20; i += 1) controls.update(0.05);
  assert.equal(controls.state.view, 'third');
  assert.ok(Math.abs(controls.state.yaw) < 1e-8, `the camera changed direction after the map closed: ${controls.state.yaw}`);
  assert.ok(camera.position.z < wall.minZ - 0.33, 'the camera crossed the wall');
  assert.ok(isWalkable(controls.position.x, controls.position.z, city.nearbyObstacles(controls.position.x, controls.position.z), city.limit));
  key('keydown', 'KeyS');
  for (let i = 0; i < 5; i += 1) controls.update(0.05);
  assert.ok(Math.abs(controls.state.yaw) < 1e-8, 'the camera changed heading while walking');
  key('keyup', 'KeyS');
  for (let i = 0; i < 20; i += 1) controls.update(0.05);
  assert.ok(Math.abs(controls.state.yaw) > 0.1, 'automatic avoidance did not resume after walking');
});

test('map relocation beside the real gym facade keeps the chosen heading', async () => {
  const noop = () => {};
  const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (value) => ({ width: value.length * 9 }) }, {
    get: (target, key) => key in target ? target[key] : noop,
    set: (target, key, value) => (target[key] = value, true),
  });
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
  const scene = new THREE.Scene(), city = createCity(scene), site = city.buildings.find((record) => record.type === 'pulseFitness');
  const x = site.x - 4, z = site.z + 7.15;
  const wall = city.nearbyObstacles(x, z).find((box) => box.kind === 'building' && box.minX < x && box.maxX > x && box.minZ > z && box.minZ - z < 1);
  assert.ok(wall && isWalkable(x, z, city.nearbyObstacles(x, z), city.limit));
  const { controls, camera } = makeControls(city, scene);
  controls.state.started = false;
  assert.equal(controls.travelTo(x, z), true);
  controls.update(0.05);
  controls.state.started = true;
  controls.update(0.05);
  assert.ok(Math.abs(controls.state.yaw) < 1e-8, `the real glass facade changed the map heading: ${controls.state.yaw}`);
  assert.ok(camera.position.z < wall.minZ - 0.33, 'the camera passed through the real glass facade');
});
