import * as THREE from 'three';

export const NORTHLINE_OFFICE = { x: 247.5, z: 787.5, entranceX: 247.5, entranceZ: 797.75 };
export const NORTHLINE_NAVIGATION_AREAS = [
  { minX: 229, maxX: 249, minZ: 796, maxZ: 824 },
  { minX: 246, maxX: 262, minZ: 799, maxZ: 801 },
  { minX: 259, maxX: 262, minZ: 769, maxZ: 801 },
  { minX: 259, maxX: 339, minZ: 769, maxZ: 772 },
];
export const NORTHLINE_NAVIGATION_ROUTES = [[
  { x: 247.5, z: 797.75, height: 0 }, { x: 247.5, z: 800, height: 0 },
  { x: 230.5, z: 800, height: 0 }, { x: 230.5, z: 818.5, height: 0 },
  { x: 247.5, z: 818.5, height: 0 }, { x: 247.5, z: 822.25, height: 0 },
], [
  { x: 247.5, z: 800, height: 0 }, { x: 259.7, z: 800, height: 0 },
  { x: 259.7, z: 770.5, height: 0 }, { x: 337.5, z: 770.5, height: 0 },
]];

const slab = { x: 0, z: 0, w: 18.6, d: 18.4, minY: 4.85, maxY: 5.1 };
const mainTower = { x: -2.6, z: 0.6, w: 8.4, d: 13.8, minY: 5.1, maxY: 26.1 };
const sideTower = { x: 3.3, z: 0.6, w: 5.8, d: 11.6, minY: 5.1, maxY: 20.1 };
const mainCrown = { x: -2.6, z: 0.6, w: 8.6, d: 14, minY: 26.1, maxY: 26.35 };
const sideCrown = { x: 3.3, z: 0.6, w: 6, d: 11.8, minY: 20.1, maxY: 20.35 };
const canopy = { x: 0, z: -9.75, w: 7.4, d: 1.7, minY: 3.4, maxY: 3.62 };
const roofs = [slab, mainTower, sideTower, mainCrown, sideCrown, canopy];
const toWorld = ({ x, z, w, d, minY, maxY }) => ({ minX: NORTHLINE_OFFICE.x - x - w / 2, maxX: NORTHLINE_OFFICE.x - x + w / 2, minZ: NORTHLINE_OFFICE.z - z - d / 2, maxZ: NORTHLINE_OFFICE.z - z + d / 2, minY, maxY });
export const NORTHLINE_ROOFS = roofs.map(toWorld);
export const NORTHLINE_VOLUMES = NORTHLINE_ROOFS;
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const mats = {
  stone: new THREE.MeshStandardMaterial({ color: 0xd8ded7, roughness: 0.8 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xb9c9c5, roughness: 0.8 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x213a43, metalness: 0.55, roughness: 0.42 }),
  tower: new THREE.MeshStandardMaterial({ color: 0x345f6a, metalness: 0.5, roughness: 0.32 }),
  window: new THREE.MeshStandardMaterial({ color: 0x8bb0b2, metalness: 0.4, roughness: 0.28 }),
  bronze: new THREE.MeshStandardMaterial({ color: 0xb5936d, metalness: 0.55, roughness: 0.4 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x9c7d62, roughness: 0.75 }),
  white: new THREE.MeshStandardMaterial({ color: 0xeceee6, roughness: 0.75 }),
  teal: new THREE.MeshStandardMaterial({ color: 0x4e8585, roughness: 0.7 }),
  foliage: new THREE.MeshStandardMaterial({ color: 0x547e63, roughness: 0.8 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xc4e3dd, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false, roughness: 0.2 }),
};

function label(title, sub, width, height) {
  const canvas = document.createElement('canvas'); canvas.width = Math.ceil(width / height * 160); canvas.height = 160;
  const ctx = canvas.getContext('2d'); if (!ctx) throw new Error(`办公中心无法创建标识：${title}`);
  ctx.fillStyle = '#243e45'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.textAlign = 'center';
  ctx.fillStyle = '#f1f7ee'; ctx.font = 'bold 48px sans-serif'; ctx.fillText(title, canvas.width / 2, 65);
  ctx.fillStyle = '#bdd9cb'; ctx.font = '22px sans-serif'; ctx.fillText(sub, canvas.width / 2, 122);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture })); sign.rotation.y = Math.PI; return sign;
}

export function createNorthlineOffice() {
  const group = new THREE.Group(), colliders = [], layerColliders = [], batches = new Map(), anchor = new THREE.Object3D();
  group.name = 'NORTHLINE coastal office';
  const lamp = new THREE.MeshStandardMaterial({ color: 0xe6fff4, emissive: 0xa1dcca, emissiveIntensity: 0.3 });
  function part(shape, material, x, y, z, w, h, d) {
    if (!batches.has(shape)) batches.set(shape, new Map());
    const byMaterial = batches.get(shape); if (!byMaterial.has(material)) byMaterial.set(material, []);
    anchor.position.set(x, y, z); anchor.rotation.set(0, 0, 0); anchor.scale.set(w, h, d); anchor.updateMatrix(); byMaterial.get(material).push(anchor.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d) => part(BOX, material, x, y, z, w, h, d);
  const cylinder = (material, x, y, z, w, h, d) => part(CYLINDER, material, x, y, z, w, h, d);
  function solid(x, z, w, d, top) { colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, kind: 'building', cameraMaxY: top, flightMaxY: top, walkMaxY: top }); }
  function layer({ x, z, w, d, minY, maxY }) { layerColliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind: 'building' }); }
  function block(material, x, y, z, w, h, d) { box(material, x, y, z, w, h, d); solid(x, z, w, d, y + h / 2); }

  box(mats.floor, 0, -0.03, 0, 18.6, 0.06, 18.4);
  for (const x of [-8, -4, 0, 4, 8]) box(mats.stone, x, 0.006, 0, 0.02, 0.01, 18);
  for (const z of [-8, -4, 0, 4, 8]) box(mats.stone, 0, 0.008, z, 18, 0.01, 0.02);
  for (const roof of roofs) { box(roof === mainTower || roof === sideTower ? mats.tower : roof === slab ? mats.stone : mats.frame, roof.x, (roof.minY + roof.maxY) / 2, roof.z, roof.w, roof.maxY - roof.minY, roof.d); layer(roof); }
  for (const y of [7.1, 10.2, 13.3, 16.4, 19.5, 22.6, 25.2]) {
    for (const x of [-5.4, -2.6, 0.2]) {
      box(mats.window, x, y, -6.335, 2.42, 2.2, 0.06); box(mats.window, x, y, 7.535, 2.42, 2.2, 0.06);
    }
    for (const z of [-4.7, -2.05, 0.6, 3.25, 5.9]) box(mats.window, -6.835, y, z, 0.06, 2.2, 2.25);
  }
  for (const y of [7.1, 10.2, 13.3, 16.4, 19.2]) for (const x of [1.8, 4.4]) {
    box(mats.window, x, y, -5.235, 2.25, 2.1, 0.06); box(mats.window, x, y, 6.435, 2.25, 2.1, 0.06);
  }
  for (const y of [7.1, 10.2, 13.3, 16.4, 19.2]) for (const z of [-3.8, -1.6, 0.6, 2.8, 5]) box(mats.window, 6.235, y, z, 0.06, 2.1, 1.9);
  for (const z of [-6.335, 7.535]) layer({ x: -2.6, z, w: 8.1, d: 0.06, minY: 6, maxY: 26.3 });
  layer({ x: -6.835, z: 0.6, w: 0.06, d: 13, minY: 6, maxY: 26.3 });
  for (const z of [-5.235, 6.435]) layer({ x: 3.1, z, w: 5, d: 0.06, minY: 6.05, maxY: 20.25 });
  layer({ x: 6.235, z: 0.6, w: 0.06, d: 10.7, minY: 6.05, maxY: 20.25 });
  for (const x of [-6.4, -3.9, -1.4, 1.1]) {
    box(mats.bronze, x, 15.6, -6.32, 0.12, 21, 0.2);
    layer({ x, z: -6.32, w: 0.12, d: 0.2, minY: 5.1, maxY: 26.1 });
  }
  for (const x of [-9.05, 9.05]) {
    box(mats.glass, x, 2.45, 0, 0.08, 4.5, 18.1); solid(x, 0, 0.26, 18.2, 4.9);
    for (const z of [-9, -6, -3, 0, 3, 6, 9]) box(mats.frame, x, 2.45, z, 0.18, 4.9, 0.12);
  }
  block(mats.stone, 0, 2.4, 9.05, 18.1, 4.8, 0.2);
  for (const x of [-5.55, 5.55]) {
    box(mats.glass, x, 2.45, -9.05, 6.9, 4.4, 0.08); solid(x, -9.05, 7, 0.26, 4.9);
    for (const dx of [-3.45, -1.72, 0, 1.72, 3.45]) box(mats.frame, x + dx, 2.45, -9.08, 0.1, 4.9, 0.14);
  }
  box(mats.frame, 0, 4.2, -9.08, 4.1, 1.4, 0.2); layer({ x: 0, z: -9.08, w: 4.1, d: 0.2, minY: 3.5, maxY: 4.9 });
  for (const x of [-3.45, 3.45]) block(mats.frame, x, 1.7, -10.25, 0.14, 3.4, 0.14);
  box(mats.frame, 0, 4.45, -9.15, 8.2, 0.65, 0.12); layer({ x: 0, z: -9.15, w: 8.2, d: 0.13, minY: 4.125, maxY: 4.775 });
  const sign = label('NORTHLINE / 滨海办公', 'COASTAL OFFICE LOBBY', 8.2, 0.65); sign.name = 'northline entrance sign'; sign.position.set(0, 4.45, -9.215); group.add(sign);

  block(mats.frame, -5.7, 0.55, -4.3, 3.6, 1.1, 1.25);
  box(mats.wood, -5.7, 1.13, -4.3, 3.8, 0.06, 1.4); solid(-5.7, -4.3, 3.8, 1.4, 1.16);
  box(mats.frame, -5.7, 1.36, -4.3, 0.8, 0.4, 0.12); layer({ x: -5.7, z: -4.3, w: 0.8, d: 0.12, minY: 1.16, maxY: 1.56 });
  for (const x of [5.2, 6.8]) {
    box(mats.teal, x, 0.47, -4.3, 1.35, 0.16, 1.1);
    box(mats.teal, x, 0.95, -3.82, 1.35, 0.8, 0.14);
    for (const dx of [-0.55, 0.55]) box(mats.frame, x + dx, 0.195, -4.3, 0.1, 0.39, 0.9);
    solid(x, -4.15, 1.35, 1.4, 1.35);
  }
  block(mats.wood, 0, 0.42, 4.7, 4.6, 0.84, 2.2);
  box(mats.white, 0, 0.87, 4.7, 4.8, 0.06, 2.4); solid(0, 4.7, 4.8, 2.4, 0.9);
  box(mats.foliage, 0, 0.906, 4.7, 4.55, 0.012, 2.15);
  box(mats.frame, 0, 0.916, 3.86, 4.4, 0.008, 0.25);
  for (const x of [-1.8, -0.9, 0, 0.9, 1.8]) box(mats.white, x, 0.922, 3.86, 0.3, 0.004, 0.018);
  layer({ x: 0, z: 4.7, w: 4.55, d: 2.15, minY: 0.9, maxY: 0.924 });
  for (const [x, z, w, d, h] of [[-1.4,4.45,0.65,0.6,0.8],[-0.4,4.9,0.5,0.5,1.25],[0.55,4.4,0.8,0.65,0.55],[1.5,4.9,0.55,0.5,1]]) {
    box(mats.tower, x, 0.9 + h / 2, z, w, h, d);
    layer({ x, z, w: w + 0.03, d: d + 0.03, minY: 0.9, maxY: 0.9 + h });
    for (let row = 0; row < Math.floor((h - 0.1) / 0.2); row += 1) for (const dx of [-0.18, 0, 0.18]) {
      box(mats.window, x + dx * (w / 0.65), 1.02 + row * 0.2, z - d / 2 - 0.007, 0.12 * (w / 0.65), 0.11, 0.01);
    }
    box(mats.bronze, x, 0.9 + h + 0.035, z, w, 0.07, d);
    layer({ x, z, w, d, minY: 0.9 + h, maxY: 0.97 + h });
  }
  for (const [x, z] of [[-1.95, 5.55], [-0.95, 5.55], [0.95, 5.55], [1.95, 5.55]]) {
    cylinder(mats.wood, x, 0.967, z, 0.035, 0.11, 0.035);
    cylinder(mats.foliage, x, 1.095, z, 0.19, 0.15, 0.19);
    layer({ x, z, w: 0.19, d: 0.19, minY: 0.912, maxY: 1.17 });
  }
  block(mats.frame, -7.8, 1.1, 5.4, 1.7, 2.2, 0.7);
  for (const y of [0.35, 0.85, 1.35, 1.85]) box(mats.white, -7.8, y, 5.025, 1.5, 0.36, 0.05);
  solid(-7.8, 5.35, 1.7, 0.8, 2.2);
  for (const [x, z] of [[-7.6, 7.0], [7.7, 7.0]]) {
    cylinder(mats.wood, x, 0.27, z, 0.7, 0.54, 0.7); cylinder(mats.foliage, x, 0.95, z, 0.8, 0.82, 0.8); solid(x, z, 0.8, 0.8, 1.36);
  }
  for (const x of [-6, -2, 2, 6]) for (const z of [-5, 0, 5]) {
    box(lamp, x, 4.83, z, 1.3, 0.04, 0.12); layer({ x, z, w: 1.3, d: 0.12, minY: 4.81, maxY: 4.85 });
  }
  for (const [geometry, byMaterial] of batches) for (const [material, matrices] of byMaterial) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length); mesh.name = 'northline office detail'; matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix)); mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  }
  const light = new THREE.PointLight(0xd5fff0, 45, 22, 2); light.position.set(0, 4.2, 0); group.add(light);
  return { group, colliders, layerColliders, width: 18.8, depth: 21.2, height: 26.35,
    shelters: [slab, canopy].map(({ x, z, w, d, minY, maxY }) => ({ x, z, w, d, y: (minY + maxY) / 2, h: maxY - minY })),
    entrances: [{ axis: 'z', side: -1, offset: 9.05, width: 4.1 }], setNight(night) { lamp.emissiveIntensity = 0.3 + night * 0.95; } };
}
