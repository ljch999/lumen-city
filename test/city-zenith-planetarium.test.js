import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ZENITH_PLANETARIUM, ZENITH_NAVIGATION_ROUTES, ZENITH_ROOFS, createZenithPlanetarium, nearZenithConsole } from '../src/city/zenith-planetarium.js';
import { MOSAIC_MARKET } from '../src/city/mosaic-market.js';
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
const local=(x,z) => [ZENITH_PLANETARIUM.x-x,ZENITH_PLANETARIUM.z-z];
const fixed=(city,x,z) => city.nearbyObstacles(x,z).filter((box) => !['vehicle','player-vehicle','pedestrian'].includes(box.kind));

test('the public hall is reachable and its actual console cycles three simulated skies', () => {
  const {city,camera,controls}=fixture(), place=cityPlaces(city).find(([name]) => name==='滨海·ZENITH 星空馆入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1,3)),true);
  const record=city.buildings.find((item) => item.type==='zenithPlanetarium');
  assert.deepEqual([record.x,record.z,record.rotation,record.scaleX,record.scaleY,record.scaleZ],[337.5,697.5,Math.PI,1,1,1]);
  for (const point of [[0,7],[5.6,7],[5.6,5.9]]) walkTo(controls,...local(...point));
  assert.ok(nearZenithConsole(controls.position)); camera.position.copy(controls.position);
  city.update(0,0,controls.position,camera.position,camera);
  const groups=city.zenith.group.children;
  assert.ok(city.zenith.group.visible && groups.length===3);
  for (const mode of [2,3,1]) {
    assert.equal(controls.toggleDrive(),true); assert.match(controls.state.driveNotice,new RegExp(`星图示意 ${mode}.*模拟`));
    assert.deepEqual(groups.map((group) => group.visible),[1,2,3].map((index) => index===mode));
  }
  for (const point of [[5.6,7],[0,7],[0,10.25]]) walkTo(controls,...local(...point));
});

test('MOSAIC and ZENITH connect in both directions along marked crossings with player clearance', () => {
  const {city,controls}=fixture(), router=createRoadRouter(city);
  function inspect(path) {
    for (let index=1;index<path.length;index+=1) {
      const a=path[index-1],b=path[index],steps=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/0.1);
      if (!steps) continue;
      for (let i=0;i<=steps;i+=1) {
        const x=THREE.MathUtils.lerp(a.x,b.x,i/steps),z=THREE.MathUtils.lerp(a.z,b.z,i/steps);
        assert.ok(isWalkable(x,z,fixed(city,x,z),city.limit),`static obstacle at ${x},${z}`);
        if (Math.abs(x-360)<=5+PLAYER_RADIUS) assert.ok(Math.abs(z-683.5)+PLAYER_RADIUS<=1.1+1e-6,`unmarked crossing of x=360 at ${x},${z}`);
        if (Math.abs(z-675)<=8+PLAYER_RADIUS) assert.ok(Math.abs(x-365.5)+PLAYER_RADIUS<=1.1+1e-6,`unmarked crossing of z=675 at ${x},${z}`);
      }
    }
  }
  for (const path of ZENITH_NAVIGATION_ROUTES) inspect(path);
  const zenith={x:ZENITH_PLANETARIUM.entranceX,z:ZENITH_PLANETARIUM.entranceZ},mosaic={x:MOSAIC_MARKET.entranceX,z:MOSAIC_MARKET.entranceZ};
  for (const [start,end] of [[zenith,mosaic],[mosaic,zenith]]) {
    const route=router.route(start,end,'walk'); assert.equal(route.ok,true,route.reason); inspect(route.path);
    assert.equal(controls.travelTo(start.x,start.z),true);
    for (const point of route.path) walkTo(controls,point.x,point.z);
  }
});

test('visible walls, lantern, solar panels and canopy have corresponding height-limited collision', () => {
  const model=createZenithPlanetarium(),{city}=fixture(); model.group.updateMatrixWorld(true);
  const size=new THREE.Box3().setFromObject(model.group);
  assert.ok(size.min.x>=-10.001 && size.max.x<=10.001 && size.min.z>=-10.501 && size.max.z<=10.501 && size.max.y<=model.height+0.001);
  const cases=[
    [[-5.9,2,10.5],[0,0,-1]],[[0,4.95,10.5],[0,0,-1]],[[0,8,4.5],[0,-1,0]],
    [[0,6.8,10],[0,0,-1]],[[-6.5,8,10],[0,0,-1]],[[6.8,8,-5.6],[0,-1,0]],[[0,4,9.75],[0,-1,0]],
    [[5.6,1.8,5],[0,0,-1]],[[0,3,-2.4],[0,-1,0]],[[0,1.43,-1.5],[0,0,-1]],[[0,2.26,-1],[0,0,-1]],
    [[0,2.1,-5],[0,0,-1]],[[8.25,2.2,-2],[1,0,0]],[[8.2,3.5,-2],[1,0,0]],
  ];
  for (const [origin,direction] of cases) {
    const hit=new THREE.Raycaster(new THREE.Vector3(...origin),new THREE.Vector3(...direction)).intersectObject(model.group,true)[0];
    assert.ok(hit,`no geometry at ${origin}`);
    const [x,z]=local(hit.point.x,hit.point.z),y=hit.point.y;
    const boxes=[...city.nearbyObstacles(x,z),...city.nearbyLayerObstacles(x,z,y-0.02,y+0.02)];
    assert.ok(boxes.some((box) => box.kind==='building' && x>=box.minX-0.001 && x<=box.maxX+0.001 && z>=box.minZ-0.001 && z<=box.maxZ+0.001 &&
      y>=(box.minY??-Infinity)-0.001 && y<=(box.maxY??box.flightMaxY??Infinity)+0.001),`visual geometry without collision at ${hit.point.toArray()}`);
  }
});

test('the rear facade is visible from VERDE and remains inside the wall collision', () => {
  const model=createZenithPlanetarium(),{city,controls}=fixture(); model.group.updateMatrixWorld(true);
  for (const name of ['frame','panel','orbit','ellipse','planet']) {
    const object=model.group.getObjectByName(`ZENITH rear facade ${name}`); assert.ok(object);
    const bounds=new THREE.Box3().setFromObject(object);
    assert.ok(model.colliders.some((box) => bounds.min.x>=box.minX-1e-6 && bounds.max.x<=box.maxX+1e-6 &&
      bounds.min.z>=box.minZ-1e-6 && bounds.max.z<=box.maxZ+1e-6 && bounds.max.y<=box.flightMaxY+1e-6),
    `${name} extends beyond the rear wall collision`);
  }
  for (const [x,y] of [[-7.5,3],[-4.55,2.7],[2.2,3.35],[7.5,1]]) {
    const hit=new THREE.Raycaster(new THREE.Vector3(x,y,-10.5),new THREE.Vector3(0,0,1)).intersectObject(model.group,true)[0];
    assert.ok(hit && hit.point.z < -9.322,`rear detail missing at ${x},${y}`);
    const [wx,wz]=local(hit.point.x,hit.point.z);
    assert.ok(city.nearbyObstacles(wx,wz).some((box) => box.kind==='building' &&
      wx>=box.minX && wx<=box.maxX && wz>=box.minZ && wz<=box.maxZ && y<=box.flightMaxY),
    `rear detail extends beyond the wall collision at ${hit.point.toArray()}`);
  }
  assert.equal(controls.toggleFlight(),true);
  const [x,z]=local(0,-9.81);
  assert.equal(controls.travelTo(x,z,3),true);
  assert.ok(Math.hypot(controls.position.x-x,controls.position.z-z)>0.01,'flight placement entered the raised facade');
  const [clearX,clearZ]=local(0,-10.3);
  assert.equal(controls.travelTo(clearX,clearZ,3),true);
  assert.ok(Math.hypot(controls.position.x-clearX,controls.position.z-clearZ)<0.02,'clear air behind the facade was blocked');
});

test('the rear facade keeps a distant silhouette without overlapping its detailed model', () => {
  const {city,camera}=fixture(), record=city.buildings.find((item) => item.type==='zenithPlanetarium');
  const facade=record.proxyParts.find((part) => part.palette==='policeTrim' && part.z<0);
  assert.ok(facade,'the rear facade is missing from the distant view');
  const matrix=new THREE.Matrix4();
  function updateAt(x,z) {
    camera.position.set(x,4,z); camera.lookAt(record.x,3,record.z); camera.updateMatrixWorld();
    city.update(0,0.05,camera.position,camera.position,camera);
    facade.proxy.getMatrixAt(facade.index,matrix); return matrix.elements[13];
  }
  assert.ok(updateAt(record.x,record.z+20)<-900,'the distant facade overlaps the detailed building');
  assert.ok(updateAt(10.5,35)>0,'the distant facade did not return after leaving the block');
});

test('projector and wall exhibits have physical mounts and clear lens and ring geometry', () => {
  const model=createZenithPlanetarium(); model.group.updateMatrixWorld(true);
  const object=(name) => { const found=model.group.getObjectByName(`ZENITH ${name}`); assert.ok(found,`missing ${name}`); return found; };
  const bounds=(name) => new THREE.Box3().setFromObject(object(name),true);
  const base=bounds('projector base'),mast=bounds('projector mast'),globe=bounds('projector globe');
  const meridian=bounds('projector meridian'),equator=object('projector equator');
  const lens=bounds('projector lens'),glass=bounds('projector lens glass');
  assert.ok(Math.abs(base.max.y-mast.min.y)<0.0001 && mast.intersectsBox(globe),'projector mast is not supported');
  assert.ok(globe.intersectsBox(lens) && Math.abs(glass.min.z-lens.max.z)<0.0001,'lens or glass is detached');
  for (const index of [1,2]) {
    const bracket=bounds(`projector bracket ${index}`);
    assert.ok(Math.abs(bracket.min.y-base.max.y)<0.0001 && bracket.intersectsBox(meridian),`bracket ${index} is detached`);
  }
  const points=equator.geometry.getAttribute('position');
  for (let i=0;i<points.count;i+=1) {
    const z=points.getZ(i)+equator.position.z;
    if (z>=lens.min.z && z<=lens.max.z) assert.ok(Math.hypot(points.getX(i),points.getY(i))>0.16,`equatorial ring enters the lens at vertex ${i}`);
  }
  for (const type of ['moon','planet']) for (const index of [1,2,3]) {
    const mount=bounds(`${type} mount ${index}`),item=bounds(`${type} model ${index}`);
    assert.ok(mount.max.x>=8.61-0.0001 && mount.min.x<=item.max.x+0.0001,`${type} ${index} is detached from its wall panel`);
  }
  assert.ok(bounds('orbit mount').intersectsBox(bounds('planet orbit')),'orbit ring is detached');
  assert.ok(bounds('prism mount').intersectsBox(bounds('prism model')),'prism is detached');
  for (const index of [1,2,3,4]) assert.ok(Math.abs(bounds(`spectrum bar ${index}`).max.x-8.61)<0.0001,`spectrum bar ${index} is detached`);
});

test('the console screen stops flight placement and the camera at its upper edge', () => {
  const {scene,city,camera,controls}=fixture(); assert.equal(controls.toggleFlight(),true);
  const [x,z]=local(5.6,3.9); assert.equal(controls.travelTo(x,z,3.65),true);
  assert.ok(Math.hypot(controls.position.x-x,controls.position.z-z)>0.1,'flight selection entered the screen');
  const [clearX,clearZ]=local(4.1,3.9); assert.equal(controls.travelTo(clearX,clearZ,3.65),true);
  assert.ok(Math.hypot(controls.position.x-clearX,controls.position.z-clearZ)<0.02,'free space beside the screen was blocked');
  const obstaclesAt=(px,pz,minY,maxY) => city.nearbyObstacles(px,pz).concat(city.nearbyLayerObstacles(px,pz,minY,maxY))
    .filter((box) => !['water','pedestrian','lift-moving','lift-empty-shaft'].includes(box.kind));
  const rig=createCameraRig(scene,camera,obstaclesAt,city.limit,city.groundHeight,undefined,city.cameraSlabs,city.walkSurface);
  const state={view:'third',mode:'fly',yaw:0,pitch:0,bodyYaw:0,followDistance:5};
  const [px,pz]=local(5.6,5.8),player=new THREE.Vector3(px,2.44,pz); rig.update(player,state,false,0);
  assert.ok(camera.position.z<z-0.2,`camera crossed the console: ${camera.position.toArray()}`);
  player.x=clearX; rig.reset(); rig.update(player,state,false,0);
  assert.ok(camera.position.z>z+0.2,'camera was blocked beside the console');
});

test('roof shelters the hall and flight movement can enter through the doorway but not through glazing', () => {
  const {city,camera,controls}=fixture(), site=ZENITH_PLANETARIUM; city.toggleWeather();
  for (const [x,y,z,sheltered] of [[site.x,1.7,site.z,true],[site.x,1.7,site.z-9.75,true],[site.x,1.7,site.z-12,false]]) {
    camera.position.set(x,y,z); city.update(0.5,0.5,controls.position,camera.position,camera,camera.position);
    assert.equal(city.underRainRoof,sheltered,`rain shelter at ${x},${y},${z}`);
  }
  assert.ok(ZENITH_ROOFS.length===3); assert.equal(controls.toggleFlight(),true);
  for (const [x,z,y] of [[0,0,5.5],[6.8,-5.6,5.72],[5.75,4.5,6.8],[-6.5,9.2,8]]) {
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
  assert.ok(flyIn(5.9)<site.z-9.2-PLAYER_RADIUS+0.02,'flight crossed the glazed wall');
});
