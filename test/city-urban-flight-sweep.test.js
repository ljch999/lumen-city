import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createControls } from '../src/city/controls.js';
import { PLAYER_RADIUS } from '../src/city/navigation.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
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
globalThis.matchMedia = () => ({ matches: false });
THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
GLTFLoader.prototype.loadAsync = async function (url) {
  const bytes = fs.readFileSync(fileURLToPath(url).replace('/city-assets/', '/public/city-assets/'));
  const loader = new GLTFLoader(); loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
};
const [{ loadTreeModels }, { loadUrbanLandmarks, createUrbanLandmark }, { createCity }] = await Promise.all([
  import('../src/city/realistic-trees.js'), import('../src/city/urban-landmarks.js'), import('../src/city/world.js'),
]);
await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
globalThis.window = new Surface(); window.innerHeight = 800;
const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), start = new Surface();
camera.position.set(0, 1.7, 0);
const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start,
  hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
start.dispatchEvent(new Event('click')); controls.update(0);
assert.equal(controls.toggleFlight(), true);
controls.state.horizontalFlight = true; controls.state.pitch = 0;
function key(type, code) {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function fly(startPosition, yaw, frames = 8, speed = 120) {
  controls.clearInput(); controls.state.flySpeed = speed; controls.state.yaw = yaw;
  controls.position.set(...startPosition); key('keydown', 'KeyW');
  for (let frame = 0; frame < frames; frame += 1) controls.update(0.05);
  key('keyup', 'KeyW');
  return controls.position.clone();
}
function building(type, rotation) {
  const record = city.buildings.find((item) => item.type === type && item.rotation === rotation && Math.abs(item.x) < 800 && Math.abs(item.z) < 800);
  assert.ok(record, `missing ${type} at rotation ${rotation}`);
  return record;
}
function modelAt(record) {
  const model = createUrbanLandmark(record.type);
  model.group.position.set(record.x, 0, record.z); model.group.rotation.y = record.rotation;
  model.group.scale.set(record.scaleX, record.scaleY, record.scaleZ); model.group.updateMatrixWorld(true);
  model.group.traverse((object) => {
    if (!object.isMesh) return;
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.side = THREE.DoubleSide;
  });
  return model.group;
}

test('continuous flight stops at actual ordinary building facades', () => {
  const orientations = new Set();
  for (const type of ['tower', 'blade', 'midrise', 'lowrise']) {
    const records = [0, Math.PI].map((rotation) => city.buildings.find((item) =>
      item.type === type && item.rotation === rotation && Math.abs(item.x) < 800 && Math.abs(item.z) < 800)).filter(Boolean);
    assert.ok(records.length, `missing ordinary ${type}`);
    for (const record of records) {
      orientations.add(record.rotation);
      const model = modelAt(record), y = Math.max(3, record.height * 0.42);
      const directions = [
        { start: [record.x - record.width / 2 - 3, y, record.z], vector: [1, 0, 0], yaw: -Math.PI / 2, distance: record.width + 6 },
        { start: [record.x + record.width / 2 + 3, y, record.z], vector: [-1, 0, 0], yaw: Math.PI / 2, distance: record.width + 6 },
        { start: [record.x, y, record.z - record.depth / 2 - 3], vector: [0, 0, 1], yaw: Math.PI, distance: record.depth + 6 },
        { start: [record.x, y, record.z + record.depth / 2 + 3], vector: [0, 0, -1], yaw: 0, distance: record.depth + 6 },
      ];
      for (const { start, vector, yaw, distance } of directions) {
        const direction = new THREE.Vector3(...vector), ray = new THREE.Raycaster(new THREE.Vector3(...start), direction, 0, distance);
        const hit = ray.intersectObject(model, true)[0];
        assert.ok(hit, `no visible facade on ${type} at ${record.rotation}, ${vector}`);
        const result = fly(start, yaw), adjusted = new THREE.Vector3(...start);
        if (vector[0]) adjusted.z = result.z; else adjusted.x = result.x;
        const finalHit = new THREE.Raycaster(adjusted, direction, 0, distance).intersectObject(model, true)[0];
        if (finalHit) assert.ok(result.clone().sub(finalHit.point).dot(direction) <= -PLAYER_RADIUS + 0.08,
          `${type} was crossed at ${result.toArray()} (facade ${finalHit.point.toArray()})`);
      }
    }
  }
  assert.equal(orientations.size, 2, 'both building orientations should be checked');
});

test('descending flight stops on an actual ordinary building roof', () => {
  for (const type of ['tower', 'blade', 'midrise', 'lowrise']) {
    const record = city.buildings.find((item) => item.type === type && Math.abs(item.x) < 800 && Math.abs(item.z) < 800);
    assert.ok(record, `missing ordinary ${type}`);
    const model = modelAt(record), origin = new THREE.Vector3(record.x, record.height + 5, record.z);
    const ray = new THREE.Raycaster(origin, new THREE.Vector3(0, -1, 0), 0, record.height + 10);
    const hit = ray.intersectObject(model, true)[0];
    assert.ok(hit, `no roof sample for ${type}`);
    controls.clearInput(); controls.state.flySpeed = 120; controls.position.copy(origin); controls.setVertical(-1);
    for (let frame = 0; frame < 16; frame += 1) controls.update(0.05);
    controls.setVertical(0);
    assert.ok(controls.position.y >= hit.point.y + 1.7 - 0.08, `${type} roof was crossed at ${controls.position.toArray()}`);
  }
});

test('actual model vertices and face centers lie inside the recorded flight volumes', () => {
  const point = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const type of ['tower', 'blade', 'midrise', 'lowrise']) {
    for (const rotation of [0, Math.PI]) {
      const record = city.buildings.find((item) => item.type === type && item.rotation === rotation && Math.abs(item.x) < 800 && Math.abs(item.z) < 800);
      if (!record) continue;
      const templates = record.obstacle.flightShapes, transform = record.obstacle.flightTransform;
      assert.ok(templates?.length && transform, `missing flight shapes for ${type}`);
      const shapes = templates.map((box) => {
        const x1 = transform.x + box.minX * transform.scaleX, x2 = transform.x + box.maxX * transform.scaleX;
        const z1 = transform.z + box.minZ * transform.scaleZ, z2 = transform.z + box.maxZ * transform.scaleZ;
        return { minX: Math.min(x1, x2), maxX: Math.max(x1, x2), minY: box.minY * transform.scaleY, maxY: box.maxY * transform.scaleY,
          minZ: Math.min(z1, z2), maxZ: Math.max(z1, z2) };
      });
      const contains = (v) => shapes.some((box) => v.x >= box.minX - 1e-5 && v.x <= box.maxX + 1e-5 &&
        v.y >= box.minY - 1e-5 && v.y <= box.maxY + 1e-5 && v.z >= box.minZ - 1e-5 && v.z <= box.maxZ + 1e-5);
      modelAt(record).traverse((object) => {
        if (!object.isMesh) return;
        const position = object.geometry.getAttribute('position'), index = object.geometry.index, count = index ? index.count : position.count;
        for (let i = 0; i < count; i += 3) {
          const vertices = [a, b, c];
          for (let j = 0; j < 3; j += 1) {
            vertices[j].fromBufferAttribute(position, index ? index.getX(i + j) : i + j).applyMatrix4(object.matrixWorld);
            assert.ok(contains(vertices[j]), `${type} vertex is outside collision at ${vertices[j].toArray()}`);
          }
          point.copy(a).add(b).add(c).multiplyScalar(1 / 3);
          assert.ok(contains(point), `${type} face is outside collision at ${point.toArray()}`);
        }
      });
    }
  }
});

test('flight can approach the sloped blade facade through visible open air', () => {
  const record = city.buildings.find((item) => item.type === 'blade' && item.rotation === 0 && item.scaleX === 1 && item.scaleY === 1 && item.scaleZ === 1);
  assert.ok(record, 'missing unscaled blade');
  const model = modelAt(record), x = record.x - 7, y = 10, z = record.z - 0.89;
  for (const sampleY of [8.35, 9.2, 10.15]) for (const sampleZ of [z - 0.34, z, z + 0.34]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, sampleY, sampleZ), new THREE.Vector3(1, 0, 0), 0, 2.14);
    assert.equal(ray.intersectObject(model, true).length, 0, 'sampled geometry occupies the intended air corridor');
  }
  const result = fly([x, y, z], -Math.PI / 2, 1, 36);
  assert.ok(result.x > record.x - 5.3 && result.x < record.x - 5.1, `visible air was blocked at ${result.toArray()}`);
});

test('flight can pass through the visible opening between tower sections', () => {
  for (const rotation of [0, Math.PI]) {
    const record = building('tower', rotation), direction = rotation === 0 ? 1 : -1, model = modelAt(record);
    const x = record.x + direction * 4.69 * record.scaleX, y = 20 * record.scaleY;
    const z = record.z - direction * (record.depth / 2 + 3), rayDirection = new THREE.Vector3(0, 0, direction);
    for (const sampleY of [y - 1.65, y - 0.8, y + 0.15]) for (const sampleX of [x - 0.34, x, x + 0.34]) {
      const ray = new THREE.Raycaster(new THREE.Vector3(sampleX, sampleY, z), rayDirection, 0, record.depth + 6);
      assert.equal(ray.intersectObject(model, true).length, 0, 'sampled geometry occupies the intended opening');
    }
    const result = fly([x, y, z], direction === 1 ? Math.PI : 0, 6);
    assert.ok((result.z - record.z) * direction > record.depth / 2 + 2, `tower opening was blocked at ${result.toArray()}`);
  }
});

test('flight remains clear above ordinary rooftops and through a midrise setback', () => {
  for (const type of ['tower', 'blade', 'midrise', 'lowrise']) {
    const record = building(type, 0), x = record.x - record.width / 2 - 3, end = record.x + record.width / 2 + 2;
    const result = fly([x, record.height + 3, record.z], -Math.PI / 2);
    assert.ok(result.x > end, `${type} blocks clear air above its roof: ${result.toArray()}`);
  }
  for (const rotation of [0, Math.PI]) {
    const record = building('midrise', rotation), direction = rotation === 0 ? 1 : -1;
    const x = record.x + direction * -5 * record.scaleX, z = record.z + direction * -8 * record.scaleZ;
    const result = fly([x, 17 * record.scaleY + 1.7, z], direction === 1 ? Math.PI : 0, 4);
    assert.ok((result.z - record.z) * direction > 7 * record.scaleZ, `midrise setback blocks open air: ${result.toArray()}`);
  }
});


test('flight can slide along an ordinary tower facade without crossing it', () => {
  const record = building('tower', 0), model = modelAt(record), y = 20 * record.scaleY;
  const start = new THREE.Vector3(record.x - record.width / 2 - 3, y, record.z);
  const direction = new THREE.Vector3(1, 0, 0);
  const hit = new THREE.Raycaster(start, direction, 0, record.width + 6).intersectObject(model, true)[0];
  assert.ok(hit, 'missing tower facade');
  start.x = hit.point.x - PLAYER_RADIUS - 0.1;
  const result = fly(start.toArray(), -3 * Math.PI / 4, 3, 45);
  assert.ok(result.z > start.z + 2, `tower facade blocked tangential movement at ${result.toArray()}`);
  const ray = new THREE.Raycaster(new THREE.Vector3(record.x - record.width / 2 - 3, y, result.z), direction, 0, record.width + 6);
  const finalHit = ray.intersectObject(model, true)[0];
  if (finalHit) assert.ok(result.x <= finalHit.point.x - PLAYER_RADIUS + 0.08, `tower facade was crossed at ${result.toArray()}`);
});
