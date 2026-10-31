import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createControls } from '../src/city/controls.js';
import { NORTH_HOUSE } from '../src/city/north-house.js';
import { ONE_LUMEN } from '../src/city/one-lumen.js';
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
  return { city, controls };
}
function flyTo(controls, x, eye, z) {
  if (controls.state.mode === 'walk') assert.equal(controls.toggleFlight(), true);
  assert.equal(controls.state.mode, 'fly');
  controls.position.set(x, eye, z);
}
function contains(box, x, z) {
  return x > box.minX && x < box.maxX && z > box.minZ && z < box.maxZ;
}
function assertLandingDoesNotCrossRoof(city, controls, fromEye, extra = []) {
  if (!controls.toggleFlight()) {
    assert.equal(controls.state.mode, 'fly');
    return;
  }
  assert.equal(controls.state.mode, 'walk');
  const { x, y, z } = controls.position, feet = y - 1.7;
  const fromCenter = fromEye - (1.7 - 0.13) / 2;
  const crossed = [...city.cameraSlabs, ...extra].find((box) => contains(box, x, z) && box.minY > feet + 0.02 && box.minY <= fromCenter);
  assert.equal(crossed, undefined, `landing crossed a roof at ${x}, ${y}, ${z}`);
}
function jumpInPlace(controls, x, z, floor, ceiling) {
  const start = floor + 1.7;
  controls.position.set(x, start, z);
  const key = new Event('keydown', { cancelable: true });
  Object.defineProperty(key, 'code', { value: 'Space' });
  window.dispatchEvent(key);
  assert.equal(controls.state.jumping, true);
  let highest = start;
  for (let i = 0; i < 100 && controls.state.jumping; i += 1) {
    controls.update(0.025);
    highest = Math.max(highest, controls.position.y);
  }
  assert.ok(highest > start + 0.2, 'jump never rose above the floor');
  assert.ok(highest + 0.13 <= ceiling + 0.005, 'head passed through the roof');
  assert.equal(controls.state.jumping, false, `jump did not finish at ${x}, ${z}: ${controls.position.toArray()}`);
  assert.ok(Math.abs(controls.position.y - start) < 1e-7, `jump did not return to the floor at ${x}, ${z}`);
}

test('flight lands under covered bridge and wing roofs only from below them', () => {
  const { city, controls } = fixture();
  const points = [
    [NORTH_HOUSE, -3, -6.6], [NORTH_HOUSE, 3, -6.6], [NORTH_HOUSE, 0, -4],
    [ONE_LUMEN, -1.8, 8], [ONE_LUMEN, 1.8, 8], [ONE_LUMEN, 0, 4],
  ];
  for (const [site, dx, dz] of points) {
    const x = site.x + dx, z = site.z + dz;
    assert.ok(city.cameraSlabs.some((box) => contains(box, x, z) && box.minY > 25 && box.maxY < 25.21));
    for (const eye of [25.01 + 1.7 + 0.35, 25.01 + 1.7 - 0.05, 61.7]) {
      flyTo(controls, x, eye, z);
      assertLandingDoesNotCrossRoof(city, controls, eye);
    }
    flyTo(controls, x, 25.35, z);
    assert.equal(controls.toggleFlight(), true, `head overlapping the roof could not descend at ${x}, ${z}`);
    assert.ok(Math.abs(controls.position.x - x) < 1e-7 && Math.abs(controls.position.z - z) < 1e-7);
    assert.ok(Math.abs(controls.position.y - site.bridgeHeight - 1.7) < 1e-7);
    flyTo(controls, x, 24.8, z);
    assert.equal(controls.toggleFlight(), true, `low flight could not land at ${x}, ${z}`);
    assert.ok(Math.abs(controls.position.x - x) < 1e-7 && Math.abs(controls.position.z - z) < 1e-7);
    assert.ok(Math.abs(controls.position.y - site.bridgeHeight - 1.7) < 1e-7);
  }
});

test('the lift cabin roof protects its upper landing while low flight can land inside', () => {
  const { city, controls } = fixture();
  for (const [site, lift, dz, prefix] of [[NORTH_HOUSE, city.northLift, -8.3, 'North House'], [ONE_LUMEN, city.oneLift, 8.3, 'One Lumen']]) {
    const rider = new THREE.Vector3(site.x, 1.7, site.z + dz);
    assert.equal(lift.interact(rider).action, 'board');
    for (let i = 0; i < 240 && lift.phase !== 'open'; i += 1) lift.update(0.05, rider, []);
    assert.equal(lift.height, site.bridgeHeight);
    const mesh = lift.group.getObjectByName(`${prefix} lift cabin ceiling`);
    lift.group.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(mesh);
    const roof = { minX: bounds.min.x, maxX: bounds.max.x, minY: bounds.min.y, maxY: bounds.max.y, minZ: bounds.min.z, maxZ: bounds.max.z };
    flyTo(controls, site.x, 61.7, site.z + dz);
    assertLandingDoesNotCrossRoof(city, controls, 61.7, [roof]);
    flyTo(controls, site.x, 24.8, site.z + dz);
    assert.equal(controls.toggleFlight(), true);
    assert.ok(Math.abs(controls.position.x - site.x) < 1e-7 && Math.abs(controls.position.z - site.z - dz) < 1e-7);
    assert.ok(Math.abs(controls.position.y - site.bridgeHeight - 1.7) < 1e-7);
    jumpInPlace(controls, site.x, site.z + dz, site.bridgeHeight, roof.minY);
  }
});

test('a normal jump under the sky roofs returns to the same floor', () => {
  const { controls } = fixture();
  for (const [site, dx, dz] of [[NORTH_HOUSE, 3, -6.6], [NORTH_HOUSE, 0, -4], [ONE_LUMEN, -1.8, 8], [ONE_LUMEN, 0, 4]]) {
    jumpInPlace(controls, site.x + dx, site.z + dz, site.bridgeHeight, 25.01);
  }
});

test('flight can still land from high above on an open sky deck', () => {
  const { controls } = fixture();
  flyTo(controls, -22.5, 75, -30.3);
  assert.equal(controls.toggleFlight(), true);
  assert.deepEqual(controls.position.toArray(), [-22.5, 54.7, -30.3]);
});
