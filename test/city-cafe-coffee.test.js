import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createControls } from '../src/city/controls.js';
import { cityPlaces } from '../src/city/city-places.js';
import { createCafeCoffee } from '../src/city/cafe-coffee.js';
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

test('a player can walk from the map entrance to order, carry and drink coffee', () => {
  globalThis.window = new Surface(); window.innerHeight = 800;
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera();
  const canvas = new Surface(), start = new Surface(); canvas.requestPointerLock = noop;
  const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  const site = city.buildings.find((record) => record.type === 'auraCafe');
  const place = cityPlaces(city).find(([name]) => name === '曙光咖啡馆');
  assert.deepEqual(place.slice(1, 3), [site.x, site.z + 10.5]);
  assert.equal(controls.travelTo(place[1], place[2]), true);
  controls.state.yaw = 0;
  const explorer = scene.getObjectByName('city explorer'); explorer.add(city.cafe.cup);
  let time = 0;
  function tick(delta = 0.02) {
    time += delta; controls.update(delta);
    city.update(time, delta, controls.position, camera.position, camera, controls.focusPosition, true, controls.state.mode);
  }
  function walkUntil(code, arrived, limit = 300) {
    key('keydown', code);
    for (let i = 0; i < limit && !arrived(); i += 1) tick();
    key('keyup', code);
    assert.ok(arrived(), `the route was blocked at ${controls.position.toArray()}`);
  }
  tick();
  walkUntil('KeyW', () => controls.position.z < site.z - 3.2);
  walkUntil('KeyA', () => controls.position.x < site.x - 5.3);
  walkUntil('KeyW', () => controls.position.z < site.z - 3.8);
  const stream = scene.getObjectByName('Aura cafe espresso stream');
  assert.equal(stream.visible, true, 'walking to the counter did not start coffee');
  assert.match(city.cafe.hint(controls.position), /正在制作/);
  for (let i = 0; i < 81; i += 1) tick(0.1);
  assert.equal(stream.visible, false);
  assert.equal(city.cafe.cup.visible, true, 'coffee was not picked up at the counter');
  const before = city.cafe.cup.getWorldPosition(new THREE.Vector3());
  walkUntil('KeyS', () => controls.position.z > site.z - 0.55);
  const after = city.cafe.cup.getWorldPosition(new THREE.Vector3());
  assert.ok(after.z - before.z > 2.5, 'the coffee cup did not follow the explorer');
  walkUntil('KeyD', () => controls.position.x > site.x + 3.3);
  assert.equal(city.cafe.cup.visible, false, 'coffee was not consumed near the table');
  assert.match(city.cafe.hint(controls.position), /已饮用/);
});

test('observation and teleports do not order coffee; an unfinished order survives leaving the district', () => {
  const site = { x: 157.5, z: -157.5, rotation: 0, scaleX: 1, scaleY: 1, scaleZ: 1 };
  const cafe = createCafeCoffee(site), player = new THREE.Vector3(0, 1.7, 0);
  const stream = cafe.group.getObjectByName('Aura cafe espresso stream');
  const stationCup = cafe.group.getObjectByName('Aura cafe brewing cup');
  cafe.update(0.1, player, false, true, 'walk');
  player.set(site.x - 5.3, 1.7, site.z - 4.2);
  cafe.update(0.1, player, true, true, 'walk');
  assert.equal(stream.visible, false, 'teleporting to the counter started an order');
  cafe.update(0.1, player, true, false, 'walk');
  cafe.update(0.1, player, true, true, 'walk');
  assert.equal(stream.visible, false, 'standing or observation started an order');
  player.z += 1; cafe.update(0.1, player, true, true, 'walk');
  player.z -= 0.45; cafe.update(0.1, player, true, true, 'walk');
  assert.equal(stream.visible, true);
  player.set(0, 1.7, 0); cafe.update(0.1, player, false, true, 'walk');
  cafe.update(8, player, false, true, 'walk');
  assert.equal(cafe.group.visible, false);
  assert.equal(stationCup.visible, true, 'the prepared coffee was lost while the district was unloaded');
  assert.equal(cafe.cup.visible, false);
  player.set(site.x - 5.3, 1.7, site.z - 3.2); cafe.update(0.1, player, true, true, 'walk');
  player.z -= 0.45; cafe.update(0.1, player, true, true, 'walk');
  assert.equal(cafe.cup.visible, true, 'returning to the counter did not collect the order');
  cafe.update(0.1, player, true, false, 'fly');
  assert.equal(cafe.cup.visible, false);
  cafe.update(0.1, player, true, true, 'walk');
  assert.equal(cafe.cup.visible, true, 'changing travel mode lost the coffee');
});
