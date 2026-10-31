import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const GRAIN_CANTEEN = { x:337.5, z:832.5, entranceX:337.5, entranceZ:822.25 };
export const GRAIN_NAVIGATION_AREAS = [
  {minX:336,maxX:355.8,minZ:775.5,maxZ:779},
  {minX:351.5,maxX:355.8,minZ:776,maxZ:817},
  {minX:336,maxX:355.8,minZ:814,maxZ:824},
];
export const GRAIN_NAVIGATION_ROUTES = [
  [{x:337.5,z:818.5,height:0},{x:337.5,z:822.25,height:0}],
  [{x:337.5,z:777.25,height:0},{x:352.7,z:777.25,height:0},{x:352.7,z:799.5,height:0},
    {x:354.5,z:801.5,height:0},{x:354.5,z:818.5,height:0},{x:337.5,z:818.5,height:0},{x:337.5,z:822.25,height:0}],
];

const half=9.2, low=4.95, rise=2.75, roofStep=1.15;
const roofHeight=(x)=>low+(x+half)*rise/(2*half);
const roofSlices=Array.from({length:16},(_,i)=>{
  const x=-half+(i+0.5)*roofStep, y=roofHeight(x);
  return {x,z:0,w:roofStep+0.06,d:18.8,minY:y-0.18,maxY:y+0.26};
});
const canopy={x:0,z:9.75,w:7.2,d:1.5,minY:3.55,maxY:3.77};
const panels=[3.2,6.7].flatMap((x)=>[-5.6,-2.8,0,2.8,5.6].map((z)=>{
  const y=roofHeight(x)+0.13;
  return {x,z,w:2.4,d:2.35,minY:y-0.27,maxY:y+0.27};
}));
const toWorld=({x,z,w,d,minY,maxY})=>({minX:GRAIN_CANTEEN.x-x-w/2,maxX:GRAIN_CANTEEN.x-x+w/2,
  minZ:GRAIN_CANTEEN.z-z-d/2,maxZ:GRAIN_CANTEEN.z-z+d/2,minY,maxY});
export const GRAIN_ROOFS=[...roofSlices,canopy].map(toWorld);
export const GRAIN_ROOF_DETAILS=panels.map(toWorld);

const BOX=new THREE.BoxGeometry(1,1,1), BALL=new THREE.SphereGeometry(0.5,16,10);
const CYLINDER=new THREE.CylinderGeometry(0.5,0.5,1,20);
const RIM=new THREE.TorusGeometry(0.5,0.055,8,24).rotateX(Math.PI/2);
const HORIZONTAL_PIPE=CYLINDER.clone().rotateX(Math.PI/2);
const M={
  floor:new THREE.MeshStandardMaterial({color:0xd8d2c1,roughness:0.9}),
  wall:new THREE.MeshStandardMaterial({color:0xf0e7d3,roughness:0.84}),
  frame:new THREE.MeshStandardMaterial({color:0x403b35,metalness:0.42,roughness:0.48}),
  roof:new THREE.MeshStandardMaterial({color:0x59483d,metalness:0.22,roughness:0.64}),
  timber:new THREE.MeshStandardMaterial({color:0xb78a59,roughness:0.8}),
  timberLight:new THREE.MeshStandardMaterial({color:0xd8b783,roughness:0.76}),
  silver:new THREE.MeshStandardMaterial({color:0xaeb6ae,metalness:0.58,roughness:0.35}),
  glass:new THREE.MeshStandardMaterial({color:0xe1eddf,transparent:true,opacity:0.23,depthWrite:false,side:THREE.DoubleSide,roughness:0.16}),
  cup:new THREE.MeshStandardMaterial({color:0xb9e3e7,transparent:true,opacity:0.25,depthWrite:false,side:THREE.DoubleSide,roughness:0.16}),
  yellow:new THREE.MeshStandardMaterial({color:0xd19b4f,roughness:0.7}),
  green:new THREE.MeshStandardMaterial({color:0x64855b,roughness:0.85}),
  leaf:new THREE.MeshStandardMaterial({color:0x92ad70,roughness:0.82}),
  bowl:new THREE.MeshStandardMaterial({color:0xe7e2d1,roughness:0.58}),
  rice:new THREE.MeshStandardMaterial({color:0xf4e7c9,roughness:0.87}),
  food:new THREE.MeshStandardMaterial({color:0xb8583e,roughness:0.83}),
  orange:new THREE.MeshStandardMaterial({color:0xd77b37,roughness:0.82}),
  light:new THREE.MeshStandardMaterial({color:0xffedc7,emissive:0xe7b973,emissiveIntensity:0.45}),
  screen:new THREE.MeshBasicMaterial({color:0x8ecac2}),
  solar:new THREE.MeshStandardMaterial({color:0x304e57,metalness:0.44,roughness:0.34}),
};

function sign(title,detail,width,height) {
  const canvas=document.createElement('canvas'); canvas.height=160; canvas.width=Math.ceil(160*width/height);
  const ctx=canvas.getContext('2d'); if (!ctx) throw new Error(`社区食堂无法创建标识：${title}`);
  ctx.fillStyle='#634b35'; ctx.fillRect(0,0,canvas.width,canvas.height); ctx.textAlign='center';
  ctx.fillStyle='#fff6df'; ctx.font='bold 53px sans-serif'; ctx.fillText(title,canvas.width/2,73);
  ctx.fillStyle='#e8c99b'; ctx.font='22px sans-serif'; ctx.fillText(detail,canvas.width/2,124);
  const texture=new THREE.CanvasTexture(canvas); texture.colorSpace=THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width,height),new THREE.MeshBasicMaterial({map:texture}));
}

export function createGrainCanteen() {
  const group=new THREE.Group(), colliders=[], layerColliders=[], batches=new Map(), anchor=new THREE.Object3D();
  group.name='GRAIN community canteen';
  const evening=M.light.clone();
  function part(geometry,material,x,y,z,w,h,d,rz=0) {
    if (!batches.has(geometry)) batches.set(geometry,new Map());
    const materials=batches.get(geometry); if (!materials.has(material)) materials.set(material,[]);
    anchor.position.set(x,y,z); anchor.rotation.set(0,0,rz); anchor.scale.set(w,h,d); anchor.updateMatrix();
    materials.get(material).push(anchor.matrix.clone());
  }
  const box=(material,x,y,z,w,h,d,rz=0)=>part(BOX,material,x,y,z,w,h,d,rz);
  function named(name,geometry,material,x,y,z,w,h,d,rz=0) {
    const mesh=new THREE.Mesh(geometry,material); mesh.name=`GRAIN ${name}`; mesh.position.set(x,y,z); mesh.rotation.z=rz; mesh.scale.set(w,h,d);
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
  for (const x of [-5.65,5.65]) {
    box(M.wall,x,0.3,9.2,7.1,0.6,0.24); box(M.glass,x,2.23,9.2,7.0,3.26,0.1);
    for (const dx of [-3.5,0,3.5]) box(M.frame,x+dx,2.475,9.2,0.12,4.95,0.18);
    solid(x,9.2,7.1,0.3,4.95);
  }
  for (const x of [-2.1,2.1]) { box(M.frame,x,1.85,9.2,0.12,3.7,0.22); layer({x,z:9.2,w:0.12,d:0.22,minY:0,maxY:3.7}); }
  box(M.timber,0,4.38,9.2,18.4,1.14,0.24); box(M.frame,0,3.79,9.2,18.4,0.08,0.28);
  layer({x:0,z:9.2,w:18.4,d:0.3,minY:3.75,maxY:4.95});
  label('GRAIN / 社区食堂','COMMUNITY KITCHEN  ·  EAT TOGETHER',0,4.38,9.34,16.2,0.8);
  box(M.frame,0,3.66,9.75,7.2,0.22,1.5); box(evening,0,3.53,9.75,6.4,0.025,1.15);
  layer({x:0,z:9.75,w:6.4,d:1.15,minY:3.5175,maxY:3.5425});
  for (const side of [-1,1]) {
    const h=roofHeight(side*half);
    box(M.wall,side*9.2,0.32,0,0.24,0.64,18.4);
    box(M.glass,side*9.2,(h+0.64)/2,0,0.1,h-0.64,18.4);
    for (const z of [-9,-6,-3,0,3,6,9]) box(M.frame,side*9.2,h/2,z,0.2,h,0.12);
    for (const z of [-7.5,-4.5,-1.5,1.5,4.5,7.5]) box(M.timber,side*9.32,2.55,z,0.12,0.08,2.0);
    solid(side*9.2,0,0.4,18.4,h);
  }
  box(M.wall,0,low/2,-9.2,18.4,low,0.24); solid(0,-9.2,18.4,0.3,low);
  for (const x of [-8,-6,-4,-2,0,2,4,6,8]) box(M.timber,x,2.475,-9.34,0.09,4.6,0.04);
  box(M.frame,-5.8,1.38,-9.35,1.8,2.76,0.06); box(M.timber,-5.8,1.4,-9.39,1.52,2.5,0.04);
  box(M.silver,-5.3,1.35,-9.42,0.1,0.3,0.04);
  label('后勤入口','SERVICE ACCESS',-5.8,2.15,-9.42,1.35,0.28,Math.PI);
  box(M.frame,4.9,2.1,-9.35,4.3,1.4,0.06);
  for (const y of [1.6,1.85,2.1,2.35,2.6]) box(M.silver,4.9,y,-9.39,4.05,0.04,0.04);
  layer({x:0,z:-9.38,w:18.4,d:0.15,minY:0,maxY:4.95});
  label('GRAIN / 社区食堂','COMMUNITY KITCHEN',0,4.35,-9.45,7.2,0.6,Math.PI);
  layer({x:0,z:-9.45,w:7.2,d:0.04,minY:4.05,maxY:4.65});

  const angle=Math.atan2(rise,half*2), length=Math.hypot(half*2,rise);
  named('sloped roof',BOX,M.roof,0,low+rise/2,0,length,0.16,18.8,angle);
  for (const z of [-9,-6,-3,0,3,6,9]) box(M.frame,-Math.sin(angle)*0.11,low+rise/2+Math.cos(angle)*0.11,z,length,0.09,0.1,angle);
  for (const slab of [...roofSlices,canopy,...panels]) layer(slab);
  const triangle=new THREE.Shape(); triangle.moveTo(-half,low); triangle.lineTo(half,low); triangle.lineTo(half,low+rise); triangle.closePath();
  const upper=new THREE.ShapeGeometry(triangle);
  for (const z of [-9.2,9.2]) {
    named(`clerestory ${z}`,upper,M.glass,0,0,z,1,1,1);
    for (const slice of roofSlices) layer({x:slice.x,z,w:slice.w,d:0.12,minY:low,maxY:slice.maxY});
  }
  for (const panel of panels) named(`solar ${panel.x} ${panel.z}`,BOX,M.solar,panel.x,(panel.minY+panel.maxY)/2,panel.z,panel.w,0.09,panel.d,angle);
  for (const x of [-6,-2,2,6]) for (const z of [-5.5,0,5.5]) {
    box(evening,x,roofHeight(x)-0.28,z,1.5,0.05,0.12,angle);
    layer({x,z,w:1.55,d:0.12,minY:roofHeight(x)-0.42,maxY:roofHeight(x)-0.14});
  }

  // Two round tables and their seating leave the central aisle open.
  for (const x of [-5.1,5.1]) {
    part(CYLINDER,M.timberLight,x,0.77,0,2.5,0.16,2.5); part(CYLINDER,M.frame,x,0.38,0,0.18,0.76,0.18);
    part(CYLINDER,M.frame,x,0.04,0,0.85,0.08,0.85); solid(x,0,2.55,2.55,0.85);
    for (const z of [-1.9,1.9]) {
      part(CYLINDER,M.timber,x,0.49,z,0.75,0.1,0.75); part(CYLINDER,M.frame,x,0.24,z,0.12,0.48,0.12);
      part(CYLINDER,M.frame,x,0.04,z,0.58,0.08,0.58); solid(x,z,0.75,0.75,0.54);
    }
    part(CYLINDER,M.bowl,x,0.88,0,0.58,0.08,0.58);
    part(RIM,M.bowl,x,0.925,0,0.48,0.48,0.48);
    part(CYLINDER,M.yellow,x,0.94,0,0.38,0.08,0.38);
    part(BALL,M.leaf,x+0.05,1.0,0,0.22,0.14,0.22);
    box(M.silver,x+0.47,0.865,-0.1,0.035,0.03,0.45);
    part(BALL,M.silver,x+0.47,0.87,-0.35,0.11,0.035,0.15);
    box(M.silver,x-0.47,0.865,-0.1,0.035,0.03,0.45);
    for (const dx of [-0.06,-0.02,0.02,0.06]) box(M.silver,x-0.47+dx,0.865,-0.34,0.025,0.03,0.14);
    layer({x,z:0,w:1.2,d:0.9,minY:0.85,maxY:1.07});
  }
  box(M.timber,0,0.55,-5.2,13.5,1.1,1.45); box(M.silver,0,1.13,-5.2,13.6,0.06,1.55); solid(0,-5.2,13.6,1.55,1.16);
  for (const x of [-5,-2.5,0,2.5,5]) {
    box(M.bowl,x,1.19,-5.2,1.55,0.06,0.9);
    for (const z of [-5.595,-4.805]) box(M.bowl,x,1.25,z,1.5,0.12,0.06);
    for (const dx of [-0.72,0.72]) box(M.bowl,x+dx,1.25,-5.2,0.06,0.12,0.73);
    layer({x,z:-5.2,w:1.55,d:0.9,minY:1.16,maxY:1.49});
  }
  named('dish rice',BALL,M.rice,-5,1.32,-5.2,0.72,0.22,0.58);
  named('dish greens',BALL,M.green,-2.5,1.31,-5.2,0.8,0.18,0.55);
  for (const [dx,dz] of [[-0.22,-0.12],[0.16,-0.1],[0.03,0.13]]) part(BALL,M.food,-2.5+dx,1.4,-5.2+dz,0.18,0.14,0.18);
  named('dish roast',BALL,M.food,0,1.31,-5.2,0.85,0.18,0.42);
  for (const dx of [-0.22,0,0.22]) box(M.yellow,dx,1.39,-5.2,0.035,0.025,0.26);
  for (const dx of [-0.32,0,0.32]) named(`dish bun ${dx}`,BALL,M.rice,2.5+dx,1.32,-5.2,0.28,0.22,0.32);
  named('dish vegetables',BOX,M.green,5,1.29,-5.2,0.9,0.14,0.38);
  for (const dx of [-0.32,-0.1,0.12,0.34]) box(M.orange,5+dx,1.38,-5.2,0.1,0.12,0.32);
  box(M.timber,0,3.95,-9.04,9.4,0.58,0.08);
  label('每日餐食 / DAILY MEALS','COMMUNITY CANTEEN',0,3.95,-8.99,9.2,0.48);
  layer({x:0,z:-9.04,w:9.4,d:0.1,minY:3.66,maxY:4.24});
  box(M.frame,-5.5,0.55,-8.2,4.6,1.1,1.45); box(M.silver,-5.5,1.12,-8.2,4.6,0.05,1.45); solid(-5.5,-8.2,4.6,1.45,1.15);
  for (const x of [-6.6,-5.5,-4.4]) {
    part(CYLINDER,M.frame,x,1.18,-8.2,0.8,0.07,0.8);
    part(CYLINDER,M.silver,x,1.34,-8.2,0.48,0.28,0.48);
    part(CYLINDER,M.frame,x,1.5,-8.2,0.54,0.04,0.54);
    part(CYLINDER,M.frame,x,1.55,-8.2,0.1,0.08,0.1);
    for (const dx of [-0.34,0.34]) box(M.frame,x+dx,1.34,-8.2,0.28,0.05,0.1);
    layer({x,z:-8.2,w:1.0,d:0.8,minY:1.15,maxY:1.59});
  }
  box(M.frame,0,0.55,-8.2,4.6,1.1,1.45); box(M.silver,0,1.13,-8.2,4.6,0.06,1.45); solid(0,-8.2,4.6,1.45,1.16);
  box(M.frame,0,1.17,-8.15,1.5,0.04,0.9);
  part(CYLINDER,M.silver,0.6,1.42,-8.65,0.1,0.55,0.1);
  part(HORIZONTAL_PIPE,M.silver,0.6,1.67,-8.4,0.1,0.1,0.55);
  layer({x:0.6,z:-8.4,w:0.12,d:0.6,minY:1.15,maxY:1.72});
  for (const x of [-6.9,-5.5,-4.1,-1.4,0,1.4]) {
    box(M.silver,x,0.52,-7.46,1.2,0.76,0.03);
    box(M.frame,x+0.4,0.58,-7.43,0.04,0.3,0.03);
  }
  for (const x of [-5.5,0]) layer({x,z:-7.46,w:4.6,d:0.1,minY:0.14,maxY:0.9});
  box(M.silver,-5.5,2.8,-8.97,3.5,0.08,0.12);
  for (const x of [-7.1,-3.9]) box(M.frame,x,2.8,-9.03,0.12,0.15,0.14);
  for (const x of [-6.5,-5.5,-4.5]) box(M.silver,x,2.5,-8.97,0.04,0.6,0.04);
  box(M.silver,-6.5,2.12,-8.97,0.25,0.2,0.08);
  part(BALL,M.silver,-5.5,2.13,-8.97,0.24,0.15,0.1);
  box(M.silver,-4.5,2.12,-8.97,0.18,0.2,0.08);
  layer({x:-5.5,z:-9.0,w:3.6,d:0.25,minY:2.0,maxY:2.9});
  box(M.frame,5.5,1.5,-8.75,4.5,3,0.75); solid(5.5,-8.75,4.5,0.75,3);
  for (const y of [0.55,1.35,2.15]) {
    box(M.timberLight,5.5,y,-8.3,4.3,0.1,0.9);
    for (const x of [4.2,5.5,6.8]) { part(CYLINDER,M.bowl,x,y+0.11,-8.25,0.7,0.12,0.7); part(CYLINDER,M.bowl,x,y+0.23,-8.25,0.6,0.12,0.6); }
  }
  layer({x:5.5,z:-8.3,w:4.3,d:0.9,minY:0.5,maxY:2.5});

  // The dispenser is a visual water-filling demonstration; the cup is fixed in its tray.
  box(M.timber,5.8,0.55,4.5,2.4,1.1,1.5); box(M.silver,5.8,1.13,4.5,2.5,0.06,1.6); solid(5.8,4.5,2.5,1.6,1.16);
  box(M.frame,5.8,1.76,4.05,1.4,1.2,0.42); box(M.screen,5.8,2.0,4.28,1.05,0.42,0.04);
  for (const x of [5.45,5.8,6.15]) box(evening,x,2.02,4.305,0.18,0.05,0.02);
  part(HORIZONTAL_PIPE,M.silver,5.6,1.75,4.5,0.1,0.1,0.8);
  part(CYLINDER,M.silver,5.6,1.69,4.85,0.1,0.2,0.1);
  named('cup',CYLINDER,M.cup,5.6,1.33,4.85,0.3,0.34,0.3);
  part(CYLINDER,M.silver,5.6,1.17,4.85,0.42,0.025,0.42);
  layer({x:5.8,z:4.45,w:1.4,d:1.1,minY:1.16,maxY:2.36});
  label('自助饮水 / WATER','PRESS E  ·  SIMULATION',5.8,3.02,3.5,3.8,0.46);
  for (const x of [4.2,7.4]) {
    const bottom=3.22, top=roofHeight(x)-0.06;
    box(M.silver,x,(bottom+top)/2,3.5,0.06,top-bottom,0.06);
    layer({x,z:3.5,w:0.06,d:0.06,minY:bottom,maxY:top});
  }
  layer({x:5.8,z:3.5,w:3.8,d:0.03,minY:2.79,maxY:3.25});
  const marker=new THREE.Mesh(new THREE.RingGeometry(0.34,0.43,32).rotateX(-Math.PI/2),M.light);
  marker.name='GRAIN water marker'; marker.position.set(5.8,0.025,6.1); group.add(marker);
  for (const [geometry,materials] of batches) for (const [material,matrices] of materials) {
    const mesh=new THREE.InstancedMesh(geometry,material,matrices.length); mesh.name='GRAIN architectural detail';
    matrices.forEach((matrix,index)=>mesh.setMatrixAt(index,matrix)); mesh.instanceMatrix.needsUpdate=true;
    mesh.castShadow=!material.transparent; mesh.receiveShadow=true; group.add(mesh);
  }
  const light=new THREE.PointLight(0xffe3b7,65,23,2); light.position.set(0,4.6,0); group.add(light);
  return {group,colliders,layerColliders,width:20,depth:21,height:8.1,
    shelters:[...roofSlices,canopy].map(({x,z,w,d,minY,maxY})=>({x,z,w,d,y:(minY+maxY)/2,h:maxY-minY})),
    entrances:[{axis:'z',side:1,offset:9.2,width:4.2}],
    setNight(night) {evening.emissiveIntensity=0.45+night*0.8;} };
}

export function nearGrainWater(position) {
  const x=GRAIN_CANTEEN.x-position.x,z=GRAIN_CANTEEN.z-position.z;
  return Math.abs(position.y-PLAYER_EYE_HEIGHT)<0.7 && Math.hypot(x-5.8,z-6.1)<1.35;
}

export function createGrainActivity() {
  const group=new THREE.Group(); group.name='GRAIN simulated water'; group.position.set(GRAIN_CANTEEN.x,0,GRAIN_CANTEEN.z); group.rotation.y=Math.PI;
  const material=new THREE.MeshStandardMaterial({color:0x68cbd7,transparent:true,opacity:0.72,roughness:0.2});
  const fill=new THREE.Mesh(CYLINDER,material); fill.name='GRAIN water in cup'; group.add(fill);
  const flow=new THREE.Mesh(CYLINDER,material); flow.name='GRAIN water stream'; flow.position.set(5.6,1.58,4.85); flow.scale.set(0.04,0.36,0.04); group.add(flow);
  let elapsed=-1; group.visible=false;
  return {
    group,
    hint(position) {return nearGrainWater(position)?'自助饮水台 · 按 E 演示接水（模拟）':'';},
    interact() {elapsed=0; return {message:'接水示意已启动（模拟）'};},
    update(delta,visible) {
      group.visible=visible&&elapsed>=0; if (!group.visible) return;
      elapsed=Math.min(4,elapsed+delta); const level=elapsed/4;
      fill.position.set(5.6,1.17+level*0.11,4.85); fill.scale.set(0.22,Math.max(0.001,level*0.22),0.22);
      flow.visible=elapsed<4;
    },
  };
}
