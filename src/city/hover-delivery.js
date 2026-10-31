import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const HOVER_DELIVERY = { x: 337.5, z: 787.5, entranceX: 337.5, entranceZ: 777.25 };
export const HOVER_NAVIGATION_AREAS = [
  { minX: 336, maxX: 355.8, minZ: 731, maxZ: 734 },
  { minX: 351.5, maxX: 355.8, minZ: 731, maxZ: 772 },
  { minX: 336, maxX: 355.8, minZ: 769, maxZ: 779 },
];
export const HOVER_NAVIGATION_ROUTES = [
  [{ x: 337.5, z: 770.5, height: 0 }, { x: 337.5, z: 777.25, height: 0 }],
  [{ x: 337.5, z: 732.25, height: 0 }, { x: 352.7, z: 732.25, height: 0 },
    { x: 352.7, z: 756, height: 0 }, { x: 354.5, z: 759, height: 0 },
    { x: 354.5, z: 770.5, height: 0 }, { x: 337.5, z: 770.5, height: 0 },
    { x: 337.5, z: 777.25, height: 0 }],
];

const roof = { x: 0, z: 0, w: 18.8, d: 18.8, minY: 5.4, maxY: 5.72 };
const canopy = { x: 0, z: 9.72, w: 7.6, d: 1.5, minY: 3.65, maxY: 3.87 };
const tower = { x: -5.2, z: -5.1, w: 6.4, d: 6.5, minY: 5.72, maxY: 21.9 };
const towerVolume = { ...tower, w: 6.65, d: 6.75 };
const towerRoof = { x: -5.2, z: -5.1, w: 6.8, d: 6.9, minY: 21.9, maxY: 22.15 };
const antenna = { x: -5.2, z: -5.1, w: 0.2, d: 0.2, minY: 22.15, maxY: 24.25 };
const panels = [1.2, 4.4, 7.6].flatMap((x) => [-6.3, -3.1, 0.1, 3.3].map((z) => ({ x, z, w: 2.7, d: 2.7, minY: 5.72, maxY: 5.852 })));
const toWorld = ({ x,z,w,d,minY,maxY }) => ({ minX: HOVER_DELIVERY.x-x-w/2, maxX: HOVER_DELIVERY.x-x+w/2,
  minZ: HOVER_DELIVERY.z-z-d/2, maxZ: HOVER_DELIVERY.z-z+d/2, minY, maxY });
export const HOVER_ROOFS = [roof,canopy].map(toWorld);
export const HOVER_ROOF_DETAILS = [towerVolume,towerRoof,antenna,...panels].map(toWorld);
// The enclosure is solid for map placement; ordinary flight still collides with its actual walls.
export const HOVER_DISPLAY_EXCLUSION = toWorld({x:-2.3,z:-1.1,w:4.8,d:4.6,minY:1.02,maxY:4.26});

const BOX = new THREE.BoxGeometry(1,1,1), BALL = new THREE.SphereGeometry(0.5,16,10);
const CYLINDER = new THREE.CylinderGeometry(0.5,0.5,1,20), RING = new THREE.TorusGeometry(0.5,0.035,8,32).rotateX(Math.PI/2);
const SENSOR_RING = new THREE.TorusGeometry(0.5,0.08,8,24);
const M = {
  floor: new THREE.MeshStandardMaterial({color:0xc7d0cc,roughness:0.87}),
  shell: new THREE.MeshStandardMaterial({color:0xd5ddd8,roughness:0.75}),
  dark: new THREE.MeshStandardMaterial({color:0x243d49,metalness:0.35,roughness:0.48}),
  slate: new THREE.MeshStandardMaterial({color:0x45636c,metalness:0.32,roughness:0.48}),
  silver: new THREE.MeshStandardMaterial({color:0xb3c6c6,metalness:0.62,roughness:0.32}),
  glass: new THREE.MeshStandardMaterial({color:0xb8e3e7,transparent:true,opacity:0.23,side:THREE.DoubleSide,depthWrite:false,roughness:0.15}),
  towerGlass: new THREE.MeshStandardMaterial({color:0x486f7b,metalness:0.4,roughness:0.26}),
  ink: new THREE.MeshStandardMaterial({color:0x1c3039,roughness:0.68}),
  screen: new THREE.MeshBasicMaterial({color:0x447f88}),
  orange: new THREE.MeshStandardMaterial({color:0xdd9b58,roughness:0.7}),
  carton: new THREE.MeshStandardMaterial({color:0xcda578,roughness:0.88}),
  light: new THREE.MeshStandardMaterial({color:0xd9fbf7,emissive:0x75d4d0,emissiveIntensity:0.5}),
  solar: new THREE.MeshStandardMaterial({color:0x294e5d,metalness:0.5,roughness:0.32}),
};

function sign(title,detail,width,height) {
  const canvas=document.createElement('canvas'); canvas.height=160; canvas.width=Math.ceil(160*width/height);
  const ctx=canvas.getContext('2d'); if (!ctx) throw new Error(`配送展示站无法创建标识：${title}`);
  ctx.fillStyle='#203c48'; ctx.fillRect(0,0,canvas.width,canvas.height); ctx.textAlign='center';
  ctx.fillStyle='#e8fffb'; ctx.font='bold 53px sans-serif'; ctx.fillText(title,canvas.width/2,73);
  ctx.fillStyle='#a7d7d2'; ctx.font='22px sans-serif'; ctx.fillText(detail,canvas.width/2,124);
  const texture=new THREE.CanvasTexture(canvas); texture.colorSpace=THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width,height),new THREE.MeshBasicMaterial({map:texture}));
}

export function createHoverDelivery() {
  const group=new THREE.Group(), colliders=[], layerColliders=[], batches=new Map(), anchor=new THREE.Object3D();
  group.name='HOVER delivery demonstration station';
  const evening=M.light.clone();
  function part(geometry,material,x,y,z,w,h,d,ry=0) {
    if (!batches.has(geometry)) batches.set(geometry,new Map());
    const materials=batches.get(geometry); if (!materials.has(material)) materials.set(material,[]);
    anchor.position.set(x,y,z); anchor.rotation.set(0,ry,0); anchor.scale.set(w,h,d); anchor.updateMatrix();
    materials.get(material).push(anchor.matrix.clone());
  }
  const box=(material,x,y,z,w,h,d,ry=0) => part(BOX,material,x,y,z,w,h,d,ry);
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
  for (const x of [-8,-4,0,4,8]) box(M.silver,x,0.009,0,0.018,0.012,18.3);
  for (const z of [-8,-4,0,4,8]) box(M.silver,0,0.01,z,18.3,0.012,0.018);
  box(M.slate,2.65,0.018,4.7,0.045,0.018,6.5);
  for (const z of [2,3,4,5,6,7]) box(evening,2.65,0.029,z,0.09,0.008,0.35);
  for (const x of [-5.7,5.7]) {
    box(M.shell,x,0.32,9.2,7.0,0.64,0.24); box(M.glass,x,2.25,9.2,6.9,3.2,0.1);
    for (const dx of [-3.45,0,3.45]) box(M.dark,x+dx,2.5,9.2,0.12,5,0.2);
    solid(x,9.2,7.0,0.3,5.4);
  }
  for (const x of [-2.2,2.2]) { box(M.silver,x,1.9,9.2,0.12,3.8,0.24); layer({x,z:9.2,w:0.12,d:0.24,minY:0,maxY:3.8}); }
  box(M.dark,0,4.55,9.2,18.5,1.7,0.24);
  box(M.slate,0,5.3,9.34,18.5,0.12,0.18);
  label('HOVER / 城市配送展示站','AUTONOMOUS DELIVERY  ·  PUBLIC DEMO',0,4.62,9.34,16.8,0.82);
  layer({x:0,z:9.22,w:18.5,d:0.3,minY:3.7,maxY:5.4});
  box(M.dark,0,3.76,9.72,7.6,0.22,1.5); box(evening,0,3.63,9.72,6.6,0.025,1.15);
  layer({x:0,z:9.72,w:6.6,d:1.15,minY:3.6175,maxY:3.6425});
  for (const side of [-1,1]) {
    box(M.shell,side*9.2,0.35,0,0.24,0.7,18.4);
    box(M.glass,side*9.2,2.6,0,0.1,3.8,18.4); box(M.dark,side*9.2,4.95,0,0.24,0.9,18.4);
    for (const z of [-9,-6,-3,0,3,6,9]) box(M.dark,side*9.2,2.7,z,0.2,5.4,0.12);
    for (const z of [-7.5,-4.5,-1.5,1.5,4.5,7.5]) box(M.silver,side*9.36,4.55,z,0.12,0.1,2.1);
    solid(side*9.2,0,0.5,18.4,5.4);
  }
  box(M.shell,0,2.7,-9.2,18.4,5.4,0.24); solid(0,-9.2,18.4,0.3,5.4);
  box(M.dark,-5.7,1.45,-9.37,1.9,2.9,0.14); solid(-5.7,-9.37,1.9,0.16,2.9);
  box(M.slate,-5.7,1.48,-9.45,1.6,2.58,0.04);
  box(M.silver,-5.17,1.4,-9.5,0.12,0.28,0.08);
  layer({x:-5.7,z:-9.46,w:1.9,d:0.16,minY:0,maxY:2.9});
  label('设备区 / SERVICE','STAFF ONLY',-5.7,2.35,-9.48,1.45,0.32,Math.PI);
  box(M.dark,0.6,2.6,-9.37,7.4,2.5,0.14);
  for (const y of [1.55,1.9,2.25,2.6,2.95,3.3,3.65]) box(M.silver,0.6,y,-9.46,7.05,0.07,0.08);
  layer({x:0.6,z:-9.4,w:7.4,d:0.2,minY:1.35,maxY:3.85});
  box(M.slate,6.5,1.85,-9.37,2.0,2.5,0.14);
  box(M.dark,6.5,1.85,-9.46,1.7,2.2,0.08);
  for (const y of [1.05,1.45,1.85,2.25,2.65]) box(M.silver,6.5,y,-9.51,1.45,0.04,0.04);
  layer({x:6.5,z:-9.42,w:2,d:0.24,minY:0.6,maxY:3.1});
  label('HOVER / 设备维护','SERVICE ACCESS  ·  DISPLAY STATION',0,4.62,-9.36,12.8,0.64,Math.PI);
  layer({x:0,z:-9.36,w:12.8,d:0.02,minY:4.3,maxY:4.94});
  box(M.dark,0,5.56,0,18.8,0.32,18.8);
  for (const slab of [roof,canopy,towerVolume,towerRoof,antenna,...panels]) layer(slab);
  box(M.towerGlass,tower.x,13.81,tower.z,tower.w,16.18,tower.d);
  for (const x of [-8.35,-2.05]) for (const z of [-8.3,-1.9]) box(M.dark,x,13.81,z,0.13,16.18,0.13);
  for (const y of [6.1,9.9,13.7,17.5,21.3]) {
    box(M.silver,tower.x,y,-1.83,6.4,0.08,0.12); box(M.silver,-1.96,y,tower.z,0.12,0.08,6.5);
  }
  for (const x of [-7.3,-5.2,-3.1]) box(M.dark,x,13.8,-1.79,0.06,15.7,0.08);
  for (const z of [-7.3,-5.1,-2.9]) box(M.dark,-1.92,13.8,z,0.08,15.7,0.06);
  box(M.dark,-5.2,19.5,-1.78,5.8,1.25,0.12);
  label('HOVER','CITY DELIVERY  /  01',-5.2,19.5,-1.7,5.3,0.94);
  layer({x:-5.2,z:-1.77,w:5.8,d:0.16,minY:18.875,maxY:20.125});
  for (const x of [-7.95,-2.45]) box(evening,x,15.35,-1.78,0.09,5.6,0.08);
  layer({x:-7.95,z:-1.78,w:0.1,d:0.1,minY:12.55,maxY:18.15});
  layer({x:-2.45,z:-1.78,w:0.1,d:0.1,minY:12.55,maxY:18.15});
  box(M.dark,towerRoof.x,22.025,towerRoof.z,towerRoof.w,0.25,towerRoof.d);
  part(CYLINDER,M.silver,antenna.x,23.2,antenna.z,0.14,2.1,0.14);
  part(BALL,evening,antenna.x,24.15,antenna.z,0.2,0.2,0.2);
  for (const panel of panels) {
    box(M.solar,panel.x,5.78,panel.z,panel.w,0.12,panel.d);
    for (const dx of [-0.88,0,0.88]) box(M.silver,panel.x+dx,5.846,panel.z,0.018,0.012,2.5);
  }
  for (const x of [-6,-2,2,6]) for (const z of [-5.5,0,5.5]) {
    box(evening,x,5.28,z,1.8,0.04,0.12); layer({x,z,w:1.8,d:0.12,minY:5.26,maxY:5.3});
  }

  // The closed glass enclosure keeps the moving demonstration clear of visitors.
  const cx=-2.3, cz=-1.1;
  box(M.dark,cx,0.48,cz,4.8,0.96,4.6); box(M.silver,cx,0.99,cz,4.9,0.06,4.7);
  solid(cx,cz,4.9,4.74,1.02);
  for (const x of [cx-2.35,cx+2.35]) {
    box(M.glass,x,2.58,cz,0.08,3.14,4.48); solid(x,cz,0.12,4.5,4.15);
  }
  for (const z of [cz-2.25,cz+2.25]) {
    box(M.glass,cx,2.58,z,4.7,3.14,0.08); solid(cx,z,4.8,0.12,4.15);
  }
  for (const x of [cx-2.35,cx+2.35]) for (const z of [cz-2.25,cz+2.25]) box(M.silver,x,2.58,z,0.1,3.15,0.1);
  box(M.dark,cx,4.2,cz,4.8,0.12,4.6); layer({x:cx,z:cz,w:4.8,d:4.6,minY:4.14,maxY:4.26});
  part(RING,evening,cx,1.03,cz,2.1,2.1,2.1);
  label('无人机演示舱 / DRONE BAY','SEALED DISPLAY  ·  SIMULATION',cx,0.62,cz+2.36,3.7,0.4);
  for (const x of [-8,-6.5,-5]) {
    box(M.slate,x,1.15,-8.55,1.3,2.3,1.06); solid(x,-8.55,1.3,1.4,2.3);
    for (const y of [0.55,1.2,1.85]) {
      box(M.dark,x,y,-7.99,1.05,0.53,0.08); box(M.silver,x+0.34,y,-7.94,0.2,0.04,0.03);
      box(evening,x-0.4,y+0.16,-7.94,0.05,0.05,0.03);
      for (const dy of [-0.17,0.17]) {
        box(M.silver,x-0.5,y+dy,-7.925,0.045,0.11,0.06);
        box(M.dark,x-0.5,y+dy,-7.89,0.018,0.025,0.015);
      }
      box(M.slate,x+0.34,y,-7.915,0.12,0.015,0.025);
    }
  }
  label('智能取件 / PICKUP','DISPLAY LOCKERS  ·  NON-OPERATIONAL',-6.5,3.18,-9.01,5.4,0.48);
  layer({x:-6.5,z:-9.01,w:5.4,d:0.02,minY:2.94,maxY:3.42});
  box(M.dark,-3.55,1.65,-8.88,1.05,1.3,0.4);
  box(M.screen,-3.55,1.95,-8.67,0.84,0.47,0.025);
  for (const x of [-3.8,-3.55,-3.3]) for (const y of [1.25,1.42,1.59]) box(M.silver,x,y,-8.665,0.11,0.08,0.035);
  box(M.ink,-3.55,1.11,-8.66,0.5,0.06,0.045);
  box(evening,-3.55,1.94,-8.65,0.62,0.035,0.02);
  layer({x:-3.55,z:-8.86,w:1.05,d:0.45,minY:1,maxY:2.3});

  box(M.dark,5.35,1.03,-8.4,6.4,1.75,1.3); box(M.slate,5.35,0.0775,-8.4,6.4,0.155,1.3);
  solid(5.35,-8.4,6.4,1.3,1.91);
  box(M.silver,5.35,1.93,-8.4,6.4,0.06,1.3);
  for (const [x,z,s] of [[3.2,-8.35,0.8],[4.4,-8.25,0.62],[5.4,-8.4,0.72],[7,-8.3,0.95]]) {
    box(M.carton,x,1.96+s/2,z,s,s,s*0.7); box(M.shell,x,1.97+s,z,0.12,0.025,s*0.7);
    layer({x,z,w:s,d:s*0.7,minY:1.96,maxY:1.99+s});
  }
  box(M.dark,5.35,3.25,-9.01,6.4,2.05,0.16); box(M.screen,5.35,3.25,-8.91,6.05,1.75,0.035);
  layer({x:5.35,z:-8.99,w:6.4,d:0.22,minY:2.225,maxY:4.275});
  for (const [x,z,w,d] of [[3.35,-8.88,0.1,0.02],[4.15,-8.88,0.1,0.02],[5.05,-8.88,0.1,0.02],[6.05,-8.88,0.1,0.02],[7.1,-8.88,0.1,0.02]]) {
    box(evening,x,3.25,z,w,1.2,d);
  }
  for (const [x,y] of [[3.35,3],[4.15,3.45],[5.05,2.9],[6.05,3.55],[7.1,3.15]]) {
    box(M.orange,x,y,-8.86,0.2,0.2,0.025);
    box(M.light,x,y,-8.84,0.08,0.08,0.018);
  }
  layer({x:5.35,z:-8.86,w:6.05,d:0.06,minY:2.225,maxY:4.275});
  label('配送网络 / ROUTE DISPLAY','ILLUSTRATION  ·  NOT LIVE DATA',5.35,4.45,-8.89,6.0,0.32);
  layer({x:5.35,z:-8.89,w:6,d:0.02,minY:4.29,maxY:4.61});

  box(M.dark,7.7,0.44,-3.2,1.15,0.16,2.9);
  box(M.slate,8.22,0.92,-3.2,0.12,0.95,2.9);
  for (const z of [-4.25,-3.2,-2.15]) box(M.silver,7.7,0.2,z,0.9,0.4,0.1);
  for (const z of [-4.05,-3.2,-2.35]) box(M.orange,7.7,0.54,z,0.95,0.06,0.7);
  solid(7.8,-3.2,1.35,3.0,1.4);

  box(M.dark,5.6,0.55,4.2,2.2,1.1,1.45); box(M.silver,5.6,1.13,4.2,2.3,0.06,1.55); solid(5.6,4.2,2.3,1.55,1.16);
  box(M.silver,5.6,1.48,4.08,0.12,0.65,0.12); layer({x:5.6,z:4.08,w:0.12,d:0.12,minY:1.16,maxY:1.81});
  box(M.dark,5.6,1.83,4.08,1.15,0.48,0.18); box(M.ink,5.6,1.83,4.18,0.93,0.3,0.03);
  for (const x of [5.25,5.43,5.61]) box(evening,x,1.87,4.202,0.12,0.07,0.015);
  box(M.orange,5.87,1.82,4.202,0.16,0.13,0.015); box(M.silver,5.43,1.75,4.202,0.48,0.025,0.015);
  layer({x:5.6,z:4.1,w:1.15,d:0.24,minY:1.59,maxY:2.07});
  label('演示控制 / FLIGHT DEMO','PRESS E  ·  SIMULATION',5.6,3.1,3.2,4.8,0.48);
  for (const x of [3.45,7.75]) { box(M.silver,x,4.16,3.2,0.06,1.62,0.06); layer({x,z:3.2,w:0.06,d:0.06,minY:3.35,maxY:4.97}); }
  layer({x:5.6,z:3.2,w:4.8,d:0.03,minY:2.86,maxY:3.34});
  const marker=new THREE.Mesh(new THREE.RingGeometry(0.34,0.43,32).rotateX(-Math.PI/2),M.light);
  marker.name='HOVER demonstration marker'; marker.position.set(5.6,0.025,6.0); group.add(marker);
  for (const [geometry,materials] of batches) for (const [material,matrices] of materials) {
    const mesh=new THREE.InstancedMesh(geometry,material,matrices.length); mesh.name='HOVER architectural detail';
    matrices.forEach((matrix,index) => mesh.setMatrixAt(index,matrix)); mesh.instanceMatrix.needsUpdate=true;
    mesh.castShadow=!material.transparent; mesh.receiveShadow=true; group.add(mesh);
  }
  const light=new THREE.PointLight(0xbdebf0,70,23,2); light.position.set(0,4.8,0); group.add(light);
  return { group,colliders,layerColliders,width:20,depth:21,height:24.3,
    shelters:[roof,canopy].map(({x,z,w,d,minY,maxY}) => ({x,z,w,d,y:(minY+maxY)/2,h:maxY-minY})),
    entrances:[{axis:'z',side:1,offset:9.2,width:4.4}],
    setNight(night) { evening.emissiveIntensity=0.5+night*0.9; } };
}

export function nearHoverControl(position) {
  const x=HOVER_DELIVERY.x-position.x,z=HOVER_DELIVERY.z-position.z;
  return Math.abs(position.y-PLAYER_EYE_HEIGHT)<0.7 && Math.hypot(x-5.6,z-6.0)<1.35;
}

export function createHoverActivity() {
  const group=new THREE.Group(); group.name='HOVER simulated drone';
  group.position.set(HOVER_DELIVERY.x,0,HOVER_DELIVERY.z); group.rotation.y=Math.PI;
  const drone=new THREE.Group(); drone.name='HOVER drone'; drone.position.set(-2.3,1.7,-1.1); group.add(drone);
  function mesh(parent,geometry,material,name,x,y,z,w,h,d) {
    const item=new THREE.Mesh(geometry,material); item.name=name; item.position.set(x,y,z); item.scale.set(w,h,d); parent.add(item); return item;
  }
  mesh(drone,BOX,M.dark,'drone body',0,0,0,0.9,0.26,0.76);
  mesh(drone,BOX,M.slate,'drone top',0,0.16,0,0.68,0.12,0.56);
  mesh(drone,BOX,M.orange,'drone status strip',0,0.227,0,0.36,0.015,0.055);
  for (const x of [-0.24,-0.12,0,0.12,0.24]) mesh(drone,BOX,M.dark,'drone top vent',x,0.228,-0.16,0.055,0.012,0.17);
  mesh(drone,BOX,M.silver,'sensor mount',0,-0.03,0.39,0.28,0.2,0.04);
  mesh(drone,SENSOR_RING,M.silver,'sensor bezel',0,-0.03,0.418,0.24,0.2,0.22);
  mesh(drone,BALL,M.screen,'drone front sensor',0,-0.03,0.425,0.18,0.14,0.06);
  mesh(drone,BALL,M.light,'sensor glint',-0.025,0.005,0.458,0.035,0.025,0.008);
  for (const x of [-0.32,0.32]) mesh(drone,BALL,M.orange,'navigation indicator',x,0.025,0.395,0.07,0.07,0.05);
  for (const angle of [-Math.PI/4,Math.PI/4]) {
    const arm=mesh(drone,BOX,M.silver,'drone arm',0,0.04,0,2,0.09,0.14); arm.rotation.y=angle;
  }
  mesh(drone,BOX,M.silver,'cargo coupling',0,-0.165,0,0.3,0.13,0.3);
  mesh(drone,BOX,M.carton,'drone cargo',0,-0.42,0,0.46,0.44,0.42);
  mesh(drone,BOX,M.shell,'cargo strap',0,-0.42,0.214,0.08,0.45,0.02);
  mesh(drone,BOX,M.shell,'cargo label',0.115,-0.4,0.221,0.15,0.12,0.015);
  for (const dx of [0.06,0.09,0.12,0.15,0.18]) mesh(drone,BOX,M.ink,'cargo label bar',dx,-0.4,0.23,0.009,0.09,0.01);
  const rotors=[];
  for (const [index,[x,z]] of [[-0.7,-0.7],[-0.7,0.7],[0.7,-0.7],[0.7,0.7]].entries()) {
    mesh(drone,CYLINDER,M.dark,`rotor motor ${index}`,x,0.13,z,0.18,0.24,0.18);
    mesh(drone,RING,M.silver,`rotor guard ${index}`,x,0.24,z,0.85,0.85,0.85);
    for (const [dx,dz] of [[-1,0],[1,0],[0,-1],[0,1]]) {
      mesh(drone,BOX,M.silver,`rotor support ${index}`,x+dx*0.21,0.192,z+dz*0.21,dx ? 0.42 : 0.045,0.045,dz ? 0.42 : 0.045);
    }
    const rotor=new THREE.Group(); rotor.name='HOVER rotor'; rotor.position.set(x,0.25,z); drone.add(rotor); rotors.push(rotor);
    mesh(rotor,BOX,M.slate,'rotor blade',0,0,0,0.72,0.025,0.09);
    mesh(rotor,BOX,M.slate,'rotor blade',0,0,0,0.09,0.025,0.72);
    mesh(rotor,CYLINDER,M.orange,'rotor hub',0,0.015,0,0.1,0.08,0.1);
  }
  let running=false,time=0; group.visible=false;
  return {
    group,
    hint(position) { return nearHoverControl(position) ? '无人机演示台 · 按 E 启停示意（模拟）' : ''; },
    interact() { running=!running; return {message:`无人机演示已${running?'启动':'暂停'}（模拟）`}; },
    update(delta,visible) {
      group.visible=visible;
      if (!visible || !running) return;
      time+=delta; drone.position.y=1.7+0.7*(1-Math.cos(time*0.7));
      rotors.forEach((rotor,index) => { rotor.rotation.y+=(index%2 ? -1 : 1)*delta*9; });
    },
  };
}
