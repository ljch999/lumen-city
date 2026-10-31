import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createGreenwayLabBuilding } from '../src/city/buildings.js';
import { GREENWAY_LAB } from '../src/city/greenway-lab.js';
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

test('the climate lab has an open entry while the column and exhibits block movement', () => {
  const building = createGreenwayLabBuilding(); building.group.updateMatrixWorld(true);
  const hit = new THREE.Raycaster(new THREE.Vector3(0, 1.7, 12), new THREE.Vector3(0, 0, -1)).intersectObject(building.group, true)[0];
  assert.ok(hit && hit.distance > 8, 'a visible surface closes the entrance');
  for (const [x, z] of [[0, 9.2], [0, 4], [3, -4]]) assert.equal(isWalkable(x, z, building.colliders, 100), true);
  for (const [x, z] of [[6, 9.2], [10.1, 0], [0, -9.2], [0, 0], [6.2, -2.15], [-6, 4.4]]) assert.equal(isWalkable(x, z, building.colliders, 100), false);
});

test('a player walks from the mapped street entrance around the air column and back out', () => {
  const { city, controls } = fixture(), site = GREENWAY_LAB;
  const place = cityPlaces(city).find(([name]) => name === 'GREENWAY 生态实验展厅·入口');
  assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  controls.state.yaw = Math.PI;
  walkUntil(controls, 'KeyW', () => controls.position.z > site.z - 3.5);
  walkUntil(controls, 'KeyD', () => controls.position.x < site.x - 3);
  walkUntil(controls, 'KeyW', () => controls.position.z > site.z + 3);
  walkUntil(controls, 'KeyS', () => controls.position.z < site.z - 3.5);
  walkUntil(controls, 'KeyA', () => controls.position.x > site.x - 0.2);
  walkUntil(controls, 'KeyS', () => controls.position.z < site.z - 10.2);
});

test('the stepped tower geometry remains covered by its layered collision volumes', () => {
  const { city } = fixture(), site = GREENWAY_LAB, building = createGreenwayLabBuilding();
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
        assert.ok(covered, `tower vertex is outside its collision volumes at ${x}, ${point.y}, ${z}`);
      }
    }
  });
});

test('the climate lab shields its interior and canopy without blocking open air beside the tower', () => {
  const { city, camera, controls } = fixture(), site = GREENWAY_LAB, player = controls.position.clone();
  city.toggleWeather();
  for (const [x, z, sheltered] of [[0, 0, true], [0, -9.7, true], [0, -11.5, false]]) {
    camera.position.set(site.x + x, 1.7, site.z + z);
    city.update(0.5, 0.5, player, camera.position, camera);
    assert.equal(city.underRainRoof, sheltered, `wrong rain shelter at ${x}, ${z}`);
  }
  camera.position.set(site.x + 10, 8, site.z + 10); city.update(1, 0.5, player, camera.position, camera);
  assert.equal(city.underRainRoof, false);
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(site.x + 25, 8, site.z);
  assert.equal(controls.travelTo(site.x + 10, site.z + 10), true);
  assert.ok(Math.abs(controls.position.x - site.x - 10) < 0.05 && Math.abs(controls.position.z - site.z - 10) < 0.05);
  controls.position.set(site.x + 25, 8, site.z);
  assert.equal(controls.travelTo(site.x, site.z), true);
  assert.ok(Math.abs(controls.position.x - site.x) > 9.45 || Math.abs(controls.position.z - site.z) > 9.35);
});

test('the air column responds when a visitor approaches and stops after they leave', () => {
  const { city, camera, controls, scene } = fixture(), site = GREENWAY_LAB;
  const orbit = scene.getObjectByName('air column moving nodes');
  assert.ok(orbit, 'the air column is missing from the city');
  const far = controls.position.clone(), near = new THREE.Vector3(site.x + 3, 1.7, site.z);
  city.update(1, 0.5, far, camera.position, camera);
  const initial = orbit.rotation.y;
  city.update(1.5, 0.5, near, camera.position, camera);
  assert.ok(orbit.rotation.y > initial + 0.3, 'the display did not respond to the visitor');
  const stopped = orbit.rotation.y;
  city.update(2, 0.5, far, camera.position, camera);
  assert.equal(orbit.rotation.y, stopped, 'the display continued after the visitor left');
});

test('a player can cycle the simulated air exhibit from its reachable console', () => {
  globalThis.window = new Surface(); window.innerHeight = 800;
  const { city, controls, scene } = fixture(), site = GREENWAY_LAB;
  const place = cityPlaces(city).find(([name]) => name === 'GREENWAY 生态实验展厅·入口');
  assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  controls.state.yaw = Math.PI;
  walkUntil(controls, 'KeyW', () => controls.position.z > site.z - 3.5);
  assert.ok(city.greenwayLab.hint(controls.position), 'the reachable console has no interaction hint');
  const particles = scene.getObjectByName('Greenway simulated air particles');
  const screen = scene.getObjectByName('Greenway scenario screen');
  assert.ok(particles && screen, 'the exhibit did not survive city mesh batching');
  const initialCount = particles.count, counts = [initialCount];
  let version = screen.material.map.version;
  const interact = () => {
    const event = new Event('keydown', { cancelable: true }); Object.defineProperty(event, 'code', { value: 'KeyE' }); window.dispatchEvent(event);
    const release = new Event('keyup', { cancelable: true }); Object.defineProperty(release, 'code', { value: 'KeyE' }); window.dispatchEvent(release);
  };
  for (let i = 0; i < 3; i += 1) {
    interact();
    counts.push(particles.count);
    assert.ok(screen.material.map.version > version, 'the console screen did not redraw');
    version = screen.material.map.version;
  }
  assert.notEqual(counts[1], counts[0], 'the first scenario did not change the display');
  assert.notEqual(counts[2], counts[1], 'the second scenario did not change the display');
  assert.equal(counts[3], counts[0], 'the display did not return to its initial scenario');
  controls.state.started = false;
  interact();
  assert.equal(controls.toggleDrive(), false);
  assert.equal(particles.count, initialCount, 'the paused interface changed the exhibit');
  controls.state.started = true;
  assert.equal(controls.toggleObservation(), true);
  interact();
  assert.equal(particles.count, initialCount, 'the observing camera changed the exhibit');
  assert.equal(controls.toggleObservation(), true);
  assert.equal(controls.toggleFlight(), true);
  controls.position.y = 10;
  interact();
  assert.equal(city.greenwayLab.hint(controls.position), '');
  assert.equal(particles.count, initialCount, 'a flying player changed the exhibit');
});

