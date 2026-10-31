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

function fixture() {
  globalThis.window = new Surface(); window.innerHeight = 800;
  globalThis.document = { pointerLockElement: null };
  globalThis.matchMedia = () => ({ matches: false });
  const wall = { minX: -10, maxX: 10, minZ: 0.7, maxZ: 1, kind: 'building', cameraMaxY: 5 };
  const obstacles = [wall], scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), start = new Surface(), canvas = new Surface();
  camera.position.set(4, 1.7, 35);
  const city = { limit: 1000, obstacles, pedestrianObstacles: [], traffic: { vehicles: [] }, railService: { tryBoard: () => null }, busService: { tryBoard: () => null },
    lifts: [{ interact: () => null }], basketball: { interact: () => null, drop: () => {} }, lightArt: { interact: () => null }, arcade: { interact: () => null }, showroom: { interact: () => null }, library: { interact: () => null },
    groundHeight: () => 0, nearbyObstacles: () => obstacles, addDynamicObstacle(box) { obstacles.push(box); } };
  const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  return { controls, camera, wall, city, canvas };
}

function key(type, code) {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function pointer(target, type, pointerType, x) {
  const event = new Event(type, { cancelable: true });
  Object.assign(event, { pointerId: 1, pointerType, clientX: x, clientY: 50 }); target.dispatchEvent(event);
}

test('returning from observation preserves a walking view beside a wall', () => {
  const { controls, camera, wall, city } = fixture();
  controls.position.set(0, 1.7, 0);
  controls.state.yaw = 0; controls.state.pitch = 0;
  key('keydown', 'KeyS'); controls.update(0.05);
  const yaw = controls.state.yaw, player = controls.position.clone();
  assert.ok(player.z > 0.2 && camera.position.z < wall.minZ - 0.33);
  assert.equal(controls.toggleObservation(), true);
  controls.state.yaw = 1.1; controls.update(0.05);
  assert.equal(controls.toggleObservation(), true);
  controls.update(0.05);
  assert.ok(Math.abs(controls.state.yaw - yaw) < 1e-8, 'returning changed the saved walking view');
  assert.ok(controls.position.distanceTo(player) < 1e-8, 'returning moved the player');
  assert.ok(camera.position.z < wall.minZ - 0.33, 'returning moved the camera through the wall');
  assert.ok(isWalkable(controls.position.x, controls.position.z, city.nearbyObstacles(controls.position.x, controls.position.z), city.limit));
  const repeat = new Event('keydown', { cancelable: true });
  Object.defineProperties(repeat, { code: { value: 'KeyS' }, repeat: { value: true } });
  window.dispatchEvent(repeat); controls.update(0.05);
  assert.ok(Math.abs(controls.state.yaw - yaw) < 1e-8, 'the view changed during renewed movement');
  key('keyup', 'KeyS');
  for (let i = 0; i < 20; i += 1) controls.update(0.05);
  assert.ok(Math.abs(controls.state.yaw - yaw) > 0.1, 'automatic avoidance did not resume after movement');
});

for (const input of ['keyboard', 'mouse', 'touch']) test(`going to the observer beside a wall retains the ${input} view after the camera updates`, () => {
  const { controls, camera, wall, city, canvas } = fixture();
  assert.equal(controls.toggleObservation(), true);
  camera.position.set(0, 1.7, 0);
  controls.state.yaw = 0; controls.state.pitch = 0;
  if (input === 'keyboard') {
    key('keydown', 'KeyL');
    for (let i = 0; i < 4; i += 1) controls.update(0.05);
    key('keyup', 'KeyL');
  } else {
    pointer(canvas, 'pointerdown', input, 50);
    pointer(window, 'pointermove', input, 130);
    pointer(window, 'pointerup', input, 130);
  }
  const yaw = controls.state.yaw;
  assert.ok(Math.abs(yaw) > 0.1, 'the manual view input did not rotate the observer');
  key('keydown', 'KeyG');
  assert.equal(controls.state.observing, false, 'G did not move the player to the observer');
  for (let i = 0; i < 20; i += 1) controls.update(0.05);
  assert.ok(Math.abs(controls.state.yaw - yaw) < 1e-8, 'camera avoidance changed the direction selected in observation');
  assert.ok(camera.position.z < wall.minZ - 0.33, 'the camera crossed the wall');
  assert.ok(isWalkable(controls.position.x, controls.position.z, city.nearbyObstacles(controls.position.x, controls.position.z), city.limit));
  if (input === 'keyboard') {
    key('keydown', 'KeyS');
    for (let i = 0; i < 5; i += 1) controls.update(0.05);
    assert.ok(Math.abs(controls.state.yaw - yaw) < 1e-8, 'the camera changed heading while walking');
    key('keyup', 'KeyS');
    for (let i = 0; i < 20; i += 1) controls.update(0.05);
    assert.ok(Math.abs(controls.state.yaw - yaw) > 0.1, 'automatic avoidance did not resume after movement');
  }
});

test('going to the observer beside the real gym facade does not rotate the view', async () => {
  const noop = () => {};
  const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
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
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(), start = new Surface(), canvas = new Surface();
  const site = city.buildings.find((record) => record.type === 'pulseFitness');
  const x = site.x - 4, z = site.z + 7.15;
  const wall = city.nearbyObstacles(x, z).find((box) => box.kind === 'building' && box.minX < x && box.maxX > x && box.minZ > z && box.minZ - z < 1);
  assert.ok(wall && isWalkable(x, z, city.nearbyObstacles(x, z), city.limit));
  camera.position.set(4, 1.7, 35);
  const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  assert.equal(controls.toggleObservation(), true);
  camera.position.set(x, 1.7, z); controls.state.yaw = 0; controls.state.pitch = 0;
  assert.equal(controls.travelToObservation(), true);
  const yaw = controls.state.yaw;
  controls.update(0.05);
  assert.ok(Math.abs(controls.state.yaw - yaw) < 1e-8, 'the real glass facade changed the observer heading');
  assert.ok(camera.position.z < wall.minZ - 0.33, 'the camera passed through the real glass facade');

  key('keydown', 'KeyS');
  for (let i = 0; i < 12; i += 1) controls.update(0.05);
  const beforeObservation = controls.position.clone(), walkingYaw = controls.state.yaw;
  assert.ok(wall.minZ - beforeObservation.z < 0.6, 'walking did not reach the real facade');
  assert.equal(controls.toggleObservation(), true);
  controls.state.yaw = walkingYaw + 0.8; controls.update(0.05);
  assert.equal(controls.toggleObservation(), true); controls.update(0.05);
  assert.ok(Math.abs(controls.state.yaw - walkingYaw) < 1e-8, 'returning changed the view beside the real glass facade');
  assert.ok(controls.position.distanceTo(beforeObservation) < 1e-8, 'returning moved the player at the real facade');
  assert.ok(camera.position.z < wall.minZ - 0.33, 'returning crossed the real glass facade');
});
