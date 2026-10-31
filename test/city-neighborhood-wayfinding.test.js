import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createControls } from '../src/city/controls.js';
import { isWalkable } from '../src/city/navigation.js';
import { createNeighborhoodWayfinding, NEIGHBORHOOD_GUIDES, NEIGHBORHOOD_BENCH } from '../src/city/neighborhood-wayfinding.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
const noop = () => {};
const context = new Proxy({createLinearGradient:()=>({addColorStop:noop}),createRadialGradient:()=>({addColorStop:noop}),measureText:(text)=>({width:text.length*9})},{
  get:(target,key)=>key in target?target[key]:noop, set:(target,key,value)=>(target[key]=value,true),
});
class Surface extends EventTarget {
  style={}; hidden=false;
  querySelector() { return {textContent:''}; }
  setPointerCapture() {}
  requestPointerLock() {}
  getBoundingClientRect() { return {left:0,top:0,width:100,height:100}; }
}
globalThis.document={baseURI:new URL('../',import.meta.url).href,pointerLockElement:null,createElement:()=>({getContext:()=>context})};
globalThis.window=new Surface(); window.innerHeight=800;
globalThis.matchMedia=()=>({matches:false});
THREE.TextureLoader.prototype.loadAsync=async()=>new THREE.Texture();
GLTFLoader.prototype.loadAsync=async function(url) {
  const bytes=fs.readFileSync(fileURLToPath(url).replace('/city-assets/','/public/city-assets/'));
  const loader=new GLTFLoader(); loader.register(()=>({name:'skip-images',loadTexture:()=>Promise.resolve(new THREE.Texture())}));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
};
const [{loadTreeModels},{loadUrbanLandmarks},{createCity}]=await Promise.all([
  import('../src/city/realistic-trees.js'),import('../src/city/urban-landmarks.js'),import('../src/city/world.js'),
]);
await Promise.all([loadTreeModels(),loadUrbanLandmarks()]);
const scene=new THREE.Scene(),city=createCity(scene),camera=new THREE.PerspectiveCamera(),start=new Surface();
const controls=createControls({canvas:new Surface(),camera,scene,city,intro:new Surface(),start,hud:new Surface(),touchControls:new Surface(),joystick:new Surface(),knob:new Surface()});
start.dispatchEvent(new Event('click')); controls.update(0);
const fixed=(x,z)=>city.nearbyObstacles(x,z).filter((box)=>!['vehicle','player-vehicle','pedestrian'].includes(box.kind));
const same=(a,b)=>a.minX===b.minX&&a.maxX===b.maxX&&a.minZ===b.minZ&&a.maxZ===b.maxZ;

test('the guides and bench fit their collision, leave existing scenery clear and remain walkable around',()=>{
  const model=createNeighborhoodWayfinding(); model.group.updateMatrixWorld(true);
  for (const [index,box] of model.colliders.entries()) {
    const name=index<2?`Coastal guide ${index+1}`:'Coastal neighborhood bench';
    const bounds=new THREE.Box3().setFromObject(model.group.getObjectByName(name));
    assert.ok(bounds.min.x>=box.minX-0.001&&bounds.max.x<=box.maxX+0.001&&bounds.min.z>=box.minZ-0.001&&bounds.max.z<=box.maxZ+0.001&&bounds.max.y<=box.flightMaxY+0.001,`${name} exceeds its collision`);
    const x=(box.minX+box.maxX)/2,z=(box.minZ+box.maxZ)/2;
    assert.equal(fixed(x,z).filter((other)=>same(other,box)).length,1,`${name} has no registered collision`);
    for (const other of fixed(x,z).filter((other)=>!same(other,box))) {
      assert.ok(box.maxX<=other.minX||box.minX>=other.maxX||box.maxZ<=other.minZ||box.minZ>=other.maxZ,`${name} overlaps ${other.kind}`);
    }
    assert.equal(city.groundHeight(x,z),0);
  }
  for (const point of [[349,798.3],[349,801.3],[348.8,818.9],[348.8,821.9],[331.5,800.7],[333.5,799.4]]) {
    assert.ok(isWalkable(...point,fixed(...point),city.limit),`no room to approach at ${point}`);
    assert.equal(controls.travelTo(...point),true);
    assert.ok(Math.hypot(controls.position.x-point[0],controls.position.z-point[1])<0.02,`cannot reach ${point}`);
  }
  assert.ok(NEIGHBORHOOD_BENCH.z+0.4<805,'bench intrudes on the road');
});

test('both guide faces are visible and their lights respond to the time of day',()=>{
  const model=createNeighborhoodWayfinding(); model.group.updateMatrixWorld(true);
  for (const [index,site] of NEIGHBORHOOD_GUIDES.entries()) for (const side of [-1,1]) for (const y of [0.97,1.67,2.37]) {
    const ray=new THREE.Raycaster(new THREE.Vector3(site.x,y,site.z+side*2),new THREE.Vector3(0,0,-side));
    assert.equal(ray.intersectObject(model.group,true)[0]?.object.name,`Coastal guide ${index+1} face`);
  }
  const lights=[]; model.group.traverse((object)=>{if(object.isPointLight) lights.push(object);});
  model.update(0); assert.ok(lights.every((light)=>light.intensity===0));
  model.update(1); assert.ok(lights.every((light)=>light.intensity>0));
});

test('flight placement avoids a guide but leaves its upper air clear',()=>{
  assert.equal(controls.toggleFlight(),true);
  for (const {x,z} of NEIGHBORHOOD_GUIDES) {
    assert.equal(controls.travelTo(x,z,2.4),true);
    assert.ok(Math.hypot(controls.position.x-x,controls.position.z-z)>0.02,'flight entered a guide');
    assert.equal(controls.travelTo(x,z,5),true);
    assert.ok(Math.hypot(controls.position.x-x,controls.position.z-z)<0.02,'guide filled the air above it');
  }
});
