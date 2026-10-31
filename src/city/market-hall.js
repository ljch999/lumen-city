import * as THREE from 'three';

export const MARKET_HALL = { x: 202.5, z: 787.5, entranceX: 202.5, entranceZ: 797.75 };
export const MARKET_HALL_NAVIGATION_AREAS = [{ minX: 184, maxX: 204, minZ: 796, maxZ: 824 }];
export const MARKET_HALL_NAVIGATION_ROUTES = [[
  { x: 202.5, z: 797.75, height: 0 }, { x: 202.5, z: 800, height: 0 },
  { x: 185.5, z: 800, height: 0 }, { x: 185.5, z: 818.5, height: 0 },
  { x: 202.5, z: 818.5, height: 0 }, { x: 202.5, z: 822.25, height: 0 },
]];
const roofs = [
  { x: -6.65, z: 0, w: 10.7, d: 18.6, minY: 4.6, maxY: 4.85 },
  { x: 6.65, z: 0, w: 10.7, d: 18.6, minY: 4.6, maxY: 4.85 },
  { x: 0, z: 0, w: 2.8, d: 18.6, minY: 5.45, maxY: 5.65 },
  { x: 0, z: -9.7, w: 8, d: 1.5, minY: 3.5, maxY: 3.7 },
];
const toWorld = ({ x, z, w, d, minY, maxY }) => ({ minX: MARKET_HALL.x - x - w / 2, maxX: MARKET_HALL.x - x + w / 2, minZ: MARKET_HALL.z - z - d / 2, maxZ: MARKET_HALL.z - z + d / 2, minY, maxY });
export const MARKET_HALL_ROOFS = roofs.map(toWorld);
export const MARKET_HALL_VOLUMES = MARKET_HALL_ROOFS;
const geometry = new THREE.BoxGeometry(1, 1, 1);
const cylinder = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const sphere = new THREE.SphereGeometry(0.5, 12, 8);
const mats = {
  stone: new THREE.MeshStandardMaterial({ color: 0xe8e1d4, roughness: 0.84 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xb6c3ba, roughness: 0.85 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x273e3e, metalness: 0.35, roughness: 0.5 }),
  copper: new THREE.MeshStandardMaterial({ color: 0xb7764f, metalness: 0.38, roughness: 0.5 }),
  wood: new THREE.MeshStandardMaterial({ color: 0xa77d55, roughness: 0.75 }),
  teal: new THREE.MeshStandardMaterial({ color: 0x42877f, roughness: 0.6 }),
  cream: new THREE.MeshStandardMaterial({ color: 0xf1dbba, roughness: 0.72 }),
  green: new THREE.MeshStandardMaterial({ color: 0x59855f, roughness: 0.8 }),
  bloom: new THREE.MeshStandardMaterial({ color: 0xe99387, roughness: 0.7 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xc3e6dd, transparent: true, opacity: 0.23, side: THREE.DoubleSide, depthWrite: false, roughness: 0.2 }),
};
function label(title, sub, width, height) {
  const canvas = document.createElement('canvas'); canvas.width = Math.ceil(width / height * 160); canvas.height = 160;
  const ctx = canvas.getContext('2d'); if (!ctx) throw new Error(`社区商廊无法创建标识：${title}`);
  ctx.fillStyle = '#273e3e'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.textAlign = 'center';
  ctx.fillStyle = '#fff1db'; ctx.font = 'bold 52px sans-serif'; ctx.fillText(title, canvas.width / 2, 66);
  ctx.fillStyle = '#bde3d1'; ctx.font = '23px sans-serif'; ctx.fillText(sub, canvas.width / 2, 122);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
  mesh.rotation.y = Math.PI; return mesh;
}
export function createMarketHall() {
  const group = new THREE.Group(), colliders = [], layerColliders = [], batches = new Map(), anchor = new THREE.Object3D();
  group.name = 'COMMONS community market hall';
  const lamp = new THREE.MeshStandardMaterial({ color: 0xfff0cf, emissive: 0xf0bc7b, emissiveIntensity: 0.2 });
  function part(shape, material, x, y, z, w, h, d) {
    if (!batches.has(shape)) batches.set(shape, new Map());
    const byMaterial=batches.get(shape); if (!byMaterial.has(material)) byMaterial.set(material, []);
    anchor.position.set(x,y,z); anchor.rotation.set(0,0,0); anchor.scale.set(w,h,d); anchor.updateMatrix(); byMaterial.get(material).push(anchor.matrix.clone());
  }
  const box=(material,name,x,y,z,w,h,d)=>part(geometry,material,x,y,z,w,h,d);
  function solid(x,z,w,d,top) { colliders.push({ minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,kind:'building',cameraMaxY:top,flightMaxY:top,walkMaxY:top }); }
  function layer(x,z,w,d,minY,maxY) { layerColliders.push({ minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,minY,maxY,cameraMinY:minY,cameraMaxY:maxY,flightMaxY:maxY,kind:'building' }); }
  function block(material,name,x,y,z,w,h,d) { box(material,name,x,y,z,w,h,d); solid(x,z,w,d,y+h/2); }
  box(mats.floor,'paved floor',0,-0.03,0,23.4,0.06,18.2);
  for (const x of [-8,-4,0,4,8]) box(mats.stone,'floor joint',x,0.006,0,0.025,0.01,17.8);
  for (const z of [-6,-2,2,6]) box(mats.stone,'floor joint',0,0.008,z,23,0.01,0.025);
  for (const roof of roofs) { box(mats.stone,'roof',roof.x,(roof.minY+roof.maxY)/2,roof.z,roof.w,roof.maxY-roof.minY,roof.d); layer(roof.x,roof.z,roof.w,roof.d,roof.minY,roof.maxY); }
  for (const x of [-1.32,1.32]) { box(mats.glass,'clerestory',x,5.15,0,0.07,0.65,18.2); layer(x,0,0.1,18.2,4.825,5.475); }
  for (const z of [-8,-4,0,4,8]) { box(mats.dark,'roof crossbeam',0,4.68,z,23.3,0.18,0.16); layer(0,z,23.3,0.16,4.59,4.77); }
  for (const x of [-11.55,11.55]) {
    box(mats.glass,'side glazing',x,2.45,0,0.08,4.3,18); solid(x,0,0.18,18.2,4.6);
    for (const z of [-9,-6,-3,0,3,6,9]) box(mats.dark,'side mullion',x,2.3,z,0.16,4.6,0.12);
  }
  block(mats.stone,'back wall',0,2.3,9.05,23,4.6,0.2);
  for (const x of [-7,7]) {
    box(mats.glass,'front glass',x,2.3,-9.05,9.5,4.4,0.08); solid(x,-9.05,9.6,0.2,4.6);
    for (const dx of [-4.7,-2.35,0,2.35,4.7]) box(mats.dark,'front mullion',x+dx,2.3,-9.05,0.12,4.6,0.16);
  }
  box(mats.dark,'entrance beam',0,4.15,-9.05,4.4,0.9,0.2); layer(0,-9.05,4.4,0.2,3.7,4.6);
  for (const x of [-3.7,3.7]) block(mats.dark,'canopy post',x,1.75,-10.2,0.16,3.5,0.16);
  const sign=label('COMMONS / 滨海商廊','NEIGHBORHOOD MARKET  ·  DISPLAY',8,0.65); sign.name='market entrance sign'; sign.position.set(0,4.15,-9.17); group.add(sign); layer(0,-9.17,8,0.02,3.825,4.475);
  // Distinct north and south-facing stall counters leave a wide central passage.
  for (const side of [-1,1]) {
    block(side<0?mats.teal:mats.copper,'stall cabinet',side*7,0.55,2.4,6.2,1.1,1.15);
    box(mats.cream,'counter top',side*7,1.13,2.4,6.4,0.08,1.35); solid(side*7,2.4,6.4,1.35,1.17);
    for (const x of [side*4.15,side*9.85]) block(mats.dark,'stall post',x,2.1,3.1,0.12,4.2,0.12);
    box(side<0?mats.teal:mats.copper,'stall fascia',side*7,3.65,3.1,6.2,0.48,0.18); layer(side*7,3.1,6.2,0.18,3.41,3.89);
    const board=label(side<0?'FLOWER / 花艺':'BAKERY / 面包','STATIC DISPLAY',5.4,0.38); board.position.set(side*7,3.65,3.0); group.add(board); layer(side*7,3.0,5.4,0.02,3.46,3.84);
    block(mats.wood,'back display shelf',side*7,1.25,7.9,6,2.5,0.7);
    for (const y of [0.5,1.05,1.6,2.15]) for (let i=0;i<7;i+=1) {
      box(side<0?mats.green:mats.cream,'display goods',side*7-2.5+i*0.8,y+0.12,7.48,0.45,0.22,0.45);
    }
    solid(side*7,7.65,6,1.2,2.5);
    if (side < 0) {
      for (const x of [-9.1,-7.7,-6.3,-4.9]) {
        part(cylinder,mats.copper,x,1.3,2.35,0.38,0.26,0.38);
        for (const dx of [-0.1,0,0.1]) {
          part(cylinder,mats.green,x+dx,1.57,2.35,0.035,0.34,0.035);
          part(sphere,mats.bloom,x+dx,1.77,2.35,0.16,0.16,0.16);
        }
      }
    } else {
      for (const x of [4.9,6.3,7.7,9.1]) {
        box(mats.dark,'baking tray',x,1.2,2.35,0.9,0.06,0.65);
        for (const dx of [-0.2,0.2]) part(sphere,mats.cream,x+dx,1.34,2.35,0.31,0.22,0.48);
      }
    }
    layer(side*7,2.35,5.2,0.7,1.17,1.86);
  }
  for (const z of [-5,-1,3,7]) {
    box(lamp,'linear ceiling lamp',0,4.49,z,2,0.06,0.12); layer(0,z,2,0.12,4.46,4.52);
    for (const x of [-0.8,0.8]) {
      box(mats.dark,'lamp suspension',x,4.985,z,0.04,0.93,0.04); layer(x,z,0.04,0.04,4.52,5.45);
    }
  }
  for (const [shape, byMaterial] of batches) for (const [material,matrices] of byMaterial) {
    const mesh=new THREE.InstancedMesh(shape,material,matrices.length); mesh.name='market hall parts'; matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix)); mesh.instanceMatrix.needsUpdate=true; mesh.castShadow=!material.transparent; mesh.receiveShadow=true; group.add(mesh);
  }
  const light=new THREE.PointLight(0xffdeb5,38,24,2); light.position.set(0,4,0); group.add(light);
  return { group,colliders,layerColliders,width:24.2,depth:21.2,height:5.65,
    shelters:roofs.map(({x,z,w,d,minY,maxY})=>({x,z,w,d,y:(minY+maxY)/2,h:maxY-minY})),
    entrances:[{axis:'z',side:-1,offset:9.05,width:4.4}],setNight(night){lamp.emissiveIntensity=0.2+night*0.9;} };
}
