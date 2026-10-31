import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createCityHubBuilding } from '../src/city/buildings.js';
import { CITY_HUB, HUB_GUIDES, cityHubGuideAt } from '../src/city/city-hub.js';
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

function fixture() {
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), start = new Surface();
  camera.position.set(10.5, 1.7, 35);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  return { city, camera, controls, scene };
}
function key(type, code) {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function walkUntil(controls, code, arrived) {
  key('keydown', code);
  for (let i = 0; i < 250 && !arrived(); i += 1) controls.update(0.05);
  key('keyup', code);
  assert.ok(arrived(), `walk was blocked at ${controls.position.toArray()}`);
}

test('the entrance is visible and open but the glazing and furnishings are solid', () => {
  const building = createCityHubBuilding(); building.group.updateMatrixWorld(true);
  const hit = new THREE.Raycaster(new THREE.Vector3(0, 1.7, 12), new THREE.Vector3(0, 0, -1)).intersectObject(building.group, true)[0];
  assert.ok(hit && hit.distance > 9, 'a visible surface closes the entrance');
  for (const [x, z] of [[0, 9.7], [0, 3.2], [-5, 1.2], [5, 1.2]]) assert.equal(isWalkable(x, z, building.colliders, 100), true);
  for (const [x, z] of [[5, 9.7], [10.5, 0], [0, -9.66], [-5, -0.6], [0, -0.6], [5, -0.6], [-5.8, -6.55], [7.3, 2.8]]) {
    assert.equal(isWalkable(x, z, building.colliders, 100), false, `visible wall or furniture has no collision at ${x}, ${z}`);
  }
});

test('the player can reach every guide and select a real mapped location', () => {
  const { city, controls } = fixture(), site = CITY_HUB;
  const places = cityPlaces(city), entrance = places.find(([name]) => name === 'THE HUB 城市信息中心·入口');
  assert.deepEqual(entrance.slice(1, 3), [site.x, site.z - 10.8]);
  assert.equal(controls.travelTo(...entrance.slice(1, 3)), true);
  controls.state.yaw = Math.PI;
  walkUntil(controls, 'KeyW', () => controls.position.z > site.z - 1.05);
  const received = [];
  window.addEventListener('city-hub-guide', (event) => received.push(event.detail));
  function interact(expected) {
    assert.equal(cityHubGuideAt(controls.position)?.destination, expected);
    assert.ok(places.some(([name]) => name === expected), 'guide points to a missing map location');
    key('keydown', 'KeyE'); key('keyup', 'KeyE');
    assert.equal(received.at(-1), expected);
  }
  interact(HUB_GUIDES[1].destination);
  walkUntil(controls, 'KeyA', () => controls.position.x > site.x + 4.7);
  interact(HUB_GUIDES[0].destination);
  walkUntil(controls, 'KeyD', () => controls.position.x < site.x - 4.7);
  interact(HUB_GUIDES[2].destination);
  assert.equal(received.length, 3);
  controls.state.started = false;
  key('keydown', 'KeyE'); key('keyup', 'KeyE');
  assert.equal(received.length, 3, 'a paused interface triggered the guide');
  controls.state.started = true;
  assert.equal(controls.toggleObservation(), true);
  key('keydown', 'KeyE'); key('keyup', 'KeyE');
  assert.equal(received.length, 3, 'an observing camera triggered the guide');
  assert.equal(controls.toggleObservation(), true);
  assert.equal(controls.toggleFlight(), true);
  key('keydown', 'KeyE'); key('keyup', 'KeyE');
  assert.equal(received.length, 3, 'a flying player triggered the guide');
});

test('the full round tower is within its height-layered collision volumes', () => {
  const { city } = fixture(), site = CITY_HUB, building = createCityHubBuilding();
  building.group.updateMatrixWorld(true);
  const matrix = new THREE.Matrix4(), instance = new THREE.Matrix4(), point = new THREE.Vector3();
  for (const mesh of building.group.children.filter((child) => child.isMesh && (child.position.y >= 4.75 || child.isInstancedMesh))) {
    const positions = mesh.geometry.getAttribute('position');
    if (!positions) continue;
    for (let index = 0; index < (mesh.isInstancedMesh ? mesh.count : 1); index += 1) {
      if (mesh.isInstancedMesh) { mesh.getMatrixAt(index, instance); matrix.multiplyMatrices(mesh.matrixWorld, instance); }
      else matrix.copy(mesh.matrixWorld);
      for (let vertex = 0; vertex < positions.count; vertex += 1) {
        point.fromBufferAttribute(positions, vertex).applyMatrix4(matrix);
        const x = site.x - point.x, z = site.z - point.z;
        const covered = city.nearbyLayerObstacles(x, z).some((box) => point.y >= box.minY - 0.001 && point.y <= box.maxY + 0.001 &&
          x >= box.minX - 0.001 && x <= box.maxX + 0.001 && z >= box.minZ - 0.001 && z <= box.maxZ + 0.001);
        assert.ok(covered, `tower vertex outside its collision volumes at ${x}, ${point.y}, ${z}`);
      }
    }
  }
});

test('the roof and entrance canopy shelter rain and flight targeting avoids the tower', () => {
  const { city, camera, controls } = fixture(), site = CITY_HUB;
  const player = controls.position.clone(); city.toggleWeather();
  for (const [x, z, sheltered] of [[0, 0, true], [0, -10.2, true], [0, -11.7, false]]) {
    camera.position.set(site.x + x, 1.7, site.z + z);
    city.update(0.5, 0.5, player, camera.position, camera);
    assert.equal(city.underRainRoof, sheltered, `wrong rain shelter at ${x}, ${z}`);
  }
  assert.equal(city.walkSurface(site.x, site.z, 0), 0);
  assert.equal(city.walkSurface(site.x, site.z, 8), null);
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(site.x + 25, 8, site.z);
  assert.equal(controls.travelTo(site.x, site.z), true);
  assert.ok(Math.abs(controls.position.x - site.x) > 7.8 || Math.abs(controls.position.z - site.z) > 7.8, 'flight map travel entered the upper tower');
});
