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
const { createBuilding, createCentralBusinessOffice, createPrismOffice, createWestMaterialOffice } = await import('../src/city/buildings.js');
const { CENTRAL_BUSINESS_OFFICE } = await import('../src/city/central-business-office.js');
const { PRISM_LAB } = await import('../src/city/prism-lab.js');
const { WEST_MATERIAL_LAB } = await import('../src/city/west-material-lab.js');
const offices = city.buildings.filter((item) => item.type === 'office');
const examples = [...new Map(offices.map((record) => [`${record.rotation}:${record.scaleX}:${record.scaleY}:${record.scaleZ}`, record])).values()];
const sign = (record) => record.rotation === 0 ? 1 : -1;
function positionAt(record, x, y, z) {
  return new THREE.Vector3(record.x + sign(record) * x * record.scaleX, y, record.z + sign(record) * z * record.scaleZ);
}
function localAt(record, point) {
  return [(point.x - record.x) / (sign(record) * record.scaleX), point.y, (point.z - record.z) / (sign(record) * record.scaleZ)];
}
function modelAt(record) {
  const model = createBuilding('office');
  model.group.position.set(record.x, 0, record.z); model.group.rotation.y = record.rotation;
  model.group.scale.set(record.scaleX, record.scaleY, record.scaleZ); model.group.updateMatrixWorld(true);
  model.group.traverse((object) => {
    if (!object.isMesh) return;
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.side = THREE.DoubleSide;
  });
  return model.group;
}

test('open office variants retain their own lobby collisions and entrances', () => {
  for (const [name, create, site, facing] of [
    ['central business', createCentralBusinessOffice, CENTRAL_BUSINESS_OFFICE, -1],
    ['Prism', createPrismOffice, PRISM_LAB, 1],
    ['west material', createWestMaterialOffice, WEST_MATERIAL_LAB, -1],
  ]) {
    const model = create();
    assert.ok(model.colliders.length, `${name} lost its lobby collisions`);
    assert.equal(model.flightLayers, undefined, `${name} was given closed office flight shapes`);
    const direction = new THREE.Vector3(0, 0, -facing), start = [site.x, 2.2, site.z + facing * 12];
    const result = fly(start, Math.atan2(-direction.x, -direction.z), 4, 40);
    const localZ = (result.z - site.z) / facing;
    assert.ok(localZ < 4.3, `${name} flight could not enter the lobby: ${result.toArray()}`);
  }
});

test('flying stops at actual office facades across existing orientations and scales', () => {
  assert.equal(new Set(examples.map((item) => item.rotation)).size, 2);
  assert.ok(new Set(examples.map((item) => item.scaleY)).size >= 4);
  for (const record of examples) {
    const model = modelAt(record), eye = 20 * record.scaleY;
    for (const item of [
      { x: -15, z: 0, dx: 1, dz: 0 }, { x: 15, z: 0, dx: -1, dz: 0 },
      { x: 0, z: -14, dx: 0, dz: 1 }, { x: 0, z: 14, dx: 0, dz: -1 },
    ]) {
      const start = positionAt(record, item.x, eye, item.z), direction = new THREE.Vector3(sign(record) * item.dx, 0, sign(record) * item.dz);
      const hit = new THREE.Raycaster(start, direction, 0, 40).intersectObject(model, true)[0];
      assert.ok(hit, `no visible facade for office at ${record.x},${record.z}`);
      const result = fly(start.toArray(), Math.atan2(-direction.x, -direction.z), 6);
      assert.ok(result.clone().sub(hit.point).dot(direction) <= -PLAYER_RADIUS + 0.08,
        `office at ${record.x},${record.z} was crossed: ${result.toArray()} vs ${hit.point.toArray()}`);
    }
  }
});

test('office door alcove remains open to the visible glazing', () => {
  for (const rotation of [0, Math.PI]) {
    const record = offices.find((item) => item.rotation === rotation && item.scaleY === 1);
    assert.ok(record);
    const model = modelAt(record), start = positionAt(record, 0, 2.2, 11), direction = new THREE.Vector3(0, 0, -sign(record));
    const hits = [];
    for (const x of [-0.34, -0.18, 0, 0.18, 0.34]) for (const y of [0.55, 1.4, 1.7, 2.35]) {
      const ray = new THREE.Raycaster(positionAt(record, x, y, 11), direction, 0, 8);
      const hit = ray.intersectObject(model, true)[0];
      assert.ok(hit);
      hits.push(localAt(record, hit.point)[2]);
    }
    assert.ok(Math.max(...hits) < 8.0, 'visible facade occupies the intended open alcove');
    const result = localAt(record, fly(start.toArray(), Math.atan2(-direction.x, -direction.z), 4, 36));
    assert.ok(result[2] > 8.15 && result[2] < 8.35, `office alcove was blocked too early or crossed: ${result}`);
  }
});

test('flight slides along office facades in both orientations', () => {
  for (const rotation of [0, Math.PI]) {
    const record = offices.find((item) => item.rotation === rotation && item.scaleY === 1);
    assert.ok(record);
    const model = modelAt(record), eye = 20, direction = new THREE.Vector3(sign(record), 0, 0);
    const hit = new THREE.Raycaster(positionAt(record, -15, eye, 0), direction, 0, 20).intersectObject(model, true)[0];
    assert.ok(hit);
    const facadeX = localAt(record, hit.point)[0];
    const start = positionAt(record, facadeX - PLAYER_RADIUS - 0.1, eye, 0);
    const diagonal = new THREE.Vector3(sign(record), 0, sign(record)).normalize();
    const result = fly(start.toArray(), Math.atan2(-diagonal.x, -diagonal.z), 3, 45);
    const localResult = localAt(record, result);
    assert.ok(localResult[2] > 2, `office facade blocked sliding at ${localResult}`);
    const finalHit = new THREE.Raycaster(positionAt(record, -15, eye, localResult[2]), direction, 0, 20).intersectObject(model, true)[0];
    if (finalHit) assert.ok(localResult[0] <= localAt(record, finalHit.point)[0] - PLAYER_RADIUS + 0.08,
      `office facade was crossed while sliding at ${localResult}`);
  }
});

test('flight can use the upper setback and open roof beside equipment', () => {
  for (const rotation of [0, Math.PI]) {
    const record = offices.find((item) => item.rotation === rotation && item.scaleY === 1);
    assert.ok(record);
    const model = modelAt(record), direction = new THREE.Vector3(sign(record), 0, 0);
    for (const [z, eye] of [[6.4, 43.7], [4, 46.45]]) {
      for (const offsetY of [-1.7, -0.85, 0.15]) for (const offsetZ of [-0.34, 0, 0.34]) {
        const ray = new THREE.Raycaster(positionAt(record, -13, eye + offsetY, z + offsetZ), direction, 0, 26);
        assert.equal(ray.intersectObject(model, true).length, 0, 'sampled geometry occupies the intended air corridor');
      }
      const start = positionAt(record, -13, eye, z);
      const result = localAt(record, fly(start.toArray(), Math.atan2(-direction.x, -direction.z), 5));
      assert.ok(result[0] > 12, `office roof air was blocked at ${result}`);
    }
  }
});

test('flight can pass through the visible gap between rooftop equipment', () => {
  for (const rotation of [0, Math.PI]) {
    const record = offices.find((item) => item.rotation === rotation && item.scaleY === 1);
    assert.ok(record);
    const model = modelAt(record), x = 0.12, eye = 46.45, direction = new THREE.Vector3(0, 0, sign(record));
    for (const offsetX of [-0.34, 0, 0.34]) for (const offsetY of [-1.7, -0.85, 0.15]) {
      const ray = new THREE.Raycaster(positionAt(record, x + offsetX, eye + offsetY, -4), direction, 0, 6);
      assert.equal(ray.intersectObject(model, true).length, 0, 'visible equipment occupies the sampled air gap');
    }
    const result = localAt(record, fly(positionAt(record, x, eye, -4).toArray(), Math.atan2(-direction.x, -direction.z), 2, 60));
    assert.ok(result[2] > 1.9, `office rooftop equipment gap was blocked at ${result}`);
  }
});

test('descending flight stops on visible office rooftop equipment', () => {
  for (const rotation of [0, Math.PI]) {
    const record = offices.find((item) => item.rotation === rotation && item.scaleY === 1);
    assert.ok(record);
    const model = modelAt(record), origin = positionAt(record, -2.04, 52, -1.326);
    const hit = new THREE.Raycaster(origin, new THREE.Vector3(0, -1, 0), 0, 20).intersectObject(model, true)[0];
    assert.ok(hit, 'missing rooftop equipment');
    controls.clearInput(); controls.state.flySpeed = 120; controls.position.copy(origin); controls.setVertical(-1);
    for (let frame = 0; frame < 6; frame += 1) controls.update(0.05);
    controls.setVertical(0);
    assert.ok(controls.position.y >= hit.point.y + 1.7 - 0.08, `office rooftop was crossed at ${controls.position.toArray()}`);
  }
});

test('office collision shapes cover actual mesh vertices and triangle centers including instances', () => {
  const record = offices.find((item) => item.rotation === 0 && item.scaleY === 1);
  assert.ok(record && record.obstacle.flightShapes?.length);
  const shapes = record.obstacle.flightShapes, group = createBuilding('office').group;
  group.updateMatrixWorld(true);
  const instance = new THREE.Matrix4(), transform = new THREE.Matrix4(), vertices = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], center = new THREE.Vector3();
  const contains = (point) => shapes.some((box) => point.x >= box.minX - 1e-5 && point.x <= box.maxX + 1e-5 &&
    point.y >= box.minY - 1e-5 && point.y <= box.maxY + 1e-5 && point.z >= box.minZ - 1e-5 && point.z <= box.maxZ + 1e-5);
  let faces = 0;
  group.traverse((object) => {
    if (!object.isMesh) return;
    const position = object.geometry.getAttribute('position'), indices = object.geometry.index, count = indices ? indices.count : position.count;
    for (let item = 0; item < (object.isInstancedMesh ? object.count : 1); item += 1) {
      if (object.isInstancedMesh) object.getMatrixAt(item, instance); else instance.identity();
      transform.multiplyMatrices(object.matrixWorld, instance);
      for (let i = 0; i < count; i += 3) {
        for (let j = 0; j < 3; j += 1) {
          vertices[j].fromBufferAttribute(position, indices ? indices.getX(i + j) : i + j).applyMatrix4(transform);
          assert.ok(contains(vertices[j]), `${object.name || object.geometry.type} vertex outside flight collision at ${vertices[j].toArray()}`);
        }
        center.copy(vertices[0]).add(vertices[1]).add(vertices[2]).multiplyScalar(1 / 3);
        assert.ok(contains(center), `${object.name || object.geometry.type} face outside flight collision at ${center.toArray()}`);
        faces += 1;
      }
    }
  });
  assert.ok(faces > 1000);
});
