import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createControls } from '../src/city/controls.js';
import { cityPlaces } from '../src/city/city-places.js';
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
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function fixture() {
  globalThis.window = new Surface(); window.innerHeight = 800;
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(), start = new Surface(), canvas = new Surface();
  canvas.requestPointerLock = noop;
  const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  const record = city.buildings.find((item) => item.type === 'neighborhoodShops');
  const direction = record.rotation === 0 ? 1 : -1;
  const point = (x, z, y = 1.7) => new THREE.Vector3(record.x + direction * x * record.scaleX, y, record.z + direction * z * record.scaleZ);
  return { scene, city, camera, controls, record, point, direction };
}

test('both neighborhood shops can be entered and exited from their map locations', () => {
  const { city, controls, record, point, direction } = fixture();
  for (const [name, localX] of [['栖林社区·面包店入口', -7.7], ['栖林社区·创客工作室入口', 7.7]]) {
    const start = point(localX, 3.4), place = cityPlaces(city).find(([label]) => label === name);
    assert.ok(Math.hypot(place[1] - start.x, place[2] - start.z) < 0.01);
    assert.equal(controls.travelTo(start.x, start.z), true);
    controls.state.yaw = direction === 1 ? 0 : Math.PI;
    key('keydown', 'KeyW');
    for (let i = 0; i < 160; i += 1) controls.update(0.02);
    key('keyup', 'KeyW');
    assert.ok(direction * (controls.position.z - record.z) / record.scaleZ < -6, `${name} is blocked on entry`);
    key('keydown', 'KeyS');
    for (let i = 0; i < 160; i += 1) controls.update(0.02);
    key('keyup', 'KeyS');
    assert.ok(direction * (controls.position.z - record.z) / record.scaleZ > 2.5, `${name} is blocked on exit`);
  }
});

test('the maker printer starts when a walking player approaches, completes, and can be started again', () => {
  const { scene, city, camera, point } = fixture(), player = point(6.8, -6.8);
  camera.position.copy(player);
  const vase = scene.getObjectByName('maker printed vase'), head = scene.getObjectByName('maker printer nozzle');
  const update = (time, delta, walking) => city.update(time, delta, player, camera.position, camera, player, walking);
  update(0, 0.1, false);
  assert.equal(vase.scale.y, 1, 'observation or flight started the printer');
  update(0.1, 0.1, true);
  assert.equal(vase.scale.y, 1, 'returning from observation started the printer without walking');
  player.copy(point(6.8, -5.3)); update(0.2, 0.1, true);
  player.copy(point(6.8, -5.45)); update(0.3, 0.1, true);
  assert.ok(vase.scale.y < 0.1 && city.neighborhoodMaker.hint(player).includes('正在打印'));
  const initialHead = head.position.y;
  for (let i = 1; i <= 130; i += 1) update(i * 0.1, 0.1, true);
  assert.equal(vase.scale.y, 1);
  assert.ok(head.position.y > initialHead && city.neighborhoodMaker.hint(player).includes('已完成'));
  player.copy(point(6.8, -5.3)); update(14, 0.1, true);
  player.copy(point(6.8, -5.45)); update(14.1, 0.1, true);
  assert.ok(vase.scale.y < 0.1, 'printer did not restart after leaving and returning');
});

test('shop ceilings shelter the interiors and keep walking, observation, and flight out of the upper mass', () => {
  const { city, camera, controls, point } = fixture();
  for (const localX of [-7.7, 7.7]) {
    const inside = point(localX, -5), high = point(localX, -5, 5.5);
    assert.equal(city.walkSurface(inside.x, inside.z, 0), 0);
    assert.equal(city.walkSurface(high.x, high.z, 4), null);
    assert.equal(controls.travelTo(inside.x, inside.z), true);
    assert.equal(controls.toggleFlightOverview(), true);
    for (let i = 0; i < 40; i += 1) controls.update(0.05);
    assert.ok(camera.position.y < 3.8, 'indoor overview passed through the shop ceiling');
    assert.equal(controls.toggleFlightOverview(), true);
    camera.position.copy(inside);
    if (!city.raining) city.toggleWeather();
    for (let i = 0; i < 8; i += 1) city.update(i * 0.1, 0.1, inside, camera.position, camera);
    assert.equal(city.underRainRoof, true, 'rain entered the shop');
    assert.equal(controls.toggleFlight(), true);
    controls.position.y = high.y;
    assert.equal(controls.travelTo(high.x, high.z), true);
    assert.ok(Math.hypot(controls.position.x - high.x, controls.position.z - high.z) > 5, 'flight travel entered the solid upper storey');
    assert.equal(controls.toggleFlight(), true);
  }
});
