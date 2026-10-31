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
const site={x:337.5,z:292.5};
const {createSpokeCycle}=await import('../src/city/spoke-cycle.js');
const model=createSpokeCycle().group;model.position.set(site.x,0,site.z);model.rotation.y=Math.PI;model.updateMatrixWorld(true);
model.traverse(o=>{if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material])m.side=THREE.DoubleSide;});
const ray=(o,d,n)=>new THREE.Raycaster(new THREE.Vector3(...o),new THREE.Vector3(...d),0,n).intersectObject(model,true)[0];
function descend(x,z,y){controls.clearInput();controls.state.flySpeed=120;controls.position.set(x,y,z);controls.setVertical(-1);for(let i=0;i<5;i++)controls.update(.05);controls.setVertical(0);return controls.position.clone();}
test('flight stops before the real front window',()=>{const origin=[site.x-5.75,2.5,site.z-14],hit=ray(origin,[0,0,1],8),p=fly(origin,Math.PI,3,120);assert.ok(hit && Math.abs(hit.point.z-(site.z-9.18))<.2);assert.ok(p.z<=hit.point.z-PLAYER_RADIUS+.02,`crossed glass: ${p.toArray()} hit ${hit.point.toArray()}`);});
test('flight lands on the real main roof',()=>{const x=site.x-5.5,z=site.z,hit=ray([x,10,z],[0,-1,0],7),p=descend(x,z,10);assert.ok(hit && Math.abs(hit.point.y-6.38)<.02);assert.ok(p.y>=hit.point.y+1.7-.02,`crossed roof: ${p.toArray()} hit ${hit.point.toArray()}`);});
test('flight meets the real workbench edge',()=>{const origin=[site.x-1,2.5,site.z+3.3],hit=ray([origin[0],.85,origin[2]],[-1,0,0],5),p=fly(origin,Math.PI/2,3,120);assert.ok(hit && Math.abs(hit.point.x-(site.x-2.7))<.05);assert.ok(p.x>=hit.point.x+PLAYER_RADIUS-.02,`crossed bench: ${p.toArray()} hit ${hit.point.toArray()}`);});
test('flight can enter and use the open aisle',()=>{const p=fly([site.x,2.4,site.z-13],Math.PI,16,12);assert.ok(p.z>site.z-5,`entrance blocked: ${p.toArray()}`);});

test('flight meets the visible central facade above the entrance canopy',()=>{
  const origin=[site.x,5.6,site.z-13],hit=ray(origin,[0,0,1],6),p=fly(origin,Math.PI,3,120);
  assert.ok(hit && Math.abs(hit.point.z-(site.z-9.25))<.15);
  assert.ok(p.z<=site.z-9.25-PLAYER_RADIUS+.02,`crossed upper facade ${p.toArray()}`);
});
test('flight stops below each real ceiling strip while the nearby gap remains open',()=>{
  for(const x of [-5,0,5]) for(const z of [-5,0,5]) {
    const wx=site.x-x,wz=site.z-z, hit=ray([wx,4,wz],[0,1,0],3);
    assert.ok(hit && Math.abs(hit.point.y-6.0225)<.002,`missing lamp ${x},${z}`);
    controls.clearInput();controls.position.set(wx,4,wz);controls.state.flySpeed=120;controls.setVertical(1);
    for(let i=0;i<2;i++)controls.update(.05);controls.setVertical(0);
    assert.ok(controls.position.y<=hit.point.y-.2+.002,`crossed lamp ${x},${z}: ${controls.position.toArray()}`);
  }
  controls.clearInput();controls.position.set(site.x-2.5,4,site.z-2.5);controls.state.flySpeed=120;controls.setVertical(1);
  for(let i=0;i<2;i++)controls.update(.05);controls.setVertical(0);
  assert.ok(controls.position.y>6.0225-.2+.05,`empty ceiling gap blocked ${controls.position.toArray()}`);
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
