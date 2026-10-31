import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createNorthHouseBuilding } from '../src/city/buildings.js';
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
  for (let i = 0; i < 250 && !arrived(); i += 1) controls.update(0.05);
  send('keyup');
  assert.ok(arrived(), `walking was blocked at ${controls.position.toArray()}`);
}

test('the lobby doorway is open while glazing, furniture and the reception desk are solid', () => {
  const building = createNorthHouseBuilding(); building.group.updateMatrixWorld(true);
  const hit = new THREE.Raycaster(new THREE.Vector3(0, 1.7, 13), new THREE.Vector3(0, 0, -1)).intersectObject(building.group, true)[0];
  assert.ok(hit && hit.distance > 10, 'a visible surface closes the entrance');
  for (const [x, z] of [[0, 10.3], [0, 6], [-4, -3]]) assert.equal(isWalkable(x, z, building.colliders, 100), true);
  for (const [x, z] of [[6, 10.3], [10.3, 0], [0, -10.3], [0, -4.5], [7.35, 2.4], [-8.9, -7.7]]) assert.equal(isWalkable(x, z, building.colliders, 100), false);
});

test('a player can walk from the mapped entrance around the desk and back outside', () => {
  const { city, controls } = fixture(), site = NORTH_HOUSE;
  const place = cityPlaces(city).find(([name]) => name === 'NORTH HOUSE 住宅大堂·入口');
  assert.deepEqual(place.slice(1, 3), [site.entranceX, site.entranceZ]);
  assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  controls.state.yaw = 0;
  walkUntil(controls, 'KeyW', () => controls.position.z < site.z - 3.2);
  walkUntil(controls, 'KeyA', () => controls.position.x < site.x - 4.2);
  walkUntil(controls, 'KeyW', () => controls.position.z < site.z - 8);
  walkUntil(controls, 'KeyS', () => controls.position.z > site.z - 3.2);
  walkUntil(controls, 'KeyD', () => controls.position.x > site.x - 0.2);
  walkUntil(controls, 'KeyS', () => controls.position.z > site.z + 11.6);
});

test('layered collision volumes cover both tower shafts and the skybridge', () => {
  const { city } = fixture(), site = NORTH_HOUSE, building = createNorthHouseBuilding();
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
        const x = site.x + point.x, z = site.z + point.z;
        const covered = city.nearbyLayerObstacles(x, z).some((volume) => point.y >= volume.minY - 0.001 && point.y <= volume.maxY + 0.001 &&
          x >= volume.minX - 0.001 && x <= volume.maxX + 0.001 && z >= volume.minZ - 0.001 && z <= volume.maxZ + 0.001);
        assert.ok(covered, `tower vertex is outside collision volumes at ${x}, ${point.y}, ${z}`);
      }
    }
  });
});

test('roof and canopy shelter rain while map flight avoids the actual tower', () => {
  const { city, camera, controls } = fixture(), site = NORTH_HOUSE;
  const player = controls.position.clone(); city.toggleWeather();
  for (const [x, z, sheltered] of [[0, 0, true], [0, 10.8, true], [0, 12.5, false]]) {
    camera.position.set(site.x + x, 1.7, site.z + z);
    city.update(0.5, 0.5, player, camera.position, camera);
    assert.equal(city.underRainRoof, sheltered, `wrong rain shelter at ${x}, ${z}`);
  }
  assert.equal(city.walkSurface(site.x, site.z, 0), 0);
  assert.equal(city.walkSurface(site.x, site.z, 8), null);
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(site.x - 25, 8, site.z);
  assert.equal(controls.travelTo(site.x - 5.2, site.z), true);
  const volumes = city.nearbyLayerObstacles(controls.position.x, controls.position.z);
  assert.ok(!volumes.some((box) => controls.position.x > box.minX && controls.position.x < box.maxX && controls.position.z > box.minZ && controls.position.z < box.maxZ && controls.position.y > box.minY && controls.position.y < box.maxY));
});
