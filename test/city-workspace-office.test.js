import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { WORKSPACE_OFFICE, WORKSPACE_NAVIGATION_ROUTES, createWorkspaceOffice } from '../src/city/workspace-office.js';
import { PHARMACY } from '../src/city/pharmacy.js';
import { MARKET_HALL } from '../src/city/market-hall.js';
import { CORE_CENTER } from '../src/city/core-data-center.js';
import { PLUVIA_CENTER } from '../src/city/pluvia-flood-center.js';
import { SWITCH_PAVILION } from '../src/city/switch-rail-pavilion.js';
import { ACCESS_CENTER } from '../src/city/access-center.js';
import { GRID_STATION } from '../src/city/grid-energy-station.js';
import { roadWidth } from '../src/city/districts.js';
import { PLAYER_RADIUS, isWalkable } from '../src/city/navigation.js';
import { createControls } from '../src/city/controls.js';
import { createRoadRouter } from '../src/city/road-routing.js';
import { cityPlaces } from '../src/city/city-places.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop, set: (target, key, value) => (target[key] = value, true),
});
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

function fixture() {
  globalThis.window = new Surface(); window.innerHeight = 800;
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), start = new Surface();
  camera.position.set(WORKSPACE_OFFICE.x - 3, 6, WORKSPACE_OFFICE.z + 18); camera.lookAt(WORKSPACE_OFFICE.x, 1, WORKSPACE_OFFICE.z);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start,
    hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  return { scene, city, camera, controls };
}
function key(type, code) {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function press(code) { key('keydown', code); key('keyup', code); }
function walkTo(controls, x, z) {
  key('keydown', 'KeyW');
  for (let tick = 0; tick < 1000 && Math.hypot(x - controls.position.x, z - controls.position.z) > 0.11; tick += 1) {
    controls.state.yaw = Math.atan2(controls.position.x - x, controls.position.z - z); controls.update(0.02);
  }
  key('keyup', 'KeyW');
  assert.ok(Math.hypot(x - controls.position.x, z - controls.position.z) <= 0.11, `walking to ${x},${z} blocked at ${controls.position.toArray()}`);
}
const local = (x, z) => [WORKSPACE_OFFICE.x - x, WORKSPACE_OFFICE.z - z];
const fixed = (city, x, z) => city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));

test('workspace entrance, shared aisle and seating are accessible', () => {
  const {city, controls} = fixture();
  const place = cityPlaces(city).find(([name]) => name === '滨海·MESH 共享办公入口'); assert.ok(place);
  assert.equal(controls.travelTo(...place.slice(1,3)), true);
  const record = city.buildings.find((item) => item.type === 'workspaceOffice');
  assert.deepEqual([record.x,record.z,record.rotation,record.scaleX,record.scaleY,record.scaleZ], [157.5,787.5,Math.PI,1,1,1]);
  for (const point of [[0,-7.8],[0,-4],[0,0],[0,4],[0,7],[-2.5,7],[-2.5,0],[0,-7.8]]) walkTo(controls,...local(...point));
  assert.equal(isWalkable(...local(-4.5,0.5),fixed(city,...local(-4.5,0.5)),city.limit),false,'workstation does not block walking');
});

test('workspace links to neighbors via marked crossings in both directions', () => {
  const {scene,city,controls} = fixture(), router=createRoadRouter(city), marks=[], matrix=new THREE.Matrix4();
  scene.traverse((mesh) => {
    if (!mesh.isInstancedMesh || !mesh.userData.spatialChunk || mesh.geometry.type !== 'PlaneGeometry' || mesh.material.color.getHex() !== 0xd3ded9) return;
    for (let i=0;i<mesh.count;i+=1) { mesh.getMatrixAt(i,matrix); const e=matrix.elements; marks.push({x:e[12],z:e[14],w:Math.abs(e[0]),d:Math.abs(e[10])}); }
  });
  assert.ok(marks.some(({x,z,w,d}) => Math.abs(x-143.5)<0.01 && Math.abs(z-810)<8 && Math.abs(w-2.2)<0.01 && Math.abs(d-0.8)<0.01));
  const inspect=(path)=>{
    for(let i=1;i<path.length;i+=1){const a=path[i-1],b=path[i],steps=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/0.1);
      for(let j=0;j<=steps && steps;j+=1){const x=THREE.MathUtils.lerp(a.x,b.x,j/steps),z=THREE.MathUtils.lerp(a.z,b.z,j/steps);
        assert.ok(isWalkable(x,z,fixed(city,x,z),city.limit),`blocked ${x},${z}`);
        for(const road of [90,135,180]) if(Math.abs(x-road)<=roadWidth(road)/2+PLAYER_RADIUS) assert.ok(Math.min(Math.abs(z-801.5),Math.abs(z-818.5))+PLAYER_RADIUS<=1.1+1e-6,`outside x=${road} crossing ${x},${z}`);
        if(Math.abs(z-810)<=roadWidth(810)/2+PLAYER_RADIUS) assert.ok(Math.min(...[95.5,143.5,185.5].map(crossing=>Math.abs(x-crossing)))+PLAYER_RADIUS<=1.1+1e-6,`outside z=810 crossing ${x},${z}`);
      }
    }
  };
  WORKSPACE_NAVIGATION_ROUTES.forEach(inspect);
  const office={x:WORKSPACE_OFFICE.entranceX,z:WORKSPACE_OFFICE.entranceZ};
  for(const other of [CORE_CENTER,PHARMACY,MARKET_HALL]) {
    const dest={x:other.entranceX,z:other.entranceZ};
    for(const [a,b] of [[office,dest],[dest,office]]) {
      const route=router.route(a,b,'walk'); assert.equal(route.ok,true,route.reason); inspect(route.path);
      assert.equal(controls.travelTo(a.x,a.z),true); for(const point of route.path) walkTo(controls,point.x,point.z);
    }
  }
});

test('workspace roofs obstruct flying and entrance remains open', () => {
  const {city,controls} = fixture();
  assert.equal(controls.travelTo(WORKSPACE_OFFICE.entranceX,WORKSPACE_OFFICE.entranceZ),true);
  assert.equal(controls.toggleFlight(),true);
  controls.position.set(WORKSPACE_OFFICE.x, 30, WORKSPACE_OFFICE.z); controls.setVertical(-1); controls.state.flySpeed=60;
  for(let i=0;i<10;i+=1) controls.update(0.05); controls.setVertical(0);
  assert.ok(controls.position.y>22.25, `passed through upper roof at ${controls.position.y}`);
  const under = city.nearbyLayerObstacles(WORKSPACE_OFFICE.entranceX,WORKSPACE_OFFICE.entranceZ,3.4,3.62);
  assert.ok(under.some((box) => box.minY <= 3.4 && box.maxY >= 3.62), 'missing canopy collision');
});

test('workspace visible geometry is covered by walk and flight collision volumes', () => {
  const model = createWorkspaceOffice(), instance = new THREE.Matrix4(), matrix = new THREE.Matrix4();
  const vertices = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], center = new THREE.Vector3();
  model.group.updateMatrixWorld(true);
  const boxes = model.colliders.map((box) => ({ ...box, minY: 0, maxY: box.flightMaxY })).concat(model.layerColliders);
  const contains = (box,p) => p.x >= box.minX-0.0001 && p.x <= box.maxX+0.0001 && p.z >= box.minZ-0.0001 && p.z <= box.maxZ+0.0001 && p.y >= box.minY-0.0001 && p.y <= box.maxY+0.0001;
  model.group.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const positions=mesh.geometry.getAttribute('position'), indices=mesh.geometry.index, count=indices ? indices.count : positions.count;
    for(let n=0;n<(mesh.isInstancedMesh ? mesh.count : 1);n+=1) {
      if(mesh.isInstancedMesh) mesh.getMatrixAt(n,instance); else instance.identity(); matrix.multiplyMatrices(mesh.matrixWorld,instance);
      for(let i=0;i<count;i+=3) {
        for(let j=0;j<3;j+=1) vertices[j].fromBufferAttribute(positions,indices ? indices.getX(i+j) : i+j).applyMatrix4(matrix);
        center.copy(vertices[0]).add(vertices[1]).add(vertices[2]).multiplyScalar(1/3);
        for(const point of [...vertices,center]) if(point.y>0.05) assert.ok(boxes.some((box)=>contains(box,point)), `${mesh.name} has no collision at ${point.toArray()}`);
      }
    }
  });
});

test('workstation furnishings and lighting are supported by real model geometry', () => {
  const model = createWorkspaceOffice(), instance = new THREE.Matrix4(), matrix = new THREE.Matrix4(), boxes = [];
  model.group.updateMatrixWorld(true);
  model.group.traverse((mesh) => {
    if (!mesh.isInstancedMesh || mesh.geometry.type !== 'BoxGeometry') return;
    mesh.geometry.computeBoundingBox();
    for(let i=0;i<mesh.count;i+=1) {
      mesh.getMatrixAt(i,instance); matrix.multiplyMatrices(mesh.matrixWorld,instance);
      boxes.push(mesh.geometry.boundingBox.clone().applyMatrix4(matrix));
    }
  });
  const close=(a,b)=>Math.abs(a-b)<0.0001;
  const find=(x,y,z,w,h,d)=>boxes.find(b=>close((b.min.x+b.max.x)/2,x)&&close((b.min.y+b.max.y)/2,y)&&close((b.min.z+b.max.z)/2,z)&&close(b.max.x-b.min.x,w)&&close(b.max.y-b.min.y,h)&&close(b.max.z-b.min.z,d));
  const roof=find(0,4.975,0,18.6,0.25,18.4); assert.ok(roof);
  for(const [x,z] of [[-4.5,0.5],[4.5,0.5],[-4.5,5.3],[4.5,5.3]]) {
    const desk=find(x,0.76,z,2.4,0.1,1.2), monitor=find(x,1.12,z,0.85,0.52,0.1), stand=find(x,0.88,z,0.12,0.14,0.12), keyboard=find(x,0.825,z-0.35,0.62,0.03,0.22);
    assert.ok(desk && monitor && stand && keyboard, 'a workstation part is missing');
    assert.ok(close(stand.min.y,desk.max.y) && close(keyboard.min.y,desk.max.y) && monitor.min.y <= stand.max.y, 'desk equipment lacks support');
    const folder=find(x+0.75,0.825,z+0.3,0.52,0.03,0.34), page=find(x+0.75,0.845,z+0.3,0.42,0.01,0.25);
    const lampBase=find(x-0.93,0.84,z+0.3,0.2,0.06,0.2), lampStem=find(x-0.93,1.07,z+0.3,0.04,0.4,0.04), lampHead=find(x-0.77,1.3,z+0.3,0.36,0.06,0.16);
    assert.ok(folder && page && lampBase && lampStem && lampHead, 'desk documents or lamp missing');
    assert.ok(close(folder.min.y,desk.max.y) && close(page.min.y,folder.max.y) && close(lampBase.min.y,desk.max.y) && close(lampStem.min.y,lampBase.max.y) && close(lampHead.min.y,lampStem.max.y), 'desk documents or lamp lack support');
    for(const dx of [-1.05,1.05]) for(const dz of [-0.45,0.45]) {
      const leg=find(x+dx,0.355,z+dz,0.08,0.71,0.08); assert.ok(leg && close(leg.max.y,desk.min.y) && close(leg.min.y,0), 'desk leg is disconnected');
    }
    const chair=find(x,0.46,z-1.18,0.65,0.1,0.65), back=find(x,0.88,z-1.46,0.65,0.78,0.1);
    assert.ok(chair && back && back.min.y <= chair.max.y, 'chair back is disconnected');
  }
  for(const x of [-6,-2,2,6]) for(const z of [-5,0,5]) {
    const lamp=find(x,4.83,z,1.3,0.04,0.12); assert.ok(lamp && close(lamp.max.y,roof.min.y), 'ceiling light is unsupported');
  }
});
test('the third-person flight camera stays inside the front glass', () => {
  const { controls, camera } = fixture();
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(WORKSPACE_OFFICE.x + 5.55, 1.7, WORKSPACE_OFFICE.z + 7.5);
  controls.state.view = 'third'; controls.state.yaw = 0; controls.state.pitch = 0; controls.state.followDistance = 6.5;
  for (let i = 0; i < 20; i += 1) controls.update(0.05);
  const start = new THREE.Vector3(controls.position.x, 1.3, controls.position.z);
  const delta = camera.position.clone().sub(start), distance = delta.length();
  for (const side of [-1, 1]) {
    const x = WORKSPACE_OFFICE.x + side * 5.55;
    const box = new THREE.Box3(new THREE.Vector3(x - 3.45, 0.25, WORKSPACE_OFFICE.z + 9.01), new THREE.Vector3(x + 3.45, 4.65, WORKSPACE_OFFICE.z + 9.09));
    const hit = new THREE.Ray(start, delta.clone().normalize()).intersectBox(box, new THREE.Vector3());
    assert.ok(!hit || start.distanceTo(hit) >= distance - 0.01, `camera crossed glass: ${camera.position.toArray()}`);
  }
});

test('the third-person flying camera does not cross a workstation screen', () => {
  const { controls, camera } = fixture();
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(WORKSPACE_OFFICE.x + 4.5, 1.7, WORKSPACE_OFFICE.z - 2);
  controls.state.view = 'third'; controls.state.yaw = 0; controls.state.pitch = 0; controls.state.followDistance = 6.5;
  for (let i = 0; i < 20; i += 1) controls.update(0.05);
  const start = new THREE.Vector3(controls.position.x, 1.3, controls.position.z);
  const delta = camera.position.clone().sub(start), distance = delta.length();
  const box = new THREE.Box3(new THREE.Vector3(WORKSPACE_OFFICE.x + 4.075, 0.86, WORKSPACE_OFFICE.z - 0.55), new THREE.Vector3(WORKSPACE_OFFICE.x + 4.925, 1.38, WORKSPACE_OFFICE.z - 0.45));
  const hit = new THREE.Ray(start, delta.clone().normalize()).intersectBox(box, new THREE.Vector3());
  assert.ok(!hit || start.distanceTo(hit) >= distance - 0.01, `camera crossed screen: ${camera.position.toArray()}`);
});

test('the entrance sign is supported by a mounted backing', () => {
  const model = createWorkspaceOffice(), instance = new THREE.Matrix4(), matrix = new THREE.Matrix4(), boxes = [];
  model.group.updateMatrixWorld(true);
  model.group.traverse((mesh) => {
    if (!mesh.isInstancedMesh || mesh.geometry.type !== 'BoxGeometry') return;
    mesh.geometry.computeBoundingBox();
    for (let i = 0; i < mesh.count; i += 1) {
      mesh.getMatrixAt(i, instance); matrix.multiplyMatrices(mesh.matrixWorld, instance);
      boxes.push(mesh.geometry.boundingBox.clone().applyMatrix4(matrix));
    }
  });
  const close = (a,b) => Math.abs(a-b) < 0.0001;
  const size = (box,w,h,d) => close(box.max.x-box.min.x,w) && close(box.max.y-box.min.y,h) && close(box.max.z-box.min.z,d);
  const backing = boxes.find((box) => size(box,8.2,0.65,0.12));
  const lintel = boxes.find((box) => size(box,4.1,1.4,0.2));
  const sign = model.group.getObjectByName('workspace entrance sign');
  assert.ok(backing && lintel && sign, 'missing entrance sign, mounting plate or lintel');
  assert.ok(Math.abs(sign.position.z-backing.min.z) <= 0.006, 'sign separates from mounting plate');
  assert.ok(backing.min.z < lintel.min.z && backing.max.z > lintel.min.z, 'mounting plate does not meet the lintel');
  assert.ok(model.layerColliders.some((box) => box.minX <= backing.min.x + 0.0001 && box.maxX >= backing.max.x - 0.0001 && box.minZ <= backing.min.z + 0.0001 && box.maxZ >= backing.max.z - 0.0001 && box.minY <= backing.min.y + 0.0001 && box.maxY >= backing.max.y - 0.0001), 'mounting plate lacks collision');
});
