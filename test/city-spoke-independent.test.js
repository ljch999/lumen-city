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
const {createSpokeCycle,SPOKE_CYCLE:site}=await import('../src/city/spoke-cycle.js');
const asset=createSpokeCycle();asset.group.updateMatrixWorld(true);
test('the nine distinct lamps agree with real instance geometry and layers',()=>{
 const lamps=[],matrix=new THREE.Matrix4(),transform=new THREE.Matrix4();
 asset.group.traverse(o=>{if(!o.isInstancedMesh || o.material.emissive?.getHex()!==0xb0d5c6)return;o.geometry.computeBoundingBox();
  for(let i=0;i<o.count;i++){o.getMatrixAt(i,matrix);transform.multiplyMatrices(o.matrixWorld,matrix);const b=o.geometry.boundingBox.clone().applyMatrix4(transform),s=b.getSize(new THREE.Vector3());
  if(Math.abs(s.x-2.6)<1e-4 && Math.abs(s.y-.035)<1e-4 && Math.abs(s.z-.14)<1e-4 && Math.abs(b.min.y-6.0225)<1e-4)lamps.push(b);
 }});
 assert.equal(lamps.length,9);
 for(const v of lamps)assert.equal(asset.layerColliders.filter(b=>Math.abs(b.minX-v.min.x)<1e-5&&Math.abs(b.maxX-v.max.x)<1e-5&&Math.abs(b.minZ-v.min.z)<1e-5&&Math.abs(b.maxZ-v.max.z)<1e-5&&Math.abs(b.minY-v.min.y)<1e-5&&Math.abs(b.maxY-v.max.y)<1e-5).length,1);
});
test('player can cross both ways through three positions in the open door',()=>{
 for(const offset of [-1.6,0,1.6]){
  const entry=fly([site.x+offset,2.4,site.z-12],Math.PI,12,12);assert.ok(entry.z>site.z-5,`entry ${offset}: ${entry.toArray()}`);
  const exit=fly([site.x+offset,2.4,site.z-5.5],0,12,12);assert.ok(exit.z<site.z-11,`exit ${offset}: ${exit.toArray()}`);
 }
});
test('air above bench stays open and a real roof gap admits ascent',()=>{
 const p=fly([site.x-2,3.1,site.z+3.3],Math.PI/2,10,12);assert.ok(p.x<site.x-6.5,`air above bench blocked: ${p.toArray()}`);
 controls.clearInput();controls.position.set(site.x-2.5,4,site.z-2.5);controls.state.flySpeed=120;controls.setVertical(1);for(let i=0;i<2;i++)controls.update(.05);controls.setVertical(0);
 assert.ok(controls.position.y>=6.15-.2-.002,`lamp gap blocked ${controls.position.toArray()}`);
});
test('adjacent WEAVE route and bicycle inspection interaction remain accessible',async()=>{
 const {WEAVE_WORKSHOP}=await import('../src/city/weave-workshop.js'),{createRoadRouter}=await import('../src/city/road-routing.js');
 const route=createRoadRouter(city).route({x:site.entranceX,z:site.entranceZ},{x:WEAVE_WORKSHOP.entranceX,z:WEAVE_WORKSHOP.entranceZ},'walk');assert.ok(route.ok,route.reason);
 const {isWalkable}=await import('../src/city/navigation.js');
 for(let i=1;i<route.path.length;i++){const a=route.path[i-1],b=route.path[i],steps=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.25));
  for(let j=0;j<=steps;j++){const x=THREE.MathUtils.lerp(a.x,b.x,j/steps),z=THREE.MathUtils.lerp(a.z,b.z,j/steps);
   const fixed=city.nearbyObstacles(x,z).filter(o=>!['vehicle','player-vehicle','pedestrian'].includes(o.kind));
   assert.ok(isWalkable(x,z,fixed,city.limit),`blocked route at ${x},${z}`);
  }
 }
 controls.position.set(site.x,3.2,site.z-.5);assert.equal(controls.toggleFlight(),true);controls.position.set(site.x,1.7,site.z-.5);
 assert.equal(controls.toggleDrive(),true);assert.match(controls.state.driveNotice,/刹车/);assert.equal(controls.toggleDrive(),true);assert.match(controls.state.driveNotice,/车灯/);
});
test('repair bench and four exterior surfaces block against actual model hits',()=>{
 const model=createSpokeCycle().group;model.position.set(site.x,0,site.z);model.rotation.y=Math.PI;model.updateMatrixWorld(true);
 model.traverse(o=>{if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material])m.side=THREE.DoubleSide;});
 const cases=[
  {start:[site.x+5.75,2.5,site.z-14],dir:[0,0,1],yaw:Math.PI},
  {start:[site.x,2.5,site.z+14],dir:[0,0,-1],yaw:0},
  {start:[site.x-14,2.5,site.z],dir:[1,0,0],yaw:-Math.PI/2},
  {start:[site.x+14,2.5,site.z],dir:[-1,0,0],yaw:Math.PI/2},
  {start:[site.x-1,2.5,site.z+3.3],rayStart:[site.x-1,.85,site.z+3.3],dir:[-1,0,0],yaw:Math.PI/2},
 ];
 for(const {start,rayStart=start,dir,yaw} of cases){const v=new THREE.Vector3(...dir),hit=new THREE.Raycaster(new THREE.Vector3(...rayStart),v,0,12).intersectObject(model,true)[0];assert.ok(hit,`missing ${start}`);const p=fly(start,yaw,2,120),moved=p.clone().sub(new THREE.Vector3(...start)).dot(v);assert.ok(moved<=hit.distance-PLAYER_RADIUS+.04,`crossed ${start} hit=${hit.point.toArray()} p=${p.toArray()}`);}
});

test('each visible solid detail is covered by the indexed flight obstacles',()=>{
  const asset=createSpokeCycle();asset.group.updateMatrixWorld(true);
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
  assert.ok(checked>90000,`incomplete geometry sampling: ${checked}`);
  for(const b of asset.layerColliders){
    const x=site.x-(b.minX+b.maxX)/2,z=site.z-(b.minZ+b.maxZ)/2;
    assert.ok(city.nearbyLayerObstacles(x,z,b.minY,b.maxY).some(o=>o.flightSweep && Math.abs(o.minX-(site.x-b.maxX))<1e-5 && Math.abs(o.maxX-(site.x-b.minX))<1e-5 && Math.abs(o.minZ-(site.z-b.maxZ))<1e-5 && Math.abs(o.maxZ-(site.z-b.minZ))<1e-5 && Math.abs(o.minY-b.minY)<1e-5 && Math.abs(o.maxY-b.maxY)<1e-5),`unindexed layer ${JSON.stringify(b)}`);
  }
});
