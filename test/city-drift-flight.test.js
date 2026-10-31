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
test('continuous flight meets the workshop glazing', () => {
  const p = fly([site.x + 6.5, 3, site.z - 13], Math.PI);
  assert.ok(p.z < site.z - 9.2 - PLAYER_RADIUS + 0.02, `crossed glazing: ${p.toArray()}`);
});
test('continuous flight meets the workbench', () => {
  const p = fly([site.x + 5.7, 3, site.z], Math.PI);
  assert.ok(p.z < site.z + 1.7 - PLAYER_RADIUS + 0.02, `crossed bench: ${p.toArray()}`);
});
test('descending flight meets the roof', () => {
  const p = descend(site.x, site.z, 13);
  assert.ok(p.y >= 6.72 + 1.7 - 0.02, `crossed roof: ${p.toArray()}`);
});
test('the entrance and indoor air remain open', () => {
  const p = fly([site.x, 2.5, site.z - 13], Math.PI, 12, 12);
  assert.ok(p.z > site.z - 8.5, `entrance blocked: ${p.toArray()}`);
  const q = fly([site.x, 3, site.z - 5], Math.PI, 12, 12);
  assert.ok(q.z > site.z - 1, `interior air blocked: ${q.toArray()}`);
});
test('flight meets the tower and entrance canopy while roof air stays open around its mast', () => {
  const wall = fly([site.x - 13, 18, site.z + 4], -Math.PI / 2);
  assert.ok(wall.x <= site.x - 9.4 - PLAYER_RADIUS + 0.02, `crossed tower: ${wall.toArray()}`);
  const canopy = descend(site.x, site.z - 10, 10);
  assert.ok(canopy.y >= 4.15 + 1.7 - 0.02, `crossed canopy: ${canopy.toArray()}`);
  const nearMast = descend(site.x - 7.2, site.z + 4, 29);
  assert.ok(nearMast.y >= 24.43 + 1.7 - 0.02 && nearMast.y < 26.3, `mast blocked open roof air: ${nearMast.toArray()}`);
  const mast = descend(site.x - 6, site.z + 4, 29);
  assert.ok(mast.y >= 25.55 + 1.7 - 0.02, `crossed mast: ${mast.toArray()}`);
});

test('roof, canopy, tower, and mast volumes cover the corresponding visible surfaces', async () => {
  const { createDriftRobotics, DRIFT_ROOFS } = await import('../src/city/drift-robotics.js');
  const model = createDriftRobotics().group;
  model.position.set(site.x, 0, site.z); model.rotation.y = Math.PI; model.updateMatrixWorld(true);
  model.traverse((object) => {
    if (!object.isMesh) return;
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.side = THREE.DoubleSide;
  });
  const samples = [
    [[site.x, 13, site.z], [0, -1, 0]],
    [[site.x, 10, site.z - 10], [0, -1, 0]],
    [[site.x - 13, 18, site.z + 4], [1, 0, 0]],
    [[site.x - 6, 29, site.z + 4], [0, -1, 0]],
  ];
  for (const [origin, direction] of samples) {
    const hit = new THREE.Raycaster(new THREE.Vector3(...origin), new THREE.Vector3(...direction), 0, 15).intersectObject(model, true)[0];
    assert.ok(hit, `missing visible surface at ${origin}`);
    const p = hit.point, epsilon = 0.001;
    assert.ok(DRIFT_ROOFS.some((b) => p.x >= b.minX - epsilon && p.x <= b.maxX + epsilon && p.z >= b.minZ - epsilon && p.z <= b.maxZ + epsilon && p.y >= b.minY - epsilon && p.y <= b.maxY + epsilon), `surface outside volume: ${p.toArray()}`);
  }
});

test('indoor landing and walk-through entrance remain available', () => {
  controls.position.set(site.x, 3.2, site.z - 4);
  assert.equal(controls.toggleFlight(), true, 'indoor landing failed');
  assert.ok(Math.abs(controls.position.z - (site.z - 4)) < 0.2, 'indoor landing moved away');
  controls.position.set(site.x, 1.7, site.z - 12); controls.state.yaw = Math.PI;
  key('keydown', 'KeyW'); for (let frame = 0; frame < 50; frame += 1) controls.update(0.05); key('keyup', 'KeyW');
  assert.ok(controls.position.z > site.z - 8.5, `walking entrance blocked: ${controls.position.toArray()}`);
  assert.equal(controls.toggleFlight(), true);
});

test('rain shelter still follows the workshop and canopy', () => {
  city.toggleWeather();
  for (const [x, z, sheltered] of [[site.x, site.z, true], [site.x, site.z - 10, true], [site.x, site.z - 12.5, false]]) {
    camera.position.set(x, 1.7, z); city.update(0.5, 0.5, controls.position, camera.position, camera, camera.position);
    assert.equal(city.underRainRoof, sheltered, `incorrect rain shelter at ${x}, ${z}`);
  }
});

test('flight stops at the control console, and can pass above the sensor bench', () => {
  const consolePosition = fly([site.x - 2.8, 2.2, site.z - 5], Math.PI, 8, 120);
  assert.ok(consolePosition.z <= site.z - 2.65 - PLAYER_RADIUS + 0.02, `crossed console: ${consolePosition.toArray()}`);
  const aboveBench = fly([site.x - 5.8, 4.4, site.z - 3], Math.PI, 12, 12);
  assert.ok(aboveBench.z > site.z + 3.5, `air above sensor bench blocked: ${aboveBench.toArray()}`);
});

test('door canopy blocks flight when the player is too high to clear it', () => {
  const p = fly([site.x, 3.9, site.z - 14], Math.PI, 8, 120);
  assert.ok(p.z <= site.z - 11.1 - PLAYER_RADIUS + 0.02, `crossed canopy edge: ${p.toArray()}`);
});

test('all nine ceiling lights and crossbeams stop ascent, while unoccupied ceiling gaps stay open', async () => {
  const { createDriftRobotics } = await import('../src/city/drift-robotics.js');
  const model = createDriftRobotics().group;
  model.position.set(site.x, 0, site.z); model.rotation.y = Math.PI; model.updateMatrixWorld(true);
  model.traverse((object) => { if (object.isMesh) for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.side = THREE.DoubleSide; });
  function rise(x, z) {
    controls.clearInput(); controls.state.flySpeed=120; controls.position.set(x,5,z); controls.setVertical(1);
    for (let frame=0; frame<2; frame+=1) controls.update(0.05);
    controls.setVertical(0); return controls.position.y;
  }
  for (const x of [-6.4,0,6.4]) for (const z of [-6,0,6]) {
    const origin = new THREE.Vector3(site.x-x,5,site.z-z);
    const hit = new THREE.Raycaster(origin,new THREE.Vector3(0,1,0),0,3).intersectObject(model,true)[0];
    assert.ok(hit && Math.abs(hit.point.y-6.17)<0.001, `missing actual light at ${x}, ${z}`);
    assert.ok(rise(origin.x,origin.z) <= hit.point.y - 0.2 + 0.002, `crossed light ${x}, ${z}`);
  }
  for (const z of [-6,0,6]) {
    const y=rise(site.x-3.2,site.z-z);
    assert.ok(y>=6.21-0.2-0.002 && y<=6.21-0.2+0.002, `crossed beam at ${z}: ${y}`);
  }
  const gap=rise(site.x-3.2,site.z-3);
  assert.ok(gap>=6.38-0.2-0.002 && gap<=6.38-0.2+0.002, `ceiling gap blocked: ${gap}`);
});

test('the visible entrance frame blocks its narrow edge while the center remains open', () => {
  for (const sign of [-1,1]) {
    const near=fly([site.x+sign*2.125,2.5,site.z-13],Math.PI,6,120);
    assert.ok(sign * (near.x - site.x) < 2.075, `crossed entrance frame without sliding ${sign}: ${near.toArray()}`);
    const open=fly([site.x+sign*1.9,2.5,site.z-13],Math.PI,12,12);
    assert.ok(open.z>site.z-8.5, `doorway narrowed ${sign}: ${open.toArray()}`);
  }
});

test('flight stops at the visible protruding equipment on the back wall', async () => {
  const { createDriftRobotics } = await import('../src/city/drift-robotics.js');
  const model=createDriftRobotics().group; model.position.set(site.x,0,site.z); model.rotation.y=Math.PI; model.updateMatrixWorld(true);
  model.traverse((object) => { if (object.isMesh) for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.side = THREE.DoubleSide; });
  const origin=new THREE.Vector3(site.x+8.8,3.73,site.z+7.5), direction=new THREE.Vector3(0,0,1);
  const hit=new THREE.Raycaster(origin,direction,0,3).intersectObject(model,true)[0];
  assert.ok(hit && Math.abs(hit.point.z-(site.z+8.84))<0.002, `unexpected rear rack hit ${hit?.point.toArray()}`);
  const p=fly(origin.toArray(),Math.PI,2,120);
  assert.ok(p.z <= hit.point.z-PLAYER_RADIUS+0.02, `crossed rack at ${p.toArray()}, hit ${hit.point.toArray()}`);
});

test('all added detail collision boxes match actual instanced model geometry', async () => {
  const { createDriftRobotics }=await import('../src/city/drift-robotics.js'), model=createDriftRobotics();
  model.group.updateMatrixWorld(true);
  const actual=[], matrix=new THREE.Matrix4(), transform=new THREE.Matrix4();
  model.group.traverse((object)=>{
    if(!object.isInstancedMesh) return;
    object.geometry.computeBoundingBox();
    for(let i=0;i<object.count;i+=1){
      object.getMatrixAt(i,matrix); transform.multiplyMatrices(object.matrixWorld,matrix);
      actual.push(object.geometry.boundingBox.clone().applyMatrix4(transform));
    }
  });
  const details=model.layerColliders.slice(7);
  assert.equal(details.length,59);
  for(const b of details){
    const match=actual.some((v)=>Math.abs(v.min.x-b.minX)<1e-5 && Math.abs(v.max.x-b.maxX)<1e-5 && Math.abs(v.min.y-b.minY)<1e-5 && Math.abs(v.max.y-b.maxY)<1e-5 && Math.abs(v.min.z-b.minZ)<1e-5 && Math.abs(v.max.z-b.maxZ)<1e-5);
    assert.ok(match, `detail has no corresponding model box ${JSON.stringify(b)}`);
  }
});

test('DRIFT remains connected to HARBOR and the indoor ROV console still responds', async () => {
  const { HARBOR_STATION }=await import('../src/city/harbor-station.js');
  const { createRoadRouter }=await import('../src/city/road-routing.js');
  const route=createRoadRouter(city).route({x:HARBOR_STATION.entranceX,z:HARBOR_STATION.entranceZ}, {x:site.x,z:site.z-10.2}, 'walk');
  assert.equal(route.ok,true,route.reason);
  controls.position.set(site.x-1,3.2,site.z-2);
  assert.equal(controls.toggleFlight(),true);
  controls.position.set(site.x-1,1.7,site.z-2);
  assert.equal(controls.toggleDrive(),true);
  assert.match(controls.state.driveNotice,/已暂停/);
  assert.equal(controls.toggleDrive(),true);
  assert.match(controls.state.driveNotice,/继续运行/);
  assert.equal(controls.toggleFlight(),true);
});

test('entrance canopy light blocks ascent at its visible lower face', async () => {
  const { createDriftRobotics }=await import('../src/city/drift-robotics.js'), model=createDriftRobotics().group;
  model.position.set(site.x,0,site.z); model.rotation.y=Math.PI; model.updateMatrixWorld(true);
  model.traverse((o)=>{if(o.isMesh) for(const m of Array.isArray(o.material)?o.material:[o.material]) m.side=THREE.DoubleSide;});
  const origin=new THREE.Vector3(site.x,2.5,site.z-10);
  const hit=new THREE.Raycaster(origin,new THREE.Vector3(0,1,0),0,3).intersectObject(model,true)[0];
  assert.ok(hit && Math.abs(hit.point.y-3.915)<0.001);
  controls.clearInput(); controls.position.copy(origin); controls.state.flySpeed=120; controls.setVertical(1);
  for(let i=0;i<2;i+=1) controls.update(0.05);
  controls.setVertical(0);
  assert.ok(controls.position.y<=hit.point.y-0.2+0.002, `crossed canopy lamp at ${controls.position.toArray()}`);
});

test('both planter tops block descent while air beside them stays open', () => {
  for(const localX of [-8.2,8.3]) {
    const x=site.x-localX, z=site.z-6.1;
    const top=descend(x,z,4);
    assert.ok(top.y>=3.5-0.002, `crossed planter top at ${x}: ${top.toArray()}`);
    const side=descend(x+(localX<0?-1.05:1.05),z,4);
    assert.ok(side.y<1.9, `blocked air beside planter at ${x}: ${side.toArray()}`);
  }
});
