import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createTraffic, crosswalkPath } from '../src/city/traffic.js';

const gap = (a, b) => Math.hypot(Math.max(a.minX - b.maxX, b.minX - a.maxX, 0), Math.max(a.minZ - b.maxZ, b.minZ - a.maxZ, 0));
const place = (car) => {
  const length = 2.3 * car.size.z, width = 1.1 * car.size.x;
  Object.assign(car.obstacle, { minX:car.along-length, maxX:car.along+length, minZ:car.fixed-width, maxZ:car.fixed+width });
};
function scenario() {
  const traffic=createTraffic(new THREE.Scene(),[],{limit:1079,coastX:450});
  const cars=[21,33].map(id=>traffic.vehicles.find(car=>car.id===id));
  traffic.vehicles.splice(0,traffic.vehicles.length,...cars);
  cars.forEach((car,index)=>{
    Object.assign(car,{axis:'x',road:-1035,direction:1,fixed:-1038.4,along:index===0?422:415.4,travelSpeed:0,
      turn:null,plan:null,candidate:null,wrapPending:false,coastLoop:true,turnCount:0});
    place(car);
  });
  const pedestrians=[];
  traffic.setPedestrianObstacles(pedestrians);
  const player=new THREE.Vector3(425,1.7,-1010),camera=new THREE.PerspectiveCamera(65,1,0.1,3000);
  camera.position.set(423,6,-1021); camera.lookAt(player.x,1,player.z);
  return {traffic,cars,pedestrians,player,camera};
}
const inside = car => car.turn?.key==='435,-1035' || car.axis==='z' && car.road===435 || car.axis==='x' && car.road===-990;

test('following cars share the coastal loop safely while a controlled vehicle blocks it and then leave', () => {
  const f=scenario(), blocker={kind:'player-vehicle',minX:430.5,maxX:432.7,minZ:-1014.3,maxZ:-1009.7};
  f.traffic.addObstacle(blocker);
  let simultaneous=false, stoppedBehind=false, minimum=Infinity;
  for(let tick=0;tick<4800;tick+=1){
    if(tick===1200) Object.assign(blocker,{minX:5000,maxX:5001,minZ:5000,maxZ:5001});
    f.traffic.update(0.05,f.player,f.camera);
    const [lead,rear]=f.cars;
    minimum=Math.min(minimum,gap(lead.obstacle,rear.obstacle));
    assert.ok(gap(lead.obstacle,rear.obstacle)>=1-1e-6,'the following cars came too close');
    if(tick<1200){
      assert.ok(gap(lead.obstacle,blocker)>=1-1e-6,'the lead car entered the controlled vehicle');
      assert.ok(gap(rear.obstacle,blocker)>=1-1e-6,'the following car entered the controlled vehicle');
      simultaneous ||= inside(lead) && inside(rear);
      stoppedBehind ||= lead.travelSpeed===0 && lead.axis==='z' && lead.road===435 && gap(lead.obstacle,blocker)<2;
    }
    if(tick>=1200 && f.cars.every(car=>!car.coastLoop && car.turnCount>=3)) break;
  }
  assert.ok(stoppedBehind,'the lead vehicle did not stop behind the blocker');
  assert.ok(simultaneous,'the following vehicle did not enter the loop while the first occupied it');
  assert.ok(f.cars.every(car=>!car.coastLoop && car.turnCount>=3),'the cars did not leave after the blocker moved');
  assert.ok(minimum>=1-1e-6);
});

test('coastal turn waits for an occupied pedestrian crossing and resumes after it clears', () => {
  const f=scenario(), car=f.cars[0];
  f.traffic.vehicles.splice(0,f.traffic.vehicles.length,car);
  const crossing={x:435,z:-1035,axis:'z',paths:crosswalkPath([
    {x:428.4,z:-1028.65},{x:429.5,z:-1029.5},{x:440.5,z:-1029.5},{x:441.6,z:-1028.65},
  ])};
  const person={kind:'pedestrian',minX:434.75,maxX:435.25,minZ:-1029.75,maxZ:-1029.25,signalCrossing:crossing};
  f.pedestrians.push(person);
  let waited=false;
  for(let tick=0;tick<1200;tick+=1){
    f.traffic.update(0.05,f.player,f.camera);
    assert.ok(gap(car.obstacle,person)>=1-1e-6,'the turning car approached the pedestrian');
    if(car.travelSpeed===0 && car.along<=422.01) waited=true;
  }
  assert.ok(waited && !car.turn,'the car did not wait before the occupied crossing');
  f.pedestrians.length=0;
  for(let tick=0;tick<3600 && (car.coastLoop || car.turnCount<3);tick+=1) f.traffic.update(0.05,f.player,f.camera);
  assert.ok(!car.coastLoop && car.turnCount>=3,'the car did not resume and leave the loop');
});

test('three following cars and a crossing bus recover after the player leaves the coastal loop', () => {
  const traffic=createTraffic(new THREE.Scene(),[],{limit:1079,coastX:450});
  const cars=[21,33,81].map(id=>traffic.vehicles.find(car=>car.id===id));
  const bus=traffic.vehicles.find(car=>car.id===12);
  traffic.vehicles.splice(0,traffic.vehicles.length,...cars,bus);
  cars.forEach((car,index)=>{
    Object.assign(car,{axis:'x',road:-1035,direction:1,fixed:-1038.4,along:422-index*6.6,travelSpeed:0,
      turn:null,plan:null,candidate:null,wrapPending:false,coastLoop:index<2,turnCount:0});
    place(car);
  });
  Object.assign(bus,{role:'bus',axis:'z',road:405,direction:-1,fixed:408.4,along:-977,parked:true,
    speed:6.5,travelSpeed:0,size:{x:1.55/1.1,y:1,z:5.65/2.3},turn:null,plan:null,candidate:null,wrapPending:false});
  Object.assign(bus.obstacle,{minX:406.85,maxX:409.95,minZ:-982.65,maxZ:-971.35});
  traffic.setPedestrianObstacles([]);
  const player=new THREE.Vector3(431.6,1.7,-1012),camera=new THREE.PerspectiveCamera(65,1,0.1,3000);
  camera.position.set(423,6,-1021);camera.lookAt(player.x,1,player.z);
  let simultaneous=false,playerBlocked=false,busNearLoop=false,busCrossed=false;
  for(let tick=0;tick<6000;tick+=1){
    if(tick===1200) player.set(445.5,1.7,-1012);
    if(tick===1340) bus.parked=false;
    traffic.update(0.05,player,camera);
    for(let i=0;i<cars.length;i+=1){
      for(let j=i+1;j<cars.length;j+=1) assert.ok(gap(cars[i].obstacle,cars[j].obstacle)>=1-1e-6,'following cars came too close');
      assert.ok(gap(cars[i].obstacle,bus.obstacle)>=1-1e-6,'the crossing bus and a loop car came too close');
      if(tick<1200){
        const box=cars[i].obstacle,dx=Math.max(box.minX-player.x,0,player.x-box.maxX),dz=Math.max(box.minZ-player.z,0,player.z-box.maxZ);
        assert.ok(Math.hypot(dx,dz)>=0.8-1e-6,'a car approached the blocked player');
      }
    }
    if(tick<1200){
      simultaneous ||= cars.filter(inside).length>=2;
      const lead=cars[0],box=lead.obstacle,dx=Math.max(box.minX-player.x,0,player.x-box.maxX),dz=Math.max(box.minZ-player.z,0,player.z-box.maxZ);
      playerBlocked ||= lead.axis==='z' && lead.road===435 && lead.travelSpeed===0 && Math.hypot(dx,dz)<1.2;
    }
    if(tick>=1340) busNearLoop ||= cars.some(car=>car.coastLoop && Math.hypot((car.obstacle.minX+car.obstacle.maxX)/2-bus.fixed,(car.obstacle.minZ+car.obstacle.maxZ)/2-bus.along)<25);
    busCrossed ||= !bus.parked && bus.along < -1008;
    if(tick>=1340 && busCrossed && cars.every(car=>!car.coastLoop && car.turnCount>=3)) break;
  }
  assert.ok(playerBlocked && simultaneous,'the player did not hold two cars in the loop');
  assert.ok(busCrossed && busNearLoop,'the bus did not encounter and cross the loop traffic');
  assert.ok(cars.every(car=>!car.coastLoop && car.turnCount>=3),'the three cars did not recover after the player moved');
});
