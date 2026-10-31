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
const {createVeilPavilion,VEIL_PAVILION:site}=await import('../src/city/veil-pavilion.js');
const model=createVeilPavilion().group;model.position.set(site.x,0,site.z);model.rotation.y=Math.PI;model.updateMatrixWorld(true);
model.traverse(o=>{if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material])m.side=THREE.DoubleSide;});
const ray=(origin,dir,length=30)=>new THREE.Raycaster(new THREE.Vector3(...origin),new THREE.Vector3(...dir),0,length).intersectObject(model,true)[0];
function vertical(x,z,y,up=false){controls.clearInput();controls.position.set(x,y,z);controls.state.flySpeed=120;controls.setVertical(up?1:-1);for(let i=0;i<3;i++)controls.update(.05);controls.setVertical(0);return controls.position.clone();}
test('outer glazing and end walls stop flight before actual visible mesh',()=>{
 const cases=[[[site.x+5.5,2.5,site.z-14],[0,0,1],Math.PI],[[site.x,2.5,site.z+14],[0,0,-1],0],[[site.x-14,2.5,site.z],[1,0,0],-Math.PI/2],[[site.x+14,2.5,site.z],[-1,0,0],Math.PI/2]];
 for(const [origin,dir,yaw] of cases){const h=ray(origin,dir),p=fly(origin,yaw,2,120);assert.ok(h,`missing surface ${origin}`);const moved=p.clone().sub(new THREE.Vector3(...origin)).dot(new THREE.Vector3(...dir));assert.ok(moved<=h.distance-PLAYER_RADIUS+.03,`crossed wall ${origin} h=${h.point.toArray()} p=${p.toArray()}`);}
});
test('descending flight meets the curved roof across the building',()=>{
 for(const lx of [-8,-6,-3,0,3,6,8]){const x=site.x-lx,z=site.z,h=ray([x,14,z],[0,-1,0]),p=vertical(x,z,14);assert.ok(h && h.object.name==='VEIL vaulted roof',`missing curved roof ${lx}: ${h?.point.toArray()}`);assert.ok(p.y>=h.point.y+1.7-.02,`crossed roof ${lx}: ${p.toArray()} hit=${h.point.toArray()}`);}
});
test('display cases and sample frames block flight',()=>{
 const samples=[[[site.x+3,1.5,site.z-1.9],[1,0,0],-Math.PI/2],[[site.x,2,site.z],[0,0,1],Math.PI]];
 for(const [origin,dir,yaw] of samples){const h=ray(origin,dir,10),p=fly(origin,yaw,2,120);assert.ok(h,`missing display ${origin}`);const d=p.clone().sub(new THREE.Vector3(...origin)).dot(new THREE.Vector3(...dir));assert.ok(d<=h.distance-PLAYER_RADIUS+.03,`crossed display ${origin}: h=${h.point.toArray()} p=${p.toArray()}`);}
});
test('front entrance remains open from outside and inside',()=>{
 for(const offset of [-1.3,0,1.3]){const enter=fly([site.x+offset,2.4,site.z-13],Math.PI,12,12),exit=fly([site.x+offset,2.4,site.z-5.3],0,12,12);assert.ok(enter.z>site.z-6,`entry ${offset}: ${enter.toArray()}`);assert.ok(exit.z<site.z-11,`exit ${offset}: ${exit.toArray()}`);}
});
test('ascending flight respects visible curved ribs and LED strips',()=>{
 for(const zLocal of [-7.5,-2.5,2.5,7.5]){const x=site.x,z=site.z-zLocal,h=ray([x,6,z],[0,1,0],6),p=vertical(x,z,6,true);
  assert.ok(h && h.object.geometry.type==='TubeGeometry',`missing rib ${zLocal}: ${h?.object.geometry.type} ${h?.point.toArray()}`);
  assert.ok(p.y+.2<=h.point.y+.002,`crossed rib ${zLocal}: hit=${h.point.toArray()} p=${p.toArray()}`);
 }
 for(const lx of [-6,-3,0,3,6]){const x=site.x-lx,z=site.z,h=ray([x,4,z],[0,1,0],8),p=vertical(x,z,4,true);
  assert.ok(h && h.object.geometry.type==='BoxGeometry',`missing LED ${lx}`);
  assert.ok(p.y+.2<=h.point.y+.002,`crossed LED ${lx}: hit=${h.point.toArray()} p=${p.toArray()}`);
 }
});
test('empty interior near the arch peak remains accessible',()=>{
 const x=site.x-1.5,z=site.z-1,h=ray([x,6,z],[0,1,0],6),p=vertical(x,z,6,true);
 assert.ok(h && h.object.name==='VEIL vaulted roof',`unexpected mesh ${h?.object.geometry.type}`);
 assert.ok(p.y+.2<=h.point.y+.01,`crossed roof ${p.toArray()}`);
 assert.ok(h.point.y-(p.y+.2)<.22,`roof blocked open space ${p.toArray()}, mesh ${h.point.toArray()}`);
});

test('each visible solid detail is covered by the indexed flight obstacles',()=>{
  const asset=createVeilPavilion();asset.group.updateMatrixWorld(true);
  const boxes=[...asset.colliders.map(b=>({...b,minY:0,maxY:b.flightMaxY})),...asset.layerColliders];
  const inside=(b,p)=>p.x>=b.minX-1e-4&&p.x<=b.maxX+1e-4&&p.z>=b.minZ-1e-4&&p.z<=b.maxZ+1e-4&&p.y>=b.minY-1e-4&&p.y<=b.maxY+1e-4;
  const instance=new THREE.Matrix4(),transform=new THREE.Matrix4(),points=[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()],center=new THREE.Vector3();
  let checked=0;
  asset.group.traverse(mesh=>{
    if(!mesh.isMesh || mesh.geometry.type==='PlaneGeometry')return;
    const position=mesh.geometry.getAttribute('position'),indices=mesh.geometry.index,count=indices?indices.count:position.count;
    for(let n=0;n<(mesh.isInstancedMesh?mesh.count:1);n++){
      if(mesh.isInstancedMesh)mesh.getMatrixAt(n,instance);else instance.identity();transform.multiplyMatrices(mesh.matrixWorld,instance);
      for(let i=0;i<count;i+=3){
        for(let j=0;j<3;j++)points[j].fromBufferAttribute(position,indices?indices.getX(i+j):i+j).applyMatrix4(transform);
        center.copy(points[0]).add(points[1]).add(points[2]).multiplyScalar(1/3);
        for(const p of [...points,center]){
          if(p.y<=.04)continue;checked++;
          assert.ok(boxes.some(b=>inside(b,p)),`uncovered ${mesh.geometry.type} at ${p.toArray()}`);
        }
      }
    }
  });
  assert.ok(checked>10000,`incomplete geometry sampling: ${checked}`);
  for(const b of asset.layerColliders){
    const x=site.x-(b.minX+b.maxX)/2,z=site.z-(b.minZ+b.maxZ)/2;
    assert.ok(city.nearbyLayerObstacles(x,z,b.minY,b.maxY).some(o=>o.flightSweep && Math.abs(o.minX-(site.x-b.maxX))<1e-5 && Math.abs(o.maxX-(site.x-b.minX))<1e-5 && Math.abs(o.minZ-(site.z-b.maxZ))<1e-5 && Math.abs(o.maxZ-(site.z-b.minZ))<1e-5 && Math.abs(o.minY-b.minY)<1e-5 && Math.abs(o.maxY-b.maxY)<1e-5),`unindexed layer ${JSON.stringify(b)}`);
  }
});
test('entrance lintel and canopy light block ascent on visible faces',()=>{
 for(const [x,z,target] of [[site.x,site.z-9.2,3.345],[site.x,site.z-9.5,3.3875]]){
  const hit=ray([x,2.5,z],[0,1,0],3),p=vertical(x,z,2.5,true);
  assert.ok(hit && Math.abs(hit.point.y-target)<.002,`unexpected overhead mesh ${hit?.point.toArray()}`);
  assert.ok(p.y+.2<=hit.point.y+.002,`crossed entry overhead: ${p.toArray()}`);
 }
});
test('VEIL and VIA remain connected and glass interaction cycles',async()=>{
 const {VIA_HALL}=await import('../src/city/via-rest-hall.js'),{createRoadRouter}=await import('../src/city/road-routing.js'),router=createRoadRouter(city);
 for(const [a,b] of [[site,VIA_HALL],[VIA_HALL,site]]){
  const route=router.route({x:a.entranceX,z:a.entranceZ},{x:b.entranceX,z:b.entranceZ},'walk');assert.ok(route.ok,route.reason);
  const {isWalkable}=await import('../src/city/navigation.js');
  for(let i=1;i<route.path.length;i++){const a=route.path[i-1],b=route.path[i],n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.25));
   for(let j=0;j<=n;j++){const x=THREE.MathUtils.lerp(a.x,b.x,j/n),z=THREE.MathUtils.lerp(a.z,b.z,j/n),fixed=city.nearbyObstacles(x,z).filter(o=>!['vehicle','player-vehicle','pedestrian'].includes(o.kind));assert.ok(isWalkable(x,z,fixed,city.limit),`blocked route ${x},${z}`);}
  }
 }
 controls.position.set(site.x,3.2,site.z+.5);assert.equal(controls.toggleFlight(),true);controls.position.set(site.x,1.7,site.z+.5);
 assert.equal(controls.toggleDrive(),true);assert.match(controls.state.driveNotice,/遮阳/);assert.equal(controls.toggleDrive(),true);assert.match(controls.state.driveNotice,/隐私/);assert.equal(controls.toggleDrive(),true);assert.match(controls.state.driveNotice,/透光/);
});
