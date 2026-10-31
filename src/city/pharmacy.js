import * as THREE from 'three';

export const PHARMACY = { x: 112.5, z: 787.5, entranceX: 112.5, entranceZ: 797.75 };
export const PHARMACY_NAVIGATION_AREAS = [{ minX: 94, maxX: 114, minZ: 796, maxZ: 824 }];
export const PHARMACY_NAVIGATION_ROUTES = [[
  { x: 112.5, z: 797.75, height: 0 }, { x: 112.5, z: 800, height: 0 },
  { x: 95.5, z: 800, height: 0 }, { x: 95.5, z: 818.5, height: 0 },
  { x: 112.5, z: 818.5, height: 0 }, { x: 112.5, z: 822.25, height: 0 },
]];
const slab = { x: 0, z: 0, w: 18.4, d: 18.4, minY: 4.85, maxY: 5.1 };
const upper = { x: 0, z: 0.925, w: 15.6, d: 14.45, minY: 5.1, maxY: 10.4 };
const equipment = { x: 2, z: 2, w: 4.0, d: 3.0, minY: 10.4, maxY: 11.12 };
const canopy = { x: 0, z: -9.75, w: 7.2, d: 1.7, minY: 3.4, maxY: 3.62 };
const toWorld = ({ x, z, w, d, minY, maxY }) => ({ minX: PHARMACY.x - x - w / 2, maxX: PHARMACY.x - x + w / 2, minZ: PHARMACY.z - z - d / 2, maxZ: PHARMACY.z - z + d / 2, minY, maxY });
export const PHARMACY_ROOFS = [slab, upper, equipment, canopy].map(toWorld);
export const PHARMACY_VOLUMES = PHARMACY_ROOFS;
const BOX = new THREE.BoxGeometry(1, 1, 1), CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const mats = {
  stone: new THREE.MeshStandardMaterial({ color: 0xe4e9e3, roughness: 0.8 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xc8d5d0, roughness: 0.82 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x324c4b, metalness: 0.35, roughness: 0.45 }),
  green: new THREE.MeshStandardMaterial({ color: 0x4c8d7b, roughness: 0.55 }),
  window: new THREE.MeshStandardMaterial({ color: 0x497b74, metalness: 0.45, roughness: 0.33 }),
  cream: new THREE.MeshStandardMaterial({ color: 0xf5eee0, roughness: 0.7 }),
  orange: new THREE.MeshStandardMaterial({ color: 0xd6a16d, roughness: 0.7 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x30403e, roughness: 0.5 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xb8ddd4, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false, roughness: 0.2 }),
  light: new THREE.MeshStandardMaterial({ color: 0xe1fff2, emissive: 0x9addc2, emissiveIntensity: 0.3 }),
};
function label(title, sub, width, height) {
  const canvas = document.createElement('canvas'); canvas.width = Math.ceil(width / height * 160); canvas.height = 160;
  const ctx = canvas.getContext('2d'); if (!ctx) throw new Error(`社区药房无法创建标识：${title}`);
  ctx.fillStyle = '#285e50'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.textAlign = 'center';
  ctx.fillStyle = '#f6fff7'; ctx.font = 'bold 51px sans-serif'; ctx.fillText(title, canvas.width / 2, 65);
  ctx.fillStyle = '#bfe5d4'; ctx.font = '22px sans-serif'; ctx.fillText(sub, canvas.width / 2, 122);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture })); sign.rotation.y = Math.PI; return sign;
}
export function createPharmacy() {
  const group = new THREE.Group(), colliders = [], layerColliders = [], batches = new Map(), anchor = new THREE.Object3D();
  group.name = 'VITA community pharmacy';
  const light = mats.light.clone();
  function part(geometry, material, x, y, z, w, h, d) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const byMaterial = batches.get(geometry); if (!byMaterial.has(material)) byMaterial.set(material, []);
    anchor.position.set(x, y, z); anchor.rotation.set(0, 0, 0); anchor.scale.set(w, h, d); anchor.updateMatrix(); byMaterial.get(material).push(anchor.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d) => part(BOX, material, x, y, z, w, h, d);
  function solid(x, z, w, d, top) { colliders.push({ minX: x - w/2, maxX: x + w/2, minZ: z - d/2, maxZ: z + d/2, kind: 'building', cameraMaxY: top, flightMaxY: top, walkMaxY: top }); }
  function layer({ x, z, w, d, minY, maxY }) { layerColliders.push({ minX: x-w/2, maxX: x+w/2, minZ: z-d/2, maxZ: z+d/2, minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind: 'building' }); }
  function block(material, x, y, z, w, h, d) { box(material, x, y, z, w, h, d); solid(x, z, w, d, y+h/2); }
  box(mats.floor, 0, -0.03, 0, 18.4, 0.06, 18.4);
  for (const x of [-8, -4, 0, 4, 8]) box(mats.stone, x, 0.006, 0, 0.02, 0.01, 18);
  for (const z of [-8, -4, 0, 4, 8]) box(mats.stone, 0, 0.008, z, 18, 0.01, 0.02);
  box(mats.stone, 0, 4.975, 0, 18.4, 0.25, 18.4); layer(slab);
  box(mats.stone, 0, 7.75, 0.9, 15.2, 5.3, 14); layer(upper);
  for (const x of [-6, -3, 0, 3, 6]) {
    box(mats.window, x, 7.7, -6.14, 2.35, 3.8, 0.08); box(mats.green, x + 1.23, 7.7, -6.2, 0.1, 4.3, 0.18);
    box(mats.window, x, 7.7, 7.96, 2.35, 3.8, 0.08);
  }
  for (const x of [-7.66, 7.66]) for (const z of [-4, -1.5, 1, 3.5, 6]) box(mats.window, x, 7.7, z, 0.08, 3.8, 1.85);
  box(mats.frame, 2, 10.75, 2, 4, 0.7, 3); layer(equipment);
  for (const x of [0.7, 2, 3.3]) box(mats.stone, x, 11.11, 2, 0.9, 0.02, 2.4);
  for (const x of [-9.05, 9.05]) {
    box(mats.glass, x, 2.55, 0, 0.08, 4.5, 18.1); block(mats.frame, x, 2.45, 0, 0.18, 4.9, 0.18);
    for (const z of [-9, -6, -3, 3, 6, 9]) box(mats.frame, x, 2.45, z, 0.18, 4.9, 0.12);
    solid(x, 0, 0.26, 18.2, 4.9);
  }
  block(mats.stone, 0, 2.4, 9.05, 18.1, 4.8, 0.2);
  for (const x of [-5.55, 5.55]) {
    box(mats.glass, x, 2.45, -9.05, 6.9, 4.4, 0.08); solid(x, -9.05, 7, 0.26, 4.9);
    for (const dx of [-3.45, -1.72, 0, 1.72, 3.45]) box(mats.frame, x+dx, 2.45, -9.08, 0.1, 4.9, 0.14);
  }
  box(mats.frame, 0, 4.2, -9.08, 4.1, 1.4, 0.2); layer({ x:0, z:-9.08, w:4.1, d:0.2, minY:3.5, maxY:4.9 });
  box(mats.frame, 0, 3.51, -9.75, 7.2, 0.22, 1.7); layer(canopy);
  for (const x of [-3.35, 3.35]) block(mats.frame, x, 1.7, -10.25, 0.14, 3.4, 0.14);
  const fascia = label('VITA / 社区药房', 'HEALTH ESSENTIALS  ·  DISPLAY', 7.8, 0.65); fascia.name='VITA fascia'; fascia.position.set(0, 4.45, -9.21); group.add(fascia);
  layer({ x: 0, z: -9.21, w: 7.8, d: 0.02, minY: 4.125, maxY: 4.775 });
  for (const [x, z] of [[-4.2, -1.2], [4.2, -1.2], [-4.2, 4.8], [4.2, 4.8]]) {
    block(mats.frame, x, 0.12, z, 2.4, 0.24, 1.25);
    for (const y of [0.65, 1.12, 1.59]) {
      box(mats.cream, x, y, z, 2.4, 0.06, 1.25);
      for (let i=0; i<6; i+=1) for (const side of [-1, 1]) {
        const itemX = x - 0.9 + i*0.36, itemZ = z + side*0.28;
        box(i%3===0 ? mats.orange : i%3===1 ? mats.stone : mats.green, itemX, y+0.15, itemZ, 0.22, 0.25, 0.22);
      }
    }
    for (const dx of [-1.12, 1.12]) for (const dz of [-0.54, 0.54]) box(mats.frame, x+dx, 0.92, z+dz, 0.08, 1.84, 0.08);
    solid(x, z, 2.4, 1.25, 1.87);
  }
  block(mats.green, 0, 0.55, 6.7, 5.2, 1.1, 1.15); box(mats.cream, 0, 1.13, 6.7, 5.4, 0.08, 1.3); solid(0, 6.7, 5.4, 1.3, 1.17);
  box(mats.dark, -1.2, 1.32, 6.7, 0.65, 0.3, 0.12); box(mats.frame, -1.2, 1.18, 6.7, 0.12, 0.14, 0.12);
  layer({ x:-1.2, z:6.7, w:0.65, d:0.12, minY:1.17, maxY:1.47 });
  box(mats.stone, 6.6, 1.2, 7.8, 2.5, 2.4, 0.55); solid(6.6, 7.7, 2.5, 0.8, 2.4);
  for (const y of [0.45, 0.95, 1.45, 1.95]) for (let i=0;i<5;i+=1) part(CYLINDER, i%2 ? mats.cream : mats.green, 5.75+i*0.42, y, 7.45, 0.22, 0.27, 0.22);
  const interior = label('健康用品 / 日常护理', 'DISPLAY ONLY  ·  NO SALES', 6, 0.55); interior.name='VITA interior sign'; interior.position.set(0, 3.8, 8.92); group.add(interior);
  layer({ x:0, z:8.92, w:6, d:0.02, minY:3.525, maxY:4.075 });
  for (const x of [-6,-2,2,6]) for (const z of [-5,0,5]) {
    box(light, x, 4.83, z, 1.3, 0.04, 0.12);
    layer({ x, z, w:1.3, d:0.12, minY:4.81, maxY:4.85 });
  }
  for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length); mesh.name='VITA detail'; matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix)); mesh.instanceMatrix.needsUpdate=true; mesh.castShadow=!material.transparent; mesh.receiveShadow=true; group.add(mesh);
  }
  const lamp = new THREE.PointLight(0xd7fff0, 48, 22, 2); lamp.position.set(0, 4.2, 0); group.add(lamp);
  return { group, colliders, layerColliders, width:18.6, depth:21.2, height:11.12,
    shelters: [slab, canopy].map(({x,z,w,d,minY,maxY}) => ({x,z,w,d,y:(minY+maxY)/2,h:maxY-minY})),
    entrances: [{ axis:'z', side:-1, offset:9.05, width:4.1 }], setNight(night) { light.emissiveIntensity=0.3+night*0.95; } };
}
