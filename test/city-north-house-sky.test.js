import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { NORTH_HOUSE } from '../src/city/north-house.js';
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
  return { city, camera, controls, scene };
}
function walkUntil(controls, code, arrived) {
  const send = (type) => { const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event); };
  send('keydown');
  for (let i = 0; i < 400 && !arrived(); i += 1) controls.update(0.05);
  send('keyup');
  assert.ok(arrived(), `walking was blocked at ${controls.position.toArray()}`);
}
function advance(city, camera, controls) {
  for (let i = 0; i < 240 && city.northLift.phase !== 'open'; i += 1) {
    city.update(i * 0.05, 0.05, controls.position, camera.position, camera);
    controls.update(0);
  }
  assert.equal(city.northLift.phase, 'open');
}

test('a visitor walks around reception, rides to the sky lounge and returns to the lobby', () => {
  const { city, camera, controls } = fixture(), site = NORTH_HOUSE;
  const place = cityPlaces(city).find(([name]) => name === 'NORTH HOUSE 住宅大堂·入口');
  assert.ok(place, 'the mapped entrance is missing');
  assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  controls.state.yaw = 0;
  walkUntil(controls, 'KeyW', () => controls.position.z < site.z - 2.3);
  walkUntil(controls, 'KeyA', () => controls.position.x < site.x - 3.5);
  walkUntil(controls, 'KeyW', () => controls.position.z < site.z - 6.45);
  walkUntil(controls, 'KeyD', () => controls.position.x > site.x - 0.15);
  walkUntil(controls, 'KeyW', () => controls.position.z < site.z - 8.05);
  assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
  assert.equal(controls.state.mode, 'lift');
  advance(city, camera, controls);
  assert.equal(city.northLift.height, site.bridgeHeight);
  assert.ok(Math.abs(controls.position.y - site.bridgeHeight - 1.7) < 1e-7);
  walkUntil(controls, 'KeyS', () => controls.state.mode === 'walk');
  walkUntil(controls, 'KeyA', () => controls.position.x < site.x - 3.2);
  assert.equal(city.walkSurface(controls.position.x, controls.position.z, site.bridgeHeight), site.bridgeHeight);
  walkUntil(controls, 'KeyD', () => controls.position.x > site.x + 3.2);
  assert.equal(city.walkSurface(controls.position.x, controls.position.z, site.bridgeHeight), site.bridgeHeight);
  walkUntil(controls, 'KeyA', () => controls.position.x < site.x + 0.15);
  walkUntil(controls, 'KeyS', () => controls.position.z > site.z - 1);
  assert.equal(city.walkSurface(controls.position.x, controls.position.z, site.bridgeHeight), site.bridgeHeight);
  assert.equal(controls.toggleFlight(), true);
  controls.position.y += 0.4;
  assert.equal(controls.toggleFlight(), true, 'flight did not return to the skybridge');
  assert.ok(Math.abs(controls.position.y - site.bridgeHeight - 1.7) < 1e-7);
  walkUntil(controls, 'KeyW', () => controls.position.z < site.z - 8.05);
  assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
  advance(city, camera, controls);
  assert.equal(city.northLift.height, 0);
  walkUntil(controls, 'KeyS', () => controls.state.mode === 'walk');
  assert.ok(Math.abs(controls.position.y - 1.7) < 1e-7);
});

test('lounge furniture, perimeter and the empty lift shaft block walking while the deck supports it', () => {
  const { city } = fixture(), site = NORTH_HOUSE, y = site.bridgeHeight;
  const obstacles = (x, z) => city.nearbyLayerObstacles(x, z).filter((box) => y < box.maxY - 0.02 && y + 1.8 > box.minY + 0.02);
  for (const [dx, dz] of [[-3, -6.55], [3, -6.55], [0, -3], [0, 0]]) {
    assert.equal(city.walkSurface(site.x + dx, site.z + dz, y), y, `no floor at ${dx}, ${dz}`);
    assert.equal(isWalkable(site.x + dx, site.z + dz, obstacles(site.x + dx, site.z + dz), 200), true, `floor blocked at ${dx}, ${dz}`);
  }
  for (const [dx, dz] of [[-4.5, -9.25], [4.5, -7.55], [8, -8], [0, -8.3]]) {
    assert.equal(isWalkable(site.x + dx, site.z + dz, obstacles(site.x + dx, site.z + dz), 200), false, `missing collision at ${dx}, ${dz}`);
  }
  assert.equal(city.walkSurface(site.x + 5.2, site.z, 8), null);
});

test('flight placement avoids ceiling lights without blocking nearby lounge or bridge space', () => {
  const { controls, camera } = fixture(), site = NORTH_HOUSE;
  assert.equal(controls.toggleFlight(), true);
  for (const [localX, lightZ, clearZ] of [[-3.3, -7.74, -7.3], [3.3, -7.74, -7.3], [0, -0.34, 0.12]]) {
    const x = site.x + localX, targetZ = site.z + lightZ, openZ = site.z + clearZ;
    controls.position.set(site.x - 20, 24.8, site.z);
    assert.equal(controls.travelTo(x, targetZ), true);
    assert.ok(Math.hypot(controls.position.x - x, controls.position.z - targetZ) > 0.01, 'flight placement entered a ceiling light');
    controls.position.set(site.x - 20, 24.8, site.z);
    assert.equal(controls.travelTo(x, openZ), true);
    assert.ok(Math.hypot(controls.position.x - x, controls.position.z - openZ) < 1e-6, 'a ceiling light blocked nearby clear air');
  }
  const x = site.x - 3.3, z = site.z - 7.74;
  controls.position.set(site.x - 20, site.bridgeHeight + 1.84, site.z);
  assert.equal(controls.travelTo(x, z), true);
  assert.ok(Math.hypot(controls.position.x - x, controls.position.z - z) < 1e-6);
  assert.equal(controls.toggleFlight(), true);
  assert.ok(Math.abs(controls.position.y - site.bridgeHeight - 1.7) < 1e-6);
  controls.state.pitch = -1.55;
  controls.update(0.1);
  assert.ok(camera.position.y <= 24.886, `camera entered a ceiling light at ${camera.position.y}`);
  controls.state.yaw = 0;
  walkUntil(controls, 'KeyS', () => controls.position.z > site.z - 6.7);
  for (const localX of [-0.55, 0.55]) {
    assert.equal(controls.toggleFlight(), true);
    controls.position.set(site.x - 20, site.bridgeHeight + 1.84, site.z);
    assert.equal(controls.travelTo(site.x + localX, site.z - 6.4), true);
    assert.ok(Math.hypot(controls.position.x - site.x - localX, controls.position.z - site.z + 6.4) < 1e-6);
    assert.equal(controls.toggleFlight(), true);
    controls.state.yaw = 0;
    walkUntil(controls, 'KeyS', () => controls.position.z > site.z - 4.6);
  }
});

test('the lounge and the travelling cabin keep rain out', () => {
  const { scene, city, camera, controls } = fixture(), site = NORTH_HOUSE;
  controls.position.set(site.x, 1.7, site.z - 8.3);
  controls.state.view = 'first';
  city.toggleWeather();
  let time = 0;
  const step = () => {
    controls.update(0);
    scene.updateMatrixWorld(true);
    city.update(time, 0.1, controls.position, camera.position, camera);
    time += 0.1;
  };
  for (let i = 0; i < 10; i += 1) step();
  assert.equal(city.underRainRoof, true);
  assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
  for (const altitude of [8, 15, site.bridgeHeight]) {
    for (let i = 0; i < 120 && city.northLift.height < altitude; i += 1) step();
    for (let i = 0; i < 6; i += 1) step();
    assert.equal(city.underRainRoof, true, `rain entered the cabin near ${altitude} m`);
  }
  camera.position.set(site.x - 3, site.bridgeHeight + 1.7, site.z - 6.6);
  city.update(time, 0.1, controls.position, camera.position, camera);
  assert.equal(city.underRainRoof, true, 'rain entered the lounge');
});

test('flight map placement accepts exact supported height without entering the floor', () => {
  const { controls } = fixture(), site = NORTH_HOUSE;
  assert.equal(controls.toggleFlight(), true);
  for (const [dx, dz] of [[-3, -6.55], [3, -6.55], [0, -3]]) {
    const x = site.x + dx, z = site.z + dz;
    controls.position.set(site.x - 20, site.bridgeHeight + 1.7, site.z);
    assert.equal(controls.travelTo(x, z), true);
    assert.ok(Math.hypot(controls.position.x - x, controls.position.z - z) < 1e-6, `supported point was displaced at ${dx}, ${dz}`);
    assert.ok(Math.abs(controls.position.y - site.bridgeHeight - 1.7) < 1e-6);
    assert.equal(controls.toggleFlight(), true, 'could not land on the supported floor');
    assert.ok(Math.abs(controls.position.y - site.bridgeHeight - 1.7) < 1e-6);
    assert.equal(controls.toggleFlight(), true);
  }
  const x = site.x - 3, z = site.z - 6.55;
  controls.position.set(site.x - 20, site.bridgeHeight + 1.65, site.z);
  assert.equal(controls.travelTo(x, z), true);
  assert.ok(Math.hypot(controls.position.x - x, controls.position.z - z) > 0.01, 'flight placement entered the floor');
});
