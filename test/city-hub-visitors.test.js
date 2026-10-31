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
  const scene = new THREE.Scene(), city = createCity(scene), player = new THREE.Vector3(65, 1.7, 68.5);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.set(65, 6, 64); camera.lookAt(67.5, 1, 67.5);
  const hips = scene.getObjectByName('pedestrians hips'), matrix = new THREE.Matrix4(), index = hips.count - 16;
  let time = 0;
  function frame() { city.update(time, 0.1, player, camera.position, camera, camera.position); time += 0.1; }
  function visitor(instance) {
    if (hips.geometry.getAttribute('instanceFade').getX(instance) < 0.02) return null;
    hips.getMatrixAt(instance, matrix);
    const x = matrix.elements[12], z = matrix.elements[14];
    const box = city.pedestrianObstacles.find((item) => Math.abs((item.minX + item.maxX) / 2 - x) < 0.001 && Math.abs((item.minZ + item.maxZ) / 2 - z) < 0.001);
    assert.ok(box, 'a visible local visitor lost their pedestrian collision');
    return { x, z, box };
  }
  return { city, player, camera, frame, guest: () => visitor(index), shopper: () => visitor(index - 1) };
}

function fixtureClear(city, position) {
  return city.nearbyObstacles(position.x, position.z).every((box) => {
    if (box.kind === 'vehicle' || box.kind === 'player-vehicle') return true;
    const dx = Math.max(box.minX - position.x, 0, position.x - box.maxX);
    const dz = Math.max(box.minZ - position.z, 0, position.z - box.maxZ);
    return dx * dx + dz * dz >= 0.25 ** 2 - 1e-8;
  });
}

test('a hub visitor enters from the sidewalk, pauses at both guides, avoids a player and exits', () => {
  const { city, player, frame, guest } = fixture();
  let sidewalk = false, entered = false, exited = false, blockApplied = false, blockFrames = 0, previous, still = 0;
  const guides = new Set();
  for (let tick = 0; tick < 6000 && !(exited && guides.size === 2 && blockFrames >= 40); tick += 1) {
    frame();
    const person = guest();
    if (!person) continue;
    assert.ok(fixtureClear(city, person), 'the hub visitor passed through a fixed object');
    assert.ok(Math.hypot(person.x - player.x, person.z - player.z) >= 0.79, 'the hub visitor intersected the player');
    for (const other of city.pedestrianObstacles) if (other !== person.box) {
      assert.ok(Math.hypot(person.x - (other.minX + other.maxX) / 2, person.z - (other.minZ + other.maxZ) / 2) >= 0.5 - 1e-5,
        'the hub visitor intersected another pedestrian');
    }
    if (person.z < 55.5 && person.x >= 67 && person.x <= 77) sidewalk = true;
    if (sidewalk && person.z > 58.3 && person.z < 76) entered = true;
    if (entered && person.z < 57.3) exited = true;
    still = previous && Math.hypot(person.x - previous.x, person.z - previous.z) < 0.001 ? still + 0.1 : 0;
    if (still >= 4 && Math.hypot(person.x - 67.5, person.z - 66.15) < 0.2) guides.add('culture');
    if (still >= 4 && Math.hypot(person.x - 72.5, person.z - 66.15) < 0.2) guides.add('landmarks');
    if (!blockApplied && previous && person.z > previous.z && person.z > 54 && person.z < 55.5 && Math.abs(person.x - 67.5) < 0.3) {
      player.set(person.x, 1.7, person.z + 1.1);
      blockApplied = true;
    } else if (blockApplied && blockFrames < 40) {
      blockFrames += 1;
      if (blockFrames === 40) player.set(65, 1.7, 68.5);
    }
    previous = person;
  }
  assert.ok(sidewalk && entered && exited, 'the hub visitor did not complete a street-to-hall-and-back journey');
  assert.equal(guides.size, 2, 'the visitor did not pause at both guides');
  assert.equal(blockFrames, 40, 'the test did not block the visitor path');
});

test('the hub visitor follows a nearby player or observer and disappears when both leave', () => {
  const { player, camera, frame, guest } = fixture();
  let inside = false;
  for (let tick = 0; tick < 1000 && !inside; tick += 1) { frame(); const person = guest(); inside = Boolean(person && person.z > 58.3); }
  assert.ok(inside, 'the hub visitor did not enter the hall');
  player.set(500, 1.7, 500); camera.position.set(500, 6, 500);
  for (let tick = 0; tick < 20; tick += 1) frame();
  assert.equal(guest(), null, 'the distant hub visitor remained visible');
  camera.position.set(65, 6, 64);
  let returned = false;
  for (let tick = 0; tick < 1200 && !returned; tick += 1) { frame(); const person = guest(); returned = Boolean(person && person.z > 58.3); }
  assert.ok(returned, 'the hub visitor did not return near the remote observer');
  player.set(65, 1.7, 68.5); camera.position.set(500, 6, 500);
  for (let tick = 0; tick < 20; tick += 1) frame();
  assert.ok(guest(), 'a remote observer removed the hub visitor near the player');
});

test('both local visitors can enter their own buildings at the same time without resetting', () => {
  const { player, camera, frame, guest, shopper } = fixture();
  player.set(40, 1.7, 55); camera.position.set(40, 6, 55);
  const state = [{ previous: null, street: false, entered: false }, { previous: null, street: false, entered: false }];
  let sharedFrames = 0;
  for (let tick = 0; tick < 2500 && sharedFrames < 20; tick += 1) {
    frame();
    const visitors = [shopper(), guest()];
    for (let i = 0; i < visitors.length; i += 1) {
      const person = visitors[i], record = state[i];
      if (record.previous) {
        assert.ok(person, 'a nearby visitor disappeared before leaving the district');
        assert.ok(Math.hypot(person.x - record.previous.x, person.z - record.previous.z) < 0.2, 'a nearby visitor reset or teleported');
      }
      if (!person) continue;
      if (person.z < 55.5) record.street = true;
      const inside = i === 0 ? person.x > 12.9 && person.x < 32.1 && person.z > 58.3 && person.z < 76.7
        : person.x > 57 && person.x < 78 && person.z > 57.8 && person.z < 77.2;
      if (record.street && inside) record.entered = true;
      record.previous = person;
    }
    const [market, hub] = visitors;
    const together = market && hub && market.x > 12.9 && market.x < 32.1 && market.z > 58.3 && market.z < 76.7 &&
      hub.x > 57 && hub.x < 78 && hub.z > 57.8 && hub.z < 77.2;
    sharedFrames = together ? sharedFrames + 1 : 0;
  }
  assert.ok(state.every((record) => record.entered), 'both visitors did not enter their own building from the street');
  assert.equal(sharedFrames, 20, 'the two visitors were not inside simultaneously');
});
