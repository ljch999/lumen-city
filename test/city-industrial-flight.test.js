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
const [{ loadTreeModels }, { loadUrbanLandmarks }, { createCity }] = await Promise.all([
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

const { createBuilding } = await import('../src/city/buildings.js');

function industrial(scaleY) {
  const record = city.buildings.find((item) => item.type === 'industrial' && item.scaleY === scaleY && Math.abs(item.x) < 800 && Math.abs(item.z) < 800);
  assert.ok(record, `missing industrial building at scale ${scaleY}`);
  return record;
}
function direction(record) { return record.rotation === 0 ? 1 : -1; }
function world(record, x, y, z) {
  const sign = direction(record);
  return new THREE.Vector3(record.x + sign * x * record.scaleX, y * record.scaleY, record.z + sign * z * record.scaleZ);
}
function yaw(record, x, z) {
  const sign = direction(record);
  return Math.atan2(-sign * x, -sign * z);
}
function actualModel(record) {
  const model = createBuilding('industrial').group;
  model.position.set(record.x, 0, record.z); model.rotation.y = record.rotation;
  model.scale.set(record.scaleX, record.scaleY, record.scaleZ); model.updateMatrixWorld(true);
  model.traverse((object) => {
    if (!object.isMesh) return;
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.side = THREE.DoubleSide;
  });
  return model;
}

test('industrial facades stop continuous flight at their visible surfaces', () => {
  for (const scale of [0.88, 1, 1.05, 1.12]) {
    const record = industrial(scale), model = actualModel(record), sign = direction(record);
    for (const [x, z, dx, dz, reach] of [[-17, 0, 1, 0, 34], [17, 0, -1, 0, 34], [0, -14, 0, 1, 28], [0, 14, 0, -1, 28]]) {
      const start = world(record, x, 5, z), vector = new THREE.Vector3(sign * dx, 0, sign * dz);
      const hit = new THREE.Raycaster(start, vector, 0, reach).intersectObject(model, true)[0];
      assert.ok(hit, 'no visible industrial facade');
      const result = fly(start.toArray(), yaw(record, dx, dz));
      const adjusted = start.clone(); if (dx) adjusted.z = result.z; else adjusted.x = result.x;
      const finalHit = new THREE.Raycaster(adjusted, vector, 0, reach).intersectObject(model, true)[0];
      assert.ok(finalHit && result.clone().sub(finalHit.point).dot(vector) <= -PLAYER_RADIUS + 0.08,
        `industrial facade was crossed at ${result.toArray()}`);
    }
  }
});

test('high-speed flight stops at the real factory chimney', () => {
  for (const scale of [0.88, 1, 1.05, 1.12]) {
    const record = industrial(scale), model = actualModel(record), sign = direction(record);
    const stack = model.children.find((object) => object.name === 'factory stack');
    const start = world(record, -13, 15, -6), vector = new THREE.Vector3(sign, 0, 0);
    const hit = new THREE.Raycaster(start, vector, 0, 8).intersectObject(stack, false)[0];
    assert.ok(hit, 'no visible factory chimney');
    const result = fly(start.toArray(), yaw(record, 1, 0), 4, 80);
    assert.ok(result.clone().sub(hit.point).dot(vector) <= -PLAYER_RADIUS + 0.08,
      `factory chimney was crossed at ${result.toArray()}`);
  }
});

test('high-speed flight stops at a visible roof monitor', () => {
  for (const scale of [0.88, 1, 1.05, 1.12]) {
    const record = industrial(scale), model = actualModel(record), sign = direction(record);
    const rayStart = world(record, 0, 9.5, 5), vector = new THREE.Vector3(0, 0, -sign);
    const hit = new THREE.Raycaster(rayStart, vector, 0, 10).intersectObject(model, true)[0];
    assert.ok(hit, 'no visible roof monitor');
    const start = world(record, 0, 11, 5), result = fly(start.toArray(), yaw(record, 0, -1), 3, 100);
    const hitLocalZ = (hit.point.z - record.z) * sign;
    assert.ok((result.z - record.z) * sign >= hitLocalZ + PLAYER_RADIUS - 0.08,
      `roof monitor was crossed at ${result.toArray()}`);
  }
});

test('descending flight stops on roof equipment and chimney caps', () => {
  for (const scale of [0.88, 1, 1.05, 1.12]) {
    const record = industrial(scale), model = actualModel(record);
    for (const [x, z] of [[0, -1], [-10, -6], [9, -6]]) {
      const origin = world(record, x, 29.2, z);
      const hit = new THREE.Raycaster(origin, new THREE.Vector3(0, -1, 0), 0, 35).intersectObject(model, true)[0];
      assert.ok(hit, 'no visible factory roof equipment');
      controls.clearInput(); controls.state.flySpeed = 120; controls.position.copy(origin); controls.setVertical(-1);
      for (let frame = 0; frame < 8; frame += 1) controls.update(0.05);
      controls.setVertical(0);
      assert.ok(controls.position.y >= hit.point.y + 1.7 - 0.08,
        `factory roof or chimney was crossed at ${controls.position.toArray()}`);
    }
  }
});

test('air above the factory and the gap between roof monitors remain flyable', () => {
  for (const scale of [0.88, 1, 1.05, 1.12]) {
    const record = industrial(scale), sign = direction(record);
    const start = world(record, -12, 19, 6);
    const result = fly(start.toArray(), yaw(record, 1, 0), 5, 100);
    assert.ok((result.x - record.x) * sign > 11, `open air above factory was blocked: ${result.toArray()}`);
    const gapStart = world(record, -7.5, 11, -7);
    const gapResult = fly(gapStart.toArray(), yaw(record, 0, 1), 3, 100);
    assert.ok((gapResult.z - record.z) * sign > 5, `gap between roof monitors was blocked: ${gapResult.toArray()}`);
  }
});

test('clearance above a sloped roof monitor follows its visible profile', () => {
  for (const scale of [0.88, 1, 1.05, 1.12]) {
    const record = industrial(scale), model = actualModel(record), sign = direction(record);
    const start = world(record, -1.5, 0, 5);
    start.y = 9.785 * scale + 1.7 + 0.06;
    for (const x of [-1.84, -1.5, -1.16]) for (const z of [-4.5, 0, 2.5]) {
      const sample = world(record, x, 0, z); sample.y = start.y + 0.15;
      const ray = new THREE.Raycaster(sample, new THREE.Vector3(0, -1, 0), 0, 1.85);
      assert.equal(ray.intersectObject(model, true).length, 0, 'sampled monitor geometry occupies the intended air');
    }
    const result = fly(start.toArray(), yaw(record, 0, -1), 3, 80);
    assert.ok((result.z - record.z) * sign < -6, `visible air above the sloped monitor was blocked: ${result.toArray()}`);
  }
});

test('a clear diagonal path past the rounded chimney stays flyable', () => {
  for (const scale of [0.88, 1, 1.05, 1.12]) {
    const record = industrial(scale), model = actualModel(record), stack = model.children.find((object) => object.name === 'factory stack');
    const start = world(record, -8.6, 15, -5.8), center = world(record, -10, 15, -6);
    const sign = direction(record), vector = new THREE.Vector3(-sign, 0, sign).normalize();
    for (let step = 0; step <= 12; step += 1) {
      const point = start.clone().addScaledVector(vector, 1.8 * step / 12);
      for (const y of [start.y - 1.7, start.y - 0.8, start.y + 0.15]) {
        const radial = new THREE.Vector3(point.x - center.x, 0, point.z - center.z), distance = radial.length();
        const origin = new THREE.Vector3(center.x, y, center.z);
        const hit = new THREE.Raycaster(origin, radial.normalize(), 0, 3).intersectObject(stack, false)[0];
        assert.ok(hit && distance - hit.distance > PLAYER_RADIUS + 0.025, 'sampled route does not have clearance from the chimney');
      }
    }
    const result = fly(start.toArray(), yaw(record, -1, 1), 1, 36);
    assert.ok(result.clone().sub(start).dot(vector) > 1.65, `clear air beside chimney was blocked: ${result.toArray()}`);
  }
});

test('visible factory triangles are covered by the instanced flight volumes', () => {
  const point = new THREE.Vector3(), vertices = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const instance = new THREE.Matrix4(), transform = new THREE.Matrix4();
  for (const scale of [0.88, 1, 1.05, 1.12]) {
    const record = industrial(scale), model = actualModel(record), { flightShapes, flightTransform: t } = record.obstacle;
    assert.ok(flightShapes?.length && t, 'missing industrial flight volumes');
    const boxes = flightShapes.map((box) => {
      const x1 = t.x + box.minX * t.scaleX, x2 = t.x + box.maxX * t.scaleX;
      const z1 = t.z + box.minZ * t.scaleZ, z2 = t.z + box.maxZ * t.scaleZ;
      return { minX: Math.min(x1, x2), maxX: Math.max(x1, x2), minY: box.minY * t.scaleY, maxY: box.maxY * t.scaleY,
        minZ: Math.min(z1, z2), maxZ: Math.max(z1, z2) };
    });
    const contains = (p) => boxes.some((box) => p.x >= box.minX - 1e-4 && p.x <= box.maxX + 1e-4 &&
      p.y >= box.minY - 1e-4 && p.y <= box.maxY + 1e-4 && p.z >= box.minZ - 1e-4 && p.z <= box.maxZ + 1e-4);
    model.traverse((object) => {
      if (!object.isMesh) return;
      const position = object.geometry.getAttribute('position'), indices = object.geometry.index;
      const count = indices ? indices.count : position.count, copies = object.isInstancedMesh ? object.count : 1;
      for (let copy = 0; copy < copies; copy += 1) {
        if (object.isInstancedMesh) object.getMatrixAt(copy, instance); else instance.identity();
        transform.multiplyMatrices(object.matrixWorld, instance);
        for (let i = 0; i < count; i += 3) {
          for (let j = 0; j < 3; j += 1) {
            vertices[j].fromBufferAttribute(position, indices ? indices.getX(i + j) : i + j).applyMatrix4(transform);
            assert.ok(contains(vertices[j]), `${object.name} vertex lacks flight coverage at ${vertices[j].toArray()}`);
          }
          point.copy(vertices[0]).add(vertices[1]).add(vertices[2]).multiplyScalar(1 / 3);
          assert.ok(contains(point), `${object.name} face lacks flight coverage at ${point.toArray()}`);
        }
      }
    });
  }
});
