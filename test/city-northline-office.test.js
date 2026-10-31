import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { NORTHLINE_OFFICE, NORTHLINE_NAVIGATION_ROUTES, createNorthlineOffice } from '../src/city/northline-office.js';
import { WORKSPACE_OFFICE } from '../src/city/workspace-office.js';
import { MARKET_HALL } from '../src/city/market-hall.js';
import { FORM_STUDIO } from '../src/city/form-maker-studio.js';
import { HOVER_DELIVERY } from '../src/city/hover-delivery.js';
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
  camera.position.set(NORTHLINE_OFFICE.x - 3, 6, NORTHLINE_OFFICE.z + 18); camera.lookAt(NORTHLINE_OFFICE.x, 1, NORTHLINE_OFFICE.z);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start,
    hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  return { scene, city, camera, controls };
}
function key(type, code) {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function walkTo(controls, x, z) {
  key('keydown', 'KeyW');
  for (let tick = 0; tick < 1000 && Math.hypot(x - controls.position.x, z - controls.position.z) > 0.11; tick += 1) {
    controls.state.yaw = Math.atan2(controls.position.x - x, controls.position.z - z); controls.update(0.02);
  }
  key('keyup', 'KeyW');
  assert.ok(Math.hypot(x - controls.position.x, z - controls.position.z) <= 0.11, `walking to ${x},${z} blocked at ${controls.position.toArray()}`);
}
const local = (x, z) => [NORTHLINE_OFFICE.x - x, NORTHLINE_OFFICE.z - z];
const fixed = (city, x, z) => city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));

test('NORTHLINE opens its lobby and preserves a route around the city model', () => {
  const { city, controls } = fixture();
  const place = cityPlaces(city).find(([name]) => name === '滨海·NORTHLINE 办公中心入口'); assert.ok(place);
  assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  const record = city.buildings.find((item) => item.type === 'northlineOffice');
  assert.deepEqual([record.x, record.z, record.rotation, record.scaleX, record.scaleY, record.scaleZ], [247.5, 787.5, Math.PI, 1, 1, 1]);
  for (const point of [[0,-7.8],[0,-4],[0,0],[3,1],[3,4.7],[3,7],[0,7],[3,7],[3,1],[0,0],[0,-7.8]]) walkTo(controls, ...local(...point));
  assert.equal(isWalkable(...local(0, 4.7), fixed(city, ...local(0, 4.7)), city.limit), false, 'the city model is not an obstacle');
});

test('NORTHLINE connects FORM, COMMONS and MESH through marked crossings', () => {
  const { scene, city, controls } = fixture(), router = createRoadRouter(city), matrix = new THREE.Matrix4(), marks = [];
  scene.traverse((mesh) => {
    if (!mesh.isInstancedMesh || !mesh.userData.spatialChunk || mesh.geometry.type !== 'PlaneGeometry' || mesh.material.color.getHex() !== 0xd3ded9) return;
    for (let i = 0; i < mesh.count; i += 1) { mesh.getMatrixAt(i, matrix); const e = matrix.elements; marks.push({ x: e[12], z: e[14], w: Math.abs(e[0]), d: Math.abs(e[10]) }); }
  });
  assert.ok(marks.some(({x,z,w,d}) => Math.abs(x-230.5)<0.01 && Math.abs(z-810)<8 && Math.abs(w-2.2)<0.01 && Math.abs(d-0.8)<0.01), 'missing NORTHLINE crossing markings');
  const inspect = (path) => {
    for (let i = 1; i < path.length; i += 1) {
      const a = path[i-1], b = path[i], steps = Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/0.1);
      for (let j = 0; j <= steps && steps; j += 1) {
        const x = THREE.MathUtils.lerp(a.x,b.x,j/steps), z = THREE.MathUtils.lerp(a.z,b.z,j/steps);
        assert.ok(isWalkable(x,z,fixed(city,x,z),city.limit), `blocked ${x},${z}`);
        for (const road of [135,180,225]) if (Math.abs(x-road) <= roadWidth(road)/2 + PLAYER_RADIUS) assert.ok(Math.min(Math.abs(z-801.5),Math.abs(z-818.5))+PLAYER_RADIUS<=1.1+1e-6, `outside x=${road} crossing ${x},${z}`);
        if (Math.abs(z-810)<=roadWidth(810)/2+PLAYER_RADIUS) assert.ok(Math.min(...[143.5,185.5,230.5].map(crossing=>Math.abs(x-crossing)))+PLAYER_RADIUS<=1.1+1e-6, `outside z=810 crossing ${x},${z}`);
      }
    }
  };
  NORTHLINE_NAVIGATION_ROUTES.forEach(inspect);
  const start = { x: NORTHLINE_OFFICE.entranceX, z: NORTHLINE_OFFICE.entranceZ };
  for (const destination of [FORM_STUDIO, MARKET_HALL, WORKSPACE_OFFICE]) {
    const end = { x: destination.entranceX, z: destination.entranceZ };
    for (const [a,b] of [[start,end],[end,start]]) {
      const route = router.route(a,b,'walk'); assert.equal(route.ok,true,route.reason); inspect(route.path);
      assert.equal(controls.travelTo(a.x,a.z),true); for (const point of route.path) walkTo(controls,point.x,point.z);
    }
  }
});

test('NORTHLINE roof stops descent and doorway remains accessible', () => {
  const {city,controls} = fixture();
  assert.equal(controls.travelTo(NORTHLINE_OFFICE.entranceX,NORTHLINE_OFFICE.entranceZ),true);
  assert.equal(controls.toggleFlight(),true);
  controls.position.set(NORTHLINE_OFFICE.x+2.6,35,NORTHLINE_OFFICE.z-0.6); controls.setVertical(-1); controls.state.flySpeed=60;
  for(let i=0;i<10;i+=1) controls.update(0.05); controls.setVertical(0);
  assert.ok(controls.position.y>26.35, `passed through tower roof at ${controls.position.y}`);
  const canopy = city.nearbyLayerObstacles(NORTHLINE_OFFICE.entranceX,NORTHLINE_OFFICE.entranceZ,3.4,3.62);
  assert.ok(canopy.some((box)=>box.minY<=3.4&&box.maxY>=3.62));
});

test('NORTHLINE visible geometry has corresponding flight or walking collision', () => {
  const model = createNorthlineOffice(), instance = new THREE.Matrix4(), matrix = new THREE.Matrix4();
  const vertices = [new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()], center = new THREE.Vector3();
  model.group.updateMatrixWorld(true);
  const boxes = model.colliders.map((box)=>({...box,minY:0,maxY:box.flightMaxY})).concat(model.layerColliders);
  const contains = (box,p)=>p.x>=box.minX-0.0001&&p.x<=box.maxX+0.0001&&p.z>=box.minZ-0.0001&&p.z<=box.maxZ+0.0001&&p.y>=box.minY-0.0001&&p.y<=box.maxY+0.0001;
  model.group.traverse((mesh)=>{
    if(!mesh.isMesh) return;
    const positions=mesh.geometry.getAttribute('position'),indices=mesh.geometry.index,count=indices?indices.count:positions.count;
    for(let n=0;n<(mesh.isInstancedMesh?mesh.count:1);n+=1){
      if(mesh.isInstancedMesh) mesh.getMatrixAt(n,instance); else instance.identity(); matrix.multiplyMatrices(mesh.matrixWorld,instance);
      for(let i=0;i<count;i+=3){
        for(let j=0;j<3;j+=1) vertices[j].fromBufferAttribute(positions,indices?indices.getX(i+j):i+j).applyMatrix4(matrix);
        center.copy(vertices[0]).add(vertices[1]).add(vertices[2]).multiplyScalar(1/3);
        for(const point of [...vertices,center]) if(point.y>0.05) assert.ok(boxes.some((box)=>contains(box,point)),`${mesh.name} has no collision at ${point.toArray()}`);
      }
    }
  });
});

test('lobby furnishings and entrance signage are physically supported', () => {
  const model=createNorthlineOffice(), instance=new THREE.Matrix4(), matrix=new THREE.Matrix4(), boxes=[];
  model.group.updateMatrixWorld(true);
  model.group.traverse((mesh)=>{
    if (!mesh.isInstancedMesh || mesh.geometry.type !== 'BoxGeometry') return;
    mesh.geometry.computeBoundingBox();
    for(let i=0;i<mesh.count;i+=1){mesh.getMatrixAt(i,instance);matrix.multiplyMatrices(mesh.matrixWorld,instance);boxes.push(mesh.geometry.boundingBox.clone().applyMatrix4(matrix));}
  });
  const close=(a,b)=>Math.abs(a-b)<0.0001;
  const find=(x,y,z,w,h,d)=>boxes.find(b=>close((b.min.x+b.max.x)/2,x)&&close((b.min.y+b.max.y)/2,y)&&close((b.min.z+b.max.z)/2,z)&&close(b.max.x-b.min.x,w)&&close(b.max.y-b.min.y,h)&&close(b.max.z-b.min.z,d));
  const desk=find(-5.7,0.55,-4.3,3.6,1.1,1.25), deskTop=find(-5.7,1.13,-4.3,3.8,0.06,1.4), monitor=find(-5.7,1.36,-4.3,0.8,0.4,0.12);
  assert.ok(desk&&deskTop&&monitor&&close(desk.max.y,deskTop.min.y)&&close(deskTop.max.y,monitor.min.y),'reception desk or monitor is unsupported');
  const podium=find(0,0.42,4.7,4.6,0.84,2.2), podiumTop=find(0,0.87,4.7,4.8,0.06,2.4);
  assert.ok(podium&&podiumTop&&close(podium.max.y,podiumTop.min.y),'city model table is unsupported');
  for(const [x,z,w,d,h] of [[-1.4,4.45,0.65,0.6,0.8],[-0.4,4.9,0.5,0.5,1.25],[0.55,4.4,0.8,0.65,0.55],[1.5,4.9,0.55,0.5,1]]) {
    const tower=find(x,0.9+h/2,z,w,h,d), cap=find(x,0.935+h,z,w,0.07,d);
    assert.ok(tower&&cap&&close(tower.min.y,podiumTop.max.y)&&close(cap.min.y,tower.max.y),'model or rooftop is unsupported');
  }
  for(const x of [5.2,6.8]){
    const seat=find(x,0.47,-4.3,1.35,0.16,1.1), back=find(x,0.95,-3.82,1.35,0.8,0.14);
    assert.ok(seat&&back&&close(back.min.y,seat.max.y),'seat or back is unsupported');
    for(const dx of [-0.55,0.55]) { const foot=find(x+dx,0.195,-4.3,0.1,0.39,0.9); assert.ok(foot&&close(foot.min.y,0)&&close(foot.max.y,seat.min.y),'seat leg is unsupported'); }
  }
  const backing=find(0,4.45,-9.15,8.2,0.65,0.12), beam=find(0,4.2,-9.08,4.1,1.4,0.2), sign=model.group.getObjectByName('northline entrance sign');
  assert.ok(backing&&beam&&sign&&backing.max.z>=beam.min.z&&backing.min.z<=beam.max.z&&close(sign.position.z,backing.min.z-0.005),'entrance sign has no support');
  const slab=find(0,4.975,0,18.6,0.25,18.4); assert.ok(slab);
  for(const x of [-6,-2,2,6]) for(const z of [-5,0,5]) { const light=find(x,4.83,z,1.3,0.04,0.12); assert.ok(light&&close(light.max.y,slab.min.y),'ceiling light is unsupported'); }
});

test('tower windows remain visible from the front and both sides', () => {
  const model=createNorthlineOffice(); model.group.updateMatrixWorld(true);
  const samples = [
    [new THREE.Vector3(-5.4,7.1,-20),new THREE.Vector3(0,0,1)],
    [new THREE.Vector3(-20,7.1,0.6),new THREE.Vector3(1,0,0)],
    [new THREE.Vector3(20,7.1,0.6),new THREE.Vector3(-1,0,0)],
  ];
  for(const [origin,direction] of samples){
    const hit=new THREE.Raycaster(origin,direction,0,40).intersectObject(model.group,true)[0];
    assert.ok(hit && hit.object.material.color.getHex()===0x8bb0b2,`visible tower window missing from ${origin.toArray()}`);
  }
});

test('third-person flight camera does not cross the lobby front glazing', () => {
  const {controls,camera}=fixture(); assert.equal(controls.toggleFlight(),true);
  controls.position.set(NORTHLINE_OFFICE.x+5.55,1.7,NORTHLINE_OFFICE.z+7.5);
  controls.state.view='third'; controls.state.yaw=0; controls.state.pitch=0; controls.state.followDistance=6.5;
  for(let i=0;i<20;i+=1) controls.update(0.05);
  const start=new THREE.Vector3(controls.position.x,1.3,controls.position.z), delta=camera.position.clone().sub(start), distance=delta.length();
  const glass=new THREE.Box3(new THREE.Vector3(NORTHLINE_OFFICE.x+2.1,0.25,NORTHLINE_OFFICE.z+9.01),new THREE.Vector3(NORTHLINE_OFFICE.x+9,4.65,NORTHLINE_OFFICE.z+9.09));
  const hit=new THREE.Ray(start,delta.clone().normalize()).intersectBox(glass,new THREE.Vector3());
  assert.ok(!hit||start.distanceTo(hit)>=distance-0.01,`camera crossed front glass: ${camera.position.toArray()}`);
});

test('third-person flight camera does not cross the reception monitor', () => {
  const {controls,camera}=fixture(); assert.equal(controls.toggleFlight(),true);
  controls.position.set(NORTHLINE_OFFICE.x+5.7,1.7,NORTHLINE_OFFICE.z+3);
  controls.state.view='third'; controls.state.yaw=0; controls.state.pitch=0; controls.state.followDistance=6.5;
  for(let i=0;i<20;i+=1) controls.update(0.05);
  const start=new THREE.Vector3(controls.position.x,1.3,controls.position.z), delta=camera.position.clone().sub(start), distance=delta.length();
  const screen=new THREE.Box3(new THREE.Vector3(NORTHLINE_OFFICE.x+5.3,1.16,NORTHLINE_OFFICE.z+4.24),new THREE.Vector3(NORTHLINE_OFFICE.x+6.1,1.56,NORTHLINE_OFFICE.z+4.36));
  const hit=new THREE.Ray(start,delta.clone().normalize()).intersectBox(screen,new THREE.Vector3());
  assert.ok(!hit||start.distanceTo(hit)>=distance-0.01,`camera crossed reception screen: ${camera.position.toArray()}`);
});

test('NORTHLINE and HOVER connect on marked crossings with a walkable sidewalk', () => {
  const { scene, city, controls } = fixture(), router = createRoadRouter(city), matrix = new THREE.Matrix4(), marks = [];
  scene.traverse((mesh) => {
    if (!mesh.isInstancedMesh || !mesh.userData.spatialChunk || mesh.geometry.type !== 'PlaneGeometry' || mesh.material.color.getHex() !== 0xd3ded9) return;
    for (let i = 0; i < mesh.count; i += 1) { mesh.getMatrixAt(i, matrix); const e = matrix.elements; marks.push({ x: e[12], z: e[14], w: Math.abs(e[0]), d: Math.abs(e[10]) }); }
  });
  const northline = { x: NORTHLINE_OFFICE.entranceX, z: NORTHLINE_OFFICE.entranceZ };
  const hover = { x: HOVER_DELIVERY.entranceX, z: HOVER_DELIVERY.entranceZ };
  for (const [start, end] of [[northline, hover], [hover, northline]]) {
    const route = router.route(start, end, 'walk'); assert.equal(route.ok, true, route.reason);
    for (let i = 1; i < route.path.length; i += 1) {
      const a = route.path[i - 1], b = route.path[i], steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
      for (let j = 0; j <= steps && steps; j += 1) {
        const x = THREE.MathUtils.lerp(a.x, b.x, j / steps), z = THREE.MathUtils.lerp(a.z, b.z, j / steps);
        assert.ok(isWalkable(x, z, fixed(city, x, z), city.limit), `blocked at ${x},${z}`);
      }
      for (const road of [225, 270, 315]) if (a.x !== b.x && (a.x - road) * (b.x - road) <= 0) {
        const z = THREE.MathUtils.lerp(a.z, b.z, (road - a.x) / (b.x - a.x));
        assert.ok(marks.some((m) => Math.abs(m.x - road) < roadWidth(road) / 2 && Math.abs(m.z - z) + PLAYER_RADIUS <= m.d / 2 + 1e-6 && Math.abs(m.d - 2.2) < 0.01 && Math.abs(m.w - 0.8) < 0.01), `unmarked crossing x=${road}, z=${z}`);
      }
      for (const road of [765, 810]) if (a.z !== b.z && (a.z - road) * (b.z - road) <= 0) {
        const x = THREE.MathUtils.lerp(a.x, b.x, (road - a.z) / (b.z - a.z));
        assert.ok(marks.some((m) => Math.abs(m.z - road) < roadWidth(road) / 2 && Math.abs(m.x - x) + PLAYER_RADIUS <= m.w / 2 + 1e-6 && Math.abs(m.w - 2.2) < 0.01 && Math.abs(m.d - 0.8) < 0.01), `unmarked crossing z=${road}, x=${x}`);
      }
    }
    assert.equal(controls.travelTo(start.x, start.z), true);
    for (const point of route.path) walkTo(controls, point.x, point.z);
  }
});

