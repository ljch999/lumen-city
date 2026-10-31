import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createAetherMarketBuilding } from '../src/city/buildings.js';
import { AETHER_MARKET } from '../src/city/aether-market.js';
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
  for (let i = 0; i < 250 && !arrived(); i += 1) controls.update(0.05);
  send('keyup');
  assert.ok(arrived(), `walking was blocked at ${controls.position.toArray()}`);
}

test('the store doorway and aisles remain clear while fixtures block movement', () => {
  const building = createAetherMarketBuilding(); building.group.updateMatrixWorld(true);
  const hit = new THREE.Raycaster(new THREE.Vector3(0, 1.7, 12), new THREE.Vector3(0, 0, -1)).intersectObject(building.group, true)[0];
  assert.ok(hit && hit.distance > 7, 'a visible surface closes the entrance');
  for (const [x, z] of [[0, 9.1], [0, 3], [0, -5.6], [6.3, -5.4]]) assert.equal(isWalkable(x, z, building.colliders, 100), true);
  for (const [x, z] of [[5, 9.1], [9.5, 0], [0, -7.8], [0, 0], [4.3, -1.3], [6.75, 5], [-6.5, 5.05]]) assert.equal(isWalkable(x, z, building.colliders, 100), false);
  const coldDisplay = new THREE.Raycaster(new THREE.Vector3(0.3, 1.32, -5.5), new THREE.Vector3(0, 0, -1))
    .intersectObject(building.group, true).find(({ object }) => !object.material.transparent);
  assert.equal(coldDisplay?.object.name, 'packaged grocery', 'the cold cabinet hides the food behind an opaque surface');
});

test('a player can walk through the market, around a shelf and return to the street', () => {
  const { city, controls } = fixture(), site = AETHER_MARKET;
  const place = cityPlaces(city).find(([name]) => name === 'AETHER 城市杂货店·入口');
  assert.deepEqual(place.slice(1, 3), [site.entranceX, site.entranceZ]);
  assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  controls.state.yaw = Math.PI;
  walkUntil(controls, 'KeyW', () => controls.position.z > site.z - 4);
  walkUntil(controls, 'KeyA', () => controls.position.x > site.x + 2.2);
  walkUntil(controls, 'KeyW', () => controls.position.z > site.z + 5.4);
  walkUntil(controls, 'KeyA', () => controls.position.x > site.x + 6.1);
  walkUntil(controls, 'KeyS', () => controls.position.z < site.z - 3);
  walkUntil(controls, 'KeyD', () => controls.position.x < site.x + 0.2);
  walkUntil(controls, 'KeyS', () => controls.position.z < site.z - 10.7);
});

test('the rotated tower and new light fins stay within layered collision volumes', () => {
  const { city } = fixture(), site = AETHER_MARKET, building = createAetherMarketBuilding();
  building.group.updateMatrixWorld(true);
  const instance = new THREE.Matrix4(), matrix = new THREE.Matrix4(), point = new THREE.Vector3();
  building.group.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const positions = mesh.geometry.getAttribute('position'), count = mesh.isInstancedMesh ? mesh.count : 1;
    for (let index = 0; index < count; index += 1) {
      if (mesh.isInstancedMesh) { mesh.getMatrixAt(index, instance); matrix.multiplyMatrices(mesh.matrixWorld, instance); }
      else matrix.copy(mesh.matrixWorld);
      for (let vertex = 0; vertex < positions.count; vertex += 1) {
        point.fromBufferAttribute(positions, vertex).applyMatrix4(matrix);
        if (point.y < 4.75 - 0.001) continue;
        const x = site.x - point.x, z = site.z - point.z;
        const covered = city.nearbyLayerObstacles(x, z).some((volume) => point.y >= volume.minY - 0.001 && point.y <= volume.maxY + 0.001 &&
          x >= volume.minX - 0.001 && x <= volume.maxX + 0.001 && z >= volume.minZ - 0.001 && z <= volume.maxZ + 0.001);
        assert.ok(covered, `tower vertex is outside collision volumes at ${x}, ${point.y}, ${z}`);
      }
    }
  });
});

test('the market roof and canopy shelter rain and flight targeting avoids the tower', () => {
  const { city, camera, controls } = fixture(), site = AETHER_MARKET;
  const player = new THREE.Vector3(-300, 1.7, -300); city.toggleWeather();
  for (const [x, z, sheltered] of [[0, 0, true], [0, -9.7, true], [0, -11.6, false]]) {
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

test('a visitor selects, returns and checks out a product through the real walking controls', () => {
  globalThis.window = new Surface(); window.innerHeight = 800;
  const { city, controls, scene } = fixture(), site = AETHER_MARKET;
  const explorer = scene.getObjectByName('city explorer'); explorer.add(city.aetherShopping.carried);
  const featured = scene.getObjectByName('Aether featured grocery');
  const product = scene.getObjectByName('Aether selected grocery');
  const bag = scene.getObjectByName('Aether shopping bag');
  assert.ok(featured && product && bag);
  window.addEventListener('city-aether-shopping', () => city.aetherShopping.interact(controls.position));
  const key = (type, code) => {
    const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
  };
  const interact = () => { key('keydown', 'KeyE'); key('keyup', 'KeyE'); };
  const place = cityPlaces(city).find(([name]) => name === 'AETHER 城市杂货店·入口');
  assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  controls.state.yaw = Math.PI;
  walkUntil(controls, 'KeyW', () => controls.position.z > site.z - 2.2);
  assert.match(city.aetherShopping.hint(controls.position), /挑选商品/);
  interact();
  assert.equal(featured.visible, false);
  assert.equal(city.aetherShopping.carried.visible, true);
  assert.equal(product.visible, true);
  assert.equal(bag.visible, false);
  assert.equal(city.aetherShopping.hint(new THREE.Vector3(site.x, 8, site.z)), '', 'the store hint appeared on an upper floor');
  interact();
  assert.equal(featured.visible, true, 'returning the product did not restore the display');
  assert.equal(city.aetherShopping.carried.visible, false);
  assert.equal(controls.toggleDrive(), true, 'the interaction button could not select the product');
  assert.equal(featured.visible, false);

  controls.state.started = false;
  interact();
  assert.equal(featured.visible, false, 'a paused interface returned the product');
  assert.equal(controls.toggleDrive(), false, 'a paused interaction button returned the product');
  assert.equal(featured.visible, false, 'a paused interaction changed the product');
  controls.state.started = true;
  assert.equal(controls.toggleObservation(), true);
  interact();
  assert.equal(featured.visible, false, 'the observer returned the product');
  assert.equal(controls.toggleObservation(), true);

  walkUntil(controls, 'KeyS', () => controls.position.z < site.z - 3.4);
  walkUntil(controls, 'KeyA', () => controls.position.x > site.x + 5.6);
  assert.match(city.aetherShopping.hint(controls.position), /模拟结账/);
  assert.equal(controls.toggleDrive(), true);
  assert.equal(featured.visible, true, 'a completed checkout did not restore the stocked display');
  assert.equal(product.visible, false);
  assert.equal(bag.visible, true);
  assert.match(city.aetherShopping.hint(controls.position), /已完成模拟结账/);
  city.aetherShopping.update('fly');
  assert.equal(city.aetherShopping.carried.visible, false);
  city.aetherShopping.update('walk');
  assert.equal(city.aetherShopping.carried.visible, true, 'changing travel mode lost the shopping bag');
});

test('groceries remain visually separate from a borrowed book, coffee and a carried basketball', () => {
  globalThis.window = new Surface(); window.innerHeight = 800;
  const { city, controls, scene } = fixture(), site = AETHER_MARKET;
  const explorer = scene.getObjectByName('city explorer');
  explorer.add(city.aetherShopping.carried, city.library.book, city.cafe.cup);
  const library = city.library.group.position;
  assert.ok(city.library.interact(new THREE.Vector3(library.x + 4.3, 1.7, library.z - 7.55)));
  const cafe = city.buildings.find((record) => record.type === 'auraCafe');
  const direction = cafe.rotation === 0 ? 1 : -1;
  const point = (x, z) => new THREE.Vector3(cafe.x + direction * x * cafe.scaleX, 1.7 * cafe.scaleY, cafe.z + direction * z * cafe.scaleZ);
  city.cafe.update(0.1, point(-5.3, -3.5), true, true, 'walk');
  city.cafe.update(0.1, point(-5.3, -3.9), true, true, 'walk');
  city.cafe.update(8, point(-5.3, -3.9), true, true, 'walk');
  assert.equal(city.cafe.cup.visible, true, 'the coffee was not collected');
  city.aetherShopping.interact(new THREE.Vector3(site.x, 1.7, site.z - 2));
  const product = scene.getObjectByName('Aether selected grocery'), bag = scene.getObjectByName('Aether shopping bag');
  const court = city.basketball.group.position;
  controls.position.set(court.x, 1.82, court.z + 5.5);
  controls.state.yaw = controls.state.bodyYaw = 0;
  controls.update(0);
  assert.equal(city.basketball.interact(controls.position, 0)?.action, 'pickup');
  city.basketball.update(0, controls.position, [], controls.position, controls.position, 0);
  scene.updateMatrixWorld(true);
  const ball = city.basketball.group.getObjectByName('basketball');
  const assertClear = (item) => {
    const bounds = new THREE.Box3().setFromObject(item);
    for (const other of [city.library.book, city.cafe.cup, ball]) {
      assert.equal(bounds.intersectsBox(new THREE.Box3().setFromObject(other)), false, `${item.name} overlaps ${other.name}`);
    }
  };
  assertClear(product);
  city.aetherShopping.interact(new THREE.Vector3(site.x + 6.5, 1.7, site.z - 3.6));
  scene.updateMatrixWorld(true);
  assert.equal(bag.visible, true);
  assertClear(bag);
});
