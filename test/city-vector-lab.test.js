import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createVectorLabBuilding } from '../src/city/buildings.js';
import { VECTOR_LAB } from '../src/city/vector-lab.js';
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

test('the entrance remains open while the facade and exhibits block movement', () => {
  const building = createVectorLabBuilding(); building.group.updateMatrixWorld(true);
  const hit = new THREE.Raycaster(new THREE.Vector3(0, 1.7, 12), new THREE.Vector3(0, 0, -1)).intersectObject(building.group, true)[0];
  assert.ok(hit && hit.distance > 7, 'a visible surface closes the entrance');
  for (const [x, z] of [[0, 9.1], [0, 3], [3, -3]]) assert.equal(isWalkable(x, z, building.colliders, 100), true);
  for (const [x, z] of [[5, 9.1], [9.5, 0], [0, -9.1], [0, -1.4], [6.25, -1.6]]) assert.equal(isWalkable(x, z, building.colliders, 100), false);
});

test('a player walks from the real city entrance around the robot and back out', () => {
  const { city, controls } = fixture(), site = VECTOR_LAB;
  const place = cityPlaces(city).find(([name]) => name === 'VECTOR 机器人体验馆·入口');
  assert.deepEqual(place.slice(1, 3), [site.x, site.z + 10.5]);
  assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  controls.state.yaw = 0;
  walkUntil(controls, 'KeyW', () => controls.position.z < site.z + 3.2);
  walkUntil(controls, 'KeyA', () => controls.position.x < site.x - 3.2);
  walkUntil(controls, 'KeyW', () => controls.position.z < site.z - 4);
  walkUntil(controls, 'KeyS', () => controls.position.z > site.z + 3.2);
  walkUntil(controls, 'KeyD', () => controls.position.x > site.x - 0.2);
  walkUntil(controls, 'KeyS', () => controls.position.z > site.z + 10.5);
});

test('the collision envelopes cover all vertices of the rotated upper tower', () => {
  const { city } = fixture(), site = VECTOR_LAB, building = createVectorLabBuilding();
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
        const x = site.x + point.x, z = site.z + point.z;
        const covered = city.nearbyLayerObstacles(x, z).some((box) => point.y >= box.minY - 0.001 && point.y <= box.maxY + 0.001 &&
          x >= box.minX - 0.001 && x <= box.maxX + 0.001 && z >= box.minZ - 0.001 && z <= box.maxZ + 0.001);
        assert.ok(covered, `tower vertex is outside its collision envelopes at ${x}, ${point.y}, ${z}`);
      }
    }
  });
});

test('the roof and canopy shelter rain and flight targeting avoids the tower', () => {
  const { city, camera, controls } = fixture(), site = VECTOR_LAB;
  const player = controls.position.clone(); city.toggleWeather();
  for (const [x, z, sheltered] of [[0, 0, true], [0, 9.8, true], [0, 11.5, false]]) {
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

test('the reachable console starts a complete pick-and-place cycle and repeats in reverse', () => {
  const { city, camera, controls, scene } = fixture(), site = VECTOR_LAB;
  const place = cityPlaces(city).find(([name]) => name === 'VECTOR 机器人体验馆·入口');
  assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  controls.state.yaw = 0;
  walkUntil(controls, 'KeyW', () => controls.position.z < site.z + 4.5);
  walkUntil(controls, 'KeyD', () => controls.position.x > site.x + 2.4);
  walkUntil(controls, 'KeyW', () => controls.position.z < site.z + 2.5);
  assert.match(city.vectorLab.hint(controls.position), /控制台/);
  const sample = scene.getObjectByName('Vector sample block');
  const robot = scene.getObjectByName('Vector demonstration robot'), wrist = scene.getObjectByName('Vector robot wrist');
  const bridge = scene.getObjectByName('robot gripper bridge');
  const fingers = wrist.children.filter((item) => item.name === 'robot gripper finger');
  assert.ok(sample && robot && bridge && fingers.length === 2, 'the sample or gripper is missing');
  const far = new THREE.Vector3(0, 1.7, 0), start = sample.position.clone();
  let events = 0;
  window.addEventListener('city-vector-demonstrate', () => { events += 1; city.vectorLab.start(); });
  key('keydown', 'KeyE'); key('keyup', 'KeyE');
  assert.equal(events, 1);
  assert.match(city.vectorLab.hint(controls.position), /演示中/);
  city.update(0.3, 0.3, controls.position, camera.position, camera);
  key('keydown', 'KeyE'); key('keyup', 'KeyE');
  assert.equal(events, 2);
  let high = 0;
  for (let i = 0; i < 175; i += 1) {
    const player = i < 60 ? controls.position : far;
    city.update(0.35 + i * 0.05, 0.05, player, camera.position, camera);
    scene.updateMatrixWorld(true);
    const block = sample.getWorldPosition(new THREE.Vector3());
    high = Math.max(high, block.y);
    if (block.y > start.y + 0.04) {
      const blockInWrist = wrist.worldToLocal(block.clone());
      const gripperCenter = new THREE.Vector3(0, (fingers[0].position.y + fingers[1].position.y) / 2, 0);
      assert.ok(blockInWrist.distanceTo(gripperCenter) < 0.002, 'the raised block moved away from the fingers');
      const insideEdge = fingers[1].position.x - fingers[1].scale.x / 2;
      assert.ok(Math.abs(insideEdge - sample.scale.x / 2) < 0.002, 'the closed fingers do not meet the block');
    }
    const bridgeCenter = robot.worldToLocal(bridge.getWorldPosition(new THREE.Vector3()));
    if (bridgeCenter.y - bridge.scale.y / 2 < 0.36) assert.ok(bridgeCenter.x - bridge.scale.x / 2 > 0.52, 'the gripper intersects the robot base');
  }
  assert.ok(high > start.y + 0.6, 'the sample never lifted');
  assert.ok(Math.abs(sample.position.x + start.x) < 0.002 && Math.abs(sample.position.y - start.y) < 0.002, 'the sample did not reach the other pad');
  assert.match(city.vectorLab.hint(controls.position), /按 E/);
  assert.equal(city.vectorLab.start(), true);
  for (let i = 0; i < 177; i += 1) city.update(10 + i * 0.05, 0.05, far, camera.position, camera);
  assert.ok(sample.position.distanceTo(start) < 0.002, 'the next cycle did not return the sample');
  controls.state.started = false;
  key('keydown', 'KeyE'); key('keyup', 'KeyE');
  assert.equal(events, 2, 'a paused interface triggered the exhibit');
  controls.state.started = true;
  assert.equal(controls.toggleObservation(), true);
  key('keydown', 'KeyE'); key('keyup', 'KeyE');
  assert.equal(events, 2, 'an observing camera triggered the exhibit');
  assert.equal(controls.toggleObservation(), true);
  assert.equal(controls.toggleFlight(), true);
  key('keydown', 'KeyE'); key('keyup', 'KeyE');
  assert.equal(events, 2, 'a flying player triggered the exhibit');
  assert.equal(city.vectorLab.start(), true, 'the exhibit did not reset for a third cycle');
});
