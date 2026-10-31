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
const {createSignalStudio,SIGNAL_STUDIO:site}=await import('../src/city/signal-studio.js');
const model=createSignalStudio().group;model.position.set(site.x,0,site.z);model.rotation.y=Math.PI;model.updateMatrixWorld(true);
model.traverse((o)=>{if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material])m.side=THREE.DoubleSide;});
const ray=(origin,dir,length=20)=>new THREE.Raycaster(new THREE.Vector3(...origin),new THREE.Vector3(...dir),0,length).intersectObject(model,true)[0];
function vertical(x,z,y,ascending=false){controls.clearInput();controls.position.set(x,y,z);controls.state.flySpeed=120;controls.setVertical(ascending?1:-1);for(let i=0;i<2;i++)controls.update(0.05);controls.setVertical(0);return controls.position.clone();}
test('four exterior walls block high speed flight before the actual surface',()=>{
 const cases=[[[site.x+6.4,3,site.z-14],[0,0,1],Math.PI],[[site.x,3,site.z+14],[0,0,-1],0],[[site.x-14,3,site.z],[1,0,0],-Math.PI/2],[[site.x+14,3,site.z+5],[-1,0,0],Math.PI/2]];
 for(const [origin,dir,yaw] of cases){const hit=ray(origin,dir),p=fly(origin,yaw,2,120);assert.ok(hit,`missing wall ${origin}`);const moved=p.clone().sub(new THREE.Vector3(...origin)).dot(new THREE.Vector3(...dir));assert.ok(moved<=hit.distance-PLAYER_RADIUS+0.03,`crossed wall ${origin} hit=${hit.point.toArray()} p=${p.toArray()}`);}
});
test('roof and nine visible ceiling lamps stop vertical flight',()=>{
 const x=site.x,z=site.z,hit=ray([x,12,z],[0,-1,0]),p=vertical(x,z,12);assert.ok(hit);assert.ok(p.y>=hit.point.y+1.7-0.02,`crossed roof hit=${hit.point.toArray()} p=${p.toArray()}`);
 for(const lx of [-6.5,0,6.5])for(const lz of [-6,0,6]){const wx=site.x-lx,wz=site.z-lz,h=ray([wx,5,wz],[0,1,0],2),q=vertical(wx,wz,5,true);assert.ok(h && Math.abs(h.point.y-5.665)<0.002,`missing lamp ${lx},${lz}`);assert.ok(q.y+0.2<=h.point.y+0.002,`crossed lamp ${lx},${lz} ${q.toArray()}`);}
});
test('recording booth glass and mixing equipment stop real flight',()=>{
 const cases=[[[site.x,2.5,site.z+4],[1,0,0],-Math.PI/2],[[site.x-2.6,1.5,site.z+1],[0,0,1],Math.PI],[[site.x+5,1.7,site.z],[0,0,1],Math.PI]];
 for(const [origin,dir,yaw] of cases){const hit=ray(origin,dir,10),p=fly(origin,yaw,2,120);assert.ok(hit,`missing fixture at ${origin}`);const moved=p.clone().sub(new THREE.Vector3(...origin)).dot(new THREE.Vector3(...dir));assert.ok(moved<=hit.distance-PLAYER_RADIUS+0.03,`crossed fixture ${origin} hit=${hit.point.toArray()} p=${p.toArray()}`);}
});
test('front entrance and booth doorway remain open in both directions',()=>{
 let p=fly([site.x,2.5,site.z-13],Math.PI,12,12);assert.ok(p.z>site.z-8.5,`front blocked ${p.toArray()}`);
 p=fly([site.x,2.5,site.z-2.85],-Math.PI/2,10,12);assert.ok(p.x>site.x+4,`booth entrance blocked ${p.toArray()}`);
 p=fly([site.x+4,2.5,site.z-2.85],Math.PI/2,10,12);assert.ok(p.x<site.x+0.5,`booth exit blocked ${p.toArray()}`);
});
test('real antenna and rooftop surfaces stop descent without filling adjacent air',()=>{
 let x=site.x-6.2,z=site.z+4,hit=ray([x,33,z],[0,-1,0]);assert.ok(hit && Math.abs(hit.point.y-28.82)<0.002);
 let p=vertical(x,z,33);assert.ok(p.y>=hit.point.y+1.7-0.002,`crossed antenna ${p.toArray()}`);
 x=site.x-7.7;hit=ray([x,33,z],[0,-1,0]);assert.ok(hit && Math.abs(hit.point.y-25.41)<0.002);
 p=vertical(x,z,33);assert.ok(p.y>=hit.point.y+1.7-0.002 && p.y<27.2,`antenna filled roof air ${p.toArray()}`);
});
test('space between ceiling lights remains open up to the real roof',()=>{
 const x=site.x-3.2,z=site.z,hit=ray([x,4,z],[0,1,0]);assert.ok(hit && Math.abs(hit.point.y-5.8)<0.002);
 const p=vertical(x,z,4,true);assert.ok(p.y>=5.8-0.2-0.002 && p.y<=5.8-0.2+0.002,`lamp gap blocked ${p.toArray()}`);
});
test('wall treatment and entrance lamp collision follow the actual mesh',()=>{
 let origin=[site.x+5.9,3,site.z+8],hit=ray(origin,[0,0,1],3),p=fly(origin,Math.PI,2,120);
 assert.ok(hit && Math.abs(hit.point.z-(site.z+8.815))<0.002,`missing acoustic strip ${hit?.point.toArray()}`);
 assert.ok(p.z<=hit.point.z-PLAYER_RADIUS+0.002,`crossed acoustic strip ${p.toArray()}`);
 const x=site.x,z=site.z-10;hit=ray([x,2.5,z],[0,1,0],3);assert.ok(hit && Math.abs(hit.point.y-3.9125)<0.002);
 p=vertical(x,z,2.5,true);assert.ok(p.y+0.2<=hit.point.y+0.002,`crossed canopy lamp ${p.toArray()}`);
});
test('plant foliage stops descent while nearby floor space is free',()=>{
 for(const localZ of [-7,7]){const x=site.x-9.65,z=site.z-localZ,hit=ray([x,4,z],[0,-1,0],3),p=vertical(x,z,4);
  assert.ok(hit && hit.object.geometry.type==='SphereGeometry',`missing visible foliage at ${z}`);
  assert.ok(p.y>=hit.point.y+1.7-0.002,`crossed foliage ${p.toArray()}`);
  const nearby=vertical(x+1.1,z,4);assert.ok(nearby.y<1.9,`plant blocked neighboring air ${nearby.toArray()}`);
 }
});
test('SIGNAL remains connected to HARBOR and its interactive waveform cycles',async()=>{
 const {HARBOR_STATION}=await import('../src/city/harbor-station.js'),{createRoadRouter}=await import('../src/city/road-routing.js');
 const route=createRoadRouter(city).route({x:site.entranceX,z:site.entranceZ},{x:HARBOR_STATION.entranceX,z:HARBOR_STATION.entranceZ},'walk');assert.ok(route.ok,route.reason);
 controls.position.set(site.x-0.8,3.2,site.z+2);assert.equal(controls.toggleFlight(),true);
 controls.position.set(site.x-0.8,1.7,site.z+2);assert.equal(controls.toggleDrive(),true);assert.match(controls.state.driveNotice,/音乐/);
 assert.equal(controls.toggleDrive(),true);assert.match(controls.state.driveNotice,/静音/);assert.equal(controls.toggleDrive(),true);assert.match(controls.state.driveNotice,/语音/);
 assert.equal(controls.toggleFlight(),true);
});
test('speaker drivers and mixer tabletop edges stop flight at visible geometry',()=>{
 let origin=[site.x+9.4,1.9,site.z+5.9],hit=ray(origin,[0,0,1],4),p=fly(origin,Math.PI,2,120);
 assert.ok(hit && hit.object.geometry.type==='CylinderGeometry',`missing speaker ${hit?.point.toArray()}`);
 assert.ok(p.z<=hit.point.z-PLAYER_RADIUS+0.002,`crossed speaker driver ${p.toArray()}`);
 origin=[site.x-9,1.33,site.z+3.6];hit=ray(origin,[1,0,0],5);p=fly(origin,-Math.PI/2,2,120);
 assert.ok(hit && hit.object.geometry.type==='BoxGeometry',`missing mixer table ${hit?.point.toArray()}`);
 assert.ok(p.x<=hit.point.x-PLAYER_RADIUS+0.002,`crossed mixer top ${p.toArray()}`);
});
test('the recording chairs stop descent on the visible backrest',()=>{
 for(const localZ of [-5.16,-0.84]){const x=site.x+6,z=site.z-localZ,hit=ray([x,3,z],[0,-1,0],3),p=vertical(x,z,3);
  assert.ok(hit && Math.abs(hit.point.y-1.175)<0.002,`missing chair ${hit?.point.toArray()}`);
  assert.ok(p.y>=hit.point.y+1.7-0.002,`crossed chair backrest ${p.toArray()}`);
 }
});
test('booth lintel stops ascent at its exact lower face without closing the doorway',()=>{
 const x=site.x+1.8,z=site.z-2.85,hit=ray([x,3,z],[0,1,0],3);
 assert.ok(hit && Math.abs(hit.point.y-4.445)<0.001,`missing lintel ${hit?.point.toArray()}`);
 const p=vertical(x,z,3,true);assert.ok(p.y+0.2<=hit.point.y+0.002,`head crossed lintel ${p.toArray()}`);
 const door=fly([site.x,2.5,z],-Math.PI/2,10,12);assert.ok(door.x>site.x+4,`doorway blocked ${door.toArray()}`);
});

test('each visible solid detail is covered by the indexed flight obstacles',()=>{
  const asset=createSignalStudio();asset.group.updateMatrixWorld(true);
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
  assert.ok(checked>50000,`incomplete geometry sampling: ${checked}`);
  for(const b of asset.layerColliders){
    const x=site.x-(b.minX+b.maxX)/2,z=site.z-(b.minZ+b.maxZ)/2;
    assert.ok(city.nearbyLayerObstacles(x,z,b.minY,b.maxY).some(o=>o.flightSweep && Math.abs(o.minX-(site.x-b.maxX))<1e-5 && Math.abs(o.maxX-(site.x-b.minX))<1e-5 && Math.abs(o.minZ-(site.z-b.maxZ))<1e-5 && Math.abs(o.maxZ-(site.z-b.minZ))<1e-5 && Math.abs(o.minY-b.minY)<1e-5 && Math.abs(o.maxY-b.maxY)<1e-5),`unindexed layer ${JSON.stringify(b)}`);
  }
});
