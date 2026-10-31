import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createControls } from '../src/city/controls.js';
import { isWalkable } from '../src/city/navigation.js';
import { createAccessStreetWayfinding, ACCESS_STREET_GUIDES } from '../src/city/access-street-wayfinding.js';
import { createEastStreetRest } from '../src/city/east-street-rest.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop, set: (target, key, value) => (target[key] = value, true),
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
  const loader = new GLTFLoader(); loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
};
const [{ loadTreeModels }, { loadUrbanLandmarks }, { createCity }] = await Promise.all([
  import('../src/city/realistic-trees.js'), import('../src/city/urban-landmarks.js'), import('../src/city/world.js'),
]);
await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(), start = new Surface();
const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
start.dispatchEvent(new Event('click')); controls.update(0);
const fixed = (x, z) => city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));

test('street rest furniture follows its geometry without blocking the walkway', () => {
  const model = createEastStreetRest(); model.group.updateMatrixWorld(true);
  scene.updateMatrixWorld(true);
  const names = ['street resting bench', 'three compartment street bin'];
  for (const [index, box] of model.colliders.entries()) {
    const bounds = new THREE.Box3().setFromObject(model.group.getObjectByName(names[index]));
    const groundX = index === 0 ? 166.18 : 169.5;
    const ground = new THREE.Raycaster(new THREE.Vector3(groundX, 0.001, 799.4), new THREE.Vector3(0, -1, 0), 0, 1).intersectObject(scene, true)[0];
    assert.ok(ground && Math.abs(bounds.min.y - ground.point.y) < 0.001, `${names[index]} is not seated on the visible paving`);
    assert.ok(bounds.min.x >= box.minX - 0.001 && bounds.max.x <= box.maxX + 0.001 && bounds.min.z >= box.minZ - 0.001 && bounds.max.z <= box.maxZ + 0.001 && bounds.max.y <= box.flightMaxY + 0.001, `${names[index]} exceeds its collision`);
    const x = (box.minX + box.maxX) / 2, z = (box.minZ + box.maxZ) / 2;
    assert.equal(city.groundHeight(x, z), 0);
    const same = (other) => other.minX === box.minX && other.maxX === box.maxX && other.minZ === box.minZ && other.maxZ === box.maxZ;
    assert.equal(fixed(x, z).filter(same).length, 1);
    for (const other of fixed(x, z).filter((item) => !same(item))) {
      assert.ok(box.maxX <= other.minX || box.minX >= other.maxX || box.maxZ <= other.minZ || box.minZ >= other.maxZ, `furniture intersects ${other.kind}`);
    }
    assert.ok(isWalkable(x, 800, fixed(x, 800), city.limit));
    assert.equal(controls.travelTo(x, 800), true);
    assert.ok(Math.hypot(controls.position.x - x, controls.position.z - 800) < 0.02);
  }
});

test('street bin compartments, lids and labels are separate supported pieces', () => {
  const model = createEastStreetRest(), bin = model.group.getObjectByName('three compartment street bin');
  const count = (name) => bin.children.filter((child) => child.name === name).length;
  assert.equal(count('bin compartment'), 3); assert.equal(count('bin lid'), 3);
  assert.equal(count('bin category'), 3);
  bin.updateMatrixWorld(true);
  for (let i = 0; i < 3; i += 1) {
    const compartment = bin.children.filter((item) => item.name === 'bin compartment')[i];
    const lid = bin.children.filter((item) => item.name === 'bin lid')[i];
    const body = new THREE.Box3().setFromObject(compartment), top = new THREE.Box3().setFromObject(lid);
    assert.ok(body.max.y >= top.min.y - 0.001, 'lid is floating above the body');
    const x = 169.5 + (i - 1) * 0.44;
    const opening = new THREE.Raycaster(new THREE.Vector3(x, 1.5, 799), new THREE.Vector3(0, -1, 0), 0, 2).intersectObject(bin, true);
    assert.equal(opening[0]?.object.name, 'bin bottom', 'the opening is blocked before reaching the bin floor');
    const rim = new THREE.Raycaster(new THREE.Vector3(x + 0.17, 1.5, 799), new THREE.Vector3(0, -1, 0), 0, 2).intersectObject(bin, true);
    assert.equal(rim[0]?.object.name, 'lid side', 'the rim does not surround the opening');
  }
});

test('the actual walking controller passes the rest area in both directions', () => {
  const key = (type, code) => { const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event); };
  for (const [from, to, yaw] of [[164, 171, -Math.PI / 2], [171, 164, Math.PI / 2]]) {
    assert.equal(controls.travelTo(from, 800), true);
    controls.state.yaw = yaw; key('keydown', 'KeyW');
    for (let i = 0; i < 28; i += 1) controls.update(0.05);
    key('keyup', 'KeyW');
    assert.ok(Math.abs(controls.position.x - to) < 0.4, `walkway blocked at ${controls.position.toArray()}`);
  }
});
