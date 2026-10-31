import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createControls } from '../src/city/controls.js';
import { cityPlaces } from '../src/city/city-places.js';
import { createCoastLabExhibit, nearCoastLabConsole } from '../src/city/coast-lab-exhibit.js';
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
const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(), start = new Surface();
const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
start.dispatchEvent(new Event('click')); controls.update(0);

function key(type, code) {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function walkUntil(arrived) {
  key('keydown', 'KeyW');
  for (let i = 0; i < 500 && !arrived(); i += 1) controls.update(0.05);
  key('keyup', 'KeyW');
  assert.ok(arrived(), `walk was blocked at ${controls.position.toArray()}`);
}

test('a visitor walks from the promenade into the centre, switches the water simulation and returns', () => {
  const place = cityPlaces(city).find(([name]) => name === '滨海探索长廊·公共中心入口');
  assert.deepEqual(place.slice(1, 3), [427.5, 342]);
  assert.equal(controls.travelTo(436, 342), true);
  controls.state.yaw = Math.PI / 2; walkUntil(() => controls.position.x < 423.8);
  controls.state.yaw = Math.PI; walkUntil(() => controls.position.z > 347.8);
  controls.state.yaw = Math.PI / 2; walkUntil(() => controls.position.x < 420.6);
  assert.ok(nearCoastLabConsole(controls.position));
  assert.match(city.coastLab.hint(controls.position), /模拟/);
  const water = scene.getObjectByName('Coast Lab simulated water'), light = scene.getObjectByName('Coast Lab simulated light');
  const display = scene.getObjectByName('Coast Lab water condition display');
  const initialOpacity = water.material.opacity, initialColor = water.material.color.clone(), initialLight = light.material.opacity, version = display.material.map.version;
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /浑浊.*模拟|模拟.*浑浊/);
  assert.ok(water.material.opacity - initialOpacity >= 0.3 && !water.material.color.equals(initialColor) && light.material.opacity < initialLight && display.material.map.version > version, 'the display, water and light did not switch together');
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /清澈/);
  assert.equal(water.material.opacity, initialOpacity);
  assert.ok(water.material.color.equals(initialColor));
  assert.equal(light.material.opacity, initialLight);
  controls.state.yaw = -Math.PI / 2; walkUntil(() => controls.position.x > 423.7);
  controls.state.yaw = 0; walkUntil(() => controls.position.z < 342.1);
  controls.state.yaw = -Math.PI / 2; walkUntil(() => controls.position.x > 434.5);
});

test('the model stays within the solid table and its actual height blocks walking and jumping', () => {
  const exhibit = createCoastLabExhibit(); exhibit.group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(exhibit.group.getObjectByName('Coast Lab seagrass model'));
  assert.ok(bounds.min.x >= -11.575 && bounds.max.x <= -8.025 && bounds.min.z >= -13.8 && bounds.max.z <= -10.4 && bounds.max.y <= 2.24,
    `model exceeds the table collider: ${bounds.min.toArray()} / ${bounds.max.toArray()}`);
  const x = 417.7, z = 347.9;
  const table = city.nearbyObstacles(x, z).find((item) => item.kind === 'landmark' && item.minX <= x && item.maxX >= x && item.minZ <= z && item.maxZ >= z && item.cameraMaxY === 2.24);
  assert.ok(table, 'the model has no height-aware collider');
  for (const jump of [false, true]) {
    assert.equal(controls.travelTo(421.0, z), true); controls.state.yaw = Math.PI / 2;
    if (jump) { key('keydown', 'Space'); key('keyup', 'Space'); assert.equal(controls.state.jumping, true); }
    key('keydown', 'KeyW'); for (let i = 0; i < 50; i += 1) controls.update(0.05); key('keyup', 'KeyW');
    assert.ok(controls.position.x >= table.maxX + 0.33, 'player crossed the exhibit table');
  }
});
