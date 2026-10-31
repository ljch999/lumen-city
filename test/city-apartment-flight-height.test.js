import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createBuilding } from '../src/city/buildings.js';
import { createControls } from '../src/city/controls.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
const types = ['residential', 'residentialGarden', 'residentialRiver'];
const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }),
  measureText: (text) => ({ width: text.length * 9 }) }, { get: (target, key) => key in target ? target[key] : noop, set: (target, key, value) => (target[key] = value, true) });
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

function enclosing(box, bounds) {
  const e = 1e-5;
  return box.minX <= bounds.min.x + e && box.maxX >= bounds.max.x - e && box.minZ <= bounds.min.z + e && box.maxZ >= bounds.max.z - e;
}
function boundsOf(object) { return new THREE.Box3().setFromObject(object, true); }
function instanceBounds(mesh, index) {
  mesh.geometry.computeBoundingBox();
  const matrix = new THREE.Matrix4(); mesh.getMatrixAt(index, matrix); matrix.premultiply(mesh.matrixWorld);
  return mesh.geometry.boundingBox.clone().applyMatrix4(matrix);
}

test('apartment collision heights and elevated parts follow the modeled geometry for all styles', () => {
  for (const type of types) {
    const model = createBuilding(type); model.group.updateMatrixWorld(true);
    for (const name of ['apartment lobby wall', 'lobby reception screen', 'apartment mailbox cabinet', 'lobby bench back', ...(type === 'residentialGarden' ? ['garden lounge table'] : [])]) {
      const object = model.group.getObjectByName(name); assert.ok(object, `${type} missing ${name}`);
      const bounds = boundsOf(object);
      assert.ok(model.colliders.some((box) => enclosing(box, bounds) && Math.abs(box.flightMaxY - bounds.max.y) < 1e-5 && box.cameraMaxY === box.flightMaxY),
        `${type} ${name} collision does not match the visible top ${bounds.max.y}`);
    }
    const leaves = []; model.group.traverse((object) => { if (object.name === 'lobby greenery') leaves.push(object); });
    const topLeaf = leaves.map(boundsOf).sort((a, b) => b.max.y - a.max.y)[0];
    assert.ok(model.colliders.some((box) => enclosing(box, topLeaf) && Math.abs(box.flightMaxY - topLeaf.max.y) < 1e-5), `${type} plant top missing`);
    for (const name of ['lobby ceiling', 'apartment entry canopy', 'open apartment doorway header', 'apartment frontage fascia', 'building shell', 'roof parapet', 'roof equipment enclosure', 'roof ventilation']) {
      const object = model.group.getObjectByName(name); assert.ok(object, `${type} missing ${name}`);
      const bounds = boundsOf(object);
      assert.ok(model.layerColliders.some((box) => enclosing(box, bounds) && box.minY <= bounds.min.y + 1e-5 && box.maxY >= bounds.max.y - 1e-5),
        `${type} ${name} lacks matching elevated collision`);
    }
    for (const name of ['ventilation slats']) {
      const mesh = model.group.getObjectByName(name); assert.ok(mesh && mesh.isInstancedMesh, `${type} missing ${name}`);
      for (const index of [0, Math.floor(mesh.count / 2), mesh.count - 1]) {
        const bounds = instanceBounds(mesh, index);
        assert.ok(model.layerColliders.some((box) => enclosing(box, bounds) && box.minY <= bounds.min.y + 1e-5 && box.maxY >= bounds.max.y - 1e-5),
          `${type} ${name} instance ${index} lacks collision`);
      }
    }
    assert.ok(!model.layerColliders.some((box) => box.minX < 0 && box.maxX > 0 && box.minZ < 0 && box.maxZ > 0 && box.minY < 2 && box.maxY > 1),
      `${type} central lobby was filled`);
  }
});

const [{ loadTreeModels }, { loadUrbanLandmarks }, { createCity }] = await Promise.all([
  import('../src/city/realistic-trees.js'), import('../src/city/urban-landmarks.js'), import('../src/city/world.js'),
]);
await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
const scene = new THREE.Scene(), city = createCity(scene);
const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), start = new Surface();
camera.position.set(0, 1.7, 0);
const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start,
  hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
start.dispatchEvent(new Event('click')); controls.update(0);
function key(type, code) {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function local(record, x, z) {
  const direction = record.rotation === 0 ? 1 : -1;
  return [record.x + direction * x * record.scaleX, record.z + direction * z * record.scaleZ];
}

test('real apartment lobbies remain walkable and their cameras stay below the ceiling', () => {
  const horizontalScales = new Set();
  for (const type of types) for (const rotation of [0, Math.PI]) for (const scaleY of [0.88, 1.12]) {
    const matches = city.buildings.filter((item) => item.type === type && item.rotation === rotation && item.scaleY === scaleY && Math.abs(item.x) < 950 && Math.abs(item.z) < 950);
    assert.ok(matches.length, `${type} rotation ${rotation} scale ${scaleY} absent`);
    const samples = [1, 0.5].map((scaleX) => matches.find((item) => item.scaleX === scaleX)).filter(Boolean);
    assert.ok(samples.length, `${type} rotation ${rotation} has no sampled width`);
    for (const record of samples) {
      horizontalScales.add(record.scaleX);
      const direction = rotation === 0 ? 1 : -1;
      const [x, entranceZ] = local(record, 0, 12);
      assert.equal(controls.travelTo(x, entranceZ), true);
      assert.ok(Math.hypot(controls.position.x - x, controls.position.z - entranceZ) < 0.05, `${type} entrance position obstructed`);
      controls.state.yaw = direction === 1 ? 0 : Math.PI; controls.state.pitch = 0;
      key('keydown', 'KeyW');
      for (let i = 0; i < 18; i += 1) controls.update(0.05);
      key('keyup', 'KeyW');
      const localZ = (controls.position.z - record.z) * direction / record.scaleZ;
      assert.ok(localZ < 9 && localZ > 5, `${type} entry blocked at local z ${localZ}`);
      assert.equal(city.walkSurface(record.x, record.z, 0), 0);
      assert.equal(city.walkSurface(record.x, record.z, 50), null);
      controls.position.set(record.x, 1.7, record.z); controls.state.pitch = -1.2; controls.state.followDistance = 8;
      for (let i = 0; i < 20; i += 1) controls.update(0.05);
      assert.ok(camera.position.y <= 4.3 * scaleY + 0.11, `${type} camera crossed ceiling at ${camera.position.y}`);
    }
  }
  const actualWidths = [...new Set(city.buildings.filter((record) => types.includes(record.type)).map((record) => record.scaleX))].sort();
  assert.deepEqual([...horizontalScales].sort(), actualWidths);
});

test('flight map placement clears furniture while landing cannot pass through apartment roofs', () => {
  for (const type of types) for (const rotation of [0, Math.PI]) {
    const record = city.buildings.find((item) => item.type === type && item.rotation === rotation && Math.abs(item.x) < 950 && Math.abs(item.z) < 950);
    assert.ok(record);
    const benchX = type === 'residentialRiver' ? -6.7 : 6.7;
    const [x, z] = local(record, benchX, -1);
    assert.equal(controls.travelTo(...local(record, 0, 4)), true);
    assert.equal(controls.toggleFlight(), true);
    const eye = 1.7 + 1.43 * record.scaleY + 0.12;
    assert.equal(controls.travelTo(x, z, eye), true);
    assert.ok(Math.hypot(controls.position.x - x, controls.position.z - z) < 0.05, `${type} empty air above bench was blocked`);
    for (const height of [20 * record.scaleY, 41.25 * record.scaleY + 0.3]) {
      assert.equal(controls.travelTo(record.x, record.z, height), true);
      assert.ok(Math.hypot(controls.position.x - record.x, controls.position.z - record.z) > 9 * record.scaleX,
        `${type} flight placement entered the upper building at height ${height}`);
    }
    const [airX, airZ] = local(record, 12, 0);
    assert.equal(controls.travelTo(airX, airZ, 20 * record.scaleY), true);
    assert.ok(Math.hypot(controls.position.x - airX, controls.position.z - airZ) < 0.05, `${type} clear air beside the building was blocked`);
    controls.position.set(record.x, 2.5, record.z);
    assert.equal(controls.toggleFlight(), true, `${type} interior landing blocked`);
    assert.ok(Math.hypot(controls.position.x - record.x, controls.position.z - record.z) < 0.05, `${type} interior landing moved`);
    assert.equal(controls.toggleFlight(), true);
    controls.position.set(record.x, 50, record.z);
    const landed = controls.toggleFlight();
    if (landed) {
      const localX = Math.abs((controls.position.x - record.x) / record.scaleX);
      const localZ = Math.abs((controls.position.z - record.z) / record.scaleZ);
      assert.ok(localX > 10.2 || localZ > 9.6, `${type} landed inside below the roof`);
    } else assert.equal(controls.state.landingBlocked, true);
    if (!landed) {
      const [safeX, safeZ] = local(record, 0, 14);
      controls.position.set(safeX, 2.5, safeZ);
      assert.equal(controls.toggleFlight(), true);
    }
  }
});
