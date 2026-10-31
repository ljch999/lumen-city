import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createRibbonStudioBuilding } from '../src/city/buildings.js';
import { RIBBON_STUDIO } from '../src/city/ribbon-studio.js';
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
  return { city, camera, controls };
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

test('the entrance is open and studio furniture and windows block movement', () => {
  const building = createRibbonStudioBuilding(); building.group.updateMatrixWorld(true);
  const hit = new THREE.Raycaster(new THREE.Vector3(0, 1.7, 12), new THREE.Vector3(0, 0, -1)).intersectObject(building.group, true)[0];
  assert.ok(hit && hit.distance > 8, 'a visible surface closes the entrance');
  for (const [x, z] of [[0, 9.1], [0, 3], [0, -4]]) assert.equal(isWalkable(x, z, building.colliders, 100), true);
  for (const [x, z] of [[5, 9.1], [9.5, 0], [0, -9.1], [4.8, -2.8], [-5.2, 4]]) assert.equal(isWalkable(x, z, building.colliders, 100), false);
});

test('a player walks through the studio door from the real city and back', () => {
  const { city, controls } = fixture(), site = RIBBON_STUDIO;
  const place = cityPlaces(city).find(([name]) => name === 'RIBBON 设计工作室·入口');
  assert.deepEqual(place.slice(1, 3), [site.x, site.z - 10.3]);
  assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  controls.state.yaw = Math.PI;
  walkUntil(controls, 'KeyW', () => controls.position.z > site.z + 3);
  walkUntil(controls, 'KeyS', () => controls.position.z < site.z - 10.3);
});

test('the layered collision envelopes cover all vertices of the rotated tower tiers', () => {
  const { city } = fixture(), site = RIBBON_STUDIO, building = createRibbonStudioBuilding();
  building.group.updateMatrixWorld(true);
  const instance = new THREE.Matrix4(), matrix = new THREE.Matrix4(), point = new THREE.Vector3();
  const tiers = building.group.children.filter((child) => child.isGroup && Math.abs(child.rotation.y) > 0);
  assert.equal(tiers.length, 4);
  for (const tier of tiers) tier.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const positions = mesh.geometry.getAttribute('position');
    const count = mesh.isInstancedMesh ? mesh.count : 1;
    for (let index = 0; index < count; index += 1) {
      if (mesh.isInstancedMesh) { mesh.getMatrixAt(index, instance); matrix.multiplyMatrices(mesh.matrixWorld, instance); }
      else matrix.copy(mesh.matrixWorld);
      for (let vertex = 0; vertex < positions.count; vertex += 1) {
        point.fromBufferAttribute(positions, vertex).applyMatrix4(matrix);
        const x = site.x - point.x, z = site.z - point.z;
        const covered = city.nearbyLayerObstacles(x, z).some((box) => point.y >= box.minY - 0.001 && point.y <= box.maxY + 0.001 &&
          x >= box.minX - 0.001 && x <= box.maxX + 0.001 && z >= box.minZ - 0.001 && z <= box.maxZ + 0.001);
        assert.ok(covered, `tower vertex is outside its collision envelopes at ${x}, ${point.y}, ${z}`);
      }
    }
  });
});

test('the lobby roof shelters rain and flight targeting avoids the tower above it', () => {
  const { city, camera, controls } = fixture(), site = RIBBON_STUDIO;
  const player = controls.position.clone(); city.toggleWeather();
  for (const [x, z, sheltered] of [[0, 0, true], [0, -9.4, true], [0, -11.5, false]]) {
    camera.position.set(site.x + x, 1.7, site.z + z);
    city.update(0.5, 0.5, player, camera.position, camera);
    assert.equal(city.underRainRoof, sheltered, `wrong rain shelter at ${x}, ${z}`);
  }
  assert.equal(city.walkSurface(site.x, site.z, 0), 0);
  assert.equal(city.walkSurface(site.x, site.z, 8), null);
  camera.position.set(site.x + 7.8, 8, site.z + 7.8);
  city.update(1, 0.5, player, camera.position, camera);
  assert.equal(city.underRainRoof, false, 'empty air beside the upper tower was treated as a roof');
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(site.x + 25, 8, site.z);
  assert.equal(controls.travelTo(site.x + 7.8, site.z + 7.8), true);
  assert.ok(Math.abs(controls.position.x - site.x - 7.8) < 0.05 && Math.abs(controls.position.z - site.z - 7.8) < 0.05, 'flight map travel avoided clear air next to the tower');
  controls.position.set(site.x + 25, 8, site.z);
  assert.equal(controls.travelTo(site.x, site.z), true);
  assert.ok(Math.abs(controls.position.x - site.x) > 7.8 || Math.abs(controls.position.z - site.z) > 7.8, 'flight map travel entered the upper tower');
});
