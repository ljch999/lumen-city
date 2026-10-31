import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createControls } from '../src/city/controls.js';
import { HOTEL_LOBBY_HEIGHT, HOTEL_SKY_HEIGHT, HOTEL_ROOF_HEIGHT, HOTEL_CROWN_HEIGHT } from '../src/city/hotel-sky-lift.js';
import { isWalkable } from '../src/city/navigation.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) },
  { get: (target, key) => key in target ? target[key] : noop, set: () => true });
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

test('the real hotel connects the street to its sky lounge by an operating lift', () => {
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  const hotel = city.buildings.find((record) => record.type === 'cityHotel');
  assert.deepEqual([hotel.x, hotel.z], [202.5, -202.5]);
  assert.ok(city.lifts.includes(city.hotelLift));
  const canvas = new Surface(), start = new Surface(); canvas.requestPointerLock = noop;
  camera.position.set(hotel.x, HOTEL_LOBBY_HEIGHT + 1.7, hotel.z + 15);
  const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  let time = 0;
  function step() {
    controls.update(0.05); time += 0.05;
    city.update(time, 0.05, controls.position, camera.position, camera);
  }
  function walkTo(x, z) {
    key('keydown', 'KeyW');
    for (let tick = 0; tick < 300 && Math.hypot(x - controls.position.x, z - controls.position.z) > 0.28; tick += 1) {
      controls.state.yaw = Math.atan2(controls.position.x - x, controls.position.z - z);
      step();
    }
    key('keyup', 'KeyW');
    assert.ok(Math.hypot(x - controls.position.x, z - controls.position.z) < 0.28, `hotel path blocked before ${x}, ${z}`);
  }
  function arrive(height) {
    let previous = controls.position.y;
    for (let tick = 0; tick < 300 && !(city.hotelLift.phase === 'open' && city.hotelLift.height === height); tick += 1) {
      step(); assert.ok(Math.abs(controls.position.y - previous) <= 0.326, 'the passenger jumped'); previous = controls.position.y;
    }
    assert.equal(city.hotelLift.height, height);
    assert.equal(city.hotelLift.phase, 'open');
  }
  walkTo(hotel.x, hotel.z + 2);
  walkTo(hotel.x + 2, hotel.z - 7.9);
  assert.equal(controls.toggleDrive(), true);
  assert.equal(controls.state.mode, 'lift');
  arrive(HOTEL_SKY_HEIGHT);
  walkTo(hotel.x + 2, hotel.z - 6.1);
  assert.equal(controls.state.mode, 'walk');
  walkTo(hotel.x, hotel.z - 2);
  assert.ok(Math.abs(controls.position.y - HOTEL_SKY_HEIGHT - 1.7) < 0.01);
  walkTo(hotel.x + 2, hotel.z - 7.9);
  assert.equal(controls.toggleDrive(), true);
  arrive(HOTEL_LOBBY_HEIGHT);
  walkTo(hotel.x + 2, hotel.z - 6.1);
  assert.equal(controls.state.mode, 'walk');
  walkTo(hotel.x, hotel.z + 15);
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(hotel.x + 15, 4, hotel.z - 10.5);
  assert.equal(controls.travelTo(hotel.x, hotel.z - 10.5), true);
  assert.ok(Math.abs(controls.position.x - hotel.x) > 4.3 || controls.position.z < hotel.z - 11.38 || controls.position.z > hotel.z - 9.18,
    'flight map travel entered the hotel entrance canopy');
  controls.position.set(hotel.x + 15, 2.5, hotel.z - 10.5);
  assert.equal(controls.travelTo(hotel.x, hotel.z - 10.5), true);
  assert.ok(Math.abs(controls.position.x - hotel.x) < 1e-7 && Math.abs(controls.position.z - hotel.z + 10.5) < 1e-7,
    'flight map travel could not reach the open space beneath the canopy');
});

test('the real hotel preserves safe entrances, roof landings and rain cover', () => {
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  const site = city.buildings.find((record) => record.type === 'cityHotel');
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let distance = 0; distance <= 20; distance += 0.1) {
    const x = site.x + dx * distance, z = site.z + dz * distance;
    const obstacles = city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle').concat(city.nearbyLayerObstacles(x, z).filter((box) => box.minY < 1.8 && box.maxY > 0));
    assert.ok(isWalkable(x, z, obstacles, city.limit), `hotel street entrance blocked at ${x}, ${z}`);
  }
  for (const [feet, expected] of [[70, HOTEL_CROWN_HEIGHT], [53, HOTEL_ROOF_HEIGHT], [48, HOTEL_SKY_HEIGHT]]) {
    assert.equal(city.walkSurface(site.x, site.z, feet), expected);
  }
  assert.equal(city.walkSurface(site.x + 9.25, site.z - 0.7, 70), null);
  assert.equal(city.walkSurface(site.x + 2, site.z - 6.5, 51.5), null);
  city.toggleWeather();
  for (const [x, y, z, sheltered] of [[0, 1.7, 4, true], [0, 1.7, -10.5, true], [10.8, 1.7, 0, true], [0, 1.7, 12, false],
    [0, HOTEL_SKY_HEIGHT + 1.7, 0, true], [2, 20, -7.9, true], [0, HOTEL_CROWN_HEIGHT + 2, 0, false]]) {
    camera.position.set(site.x + x, y, site.z + z);
    city.update(y, 0.5, camera.position, camera.position, camera);
    assert.equal(city.underRainRoof, sheltered, `rain cover incorrect at ${x}, ${y}, ${z}`);
  }
});

test('the sky-lounge corridor does not render rain below its roof', () => {
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  const site = city.buildings.find((record) => record.type === 'cityHotel');
  camera.position.set(site.x, HOTEL_SKY_HEIGHT + 1.7, site.z - 2);
  city.toggleWeather();
  let samples = 0;
  for (let tick = 0; tick < 180; tick += 1) {
    city.update(tick * 0.05, 0.05, camera.position, camera.position, camera);
    const rain = scene.getObjectByName('city rainfall');
    if (!rain.visible) continue;
    const positions = rain.geometry.attributes.position.array;
    for (let i = 0; i < positions.length; i += 6) {
      const x = positions[i] - site.x, y = positions[i + 1], z = positions[i + 2] - site.z;
      if (x < 0.85 || x > 3.15 || z < -6.75 || z > -4.75 || y < HOTEL_SKY_HEIGHT + 0.1 || y > HOTEL_SKY_HEIGHT + 3) continue;
      samples += 1;
      assert.ok(Math.abs(positions[i + 4] - y) < 0.001, `rain appeared inside the sky corridor at ${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}`);
    }
  }
  assert.ok(samples > 0, 'no rain was sampled in the sky corridor');
});
