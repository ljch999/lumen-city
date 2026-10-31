import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createControls } from '../src/city/controls.js';
import { isWalkable } from '../src/city/navigation.js';
import { createAccessStreetWayfinding, ACCESS_STREET_GUIDES } from '../src/city/access-street-wayfinding.js';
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
const same = (a, b) => a.minX === b.minX && a.maxX === b.maxX && a.minZ === b.minZ && a.maxZ === b.maxZ;

test('the two guides fit their colliders and preserve the nearby paths', () => {
  const model = createAccessStreetWayfinding(); model.group.updateMatrixWorld(true);
  for (const [index, box] of model.colliders.entries()) {
    const guide = model.group.getObjectByName(`ACCESS street guide ${index + 1}`);
    const bounds = new THREE.Box3().setFromObject(guide);
    assert.ok(bounds.min.x >= box.minX - 0.001 && bounds.max.x <= box.maxX + 0.001 && bounds.min.z >= box.minZ - 0.001 && bounds.max.z <= box.maxZ + 0.001 && bounds.max.y <= box.flightMaxY + 0.001);
    const { x, z } = ACCESS_STREET_GUIDES[index];
    assert.equal(fixed(x, z).filter((other) => same(other, box)).length, 1);
    for (const other of fixed(x, z).filter((item) => !same(item, box))) {
      assert.ok(box.maxX <= other.minX || box.minX >= other.maxX || box.maxZ <= other.minZ || box.minZ >= other.maxZ, `guide overlaps ${other.kind}`);
    }
    assert.equal(city.groundHeight(x, z), 0);
    for (const offset of [-1.1, 1.1]) {
      assert.ok(isWalkable(x, z + offset, fixed(x, z + offset), city.limit));
      assert.equal(controls.travelTo(x, z + offset), true);
      assert.ok(Math.hypot(controls.position.x - x, controls.position.z - z - offset) < 0.02);
    }
  }
});

test('both faces are visible and lights respond to day and night', () => {
  const model = createAccessStreetWayfinding(); model.group.updateMatrixWorld(true);
  for (const { x, z } of ACCESS_STREET_GUIDES) for (const side of [-1, 1]) for (const y of [0.97, 1.67, 2.37]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, y, z + side * 2), new THREE.Vector3(0, 0, -side));
    assert.equal(ray.intersectObject(model.group, true)[0]?.object.name, 'guide map face');
  }
  const lights = []; model.group.traverse((object) => { if (object.isPointLight) lights.push(object); });
  model.update(0); assert.ok(lights.every((light) => light.intensity === 0));
  model.update(1); assert.ok(lights.every((light) => light.intensity > 0));
});
