import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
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

test('a player can touch the hanging bag, step back, and make it swing again', () => {
  const scene = new THREE.Scene(), city = createCity(scene);
  const site = city.buildings.find((record) => record.type === 'pulseFitness');
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), start = new Surface(), joystick = new Surface();
  camera.position.set(site.x, 1.7, site.z - 5.2);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick, knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  const screen = scene.getObjectByName('fitness bag counter'), pivot = scene.getObjectByName('fitness bag pivot');
  const texture = screen.material.map, initial = texture.version;
  let time = 0;
  const key = (type, code) => { const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event); };
  const step = (frames) => {
    for (let frame = 0; frame < frames; frame += 1) {
      controls.update(0.05);
      time += 0.05;
      const walking = controls.state.started && controls.state.mode === 'walk' && !controls.state.observing;
      city.update(time, 0.05, controls.position, camera.position, camera, controls.focusPosition, walking);
    }
  };
  const disabledApproach = () => {
    controls.position.set(site.x, 1.7, site.z - 6.5);
    for (let i = 0; i < 12; i += 1) { controls.position.z -= 0.05; step(1); }
    assert.equal(texture.version, initial, 'a non-walking mode counted a touch');
  };
  controls.toggleFlight();
  disabledApproach();
  controls.toggleFlight();
  controls.toggleObservation();
  disabledApproach();
  controls.toggleObservation();
  controls.state.started = false;
  disabledApproach();
  controls.state.started = true;
  assert.equal(controls.travelTo(site.x, site.z - 5.2), true);
  step(1);
  assert.ok(city.fitness.hint(controls.position));
  key('keydown', 'KeyW'); step(15); key('keyup', 'KeyW');
  assert.ok(texture.version > initial, 'touching the bag did not update the counter');
  assert.ok(pivot.rotation.x > 0.001 && pivot.rotation.z === 0, 'the bag did not swing away from the player');
  assert.ok(isWalkable(controls.position.x, controls.position.z, city.nearbyObstacles(controls.position.x, controls.position.z), city.limit), 'the player entered the bag collision');
  const afterFirst = texture.version;
  step(30);
  assert.equal(texture.version, afterFirst, 'a stationary player repeatedly triggered the bag');
  const stick = (type, y) => {
    const event = new Event(type, { cancelable: true });
    Object.assign(event, { pointerId: 1, pointerType: 'touch', clientX: 50, clientY: y });
    joystick.dispatchEvent(event);
  };
  stick('pointerdown', 85); step(6); stick('pointerup', 85);
  stick('pointerdown', 15); step(6); stick('pointerup', 15);
  assert.ok(texture.version > afterFirst, 'touch controls could not step back and touch again');
  const [, entryX, entryZ] = cityPlaces(city).find(([name]) => name === '脉动健身中心·入口');
  assert.ok(isWalkable(entryX, entryZ, city.nearbyObstacles(entryX, entryZ), city.limit), 'the gym entrance is obstructed');
  assert.equal(controls.travelTo(entryX, entryZ), true);
  assert.ok(controls.position.z > site.z + 7.8, 'the map placed the player beyond the entrance');
  assert.equal(controls.travelTo(500, 500), true);
  step(1);
  assert.equal(city.fitness.group.visible, false, 'the bag remained visible when its building was distant');
});
