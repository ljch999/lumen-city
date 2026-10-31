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
const {createHelioTower}=await import('../src/city/buildings.js'),{HELIO_ENERGY:site}=await import('../src/city/helio-energy.js');
const model=createHelioTower().group;model.position.set(site.x,0,site.z);model.updateMatrixWorld(true);
model.traverse(o=>{if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material])m.side=THREE.DoubleSide;});
const ray=(o,d,n=40)=>new THREE.Raycaster(new THREE.Vector3(...o),new THREE.Vector3(...d),0,n).intersectObject(model,true).find(h=>h.object.geometry.type!=='PlaneGeometry');
function vertical(x,z,y,up=false){controls.clearInput();controls.position.set(x,y,z);controls.state.flySpeed=120;controls.setVertical(up?1:-1);for(let i=0;i<3;i++)controls.update(.05);controls.setVertical(0);return controls.position.clone();}
test('lobby windows and rear wall stop flight before visible surface',()=>{
 const cases=[[[site.x+6,2.5,site.z+14],[0,0,-1],0],[[site.x,2.5,site.z-14],[0,0,1],Math.PI],[[site.x-14,2.5,site.z],[1,0,0],-Math.PI/2],[[site.x+14,2.5,site.z],[-1,0,0],Math.PI/2]];
 for(const [o,d,yaw] of cases){const h=ray(o,d),p=fly(o,yaw,2,120);assert.ok(h,`missing wall ${o}`);const dist=p.clone().sub(new THREE.Vector3(...o)).dot(new THREE.Vector3(...d));assert.ok(dist<=h.distance-PLAYER_RADIUS+.03,`crossed wall ${o} h=${h.point.toArray()} p=${p.toArray()}`);}
});
test('lobby roof and upper tower facades block flight',()=>{
 const h=ray([site.x,12,site.z],[0,-1,0]),p=vertical(site.x,site.z,12);assert.ok(h);assert.ok(p.y>=h.point.y+1.7-.02,`crossed roof ${p.toArray()} h=${h.point.toArray()}`);
 for(const lx of [-5.2,5.2]){const o=[site.x+lx,15,site.z+12],g=ray(o,[0,0,-1]),q=fly(o,0,2,120);assert.ok(g);assert.ok(q.z>=g.point.z+PLAYER_RADIUS-.03,`crossed tower ${q.toArray()} h=${g.point.toArray()}`);}
});
test('physical energy exhibits stop the player and entry stays open',()=>{
 const o=[site.x-5.4,1.6,site.z+3],h=ray(o,[0,0,-1]),p=fly(o,0,2,120);assert.ok(h);assert.ok(p.z>=h.point.z+PLAYER_RADIUS-.03,`crossed exhibit h=${h.point.toArray()} p=${p.toArray()}`);
 for(const dx of [-1.2,0,1.2]){const a=fly([site.x+dx,2.4,site.z+14],0,12,12),b=fly([site.x+dx,2.4,site.z+6],Math.PI,12,12);assert.ok(a.z<site.z+7,`entry ${a.toArray()}`);assert.ok(b.z>site.z+11,`exit ${b.toArray()}`);}
});
test('nine lobby lights and entrance canopy light stop ascent at visible surfaces',()=>{
 for(const lx of [-7,0,7])for(const lz of [-6,0,6]){const x=site.x+lx,z=site.z+lz,h=ray([x,3,z],[0,1,0],3),p=vertical(x,z,3,true);assert.ok(h && h.object.name==='Helio ceiling light',`missing lamp ${lx},${lz} ${h?.object.name}`);assert.ok(p.y+.2<=h.point.y+.002,`crossed light ${lx},${lz} h=${h.point.toArray()} p=${p.toArray()}`);}
 const x=site.x,z=site.z+10.8,h=ray([x,2.5,z],[0,1,0],3),p=vertical(x,z,2.5,true);assert.ok(h && h.object.name==='Helio canopy light');assert.ok(p.y+.2<=h.point.y+.002,`crossed canopy light h=${h.point.toArray()} p=${p.toArray()}`);
});
test('the open air between towers remains traversable below the bridge',()=>{
 const o=[site.x,12,site.z+12],h=ray(o,[0,0,-1],20),p=fly(o,0,2,120);assert.ok(!h,`gap has visible obstacle ${h?.point.toArray()}`);assert.ok(p.z<site.z+1,`gap blocked ${p.toArray()}`);
});

test('both sides of the tower gap remain clear for the player body',()=>{
 for(const lx of [-0.65,0.65]){
  const o=[site.x+lx,12,site.z+12];
  for(const y of [10.3,11,12,12.2])for(const dx of [-PLAYER_RADIUS,0,PLAYER_RADIUS])
   assert.equal(ray([o[0]+dx,y,o[2]],[0,0,-1],18),undefined,`gap contains visible geometry at ${lx},${y},${dx}`);
  const p=fly(o,0,3,120);
  assert.ok(Math.abs(p.x-o[0])<0.01 && o[2]-p.z>17.99,`clear tower gap pushed player to ${p.toArray()}`);
 }
});

test('front glass stops the player at its surface rather than the wider sill',()=>{
 for(const lx of [5,7]){
  const o=[site.x+lx,2.2,site.z+14],h=ray(o,[0,0,-1]),p=fly(o,0,2,120);
  assert.ok(h && h.object.name==='Helio front glazing');
  const clearance=p.z-h.point.z;
  assert.ok(clearance>=PLAYER_RADIUS-0.002 && clearance<=PLAYER_RADIUS+0.01,`front glass clearance ${clearance}`);
 }
});

test('third-person flight camera stops at the real upper tower facade',()=>{
 controls.clearInput();controls.state.view='third';controls.state.yaw=Math.PI;controls.state.pitch=0;controls.state.followDistance=6.5;
 for(const lx of [-5.2,5.2]){
  const origin=[site.x+lx,20,site.z+7.5],h=ray(origin,[0,0,-1]);assert.ok(h,`missing tower at ${lx}`);
  controls.position.set(...origin);controls.update(0);
  assert.ok(camera.position.z>h.point.z,`camera crossed the tower facade at ${camera.position.toArray()}`);
 }
 controls.state.view='first';
});

test('each visible solid detail is covered by the indexed flight obstacles',()=>{
  const asset=createHelioTower();asset.group.updateMatrixWorld(true);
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
  assert.ok(checked>5000,`incomplete geometry sampling: ${checked}`);
  for(const b of asset.layerColliders){
    const x=site.x+(b.minX+b.maxX)/2,z=site.z+(b.minZ+b.maxZ)/2;
    assert.ok(city.nearbyLayerObstacles(x,z,b.minY,b.maxY).some(o=>o.flightSweep && Math.abs(o.minX-(site.x+b.minX))<1e-5 && Math.abs(o.maxX-(site.x+b.maxX))<1e-5 && Math.abs(o.minZ-(site.z+b.minZ))<1e-5 && Math.abs(o.maxZ-(site.z+b.maxZ))<1e-5 && Math.abs(o.minY-b.minY)<1e-5 && Math.abs(o.maxY-b.maxY)<1e-5),`unindexed layer ${JSON.stringify(b)}`);
  }
});
test('shorter tower crown keeps open air above its setback corner',()=>{
 const x=site.x+8.8,z=site.z+3.6,h=ray([x,45,z],[0,-1,0]),p=vertical(x,z,45);
 assert.ok(h && h.point.y<36,`unexpected solid geometry ${h?.point.toArray()}`);
 assert.ok(p.y>=h.point.y+1.7-.02 && p.y<=h.point.y+1.7+.2,`crown blocked open air: hit=${h.point.toArray()} p=${p.toArray()}`);
});
test('tapered crown blocks descent on actual faces while preserving nearby air',()=>{
 for(const [dx,dz] of [[0,0],[2,1],[-2,1],[1,-2]]){const x=site.x+5.2+dx,z=site.z+dz,h=ray([x,45,z],[0,-1,0]),p=vertical(x,z,45);assert.ok(h && h.object.geometry.type==='CylinderGeometry',`missing crown at ${dx},${dz}: ${h?.object.geometry.type}`);assert.ok(p.y>=h.point.y+1.7-.02 && p.y<=h.point.y+1.7+.55,`crown mismatch hit=${h.point.toArray()} p=${p.toArray()}`);}
});
test('crown setback allows descent when the player body clears the real sloped crown',()=>{
 for(const [dx,dz] of [[2.49,2.52],[2.4,2.6],[2.3,2.75],[2.6,2.49],[-2.49,2.52]]){
  const x=site.x+5.2+dx,z=site.z+dz,hits=[];
  for(let i=0;i<16;i+=1){const angle=i*Math.PI/8;const h=ray([x+PLAYER_RADIUS*Math.cos(angle),45,z+PLAYER_RADIUS*Math.sin(angle)],[0,-1,0],15);assert.ok(h);hits.push(h.point.y);}
  const highest=Math.max(...hits),p=vertical(x,z,45),feet=p.y-1.7;
  assert.ok(highest<37.64 && feet>=highest-0.002 && feet<=highest+0.075,`crown falsely blocked clear air at ${dx},${dz}: ${feet} vs ${highest}`);
 }
});
test('open lamp gaps and front aisle retain air',()=>{
 const x=site.x+2,z=site.z,h=ray([x,3,z],[0,1,0]),p=vertical(x,z,3,true);assert.ok(h && h.object.name==='Helio ceiling');assert.ok(Math.abs(p.y+.2-h.point.y)<.005,`light gap blocked: ${p.toArray()}`);
});
test('energy control remains reachable and changes mode',()=>{
 controls.position.set(site.x,2.8,site.z+6);assert.equal(controls.toggleFlight(),true);controls.position.set(site.x,1.7,site.z-5.45);
 assert.equal(controls.toggleDrive(),true);assert.match(controls.state.driveNotice,/储能电池/);assert.equal(controls.toggleDrive(),true);assert.match(controls.state.driveNotice,/太阳能/);assert.equal(controls.toggleFlight(),true);
});
test('the mapped site keeps its actual orientation and entrance walkway',async()=>{
 const record=city.buildings.find(r=>r.type==='helioEnergy');assert.ok(record);assert.deepEqual([record.x,record.z,record.rotation,record.scaleX,record.scaleY,record.scaleZ],[site.x,site.z,0,1,1,1]);
 const {HELIO_NAVIGATION_ROUTES}=await import('../src/city/helio-energy.js'),{isWalkable}=await import('../src/city/navigation.js');
 for(const route of HELIO_NAVIGATION_ROUTES)for(let i=1;i<route.length;i++){const a=route[i-1],b=route[i],n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.25));for(let j=0;j<=n;j++){const x=THREE.MathUtils.lerp(a.x,b.x,j/n),z=THREE.MathUtils.lerp(a.z,b.z,j/n),fixed=city.nearbyObstacles(x,z).filter(o=>!['vehicle','player-vehicle','pedestrian'].includes(o.kind));assert.ok(isWalkable(x,z,fixed,city.limit),`blocked entrance walkway ${x},${z}`);}}
});
test('tall tower setback corner leaves the space above the main tower open',()=>{
 const x=site.x-5.2+3.86,z=site.z+4.6,h=ray([x,55,z],[0,-1,0]),p=vertical(x,z,55);
 assert.ok(h && h.point.y<45,`unexpected actual roof ${h?.point.toArray()}`);
 assert.ok(p.y>=h.point.y+1.7-.02 && p.y<=h.point.y+1.7+.3,`tall setback air blocked: hit=${h.point.toArray()} p=${p.toArray()}`);
});
test('tall rooftop equipment and elevated bridge block actual flight',()=>{
 const roof=model.getObjectByName('plant enclosure');assert.ok(roof);const bounds=new THREE.Box3().setFromObject(roof),center=bounds.getCenter(new THREE.Vector3());
 const h=ray([center.x,55,center.z],[0,-1,0]),p=vertical(center.x,center.z,55);assert.ok(h && h.point.y>49);assert.ok(p.y>=h.point.y+1.7-.02 && p.y<=h.point.y+1.7+.2,`crossed equipment h=${h.point.toArray()} p=${p.toArray()}`);
 const o=[site.x,24,site.z+8],g=ray(o,[0,0,-1]),q=fly(o,0,2,120);assert.ok(g,`bridge missing`);assert.ok(q.z>=g.point.z+PLAYER_RADIUS-.03,`crossed bridge ${q.toArray()} hit=${g.point.toArray()}`);
});
