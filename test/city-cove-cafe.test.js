import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRIFT_ROBOTICS } from '../src/city/drift-robotics.js';
import { COVE_CAFE, COVE_ROOFS, COVE_NAVIGATION_ROUTES, createCoveCafe, nearCoveCoffee } from '../src/city/cove-cafe.js';
import { createControls } from '../src/city/controls.js';
import { cityPlaces } from '../src/city/city-places.js';
import { isWalkable } from '../src/city/navigation.js';
import { createRoadRouter } from '../src/city/road-routing.js';
import { preloadTestAvatar } from './character-fixture.js';
import { PLAYER_EYE_HEIGHT, PLAYER_HEAD_ABOVE_EYE } from '../src/city/flight-train-collision.js';

await preloadTestAvatar();
const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop,
  set: (target, key, value) => (target[key] = value, true),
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
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
};
const [{ loadTreeModels }, { loadUrbanLandmarks }, { createCity }] = await Promise.all([
  import('../src/city/realistic-trees.js'), import('../src/city/urban-landmarks.js'), import('../src/city/world.js'),
]);
await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);

function fixture() {
  globalThis.window = new Surface(); window.innerHeight = 800;
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), start = new Surface();
  camera.position.set(10.5, 1.7, 35);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  return { city, camera, controls, scene };
}
function key(type, code) {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function walkUntil(controls, code, arrived) {
  key('keydown', code);
  for (let tick = 0; tick < 400 && !arrived(); tick += 1) controls.update(0.05);
  key('keyup', code);
  assert.ok(arrived(), `walking was blocked at ${controls.position.toArray()}`);
}
function fixed(city, x, z) {
  return city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));
}

test('the mapped street entrance reaches the coffee counter and starts a complete brew demonstration', () => {
  const { city, camera, controls } = fixture(), site = COVE_CAFE;
  const place = cityPlaces(city).find(([name]) => name === '滨海·COVE 海风咖啡入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1, 3)), true); controls.state.yaw = Math.PI;
  walkUntil(controls, 'KeyW', () => controls.position.z > site.z + 4.0);
  walkUntil(controls, 'KeyA', () => controls.position.x > site.x + 2.0);
  assert.ok(nearCoveCoffee(controls.position));
  camera.position.copy(controls.position); city.update(0, 0, controls.position, camera.position, camera);
  assert.equal(city.cove.group.visible, true);
  const stream = city.cove.group.getObjectByName('Cove espresso stream'), coffee = city.cove.group.getObjectByName('Cove coffee level');
  assert.equal(stream.visible, false);
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /演示开始/);
  assert.equal(stream.visible, true); const initial = coffee.position.y;
  city.update(2, 2, controls.position, camera.position, camera); assert.ok(coffee.position.y > initial);
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /进行中/);
  city.update(4, 2, controls.position, camera.position, camera);
  assert.equal(stream.visible, false); assert.ok(coffee.position.y > initial + 0.14);
  assert.equal(controls.toggleDrive(), true); assert.equal(stream.visible, true); assert.equal(coffee.position.y, initial);
  walkUntil(controls, 'KeyD', () => controls.position.x < site.x + 0.2);
  walkUntil(controls, 'KeyS', () => controls.position.z < site.entranceZ);
});

test('the player can start the coffee demonstration while a guest pauses at the bar', () => {
  const { city, camera, controls, scene } = fixture();
  assert.equal(controls.travelTo(428, 251.8), true);
  camera.position.set(421, 6, 242); camera.lookAt(COVE_CAFE.x, 1, COVE_CAFE.z);
  const hips = scene.getObjectByName('pedestrians hips'), matrix = new THREE.Matrix4(), index = hips.count - 12;
  let reached = false;
  for (let tick = 0; tick < 1000 && !reached; tick += 1) {
    city.update(tick * 0.1, 0.1, controls.position, camera.position, camera, camera.position);
    if (hips.geometry.getAttribute('instanceFade').getX(index) < 0.02) continue;
    hips.getMatrixAt(index, matrix);
    reached = Math.hypot(matrix.elements[12] - COVE_CAFE.x, matrix.elements[14] - 251.9) < 0.1;
  }
  assert.ok(reached, 'the cafe guest did not reach the bar');
  assert.equal(controls.travelTo(COVE_CAFE.entranceX, COVE_CAFE.entranceZ), true);
  controls.state.yaw = Math.PI;
  walkUntil(controls, 'KeyW', () => controls.position.z > COVE_CAFE.z - 0.3);
  walkUntil(controls, 'KeyA', () => controls.position.x > COVE_CAFE.x + 2.25);
  walkUntil(controls, 'KeyW', () => controls.position.z > COVE_CAFE.z + 3.5);
  assert.ok(nearCoveCoffee(controls.position));
  assert.ok(Math.hypot(controls.position.x - matrix.elements[12], controls.position.z - matrix.elements[14]) > 2);
  assert.equal(controls.toggleDrive(), true);
  assert.match(controls.state.driveNotice, /演示开始/);
});

test('the sea-facing entrance is walkable in both directions and its windows remain solid', () => {
  const site = COVE_CAFE, { controls } = fixture();
  controls.position.set(440, 1.7, site.coastEntranceZ); controls.state.yaw = Math.PI / 2;
  walkUntil(controls, 'KeyW', () => controls.position.x < site.x + 1);
  walkUntil(controls, 'KeyS', () => controls.position.x > site.coastEntranceX);
  controls.position.set(440, 1.7, site.z + 4); controls.state.yaw = Math.PI / 2;
  key('keydown', 'KeyW'); for (let i = 0; i < 40; i += 1) controls.update(0.05); key('keyup', 'KeyW');
  assert.ok(controls.position.x > site.x + 8.3, 'walked through the sea-facing glass');
});

test('the unscaled cafe fits the plot without blocking the palm or coastal walking corridor', () => {
  const { city } = fixture(), site = COVE_CAFE, model = createCoveCafe();
  const record = city.buildings.find((item) => item.type === 'coveCafe');
  assert.ok(record); assert.equal(record.x, site.x); assert.equal(record.z, site.z);
  assert.equal(record.rotation, Math.PI); assert.equal(record.scaleX, 1); assert.equal(record.scaleZ, 1);
  assert.ok(record.obstacle.minX >= 417 && record.obstacle.maxX <= 434);
  assert.ok(city.buildings.some((item) => item.type === 'driftRobotics' && item.x === DRIFT_ROBOTICS.x && item.z === DRIFT_ROBOTICS.z));
  assert.ok(city.buildings.some((item) => item.x === 423.5 && item.z === 202.5 && item.type.startsWith('rowhouse')));
  model.group.updateMatrixWorld(true); const bounds = new THREE.Box3().setFromObject(model.group);
  assert.ok(bounds.min.x >= -model.width / 2 - 0.001 && bounds.max.x <= model.width / 2 + 0.001 && bounds.min.z >= -model.depth / 2 - 0.001 && bounds.max.z <= model.depth / 2 + 0.001 && bounds.max.y <= model.height + 0.001, `model bounds ${bounds.min.toArray()} / ${bounds.max.toArray()}`);
  for (let z = 231; z < 263; z += 0.2) assert.ok(isWalkable(440, z, fixed(city, 440, z), city.limit), `coast path blocked at ${z}`);
  assert.ok(isWalkable(416, 238.5, fixed(city, 416, 238.5), city.limit), 'the palm-side gap was blocked');
});

test('the roof and entrance canopy shelter the cafe and prevent a flight landing through them', () => {
  const { city, camera, controls } = fixture(), site = COVE_CAFE; city.toggleWeather();
  for (const [x, z, sheltered] of [[site.x, site.z, true], [site.x, site.z - 8.7, true], [site.x, site.z - 11, false]]) {
    camera.position.set(x, 1.7, z); city.update(0.5, 0.5, controls.position, camera.position, camera, camera.position);
    assert.equal(city.underRainRoof, sheltered, `incorrect rain shelter at ${x}, ${z}`);
  }
  assert.equal(controls.toggleFlight(), true); controls.position.set(site.x, 3, site.z);
  assert.equal(controls.toggleFlight(), true); assert.ok(Math.hypot(controls.position.x - site.x, controls.position.z - site.z) < 0.1);
  assert.equal(controls.toggleFlight(), true); controls.position.set(site.x, 7.2, site.z);
  assert.equal(controls.toggleFlight(), true);
  assert.ok(!COVE_ROOFS.some((roof) => controls.position.x >= roof.minX && controls.position.x <= roof.maxX && controls.position.z >= roof.minZ && controls.position.z <= roof.maxZ && roof.minY < 5.8), 'flight landed through the cafe roof');
});

test('low flight map travel avoids the grinder above the counter', () => {
  const { controls } = fixture(), x = COVE_CAFE.x, z = COVE_CAFE.z + 6.05;
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(x - 4, 4.12, z);
  assert.equal(controls.travelTo(x, z), true);
  assert.ok(Math.hypot(controls.position.x - x, controls.position.z - z) > 0.6, 'map travel entered the visible grinder');
});

test('both entrances connect to the shared pavement and coastal path without fixed obstacles', () => {
  const { city } = fixture();
  for (const path of COVE_NAVIGATION_ROUTES) for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1], b = path[i], count = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2));
    for (let step = 0; step <= count; step += 1) {
      const x = THREE.MathUtils.lerp(a.x, b.x, step / count), z = THREE.MathUtils.lerp(a.z, b.z, step / count);
      assert.ok(isWalkable(x, z, fixed(city, x, z), city.limit), `entrance path intersects a fixed obstacle at ${x}, ${z}`);
    }
  }
  const router = createRoadRouter(city);
  const route = router.route({ x: 413.5, z: 230.5 }, { x: COVE_CAFE.entranceX, z: COVE_CAFE.entranceZ }, 'walk');
  assert.equal(route.ok, true, route.reason);
});

test('continuous flight stops at the visible sea-facing window and roof', () => {
  const { controls }=fixture(), site=COVE_CAFE, model=createCoveCafe().group;
  model.position.set(site.x,0,site.z);model.rotation.y=Math.PI;model.updateMatrixWorld(true);
  model.traverse((item)=>{if(item.isMesh)for(const material of Array.isArray(item.material)?item.material:[item.material])material.side=THREE.DoubleSide;});
  const hit=new THREE.Raycaster(new THREE.Vector3(site.x+12,3,site.z+4),new THREE.Vector3(-1,0,0),0,20).intersectObject(model,true)[0];
  assert.ok(hit,'missing the visible seaside window');
  assert.equal(controls.toggleFlight(),true); controls.state.horizontalFlight=true;controls.state.pitch=0;controls.state.yaw=Math.PI/2;controls.state.flySpeed=120;
  controls.position.set(site.x+12,3,site.z+4);key('keydown','KeyW');for(let i=0;i<3;i+=1)controls.update(0.05);key('keyup','KeyW');
  assert.ok(controls.position.x>hit.point.x+0.2,`flight crossed the visible cafe window at ${controls.position.toArray()}`);
  controls.position.set(site.x,11,site.z);controls.state.flySpeed=50;controls.setVertical(-1);
  for(let i=0;i<5;i+=1)controls.update(0.05);controls.setVertical(0);
  const roof=new THREE.Raycaster(new THREE.Vector3(site.x,11,site.z),new THREE.Vector3(0,-1,0),0,12).intersectObject(model,true)[0];
  assert.ok(roof,'missing the visible cafe roof');
  assert.ok(controls.position.y>=roof.point.y+PLAYER_EYE_HEIGHT-0.08,`flight crossed the cafe roof at ${controls.position.toArray()}`);
});

test('both cafe entrances and the space below the lamps remain open to flight', () => {
  const { controls }=fixture(),site=COVE_CAFE;
  assert.equal(controls.toggleFlight(),true);controls.state.horizontalFlight=true;controls.state.pitch=0;controls.state.flySpeed=20;
  controls.position.set(site.x,2.4,site.z-12);controls.state.yaw=Math.PI;
  key('keydown','KeyW');for(let i=0;i<12;i+=1)controls.update(0.05);key('keyup','KeyW');
  assert.ok(controls.position.z>site.z-0.5,`street door blocked ${controls.position.toArray()}`);
  controls.position.set(site.x+12,2.4,site.coastEntranceZ);controls.state.yaw=Math.PI/2;
  key('keydown','KeyW');for(let i=0;i<12;i+=1)controls.update(0.05);key('keyup','KeyW');
  assert.ok(controls.position.x<site.x+0.5,`coast door blocked ${controls.position.toArray()}`);
  controls.position.set(site.x-4,4,site.z-2);controls.state.yaw=-Math.PI/2;
  key('keydown','KeyW');for(let i=0;i<8;i+=1)controls.update(0.05);key('keyup','KeyW');
  assert.ok(controls.position.x>site.x+3,`open space below ceiling lights blocked ${controls.position.toArray()}`);
});

test('a hanging cafe light stops upward flight before its visible lower surface', () => {
  const { controls }=fixture(),site=COVE_CAFE;
  assert.equal(controls.toggleFlight(),true); controls.position.set(site.x+5.5,3,site.z+5);controls.state.flySpeed=20;
  controls.setVertical(1);for(let i=0;i<5;i+=1)controls.update(0.05);controls.setVertical(0);
  assert.ok(controls.position.y<=4.65-PLAYER_HEAD_ABOVE_EYE+0.08,`flight crossed hanging light at ${controls.position.toArray()}`);
});

test('each hanging cafe light is attached to its ceiling', () => {
  const model=createCoveCafe().group, instance=new THREE.Matrix4(), transform=new THREE.Matrix4(), bounds=[];
  model.updateMatrixWorld(true);
  model.traverse((mesh)=>{
    if(!mesh.isInstancedMesh||mesh.geometry.type!=='CylinderGeometry')return;
    mesh.geometry.computeBoundingBox();
    for(let i=0;i<mesh.count;i+=1){
      mesh.getMatrixAt(i,instance);transform.multiplyMatrices(mesh.matrixWorld,instance);
      bounds.push({color:mesh.material.color.getHex(),box:mesh.geometry.boundingBox.clone().applyMatrix4(transform)});
    }
  });
  for(const x of [-5.5,0,5.5])for(const z of [-5,0,5]){
    const centered=(item)=>Math.abs((item.box.min.x+item.box.max.x)/2-x)<0.001&&Math.abs((item.box.min.z+item.box.max.z)/2-z)<0.001;
    const rod=bounds.find((item)=>item.color===0x263c3b&&centered(item)&&item.box.min.y>4),lamp=bounds.find((item)=>item.color===0xffebc5&&centered(item));
    assert.ok(rod&&lamp,`missing lamp or support at ${x},${z}`);
    assert.ok(Math.abs(rod.box.max.y-COVE_ROOFS[0].minY)<0.001 && rod.box.min.y<=lamp.box.max.y+0.001,`light not attached at ${x},${z}`);
  }
});

test('the visible cafe geometry has registered continuous flight coverage', () => {
  const {city}=fixture(), model=createCoveCafe();
  const volumes=[...model.colliders.map((box)=>({...box,minY:0,maxY:box.flightMaxY})),...model.layerColliders];
  const covers=(box,p)=>p.x>=box.minX-1e-4&&p.x<=box.maxX+1e-4&&p.z>=box.minZ-1e-4&&p.z<=box.maxZ+1e-4&&p.y>=box.minY-1e-4&&p.y<=box.maxY+1e-4;
  const vertices=[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()],center=new THREE.Vector3(),instance=new THREE.Matrix4(),transform=new THREE.Matrix4();
  model.group.updateMatrixWorld(true);
  model.group.traverse((mesh)=>{
    if(!mesh.isMesh)return;
    const positions=mesh.geometry.getAttribute('position'),indices=mesh.geometry.index,count=indices?indices.count:positions.count;
    for(let copy=0;copy<(mesh.isInstancedMesh?mesh.count:1);copy+=1){
      if(mesh.isInstancedMesh)mesh.getMatrixAt(copy,instance);else instance.identity();
      transform.multiplyMatrices(mesh.matrixWorld,instance);
      for(let i=0;i<count;i+=3){
        for(let j=0;j<3;j+=1)vertices[j].fromBufferAttribute(positions,indices?indices.getX(i+j):i+j).applyMatrix4(transform);
        center.copy(vertices[0]).add(vertices[1]).add(vertices[2]).multiplyScalar(1/3);
        for(const p of [...vertices,center])if(p.y>0.04)assert.ok(volumes.some((box)=>covers(box,p)),`${mesh.name||mesh.geometry.type} is uncovered at ${p.toArray()}`);
      }
    }
  });
  for(const box of volumes){
    const minX=COVE_CAFE.x-box.maxX,maxX=COVE_CAFE.x-box.minX,minZ=COVE_CAFE.z-box.maxZ,maxZ=COVE_CAFE.z-box.minZ;
    const x=(minX+maxX)/2,z=(minZ+maxZ)/2, layers=city.nearbyLayerObstacles(x,z,box.minY,box.maxY), obstacles=city.nearbyObstacles(x,z);
    const present=[...layers,...obstacles].some((item)=>item.flightSweep&&Math.abs(item.minX-minX)<1e-4&&Math.abs(item.maxX-maxX)<1e-4&&
      Math.abs(item.minZ-minZ)<1e-4&&Math.abs(item.maxZ-maxZ)<1e-4&&Math.abs((item.flightMaxY??item.maxY)-box.maxY)<1e-4);
    assert.ok(present,`flight collision not indexed at ${x},${z},${box.minY}`);
  }
});
