import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HOVER_DELIVERY, HOVER_NAVIGATION_ROUTES, HOVER_ROOFS, createHoverDelivery, createHoverActivity, nearHoverControl } from '../src/city/hover-delivery.js';
import { VERDE_NURSERY } from '../src/city/verde-nursery.js';
import { PLAYER_RADIUS, isWalkable } from '../src/city/navigation.js';
import { createControls } from '../src/city/controls.js';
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
const local=(x,z) => [HOVER_DELIVERY.x-x,HOVER_DELIVERY.z-z];
const fixed=(city,x,z) => city.nearbyObstacles(x,z).filter((box) => !['vehicle','player-vehicle','pedestrian'].includes(box.kind));

test('enter the delivery station and start, pause, and resume the actual drone demonstration', () => {
  const {city,camera,controls}=fixture(), place=cityPlaces(city).find(([name]) => name==='滨海·HOVER 配送展示站入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1,3)),true);
  const record=city.buildings.find((item) => item.type==='hoverDelivery');
  assert.deepEqual([record.x,record.z,record.rotation,record.scaleX,record.scaleY,record.scaleZ],[337.5,787.5,Math.PI,1,1,1]);
  for (const point of [[0,7],[5.6,7],[5.6,6]]) walkTo(controls,...local(...point));
  assert.ok(nearHoverControl(controls.position)); camera.position.copy(controls.position);
  city.update(0,0,controls.position,camera.position,camera);
  const drone=city.hover.group.getObjectByName('HOVER drone'), rotor=city.hover.group.getObjectByName('HOVER rotor');
  assert.ok(city.hover.group.visible); const before=drone.position.y;
  assert.equal(controls.toggleDrive(),true); assert.match(controls.state.driveNotice,/启动.*模拟/);
  city.update(1,1,controls.position,camera.position,camera); assert.ok(drone.position.y>before); assert.notEqual(rotor.rotation.y,0);
  assert.equal(controls.toggleDrive(),true); assert.match(controls.state.driveNotice,/暂停.*模拟/);
  const paused=[drone.position.y,rotor.rotation.y]; city.update(2,1,controls.position,camera.position,camera);
  assert.deepEqual([drone.position.y,rotor.rotation.y],paused);
  assert.equal(controls.toggleDrive(),true); city.update(3,1,controls.position,camera.position,camera);
  assert.ok(drone.position.y>paused[0]); assert.notEqual(rotor.rotation.y,paused[1]);
  for (const point of [[5.6,7],[0,7],[0,10.25]]) walkTo(controls,...local(...point));
});

test('VERDE and HOVER connect both ways across the existing marked crossing', () => {
  const {city,controls}=fixture(),router=createRoadRouter(city);
  function inspect(path) {
    for (let index=1;index<path.length;index+=1) {
      const a=path[index-1],b=path[index],steps=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/0.1);
      if (!steps) continue;
      for (let i=0;i<=steps;i+=1) {
        const x=THREE.MathUtils.lerp(a.x,b.x,i/steps),z=THREE.MathUtils.lerp(a.z,b.z,i/steps);
        assert.ok(isWalkable(x,z,fixed(city,x,z),city.limit),`static obstacle at ${x},${z}`);
        if (Math.abs(z-765)<=5+PLAYER_RADIUS) assert.ok(Math.abs(x-354.5)+PLAYER_RADIUS<=1.1+1e-6,`unmarked crossing of z=765 at ${x},${z}`);
      }
    }
  }
  for (const path of HOVER_NAVIGATION_ROUTES) inspect(path);
  const verde={x:VERDE_NURSERY.entranceX,z:VERDE_NURSERY.entranceZ},hover={x:HOVER_DELIVERY.entranceX,z:HOVER_DELIVERY.entranceZ};
  for (const [start,end] of [[verde,hover],[hover,verde]]) {
    const route=router.route(start,end,'walk'); assert.equal(route.ok,true,route.reason); inspect(route.path);
    assert.equal(controls.travelTo(start.x,start.z),true);
    for (const point of route.path) walkTo(controls,point.x,point.z);
  }
});

test('visible facade, enclosed exhibit, parcels and tower have matching collision', () => {
  const model=createHoverDelivery(),{city}=fixture(); model.group.updateMatrixWorld(true);
  const size=new THREE.Box3().setFromObject(model.group);
  assert.ok(size.min.x>=-10.001 && size.max.x<=10.001 && size.min.z>=-10.501 && size.max.z<=10.501 && size.max.y<=model.height+0.001,`model bounds ${size.min.toArray()} ${size.max.toArray()}`);
  const doorHits=new THREE.Raycaster(new THREE.Vector3(0,2,10.5),new THREE.Vector3(0,0,-1)).intersectObject(model.group,true);
  assert.ok(!doorHits.some((hit)=>hit.point.z>9 && hit.point.z<9.4),'entrance is visually closed');
  assert.ok(isWalkable(...local(0,9.2),fixed(city,...local(0,9.2)),city.limit),'entrance is collision blocked');
  const cases=[
    [[-5.7,2,10.5],[0,0,-1]],[[0,4.55,10.5],[0,0,-1]],[[0,9,6],[0,-1,0]],
    [[-2.3,2,3],[0,0,-1]],[[-2.3,0.62,3],[0,0,-1]],[[-2.3,4.8,-1.1],[0,-1,0]],[[5.35,3.25,-7.2],[0,0,-1]],
    [[3.2,3.2,-8.35],[0,-1,0]],[[-5.2,25,-5.1],[0,-1,0]],[[-5.2,19.5,0],[0,0,-1]],
    [[-1.5,13.8,-2.9],[-1,0,0]],[[0.32,7,-6.3],[0,-1,0]],
    [[-5.7,1.5,-10.2],[0,0,1]],[[0.6,2.6,-10.2],[0,0,1]],[[6.5,1.85,-10.2],[0,0,1]],[[10,4.55,1.5],[-1,0,0]],
    [[7.7,2,-3.2],[0,-1,0]],[[5.6,1.83,5],[0,0,-1]],[[-6.5,1.2,-7],[0,0,-1]],[[-3.55,1.95,-7],[0,0,-1]],
  ];
  for (const [origin,direction] of cases) {
    const hit=new THREE.Raycaster(new THREE.Vector3(...origin),new THREE.Vector3(...direction)).intersectObject(model.group,true)[0];
    assert.ok(hit,`no geometry at ${origin}`);
    const [x,z]=local(hit.point.x,hit.point.z),y=hit.point.y;
    const boxes=[...city.nearbyObstacles(x,z),...city.nearbyLayerObstacles(x,z,y-0.02,y+0.02)];
    assert.ok(boxes.some((box)=>box.kind==='building' && x>=box.minX-0.001 && x<=box.maxX+0.001 && z>=box.minZ-0.001 && z<=box.maxZ+0.001 &&
      y>=(box.minY??-Infinity)-0.001 && y<=(box.maxY??box.flightMaxY??Infinity)+0.001),`visible geometry without collision at ${hit.point.toArray()}`);
  }
  for (const [x,z,type] of [[292.5,787.5,'hotelParkCoastal'],[337.5,742.5,'verdeNursery'],[382.5,787.5,'rowhouseCoastalMarket']]) {
    assert.ok(city.buildings.some((item)=>item.x===x&&item.z===z&&item.type===type),`neighbor ${type} missing`);
  }
  const supportHit=new THREE.Raycaster(new THREE.Vector3(5.8,0.08,-7),new THREE.Vector3(0,0,-1)).intersectObject(model.group,true)[0];
  assert.ok(supportHit && supportHit.point.z>-7.85,'parcel desk has no floor-level support');
  for (const x of [-8,-6.5,-5]) for (const y of [0.55,1.2,1.85]) {
    const hits=new THREE.Raycaster(new THREE.Vector3(x,y,-7),new THREE.Vector3(0,0,-1)).intersectObject(model.group,true)
      .filter((hit)=>hit.point.z>-8.2 && hit.point.z<-7.85);
    const depths=hits.map((hit)=>hit.point.z).filter((z,index,all)=>index===0 || Math.abs(z-all[index-1])>0.0001);
    assert.ok(depths.length>=2 && depths[0]-depths[1]<=0.08001,`locker door at ${x},${y} is detached from its cabinet`);
  }
  const [rearX,rearZ]=local(6.5,-9.76);
  assert.ok(city.isLayeredArea(rearX,rearZ),'pedestrians near the rear detail miss layered obstacles');
  const rearLayers=city.nearbyLayerObstacles(rearX,rearZ,0,1.8);
  assert.ok(rearLayers.some((box)=>rearX>=box.minX && rearX<=box.maxX && rearZ-0.25<box.maxZ && rearZ+0.25>box.minZ),
    'rear detail is absent from nearby pedestrian-height collision');
});

test('the animated drone stays inside the visible closed enclosure during a full cycle', () => {
  const activity=createHoverActivity(); activity.interact();
  const drone=activity.group.getObjectByName('HOVER drone');
  activity.group.updateMatrixWorld(true);
  const cargo=new THREE.Box3().setFromObject(drone.getObjectByName('drone cargo'));
  const coupling=new THREE.Box3().setFromObject(drone.getObjectByName('cargo coupling'));
  const body=new THREE.Box3().setFromObject(drone.getObjectByName('drone body'));
  assert.ok(cargo.intersectsBox(coupling) && body.intersectsBox(coupling),'cargo is detached from the drone');
  const mount=new THREE.Box3().setFromObject(drone.getObjectByName('sensor mount'));
  const bezel=new THREE.Box3().setFromObject(drone.getObjectByName('sensor bezel'));
  const sensor=new THREE.Box3().setFromObject(drone.getObjectByName('drone front sensor'));
  assert.ok(body.intersectsBox(mount) && mount.intersectsBox(bezel) && bezel.intersectsBox(sensor),'front sensor is detached');
  const rotors=drone.getObjectsByProperty('name','HOVER rotor'); assert.equal(rotors.length,4);
  for (let index=0;index<4;index+=1) {
    const motor=drone.getObjectByName(`rotor motor ${index}`),guard=drone.getObjectByName(`rotor guard ${index}`);
    const supports=drone.getObjectsByProperty('name',`rotor support ${index}`);
    assert.ok(motor && guard && supports.length===4,'rotor lacks a motor, guard, or four supports');
    const motorBox=new THREE.Box3().setFromObject(motor),center=guard.getWorldPosition(new THREE.Vector3());
    const radius=guard.geometry.parameters.radius*guard.scale.x,tube=guard.geometry.parameters.tube*guard.scale.x;
    const bladeRadius=Math.max(...rotors[index].children.filter((part)=>part.name==='rotor blade').map((blade)=>Math.hypot(blade.scale.x,blade.scale.z)/2));
    assert.ok(radius-tube-bladeRadius>0.02,'rotor blade cannot clear the guard');
    for (const support of supports) {
      const box=new THREE.Box3().setFromObject(support);
      assert.ok(box.intersectsBox(motorBox),'guard support is detached from the motor');
      const reach=Math.max(Math.abs(box.min.x-center.x),Math.abs(box.max.x-center.x),Math.abs(box.min.z-center.z),Math.abs(box.max.z-center.z));
      assert.ok(Math.hypot(reach-radius,box.max.y-center.y)<tube,'guard support does not meet the ring');
      for (const blade of rotors[index].children.filter((part)=>part.name==='rotor blade')) {
        assert.ok(new THREE.Box3().setFromObject(blade).min.y-box.max.y>0.02,'blade does not clear the guard support');
      }
    }
  }
  for (let tick=0;tick<200;tick+=1) {
    activity.update(0.1,true); activity.group.updateMatrixWorld(true);
    const bounds=new THREE.Box3().setFromObject(drone).applyMatrix4(activity.group.matrixWorld.clone().invert());
    assert.ok(bounds.min.x>-4.65 && bounds.max.x<0.05 && bounds.min.z>-3.35 && bounds.max.z<1.15 && bounds.min.y>1.02 && bounds.max.y<4.14,
      `drone escaped enclosure at ${tick}: ${bounds.min.toArray()} / ${bounds.max.toArray()}`);
    assert.ok(bounds.max.x-bounds.min.x<=2.31 && bounds.max.z-bounds.min.z<=2.31 && bounds.min.y>=1.055-0.001 && bounds.max.y<=3.405+0.001,
      `drone motion envelope grew at ${tick}: ${bounds.min.toArray()} / ${bounds.max.toArray()}`);
  }
});

test('flight map placement stays outside the closed drone enclosure and leaves adjacent air available', () => {
  const {controls}=fixture(), [x,z]=local(-2.3,-1.1);
  assert.equal(controls.toggleFlight(),true);
  assert.equal(controls.travelTo(x,z,3),true);
  assert.ok(Math.abs(controls.position.x-x)>2.4 || Math.abs(controls.position.z-z)>2.3,
    `flight map placement entered the sealed enclosure: ${controls.position.toArray()}`);
  const [freeX,freeZ]=local(1,-1.1);
  assert.equal(controls.travelTo(freeX,freeZ,3),true);
  assert.ok(Math.hypot(controls.position.x-freeX,controls.position.z-freeZ)<0.01,'nearby open air became blocked');
});

test('fast flight from the room cannot cross the drone enclosure glass', () => {
  const {controls}=fixture(); assert.equal(controls.toggleFlight(),true);
  controls.state.flySpeed=120; controls.state.pitch=0;
  function sweep(startX,startZ,yaw) {
    const [x,z]=local(startX,startZ); assert.equal(controls.travelTo(x,z,2.5),true);
    assert.ok(Math.hypot(controls.position.x-x,controls.position.z-z)<0.01,'flight start is blocked');
    controls.state.yaw=yaw; key('keydown','ShiftLeft'); key('keydown','KeyW'); controls.update(0.02);
    key('keyup','KeyW'); key('keyup','ShiftLeft');
    return {x:HOVER_DELIVERY.x-controls.position.x,z:HOVER_DELIVERY.z-controls.position.z};
  }
  const front=sweep(-2.3,4,Math.PI);
  assert.ok(front.z>=1.15+PLAYER_RADIUS-0.02 && front.z<3.8,`crossed or could not approach front glass at ${front.z}`);
  const side=sweep(1,-1.1,-Math.PI/2);
  assert.ok(side.x>=0.05+PLAYER_RADIUS-0.02 && side.x<0.9,`crossed or could not approach side glass at ${side.x}`);
});

test('roof and tower shelter, block flight, and preserve the walkable entrance', () => {
  const {city,camera,controls}=fixture(),site=HOVER_DELIVERY; city.toggleWeather();
  for (const [x,y,z,sheltered] of [[site.x,1.7,site.z,true],[site.x-7,1.7,site.z,true],
    [site.x,1.7,site.z-9.72,true],[site.x,1.7,site.z-12,false]]) {
    camera.position.set(x,y,z); city.update(0.5,0.5,controls.position,camera.position,camera,camera.position);
    assert.equal(city.underRainRoof,sheltered,`rain shelter at ${x},${y},${z}`);
  }
  assert.equal(HOVER_ROOFS.length,2); assert.equal(controls.toggleFlight(),true);
  for (const [x,z,y] of [[0,0,5.56],[-5.2,-5.1,12],[0,9.72,3.76]]) {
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
  assert.ok(flyIn(5.7)<site.z-9.2-PLAYER_RADIUS+0.02,'flight crossed the glazed wall');
  assert.equal(controls.travelTo(site.x,site.z,30),true); assert.equal(controls.toggleFlight(),true);
  assert.equal(controls.state.mode,'walk');
  assert.ok(Math.abs(controls.position.x-site.x)>9.4 || Math.abs(controls.position.z-site.z)>9.4,'landed through the roof');
});
