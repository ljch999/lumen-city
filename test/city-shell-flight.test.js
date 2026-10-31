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
const {createShellStation,SHELL_STATION:site}=await import('../src/city/shell-station.js');
const model=createShellStation().group;model.position.set(site.x,0,site.z);model.rotation.y=Math.PI;model.updateMatrixWorld(true);
model.traverse(o=>{if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material])m.side=THREE.DoubleSide;});
const ray=(o,d,n=25)=>new THREE.Raycaster(new THREE.Vector3(...o),new THREE.Vector3(...d),0,n).intersectObject(model,true).find(hit=>hit.object.geometry.type!=='PlaneGeometry');
function vertical(x,z,y,up=false){controls.clearInput();controls.position.set(x,y,z);controls.state.flySpeed=120;controls.setVertical(up?1:-1);for(let i=0;i<3;i++)controls.update(.05);controls.setVertical(0);return controls.position.clone();}
test('exterior walls stop the player before visible mesh',()=>{
 const cases=[[[site.x+5.7,2.5,site.z-14],[0,0,1],Math.PI],[[site.x,2.5,site.z+14],[0,0,-1],0],[[site.x-14,2.5,site.z],[1,0,0],-Math.PI/2],[[site.x+14,2.5,site.z],[-1,0,0],Math.PI/2]];
 for(const [o,d,yaw] of cases){const h=ray(o,d),p=fly(o,yaw,2,120);assert.ok(h);const dist=p.clone().sub(new THREE.Vector3(...o)).dot(new THREE.Vector3(...d));assert.ok(dist<=h.distance-PLAYER_RADIUS+.03,`crossed ${o} hit=${h.point.toArray()} p=${p.toArray()}`);}
});
test('pitched roof stops descending flight at seven actual cross sections',()=>{
 for(const lx of [-8,-6,-3,0,3,6,8]){const x=site.x-lx,z=site.z,h=ray([x,12,z],[0,-1,0]),p=vertical(x,z,12);assert.ok(h,`missing roof ${lx}`);assert.ok(p.y>=h.point.y+1.7-.02,`crossed roof ${lx} hit=${h.point.toArray()} p=${p.toArray()}`);}
});
test('indoor lockers and changing screen stop flight',()=>{
 for(const [o,d,yaw] of [[[site.x+4,1.6,site.z+4],[0,0,1],Math.PI],[[site.x-5.3,2,site.z-3],[0,0,1],Math.PI]]){
 const h=ray(o,d,10),p=fly(o,yaw,2,120);assert.ok(h,`missing fixture ${o}`);const dist=p.clone().sub(new THREE.Vector3(...o)).dot(new THREE.Vector3(...d));assert.ok(dist<=h.distance-PLAYER_RADIUS+.03,`crossed fixture ${o} hit=${h.point.toArray()} p=${p.toArray()}`);}
});
test('front door remains reachable in both directions',()=>{
 for(const x of [-1.4,0,1.4]){const a=fly([site.x+x,2.4,site.z-13],Math.PI,12,12),b=fly([site.x+x,2.4,site.z-5],0,12,12);assert.ok(a.z>site.z-6,`entrance ${x} ${a.toArray()}`);assert.ok(b.z<site.z-10.5,`exit ${x} ${b.toArray()}`);}
});
test('all nine visible ceiling lights stop ascending flight',()=>{
 for(const lx of [-6,0,6])for(const lz of [-6,0,6]){const x=site.x-lx,z=site.z-lz,h=ray([x,4.55,z],[0,1,0],4),p=vertical(x,z,4.55,true);assert.ok(h && h.object.geometry.type==='BoxGeometry' && Math.abs(h.point.y-4.9325)<.002,`missing light ${lx},${lz}: ${h?.point.toArray()}`);assert.ok(p.y+.2<=h.point.y+.002,`crossed light ${lx},${lz} h=${h.point.toArray()} p=${p.toArray()}`);}
});
test('air above the central front roof remains open',()=>{
 const origin=[site.x,8,site.z-14],h=ray(origin,[0,0,1],18),p=fly(origin,Math.PI,12,12);
 assert.ok(!h,`unexpected visible obstacle ${h?.point.toArray()}`);assert.ok(p.z>site.z-7,`unseen front wall blocked air: ${p.toArray()}`);
});

test('each visible solid detail is covered by the indexed flight obstacles',()=>{
  const asset=createShellStation();asset.group.updateMatrixWorld(true);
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
  assert.ok(checked>8000,`incomplete geometry sampling: ${checked}`);
  for(const b of asset.layerColliders){
    const x=site.x-(b.minX+b.maxX)/2,z=site.z-(b.minZ+b.maxZ)/2;
    assert.ok(city.nearbyLayerObstacles(x,z,b.minY,b.maxY).some(o=>o.flightSweep && Math.abs(o.minX-(site.x-b.maxX))<1e-5 && Math.abs(o.maxX-(site.x-b.minX))<1e-5 && Math.abs(o.minZ-(site.z-b.maxZ))<1e-5 && Math.abs(o.maxZ-(site.z-b.minZ))<1e-5 && Math.abs(o.minY-b.minY)<1e-5 && Math.abs(o.maxY-b.maxY)<1e-5),`unindexed layer ${JSON.stringify(b)}`);
  }
});
test('both changing cubicles remain reachable and the locker demo still works',()=>{
 controls.position.set(site.x,2.5,site.z-7);assert.equal(controls.toggleFlight(),true);
 function walkLocal(lx,lz){const x=site.x-lx,z=site.z-lz;key('keydown','KeyW');for(let tick=0;tick<800 && Math.hypot(x-controls.position.x,z-controls.position.z)>.11;tick++){controls.state.yaw=Math.atan2(controls.position.x-x,controls.position.z-z);controls.update(.02);}key('keyup','KeyW');assert.ok(Math.hypot(x-controls.position.x,z-controls.position.z)<=.11,`blocked changing route ${lx},${lz}: ${controls.position.toArray()}`);}
 for(const [x,z] of [[0,3],[1.5,0],[1.5,-1.9],[4.2,-1.9],[4.2,-5.5],[4.2,-1.9],[7.5,-1.9],[7.5,-5.5],[7.5,-1.9],[1.5,-1.9],[1.5,0],[0,3],[0,10.25]])walkLocal(x,z);
 controls.position.set(site.x+2.2,1.7,site.z+4.5);assert.equal(controls.toggleDrive(),true);assert.match(controls.state.driveNotice,/打开/);assert.equal(controls.toggleDrive(),true);assert.match(controls.state.driveNotice,/关闭/);
 assert.equal(controls.toggleFlight(),true);
});
test('ATLAS route and rain shelter remain available',async()=>{
 const {ATLAS_TOWER}=await import('../src/city/atlas-tower.js'),{createRoadRouter}=await import('../src/city/road-routing.js'),{isWalkable}=await import('../src/city/navigation.js'),router=createRoadRouter(city);
 for(const [a,b] of [[site,ATLAS_TOWER],[ATLAS_TOWER,site]]){const route=router.route({x:a.entranceX,z:a.entranceZ},{x:b.entranceX,z:b.entranceZ},'walk');assert.ok(route.ok,route.reason);
  for(let i=1;i<route.path.length;i++){const a=route.path[i-1],b=route.path[i],n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.25));for(let j=0;j<=n;j++){const x=THREE.MathUtils.lerp(a.x,b.x,j/n),z=THREE.MathUtils.lerp(a.z,b.z,j/n),fixed=city.nearbyObstacles(x,z).filter(o=>!['vehicle','player-vehicle','pedestrian'].includes(o.kind));assert.ok(isWalkable(x,z,fixed,city.limit),`blocked route ${x},${z}`);}}
 }
 city.toggleWeather();for(const [x,z,sheltered] of [[site.x,site.z,true],[site.x,site.z-10,true],[site.x,site.z-12.5,false]]){camera.position.set(x,1.7,z);city.update(.5,.5,controls.position,camera.position,camera,camera.position);assert.equal(city.underRainRoof,sheltered,`bad shelter ${x},${z}`);}
});
test('the canopy lamp and front gable block at visible surfaces',()=>{
 const x=site.x,z=site.z-9.65,h=ray([x,2.4,z],[0,1,0],3),p=vertical(x,z,2.4,true);
 assert.ok(h && Math.abs(h.point.y-3.305)<.002,`missing canopy light ${h?.point.toArray()}`);assert.ok(p.y+.2<=h.point.y+.002,`crossed canopy light ${p.toArray()}`);
 const o=[site.x-6,6.2,site.z-14],g=ray(o,[0,0,1],8),q=fly(o,Math.PI,2,120);
 assert.ok(g && g.object.geometry.type==='ShapeGeometry',`missing visible gable ${g?.object.geometry.type}`);assert.ok(q.z<=g.point.z-PLAYER_RADIUS+.03,`crossed gable ${q.toArray()}`);
});

test('fixed locker doors stop flight at the visible surface rather than an oversized cabinet boundary',()=>{
 for(const localX of [-7,-5.8]){
  const o=[site.x-localX,1.7,site.z+4.5],h=ray(o,[0,0,1],8),p=fly(o,Math.PI,2,120);
  assert.ok(h,`missing visible locker at ${localX}`);
  const gap=h.point.z-p.z;
  assert.ok(gap>=PLAYER_RADIUS-.002&&gap<=PLAYER_RADIUS+.006,`locker ${localX} blocks at gap ${gap}`);
 }
});

test('the changing entrance sign stops the player before the visible plane',()=>{
 const o=[site.x-5.3,2,site.z-2],direction=new THREE.Vector3(0,0,1);
 const h=new THREE.Raycaster(new THREE.Vector3(...o),direction,0,8).intersectObject(model,true)[0];
 assert.ok(h && h.object.geometry.type==='PlaneGeometry',`missing visible changing sign: ${h?.point.toArray()}`);
 const p=fly(o,Math.PI,2,120),gap=h.point.z-p.z;
 assert.ok(gap>=PLAYER_RADIUS-.002&&gap<=PLAYER_RADIUS+.006,`changing sign contact gap ${gap}`);
});
