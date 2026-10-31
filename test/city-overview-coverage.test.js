import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createControls } from '../src/city/controls.js';
import { renderCityScene } from '../src/city/camera.js';
import { WORLD_LIMIT, CHUNK_SIZE } from '../src/city/districts.js';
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

function key(type, code) {
  const event = new Event(type, { cancelable: true });
  Object.defineProperty(event, 'code', { value: code });
  window.dispatchEvent(event);
}
function fixture() {
  globalThis.window = new Surface(); window.innerHeight = 800;
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 16 / 9, 0.1, 3000);
  const start = new Surface(), canvas = new Surface();
  canvas.requestPointerLock = noop;
  camera.position.set(4, 1.7, 35);
  const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  return { scene, city, camera, controls };
}

test('the free overhead camera can frame the whole city and return to the player', () => {
  const { city, camera, controls } = fixture();
  const player = controls.position.clone();
  assert.equal(controls.toggleObservation(), true);
  assert.equal(controls.toggleFlightOverview(), true);
  controls.adjustPerspective(10);
  key('keydown', 'ShiftLeft'); key('keydown', 'Space');
  for (let i = 0; i < 150; i += 1) controls.update(0.05);
  key('keyup', 'Space'); key('keyup', 'ShiftLeft');
  camera.updateMatrixWorld(true);
  for (const x of [-city.map.extent, city.map.extent]) for (const z of [-city.map.extent, city.map.extent]) {
    const corner = new THREE.Vector3(x, 0, z).project(camera);
    assert.ok(Math.abs(corner.x) < 1 && Math.abs(corner.y) < 1 && Math.abs(corner.z) < 1, `city corner ${x}, ${z} is outside the camera at height ${camera.position.y}`);
  }
  key('keydown', 'KeyC');
  for (let i = 0; i < 10; i += 1) controls.update(0.05);
  key('keyup', 'KeyC');
  assert.ok(camera.position.y < 2200, 'the free camera could not descend');
  assert.ok(controls.position.distanceTo(player) < 1e-8, 'observation moved the player');
  assert.equal(controls.toggleObservation(), true);
  controls.update(0.05);
  assert.ok(controls.position.distanceTo(player) < 1e-8, 'returning from observation moved the player');
});

for (const mode of ['walk', 'fly']) test(`travelling from a high observation returns the ${mode} player safely`, () => {
  const { city, camera, controls } = fixture();
  const initialFar = camera.far;
  if (mode === 'fly') assert.equal(controls.toggleFlight(), true);
  assert.equal(controls.toggleObservation(), true);
  assert.equal(controls.toggleFlightOverview(), true);
  controls.adjustPerspective(10);
  key('keydown', 'ShiftLeft'); key('keydown', 'Space');
  for (let i = 0; i < 150; i += 1) controls.update(0.05);
  key('keyup', 'Space'); key('keyup', 'ShiftLeft');
  assert.ok(camera.position.y > 2000, 'the observer did not reach the high view');
  const yaw = controls.state.yaw, pitch = controls.state.pitch;
  assert.equal(controls.travelToObservation(), true, controls.state.driveNotice);
  assert.equal(controls.state.mode, mode);
  assert.equal(controls.state.observing, false);
  assert.ok(Math.abs(controls.state.yaw - yaw) < 1e-8 && Math.abs(controls.state.pitch - pitch) < 1e-8, 'the observed direction was lost');
  if (mode === 'fly') assert.ok(Math.abs(controls.position.y - 850) < 1e-8, 'the player exceeded the safe flight ceiling');
  else assert.ok(Math.abs(controls.position.y - 1.7 - city.groundHeight(controls.position.x, controls.position.z)) < 0.01, 'the player did not arrive on the ground');
  controls.update(0);
  assert.equal(camera.far, initialFar, 'the regular player view retained the high-altitude projection');
});

test('a high camera at the map edge keeps distant roads and nearby surfaces visible', () => {
  const { city, scene, camera, controls } = fixture();
  const initialFar = camera.far;
  controls.toggleObservation(); controls.toggleFlightOverview(); controls.adjustPerspective(10);
  key('keydown', 'ShiftLeft'); key('keydown', 'Space');
  for (let i = 0; i < 150; i += 1) controls.update(0.05);
  key('keyup', 'Space'); key('keyup', 'ShiftLeft');
  assert.equal(controls.travelTo(city.limit - 1, city.limit - 1), true);
  const road = new THREE.Vector3(-city.limit + 40, 0.005, -city.limit + 40), ground = road.clone();
  ground.y = -0.025;
  for (const altitude of [1201, 2200]) {
    camera.position.y = altitude;
    controls.state.yaw = Math.atan2(camera.position.x - road.x, camera.position.z - road.z);
    controls.state.pitch = Math.atan2(road.y - camera.position.y, Math.hypot(road.x - camera.position.x, road.z - camera.position.z));
    controls.update(0); camera.updateMatrixWorld(true);
    const ray = camera.getWorldDirection(new THREE.Vector3());
    const close = camera.position.clone().addScaledVector(ray, 0.5), middle = camera.position.clone().addScaledVector(ray, 60);
    const roadGaps = [];
    let closeVisible = false, middleVisible = false;
    const depth = (point, view) => Math.round((point.clone().project(view).z * 0.5 + 0.5) * (2 ** 24 - 1));
    const renderer = { autoClear: true, clearDepth() {}, render(_scene, view) {
      const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse));
      for (const dx of [-20, 0, 20]) for (const dz of [-20, 0, 20]) {
        const pavement = ground.clone().add(new THREE.Vector3(dx, 0, dz));
        const surface = road.clone().add(new THREE.Vector3(dx, 0, dz));
        if (frustum.containsPoint(surface) && frustum.containsPoint(pavement)) roadGaps.push(depth(pavement, view) - depth(surface, view));
      }
      if (frustum.containsPoint(close)) closeVisible = true;
      if (frustum.containsPoint(middle)) middleVisible = true;
    } };
    renderCityScene(renderer, scene, camera);
    assert.equal(roadGaps.length, 9, `a distant road was clipped at ${altitude}`);
    assert.ok(roadGaps.every((gap) => gap > 0), `a distant road and its ground have indistinguishable depth at ${altitude}: ${roadGaps}`);
    assert.ok(closeVisible && middleVisible, 'nearby geometry was clipped');
    assert.equal(renderer.autoClear, true);
  }
  camera.position.y = 1200; controls.update(0);
  assert.equal(camera.far, initialFar, 'ordinary flight height changed its projection');
  controls.toggleObservation(); controls.update(0);
  assert.equal(camera.far, initialFar, 'the low view did not restore its original far distance');
});

test('a high camera looking across the city keeps the distant road and forest visible', () => {
  const { scene, city, camera, controls } = fixture();
  camera.position.set(950, 1200, 950);
  const forest = scene.getObjectByName('forest nature reserve');
  const terminal = scene.getObjectByName('西城终点 railway terminal');
  const train = scene.getObjectByName('Lumen Central train');
  assert.ok(forest, 'the real forest was not found');
  assert.ok(terminal && train, 'the railway was not found');
  camera.lookAt(forest.position);
  city.update(0, 0, controls.position, camera.position, camera, camera.position);
  assert.equal(forest.visible, true, 'the forest disappeared while looking across the city');
  assert.equal(terminal.visible, true, 'the far railway terminal disappeared while looking across the city');
  assert.equal(train.visible, true, 'the far train disappeared while looking across the city');
  const distantRoad = scene.children.find((group) => {
    const center = group.userData.center;
    return center && center.x < -650 && center.z < -650 &&
      !Number.isInteger((center.x + WORLD_LIMIT) / CHUNK_SIZE - 0.5) && group.children[0]?.userData.spatialChunk;
  });
  assert.ok(distantRoad?.visible, 'a distant road chunk disappeared from the high view');
  camera.position.y = 2;
  city.update(1, 0, controls.position, camera.position, camera, camera.position);
  assert.equal(forest.visible, false, 'ground-level forest culling stopped');
  assert.equal(terminal.visible, false, 'ground-level terminal culling stopped');
  assert.equal(train.visible, false, 'ground-level train culling stopped');
});
