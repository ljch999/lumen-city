import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { preloadTestAvatar } from './character-fixture.js';
import { createBuilding } from '../src/city/buildings.js';
import { createBuildingProxy } from '../src/city/building-proxies.js';
import { createControls } from '../src/city/controls.js';
import { cityPlaces } from '../src/city/city-places.js';
import { isWalkable, PLAYER_RADIUS } from '../src/city/navigation.js';
import { COASTAL_PARK_HOTEL as site } from '../src/city/coastal-park-hotel.js';
import { createRoadRouter } from '../src/city/road-routing.js';
import { NORTHLINE_OFFICE } from '../src/city/northline-office.js';
import { HOVER_DELIVERY } from '../src/city/hover-delivery.js';
import { roadWidth } from '../src/city/districts.js';

await preloadTestAvatar();
const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, { get: (target, key) => key in target ? target[key] : noop, set: (target, key, value) => (target[key] = value, true) });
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
  camera.position.set(site.x, 1.7, site.entranceZ);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  return { scene, city, controls, camera };
}
function key(type, code) { const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event); }
function walkTo(controls, x, z) {
  key('keydown', 'KeyW');
  for (let tick = 0; tick < 1000 && Math.hypot(x - controls.position.x, z - controls.position.z) > 0.11; tick += 1) {
    controls.state.yaw = Math.atan2(controls.position.x - x, controls.position.z - z); controls.update(0.02);
  }
  key('keyup', 'KeyW');
  assert.ok(Math.hypot(x - controls.position.x, z - controls.position.z) <= 0.11, `blocked at ${controls.position.toArray()}`);
}

test('coastal hotel preserves the original public lobby and allows approach to its travel display', () => {
  const { city, controls } = fixture();
  const record = city.buildings.find((item) => item.x === site.x && item.z === site.z);
  assert.deepEqual([record.type, record.rotation, record.scaleX, record.scaleY, record.scaleZ], ['hotelParkCoastal', Math.PI, 1, 1, 1]);
  assert.ok(cityPlaces(city).some(([name, x, z]) => name.includes('PARK HOTEL 酒店入口') && x === site.entranceX && z === site.entranceZ));
  assert.equal(controls.travelTo(site.entranceX, site.entranceZ), true);
  walkTo(controls, site.x, site.z - 5);
  walkTo(controls, site.x + 7.8, site.z - 1.6);
  walkTo(controls, site.x, site.z - 5);
  walkTo(controls, site.entranceX, site.entranceZ);
  assert.equal(isWalkable(site.x + 9.25, site.z - 1.6, city.nearbyObstacles(site.x + 9.25, site.z - 1.6), city.limit), false);
});

test('coastal hotel keeps the ordinary park hotel silhouette and planted ledges at distance', () => {
  const shape = { width: 22, depth: 22, height: 44.25 };
  const original = createBuildingProxy({ ...shape, type: 'hotelPark' });
  const coastal = createBuildingProxy({ ...shape, type: 'hotelParkCoastal' });
  assert.deepEqual(coastal, original);
  assert.ok(coastal.some((part) => part.palette === 'foliage'), 'distant planted ledges are missing');
});

test('travel guide display is supported and has matching physical collision', () => {
  const original = createBuilding('hotelPark'), model = createBuilding('hotelParkCoastal');
  assert.equal(original.group.getObjectByName('coastal hotel travel display'), undefined);
  model.group.updateMatrixWorld(true);
  const display = model.group.getObjectByName('coastal hotel travel display'); assert.ok(display);
  const bounds = new THREE.Box3().setFromObject(display);
  assert.ok(Math.abs(bounds.min.y) < 1e-6, 'display is not standing on the floor');
  const coll = model.colliders.find((box) => box.minX === -9.86); assert.ok(coll);
  display.traverse((object) => {
    if (!object.isMesh || !object.geometry.getAttribute('position')) return;
    const pos = object.geometry.getAttribute('position'), point = new THREE.Vector3();
    for (let i=0; i<pos.count; i++) {
      point.fromBufferAttribute(pos, i).applyMatrix4(object.matrixWorld);
      assert.ok(point.x >= coll.minX - 1e-5 && point.x <= coll.maxX + 1e-5 && point.z >= coll.minZ - 1e-5 && point.z <= coll.maxZ + 1e-5 && point.y <= coll.flightMaxY + 1e-5, `${object.name} outside collision`);
    }
  });
});

test('luggage cart is supported on its wheels and its cases have physical clearance', () => {
  const model = createBuilding('hotelParkCoastal'); model.group.updateMatrixWorld(true);
  const cart=model.group.getObjectByName('coastal hotel luggage cart'); assert.ok(cart);
  const bounds=new THREE.Box3().setFromObject(cart);
  assert.ok(Math.abs(bounds.min.y)<1e-5, 'wheels do not touch the floor');
  const platform=new THREE.Box3().setFromObject(cart.getObjectByName('luggage cart platform'));
  for(const name of ['coastal luggage case','coastal luggage bag']) {
    const item=new THREE.Box3().setFromObject(cart.getObjectByName(name));
    assert.ok(Math.abs(item.min.y-platform.max.y)<1e-5, `${name} is not supported by the platform`);
  }
  const coll=model.colliders.find((box)=>box.minX===-9.64); assert.ok(coll);
  assert.ok(bounds.min.x>=coll.minX-1e-5&&bounds.max.x<=coll.maxX+1e-5&&bounds.min.z>=coll.minZ-1e-5&&bounds.max.z<=coll.maxZ+1e-5&&bounds.max.y<=coll.flightMaxY+1e-5, 'cart is outside collision');
});

test('coastal hotel connects to neighbouring entrances through marked crossings', () => {
  const { city, controls, scene } = fixture(), router = createRoadRouter(city), marks = [], matrix = new THREE.Matrix4();
  scene.traverse((mesh) => {
    if (!mesh.isInstancedMesh || !mesh.userData.spatialChunk || mesh.geometry.type !== 'PlaneGeometry' || mesh.material.color.getHex() !== 0xd3ded9) return;
    for (let i=0; i<mesh.count; i++) { mesh.getMatrixAt(i,matrix); const e=matrix.elements; marks.push({ x:e[12], z:e[14], w:Math.abs(e[0]), d:Math.abs(e[10]) }); }
  });
  for (const roadX of [270,315]) assert.ok(marks.some(({ x,z,w,d }) => Math.abs(x-roadX)<5 && Math.abs(z-770.5)<0.01 && Math.abs(w-0.8)<0.01 && Math.abs(d-2.2)<0.01), `missing crossing at ${roadX}`);
  const from = { x: site.entranceX, z: site.entranceZ };
  for (const target of [NORTHLINE_OFFICE,HOVER_DELIVERY].map(({entranceX:x, entranceZ:z}) => ({x,z}))) for (const [start,end] of [[from,target],[target,from]]) {
    const route = router.route(start,end,'walk'); assert.equal(route.ok,true,route.reason);
    assert.equal(controls.travelTo(start.x,start.z),true);
    for (let i=1; i<route.path.length; i++) {
      const a=route.path[i-1], b=route.path[i], count=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/0.1);
      for (let j=0; j<=count && count; j++) {
        const x=THREE.MathUtils.lerp(a.x,b.x,j/count),z=THREE.MathUtils.lerp(a.z,b.z,j/count);
        const fixed=city.nearbyObstacles(x,z).filter((box)=>!['vehicle','player-vehicle','pedestrian'].includes(box.kind));
        assert.ok(isWalkable(x,z,fixed,city.limit),`route blocked at ${x},${z}`);
        for(const roadX of [270,315]) if(Math.abs(x-roadX)<=roadWidth(roadX)/2+PLAYER_RADIUS) assert.ok(Math.min(Math.abs(z-770.5),Math.abs(z-818.5))+PLAYER_RADIUS<=1.1+1e-6, `outside x=${roadX} crossing ${x},${z}`);
      }
    }
    for(const point of route.path) walkTo(controls,point.x,point.z);
  }
});

test('a flying player is stopped by the hotel luggage cart', () => {
  const { controls } = fixture();
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(site.x + 7.5, 1.7, site.z + 2.35);
  controls.state.horizontalFlight = true;
  controls.state.yaw = -Math.PI / 2;
  controls.state.flySpeed = 20;
  key('keydown', 'KeyW');
  for (let i = 0; i < 10; i += 1) controls.update(0.05);
  key('keyup', 'KeyW');
  assert.ok(controls.position.x < site.x + 8.36, `flying player passed cart ${controls.position.toArray()}`);
});

test('third-person flying camera is stopped by the hotel luggage cart', () => {
  const { controls, camera } = fixture();
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(site.x + 7.5, 1.7, site.z + 2.35);
  controls.state.yaw = Math.PI / 2;
  controls.state.view = 'third';
  controls.state.followDistance = 6.5;
  controls.state.pitch = 0;
  for (let i = 0; i < 30; i += 1) controls.update(0.05);
  assert.ok(camera.position.x < site.x + 8.36, `camera passed cart ${camera.position.toArray()}`);
});
