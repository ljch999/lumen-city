import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createOrbitSoundBuilding } from '../src/city/buildings.js';
import { ORBIT_SOUND } from '../src/city/orbit-sound.js';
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

test('the record shop has an open entrance but solid windows, furniture and walls', () => {
  const building = createOrbitSoundBuilding(); building.group.updateMatrixWorld(true);
  const hit = new THREE.Raycaster(new THREE.Vector3(-6.12, 1.7, 12), new THREE.Vector3(0, 0, -1)).intersectObject(building.group, true)[0];
  assert.ok(hit && hit.distance > 8, 'a visible surface closes the entrance');
  for (const [x, z] of [[-6.12, 9.5], [-6.12, 3], [-6.12, -4]]) assert.equal(isWalkable(x, z, building.colliders, 100), true);
  for (const [x, z] of [[0, 9.5], [10.3, 0], [0, -9.4], [2.1, -1.4], [7.1, 3.8], [7.2, -4.4]]) assert.equal(isWalkable(x, z, building.colliders, 100), false);
});

test('the player can enter the record shop from its mapped street entrance and walk back out', () => {
  const { city, controls } = fixture(), site = ORBIT_SOUND;
  const place = cityPlaces(city).find(([name]) => name === 'ORBIT SOUND 唱片店·入口');
  assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  controls.state.yaw = Math.PI;
  walkUntil(controls, 'KeyW', () => controls.position.z > site.z + 4);
  walkUntil(controls, 'KeyS', () => controls.position.z < site.z - 10.5);
});

test('the upper building and roof planters are covered by their layered collision volumes', () => {
  const { city } = fixture(), site = ORBIT_SOUND, building = createOrbitSoundBuilding();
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
        if (point.y < 6.04 - 0.001) continue;
        const x = site.x - point.x, z = site.z - point.z;
        const covered = city.nearbyLayerObstacles(x, z).some((volume) => point.y >= volume.minY - 0.001 && point.y <= volume.maxY + 0.001 &&
          x >= volume.minX - 0.001 && x <= volume.maxX + 0.001 && z >= volume.minZ - 0.001 && z <= volume.maxZ + 0.001);
        assert.ok(covered, `upper building vertex is outside its collision volumes at ${x}, ${point.y}, ${z}`);
      }
    }
  });
});

test('the record shop shelters its interior without blocking open air beside the upper floor', () => {
  const { city, camera, controls } = fixture(), site = ORBIT_SOUND;
  const player = controls.position.clone(); city.toggleWeather();
  for (const [x, z, sheltered] of [[0, 0, true], [6.1, -10.3, true], [6.1, -11.8, false]]) {
    camera.position.set(site.x + x, 1.7, site.z + z);
    city.update(0.5, 0.5, player, camera.position, camera);
    assert.equal(city.underRainRoof, sheltered, `wrong rain shelter at ${x}, ${z}`);
  }
  camera.position.set(site.x + 9.6, 8, site.z + 8.8); city.update(1, 0.5, player, camera.position, camera);
  assert.equal(city.underRainRoof, false);
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(site.x + 25, 8, site.z);
  assert.equal(controls.travelTo(site.x + 9.6, site.z + 8.8), true);
  assert.ok(Math.abs(controls.position.x - site.x - 9.6) < 0.05 && Math.abs(controls.position.z - site.z - 8.8) < 0.05);
  controls.position.set(site.x + 25, 8, site.z);
  assert.equal(controls.travelTo(site.x, site.z), true);
  assert.ok(Math.abs(controls.position.x - site.x) > 8.5 || Math.abs(controls.position.z - site.z) > 7.6);
});

test('the listening display turns when the visitor is near it and stops after they leave', () => {
  const { city, camera, controls, scene } = fixture(), site = ORBIT_SOUND;
  const record = scene.getObjectByName('Orbit listening record');
  assert.ok(record, 'the record display is missing from the city');
  const far = controls.position.clone(), near = new THREE.Vector3(site.x - 4.4, 1.7, site.z - 3.8);
  city.update(1, 0.5, far, camera.position, camera);
  const initial = record.rotation.y;
  city.update(1.5, 0.5, near, camera.position, camera);
  assert.ok(record.rotation.y > initial + 0.5, 'the display did not respond to the visitor');
  const stopped = record.rotation.y;
  city.update(2, 0.5, far, camera.position, camera);
  assert.equal(record.rotation.y, stopped, 'the record continued turning after the visitor left');
});
