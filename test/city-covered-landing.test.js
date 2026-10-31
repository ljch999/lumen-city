import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createControls } from '../src/city/controls.js';
import { CITY_HUB } from '../src/city/city-hub.js';
import { HELIO_ENERGY } from '../src/city/helio-energy.js';
import { PRISM_LAB } from '../src/city/prism-lab.js';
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
  globalThis.window = new Surface(); window.innerHeight = 800;
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), start = new Surface();
  camera.position.set(10.5, 1.7, 35);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  return { city, controls };
}

const sites = [
  { name: 'PRISM', x: PRISM_LAB.x, z: PRISM_LAB.z, dz: 4, halfX: 9.6, halfZ: 7.8, roof: PRISM_LAB.ceiling * PRISM_LAB.scaleY },
  { name: 'HELIO', x: HELIO_ENERGY.x, z: HELIO_ENERGY.z, dz: 4, halfX: 10.4, halfZ: 10.4, roof: HELIO_ENERGY.ceiling },
  { name: 'THE HUB', x: CITY_HUB.x, z: CITY_HUB.z, dz: -4, halfX: 10.6, halfZ: 9.8, roof: CITY_HUB.ceiling },
];

for (const site of sites) {
  for (const [description, offset] of [['above', 0.35], ['feet partly through', -0.05]]) {
    test(`flight cannot land through the ${site.name} roof from ${description} it`, () => {
      const { city, controls } = fixture(), x = site.x, z = site.z + site.dz;
      assert.equal(controls.toggleFlight(), true);
      controls.position.set(x, site.roof + offset + 1.7, z);
      const landed = controls.toggleFlight();
      if (!landed) { assert.equal(controls.state.mode, 'fly'); return; }
      const underRoof = Math.abs(controls.position.x - site.x) < site.halfX && Math.abs(controls.position.z - site.z) < site.halfZ;
      assert.ok(!underRoof || controls.position.y - 1.7 >= site.roof,
        `${site.name}: flew through the roof to ${controls.position.toArray()}`);
      assert.equal(city.groundHeight(controls.position.x, controls.position.z) !== null, true);
    });
  }

  test(`flight inside ${site.name} can still land on its floor`, () => {
    const { controls } = fixture(), x = site.x, z = site.z + site.dz;
    assert.equal(controls.toggleFlight(), true);
    controls.position.set(x, site.roof - 0.16, z);
    assert.equal(controls.toggleFlight(), true);
    assert.ok(Math.abs(controls.position.x - x) < 1e-7 && Math.abs(controls.position.z - z) < 1e-7,
      `${site.name}: interior landing moved to ${controls.position.toArray()}`);
    assert.ok(Math.abs(controls.position.y - 1.7) < 1e-7);
  });

  test(`flight with its head partly in the ${site.name} ceiling can descend in place`, () => {
    const { controls } = fixture(), x = site.x, z = site.z + site.dz;
    assert.equal(controls.toggleFlight(), true);
    controls.position.set(x, site.roof - 0.1, z);
    assert.equal(controls.toggleFlight(), true);
    assert.ok(Math.hypot(controls.position.x - x, controls.position.z - z) < 1e-7);
    assert.ok(Math.abs(controls.position.y - 1.7) < 1e-7);
  });
}
