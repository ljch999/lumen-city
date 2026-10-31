import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MARKET_HALL, MARKET_HALL_NAVIGATION_ROUTES, createMarketHall } from '../src/city/market-hall.js';
import { PHARMACY } from '../src/city/pharmacy.js';
import { RELAY_CENTER } from '../src/city/relay-center.js';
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
  camera.position.set(MARKET_HALL.x - 3, 6, MARKET_HALL.z + 18); camera.lookAt(MARKET_HALL.x, 1, MARKET_HALL.z);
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
const local = (x, z) => [MARKET_HALL.x - x, MARKET_HALL.z - z];
const fixed = (city, x, z) => city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));

test('COMMONS entrance and both market stalls are reachable on foot', () => {
  const {city, controls} = fixture();
  const place = cityPlaces(city).find(([name]) => name === '滨海·COMMONS 社区商廊入口'); assert.ok(place);
  assert.equal(controls.travelTo(...place.slice(1,3)),true);
  const record=city.buildings.find((item)=>item.type==='marketHall');
  assert.deepEqual([record.x,record.z,record.rotation,record.scaleX,record.scaleY,record.scaleZ],[202.5,787.5,Math.PI,1,1,1]);
  for(const point of [[0,-7.8],[0,-2],[0,0],[-4.5,0],[0,0],[4.5,0],[0,0],[0,-7.8]]) walkTo(controls,...local(...point));
  assert.equal(isWalkable(...local(-7,2.4),fixed(city,...local(-7,2.4)),city.limit),false,'counter does not block walking');
});

test('COMMONS connects RELAY and VITA using marked crossings in both directions', () => {
  const {scene,city,controls} = fixture(), router=createRoadRouter(city), matrix=new THREE.Matrix4(), marks=[];
  scene.traverse((mesh) => {
    if (!mesh.isInstancedMesh || !mesh.userData.spatialChunk || mesh.geometry.type !== 'PlaneGeometry' || mesh.material.color.getHex() !== 0xd3ded9) return;
    for (let i=0;i<mesh.count;i+=1) { mesh.getMatrixAt(i,matrix); const e=matrix.elements; marks.push({x:e[12],z:e[14],w:Math.abs(e[0]),d:Math.abs(e[10])}); }
  });
  assert.ok(marks.some(({x,z,w,d}) => Math.abs(x-185.5)<0.01 && Math.abs(z-810)<8 && Math.abs(w-2.2)<0.01 && Math.abs(d-0.8)<0.01), 'missing crossing markings');
  const start={x:MARKET_HALL.entranceX,z:MARKET_HALL.entranceZ};
  for(const destination of [RELAY_CENTER,PHARMACY]) {
    const end={x:destination.entranceX,z:destination.entranceZ};
    for(const [a,b] of [[start,end],[end,start]]) {
      const route=router.route(a,b,'walk'); assert.equal(route.ok,true,route.reason);
      for(let i=1;i<route.path.length;i+=1) {
        const p=route.path[i-1],q=route.path[i],steps=Math.ceil(Math.hypot(q.x-p.x,q.z-p.z)/0.1);
        for(let j=0;j<=steps && steps;j+=1) {
          const x=THREE.MathUtils.lerp(p.x,q.x,j/steps),z=THREE.MathUtils.lerp(p.z,q.z,j/steps);
          assert.ok(isWalkable(x,z,fixed(city,x,z),city.limit),`blocked ${x},${z}`);
          for(const road of [90,135,180]) if(Math.abs(x-road)<=roadWidth(road)/2+PLAYER_RADIUS) assert.ok(Math.min(Math.abs(z-801.5),Math.abs(z-818.5))+PLAYER_RADIUS<=1.1+1e-6,`outside x=${road} crossing ${x},${z}`);
          if(Math.abs(z-810)<=roadWidth(810)/2+PLAYER_RADIUS) assert.ok(Math.min(Math.abs(x-95.5),Math.abs(x-140.5),Math.abs(x-185.5))+PLAYER_RADIUS<=1.1+1e-6,`outside z=810 crossing ${x},${z}`);
        }
      }
      assert.equal(controls.travelTo(a.x,a.z),true); for(const point of route.path) walkTo(controls,point.x,point.z);
    }
  }
});

test('COMMONS canopy and roof block flying while central doorway stays open', () => {
  const {city,controls} = fixture();
  assert.equal(controls.travelTo(MARKET_HALL.entranceX,MARKET_HALL.entranceZ),true);
  assert.equal(controls.toggleFlight(),true);
  controls.position.set(MARKET_HALL.x+5,12,MARKET_HALL.z); controls.setVertical(-1); controls.state.flySpeed=60;
  for(let i=0;i<10;i+=1) controls.update(0.05); controls.setVertical(0);
  assert.ok(controls.position.y>4.85,`passed through roof at ${controls.position.y}`);
  const canopy=city.nearbyLayerObstacles(MARKET_HALL.entranceX,MARKET_HALL.entranceZ,3.5,3.7);
  assert.ok(canopy.some((box)=>box.minY<=3.5&&box.maxY>=3.7));
});

test('COMMONS visible mesh surfaces have matching walking or layered collision', () => {
  const model=createMarketHall(), instance=new THREE.Matrix4(), matrix=new THREE.Matrix4();
  const vertices=[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()], center=new THREE.Vector3();
  model.group.updateMatrixWorld(true);
  const boxes=model.colliders.map((box)=>({...box,minY:0,maxY:box.flightMaxY})).concat(model.layerColliders);
  const contains=(box,p)=>p.x>=box.minX-0.0001&&p.x<=box.maxX+0.0001&&p.z>=box.minZ-0.0001&&p.z<=box.maxZ+0.0001&&p.y>=box.minY-0.0001&&p.y<=box.maxY+0.0001;
  model.group.traverse((mesh)=>{
    if(!mesh.isMesh) return;
    const positions=mesh.geometry.getAttribute('position'),indices=mesh.geometry.index,count=indices?indices.count:positions.count;
    for(let n=0;n<(mesh.isInstancedMesh?mesh.count:1);n+=1) {
      if(mesh.isInstancedMesh) mesh.getMatrixAt(n,instance); else instance.identity(); matrix.multiplyMatrices(mesh.matrixWorld,instance);
      for(let i=0;i<count;i+=3) {
        for(let j=0;j<3;j+=1) vertices[j].fromBufferAttribute(positions,indices?indices.getX(i+j):i+j).applyMatrix4(matrix);
        center.copy(vertices[0]).add(vertices[1]).add(vertices[2]).multiplyScalar(1/3);
        for(const point of [...vertices,center]) if(point.y>0.05) assert.ok(boxes.some((box)=>contains(box,point)),`${mesh.name} has no collision at ${point.toArray()}`);
      }
    }
  });
});

test('each COMMONS ceiling lamp is suspended from its roof without closing the gap', () => {
  const model=createMarketHall(), instance=new THREE.Matrix4(), matrix=new THREE.Matrix4(), boxes=[];
  model.group.updateMatrixWorld(true);
  model.group.traverse((mesh)=>{
    if(!mesh.isMesh || !mesh.isInstancedMesh) return;
    mesh.geometry.computeBoundingBox();
    for(let i=0;i<mesh.count;i+=1) {
      mesh.getMatrixAt(i,instance); matrix.multiplyMatrices(mesh.matrixWorld,instance);
      boxes.push(mesh.geometry.boundingBox.clone().applyMatrix4(matrix));
    }
  });
  const close=(a,b)=>Math.abs(a-b)<0.0001;
  const match=(box,x,z,w,h,d)=>close((box.min.x+box.max.x)/2,x)&&close((box.min.z+box.max.z)/2,z)&&close(box.max.x-box.min.x,w)&&close(box.max.y-box.min.y,h)&&close(box.max.z-box.min.z,d);
  const roof=boxes.find((box)=>match(box,0,0,2.8,0.2,18.6)); assert.ok(roof,'missing raised roof');
  for(const z of [-5,-1,3,7]) {
    const light=boxes.find((box)=>match(box,0,z,2,0.06,0.12)); assert.ok(light,`missing light at ${z}`);
    for(const x of [-0.8,0.8]) {
      const rod=boxes.find((box)=>match(box,x,z,0.04,0.93,0.04)); assert.ok(rod,`missing suspension at ${x},${z}`);
      assert.ok(close(rod.min.y,light.max.y)&&close(rod.max.y,roof.min.y),'suspension does not touch light and roof');
      assert.ok(model.layerColliders.some((box)=>box.minX<=x&&box.maxX>=x&&box.minZ<=z&&box.maxZ>=z&&box.minY<=rod.min.y+0.0001&&box.maxY>=rod.max.y-0.0001),'suspension lacks collision');
    }
    assert.ok(!model.layerColliders.some((box)=>box.minX<0&&box.maxX>0&&box.minZ<z&&box.maxZ>z&&box.minY<5&&box.maxY>5),'space between suspensions is blocked');
  }
});

test('COMMONS third-person walking camera stays inside the front glazing', () => {
  const {controls,camera} = fixture();
  controls.position.set(MARKET_HALL.x + 7, 1.7, MARKET_HALL.z + 7.5);
  controls.state.view = 'third'; controls.state.yaw = 0; controls.state.pitch = 0; controls.state.followDistance = 6.5;
  for (let i = 0; i < 20; i += 1) controls.update(0.05);
  assert.ok(camera.position.z < MARKET_HALL.z + 9.05, `camera passed front glass ${camera.position.toArray()}`);
});

test('COMMONS third-person flight camera stays inside the entrance beam', () => {
  const {controls,camera} = fixture();
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(MARKET_HALL.x, 4.1, MARKET_HALL.z + 7.5);
  controls.state.view = 'third'; controls.state.yaw = 0; controls.state.pitch = 0; controls.state.followDistance = 6.5;
  for (let i = 0; i < 20; i += 1) controls.update(0.05);
  assert.ok(camera.position.z < MARKET_HALL.z + 9.05, `camera passed entrance beam ${camera.position.toArray()}`);
});

test('world-space suspension collisions follow the rotated building and preserve the space between rods', () => {
  const {city}=fixture();
  for (const localZ of [-5,-1,3,7]) {
    const z = MARKET_HALL.z - localZ;
    const layers=city.nearbyLayerObstacles(MARKET_HALL.x,z,4.9,5.1);
    const contains=(box,x)=>box.minX<=x&&box.maxX>=x&&box.minZ<=z&&box.maxZ>=z&&box.minY<=5&&box.maxY>=5;
    for (const localX of [-0.8,0.8]) assert.ok(layers.some((box)=>contains(box,MARKET_HALL.x-localX)),`missing rod at ${localX},${localZ}`);
    assert.ok(!layers.some((box)=>contains(box,MARKET_HALL.x)),`gap obstructed at ${localZ}`);
  }
});

