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
const {createAtlasTower,ATLAS_TOWER:site}=await import('../src/city/atlas-tower.js');
const model=createAtlasTower().group;model.position.set(site.x,0,site.z);model.rotation.y=Math.PI;model.updateMatrixWorld(true);
model.traverse(o=>{if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material])m.side=THREE.DoubleSide;});
const ray=(o,d,n=40)=>new THREE.Raycaster(new THREE.Vector3(...o),new THREE.Vector3(...d),0,n).intersectObject(model,true).find(h=>h.object.geometry.type!=='PlaneGeometry');
function vertical(x,z,y,up=false){controls.clearInput();controls.position.set(x,y,z);controls.state.flySpeed=120;controls.setVertical(up?1:-1);for(let i=0;i<3;i++)controls.update(.05);controls.setVertical(0);return controls.position.clone();}
test('inside the roof crown descends to the actual deck through open air',()=>{
 const x=site.x-2.3,z=site.z+.8,h=ray([x,42,z],[0,-1,0]),p=vertical(x,z,42);
 assert.ok(h&&Math.abs(h.point.y-34.25)<.002,`unexpected roof surface ${h?.point.toArray()}`);
 assert.ok(p.y>=h.point.y+1.7-.01 && p.y<=h.point.y+1.7+.03,`roof crown air blocked: mesh=${h.point.toArray()} player=${p.toArray()}`);
});
test('real crown ring, mast and corner pillars stop descending flight',()=>{
 const cases=[{x:site.x-5.5,z:site.z+1.8,y:36.18,type:'TorusGeometry'},{x:site.x-2.3,z:site.z+1.8,y:38.3,type:'BoxGeometry'},{x:site.x-4.8,z:site.z-.7,y:36.15,type:'BoxGeometry'}];
 for(const c of cases){const h=ray([c.x,42,c.z],[0,-1,0]),p=vertical(c.x,c.z,42);assert.ok(h && h.object.geometry.type===c.type && Math.abs(h.point.y-c.y)<.02,`missing ${c.type} ${h?.point.toArray()}`);assert.ok(p.y>=h.point.y+1.7-.01 && p.y<=h.point.y+1.7+.08,`crossed or overblocked ${c.type} hit=${h.point.toArray()} p=${p.toArray()}`);}
});
test('ground and gallery lamps stop ascent while their gaps remain open',()=>{
 for(const [xs,zs,y] of [[[-2,2,6],[-6,0,6],1.7],[[-5,0,5],[-5,0,5],5.2]])for(const lx of xs)for(const lz of zs){const x=site.x-lx,z=site.z-lz,h=ray([x,y,z],[0,1,0]),p=vertical(x,z,y,true);assert.ok(h,`missing lamp ${lx},${lz}`);assert.ok(p.y+.2<=h.point.y+.002,`crossed lamp ${lx},${lz} hit=${h.point.toArray()} p=${p.toArray()}`);}
 const x=site.x+1,z=site.z+2,h=ray([x,1.7,z],[0,1,0]),p=vertical(x,z,1.7,true);assert.ok(h && h.point.y>3);assert.ok(p.y+.2>3,`ground lamp gap blocked ${p.toArray()}`);
});
test('stairwell, upper gallery aisle and front door remain open',()=>{
 let p=vertical(site.x+7.9,site.z,3,true);assert.ok(p.y>7.8,`stairwell blocked ${p.toArray()}`);
 p=fly([site.x,4.9,site.z-6.3],Math.PI,2,120);assert.ok(p.z>site.z+4,`gallery aisle blocked ${p.toArray()}`);
 for(const dx of [-1.3,0,1.3]){p=fly([site.x+dx,1.7,site.z-14],Math.PI,12,12);assert.ok(p.z>site.z-7,`front door blocked ${dx}: ${p.toArray()}`);}
});
test('walking both stair flights reaches and leaves the gallery',()=>{
 controls.position.set(site.x,2.5,site.z-7);assert.equal(controls.toggleFlight(),true);
 function walk(lx,lz){const x=site.x-lx,z=site.z-lz;key('keydown','KeyW');for(let t=0;t<800&&Math.hypot(x-controls.position.x,z-controls.position.z)>.11;t++){controls.state.yaw=Math.atan2(controls.position.x-x,controls.position.z-z);controls.update(.02);}key('keyup','KeyW');assert.ok(Math.hypot(x-controls.position.x,z-controls.position.z)<=.11,`stair path ${lx},${lz}: ${controls.position.toArray()}`);}
 for(const [x,z] of [[0,7],[-7.9,7],[-7.9,-4],[-5.3,-4],[-5.3,6.3],[0,6.3],[0,-5]])walk(x,z);
 assert.ok(Math.abs(controls.position.y-4.9)<.02,`wrong gallery height ${controls.position.toArray()}`);
 for(const [x,z] of [[0,6.3],[-5.3,6.3],[-5.3,-4],[-7.9,-4],[-7.9,7],[0,7],[0,10.25]])walk(x,z);
 assert.ok(Math.abs(controls.position.y-1.7)<.02,`wrong exit height ${controls.position.toArray()}`);
});

test('each visible solid detail is covered by the indexed flight obstacles',()=>{
  const asset=createAtlasTower();asset.group.updateMatrixWorld(true);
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
  assert.ok(checked>23000,`incomplete geometry sampling: ${checked}`);
  for(const b of asset.layerColliders){
    const x=site.x-(b.minX+b.maxX)/2,z=site.z-(b.minZ+b.maxZ)/2;
    assert.ok(city.nearbyLayerObstacles(x,z,b.minY,b.maxY).some(o=>o.flightSweep && Math.abs(o.minX-(site.x-b.maxX))<1e-5 && Math.abs(o.maxX-(site.x-b.minX))<1e-5 && Math.abs(o.minZ-(site.z-b.maxZ))<1e-5 && Math.abs(o.maxZ-(site.z-b.minZ))<1e-5 && Math.abs(o.minY-b.minY)<1e-5 && Math.abs(o.maxY-b.maxY)<1e-5),`unindexed layer ${JSON.stringify(b)}`);
  }
});
