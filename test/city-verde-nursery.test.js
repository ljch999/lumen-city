import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VERDE_NURSERY, VERDE_NAVIGATION_ROUTES, VERDE_ROOFS, createVerdeNursery, nearVerdeControl } from '../src/city/verde-nursery.js';
import { ZENITH_PLANETARIUM } from '../src/city/zenith-planetarium.js';
import { PLAYER_RADIUS, isWalkable } from '../src/city/navigation.js';
import { createControls } from '../src/city/controls.js';
import { createCameraRig } from '../src/city/camera.js';
import { createRoadRouter } from '../src/city/road-routing.js';
import { cityPlaces } from '../src/city/city-places.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target,key) => key in target ? target[key] : noop,
  set: (target,key,value) => (target[key] = value, true),
});
class Surface extends EventTarget {
  style = {}; hidden = false;
  querySelector() { return { textContent: '' }; }
  setPointerCapture() {}
  requestPointerLock() {}
  getBoundingClientRect() { return { left:0,top:0,width:100,height:100 }; }
}
globalThis.document = { baseURI:new URL('../',import.meta.url).href,pointerLockElement:null,createElement:() => ({getContext:() => context}) };
globalThis.matchMedia = () => ({matches:false});
THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
GLTFLoader.prototype.loadAsync = async function(url) {
  const bytes=fs.readFileSync(fileURLToPath(url).replace('/city-assets/','/public/city-assets/'));
  const loader=new GLTFLoader(); loader.register(() => ({name:'skip-images',loadTexture:() => Promise.resolve(new THREE.Texture())}));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
};
const [{loadTreeModels},{loadUrbanLandmarks},{createCity}] = await Promise.all([
  import('../src/city/realistic-trees.js'),import('../src/city/urban-landmarks.js'),import('../src/city/world.js'),
]);
await Promise.all([loadTreeModels(),loadUrbanLandmarks()]);
function fixture() {
  globalThis.window=new Surface(); window.innerHeight=800;
  const scene=new THREE.Scene(),city=createCity(scene),camera=new THREE.PerspectiveCamera(65,1,0.1,3000),start=new Surface();
  camera.position.set(10.5,1.7,35);
  const controls=createControls({canvas:new Surface(),camera,scene,city,intro:new Surface(),start,hud:new Surface(),touchControls:new Surface(),joystick:new Surface(),knob:new Surface()});
  start.dispatchEvent(new Event('click')); controls.update(0); return {scene,city,camera,controls};
}
function key(type,code) {
  const event=new Event(type,{cancelable:true}); Object.defineProperty(event,'code',{value:code}); window.dispatchEvent(event);
}
function walkTo(controls,x,z) {
  key('keydown','KeyW');
  for (let tick=0;tick<900 && Math.hypot(x-controls.position.x,z-controls.position.z)>0.11;tick+=1) {
    controls.state.yaw=Math.atan2(controls.position.x-x,controls.position.z-z); controls.update(0.02);
  }
  key('keyup','KeyW');
  assert.ok(Math.hypot(x-controls.position.x,z-controls.position.z)<=0.11,`walking to ${x},${z} blocked at ${controls.position.toArray()}`);
}
const local=(x,z) => [VERDE_NURSERY.x-x,VERDE_NURSERY.z-z];
const fixed=(city,x,z) => city.nearbyObstacles(x,z).filter((box) => !['vehicle','player-vehicle','pedestrian'].includes(box.kind));

test('nursery entrance is walkable and the real control toggles the watering demonstration', () => {
  const {city,camera,controls}=fixture(), place=cityPlaces(city).find(([name]) => name==='滨海·VERDE 育苗室入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1,3)),true);
  const record=city.buildings.find((item) => item.type==='verdeNursery');
  assert.deepEqual([record.x,record.z,record.rotation,record.scaleX,record.scaleY,record.scaleZ],[337.5,742.5,Math.PI,1,1,1]);
  for (const point of [[0,7],[5.15,7],[5.15,6]]) walkTo(controls,...local(...point));
  assert.ok(nearVerdeControl(controls.position)); camera.position.copy(controls.position);
  city.update(0,0,controls.position,camera.position,camera);
  assert.equal(city.verde.group.visible,false);
  assert.equal(controls.toggleDrive(),true); assert.match(controls.state.driveNotice,/启动.*模拟/);
  city.update(0.1,0.1,controls.position,camera.position,camera);
  assert.equal(city.verde.group.visible,true);
  const before=city.verde.group.children[0].position.y;
  city.update(0.3,0.2,controls.position,camera.position,camera);
  assert.notEqual(city.verde.group.children[0].position.y,before);
  assert.equal(controls.toggleDrive(),true); assert.match(controls.state.driveNotice,/暂停.*模拟/);
  city.update(0.4,0.1,controls.position,camera.position,camera);
  assert.equal(city.verde.group.visible,false);
  for (const point of [[5.15,7],[0,7],[0,10.25]]) walkTo(controls,...local(...point));
});

test('ZENITH and VERDE are connected in both directions on existing marked crossings', () => {
  const {city,controls}=fixture(), router=createRoadRouter(city);
  function inspect(path) {
    for (let index=1;index<path.length;index+=1) {
      const a=path[index-1],b=path[index],steps=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/0.1);
      if (!steps) continue;
      for (let i=0;i<=steps;i+=1) {
        const x=THREE.MathUtils.lerp(a.x,b.x,i/steps),z=THREE.MathUtils.lerp(a.z,b.z,i/steps);
        assert.ok(isWalkable(x,z,fixed(city,x,z),city.limit),`static obstacle at ${x},${z}`);
        if (Math.abs(z-720)<=5+PLAYER_RADIUS) assert.ok(Math.abs(x-354.5)+PLAYER_RADIUS<=1.1+1e-6,`unmarked crossing of z=720 at ${x},${z}`);
      }
    }
  }
  for (const path of VERDE_NAVIGATION_ROUTES) inspect(path);
  const zenith={x:ZENITH_PLANETARIUM.entranceX,z:ZENITH_PLANETARIUM.entranceZ},verde={x:VERDE_NURSERY.entranceX,z:VERDE_NURSERY.entranceZ};
  for (const [start,end] of [[zenith,verde],[verde,zenith]]) {
    const route=router.route(start,end,'walk'); assert.equal(route.ok,true,route.reason); inspect(route.path);
    assert.equal(controls.travelTo(start.x,start.z),true);
    for (const point of route.path) walkTo(controls,point.x,point.z);
  }
});

test('shelves and greenhouse equipment fit the real site and visible geometry has collision', () => {
  const model=createVerdeNursery(),{city}=fixture(); model.group.updateMatrixWorld(true);
  const size=new THREE.Box3().setFromObject(model.group);
  assert.ok(size.min.x>=-10.001 && size.max.x<=10.001 && size.min.z>=-10.501 && size.max.z<=10.501 && size.max.y<=model.height+0.001,`model bounds ${size.min.toArray()} ${size.max.toArray()}`);
  for (const side of [-1,1]) for (const dz of [-1.25,1.25]) {
    const tray=model.group.getObjectByName(`VERDE tray ${side} 0 ${dz}`); assert.ok(tray);
    const bounds=new THREE.Box3().setFromObject(tray);
    assert.ok(Math.abs(bounds.min.y-1.11)<0.001,`tray is not supported: ${bounds.min.y}`);
    const pipe=model.group.getObjectByName(`VERDE irrigation pipe ${side}`); assert.ok(pipe);
    assert.ok(new THREE.Box3().setFromObject(pipe).min.y>bounds.max.y, 'pipe is inside the tray');
  }
  for (const side of [-1,1]) for (const z of [-3,0]) {
    const hanger=model.group.getObjectByName(`VERDE pipe hanger ${side} ${z}`);
    const pipe=model.group.getObjectByName(`VERDE irrigation pipe ${side}`);
    const roof=model.group.getObjectByName(`VERDE glass roof ${side}`);
    assert.ok(hanger && pipe && roof);
    const hangerBounds=new THREE.Box3().setFromObject(hanger);
    assert.ok(hangerBounds.intersectsBox(new THREE.Box3().setFromObject(pipe)), 'hanger is detached from pipe');
    const roofHits=new THREE.Raycaster(new THREE.Vector3(side*5,10,z),new THREE.Vector3(0,-1,0)).intersectObject(roof);
    assert.ok(roofHits.some((hit)=>hit.point.y>=hangerBounds.max.y-0.2 && hit.point.y<=hangerBounds.max.y+0.001), 'hanger does not meet the roof');
  }
  const can=new THREE.Box3().setFromObject(model.group.getObjectByName('VERDE watering can'));
  for (const part of ['spout','handle','cap']) {
    const object=model.group.getObjectByName(`VERDE watering can ${part}`); assert.ok(object);
    assert.ok(can.intersectsBox(new THREE.Box3().setFromObject(object)),`watering can ${part} is detached`);
  }
  const sideHit=new THREE.Raycaster(new THREE.Vector3(10,4.95,-1.5),new THREE.Vector3(-1,0,0)).intersectObject(model.group,true)[0];
  const rearHit=new THREE.Raycaster(new THREE.Vector3(1.5,4.95,-10),new THREE.Vector3(0,0,1)).intersectObject(model.group,true)[0];
  const frontHit=new THREE.Raycaster(new THREE.Vector3(0,5.15,10.5),new THREE.Vector3(0,0,-1)).intersectObject(model.group,true)[0];
  assert.ok(sideHit && Math.abs(sideHit.point.x-9.2)<0.06, 'side glass does not reach the roof beam');
  assert.ok(rearHit && Math.abs(rearHit.point.z+9.2)<0.06, 'rear glass does not reach the gable');
  assert.ok(frontHit && Math.abs(frontHit.point.z-9.2)<0.13, 'front fascia does not meet the gable');
  const cases=[
    [[-5.65,2,10.5],[0,0,-1]],[[0,4.55,10.5],[0,0,-1]],[[0,9,0],[0,-1,0]],
    [[5,9,2],[0,-1,0]],[[-5,9,-4],[0,-1,0]],[[0,6.5,10],[0,0,-1]],
    [[-5,2,-1.3],[0,-1,0]],[[0,2,-5],[0,0,-1]],[[5.7,2.4,4.2],[0,-1,0]],
  ];
  for (const [origin,direction] of cases) {
    const hit=new THREE.Raycaster(new THREE.Vector3(...origin),new THREE.Vector3(...direction)).intersectObject(model.group,true)[0];
    assert.ok(hit,`no geometry at ${origin}`);
    const [x,z]=local(hit.point.x,hit.point.z),y=hit.point.y;
    const boxes=[...city.nearbyObstacles(x,z),...city.nearbyLayerObstacles(x,z,y-0.02,y+0.02)];
    assert.ok(boxes.some((box)=>box.kind==='building' && x>=box.minX-0.001 && x<=box.maxX+0.001 && z>=box.minZ-0.001 && z<=box.maxZ+0.001 &&
      y>=(box.minY??-Infinity)-0.001 && y<=(box.maxY??box.flightMaxY??Infinity)+0.001),`visible geometry without collision at ${hit.point.toArray()}`);
  }
  for (const [x,z] of [[292.5,697.5],[292.5,742.5],[337.5,697.5],[382.5,697.5]]) {
    assert.ok(city.buildings.some((item)=>item.x===x&&item.z===z),'neighboring building missing');
  }
});

test('the rear seed display remains reachable and blocks flight without filling the air above', () => {
  const {city,controls}=fixture(), model=createVerdeNursery(); model.group.updateMatrixWorld(true);
  const hit=new THREE.Raycaster(new THREE.Vector3(0,1.55,-8.3),new THREE.Vector3(0,0,1)).intersectObject(model.group,true)[0];
  assert.ok(hit && hit.point.z < -7.1,'the rear seed display is missing');
  const [hx,hz]=local(hit.point.x,hit.point.z);
  assert.ok(city.nearbyObstacles(hx,hz).some((box)=>box.kind==='building' && hx>=box.minX && hx<=box.maxX && hz>=box.minZ && hz<=box.maxZ && hit.point.y<=box.flightMaxY),
    'the rear display protrudes beyond its collision');
  assert.equal(controls.travelTo(VERDE_NURSERY.entranceX,VERDE_NURSERY.entranceZ),true);
  for (const point of [[0,7],[8.25,7],[8.25,-5.3],[4.3,-5.3],[4.3,-8.35],[0,-8.35],
    [-4.3,-8.35],[-4.3,-5.3],[-8.25,-5.3],[-8.25,7],[0,7]]) walkTo(controls,...local(...point));
  assert.equal(controls.toggleFlight(),true);
  const [x,z]=local(0,-7.3); assert.equal(controls.travelTo(x,z,2.7),true);
  assert.ok(Math.hypot(controls.position.x-x,controls.position.z-z)>0.01,'flight placement entered the display');
  assert.equal(controls.travelTo(x,z,5.35),true);
  assert.ok(Math.hypot(controls.position.x-x,controls.position.z-z)<0.02,'the air above the display was blocked');
});

test('the pitched glass roof shelters rain and limits flight while the doorway stays open', () => {
  const {city,camera,controls}=fixture(),site=VERDE_NURSERY; city.toggleWeather();
  for (const [x,y,z,sheltered] of [[site.x,1.7,site.z,true],[site.x-7,1.7,site.z,true],[site.x+7,1.7,site.z,true],
    [site.x,1.7,site.z-9.75,true],[site.x,1.7,site.z-12,false]]) {
    camera.position.set(x,y,z); city.update(0.5,0.5,controls.position,camera.position,camera,camera.position);
    assert.equal(city.underRainRoof,sheltered,`rain shelter at ${x},${y},${z}`);
  }
  assert.equal(VERDE_ROOFS.length,17); assert.equal(controls.toggleFlight(),true);
  for (const [x,z,y] of [[0,0,7.6],[5,2,6.3],[-5,-4,6.3],[0,9.75,3.76]]) {
    const [wx,wz]=local(x,z); assert.equal(controls.travelTo(wx,wz,y),true);
    assert.ok(Math.hypot(controls.position.x-wx,controls.position.z-wz)>0.01,`flight selection entered geometry at ${x},${y},${z}`);
  }
  function flyIn(localX) {
    const [wx,wz]=local(localX,12); assert.equal(controls.travelTo(wx,wz,2.5),true);
    controls.state.yaw=Math.PI; key('keydown','KeyW');
    for (let tick=0;tick<150;tick+=1) { controls.state.yaw=Math.PI; controls.update(0.02); }
    key('keyup','KeyW'); return controls.position.z;
  }
  assert.ok(flyIn(0)>site.z-7,'flight could not pass the doorway');
  assert.ok(flyIn(5.65)<site.z-9.2-PLAYER_RADIUS+0.02,'flight crossed the glazed wall');
});

test('landing from above the pitched roof does not pass through it into the nursery', () => {
  const {controls}=fixture(), site=VERDE_NURSERY;
  assert.equal(controls.toggleFlight(),true);
  assert.equal(controls.travelTo(site.x,site.z,20),true);
  assert.equal(controls.toggleFlight(),true);
  assert.equal(controls.state.mode,'walk');
  assert.ok(Math.abs(controls.position.x-site.x)>9.2 || Math.abs(controls.position.z-site.z)>9.2,
    `landed through the roof at ${controls.position.toArray()}`);
});
