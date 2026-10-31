import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const VERDE_NURSERY = { x: 337.5, z: 742.5, entranceX: 337.5, entranceZ: 732.25 };
export const VERDE_NAVIGATION_AREAS = [
  { minX: 336, maxX: 354.8, minZ: 682.5, maxZ: 688.5 },
  { minX: 351.5, maxX: 355.8, minZ: 683, maxZ: 726.8 },
  { minX: 336, maxX: 355.8, minZ: 724.5, maxZ: 733.5 },
];
export const VERDE_NAVIGATION_ROUTES = [
  [{ x: 337.5, z: 725.5, height: 0 }, { x: 337.5, z: 732.25, height: 0 }],
  [{ x: 337.5, z: 683.5, height: 0 }, { x: 352.7, z: 683.5, height: 0 },
    { x: 352.7, z: 714.5, height: 0 }, { x: 354.5, z: 714.5, height: 0 },
    { x: 354.5, z: 725.5, height: 0 }, { x: 337.5, z: 725.5, height: 0 },
    { x: 337.5, z: 732.25, height: 0 }],
];

const half = 9.2, eave = 5.2, rise = 2.4, roofStep = 1.15;
const roofHeight = (x) => eave + rise * (1 - Math.abs(x) / half);
const roofSlices = Array.from({ length: 16 }, (_, i) => {
  const x = -half + (i + 0.5) * roofStep, y = roofHeight(x);
  return { x, z: 0, w: roofStep + 0.006, d: 18.8, minY: y - 0.23, maxY: y + 0.23 };
});
const canopy = { x: 0, z: 9.75, w: 7.4, d: 1.5, minY: 3.65, maxY: 3.87 };
const ridge = { x: 0, z: 0, w: 0.22, d: 19.1, minY: 7.59, maxY: 7.77 };
const solarPanels = [-1,1].flatMap((side) => [-6,-2,2,6].map((z) => {
  const x=side*7.1, y=roofHeight(x)+0.1;
  return {x,z,w:1.7,d:3.2,minY:y-0.3,maxY:y+0.3};
}));
const toWorld = ({x,z,w,d,minY,maxY}) => ({ minX: VERDE_NURSERY.x-x-w/2, maxX: VERDE_NURSERY.x-x+w/2,
  minZ: VERDE_NURSERY.z-z-d/2, maxZ: VERDE_NURSERY.z-z+d/2, minY, maxY });
export const VERDE_ROOFS = [...roofSlices, canopy].map(toWorld);
export const VERDE_ROOF_DETAILS = [ridge,...solarPanels].map(toWorld);

const BOX = new THREE.BoxGeometry(1,1,1), BALL = new THREE.SphereGeometry(0.5,12,8);
const CYLINDER = new THREE.CylinderGeometry(0.5,0.5,1,16), PIPE = CYLINDER.clone().rotateX(Math.PI/2), SPOUT = CYLINDER.clone().rotateZ(Math.PI/2);
const HANDLE = new THREE.TorusGeometry(0.32,0.035,8,24);
const M = {
  floor: new THREE.MeshStandardMaterial({color:0xb9c9bd,roughness:0.91}),
  wall: new THREE.MeshStandardMaterial({color:0xdce4d9,roughness:0.77}),
  frame: new THREE.MeshStandardMaterial({color:0x344e49,metalness:0.54,roughness:0.44}),
  silver: new THREE.MeshStandardMaterial({color:0xb7ccc5,metalness:0.58,roughness:0.34}),
  glass: new THREE.MeshStandardMaterial({color:0xc3e8d8,transparent:true,opacity:0.27,side:THREE.DoubleSide,depthWrite:false,roughness:0.16}),
  roofGlass: new THREE.MeshStandardMaterial({color:0xb2ddd1,transparent:true,opacity:0.49,side:THREE.DoubleSide,depthWrite:false,roughness:0.21}),
  green: new THREE.MeshStandardMaterial({color:0x30735e,roughness:0.65}),
  leaf: new THREE.MeshStandardMaterial({color:0x548d5a,roughness:0.81}),
  leafLight: new THREE.MeshStandardMaterial({color:0x8ab572,roughness:0.8}),
  seed: new THREE.MeshStandardMaterial({color:0xd4b886,roughness:0.92}),
  soil: new THREE.MeshStandardMaterial({color:0x3d352d,roughness:1}),
  tray: new THREE.MeshStandardMaterial({color:0x4e6c60,roughness:0.77}),
  terracotta: new THREE.MeshStandardMaterial({color:0xbf7e5c,roughness:0.87}),
  light: new THREE.MeshStandardMaterial({color:0xe5fff0,emissive:0x94dfbc,emissiveIntensity:0.5}),
  solar: new THREE.MeshStandardMaterial({color:0x385d5d,metalness:0.45,roughness:0.35}),
};

function sign(title, detail, width, height) {
  const canvas=document.createElement('canvas'); canvas.height=160; canvas.width=Math.ceil(160*width/height);
  const ctx=canvas.getContext('2d'); if (!ctx) throw new Error(`育苗室无法创建标识：${title}`);
  ctx.fillStyle='#244c41'; ctx.fillRect(0,0,canvas.width,canvas.height); ctx.textAlign='center';
  ctx.fillStyle='#f0fff3'; ctx.font='bold 55px sans-serif'; ctx.fillText(title,canvas.width/2,74);
  ctx.fillStyle='#c4e7d5'; ctx.font='22px sans-serif'; ctx.fillText(detail,canvas.width/2,125);
  const texture=new THREE.CanvasTexture(canvas); texture.colorSpace=THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width,height),new THREE.MeshBasicMaterial({map:texture}));
}

export function createVerdeNursery() {
  const group=new THREE.Group(), colliders=[], layerColliders=[], batches=new Map(), anchor=new THREE.Object3D();
  group.name='VERDE coastal nursery';
  const evening=M.light.clone();
  function part(geometry,material,x,y,z,w,h,d,rz=0) {
    if (!batches.has(geometry)) batches.set(geometry,new Map());
    const materials=batches.get(geometry); if (!materials.has(material)) materials.set(material,[]);
    anchor.position.set(x,y,z); anchor.rotation.set(0,0,rz); anchor.scale.set(w,h,d); anchor.updateMatrix();
    materials.get(material).push(anchor.matrix.clone());
  }
  const box=(material,x,y,z,w,h,d,rz=0) => part(BOX,material,x,y,z,w,h,d,rz);
  function named(name,geometry,material,x,y,z,w,h,d,rz=0) {
    const mesh=new THREE.Mesh(geometry,material); mesh.name=`VERDE ${name}`; mesh.position.set(x,y,z); mesh.rotation.z=rz; mesh.scale.set(w,h,d);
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
    box(M.wall,x,0.32,9.2,7.1,0.64,0.24); box(M.glass,x,2.45,9.2,7.0,3.6,0.1);
    for (const dx of [-3.5,0,3.5]) box(M.frame,x+dx,2.6,9.2,0.12,5.2,0.18);
    solid(x,9.2,7.1,0.3,5.2);
  }
  for (const x of [-2.1,2.1]) { box(M.frame,x,1.9,9.2,0.12,3.8,0.22); layer({x,z:9.2,w:0.12,d:0.22,minY:0,maxY:3.8}); }
  box(M.green,0,4.55,9.22,18.5,1.1,0.24); box(M.frame,0,3.92,9.22,18.5,0.18,0.3);
  layer({x:0,z:9.22,w:18.5,d:0.3,minY:3.83,maxY:5.1});
  box(M.frame,0,5.15,9.2,18.5,0.1,0.24); layer({x:0,z:9.2,w:18.5,d:0.24,minY:5.1,maxY:5.2});
  label('VERDE / 滨海育苗室','COASTAL NURSERY  ·  GROWING TOGETHER',0,4.58,9.36,16.6,0.79);
  box(M.frame,0,3.76,9.75,7.4,0.22,1.5); box(evening,0,3.63,9.75,6.5,0.025,1.2);
  layer({x:0,z:9.75,w:6.5,d:1.2,minY:3.6175,maxY:3.6425});
  for (const side of [-1,1]) {
    box(M.wall,side*9.2,0.34,0,0.24,0.68,18.4);
    box(M.glass,side*9.2,2.94,0,0.1,4.52,18.4);
    for (const z of [-9,-6,-3,0,3,6,9]) box(M.frame,side*9.2,2.6,z,0.2,5.2,0.12);
    box(M.frame,side*9.2,5.15,0,0.22,0.18,18.5);
    solid(side*9.2,0,0.3,18.4,5.2);
  }
  box(M.glass,0,2.94,-9.2,18.3,4.52,0.1); box(M.wall,0,0.34,-9.2,18.4,0.68,0.24);
  for (const x of [-9,-6,-3,0,3,6,9]) box(M.frame,x,2.6,-9.2,0.12,5.2,0.2);
  solid(0,-9.2,18.4,0.3,5.2);

  const angle=Math.atan2(rise,half), length=Math.hypot(half,rise);
  for (const side of [-1,1]) {
    named(`glass roof ${side}`,BOX,M.roofGlass,side*half/2,eave+rise/2,0,length,0.12,18.8,-side*angle);
    for (const z of [-9,-6,-3,0,3,6,9]) box(M.frame,side*half/2,eave+rise/2,z,length,0.1,0.11,-side*angle);
    for (const x of [side*3,side*6]) box(M.silver,x,roofHeight(x)+0.06,0,0.1,0.1,18.7);
  }
  box(M.frame,0,eave+rise+0.08,0,0.22,0.18,19.1);
  for (const roof of [...roofSlices,canopy,ridge]) layer(roof);
  const triangle=new THREE.Shape(); triangle.moveTo(-half,eave); triangle.lineTo(0,eave+rise); triangle.lineTo(half,eave); triangle.closePath();
  const gable=new THREE.ShapeGeometry(triangle);
  for (const z of [-9.2,9.2]) {
    named(`gable ${z}`,gable,M.glass,0,0,z,1,1,1);
    for (const slice of roofSlices) layer({x:slice.x,z,w:slice.w,d:0.12,minY:eave,maxY:slice.maxY});
  }
  // The roof is approximated by narrow height slices for collision and rain shelter.
  for (const panel of solarPanels) {
    const {x,z,w,d,minY,maxY}=panel;
    named(`solar ${Math.sign(x)} ${z}`,BOX,M.solar,x,(minY+maxY)/2,z,w,0.08,d,-Math.sign(x)*angle);
    layer(panel);
  }

  const cropTags = [sign('叶菜','LEAFY GREENS',0.54,0.2),sign('香草','HERBS',0.54,0.2),sign('芽苗','SPROUTS',0.54,0.2)];
  for (const side of [-1,1]) {
    const x=side*5.0, z=-1.3;
    box(M.frame,x,1.00,z,4.25,0.18,5.15); box(M.silver,x,1.11,z,4.25,0.05,5.15);
    for (const dx of [-1.8,1.8]) for (const dz of [-2.2,2.2]) box(M.frame,x+dx,0.5,z+dz,0.14,1,0.14);
    solid(x,z,4.3,5.2,1.14);
    for (const [column,dx] of [-1.15,0,1.15].entries()) for (const dz of [-1.25,1.25]) {
      const tx=x+dx,tz=z+dz;
      named(`tray ${side} ${dx} ${dz}`,BOX,M.tray,tx,1.18,tz,0.96,0.14,1.9);
      box(M.soil,tx,1.26,tz,0.85,0.03,1.75);
      for (const edge of [-0.44,0.44]) box(M.green,tx+edge,1.28,tz,0.06,0.1,1.86);
      for (const edge of [-0.91,0.91]) box(M.green,tx,1.28,tz+edge,0.82,0.1,0.04);
      box(M.tray,tx,1.28,tz,0.035,0.06,1.75);
      for (const row of [-0.24,0.24]) box(M.tray,tx,1.28,tz+row,0.85,0.06,0.035);
      const tag=cropTags[column].clone(); tag.position.set(tx,1.41,tz+0.931); group.add(tag);
      for (const sx of [-0.25,0.25]) for (const sz of [-0.48,0,0.48]) {
        const px=tx+sx,pz=tz+sz;
        const leafY=[1.50,1.49,1.52][column], leafWidth=[0.29,0.27,0.25][column];
        part(CYLINDER,M.green,px,1.4,pz,0.045,0.28,0.045);
        part(BALL,[M.leaf,M.leafLight,M.green][column],px-0.075,leafY,pz,leafWidth,0.08,0.16,-0.25);
        part(BALL,M.leafLight,px+0.075,leafY,pz,leafWidth,0.08,0.16,0.25);
        if (column>0) for (const offset of [-0.08,0.08]) part(BALL,M.leaf,px,leafY-0.025,pz+offset,0.13,0.07,0.23);
      }
      layer({x:tx,z:tz,w:0.96,d:1.9,minY:1.14,maxY:1.62});
    }
    named(`irrigation pipe ${side}`,PIPE,M.silver,x,3.18,z,0.12,0.12,5.5);
    layer({x,z,w:0.12,d:5.5,minY:3.12,maxY:3.24});
    for (const rodZ of [-3,0]) {
      const top=roofHeight(x)-0.02, bottom=3.22;
      named(`pipe hanger ${side} ${rodZ}`,BOX,M.silver,x,(top+bottom)/2,rodZ,0.08,top-bottom,0.08);
      layer({x,z:rodZ,w:0.08,d:0.08,minY:bottom,maxY:top});
    }
    for (const dz of [-1.6,0,1.6]) {
      named(`nozzle ${side} ${dz}`,CYLINDER,M.green,x,3.03,z+dz,0.18,0.25,0.18);
      layer({x,z:z+dz,w:0.18,d:0.18,minY:2.905,maxY:3.155});
    }
  }

  box(M.frame,0,1.52,-6.9,7.4,3.04,0.16);
  for (const x of [-3.6,3.6]) box(M.silver,x,1.5,-6.15,0.14,3,1.4);
  for (const [stage,y] of [0.45,1.25,2.05].entries()) {
    box(M.tray,0,y,-6.15,7.3,0.12,1.35);
    box(evening,0,y+(stage===2 ? 0.96 : 0.67),-6.15,6.8,0.05,0.08);
    for (const x of [-2.8,-1.4,0,1.4,2.8]) {
      part(CYLINDER,M.terracotta,x,y+0.19,-6.15,0.54,0.28,0.54);
      part(CYLINDER,M.soil,x,y+0.335,-6.15,0.49,0.02,0.49);
      if (stage===0) {
        for (const dx of [-0.1,0.1]) part(BALL,M.seed,x+dx,y+0.3725,-6.15,0.11,0.06,0.08);
      } else if (stage===1) {
        part(CYLINDER,M.green,x,y+0.41,-6.15,0.045,0.16,0.045);
        part(BALL,M.leafLight,x-0.09,y+0.48,-6.15,0.26,0.09,0.14,-0.3);
        part(BALL,M.leaf,x+0.09,y+0.48,-6.15,0.26,0.09,0.14,0.3);
      } else {
        part(CYLINDER,M.green,x,y+0.53,-6.15,0.055,0.40,0.055);
        part(BALL,M.leafLight,x-0.17,y+0.66,-6.15,0.52,0.12,0.22,-0.3);
        part(BALL,M.leaf,x+0.17,y+0.66,-6.15,0.52,0.12,0.22,0.3);
        part(BALL,M.leaf,x,y+0.59,-6.29,0.2,0.1,0.42);
        part(BALL,M.leafLight,x,y+0.59,-6.01,0.2,0.1,0.42);
      }
    }
  }
  solid(0,-6.2,7.6,1.6,3.04);
  // The reverse side of the nursery rack holds a second, accessible seed display.
  box(M.green,0,1.73,-7,7.0,3.46,0.06);
  for (const x of [-3.55,3.55]) box(M.silver,x,1.73,-7.25,0.1,3.46,0.5);
  for (const [stage,y] of [0.55,1.35,2.15].entries()) {
    box(M.silver,0,y,-7.25,7.0,0.08,0.5);
    for (const x of [-2.7,-1.35,0,1.35,2.7]) {
      part(CYLINDER,M.terracotta,x,y+0.16,-7.25,0.38,0.24,0.38);
      part(CYLINDER,M.soil,x,y+0.285,-7.25,0.34,0.02,0.34);
      if (stage===0) {
        for (const dx of [-0.07,0.07]) part(BALL,M.seed,x+dx,y+0.32,-7.25,0.075,0.05,0.065);
      } else {
        const h=stage===1 ? 0.12 : 0.28, leafY=y+(stage===1 ? 0.44 : 0.59);
        part(CYLINDER,M.green,x,y+0.29+h/2,-7.25,0.04,h,0.04);
        part(BALL,M.leaf,x-0.08,leafY,-7.25,0.25,0.07,0.13,-0.22);
        part(BALL,M.leafLight,x+0.08,leafY,-7.25,0.25,0.07,0.13,0.22);
      }
    }
  }
  box(M.frame,0,3.25,-7.25,7.0,0.42,0.5);
  label('育苗档案 / SEED LIBRARY','SEED  ·  SPROUT  ·  LEAF',0,3.25,-7.51,6.1,0.32,Math.PI);
  solid(0,-7.25,7.4,0.52,3.46);
  label('育苗展示 / SEEDLINGS','SEED  ·  SPROUT  ·  LEAF',0,3.6,-8.98,6.6,0.48);
  layer({x:0,z:-8.98,w:6.6,d:0.02,minY:3.36,maxY:3.84});

  box(M.frame,5.15,0.55,4.35,3.1,1.1,1.45); box(M.silver,5.15,1.13,4.35,3.2,0.08,1.55);
  solid(5.15,4.35,3.2,1.55,1.17);
  named('watering can',CYLINDER,M.green,4.25,1.42,4.3,0.45,0.5,0.45);
  named('watering can spout',SPOUT,M.green,4.56,1.54,4.3,0.4,0.12,0.12);
  named('watering can handle',HANDLE,M.silver,4.25,1.68,4.3,1,1,1);
  named('watering can cap',CYLINDER,M.silver,4.25,1.686,4.3,0.2,0.035,0.2);
  layer({x:4.3,z:4.3,w:1.0,d:0.45,minY:1.17,maxY:2.04});
  box(M.frame,5.7,1.5,4.2,0.12,0.7,0.12); box(M.frame,5.7,1.86,4.2,1.0,0.48,0.16);
  box(evening,5.7,1.86,4.3,0.8,0.3,0.025);
  label('滴灌 / DRIP','E  ·  SIMULATED',5.7,1.86,4.319,0.8,0.3);
  layer({x:5.7,z:4.22,w:1,d:0.2,minY:1.17,maxY:2.1});
  label('浇灌示意 / WATERING','PRESS E  ·  SIMULATION',5.7,3.05,3.8,4.0,0.52);
  for (const x of [3.8,7.6]) { box(M.silver,x,4.1,3.8,0.06,1.6,0.06); layer({x,z:3.8,w:0.06,d:0.06,minY:3.3,maxY:4.9}); }
  layer({x:5.7,z:3.8,w:4,d:0.03,minY:2.79,maxY:3.31});
  const marker=new THREE.Mesh(new THREE.RingGeometry(0.34,0.43,32).rotateX(-Math.PI/2),M.light);
  marker.name='VERDE watering marker'; marker.position.set(5.15,0.025,6.0); group.add(marker);
  for (const [geometry,materials] of batches) for (const [material,matrices] of materials) {
    const mesh=new THREE.InstancedMesh(geometry,material,matrices.length); mesh.name='VERDE architectural detail';
    matrices.forEach((matrix,index) => mesh.setMatrixAt(index,matrix)); mesh.instanceMatrix.needsUpdate=true;
    mesh.castShadow=!material.transparent; mesh.receiveShadow=true; group.add(mesh);
  }
  const light=new THREE.PointLight(0xd0f8dd,60,22,2); light.position.set(0,4.9,0); group.add(light);
  return {group,colliders,layerColliders,width:20,depth:21,height:7.8,
    shelters:[...roofSlices,canopy].map(({x,z,w,d,minY,maxY}) => ({x,z,w,d,y:(minY+maxY)/2,h:maxY-minY})),
    entrances:[{axis:'z',side:1,offset:9.2,width:4.2}],
    setNight(night) { evening.emissiveIntensity=0.5+night*0.8; } };
}

export function nearVerdeControl(position) {
  const x=VERDE_NURSERY.x-position.x,z=VERDE_NURSERY.z-position.z;
  return Math.abs(position.y-PLAYER_EYE_HEIGHT)<0.7 && Math.hypot(x-5.15,z-6)<1.35;
}

export function createVerdeActivity() {
  const group=new THREE.Group(); group.name='VERDE simulated watering';
  group.position.set(VERDE_NURSERY.x,0,VERDE_NURSERY.z); group.rotation.y=Math.PI;
  const drops=[], material=new THREE.MeshBasicMaterial({color:0x88dfe4,transparent:true,opacity:0.8});
  for (const x of [-5,5]) for (const z of [-2.9,-1.3,0.3]) for (let i=0;i<4;i+=1) {
    const drop=new THREE.Mesh(BALL,material); drop.scale.set(0.08,0.17,0.08); drop.position.set(x,2.9,z); group.add(drop);
    drops.push({drop,offset:i/4});
  }
  let running=false,time=0; group.visible=false;
  return {
    group,
    hint(position) { return nearVerdeControl(position) ? '浇灌控制台 · 按 E 启停示意（模拟）' : ''; },
    interact() { running=!running; return {message:`浇灌示意已${running?'启动':'暂停'}（模拟）`}; },
    update(delta,visible) {
      group.visible=visible&&running;
      if (!group.visible) return;
      time+=delta;
      for (const {drop,offset} of drops) drop.position.y=2.9-1.45*((time*0.7+offset)%1);
    },
  };
}
