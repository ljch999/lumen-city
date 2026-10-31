import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VOLT_CENTER, VOLT_NAVIGATION_ROUTES, VOLT_ROOFS, createVoltCenter, nearVoltControl } from '../src/city/volt-center.js';
import { GRAIN_CANTEEN } from '../src/city/grain-canteen.js';
import { PLAYER_RADIUS, isWalkable } from '../src/city/navigation.js';
import { createControls } from '../src/city/controls.js';
import { createRoadRouter } from '../src/city/road-routing.js';
import { cityPlaces } from '../src/city/city-places.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
const noop=()=>{};
const context=new Proxy({createLinearGradient:()=>({addColorStop:noop}),createRadialGradient:()=>({addColorStop:noop}),measureText:(text)=>({width:text.length*9})},{
  get:(target,key)=>key in target?target[key]:noop,set:(target,key,value)=>(target[key]=value,true),
});
class Surface extends EventTarget {
  style={}; hidden=false;
  querySelector() {return {textContent:''};}
  setPointerCapture() {}
  requestPointerLock() {}
  getBoundingClientRect() {return {left:0,top:0,width:100,height:100};}
}
globalThis.document={baseURI:new URL('../',import.meta.url).href,pointerLockElement:null,createElement:()=>({getContext:()=>context})};
globalThis.matchMedia=()=>({matches:false});
THREE.TextureLoader.prototype.loadAsync=async()=>new THREE.Texture();
GLTFLoader.prototype.loadAsync=async function(url) {
  const bytes=fs.readFileSync(fileURLToPath(url).replace('/city-assets/','/public/city-assets/'));
  const loader=new GLTFLoader();loader.register(()=>({name:'skip-images',loadTexture:()=>Promise.resolve(new THREE.Texture())}));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
};
const [{loadTreeModels},{loadUrbanLandmarks},{createCity}]=await Promise.all([
  import('../src/city/realistic-trees.js'),import('../src/city/urban-landmarks.js'),import('../src/city/world.js'),
]);
await Promise.all([loadTreeModels(),loadUrbanLandmarks()]);
function fixture() {
  globalThis.window=new Surface();window.innerHeight=800;
  const scene=new THREE.Scene(),city=createCity(scene),camera=new THREE.PerspectiveCamera(65,1,0.1,3000),start=new Surface();
  camera.position.set(10.5,1.7,35);
  const controls=createControls({canvas:new Surface(),camera,scene,city,intro:new Surface(),start,hud:new Surface(),touchControls:new Surface(),joystick:new Surface(),knob:new Surface()});
  start.dispatchEvent(new Event('click'));controls.update(0);return {scene,city,camera,controls};
}
function key(type,code) {
  const event=new Event(type,{cancelable:true});Object.defineProperty(event,'code',{value:code});window.dispatchEvent(event);
}
function walkTo(controls,x,z) {
  key('keydown','KeyW');
  for (let tick=0;tick<900 && Math.hypot(x-controls.position.x,z-controls.position.z)>0.11;tick+=1) {
    controls.state.yaw=Math.atan2(controls.position.x-x,controls.position.z-z);controls.update(0.02);
  }
  key('keyup','KeyW');
  assert.ok(Math.hypot(x-controls.position.x,z-controls.position.z)<=0.11,`walking to ${x},${z} blocked at ${controls.position.toArray()}`);
}
const local=(x,z)=>[VOLT_CENTER.x-x,VOLT_CENTER.z-z];
const fixed=(city,x,z)=>city.nearbyObstacles(x,z).filter((box)=>!['vehicle','player-vehicle','pedestrian'].includes(box.kind));

test('the entrance and real control let a visitor cycle three simulated route displays',()=>{
  const {city,camera,controls}=fixture(),place=cityPlaces(city).find(([name])=>name==='滨海·VOLT 低空出行中心入口');
  assert.ok(place);assert.equal(controls.travelTo(...place.slice(1,3)),true);
  const record=city.buildings.find((item)=>item.type==='voltCenter');
  assert.deepEqual([record.x,record.z,record.rotation,record.scaleX,record.scaleY,record.scaleZ],[337.5,877.5,Math.PI,1,1,1]);
  for (const point of [[0,7],[5.6,7],[5.6,6.1]]) walkTo(controls,...local(...point));
  assert.ok(nearVoltControl(controls.position));camera.position.copy(controls.position);
  city.update(0,0,controls.position,camera.position,camera);
  const screens=city.volt.group.children;assert.equal(screens.filter((item)=>item.visible).length,1);
  for (const [index,name] of [[1,'起降'],[2,'航路'],[0,'起点']]) {
    assert.equal(controls.toggleDrive(),true);assert.match(controls.state.driveNotice,new RegExp(name));
    assert.equal(screens.filter((item)=>item.visible).length,1);assert.equal(screens[index].visible,true);
  }
  for (const point of [[5.6,7],[0,7],[0,10.25]]) walkTo(controls,...local(...point));
});

test('GRAIN and VOLT connect both ways along the existing crossing',()=>{
  const {city,controls}=fixture(),router=createRoadRouter(city);
  function inspect(path) {
    for (let index=1;index<path.length;index+=1) {
      const a=path[index-1],b=path[index],steps=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/0.1);
      if (!steps) continue;
      for (let i=0;i<=steps;i+=1) {
        const x=THREE.MathUtils.lerp(a.x,b.x,i/steps),z=THREE.MathUtils.lerp(a.z,b.z,i/steps);
        assert.ok(isWalkable(x,z,fixed(city,x,z),city.limit),`static obstacle at ${x},${z}`);
        if (Math.abs(z-855)<=5+PLAYER_RADIUS) assert.ok(Math.abs(x-354.5)+PLAYER_RADIUS<=1.1+1e-6,`unmarked crossing of z=855 at ${x},${z}`);
      }
    }
  }
  for (const path of VOLT_NAVIGATION_ROUTES) inspect(path);
  const grain={x:GRAIN_CANTEEN.entranceX,z:GRAIN_CANTEEN.entranceZ},volt={x:VOLT_CENTER.entranceX,z:VOLT_CENTER.entranceZ};
  for (const [start,end] of [[grain,volt],[volt,grain]]) {
    const route=router.route(start,end,'walk');assert.equal(route.ok,true,route.reason);inspect(route.path);
    assert.equal(controls.travelTo(start.x,start.z),true);
    for (const point of route.path) walkTo(controls,point.x,point.z);
  }
});

test('the entrance remains open and visible walls, exhibits and tower have collision',()=>{
  const model=createVoltCenter(),{city}=fixture();model.group.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(model.group);
  assert.ok(bounds.min.x>=-10.001&&bounds.max.x<=10.001&&bounds.min.z>=-10.501&&bounds.max.z<=10.501&&bounds.max.y<=model.height+0.001,`model bounds ${bounds.min.toArray()} ${bounds.max.toArray()}`);
  const door=new THREE.Raycaster(new THREE.Vector3(0,2,10.5),new THREE.Vector3(0,0,-1)).intersectObject(model.group,true);
  assert.ok(!door.some((hit)=>hit.point.z>9&&hit.point.z<9.4));
  assert.ok(isWalkable(...local(0,9.2),fixed(city,...local(0,9.2)),city.limit));
  const cases=[[[5,2,10.5],[0,0,-1]],[[0,4.6,10.5],[0,0,-1]],[[10,2,1],[-1,0,0]],[[-10,2,1],[1,0,0]],
    [[0,3,-10],[0,0,1]],[[0,2,-0.3],[0,0,-1]],[[0,40,0],[0,-1,0]],[[0,14,10],[0,0,-1]],[[0,28,10],[0,0,-1]]];
  for (const [origin,direction] of cases) {
    const hit=new THREE.Raycaster(new THREE.Vector3(...origin),new THREE.Vector3(...direction)).intersectObject(model.group,true)[0];
    assert.ok(hit,`no geometry at ${origin}`);
    const [x,z]=local(hit.point.x,hit.point.z),y=hit.point.y;
    const boxes=[...city.nearbyObstacles(x,z),...city.nearbyLayerObstacles(x,z,y-0.02,y+0.02)];
    assert.ok(boxes.some((box)=>box.kind==='building'&&x>=box.minX-0.001&&x<=box.maxX+0.001&&z>=box.minZ-0.001&&z<=box.maxZ+0.001&&
      y>=(box.minY??-Infinity)-0.001&&y<=(box.maxY??box.flightMaxY??Infinity)+0.001),`visible geometry without collision at ${hit.point.toArray()}`);
  }
  assert.ok(model.group.getObjectByName('VOLT aircraft fuselage'));
  assert.ok(model.group.getObjectByName('VOLT aircraft cockpit'));
  assert.equal(model.group.children.filter((item)=>item.name.startsWith('VOLT rotor guard')).length,4);
  const plaqueHits=new THREE.Raycaster(new THREE.Vector3(0,0.38,0),new THREE.Vector3(0,0,-1)).intersectObject(model.group,true)
    .filter((hit)=>hit.point.z> -0.57&&hit.point.z< -0.53).map((hit)=>hit.point.z);
  const plaqueDepths=plaqueHits.filter((z,index,all)=>index===0||Math.abs(z-all[index-1])>0.0001);
  assert.ok(plaqueDepths.length>=2&&plaqueDepths[0]-plaqueDepths[1]<=0.011,'aircraft information plaque is detached from its plinth');
  const fuselage=model.group.getObjectByName('VOLT aircraft fuselage');
  for (const x of [-0.25,0.25]) for (const z of [-3.15,-2.25]) {
    const support=model.group.getObjectByName(`VOLT aircraft support ${x} ${z}`);
    const supportBox=new THREE.Box3().setFromObject(support),top=supportBox.max.y;
    const hit=new THREE.Raycaster(new THREE.Vector3(x,0.8,z),new THREE.Vector3(0,1,0)).intersectObject(fuselage)[0];
    assert.ok(hit && hit.point.y<=top,`support does not touch fuselage at ${x},${z}`);
    const skid=new THREE.Box3().setFromObject(model.group.getObjectByName(`VOLT aircraft skid ${x}`));
    assert.ok(skid.intersectsBox(supportBox) && Math.abs(skid.min.y-0.74)<0.001,'skid is detached from support or plinth');
  }
  for (const x of [-0.44,0.44]) {
    const box=new THREE.Box3().setFromObject(model.group.getObjectByName(`VOLT battery enclosure ${x}`));
    const hit=new THREE.Raycaster(new THREE.Vector3(Math.sign(x),1.2,-2.65),new THREE.Vector3(-Math.sign(x),0,0)).intersectObject(fuselage)[0];
    assert.ok(hit&&box.containsPoint(hit.point),`battery enclosure is detached at ${x}`);
  }
  for (const x of [-2.05,2.05]) for (const z of [-3.55,-1.85]) {
    const guard=model.group.getObjectByName(`VOLT rotor guard ${x} ${z}`),wing=model.group.getObjectByName(`VOLT aircraft wing ${z}`);
    const intersection=new THREE.Raycaster(new THREE.Vector3(x-Math.sign(x)*0.52,1.1,z+0.007),new THREE.Vector3(0,1,0)).intersectObject(guard)[0];
    assert.ok(intersection && intersection.point.y<=new THREE.Box3().setFromObject(wing).max.y+0.002,`rotor guard lacks wing support at ${x},${z}`);
    const motor=new THREE.Box3().setFromObject(model.group.getObjectByName(`VOLT motor ${x} ${z}`));
    for (const axis of ['X','Z']) for (const side of [-1,1]) {
      const blade=new THREE.Box3().setFromObject(model.group.getObjectByName(`VOLT rotor blade ${axis} ${x} ${z} ${side}`));
      assert.ok(blade.intersectsBox(motor),`rotor blade is detached from motor at ${x},${z}`);
      for (const bx of [blade.min.x,blade.max.x]) for (const bz of [blade.min.z,blade.max.z])
        assert.ok(Math.hypot(bx-x,bz-z)<0.48,`rotor blade enters guard at ${x},${z}`);
    }
  }
  for (const [x,z,type] of [[337.5,832.5,'grainCanteen'],[292.5,877.5,'lumeSalon'],[382.5,877.5,'irisOptics']]) {
    assert.ok(city.buildings.some((item)=>item.x===x&&item.z===z&&item.type===type),`neighbor ${type} missing`);
  }
});

test('the roof shelters the lobby and the tower excludes flight placement without blocking the entrance',()=>{
  const {city,camera,controls}=fixture(),site=VOLT_CENTER;city.toggleWeather();
  for (const [x,y,z,sheltered] of [[site.x,1.7,site.z,true],[site.x,1.7,site.z-9.72,true],[site.x,1.7,site.z-12,false]]) {
    camera.position.set(x,y,z);city.update(0.5,0.5,controls.position,camera.position,camera,camera.position);
    assert.equal(city.underRainRoof,sheltered,`rain shelter at ${x},${y},${z}`);
  }
  assert.equal(VOLT_ROOFS.length,2);assert.equal(controls.toggleFlight(),true);
  for (const [x,z,y] of [[0,0,5.45],[0,0,14],[0,0,27],[0,9.72,3.76]]) {
    const [wx,wz]=local(x,z);assert.equal(controls.travelTo(wx,wz,y),true);
    assert.ok(Math.hypot(controls.position.x-wx,controls.position.z-wz)>0.01,`flight selection entered solid at ${x},${y},${z}`);
  }
  assert.equal(controls.travelTo(site.x,site.z,45),true);assert.equal(controls.toggleFlight(),true);
  assert.ok(Math.abs(controls.position.x-site.x)>9.4||Math.abs(controls.position.z-site.z)>9.4,'landed through the roof');
});

test('continuous flight passes through the entry while glazing and roof stop it',()=>{
  const {controls}=fixture(),site=VOLT_CENTER;assert.equal(controls.toggleFlight(),true);
  function flyIn(localX) {
    const [x,z]=local(localX,12);assert.equal(controls.travelTo(x,z,2.5),true);
    controls.state.yaw=Math.PI;key('keydown','KeyW');
    for (let tick=0;tick<150;tick+=1) {controls.state.yaw=Math.PI;controls.update(0.02);}
    key('keyup','KeyW');return controls.position.z;
  }
  assert.ok(flyIn(0)>site.z-7,'flight could not pass the doorway');
  assert.ok(flyIn(5.7)<site.z-9.2-PLAYER_RADIUS+0.02,'flight crossed the front glazing');
  assert.equal(controls.travelTo(site.x,site.z,40),true);
  controls.state.flySpeed=120;controls.setVertical(-1);controls.update(0.05);controls.update(0.05);controls.setVertical(0);
  assert.ok(controls.position.y>35.5,`flight crossed the tower roof at ${controls.position.y}`);
});

test('the layered tower facade stays inside its flight collision at sampled front, back and side points',()=>{
  const model=createVoltCenter(),{city}=fixture();model.group.updateMatrixWorld(true);
  for (const y of [7,10,15,19,22,23,27,30,32]) for (const offset of [-4,0,3]) {
    for (const [origin,direction] of [
      [[offset,y,11],[0,0,-1]],[[offset,y,-11],[0,0,1]],
      [[11,y,offset],[-1,0,0]],[[-11,y,offset],[1,0,0]],
    ]) {
      const hit=new THREE.Raycaster(new THREE.Vector3(...origin),new THREE.Vector3(...direction)).intersectObject(model.group,true)[0];
      assert.ok(hit,`tower is missing at ${origin}`);
      const [x,z]=local(hit.point.x,hit.point.z);
      const layers=city.nearbyLayerObstacles(x,z,y-0.01,y+0.01);
      assert.ok(layers.some((box)=>box.flightSweep && x>=box.minX-0.001 && x<=box.maxX+0.001 &&
        z>=box.minZ-0.001 && z<=box.maxZ+0.001 && y>=box.minY && y<=box.maxY),`tower detail protrudes beyond flight collision at ${hit.point.toArray()}`);
    }
  }
});

test('projecting facade fins and supported roof equipment block flight at their visible surfaces',()=>{
  const model=createVoltCenter(),{city,controls}=fixture();model.group.updateMatrixWorld(true);
  const samples=[
    [[-5.36,14,10],[0,0,-1],6.2,'z'],
    [[-0.74,27.8,10],[0,0,-1],4.2,'z'],
    [[10,14,-4.95],[-1,0,0],7.3,'x'],
    [[10,27.8,-4.55],[-1,0,0],6.6,'x'],
    [[-2.5,40,2],[0,-1,0],35.15,'y'],
    [[2.9,40,2],[0,-1,0],35.15,'y'],
  ];
  assert.equal(controls.toggleFlight(),true);
  for (const [origin,direction,minimum,axis] of samples) {
    const hit=new THREE.Raycaster(new THREE.Vector3(...origin),new THREE.Vector3(...direction)).intersectObject(model.group,true)[0];
    assert.ok(hit && hit.point[axis]>minimum,`projecting detail missing at ${origin}`);
    const [x,z]=local(hit.point.x,hit.point.z),y=hit.point.y;
    const covers=(box)=>x>=box.minX-0.001&&x<=box.maxX+0.001&&z>=box.minZ-0.001&&z<=box.maxZ+0.001&&y>=box.minY-0.001&&y<=box.maxY+0.001;
    assert.ok(city.nearbyLayerObstacles(x,z,y-0.01,y+0.01).some((box)=>box.flightSweep&&covers(box)),`detail lacks swept flight collision at ${hit.point.toArray()}`);
    assert.ok(city.flightTravelExclusions.some(covers),`flight placement can enter detail at ${hit.point.toArray()}`);
    assert.equal(controls.travelTo(x,z,y),true);
    assert.ok(Math.hypot(controls.position.x-x,controls.position.z-z)>0.01||Math.abs(controls.position.y-y)>0.01,`flight placed inside detail at ${hit.point.toArray()}`);
  }
  for (const x of [-2.5,2.9]) {
    const unit=model.group.getObjectByName(`VOLT roof ventilation ${x}`),bounds=new THREE.Box3().setFromObject(unit);
    const support=new THREE.Raycaster(new THREE.Vector3(x,bounds.min.y+0.005,2),new THREE.Vector3(0,-1,0)).intersectObject(model.group,true)[0];
    assert.ok(support && Math.abs(support.point.y-bounds.min.y)<0.011,`roof unit is not supported at ${x}`);
  }
  const [finX,finZ]=local(-5.36,8.5);
  assert.equal(controls.travelTo(finX,finZ,14),true);
  assert.ok(Math.hypot(controls.position.x-finX,controls.position.z-finZ)<0.01);
  controls.state.yaw=Math.PI;controls.state.flySpeed=100;key('keydown','KeyW');controls.update(0.05);key('keyup','KeyW');
  assert.ok(controls.position.z<VOLT_CENTER.z-6.32-PLAYER_RADIUS+0.03,'fast flight passed through a facade fin');
  const [roofX,roofZ]=local(-2.5,2);
  assert.equal(controls.travelTo(roofX,roofZ,40),true);
  controls.setVertical(-1);controls.update(0.05);controls.update(0.05);controls.setVertical(0);
  assert.ok(controls.position.y>37.0,'fast descent passed through roof equipment');
});

test('the distant tower retains both steps and does not overlap its detailed view',()=>{
  const {city,camera}=fixture(),record=city.buildings.find((item)=>item.type==='voltCenter');
  const tiers=record.proxyParts.filter((part)=>part.palette==='glass' && part.y>10);
  assert.equal(tiers.length,2);
  const details=[[-5.36,14,6.2],[-2.5,34.8,2]].map(([x,y,z])=>record.proxyParts.find((part)=>
    part.palette==='roof'&&Math.abs(x-part.x)<part.w/2&&Math.abs(y-part.y)<part.h/2&&Math.abs(z-part.z)<part.d/2));
  assert.ok(details.every(Boolean),'distant facade fin or roof equipment is missing');
  const matrix=new THREE.Matrix4();
  function updateAt(x,z) {
    camera.position.set(x,4,z);camera.lookAt(record.x,12,record.z);camera.updateMatrixWorld();
    city.update(0,0.05,camera.position,camera.position,camera);
    return [...tiers,...details].map((part)=>{part.proxy.getMatrixAt(part.index,matrix);return matrix.elements[13];});
  }
  assert.ok(updateAt(record.x,record.z+20).every((y)=>y < -900),'distant geometry overlaps the nearby detail');
  assert.ok(updateAt(10.5,35).every((y)=>y > 0),'distant tower geometry is missing');
});
