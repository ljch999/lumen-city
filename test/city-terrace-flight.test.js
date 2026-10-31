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
const records = city.buildings.filter((item) => item.type === 'terrace');
const key = (type, code) => { const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event); };

test('terrace buildings stop flight at their tiers while preserving setback space', () => {
  assert.equal(records.length, 107);
  for (const rotation of [0, Math.PI]) for (const scaleY of [0.88, 1, 1.05, 1.12]) {
    const record = records.find((item) => item.rotation === rotation && item.scaleY === scaleY);
    assert.ok(record, `missing terrace ${rotation} ${scaleY}`);
    const sign = rotation === 0 ? 1 : -1;
    const world = (x, y, z) => new THREE.Vector3(record.x + sign * x, y * scaleY, record.z + sign * z);
    const local = (p) => [(p.x - record.x) / sign, p.y / scaleY, (p.z - record.z) / sign];
    const group = createBuilding('terrace').group;
    group.position.set(record.x, 0, record.z); group.rotation.y = rotation; group.scale.set(1, scaleY, 1); group.updateMatrixWorld(true);
    group.traverse((object) => { if (object.isMesh) for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.side = THREE.DoubleSide; });
    const ray = (x, y, z, dx, dy, dz) => new THREE.Raycaster(world(x, y, z), new THREE.Vector3(sign * dx, dy, sign * dz), 0, 40).intersectObject(group, true)[0];
    function move(x, y, z, dx, dz, frames = 5, speed = 120) {
      controls.clearInput(); controls.position.copy(world(x, y, z)); controls.state.yaw = Math.atan2(-sign * dx, -sign * dz); controls.state.flySpeed = speed;
      key('keydown', 'KeyW'); for (let i = 0; i < frames; i += 1) controls.update(0.05); key('keyup', 'KeyW');
      return local(controls.position);
    }
    const facade = ray(0, 12, 16, 0, 0, -1);
    assert.ok(facade, 'missing actual facade');
    const end = move(0, 12, 16, 0, -1);
    assert.ok(end[2] > local(facade.point)[2] + 0.2, `crossed facade ${rotation} ${scaleY}: ${end}`);
    const terrace = ray(8, 25, 0, 0, -1, 0);
    assert.ok(terrace, 'missing actual first setback');
    controls.clearInput(); controls.position.copy(world(8, 25, 0)); controls.state.flySpeed = 20; controls.setVertical(-1);
    for (let i = 0; i < 10; i += 1) controls.update(0.05); controls.setVertical(0);
    assert.ok(controls.position.y >= terrace.point.y + PLAYER_EYE_HEIGHT - 0.08, `crossed setback ${rotation} ${scaleY}`);
    const passage = move(8, 22, -4, 0, 1, 4, 40);
    assert.ok(passage[2] > 3, `setback space blocked ${rotation} ${scaleY}: ${passage}`);
    const upper = ray(0, 40, 0, 0, -1, 0);
    assert.ok(upper, 'missing roof geometry');
    controls.clearInput(); controls.position.copy(world(0, 42, 0)); controls.setVertical(-1);
    for (let i = 0; i < 10; i += 1) controls.update(0.05); controls.setVertical(0);
    assert.ok(controls.position.y >= upper.point.y + PLAYER_EYE_HEIGHT - 0.08, `crossed roof ${rotation} ${scaleY}`);
  }
});
test('terrace model surfaces stay within parent bounds and detailed flight shapes', () => {
  const instance = new THREE.Matrix4(), matrix = new THREE.Matrix4();
  const vertices = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const center = new THREE.Vector3();
  for (const rotation of [0, Math.PI]) for (const scaleY of [0.88, 1, 1.05, 1.12]) {
    const record = records.find((item) => item.rotation === rotation && item.scaleY === scaleY);
    assert.ok(record);
    const obstacle = record.obstacle, transform = obstacle.flightTransform;
    assert.ok(obstacle.flightShapes && transform, 'terrace is missing detailed flight collisions');
    const shapes = obstacle.flightShapes.map((shape) => {
      const x1 = transform.x + shape.minX * transform.scaleX, x2 = transform.x + shape.maxX * transform.scaleX;
      const z1 = transform.z + shape.minZ * transform.scaleZ, z2 = transform.z + shape.maxZ * transform.scaleZ;
      return { minX: Math.min(x1, x2), maxX: Math.max(x1, x2), minY: shape.minY * scaleY, maxY: shape.maxY * scaleY, minZ: Math.min(z1, z2), maxZ: Math.max(z1, z2) };
    });
    const contains = (shape, p) => p.x >= shape.minX - 1e-4 && p.x <= shape.maxX + 1e-4 && p.y >= shape.minY - 1e-4 && p.y <= shape.maxY + 1e-4 && p.z >= shape.minZ - 1e-4 && p.z <= shape.maxZ + 1e-4;
    const model = createBuilding('terrace').group;
    model.position.set(record.x, 0, record.z); model.rotation.y = rotation; model.scale.set(record.scaleX, scaleY, record.scaleZ); model.updateMatrixWorld(true);
    model.traverse((object) => {
      if (!object.isMesh) return;
      const position = object.geometry.getAttribute('position'), indices = object.geometry.index;
      const count = indices ? indices.count : position.count, copies = object.isInstancedMesh ? object.count : 1;
      for (let copy = 0; copy < copies; copy += 1) {
        if (object.isInstancedMesh) object.getMatrixAt(copy, instance); else instance.identity();
        matrix.multiplyMatrices(object.matrixWorld, instance);
        for (let i = 0; i < count; i += 3) {
          for (let j = 0; j < 3; j += 1) vertices[j].fromBufferAttribute(position, indices ? indices.getX(i + j) : i + j).applyMatrix4(matrix);
          center.copy(vertices[0]).add(vertices[1]).add(vertices[2]).multiplyScalar(1 / 3);
          for (const point of [...vertices, center]) {
            assert.ok(point.x >= obstacle.minX - 1e-4 && point.x <= obstacle.maxX + 1e-4 && point.z >= obstacle.minZ - 1e-4 && point.z <= obstacle.maxZ + 1e-4 && point.y <= obstacle.flightMaxY + 1e-4, `${object.name} lies outside parent bounds`);
            assert.ok(shapes.some((shape) => contains(shape, point)), `${object.name} lacks flight coverage at ${point.toArray()}`);
          }
        }
      }
    });
  }
});
