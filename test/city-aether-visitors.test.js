import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop,
  set: (target, key, value) => (target[key] = value, true),
});
globalThis.document = { baseURI: new URL('../', import.meta.url).href, createElement: () => ({ getContext: () => context }) };
globalThis.window = {};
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
  const scene = new THREE.Scene(), city = createCity(scene), player = new THREE.Vector3(26, 1.7, 53);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.set(27, 6, 50); camera.lookAt(22.5, 1, 67.5);
  const hips = scene.getObjectByName('pedestrians hips'), hair = scene.getObjectByName('pedestrians hairBack');
  const matrix = new THREE.Matrix4(), index = hips.count - 17, scale = new THREE.Vector3();
  let time = 0;
  function frame() { city.update(time, 0.1, player, camera.position, camera, camera.position); time += 0.1; }
  function guest() {
    if (hips.geometry.getAttribute('instanceFade').getX(index) < 0.02) return null;
    hips.getMatrixAt(index, matrix);
    const x = matrix.elements[12], z = matrix.elements[14];
    const box = city.pedestrianObstacles.find((item) => Math.abs((item.minX + item.maxX) / 2 - x) < 0.001 && Math.abs((item.minZ + item.maxZ) / 2 - z) < 0.001);
    assert.ok(box, 'a visible visitor lost their pedestrian collision');
    return { x, z, box };
  }
  function hairLength() { hair.getMatrixAt(index, matrix); return scale.setFromMatrixScale(matrix).y; }
  return { city, player, camera, frame, guest, hairLength };
}

function fixtureClear(city, position) {
  return city.nearbyObstacles(position.x, position.z).every((box) => {
    if (box.kind === 'vehicle' || box.kind === 'player-vehicle') return true;
    const dx = Math.max(box.minX - position.x, 0, position.x - box.maxX);
    const dz = Math.max(box.minZ - position.z, 0, position.z - box.maxZ);
    return dx * dx + dz * dz >= 0.25 ** 2 - 1e-8;
  });
}

test('a shopper enters from the pavement, browses both displays, and avoids a player blocking the aisle', () => {
  const { city, player, frame, guest, hairLength } = fixture();
  let sidewalk = false, entered = false, exited = false, blockApplied = false, blockFrames = 0, hairChecked = false, previous;
  const displays = new Set();
  for (let tick = 0; tick < 4000 && !(exited && displays.size === 2 && blockFrames >= 40); tick += 1) {
    frame();
    const person = guest();
    if (!person) continue;
    if (!hairChecked) { assert.ok(hairLength() > 0.1, 'the distant visitor lost the long hairstyle'); hairChecked = true; }
    assert.ok(fixtureClear(city, person), 'the shopper passed through a fixed object');
    assert.ok(Math.hypot(person.x - player.x, person.z - player.z) >= 0.79, 'the shopper intersected the player');
    if (person.z < 55 && person.x >= 13 && person.x <= 23) sidewalk = true;
    if (sidewalk && person.z > 59 && person.z < 76) entered = true;
    if (entered && person.z < 57) exited = true;
    if (Math.hypot(person.x - 18.15, person.z - 62.5) < 0.2) displays.add('produce');
    if (Math.hypot(person.x - 18.2, person.z - 64.7) < 0.2) displays.add('shelf');
    if (!blockApplied && previous && person.z > previous.z && person.z > 54 && person.z < 55.5 && Math.abs(person.x - 22.5) < 0.3) {
      player.set(person.x, 1.7, person.z + 1.1);
      blockApplied = true;
    } else if (blockApplied && blockFrames < 40) {
      blockFrames += 1;
      if (blockFrames === 40) player.set(26, 1.7, 53);
    }
    previous = person;
  }
  assert.ok(sidewalk && entered && exited, 'the shopper did not complete a street-to-store-and-back journey');
  assert.equal(displays.size, 2, 'the shopper did not browse both displays');
  assert.equal(blockFrames, 40, 'the test did not block the shopper path');
});

test('a local visitor follows the player or an independent observer and is removed when both leave', () => {
  const { player, camera, frame, guest } = fixture();
  let inside = false;
  for (let tick = 0; tick < 1000 && !inside; tick += 1) { frame(); const person = guest(); inside = Boolean(person && person.z > 59); }
  assert.ok(inside, 'the visitor did not enter the store');
  player.set(500, 1.7, 500); camera.position.set(500, 6, 500);
  for (let tick = 0; tick < 20; tick += 1) frame();
  assert.equal(guest(), null, 'the distant visitor remained visible');
  camera.position.set(27, 6, 50);
  let returned = false;
  for (let tick = 0; tick < 1200 && !returned; tick += 1) { frame(); const person = guest(); returned = Boolean(person && person.z > 59); }
  assert.ok(returned, 'the visitor did not return near the remote observer');
  player.set(26, 1.7, 53); camera.position.set(500, 6, 500);
  for (let tick = 0; tick < 20; tick += 1) frame();
  assert.ok(guest(), 'a remote observer removed the visitor near the player');
});
