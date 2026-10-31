import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const ZENITH_PLANETARIUM = { x: 337.5, z: 697.5, entranceX: 337.5, entranceZ: 687.25 };
export const ZENITH_NAVIGATION_AREAS = [
  { minX: 336, maxX: 367.5, minZ: 682.5, maxZ: 688.5 },
  { minX: 364.5, maxX: 369, minZ: 639.5, maxZ: 684.5 },
  { minX: 365.5, maxX: 383.5, minZ: 639.5, maxZ: 643.5 },
];
export const ZENITH_NAVIGATION_ROUTES = [
  [{ x: 337.5, z: 683.5, height: 0 }, { x: 337.5, z: 687.25, height: 0 }],
  [{ x: 337.5, z: 683.5, height: 0 }, { x: 353.4, z: 683.5, height: 0 },
    { x: 360, z: 683.5, height: 0 }, { x: 365.5, z: 683.5, height: 0 },
    { x: 365.5, z: 675, height: 0 }, { x: 365.5, z: 665.4, height: 0 },
    { x: 368, z: 665.4, height: 0 }, { x: 368, z: 640.5, height: 0 },
    { x: 382.5, z: 640.5, height: 0 }, { x: 382.5, z: 642.25, height: 0 }],
];

const roof = { x: 0, z: 0, w: 18.8, d: 18.8, minY: 5.35, maxY: 5.68 };
const canopy = { x: 0, z: 9.75, w: 7.4, d: 1.5, minY: 3.55, maxY: 3.77 };
const lanternRoof = { x: 0, z: 4.5, w: 11.8, d: 8.8, minY: 7.9, maxY: 8.15 };
const beacon = { x: -6.5, z: 9.2, w: 3, d: 0.5, minY: 5.35, maxY: 9.65 };
const solar = [-6.8, 6.8].flatMap((x) => [-5.6, -2.8, 0, 2.8, 5.6].map((z) => ({ x, z, w: 2.2, d: 2.4, minY: 5.68, maxY: 5.77 })));
const worldBox = ({ x,z,w,d,minY,maxY }) => ({ minX: ZENITH_PLANETARIUM.x - x - w / 2, maxX: ZENITH_PLANETARIUM.x - x + w / 2,
  minZ: ZENITH_PLANETARIUM.z - z - d / 2, maxZ: ZENITH_PLANETARIUM.z - z + d / 2, minY, maxY });
export const ZENITH_ROOFS = [roof, canopy, lanternRoof].map(worldBox);
export const ZENITH_ROOF_DETAILS = [beacon,...solar].map(worldBox);

const BOX = new THREE.BoxGeometry(1,1,1), BALL = new THREE.SphereGeometry(0.5,16,12), CYLINDER = new THREE.CylinderGeometry(0.5,0.5,1,20);
const RING = new THREE.TorusGeometry(0.48,0.045,8,32), RING_WALL = RING.clone().rotateY(Math.PI/2);
const RING_HORIZONTAL = new THREE.TorusGeometry(0.48,0.045,8,32,Math.PI*5/3).rotateZ(Math.PI*2/3).rotateX(Math.PI/2);
const LENS = CYLINDER.clone().rotateX(Math.PI/2), PRISM = new THREE.CylinderGeometry(0.5,0.5,1,3).rotateZ(Math.PI/2);
const MOON = new THREE.SphereGeometry(0.5,48,32);
const lunarCraters = [[-1,0.28,0.2,0.31],[-1,-0.2,0.33,0.24],[-1,-0.4,-0.14,0.29],[-1,0.08,-0.36,0.22]]
  .map(([x,y,z,r]) => { const length = Math.hypot(x,y,z); return [x/length,y/length,z/length,r*r]; });
const lunarSurface = MOON.getAttribute('position'), lunarColors = [];
for (let i=0;i<lunarSurface.count;i+=1) {
  const x=lunarSurface.getX(i), y=lunarSurface.getY(i), z=lunarSurface.getZ(i), length=Math.hypot(x,y,z);
  const nx=x/length, ny=y/length, nz=z/length;
  let depth=0;
  for (const [cx,cy,cz,r2] of lunarCraters) {
    const distance=(nx-cx)**2+(ny-cy)**2+(nz-cz)**2;
    if (distance<r2) depth=Math.max(depth,0.12*(1-distance/r2)**2);
  }
  lunarSurface.setXYZ(i,x*(1-depth),y*(1-depth),z*(1-depth));
  const shade=1-depth*2; lunarColors.push(shade,shade,shade);
}
MOON.setAttribute('color',new THREE.Float32BufferAttribute(lunarColors,3));
MOON.computeVertexNormals();
const M = {
  floor: new THREE.MeshStandardMaterial({ color: 0xc8d3d3, roughness: 0.85 }),
  shell: new THREE.MeshStandardMaterial({ color: 0xe6edf0, roughness: 0.73 }),
  navy: new THREE.MeshStandardMaterial({ color: 0x1d344a, metalness: 0.23, roughness: 0.62 }),
  blue: new THREE.MeshStandardMaterial({ color: 0x275b7b, metalness: 0.2, roughness: 0.5 }),
  facade: new THREE.MeshStandardMaterial({ color: 0x315675, metalness: 0.28, roughness: 0.58, emissive: 0x0b1524, emissiveIntensity: 0.22 }),
  silver: new THREE.MeshStandardMaterial({ color: 0xa5bdc5, metalness: 0.62, roughness: 0.34 }),
  wood: new THREE.MeshStandardMaterial({ color: 0xb8916a, roughness: 0.75 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xc5e7ed, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide, roughness: 0.18 }),
  sky: new THREE.MeshStandardMaterial({ color: 0x141e3e, roughness: 0.75 }),
  light: new THREE.MeshStandardMaterial({ color: 0xe2f6ff, emissive: 0x8cd5fa, emissiveIntensity: 0.55 }),
  solar: new THREE.MeshStandardMaterial({ color: 0x304f71, metalness: 0.42, roughness: 0.3 }),
  amber: new THREE.MeshStandardMaterial({ color: 0xe6b96a, roughness: 0.65 }),
  coral: new THREE.MeshStandardMaterial({ color: 0xda8d78, roughness: 0.65 }),
  cyan: new THREE.MeshStandardMaterial({ color: 0x69c5d6, roughness: 0.5 }),
};
const lunarMaterials = [0xd9dddd,0xadb7ba,0x808e95].map((color) => new THREE.MeshStandardMaterial({color,roughness:0.94,vertexColors:true}));

function sign(title, detail, width, height) {
  const canvas = document.createElement('canvas'); canvas.height = 160; canvas.width = Math.ceil(160 * width / height);
  const context = canvas.getContext('2d'); if (!context) throw new Error(`星空馆无法创建标识：${title}`);
  context.fillStyle = '#203c59'; context.fillRect(0, 0, canvas.width, canvas.height);
  context.textAlign = 'center'; context.fillStyle = '#eef9ff'; context.font = 'bold 59px sans-serif'; context.fillText(title, canvas.width / 2, 76);
  context.fillStyle = '#b1d9ed'; context.font = '23px sans-serif'; context.fillText(detail, canvas.width / 2, 125);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width,height), new THREE.MeshBasicMaterial({ map: texture }));
}

export function createZenithPlanetarium() {
  const group = new THREE.Group(), colliders = [], layerColliders = [], batches = new Map(), anchor = new THREE.Object3D();
  group.name = 'ZENITH public planetarium';
  const evening = M.light.clone();
  function part(geometry, material, x,y,z,w,h,d) {
    if (!batches.has(geometry)) batches.set(geometry,new Map());
    const materials = batches.get(geometry); if (!materials.has(material)) materials.set(material,[]);
    anchor.position.set(x,y,z); anchor.scale.set(w,h,d); anchor.updateMatrix(); materials.get(material).push(anchor.matrix.clone());
  }
  const box = (material,x,y,z,w,h,d) => part(BOX,material,x,y,z,w,h,d);
  function named(name,geometry,material,x,y,z,w,h,d) {
    const mesh=new THREE.Mesh(geometry,material); mesh.name=name; mesh.position.set(x,y,z); mesh.scale.set(w,h,d);
    mesh.castShadow=!material.transparent; mesh.receiveShadow=true; group.add(mesh);
  }
  function solid(x,z,w,d,top) {
    colliders.push({ minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,kind:'building',cameraMaxY:top,flightMaxY:top,walkMaxY:top });
  }
  function layer({ x,z,w,d,minY,maxY }) {
    layerColliders.push({ minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,minY,maxY,cameraMinY:minY,cameraMaxY:maxY,flightMaxY:maxY,kind:'building' });
  }
  function label(title,detail,x,y,z,w,h,angle=0) {
    const face = sign(title,detail,w,h); face.position.set(x,y,z); face.rotation.y=angle; group.add(face);
  }
  box(M.floor,0,-0.025,0,20,0.05,20);
  for (const x of [-8,-4,0,4,8]) box(M.silver,x,0.008,0,0.015,0.01,18.3);
  for (const z of [-8,-4,0,4,8]) box(M.silver,0,0.009,z,18.3,0.01,0.015);
  for (const x of [-5.9,5.9]) {
    box(M.shell,x,0.3,9.2,6.6,0.6,0.24); box(M.glass,x,2.15,9.2,6.45,3.1,0.1);
    for (const dx of [-3.25,0,3.25]) box(M.navy,x+dx,2.3,9.2,0.1,4.6,0.2);
    solid(x,9.2,6.6,0.3,4.6);
  }
  for (const x of [-2.6,2.6]) {
    box(M.navy,x,1.9,9.2,0.12,3.8,0.2); layer({ x,z:9.2,w:0.12,d:0.2,minY:0,maxY:3.8 });
  }
  box(M.navy,0,4.05,9.2,18.4,0.6,0.24);
  box(M.blue,0,4.95,9.2,18.4,1.2,0.24);
  label('ZENITH / 滨海星空馆','PUBLIC PLANETARIUM  ·  SIMULATED SKY',0,4.95,9.34,16.6,0.86);
  layer({ x:0,z:9.23,w:18.4,d:0.28,minY:3.75,maxY:5.55 });
  box(M.navy,0,3.66,9.75,7.4,0.22,1.5); box(evening,0,3.535,9.75,6.6,0.025,1.2);
  layer({ x:0,z:9.75,w:6.6,d:1.2,minY:3.5225,maxY:3.5475 });
  for (const side of [-1,1]) {
    box(M.shell,side*9.2,0.35,0,0.24,0.7,18.4);
    box(M.glass,side*9.2,2.1,0,0.1,2.8,18.2);
    box(M.shell,side*9.2,4.25,0,0.24,2.2,18.4);
    for (const z of [-8,-4,0,4,8]) box(M.navy,side*9.2,2.25,z,0.2,3.8,0.1);
    solid(side*9.2,0,0.3,18.4,5.35);
  }
  box(M.shell,0,2.675,-9.2,18.4,5.35,0.24); solid(0,-9.2,18.4,0.3,5.35);
  // The facade and orbit relief are covered by a separate shallow wall collision.
  named('ZENITH rear facade frame',BOX,M.blue,0,2.72,-9.36,17.2,4.62,0.08);
  named('ZENITH rear facade panel',BOX,M.facade,0,2.72,-9.41,16.9,4.32,0.02);
  solid(0,-9.42,17.2,0.2,5.03);
  for (const x of [-8.42,8.42]) box(M.silver,x,2.72,-9.43,0.06,4.3,0.02);
  for (const y of [0.6,4.84]) box(M.silver,0,y,-9.43,16.9,0.06,0.02);
  for (const x of [-7.9,7.9]) {
    box(M.blue,x,2.72,-9.43,0.42,3.9,0.02);
    for (const dx of [-0.12,0,0.12]) box(M.silver,x+dx,2.72,-9.445,0.025,3.6,0.01);
  }
  named('ZENITH rear facade orbit',RING,evening,-4.55,2.7,-9.49,2.95,2.95,0.22);
  named('ZENITH rear facade ellipse',RING,M.silver,-4.55,2.7,-9.445,3.85,1.35,0.22);
  named('ZENITH rear facade planet',BALL,M.cyan,-4.55,2.7,-9.49,0.65,0.65,0.025);
  for (const [x,y,size] of [[-6.05,2.7,0.14],[-3.16,3.16,0.12],[-4.15,1.37,0.1]]) {
    part(BALL,evening,x,y,-9.5,size,size,0.02);
  }
  label('ZENITH / 滨海星空馆','PUBLIC PLANETARIUM  ·  SKY & LIGHT',2.2,3.35,-9.45,8.8,1.05,Math.PI);
  label('星座 · 行星 · 光谱','CONSTELLATIONS  ·  PLANETS  ·  LIGHT',2.2,2.12,-9.45,7.8,0.64,Math.PI);
  const constellation = [[-1.3,1.35],[-0.4,1.68],[0.5,1.44],[1.4,1.78],[2.5,1.48],[3.65,1.7],[4.9,1.38],[6,1.67]];
  for (const [x,y] of constellation) {
    part(BALL,evening,x,y,-9.47,0.075,0.075,0.015);
  }
  const skyLine=new THREE.BufferGeometry().setFromPoints(constellation.map(([x,y]) => new THREE.Vector3(x,y,-9.45)));
  group.add(new THREE.Line(skyLine,new THREE.LineBasicMaterial({color:0x73bce8})));
  for (const [x,y] of [[-7.2,1.3],[-6.7,3.8],[-6,4.35],[-3.1,4.2],[-2.3,3.7],[-1.9,1.1],[0.2,4.4],[1.9,4.18],[3.5,4.35],[5.6,4.25],[6.7,1.1]]) {
    part(BALL,M.silver,x,y,-9.435,0.045,0.045,0.01);
  }
  box(evening,0,4.94,-9.435,16.3,0.045,0.01);
  box(M.navy,0,5.515,0,18.8,0.33,18.8);
  for (const slab of [roof,canopy,lanternRoof,beacon,...solar]) layer(slab);
  box(M.navy,beacon.x,7.5,beacon.z,beacon.w,4.3,beacon.d);
  label('✦','ZENITH / SKY',beacon.x,7.55,9.46,2.5,2.3);
  layer({x:beacon.x,z:9.46,w:2.5,d:0.02,minY:6.4,maxY:8.7});
  // Glass lantern has separate walls so flight and camera can use its real opening.
  for (const x of [-5.75,5.75]) {
    box(M.glass,x,6.79,4.5,0.1,2.22,8.6); layer({x,z:4.5,w:0.1,d:8.6,minY:5.68,maxY:7.9});
  }
  for (const z of [0.2,8.8]) {
    box(M.glass,0,6.79,z,11.5,2.22,0.1); layer({x:0,z,w:11.5,d:0.1,minY:5.68,maxY:7.9});
  }
  for (const x of [-5.75,5.75]) for (const z of [0.2,8.8]) {
    box(M.silver,x,6.79,z,0.18,2.22,0.18); layer({x,z,w:0.18,d:0.18,minY:5.68,maxY:7.9});
  }
  box(M.navy,0,8.025,4.5,11.8,0.25,8.8);
  for (const panel of solar) box(M.solar,panel.x,5.725,panel.z,panel.w,0.09,panel.d);
  for (const x of [-4.6,-2.3,0,2.3,4.6]) box(evening,x,7.65,4.5,0.06,0.06,8.2);
  for (const x of [-4.6,-2.3,0,2.3,4.6]) layer({x,z:4.5,w:0.06,d:8.2,minY:7.62,maxY:7.68});

  // A rear-wall digital sky and a central projector leave the doorway and aisles open.
  box(M.sky,0,2.95,-9.03,11.5,3.8,0.1);
  layer({x:0,z:-9.03,w:11.5,d:0.1,minY:1.05,maxY:4.85});
  for (const x of [-5.8,5.8]) {
    box(M.silver,x,2.95,-8.95,0.12,3.9,0.12); layer({x,z:-8.95,w:0.12,d:0.12,minY:1,maxY:4.9});
  }
  for (const y of [1,4.9]) {
    box(M.silver,0,y,-8.95,11.7,0.12,0.12); layer({x:0,z:-8.95,w:11.7,d:0.12,minY:y-0.06,maxY:y+0.06});
  }
  label('数字星图 / DIGITAL SKY','ILLUSTRATIVE PATTERNS  ·  NOT LIVE DATA',0,0.72,-8.93,9.2,0.35);
  layer({x:0,z:-8.93,w:9.2,d:0.02,minY:0.545,maxY:0.895});
  solid(0,-2.4,2.6,2.4,1.1); box(M.navy,0,0.55,-2.4,2.6,1.1,2.4);
  box(M.silver,0,1.14,-2.4,2.7,0.08,2.5); layer({x:0,z:-2.4,w:2.7,d:2.5,minY:1.1,maxY:1.18});
  named('ZENITH projector base',BOX,M.blue,0,1.43,-2.4,1.25,0.5,1.25); layer({x:0,z:-2.4,w:1.25,d:1.25,minY:1.18,maxY:1.68});
  named('ZENITH projector control plate',BOX,M.sky,0,1.43,-1.755,0.86,0.31,0.045);
  layer({x:0,z:-1.755,w:0.86,d:0.09,minY:1.275,maxY:1.585});
  for (const x of [-0.29,-0.14,0.01,0.16,0.31]) part(LENS,x===0.31 ? M.amber : evening,x,1.44,-1.725,0.07,0.07,0.015);
  box(M.silver,0,1.34,-1.727,0.68,0.018,0.012);
  named('ZENITH projector mast',CYLINDER,M.silver,0,1.91,-2.4,0.16,0.46,0.16); layer({x:0,z:-2.4,w:0.16,d:0.16,minY:1.68,maxY:2.14});
  named('ZENITH projector globe',BALL,M.navy,0,2.26,-2.4,0.6,0.6,0.6); layer({x:0,z:-2.4,w:0.6,d:0.6,minY:1.96,maxY:2.56});
  for (const [x,y] of [[-0.19,0.12],[0.19,0.12],[-0.22,0],[0.22,0],[-0.17,-0.15],[0.17,-0.15],[0,0.23],[0,-0.23]]) {
    const z=-2.4+Math.sqrt(0.3**2-x*x-y*y);
    part(LENS,M.silver,x,2.26+y,z,0.09,0.09,0.025);
    part(LENS,evening,x,2.26+y,z+0.015,0.055,0.055,0.012);
  }
  named('ZENITH projector meridian',RING,M.silver,0,2.26,-2.4,1,1,1); layer({x:0,z:-2.4,w:1.05,d:0.09,minY:1.735,maxY:2.785});
  for (let i=0;i<12;i+=1) {
    const angle=i*Math.PI/6; part(BALL,M.amber,Math.cos(angle)*0.48,2.26+Math.sin(angle)*0.48,-2.4,0.045,0.045,0.045);
  }
  named('ZENITH projector equator',RING_HORIZONTAL,M.blue,0,2.26,-2.4,1,1,1); layer({x:0,z:-2.4,w:1.05,d:1.05,minY:2.215,maxY:2.305});
  for (const [index,x] of [-0.52,0.52].entries()) {
    named(`ZENITH projector bracket ${index+1}`,BOX,M.silver,x,2.02,-2.4,0.1,0.68,0.1);
    layer({x,z:-2.4,w:0.1,d:0.1,minY:1.68,maxY:2.36});
  }
  named('ZENITH projector lens',LENS,M.silver,0,2.26,-1.99,0.32,0.32,0.48); layer({x:0,z:-1.99,w:0.32,d:0.48,minY:2.1,maxY:2.42});
  named('ZENITH projector lens glass',LENS,evening,0,2.26,-1.72,0.32,0.32,0.06); layer({x:0,z:-1.72,w:0.32,d:0.06,minY:2.1,maxY:2.42});
  named('ZENITH projector iris',LENS,M.sky,0,2.26,-1.684,0.23,0.23,0.012);
  named('ZENITH projector iris glass',LENS,M.cyan,0,2.26,-1.675,0.10,0.10,0.008);
  layer({x:0,z:-1.68,w:0.23,d:0.025,minY:2.145,maxY:2.375});
  for (const z of [-4,0,4]) {
    box(M.wood,-6,0.48,z,3.1,0.16,0.95); box(M.navy,-6,0.95,z-0.42,3.1,0.9,0.1);
    for (const x of [-7,-6,-5]) box(M.blue,x,0.58,z,0.88,0.04,0.78);
    for (const x of [-7.25,-4.75]) box(M.silver,x,0.23,z,0.1,0.46,0.7);
    solid(-6,z,3.1,1.05,1.4);
  }
  for (const z of [-5.6,-2,1.6]) {
    box(M.navy,8.75,1.65,z,0.14,2.6,2.7);
    box(M.blue,8.65,1.65,z,0.08,2.3,2.45);
    solid(8.7,z,0.3,2.7,2.95);
  }
  for (const [z,title,detail] of [[-5.6,'月球 / MOON','MODEL  ·  STATIC'],[-2,'行星 / PLANETS','ORBIT MODEL  ·  STATIC'],[1.6,'色散 / PRISM','COLOUR  ·  SIMULATION']]) {
    label(title,detail,8.53,2.2,z,2.0,0.35,-Math.PI/2);
    layer({x:8.53,z,w:0.02,d:2,minY:2.025,maxY:2.375});
  }
  for (const [index,dz] of [-0.7,0,0.7].entries()) {
    const z=-5.6+dz;
    named(`ZENITH moon mount ${index+1}`,BOX,M.silver,8.58,1.4,z,0.14,0.06,0.06);
    named(`ZENITH moon model ${index+1}`,MOON,lunarMaterials[index],8.42,1.4,z,0.26,0.26,0.26);
    layer({x:8.42,z,w:0.26,d:0.26,minY:1.27,maxY:1.53});
    layer({x:8.58,z,w:0.14,d:0.06,minY:1.37,maxY:1.43});
  }
  for (const [index,dz] of [-0.7,0,0.7].entries()) {
    const z=-2+dz, size=[0.22,0.34,0.18][index];
    named(`ZENITH planet mount ${index+1}`,BOX,M.silver,8.58,1.4,z,0.14,0.06,0.06);
    named(`ZENITH planet model ${index+1}`,BALL,[M.coral,M.amber,M.cyan][index],8.42,1.4,z,size,size,size);
    layer({x:8.42,z,w:size,d:size,minY:1.4-size/2,maxY:1.4+size/2});
    layer({x:8.58,z,w:0.14,d:0.06,minY:1.37,maxY:1.43});
  }
  named('ZENITH planet orbit',RING_WALL,M.silver,8.42,1.4,-2,0.6,0.6,0.6);
  layer({x:8.42,z:-2,w:0.054,d:0.63,minY:1.085,maxY:1.715});
  named('ZENITH orbit mount',BOX,M.silver,8.54,1.4,-1.7,0.22,0.04,0.04);
  layer({x:8.54,z:-1.7,w:0.22,d:0.04,minY:1.38,maxY:1.42});
  named('ZENITH prism mount',BOX,M.silver,8.58,1.4,1.6,0.14,0.06,0.06);
  named('ZENITH prism model',PRISM,M.shell,8.42,1.4,1.6,0.36,0.55,0.36);
  layer({x:8.42,z:1.6,w:0.36,d:0.36,minY:1.125,maxY:1.675});
  layer({x:8.58,z:1.6,w:0.14,d:0.06,minY:1.37,maxY:1.43});
  for (const [index,dz] of [-0.8,-0.55,0.55,0.8].entries()) {
    named(`ZENITH spectrum bar ${index+1}`,BOX,[M.coral,M.amber,M.cyan,M.light][index],8.55,1.05,1.6+dz,0.12,0.28,0.18);
    layer({x:8.55,z:1.6+dz,w:0.12,d:0.18,minY:0.91,maxY:1.19});
  }
  label('星空与光 / SKY & LIGHT','THE NIGHT SKY AS AN ILLUSTRATION',8.5,3.5,-2,7.7,0.5,-Math.PI/2);
  layer({x:8.5,z:-2,w:0.02,d:7.7,minY:3.25,maxY:3.75});
  box(M.navy,5.6,0.5,4.1,2.0,1,1.4); solid(5.6,4.1,2,1.4,1.1);
  box(M.silver,5.6,1.05,4.1,2,0.1,1.4);
  box(M.silver,5.6,1.43,3.9,0.12,0.7,0.12); layer({x:5.6,z:3.9,w:0.12,d:0.12,minY:1.08,maxY:1.78});
  box(M.navy,5.6,1.8,3.9,1.1,0.52,0.18); layer({x:5.6,z:3.9175,w:1.1,d:0.215,minY:1.54,maxY:2.06});
  box(evening,5.6,1.8,4.01,0.9,0.35,0.03);
  label('星图切换 / SKY MODES','PRESS E  ·  SIMULATION',5.6,3.05,2.6,4.8,0.5);
  for (const x of [3.55,7.65]) {
    box(M.silver,x,4.15,2.6,0.06,1.7,0.06); layer({x,z:2.6,w:0.06,d:0.06,minY:3.3,maxY:5});
  }
  layer({x:5.6,z:2.6,w:4.8,d:0.04,minY:2.8,maxY:3.3});
  for (const x of [-6,-2,2,6]) for (const z of [-5.5,0,5.5]) {
    box(evening,x,5.22,z,1.8,0.04,0.12); layer({x,z,w:1.8,d:0.12,minY:5.2,maxY:5.24});
  }
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.34,0.43,32).rotateX(-Math.PI/2),M.light);
  marker.name = 'ZENITH mode marker'; marker.position.set(5.6,0.025,5.9); group.add(marker);
  for (const [geometry,materials] of batches) for (const [material,matrices] of materials) {
    const mesh = new THREE.InstancedMesh(geometry,material,matrices.length); mesh.name = 'ZENITH architectural detail';
    matrices.forEach((matrix,index) => mesh.setMatrixAt(index,matrix)); mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  }
  const light = new THREE.PointLight(0xc8eaff,75,23,2); light.position.set(0,4.8,0); group.add(light);
  return { group,colliders,layerColliders,width:20,depth:21,height:9.65,
    shelters:[roof,canopy,lanternRoof].map(({x,z,w,d,minY,maxY}) => ({x,z,w,d,y:(minY+maxY)/2,h:maxY-minY})),
    entrances:[{axis:'z',side:1,offset:9.2,width:5.2}],
    setNight(night) { evening.emissiveIntensity = 0.55 + night * 0.9; } };
}

export function nearZenithConsole(position) {
  const x=ZENITH_PLANETARIUM.x-position.x, z=ZENITH_PLANETARIUM.z-position.z;
  return Math.abs(position.y-PLAYER_EYE_HEIGHT)<0.7 && Math.hypot(x-5.6,z-5.9)<1.35;
}

export function createZenithActivity() {
  const group = new THREE.Group(); group.name = 'ZENITH simulated sky';
  group.position.set(ZENITH_PLANETARIUM.x,0,ZENITH_PLANETARIUM.z); group.rotation.y = Math.PI;
  const patterns = [
    [[-4,2],[-2.7,3.15],[-1.2,2.8],[0.1,4],[1.5,3.1],[3.3,3.5]],
    [[-4.2,3.3],[-2.8,2.2],[-1.3,3.5],[0,2.55],[1.6,3.85],[3.7,2.4]],
    [[-4,2.5],[-2.5,4],[-1.1,3.15],[0.8,3.6],[2.1,2.3],[4,3.2]],
  ];
  const stars = [], glowing = new THREE.MeshBasicMaterial({color:0xc5efff}), faint = new THREE.MeshBasicMaterial({color:0x668fb4});
  // shortcut: the illuminated diagram is a non-solid simulation, not a physical sky projection.
  for (const [index,points] of patterns.entries()) {
    const pattern = new THREE.Group(); pattern.name = `ZENITH sky pattern ${index+1}`;
    const background = new THREE.InstancedMesh(BALL,faint,52), pin = new THREE.Object3D();
    for (let i=0;i<52;i+=1) {
      const x=((i*97+31)%211)/210*10.4-5.2, y=((i*73+23)%197)/196*3.4+1.25;
      pin.position.set(x,y,-8.93); pin.scale.setScalar(i%5===0 ? 0.07 : 0.04); pin.updateMatrix(); background.setMatrixAt(i,pin.matrix);
    }
    background.instanceMatrix.needsUpdate=true; pattern.add(background);
    for (const [x,y] of points) {
      const star = new THREE.Mesh(BALL,glowing); star.position.set(x,y,-8.9); star.scale.setScalar(0.16); pattern.add(star);
    }
    const vertices = [];
    for (let i=1;i<points.length;i+=1) vertices.push(points[i-1][0],points[i-1][1],-8.91,points[i][0],points[i][1],-8.91);
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    pattern.add(new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color:0x73bce8})));
    pattern.visible=index===0; group.add(pattern); stars.push(pattern);
  }
  let mode=0; group.visible=false;
  return {
    group,
    hint(position) { return nearZenithConsole(position) ? '星图控制台 · 按 E 切换示意（模拟）' : ''; },
    interact() { mode=(mode+1)%stars.length; stars.forEach((star,index) => { star.visible=index===mode; });
      return {message:`星图示意 ${mode+1}（模拟）`}; },
    update(visible) { group.visible=visible; },
  };
}
