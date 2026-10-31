import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PHARMACY, PHARMACY_NAVIGATION_ROUTES, createPharmacy } from '../src/city/pharmacy.js';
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
  camera.position.set(PHARMACY.x - 3, 6, PHARMACY.z + 18); camera.lookAt(PHARMACY.x, 1, PHARMACY.z);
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
const local = (x, z) => [PHARMACY.x - x, PHARMACY.z - z];
const fixed = (city, x, z) => city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));

test('VITA entrance, central aisle and display aisles remain walkable', () => {
  const {city, controls} = fixture();
  const place = cityPlaces(city).find(([name]) => name === '滨海·VITA 社区药房入口'); assert.ok(place);
  assert.equal(controls.travelTo(...place.slice(1,3)), true);
  const record = city.buildings.find((item) => item.type === 'pharmacy');
  assert.deepEqual([record.x,record.z,record.rotation,record.scaleX,record.scaleY,record.scaleZ], [112.5,787.5,Math.PI,1,1,1]);
  for (const point of [[0,-7.8],[0,-3],[0,2],[0,5],[-2.4,5],[-2.4,-3],[0,-7.8]]) walkTo(controls,...local(...point));
  assert.equal(isWalkable(...local(-4.2,-1.2),fixed(city,...local(-4.2,-1.2)),city.limit),false,'shelf does not block walking');
});

test('VITA and GRID connect both ways across the marked crossing', () => {
  const {scene,city,controls} = fixture(), router=createRoadRouter(city), marks=[], matrix=new THREE.Matrix4();
  scene.traverse((mesh) => {
    if (!mesh.isInstancedMesh || !mesh.userData.spatialChunk || mesh.geometry.type !== 'PlaneGeometry' || mesh.material.color.getHex() !== 0xd3ded9) return;
    for (let i=0;i<mesh.count;i+=1) { mesh.getMatrixAt(i,matrix); const e=matrix.elements; marks.push({x:e[12],z:e[14],w:Math.abs(e[0]),d:Math.abs(e[10])}); }
  });
  assert.ok(marks.some(({x,z,w,d}) => Math.abs(x-95.5)<0.01 && Math.abs(z-810)<8 && Math.abs(w-2.2)<0.01 && Math.abs(d-0.8)<0.01));
  const inspect=(path)=>{
    let crossed=false;
    for(let i=1;i<path.length;i+=1){const a=path[i-1],b=path[i],steps=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/0.1);
      for(let j=0;j<=steps && steps;j+=1){const x=THREE.MathUtils.lerp(a.x,b.x,j/steps),z=THREE.MathUtils.lerp(a.z,b.z,j/steps);
        assert.ok(isWalkable(x,z,fixed(city,x,z),city.limit),`blocked ${x},${z}`);
        if(Math.abs(z-810)<=roadWidth(810)/2+PLAYER_RADIUS){ crossed=true; assert.ok(Math.abs(x-95.5)+PLAYER_RADIUS<=1.1+1e-6,`off marking ${x},${z}`); }
      }
    }
    assert.ok(crossed);
  };
  PHARMACY_NAVIGATION_ROUTES.forEach(inspect);
  const start={x:PHARMACY.entranceX,z:PHARMACY.entranceZ}, end={x:GRID_STATION.entranceX,z:GRID_STATION.entranceZ};
  for(const [a,b] of [[start,end],[end,start]]){const route=router.route(a,b,'walk'); assert.equal(route.ok,true,route.reason); inspect(route.path); assert.equal(controls.travelTo(a.x,a.z),true); for(const point of route.path) walkTo(controls,point.x,point.z);}
});

test('VITA to PLUVIA uses marked crossings in both directions', () => {
  const {city,controls} = fixture(), router=createRoadRouter(city);
  const a={x:PHARMACY.entranceX,z:PHARMACY.entranceZ}, b={x:PLUVIA_CENTER.entranceX,z:PLUVIA_CENTER.entranceZ};
  for(const [start,end] of [[a,b],[b,a]]) {
    const route=router.route(start,end,'walk'); assert.equal(route.ok,true,route.reason);
    for(let i=1;i<route.path.length;i+=1) {
      const p=route.path[i-1],q=route.path[i],steps=Math.ceil(Math.hypot(q.x-p.x,q.z-p.z)/0.1);
      for(let j=0;j<=steps && steps;j+=1) {
        const x=THREE.MathUtils.lerp(p.x,q.x,j/steps),z=THREE.MathUtils.lerp(p.z,q.z,j/steps);
        assert.ok(isWalkable(x,z,fixed(city,x,z),city.limit),`blocked ${x},${z}`);
        if(Math.abs(x-90)<=roadWidth(90)/2+PLAYER_RADIUS) assert.ok(Math.min(Math.abs(z-801.5),Math.abs(z-818.5))+PLAYER_RADIUS<=1.1+1e-6,`outside x=90 crossing ${x},${z}`);
        if(Math.abs(z-810)<=roadWidth(810)/2+PLAYER_RADIUS) assert.ok(Math.min(Math.abs(x-50.5),Math.abs(x-95.5))+PLAYER_RADIUS<=1.1+1e-6,`outside z=810 crossing ${x},${z}`);
      }
    }
    assert.equal(controls.travelTo(start.x,start.z),true); for(const point of route.path) walkTo(controls,point.x,point.z);
  }
});

test('VITA roof and canopy obstruct flying while the entry remains open', () => {
  const {city,controls} = fixture();
  assert.equal(controls.travelTo(PHARMACY.entranceX,PHARMACY.entranceZ),true);
  assert.equal(controls.toggleFlight(),true);
  controls.position.set(PHARMACY.x, 15, PHARMACY.z); controls.setVertical(-1); controls.state.flySpeed=60;
  for(let i=0;i<10;i+=1) controls.update(0.05); controls.setVertical(0);
  assert.ok(controls.position.y>10.4, `passed through upper roof at ${controls.position.y}`);
  const under = city.nearbyLayerObstacles(PHARMACY.entranceX,PHARMACY.entranceZ,3.4,3.62);
  assert.ok(under.some((box) => box.minY <= 3.4 && box.maxY >= 3.62), 'missing canopy collision');
});

test('VITA to ACCESS remains walkable after adding the street guide signs', () => {
  const {city,controls} = fixture(), router=createRoadRouter(city);
  const a={x:PHARMACY.entranceX,z:PHARMACY.entranceZ}, b={x:ACCESS_CENTER.entranceX,z:ACCESS_CENTER.entranceZ};
  for(const [start,end] of [[a,b],[b,a]]) {
    const route=router.route(start,end,'walk'); assert.equal(route.ok,true,route.reason);
    for(let i=1;i<route.path.length;i+=1) {
      const p=route.path[i-1],q=route.path[i],steps=Math.ceil(Math.hypot(q.x-p.x,q.z-p.z)/0.1);
      for(let j=0;j<=steps && steps;j+=1) {
        const x=THREE.MathUtils.lerp(p.x,q.x,j/steps),z=THREE.MathUtils.lerp(p.z,q.z,j/steps);
        assert.ok(isWalkable(x,z,fixed(city,x,z),city.limit),`blocked ${x},${z}`);
        for(const road of [45,90]) if(Math.abs(x-road)<=roadWidth(road)/2+PLAYER_RADIUS) assert.ok(Math.min(Math.abs(z-801.5),Math.abs(z-818.5))+PLAYER_RADIUS<=1.1+1e-6,`outside x=${road} crossing ${x},${z}`);
        if(Math.abs(z-810)<=roadWidth(810)/2+PLAYER_RADIUS) assert.ok(Math.min(Math.abs(x-50.5),Math.abs(x-95.5))+PLAYER_RADIUS<=1.1+1e-6,`outside z=810 crossing ${x},${z}`);
      }
    }
    assert.equal(controls.travelTo(start.x,start.z),true); for(const point of route.path) walkTo(controls,point.x,point.z);
  }
});

test('VITA visible geometry is covered by walk and flight collision volumes', () => {
  const model = createPharmacy(), instance = new THREE.Matrix4(), matrix = new THREE.Matrix4();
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

test('third person camera remains inside VITA when glass is behind the player', () => {
  const {controls, camera} = fixture();
  controls.position.set(PHARMACY.x - 5.55, 1.7, PHARMACY.z + 7.5);
  controls.state.view = 'third'; controls.state.yaw = 0; controls.state.pitch = 0;
  controls.state.followDistance = 6.5;
  for (let i=0; i<20; i+=1) controls.update(0.05);
  assert.ok(camera.position.z < PHARMACY.z + 9.05, `camera passed front glass at ${camera.position.toArray()}`);
});

test('third person camera does not pass through the counter screen', () => {
  const {controls, camera} = fixture();
  controls.position.set(PHARMACY.x + 1.2, 1.7, PHARMACY.z - 5.2);
  controls.state.view = 'third'; controls.state.yaw = Math.PI; controls.state.pitch = 0;
  controls.state.followDistance = 6.5;
  for (let i=0; i<20; i+=1) controls.update(0.05);
  const plane = PHARMACY.z - 6.7;
  if (camera.position.z < plane) {
    const t = (plane - controls.position.z) / (camera.position.z - controls.position.z);
    const x = controls.position.x + (camera.position.x - controls.position.x) * t;
    const y = 1.3 + (camera.position.y - 1.3) * t;
    assert.ok(x < PHARMACY.x + 1.2 - 0.325 || x > PHARMACY.x + 1.2 + 0.325 || y < 1.17 || y > 1.47,
      `camera crossed counter screen at ${x},${y},${plane}`);
  }
});

test('third person flight camera stays behind VITA entrance lintel', () => {
  const {controls, camera} = fixture();
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(PHARMACY.x, 4.1, PHARMACY.z + 7.5);
  controls.state.view = 'third'; controls.state.yaw = 0; controls.state.pitch = 0;
  controls.state.followDistance = 6.5;
  for (let i=0; i<20; i+=1) controls.update(0.05);
  assert.ok(camera.position.z < PHARMACY.z + 9.08, `camera passed lintel at ${camera.position.toArray()}`);
});
