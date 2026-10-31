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
const site = { x: 382.5, z: 247.5 };
function descend(x, z, y) {
  controls.clearInput(); controls.state.flySpeed = 120; controls.position.set(x, y, z); controls.setVertical(-1);
  for (let frame = 0; frame < 8; frame += 1) controls.update(0.05);
  controls.setVertical(0); return controls.position.clone();
}

const {createDriftRobotics} = await import('../src/city/drift-robotics.js');
const model=createDriftRobotics().group;model.position.set(site.x,0,site.z);model.rotation.y=Math.PI;model.updateMatrixWorld(true);
model.traverse(o=>{if(o.isMesh) for(const m of Array.isArray(o.material)?o.material:[o.material])m.side=THREE.DoubleSide;});
const ray=(o,d,n=10)=>new THREE.Raycaster(new THREE.Vector3(...o),new THREE.Vector3(...d),0,n).intersectObject(model,true)[0];
test('diagnose rack face',()=>{ const origin=[site.x-6.5,2.4,site.z+4.2],hit=ray(origin,[0,0,1],3),p=fly(origin,Math.PI,4,20); assert.ok(hit?.object.isInstancedMesh && hit.object.geometry.type === 'BoxGeometry'); assert.ok(p.z <= hit.point.z - PLAYER_RADIUS + 0.002, `player crosses rack: hit=${hit.point.toArray()} player=${p.toArray()}`); });
test('diagnose orange top of plant',()=>{const x=site.x+8.2,z=site.z-6.1,hit=ray([x,4,z],[0,-1,0],3),p=descend(x,z,4);assert.ok(hit?.object.isInstancedMesh && hit.object.geometry.type === 'BoxGeometry'); assert.ok(p.y - 1.7 >= hit.point.y - 0.002, `feet cross planter cap: hit=${hit.point.toArray()} player=${p.toArray()}`);});
test('diagnose outer foliage',()=>{const x=site.x+8.49,z=site.z-6.1,hit=ray([x,4,z],[0,-1,0],3),p=descend(x,z,4);assert.ok(hit?.object.isInstancedMesh && hit.object.geometry.type === 'CylinderGeometry'); assert.ok(p.y - 1.7 >= hit.point.y - 0.002, `feet cross foliage: hit=${hit.point.toArray()} player=${p.toArray()}`);});
test('diagnose console light',()=>{const x=site.x-2.3,z=site.z-1.7,hit=ray([x,4,z],[0,-1,0],3),p=descend(x,z,4);assert.ok(hit?.object.isInstancedMesh && hit.object.geometry.type === 'BoxGeometry'); assert.ok(p.y - 1.7 >= hit.point.y - 0.002, `feet cross console light: hit=${hit.point.toArray()} player=${p.toArray()}`);});
