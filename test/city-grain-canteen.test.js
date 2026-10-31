import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GRAIN_CANTEEN, GRAIN_NAVIGATION_ROUTES, GRAIN_ROOFS, createGrainCanteen, createGrainActivity, nearGrainWater } from '../src/city/grain-canteen.js';
import { HOVER_DELIVERY } from '../src/city/hover-delivery.js';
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
const local=(x,z) => [GRAIN_CANTEEN.x-x,GRAIN_CANTEEN.z-z];
const fixed=(city,x,z) => city.nearbyObstacles(x,z).filter((box) => !['vehicle','player-vehicle','pedestrian'].includes(box.kind));

test('the map entrance leads into the canteen and starts the simulated water station', () => {
  const {city,camera,controls}=fixture(),place=cityPlaces(city).find(([name])=>name==='滨海·GRAIN 社区食堂入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1,3)),true);
  const record=city.buildings.find((item)=>item.type==='grainCanteen');
  assert.deepEqual([record.x,record.z,record.rotation,record.scaleX,record.scaleY,record.scaleZ],[337.5,832.5,Math.PI,1,1,1]);
  for (const point of [[0,7],[5.8,7],[5.8,6.1]]) walkTo(controls,...local(...point));
  assert.ok(nearGrainWater(controls.position)); camera.position.copy(controls.position);
  city.update(0,0,controls.position,camera.position,camera);
  assert.equal(controls.toggleDrive(),true); assert.match(controls.state.driveNotice,/接水.*模拟/);
  city.update(1,1,controls.position,camera.position,camera);
  const fill=city.grain.group.getObjectByName('GRAIN water in cup'),flow=city.grain.group.getObjectByName('GRAIN water stream');
  assert.ok(city.grain.group.visible && flow.visible); const height=fill.scale.y;
  city.update(2,1,controls.position,camera.position,camera); assert.ok(fill.scale.y>height);
  city.update(4,2,controls.position,camera.position,camera); assert.equal(flow.visible,false);
  assert.equal(controls.toggleDrive(),true); city.update(4.1,0.1,controls.position,camera.position,camera);
  assert.ok(flow.visible && fill.scale.y<height);
  for (const point of [[5.8,7],[7.5,7],[7.5,-6.7],[0,-6.7],[7.5,-6.7],[7.5,7],[0,7],[0,10.25]]) walkTo(controls,...local(...point));
});

test('the canteen and HOVER connect in both directions through the existing crossing', () => {
  const {city,controls}=fixture(),router=createRoadRouter(city);
  function inspect(path) {
    for (let index=1;index<path.length;index+=1) {
      const a=path[index-1],b=path[index],steps=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/0.1);
      if (!steps) continue;
      for (let i=0;i<=steps;i+=1) {
        const x=THREE.MathUtils.lerp(a.x,b.x,i/steps),z=THREE.MathUtils.lerp(a.z,b.z,i/steps);
        assert.ok(isWalkable(x,z,fixed(city,x,z),city.limit),`static obstacle at ${x},${z}`);
        if (Math.abs(z-810)<=8+PLAYER_RADIUS) assert.ok(Math.abs(x-354.5)+PLAYER_RADIUS<=1.1+1e-6,`unmarked crossing of z=810 at ${x},${z}`);
      }
    }
  }
  for (const path of GRAIN_NAVIGATION_ROUTES) inspect(path);
  const hover={x:HOVER_DELIVERY.entranceX,z:HOVER_DELIVERY.entranceZ},grain={x:GRAIN_CANTEEN.entranceX,z:GRAIN_CANTEEN.entranceZ};
  for (const [start,end] of [[hover,grain],[grain,hover]]) {
    const route=router.route(start,end,'walk'); assert.equal(route.ok,true,route.reason); inspect(route.path);
    assert.equal(controls.travelTo(start.x,start.z),true);
    for (const point of route.path) walkTo(controls,point.x,point.z);
  }
});

test('the entrance stays open and visible walls, roof and furniture have collision', () => {
  const model=createGrainCanteen(),{city}=fixture(); model.group.updateMatrixWorld(true);
  const size=new THREE.Box3().setFromObject(model.group);
  assert.ok(size.min.x>=-10.001 && size.max.x<=10.001 && size.min.z>=-10.501 && size.max.z<=10.501 && size.max.y<=model.height+0.001,`model bounds ${size.min.toArray()} ${size.max.toArray()}`);
  const doorHits=new THREE.Raycaster(new THREE.Vector3(0,2,10.5),new THREE.Vector3(0,0,-1)).intersectObject(model.group,true);
  assert.ok(!doorHits.some((hit)=>hit.point.z>9 && hit.point.z<9.4));
  assert.ok(isWalkable(...local(0,9.2),fixed(city,...local(0,9.2)),city.limit));
  const cases=[
    [[-5.7,2,10.5],[0,0,-1]],[[0,4.55,10.5],[0,0,-1]],[[0,9,0],[0,-1,0]],
    [[10,2,1.5],[-1,0,0]],[[-10,2,1.5],[1,0,0]],[[-5.7,1.5,-10.2],[0,0,1]],
    [[-5.1,2,0],[0,-1,0]],[[0,0.8,-4],[0,0,-1]],[[5.6,2,5.6],[0,0,-1]],
    [[0,2,-5.2],[0,-1,0]],[[-5.5,2,-8.2],[0,-1,0]],
    [[-6.17,1.34,-7.5],[0,0,-1]],[[-6.5,2.5,-8],[0,0,-1]],[[5.57,1.1,-0.1],[0,-1,0]],
  ];
  for (const [origin,direction] of cases) {
    const hit=new THREE.Raycaster(new THREE.Vector3(...origin),new THREE.Vector3(...direction)).intersectObject(model.group,true)[0];
    assert.ok(hit,`no geometry at ${origin}`);
    const [x,z]=local(hit.point.x,hit.point.z),y=hit.point.y;
    const boxes=[...city.nearbyObstacles(x,z),...city.nearbyLayerObstacles(x,z,y-0.02,y+0.02)];
    assert.ok(boxes.some((box)=>box.kind==='building' && x>=box.minX-0.001 && x<=box.maxX+0.001 && z>=box.minZ-0.001 && z<=box.maxZ+0.001 &&
      y>=(box.minY??-Infinity)-0.001 && y<=(box.maxY??box.flightMaxY??Infinity)+0.001),`visible geometry without collision at ${hit.point.toArray()}`);
  }
  for (const [x,z,type] of [[292.5,832.5,'circuitWorkshop'],[337.5,787.5,'hoverDelivery'],[382.5,832.5,'residentialGarden']]) {
    assert.ok(city.buildings.some((item)=>item.x===x&&item.z===z&&item.type===type),`neighbor ${type} missing`);
  }
  const [rearX,rearZ]=local(6.5,-9.42); assert.ok(city.isLayeredArea(rearX,rearZ));
  assert.ok(city.nearbyLayerObstacles(rearX,rearZ,0,1.8).some((box)=>rearX>=box.minX && rearX<=box.maxX && rearZ>=box.minZ && rearZ<=box.maxZ));
  for (const x of [4.2,7.4]) {
    const y=4.95+(x+9.2)*2.75/18.4-0.09;
    const hit=new THREE.Raycaster(new THREE.Vector3(x,y,3.2),new THREE.Vector3(0,0,1)).intersectObject(model.group,true)[0];
    assert.ok(hit && Math.abs(hit.point.z-3.47)<0.01,`sign support is not attached to the roof at ${x}`);
    const [wx,wz]=local(hit.point.x,hit.point.z);
    assert.ok(city.nearbyLayerObstacles(wx,wz,y-0.01,y+0.01).some((box)=>wx>=box.minX && wx<=box.maxX && wz>=box.minZ && wz<=box.maxZ && y>=box.minY && y<=box.maxY));
  }
  const rib=new THREE.Raycaster(new THREE.Vector3(0,9,0),new THREE.Vector3(0,-1,0)).intersectObject(model.group,true)[0];
  assert.ok(rib && rib.object.name==='GRAIN architectural detail' && rib.point.y>6.465,'roof rib is buried inside the roof');
  const [ribX,ribZ]=local(rib.point.x,rib.point.z);
  assert.ok(city.nearbyLayerObstacles(ribX,ribZ,rib.point.y-0.01,rib.point.y+0.01).some((box)=>rib.point.y>=box.minY && rib.point.y<=box.maxY));
});

test('individual meals rest on rimmed trays and stay within the recorded collision', () => {
  const model=createGrainCanteen(); model.group.updateMatrixWorld(true);
  for (const [name,x] of [['rice',-5],['greens',-2.5],['roast',0],['bun -0.32',2.5],['bun 0',2.5],['bun 0.32',2.5],['vegetables',5]]) {
    const item=model.group.getObjectByName(`GRAIN dish ${name}`); assert.ok(item,`missing ${name}`);
    const bounds=new THREE.Box3().setFromObject(item);
    assert.ok(bounds.min.x>=x-0.745 && bounds.max.x<=x+0.745 && bounds.min.z>=-5.62 && bounds.max.z<=-4.78,
      `${name} extends beyond its tray`);
    assert.ok(bounds.min.y<=1.22001 && bounds.max.y<=1.49,`${name} floats above the tray or leaves its collision`);
    const collision=model.layerColliders.find((box)=>box.minX<=bounds.min.x && box.maxX>=bounds.max.x && box.minZ<=bounds.min.z && box.maxZ>=bounds.max.z && box.minY<=bounds.min.y && box.maxY>=bounds.max.y);
    assert.ok(collision,`${name} has no enclosing flight collision`);
  }
  for (const x of [-5,-2.5,0,2.5,5]) {
    const hits=new THREE.Raycaster(new THREE.Vector3(x,1.25,-4.6),new THREE.Vector3(0,0,-1)).intersectObject(model.group,true);
    assert.ok(hits.some((hit)=>Math.abs(hit.point.z+4.775)<0.005),`tray ${x} lacks a raised front rim`);
  }
});

test('the simulated water stays within its cup through the full fill and restarts', () => {
  const model=createGrainCanteen(),activity=createGrainActivity(),cup=model.group.getObjectByName('GRAIN cup');
  model.group.updateMatrixWorld(true); const cupBox=new THREE.Box3().setFromObject(cup);
  const fill=activity.group.getObjectByName('GRAIN water in cup'),flow=activity.group.getObjectByName('GRAIN water stream');
  activity.interact();
  for (let tick=0;tick<45;tick+=1) {
    activity.update(0.1,true); activity.group.updateMatrixWorld(true);
    const water=new THREE.Box3().setFromObject(fill).applyMatrix4(activity.group.matrixWorld.clone().invert());
    assert.ok(cupBox.containsBox(water),`water left the cup at ${tick}`);
    if (tick<39) assert.ok(flow.visible); else assert.equal(flow.visible,false);
  }
  activity.interact(); activity.update(0.1,true); assert.ok(flow.visible && fill.scale.y<0.01);
});

test('the sloped roof and entrance canopy shelter from rain and block flight', () => {
  const {city,camera,controls}=fixture(),site=GRAIN_CANTEEN; city.toggleWeather();
  for (const [x,y,z,sheltered] of [[site.x,1.7,site.z,true],[site.x-7,1.7,site.z,true],
    [site.x,1.7,site.z-9.72,true],[site.x,1.7,site.z-12,false]]) {
    camera.position.set(x,y,z); city.update(0.5,0.5,controls.position,camera.position,camera,camera.position);
    assert.equal(city.underRainRoof,sheltered,`rain shelter at ${x},${y},${z}`);
  }
  assert.equal(GRAIN_ROOFS.length,17); assert.equal(controls.toggleFlight(),true);
  const [aisleX,aisleZ]=local(0,-6.7);
  assert.equal(controls.travelTo(aisleX,aisleZ,2.5),true);
  assert.ok(Math.hypot(controls.position.x-aisleX,controls.position.z-aisleZ)<0.01,'kitchen aisle lacks flight clearance');
  for (const [x,z,y] of [[0,0,6.325],[-7,0,5.3],[7,0,7.4],[0,9.72,3.66]]) {
    const [wx,wz]=local(x,z); assert.equal(controls.travelTo(wx,wz,y),true);
    assert.ok(Math.hypot(controls.position.x-wx,controls.position.z-wz)>0.01,`flight selection entered roof at ${x},${y},${z}`);
  }
  assert.equal(controls.travelTo(site.x,site.z,30),true); assert.equal(controls.toggleFlight(),true);
  assert.ok(Math.abs(controls.position.x-site.x)>9.4 || Math.abs(controls.position.z-site.z)>9.4,'landed through the roof');
});
