import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { preloadTestAvatar } from './character-fixture.js';
import { createControls } from '../src/city/controls.js';
import { PLAYER_EYE_HEIGHT, PLAYER_HEAD_ABOVE_EYE } from '../src/city/flight-train-collision.js';
import { createBuilding } from '../src/city/buildings.js';

await preloadTestAvatar();
const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) },
  { get: (target, key) => key in target ? target[key] : noop, set: (target, key, value) => (target[key] = value, true) });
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
const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
start.dispatchEvent(new Event('click')); controls.update(0);
if (!controls.toggleFlight()) throw new Error('cannot start flying');
controls.state.horizontalFlight = true; controls.state.pitch = 0;
const records = city.buildings.filter((item) => ['hub', 'ribbon', 'spire'].includes(item.type));
const key = (type, code) => { const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event); };

test('ordinary towers stop flight at their visible walls and roof', () => {
  for (const type of ['hub', 'ribbon', 'spire']) {
    const variants = new Map(records.filter((r) => r.type === type).map((r) => [`${r.rotation},${r.scaleX},${r.scaleY},${r.scaleZ}`, r]));
    assert.ok(variants.size, `missing ${type}`);
    for (const record of variants.values()) {
      const sign = record.rotation === 0 ? 1 : -1;
      const world = (x,y,z) => new THREE.Vector3(record.x + sign*x*record.scaleX,y*record.scaleY,record.z + sign*z*record.scaleZ);
      const model = createBuilding(type).group;
      model.position.set(record.x,0,record.z); model.rotation.y=record.rotation; model.scale.set(record.scaleX,record.scaleY,record.scaleZ); model.updateMatrixWorld(true);
      model.traverse((object) => { if(object.isMesh) for(const material of Array.isArray(object.material)?object.material:[object.material]) material.side=THREE.DoubleSide; });
      const hit = new THREE.Raycaster(world(0, 13.2, 18),new THREE.Vector3(0,0,-sign),0,40).intersectObject(model,true)[0];
      assert.ok(hit, `missing ${type} wall`);
      controls.clearInput(); controls.position.copy(world(0,13.2,18)); controls.state.yaw=sign===1?0:Math.PI; controls.state.flySpeed=120;
      key('keydown','KeyW'); for(let i=0;i<5;i+=1) controls.update(0.05); key('keyup','KeyW');
      assert.ok((controls.position.z-hit.point.z)*sign>0.2, `${type} wall crossed at ${record.x},${record.z}`);
      const roof = new THREE.Raycaster(world(0,record.height/record.scaleY+8,0),new THREE.Vector3(0,-1,0),0,100).intersectObject(model,true)[0];
      assert.ok(roof, `missing ${type} roof`);
      controls.clearInput(); controls.position.copy(world(0,record.height/record.scaleY+8,0)); controls.state.flySpeed=100; controls.setVertical(-1);
      for(let i=0;i<5;i+=1) controls.update(0.05); controls.setVertical(0);
      assert.ok(controls.position.y>=roof.point.y+PLAYER_EYE_HEIGHT-0.08, `${type} roof crossed`);
    }
  }
});

test('circular hub leaves the air beside its curved facade traversable', () => {
  for (const record of records.filter((r) => r.type==='hub')) {
    const sign=record.rotation===0?1:-1;
    controls.clearInput(); controls.position.set(record.x+sign*9*record.scaleX,10*record.scaleY,record.z-sign*8*record.scaleZ);
    controls.state.yaw=sign===1?Math.PI:0; controls.state.flySpeed=40;
    key('keydown','KeyW'); for(let i=0;i<9;i+=1) controls.update(0.05); key('keyup','KeyW');
    const localZ=(controls.position.z-record.z)/(sign*record.scaleZ);
    assert.ok(localZ>7, `round tower corner air blocked: ${localZ}`);
  }
});

test('circular hub stops near the visible facade from multiple angles', () => {
  for (const record of records.filter((r)=>r.type==='hub')) {
    const sign=record.rotation===0?1:-1;
    const world=(x,y,z)=>new THREE.Vector3(record.x+sign*x*record.scaleX,y*record.scaleY,record.z+sign*z*record.scaleZ);
    const model=createBuilding('hub').group;
    model.position.set(record.x,0,record.z);model.rotation.y=record.rotation;model.scale.set(record.scaleX,record.scaleY,record.scaleZ);model.updateMatrixWorld(true);
    model.traverse((object)=>{if(object.isMesh)for(const material of Array.isArray(object.material)?object.material:[object.material])material.side=THREE.DoubleSide;});
    for(let i=0;i<8;i+=1) {
      const angle=i*Math.PI/4+0.031, x=Math.cos(angle),z=Math.sin(angle);
      const hit=new THREE.Raycaster(world(14*x,13.2,14*z),new THREE.Vector3(-sign*x,0,-sign*z),0,20).intersectObject(model,true)[0];
      assert.ok(hit,`missing hub facade at ${angle}`);
      controls.clearInput();controls.position.copy(world(14*x,13.2,14*z));controls.state.yaw=Math.atan2(sign*x,sign*z);controls.state.flySpeed=20;
      key('keydown','KeyW');for(let j=0;j<12;j+=1)controls.update(0.05);key('keyup','KeyW');
      const gap=(controls.position.x-hit.point.x)*sign*x+(controls.position.z-hit.point.z)*sign*z;
      assert.ok(gap>0.2 && gap<0.75,`hub facade gap ${gap} at ${angle}`);
    }
  }
});

test('spire crown does not block open air beside its upper taper', () => {
  const record=records.find((r)=>r.type==='spire'), sign=record.rotation===0?1:-1;
  controls.clearInput();controls.position.set(record.x+sign*4.5*record.scaleX,60.1*record.scaleY,record.z-sign*3*record.scaleZ);
  controls.state.yaw=sign===1?Math.PI:0;controls.state.flySpeed=20;
  key('keydown','KeyW');for(let i=0;i<7;i+=1)controls.update(0.05);key('keyup','KeyW');
  assert.ok((controls.position.z-record.z)/(sign*record.scaleZ)>2, 'open air beside upper crown blocked');
});

test('tower surface samples fit parent bounds and shared detailed shapes', () => {
  const instance=new THREE.Matrix4(), matrix=new THREE.Matrix4(), vertices=[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()], center=new THREE.Vector3();
  for(const record of records) {
    const obstacle=record.obstacle, transform=obstacle.flightTransform;
    assert.ok(obstacle.flightShapes && transform, `missing ${record.type} collision`);
    const shapes=obstacle.flightShapes.map((shape)=>{
      const x1=transform.x+shape.minX*transform.scaleX,x2=transform.x+shape.maxX*transform.scaleX;
      const z1=transform.z+shape.minZ*transform.scaleZ,z2=transform.z+shape.maxZ*transform.scaleZ;
      return { minX:Math.min(x1,x2),maxX:Math.max(x1,x2),minY:shape.minY*record.scaleY,maxY:shape.maxY*record.scaleY,minZ:Math.min(z1,z2),maxZ:Math.max(z1,z2) };
    });
    const contains=(s,p)=>p.x>=s.minX-1e-4 && p.x<=s.maxX+1e-4 && p.y>=s.minY-1e-4 && p.y<=s.maxY+1e-4 && p.z>=s.minZ-1e-4 && p.z<=s.maxZ+1e-4;
    const model=createBuilding(record.type).group;
    model.position.set(record.x,0,record.z);model.rotation.y=record.rotation;model.scale.set(record.scaleX,record.scaleY,record.scaleZ);model.updateMatrixWorld(true);
    model.traverse((object)=>{
      if(!object.isMesh)return;
      const position=object.geometry.getAttribute('position'), indices=object.geometry.index, count=indices?indices.count:position.count;
      for(let copy=0;copy<(object.isInstancedMesh?object.count:1);copy+=1) {
        if(object.isInstancedMesh)object.getMatrixAt(copy,instance);else instance.identity();
        matrix.multiplyMatrices(object.matrixWorld,instance);
        for(let i=0;i<count;i+=3) {
          for(let j=0;j<3;j+=1) vertices[j].fromBufferAttribute(position,indices?indices.getX(i+j):i+j).applyMatrix4(matrix);
          center.copy(vertices[0]).add(vertices[1]).add(vertices[2]).multiplyScalar(1/3);
          for(const p of [...vertices,center]) {
            assert.ok(p.x>=obstacle.minX-1e-4 && p.x<=obstacle.maxX+1e-4 && p.z>=obstacle.minZ-1e-4 && p.z<=obstacle.maxZ+1e-4 && p.y<=obstacle.flightMaxY+1e-4, `${record.type}: ${object.name} outside parent at ${p.toArray()}`);
            assert.ok(shapes.some((s)=>contains(s,p)),`${record.type}: ${object.name} missing shape at ${p.toArray()}`);
          }
        }
      }
    });
  }
});
