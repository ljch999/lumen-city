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
const { createHarborStation, HARBOR_STATION: site } = await import('../src/city/harbor-station.js');
const model = createHarborStation();

test('all nine real lamp instance boxes agree with distinct layered collision boxes', () => {
  model.group.updateMatrixWorld(true);
  const lamps = [], instance = new THREE.Matrix4(), world = new THREE.Matrix4();
  model.group.traverse((obj) => {
    if (!obj.isInstancedMesh || !obj.material.emissive || obj.material.emissive.getHex() !== 0x75b7a9) return;
    obj.geometry.computeBoundingBox();
    for (let i=0; i<obj.count; i++) {
      obj.getMatrixAt(i, instance); world.multiplyMatrices(obj.matrixWorld, instance);
      const box = obj.geometry.boundingBox.clone().applyMatrix4(world), size = box.getSize(new THREE.Vector3());
      if (Math.abs(size.x-2.7)<1e-5 && Math.abs(size.y-0.03)<1e-5 && Math.abs(size.z-0.12)<1e-5 && Math.abs(box.min.y-5.825)<1e-5) lamps.push(box);
    }
  });
  assert.equal(lamps.length, 9);
  for (const box of lamps) {
    const match = model.layerColliders.filter((b) => Math.abs(b.minX-box.min.x)<1e-5 && Math.abs(b.maxX-box.max.x)<1e-5 && Math.abs(b.minZ-box.min.z)<1e-5 && Math.abs(b.maxZ-box.max.z)<1e-5 && Math.abs(b.minY-box.min.y)<1e-5 && Math.abs(b.maxY-box.max.y)<1e-5);
    assert.equal(match.length,1,`unmatched lamp ${box.min.toArray()} ${box.max.toArray()}`);
  }
});

test('both doors stay traversable across their width at normal flying height', () => {
  for (const dx of [-1.9,0,1.9]) {
    const p=fly([site.x+dx,2.5,site.z-12.5],Math.PI,13,12);
    assert.ok(p.z>site.z-6, `front door blocked at x offset ${dx}: ${p.toArray()}`);
  }
  for (const dz of [-1.8,0,1.8]) {
    const p=fly([site.x+13,2.5,site.z+dz],Math.PI/2,13,12);
    assert.ok(p.x<site.x+7, `side door blocked at z offset ${dz}: ${p.toArray()}`);
  }
});

test('each row of lamps leaves its exact horizontal radius-adjusted clearance', () => {
  for (const localZ of [-6,0,6]) {
    for (const [offset,clear] of [[0.42,true],[0.38,false]]) {
      const start=[site.x-4,5.7,site.z-localZ+offset];
      const p=fly(start,-Math.PI/2,2,120), distance=p.x-start[0];
      if(clear) assert.ok(distance>6, `gap blocked at ${localZ}, ${offset}: ${p.toArray()}`);
      else assert.ok(p.z > start[2] + 0.05, `lamp did not deflect player at ${localZ}, ${offset}: ${p.toArray()}`);
    }
  }
});

test('ordinary interior air and air above the indoor furniture stay open', () => {
  const center=fly([site.x,3.1,site.z-5],Math.PI,10,12);
  assert.ok(center.z>site.z, `central aisle blocked: ${center.toArray()}`);
  const above=fly([site.x+5.5,4,site.z+1],Math.PI,8,12);
  assert.ok(above.z>site.z+5, `air above table blocked: ${above.toArray()}`);
});

test('the four walls block the actual controller before it reaches visible geometry', () => {
  model.group.position.set(site.x,0,site.z); model.group.rotation.y=Math.PI; model.group.updateMatrixWorld(true);
  model.group.traverse((obj)=>{if (obj.isMesh) for (const material of Array.isArray(obj.material) ? obj.material : [obj.material]) material.side=THREE.DoubleSide;});
  const samples=[
    {origin:[site.x+6,2.5,site.z-14],dir:[0,0,1],yaw:Math.PI},
    {origin:[site.x,2.5,site.z+14],dir:[0,0,-1],yaw:0},
    {origin:[site.x-14,2.5,site.z],dir:[1,0,0],yaw:-Math.PI/2},
    {origin:[site.x+14,2.5,site.z+5.8],dir:[-1,0,0],yaw:Math.PI/2},
  ];
  for (const {origin,dir,yaw} of samples) {
    const ray=new THREE.Raycaster(new THREE.Vector3(...origin),new THREE.Vector3(...dir),0,12);
    const hit=ray.intersectObject(model.group,true)[0]; assert.ok(hit, `missing geometry ${origin}`);
    const p=fly(origin,yaw,2,120), distance=p.clone().sub(new THREE.Vector3(...origin)).dot(new THREE.Vector3(...dir));
    assert.ok(distance <= hit.distance - PLAYER_RADIUS + 0.08, `crossed ${origin}: ${p.toArray()}, hit ${hit.point.toArray()}`);
  }
});
