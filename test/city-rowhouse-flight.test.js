import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { preloadTestAvatar } from './character-fixture.js';
import { createControls } from '../src/city/controls.js';
import { PLAYER_EYE_HEIGHT, PLAYER_HEAD_ABOVE_EYE } from '../src/city/flight-train-collision.js';
import { createBuilding } from '../src/city/buildings.js';

await preloadTestAvatar();
const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) },
  { get: (target, key) => key in target ? target[key] : noop, set: (target, key, value) => (target[key] = value, true) });
class Surface extends EventTarget {
  style = {}; hidden = false;
  querySelector() { return { textContent: '' }; }
  setPointerCapture() {}
  requestPointerLock() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
}
globalThis.document = { baseURI: new URL('../', import.meta.url).href, pointerLockElement: null, createElement: () => ({ getContext: () => context }) };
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
globalThis.window = new Surface(); window.innerHeight = 800;
const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), start = new Surface();
camera.position.set(0, 1.7, 0);
const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
start.dispatchEvent(new Event('click')); controls.update(0);
if (!controls.toggleFlight()) throw new Error('cannot start flying');
controls.state.horizontalFlight = true; controls.state.pitch = 0;
const records = city.buildings.filter((item) => ['rowhouse', 'rowhouseCafe', 'rowhouseStudio'].includes(item.type));
const key = (type, code) => { const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event); };
const variants = new Map(records.map((r) => [`${r.type},${r.rotation},${r.scaleX},${r.scaleY},${r.scaleZ}`, r]));

test('rowhouse upper walls stop flying and the central shop doorway remains open', () => {
  console.log('rowhouse records:', records.length, 'variants:', variants.size);
  for (const r of variants.values()) {
    const sign = r.rotation === 0 ? 1 : -1;
    const world = (x, y, z) => new THREE.Vector3(r.x + sign * x * r.scaleX, y * r.scaleY, r.z + sign * z * r.scaleZ);
    const local = (p) => [(p.x - r.x) / (sign * r.scaleX), p.y / r.scaleY, (p.z - r.z) / (sign * r.scaleZ)];
    function fly(x, y, z, dx, dz, steps = 5, speed = 100) {
      controls.clearInput(); controls.position.copy(world(x, y, z)); controls.state.yaw = Math.atan2(-sign * dx, -sign * dz); controls.state.flySpeed = speed;
      key('keydown', 'KeyW'); for (let i=0; i<steps; i++) controls.update(0.05); key('keyup', 'KeyW');
      return local(controls.position);
    }
    const stop = fly(0, 6, 14, 0, -1);
    assert.ok(stop[2] > 9, `${r.type} facade crossed ${r.rotation} ${r.scaleX} ${r.scaleY}: ${stop}`);
    const entrance = fly(2.1, 2.1, 11, 0, -1, 1, 60);
    assert.ok(entrance[2] < 8.3, `${r.type} doorway blocked ${r.rotation} ${r.scaleX} ${r.scaleY}: ${entrance}`);
    const group = createBuilding(r.type).group;
    group.position.set(r.x, 0, r.z); group.rotation.y = r.rotation; group.scale.set(r.scaleX, r.scaleY, r.scaleZ); group.updateMatrixWorld(true);
    group.traverse((obj) => { if (obj.isMesh) for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) mat.side = THREE.DoubleSide; });
    const roof = new THREE.Raycaster(world(3, 20, 0), new THREE.Vector3(0,-1,0), 0, 30).intersectObject(group, true)[0];
    assert.ok(roof, 'roof surface missing');
    controls.clearInput(); controls.position.copy(world(3, 20, 0)); controls.state.flySpeed = 20; controls.setVertical(-1);
    for (let i=0; i<12; i++) controls.update(0.05); controls.setVertical(0);
    assert.ok(controls.position.y >= roof.point.y + PLAYER_EYE_HEIGHT - 0.08, `roof crossed ${r.type} ${r.scaleX}`);
    assert.ok(controls.position.y < roof.point.y + PLAYER_EYE_HEIGHT + 0.75, `air above roof blocked ${r.type} ${r.scaleX}: ${controls.position.y - roof.point.y}`);
  }
});

test('rowhouse visible surfaces lie inside their parent and shared flight shapes', () => {
  for (const type of ['rowhouse', 'rowhouseCafe', 'rowhouseStudio']) {
    const r = records.find((item) => item.type === type && item.scaleX === 1);
    assert.ok(r, `missing full-size ${type}`);
    const model = createBuilding(type), group = model.group;
    const shapes = model.flightLayers;
    const instance = new THREE.Matrix4(), matrix = new THREE.Matrix4(), vertex = new THREE.Vector3();
    group.updateMatrixWorld(true);
    const contains = (box, p) => p.x >= box.minX - 1e-4 && p.x <= box.maxX + 1e-4 && p.y >= box.minY - 1e-4 && p.y <= box.maxY + 1e-4 && p.z >= box.minZ - 1e-4 && p.z <= box.maxZ + 1e-4;
    group.traverse((object) => {
      if (!object.isMesh) return;
      const position = object.geometry.getAttribute('position');
      for (let i = 0; i < (object.isInstancedMesh ? object.count : 1); i++) {
        if (object.isInstancedMesh) object.getMatrixAt(i, instance); else instance.identity();
        matrix.multiplyMatrices(object.matrixWorld, instance);
        for (let index = 0; index < position.count; index++) {
          vertex.fromBufferAttribute(position, index).applyMatrix4(matrix);
          assert.ok(vertex.x >= -model.width / 2 - 1e-4 && vertex.x <= model.width / 2 + 1e-4 && vertex.z >= -model.depth / 2 - 1e-4 && vertex.z <= model.depth / 2 + 1e-4 && vertex.y <= model.height + 1e-4, `${type} ${object.name} lies outside parent bounds: ${vertex.toArray()}`);
          assert.ok(shapes.some((shape) => contains(shape, vertex)), `${type} ${object.name} missing flight coverage: ${vertex.toArray()}`);
        }
      }
    });
  }
});

test('each rowhouse variant retains a flyable corridor from entrance to rear', () => {
  for (const r of variants.values()) {
    const sign = r.rotation === 0 ? 1 : -1;
    controls.clearInput(); controls.position.set(r.x + sign * 2.1 * r.scaleX, 2.1 * r.scaleY, r.z + sign * 11 * r.scaleZ);
    controls.state.yaw = sign === 1 ? 0 : Math.PI; controls.state.flySpeed = 60;
    key('keydown', 'KeyW'); for (let i = 0; i < 9; i++) controls.update(0.05); key('keyup', 'KeyW');
    const z = (controls.position.z - r.z) / (sign * r.scaleZ);
    assert.ok(z < -6, `${r.type} ${r.rotation} ${r.scaleX} ${r.scaleY} corridor blocked at ${z}`);
    assert.ok(z > -9, `${r.type} rear wall crossed at ${z}`);
  }
});
