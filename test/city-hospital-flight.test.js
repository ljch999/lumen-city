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
const records = city.buildings.filter((item) => item.type === 'hospital');
const key = (type, code) => { const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event); };
console.log('Hospital inventory:', records.length, JSON.stringify(records.reduce((acc, r) => { const k = `${r.rotation},${r.scaleX},${r.scaleY},${r.scaleZ}`; acc[k] = (acc[k] || 0) + 1; return acc; }, {})));
test('hospital facade and roofs stop flying while the exterior corridor remains open', () => {
  const variants = new Map(records.map((item) => [`${item.rotation},${item.scaleX},${item.scaleY}`, item]));
  for (const record of variants.values()) {
    const { rotation, scaleX, scaleY } = record;
    const sign = rotation === 0 ? 1 : -1;
    const world = (x, y, z) => new THREE.Vector3(record.x + sign * x * scaleX, y * scaleY, record.z + sign * z);
    const local = (p) => [(p.x - record.x) / (sign * scaleX), p.y / scaleY, (p.z - record.z) / sign];
    const group = createBuilding('hospital').group;
    group.position.set(record.x, 0, record.z); group.rotation.y = rotation; group.scale.set(scaleX, scaleY, 1); group.updateMatrixWorld(true);
    group.traverse((object) => { if (object.isMesh) for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.side = THREE.DoubleSide; });
    const ray = (x,y,z,dx,dy,dz) => new THREE.Raycaster(world(x,y,z), new THREE.Vector3(sign*dx,dy,sign*dz),0,40).intersectObject(group,true)[0];
    function move(x,y,z,dx,dz,frames=5,speed=120) {
      controls.clearInput(); controls.position.copy(world(x,y,z)); controls.state.yaw = Math.atan2(-sign*dx,-sign*dz); controls.state.flySpeed = speed;
      key('keydown','KeyW'); for(let i=0;i<frames;i+=1) controls.update(0.05); key('keyup','KeyW'); return local(controls.position);
    }
    const facade = ray(0, 3, 16, 0,0,-1);
    assert.ok(facade, 'missing hospital facade');
    const stop = move(0,3,16,0,-1);
    assert.ok(stop[2] > local(facade.point)[2]+0.2, `hospital facade crossed ${rotation} ${scaleY}: ${stop}`);
    const top = ray(0,30,0,0,-1,0);
    controls.clearInput(); controls.position.copy(world(0,30,0)); controls.state.flySpeed = 20; controls.setVertical(-1);
    for(let i=0;i<12;i+=1) controls.update(0.05); controls.setVertical(0);
    assert.ok(controls.position.y >= top.point.y + PLAYER_EYE_HEIGHT - 0.08, `hospital roof crossed ${rotation} ${scaleY}`);
    const open = move(15.5, 6, -14, 0, 1, 7, 100);
    assert.ok(open[2] > 14, `hospital exterior corridor blocked ${rotation} ${scaleY}: ${open}`);
  }
});
test('hospital model surfaces stay within parent bounds and detailed flight shapes', () => {
  const instance = new THREE.Matrix4(), matrix = new THREE.Matrix4();
  const vertices = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const center = new THREE.Vector3();
  const variants = new Map(records.map((item) => [`${item.rotation},${item.scaleX},${item.scaleY}`, item]));
  for (const record of variants.values()) {
    const { rotation, scaleY } = record;
    const obstacle = record.obstacle, transform = obstacle.flightTransform;
    assert.ok(obstacle.flightShapes && transform, 'hospital is missing detailed flight collisions');
    const shapes = obstacle.flightShapes.map((shape) => {
      const x1 = transform.x + shape.minX * transform.scaleX, x2 = transform.x + shape.maxX * transform.scaleX;
      const z1 = transform.z + shape.minZ * transform.scaleZ, z2 = transform.z + shape.maxZ * transform.scaleZ;
      return { minX: Math.min(x1, x2), maxX: Math.max(x1, x2), minY: shape.minY * scaleY, maxY: shape.maxY * scaleY, minZ: Math.min(z1, z2), maxZ: Math.max(z1, z2) };
    });
    const contains = (shape, p) => p.x >= shape.minX - 1e-4 && p.x <= shape.maxX + 1e-4 && p.y >= shape.minY - 1e-4 && p.y <= shape.maxY + 1e-4 && p.z >= shape.minZ - 1e-4 && p.z <= shape.maxZ + 1e-4;
    const model = createBuilding('hospital').group;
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

test('hospital lateral and rear walls stop flight and rooftop air remains traversable', () => {
  const variants = new Map(records.map((item) => [`${item.rotation},${item.scaleX},${item.scaleY}`, item]));
  for (const record of variants.values()) {
    const sign = record.rotation === 0 ? 1 : -1;
    const world = (x, y, z) => new THREE.Vector3(record.x + sign * x * record.scaleX, y * record.scaleY, record.z + sign * z * record.scaleZ);
    const model = createBuilding('hospital').group;
    model.position.set(record.x, 0, record.z); model.rotation.y = record.rotation; model.scale.set(record.scaleX, record.scaleY, record.scaleZ); model.updateMatrixWorld(true);
    model.traverse((object) => { if (object.isMesh) for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.side = THREE.DoubleSide; });
    for (const [x, z, dx, dz] of [[17, 0, -1, 0], [-17, 0, 1, 0], [0, -16, 0, 1]]) {
      const ray = new THREE.Raycaster(world(x, 3, z), new THREE.Vector3(sign * dx, 0, sign * dz), 0, 40).intersectObject(model, true)[0];
      assert.ok(ray, 'expected an exterior wall');
      controls.clearInput(); controls.position.copy(world(x, 3, z)); controls.state.yaw = Math.atan2(-sign * dx, -sign * dz); controls.state.flySpeed = 120;
      key('keydown', 'KeyW'); for (let i = 0; i < 4; i += 1) controls.update(0.05); key('keyup', 'KeyW');
      const distanceAlong = (controls.position.x - ray.point.x) * sign * dx + (controls.position.z - ray.point.z) * sign * dz;
      assert.ok(distanceAlong < -0.25, `crossed exterior wall at ${record.x}, ${record.z}`);
    }
    controls.clearInput(); controls.position.copy(world(-17, 27, 0)); controls.state.yaw = Math.atan2(-sign, 0); controls.state.flySpeed = 120;
    key('keydown', 'KeyW'); for (let i = 0; i < 6; i += 1) controls.update(0.05); key('keyup', 'KeyW');
    assert.ok((controls.position.x - record.x) / (sign * record.scaleX) > 16, `air above roof blocked at ${record.x}, ${record.z}`);
  }
});
