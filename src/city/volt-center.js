import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const VOLT_CENTER = { x:337.5, z:877.5, entranceX:337.5, entranceZ:867.25 };
export const VOLT_NAVIGATION_AREAS = [
  {minX:336,maxX:355.8,minZ:818,maxZ:824},
  {minX:351.5,maxX:355.8,minZ:819,maxZ:864},
  {minX:336,maxX:355.8,minZ:859,maxZ:869},
];
export const VOLT_NAVIGATION_ROUTES = [
  [{x:337.5,z:860.5,height:0},{x:337.5,z:867.25,height:0}],
  [{x:337.5,z:822.25,height:0},{x:337.5,z:821.8,height:0},{x:352.7,z:821.8,height:0},
    {x:352.7,z:849.5,height:0},{x:354.5,z:849.5,height:0},{x:354.5,z:860.5,height:0},
    {x:337.5,z:860.5,height:0},{x:337.5,z:867.25,height:0}],
];

const podium={x:0,z:0,w:18.8,d:18.8,minY:5.3,maxY:5.6};
const canopy={x:0,z:9.75,w:7.6,d:1.5,minY:3.65,maxY:3.87};
const lower={x:-0.8,z:-1.4,w:15.6,d:14.6,minY:5.6,maxY:22.4};
const upper={x:0.4,z:-1.8,w:11.8,d:11.4,minY:22.4,maxY:33.2};
const crown={x:0.4,z:-1.8,w:10.8,d:10.4,minY:33.2,maxY:34.1};
const mast={x:0.4,z:-1.8,w:0.5,d:0.5,minY:34,maxY:38.2};
const towerTiers=[
  {x:-0.8,z:-1.4,w:15.2,d:14.2,minY:5.6,maxY:22.4},
  {x:0.4,z:-1.8,w:11.4,d:11,minY:22.4,maxY:33.2},
];
export const VOLT_FACADE_FINS=towerTiers.flatMap(({x,z,w,d,minY,maxY})=>[
  ...[1,2,3,4].flatMap((index)=>[-1,1].map((side)=>({x:x-w/2+index*w/5,z:z+side*(d/2+0.25),w:0.18,d:0.76,minY:minY+0.08,maxY:maxY-0.08,axis:'z',side}))),
  ...[1,2,3].flatMap((index)=>[-1,1].map((side)=>({x:x+side*(w/2+0.25),z:z-d/2+index*d/4,w:0.76,d:0.18,minY:minY+0.08,maxY:maxY-0.08,axis:'x',side}))),
]);
const roofPlant={x:0.4,z:2.1,w:10.1,d:2.2,minY:34,maxY:35.4};
const toWorld=({x,z,w,d,minY,maxY})=>({minX:VOLT_CENTER.x-x-w/2,maxX:VOLT_CENTER.x-x+w/2,
  minZ:VOLT_CENTER.z-z-d/2,maxZ:VOLT_CENTER.z-z+d/2,minY,maxY});
export const VOLT_ROOFS=[podium,canopy].map(toWorld);
export const VOLT_TOWER=[lower,upper,crown,mast,...VOLT_FACADE_FINS,roofPlant].map(toWorld);

const BOX=new THREE.BoxGeometry(1,1,1), BALL=new THREE.SphereGeometry(0.5,20,12);
const CYLINDER=new THREE.CylinderGeometry(0.5,0.5,1,20);
const HORIZONTAL_RING=new THREE.TorusGeometry(0.52,0.04,8,32).rotateX(Math.PI/2);
const FRAME_RING=new THREE.TorusGeometry(0.5,0.025,8,40);
const M={
  floor:new THREE.MeshStandardMaterial({color:0xc5ced0,roughness:0.9}),
  wall:new THREE.MeshStandardMaterial({color:0xd7e0e1,roughness:0.76}),
  dark:new THREE.MeshStandardMaterial({color:0x142c3c,metalness:0.5,roughness:0.44}),
  frame:new THREE.MeshStandardMaterial({color:0x345463,metalness:0.54,roughness:0.38}),
  silver:new THREE.MeshStandardMaterial({color:0xb6ccd2,metalness:0.6,roughness:0.35}),
  glass:new THREE.MeshStandardMaterial({color:0xb4e1e5,transparent:true,opacity:0.24,side:THREE.DoubleSide,depthWrite:false,roughness:0.17}),
  tower:new THREE.MeshStandardMaterial({color:0x234c60,metalness:0.46,roughness:0.3}),
  panel:new THREE.MeshStandardMaterial({color:0x397587,metalness:0.5,roughness:0.29}),
  shade:new THREE.MeshStandardMaterial({color:0x295a6e,metalness:0.5,roughness:0.32}),
  white:new THREE.MeshStandardMaterial({color:0xe5eeee,metalness:0.32,roughness:0.32}),
  canopy:new THREE.MeshStandardMaterial({color:0x335f72,metalness:0.35,roughness:0.2}),
  orange:new THREE.MeshStandardMaterial({color:0xea9a4b,roughness:0.55}),
  light:new THREE.MeshStandardMaterial({color:0xd4ffff,emissive:0x54d7e4,emissiveIntensity:0.55}),
  seat:new THREE.MeshStandardMaterial({color:0x4c777f,roughness:0.8}),
};

function sign(title,detail,width,height) {
  const canvas=document.createElement('canvas'); canvas.height=160; canvas.width=Math.ceil(160*width/height);
  const ctx=canvas.getContext('2d'); if (!ctx) throw new Error(`低空出行中心无法创建标识：${title}`);
  ctx.fillStyle='#123c4e'; ctx.fillRect(0,0,canvas.width,canvas.height); ctx.textAlign='center';
  ctx.fillStyle='#e8ffff'; ctx.font='bold 53px sans-serif'; ctx.fillText(title,canvas.width/2,72);
  ctx.fillStyle='#a6e3e5'; ctx.font='22px sans-serif'; ctx.fillText(detail,canvas.width/2,124);
  const texture=new THREE.CanvasTexture(canvas); texture.colorSpace=THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width,height),new THREE.MeshBasicMaterial({map:texture}));
}

function exhibit(title,detail,index) {
  const canvas=document.createElement('canvas'); canvas.width=520; canvas.height=360;
  const ctx=canvas.getContext('2d'); if (!ctx) throw new Error(`出行展板无法创建：${title}`);
  ctx.fillStyle='#133c4d';ctx.fillRect(0,0,520,360);
  ctx.textAlign='center';ctx.fillStyle='#e5ffff';ctx.font='bold 35px sans-serif';ctx.fillText(title,260,52);
  ctx.fillStyle='#9ac8d2';ctx.font='20px sans-serif';ctx.fillText(detail,260,87);
  ctx.strokeStyle='#72d6df';ctx.fillStyle='#72d6df';ctx.lineWidth=7;
  if (index===0) {
    ctx.beginPath();ctx.moveTo(130,220);ctx.lineTo(390,220);ctx.stroke();
    for (const x of [130,210,310,390]) {ctx.beginPath();ctx.arc(x,220,28,0,Math.PI*2);ctx.stroke();}
    ctx.fillRect(225,194,70,48);ctx.fillRect(250,130,20,45);
    ctx.beginPath();ctx.moveTo(225,150);ctx.lineTo(260,112);ctx.lineTo(295,150);ctx.stroke();
  } else if (index===1) {
    ctx.strokeRect(128,150,255,115);ctx.fillRect(383,186,18,44);
    for (const x of [148,214,280]) ctx.fillRect(x,169,45,77);
  } else {
    ctx.beginPath();ctx.moveTo(95,260);ctx.lineTo(190,220);ctx.lineTo(285,160);ctx.lineTo(420,125);ctx.stroke();
    for (const [x,y] of [[95,260],[190,220],[285,160],[420,125]]) {ctx.beginPath();ctx.arc(x,y,12,0,Math.PI*2);ctx.fill();}
  }
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(2.15,1.45),new THREE.MeshBasicMaterial({map:texture}));
}

export function createVoltCenter() {
  const group=new THREE.Group(),colliders=[],layerColliders=[],batches=new Map(),anchor=new THREE.Object3D();
  group.name='VOLT urban air mobility center';
  const evening=M.light.clone();
  const occupiedGlass=new THREE.MeshStandardMaterial({color:0x476b74,emissive:0x96704b,emissiveIntensity:0,metalness:0.42,roughness:0.36});
  function part(geometry,material,x,y,z,w,h,d,rz=0) {
    if (!batches.has(geometry)) batches.set(geometry,new Map());
    const materials=batches.get(geometry); if (!materials.has(material)) materials.set(material,[]);
    anchor.position.set(x,y,z); anchor.rotation.set(0,0,rz); anchor.scale.set(w,h,d); anchor.updateMatrix();
    materials.get(material).push(anchor.matrix.clone());
  }
  const box=(material,x,y,z,w,h,d,rz=0)=>part(BOX,material,x,y,z,w,h,d,rz);
  function named(name,geometry,material,x,y,z,w,h,d,rz=0) {
    const mesh=new THREE.Mesh(geometry,material); mesh.name=`VOLT ${name}`; mesh.position.set(x,y,z); mesh.rotation.z=rz; mesh.scale.set(w,h,d);
    mesh.castShadow=!material.transparent; mesh.receiveShadow=true; group.add(mesh); return mesh;
  }
  function solid(x,z,w,d,top) {
    colliders.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,kind:'building',cameraMaxY:top,flightMaxY:top,walkMaxY:top});
  }
  function layer({x,z,w,d,minY,maxY}) {
    layerColliders.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,minY,maxY,cameraMinY:minY,cameraMaxY:maxY,flightMaxY:maxY,kind:'building'});
  }
  function label(title,detail,x,y,z,w,h,angle=0) {
    const face=sign(title,detail,w,h); face.position.set(x,y,z); face.rotation.y=angle; group.add(face);
  }
  box(M.floor,0,-0.025,0,20,0.05,20);
  for (const x of [-8,-4,0,4,8]) box(M.silver,x,0.009,0,0.015,0.012,18.3);
  for (const z of [-8,-4,0,4,8]) box(M.silver,0,0.01,z,18.3,0.012,0.015);
  for (const x of [-5.8,5.8]) {
    box(M.wall,x,0.3,9.2,6.8,0.6,0.24); box(M.glass,x,2.15,9.2,6.7,3.1,0.1);
    for (const dx of [-3.4,0,3.4]) box(M.frame,x+dx,2.65,9.2,0.13,5.3,0.18);
    solid(x,9.2,6.8,0.3,5.3);
  }
  for (const x of [-2.4,2.4]) { box(M.frame,x,1.85,9.2,0.13,3.7,0.22); layer({x,z:9.2,w:0.13,d:0.22,minY:0,maxY:3.7}); }
  box(M.dark,0,4.48,9.2,18.4,1.64,0.24); box(M.frame,0,3.64,9.2,18.4,0.08,0.3);
  layer({x:0,z:9.2,w:18.4,d:0.3,minY:3.6,maxY:5.3});
  label('VOLT / 城市低空出行中心','URBAN AIR MOBILITY  ·  PUBLIC EXHIBITION',0,4.48,9.34,16.2,0.92);
  box(M.frame,0,3.76,9.75,7.6,0.22,1.5); box(evening,0,3.63,9.75,6.7,0.025,1.2);
  layer({x:0,z:9.75,w:6.7,d:1.2,minY:3.6175,maxY:3.6425});
  for (const side of [-1,1]) {
    box(M.wall,side*9.2,0.3,0,0.24,0.6,18.4);
    box(M.glass,side*9.2,2.95,0,0.1,4.7,18.4);
    for (const z of [-9,-6,-3,0,3,6,9]) box(M.frame,side*9.2,2.65,z,0.2,5.3,0.12);
    box(M.frame,side*9.2,5.25,0,0.24,0.1,18.5);
    solid(side*9.2,0,0.3,18.4,5.3);
  }
  box(M.wall,0,2.65,-9.2,18.4,5.3,0.24); solid(0,-9.2,18.4,0.3,5.3);
  for (const x of [-8,-6,-4,-2,0,2,4,6,8]) box(M.frame,x,2.65,-9.34,0.09,5,0.04);
  layer({x:0,z:-9.34,w:18.4,d:0.08,minY:0,maxY:5.3});
  label('VOLT / 出行中心','URBAN AIR MOBILITY',0,4.48,-9.35,8.2,0.75,Math.PI);
  layer({x:0,z:-9.35,w:8.2,d:0.12,minY:4.105,maxY:4.855});
  named('podium roof',BOX,M.dark,0,5.45,0,18.8,0.3,18.8);
  for (const slab of [podium,canopy,lower,upper,crown,mast,...VOLT_FACADE_FINS,roofPlant]) layer(slab);

  // Vertical facade panels are instanced and sit just beyond each tower core.
  for (const [tier,{x:centerX,z:centerZ,w:width,d:depth,minY:bottom,maxY:top}] of towerTiers.entries()) {
    named(`tower tier ${tier+1}`,BOX,M.tower,centerX,(bottom+top)/2,centerZ,width,top-bottom,depth);
    const floors=Math.round((top-bottom)/2.8),floorHeight=(top-bottom)/floors;
    for (let f=0;f<floors;f+=1) {
      const y=bottom+(f+0.5)*floorHeight,panelHeight=floorHeight-0.25;
      for (let n=0;n<5;n+=1) {
        const x=centerX-width/2+(n+0.5)*width/5;
        for (const side of [-1,1]) box((n*3+f*2+tier)%7===0?occupiedGlass:(n+f)%3===0?M.shade:M.panel,x,y,centerZ+side*(depth/2+0.04),width/5-0.12,panelHeight,0.06);
      }
      for (let n=0;n<4;n+=1) {
        const z=centerZ-depth/2+(n+0.5)*depth/4;
        for (const side of [-1,1]) box((n+f)%3===0?M.shade:M.panel,centerX+side*(width/2+0.04),y,z,0.06,panelHeight,depth/4-0.12);
      }
      for (const side of [-1,1]) {
        box(M.silver,centerX,y+floorHeight/2-0.09,centerZ+side*(depth/2+0.09),width+0.14,0.08,0.08);
        box(M.silver,centerX+side*(width/2+0.09),y+floorHeight/2-0.09,centerZ,0.08,0.08,depth+0.14);
      }
      const serviceX=centerX-width/2+width/10,front=centerZ+depth/2;
      box(M.dark,serviceX,y,front+0.105,width/5-0.25,panelHeight,0.08);
      for (const dy of [-0.65,0,0.65]) box(M.silver,serviceX,y+dy,front+0.165,width/5-0.45,0.055,0.07);
    }
    for (const side of [-1,1]) {
      box(evening,centerX+side*(width/2-0.08),(bottom+top)/2,centerZ+depth/2+0.1,0.08,top-bottom-0.3,0.08);
      box(evening,centerX+side*(width/2-0.08),(bottom+top)/2,centerZ-depth/2-0.1,0.08,top-bottom-0.3,0.08);
    }
  }
  for (const fin of VOLT_FACADE_FINS) {
    const y=(fin.minY+fin.maxY)/2,h=fin.maxY-fin.minY;
    box(M.frame,fin.x,y,fin.z,fin.axis==='z'?fin.w:fin.w-0.04,h,fin.axis==='z'?fin.d-0.04:fin.d);
    if (fin.axis==='z') box(evening,fin.x,y,fin.z+fin.side*0.36,0.035,h-0.35,0.02);
  }
  box(M.frame,0.4,33.6,-1.8,10.6,0.8,10.2);
  for (const x of [-3.3,-0.8,1.7,4.2]) box(M.panel,x,34.04,-1.8,1.7,0.08,5.8);
  for (const x of [-2.5,2.9]) {
    named(`roof ventilation ${x}`,BOX,M.dark,x,34.6,2,2.6,1.2,1.6);
    box(M.silver,x,35.22,2,2.7,0.04,1.7);
    for (const dz of [-0.5,0,0.5]) box(M.frame,x,35.255,2+dz,2.25,0.03,0.08);
  }
  for (const x of [-4.5,0.4,5.3]) box(M.silver,x,34.7,3.05,0.12,1.4,0.16);
  for (const y of [34.25,34.47,34.69,34.91,35.13]) box(M.frame,0.4,y,3.05,9.8,0.07,0.12);
  part(CYLINDER,M.silver,0.4,36.05,-1.8,0.22,4.1,0.22);
  part(BALL,evening,0.4,38.0,-1.8,0.35,0.35,0.35);

  // Scale model of an electric aircraft on a supported display plinth.
  box(M.dark,0,0.35,-2.7,6.3,0.7,4.3); box(M.silver,0,0.72,-2.7,6.4,0.04,4.4);
  solid(0,-2.7,6.4,4.4,1.72);
  for (const x of [-0.25,0.25]) for (const z of [-3.15,-2.25])
    named(`aircraft support ${x} ${z}`,BOX,M.frame,x,0.94,z,0.1,0.44,0.1);
  for (const x of [-0.25,0.25]) named(`aircraft skid ${x}`,BOX,M.dark,x,0.79,-2.7,0.12,0.1,1.8);
  named('aircraft fuselage',BALL,M.white,0,1.22,-2.7,0.95,0.62,2.4);
  named('aircraft cockpit',BALL,M.canopy,0,1.52,-2.35,0.68,0.3,0.78);
  named('cockpit frame',FRAME_RING,M.silver,0,1.52,-2.35,0.68,0.3,1);
  for (const z of [-3.2,-2.2]) named(`fuselage seam ${z}`,FRAME_RING,M.frame,0,1.22,z,0.86,0.56,1);
  for (const x of [-0.44,0.44]) {
    named(`battery enclosure ${x}`,BOX,M.dark,x,1.2,-2.65,0.12,0.20,0.45);
    box(M.orange,x+Math.sign(x)*0.064,1.2,-2.65,0.008,0.08,0.28);
  }
  box(M.dark,0,1.22,-3.83,0.6,0.12,0.18); box(M.orange,0,1.34,-3.84,0.12,0.35,0.08);
  for (const z of [-3.55,-1.85]) {
    named(`aircraft wing ${z}`,BOX,M.white,0,1.26,z,4.5,0.13,0.35);
    for (const x of [-2.05,2.05]) {
      named(`rotor guard ${x} ${z}`,HORIZONTAL_RING,M.silver,x,1.36,z,1,1,1);
      named(`motor ${x} ${z}`,CYLINDER,M.dark,x,1.30,z,0.26,0.14,0.26);
      part(CYLINDER,M.silver,x,1.36,z,0.16,0.12,0.16);
      for (const side of [-1,1]) {
        named(`rotor blade X ${x} ${z} ${side}`,BALL,M.frame,x+side*0.24,1.365,z,0.44,0.035,0.12);
        named(`rotor blade Z ${x} ${z} ${side}`,BALL,M.frame,x,1.365,z+side*0.24,0.12,0.035,0.44);
      }
      part(BALL,evening,x,1.43,z,0.1,0.08,0.1);
    }
  }
  label('电动垂直起降模型','SCALE MODEL  ·  STATIC',0,0.38,-0.54,4.0,0.32);
  layer({x:0,z:-0.54,w:4,d:0.04,minY:0.22,maxY:0.54});
  box(M.dark,0,2.95,-9.03,9.2,2.7,0.1); layer({x:0,z:-9.03,w:9.2,d:0.12,minY:1.6,maxY:4.3});
  label('城市低空航线 / AIR ROUTES','THREE SCENARIOS  ·  SIMULATION',0,1.38,-8.96,8.6,0.42);
  layer({x:0,z:-8.96,w:8.6,d:0.04,minY:1.17,maxY:1.59});
  for (const z of [-5,0,4]) {
    box(M.seat,-7.0,0.48,z,2.8,0.16,0.9); box(M.frame,-7.0,0.9,z-0.38,2.8,0.7,0.12);
    for (const x of [-8.15,-5.85]) box(M.silver,x,0.23,z,0.1,0.46,0.7);
    solid(-7,z,2.8,1.0,1.25);
  }
  for (const [index,z] of [-5,-1,3].entries()) {
    box(M.frame,8.8,1.8,z,0.12,2.8,2.6);
    box(M.panel,8.7,1.8,z,0.08,2.45,2.3);
    for (const dz of [-1,1]) box(M.silver,8.8,0.2,z+dz,0.12,0.4,0.12);
    const face=exhibit(['升力 / LIFT','电池 / BATTERY','航线 / ROUTE'][index],['FOUR ELECTRIC ROTORS','POWER STORAGE MODEL','ILLUSTRATIVE PATH'][index],index);
    face.position.set(8.649,1.35,z);face.rotation.y=-Math.PI/2;group.add(face);
    solid(8.75,z,0.3,2.6,3.2);
  }
  box(M.dark,8.645,2.5,-1,0.03,0.63,7.6);
  label('电动飞行 / ELECTRIC FLIGHT','MODEL DISPLAY  ·  NOT A REAL SERVICE',8.619,2.5,-1,7.5,0.55,-Math.PI/2);
  layer({x:8.64,z:-1,w:0.08,d:7.6,minY:2.185,maxY:2.815});
  box(M.dark,5.6,0.55,4.4,2.1,1.1,1.5); box(M.silver,5.6,1.13,4.4,2.2,0.06,1.6); solid(5.6,4.4,2.2,1.6,1.16);
  box(M.frame,5.6,1.48,4.15,0.12,0.7,0.12); box(M.dark,5.6,1.87,4.15,1.2,0.52,0.16);
  box(evening,5.6,1.87,4.245,1,0.32,0.03);
  label('航线切换 / ROUTE','PRESS E  ·  SIMULATION',5.6,1.87,4.264,1,0.32);
  layer({x:5.6,z:4.2,w:1.2,d:0.25,minY:1.16,maxY:2.13});
  label('航线模拟 / AIR ROUTES','PRESS E  ·  SIMULATION',5.6,3.1,3.45,4.5,0.5);
  for (const x of [3.7,7.5]) { box(M.silver,x,4.3,3.45,0.06,1.9,0.06); layer({x,z:3.45,w:0.06,d:0.06,minY:3.35,maxY:5.25}); }
  layer({x:5.6,z:3.45,w:4.5,d:0.04,minY:2.85,maxY:3.35});
  for (const x of [-6,-2,2,6]) for (const z of [-5.5,0,5.5]) {
    box(evening,x,5.23,z,1.8,0.04,0.12); layer({x,z,w:1.8,d:0.12,minY:5.21,maxY:5.25});
  }
  const marker=new THREE.Mesh(new THREE.RingGeometry(0.34,0.43,32).rotateX(-Math.PI/2),M.light);
  marker.name='VOLT route marker'; marker.position.set(5.6,0.025,6.1); group.add(marker);
  for (const [geometry,materials] of batches) for (const [material,matrices] of materials) {
    const mesh=new THREE.InstancedMesh(geometry,material,matrices.length); mesh.name='VOLT architectural detail';
    matrices.forEach((matrix,index)=>mesh.setMatrixAt(index,matrix)); mesh.instanceMatrix.needsUpdate=true;
    mesh.castShadow=!material.transparent; mesh.receiveShadow=material!==M.panel && material!==M.shade && material!==occupiedGlass; group.add(mesh);
  }
  const light=new THREE.PointLight(0xc9f4ff,70,23,2); light.position.set(0,4.7,0); group.add(light);
  return {group,colliders,layerColliders,width:20,depth:21,height:38.2,
    shelters:[podium,canopy].map(({x,z,w,d,minY,maxY})=>({x,z,w,d,y:(minY+maxY)/2,h:maxY-minY})),
    entrances:[{axis:'z',side:1,offset:9.2,width:4.8}],
    setNight(night) {evening.emissiveIntensity=0.55+night*0.9;occupiedGlass.emissiveIntensity=night*0.22;} };
}

export function nearVoltControl(position) {
  const x=VOLT_CENTER.x-position.x,z=VOLT_CENTER.z-position.z;
  return Math.abs(position.y-PLAYER_EYE_HEIGHT)<0.7 && Math.hypot(x-5.6,z-6.1)<1.35;
}

export function createVoltActivity() {
  const group=new THREE.Group(); group.name='VOLT route simulation'; group.position.set(VOLT_CENTER.x,0,VOLT_CENTER.z); group.rotation.y=Math.PI;
  const modes=[['起点 / GROUND','#62d6e3'],['起降 / VERTICAL','#ffc477'],['航路 / ROUTE','#9af0bd']];
  const screens=modes.map(([title,color],index)=>{
    const canvas=document.createElement('canvas'); canvas.width=1280; canvas.height=320;
    const ctx=canvas.getContext('2d'); if (!ctx) throw new Error(`无法创建出行示意：${title}`);
    ctx.fillStyle='#102b3d';ctx.fillRect(0,0,1280,320);
    ctx.fillStyle='#d9ffff';ctx.font='bold 42px sans-serif';ctx.fillText(title,55,62);
    ctx.fillStyle='#94b9c5';ctx.font='24px sans-serif';ctx.fillText('ILLUSTRATIVE ROUTE  /  NOT LIVE DATA',55,100);
    ctx.strokeStyle='#31586a';ctx.lineWidth=3;
    for (let x=390;x<1260;x+=75) {ctx.beginPath();ctx.moveTo(x,20);ctx.lineTo(x,300);ctx.stroke();}
    for (let y=25;y<320;y+=55) {ctx.beginPath();ctx.moveTo(380,y);ctx.lineTo(1260,y);ctx.stroke();}
    const routes=[[[430,235],[620,235],[800,235],[1000,235],[1200,235]],[[430,235],[650,235],[760,160],[880,95],[1120,95]],[[430,235],[620,205],[800,145],[1000,115],[1200,65]]];
    ctx.strokeStyle=color;ctx.lineWidth=8;ctx.beginPath();routes[index].forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();
    for (const [x,y] of routes[index]) {ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,12,0,Math.PI*2);ctx.fill();}
    const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(8.6,2.15),new THREE.MeshBasicMaterial({map:texture}));
    mesh.position.set(0,2.98,-8.965);mesh.visible=index===0;group.add(mesh);return mesh;
  });
  let mode=0;
  return {group,hint(position) {return nearVoltControl(position)?'航线模拟台 · 按 E 切换示意':'';},
    interact() {screens[mode].visible=false;mode=(mode+1)%screens.length;screens[mode].visible=true;return {message:`低空航线示意：${modes[mode][0]}（模拟）`};},
    update(visible) {group.visible=visible;} };
}
