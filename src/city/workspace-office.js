import * as THREE from 'three';

export const WORKSPACE_OFFICE = { x: 157.5, z: 787.5, entranceX: 157.5, entranceZ: 797.75 };
export const WORKSPACE_NAVIGATION_AREAS = [{ minX: 142, maxX: 159, minZ: 796, maxZ: 824 }];
export const WORKSPACE_NAVIGATION_ROUTES = [[
  { x: 157.5, z: 797.75, height: 0 }, { x: 157.5, z: 800, height: 0 },
  { x: 143.5, z: 800, height: 0 }, { x: 143.5, z: 818.5, height: 0 },
  { x: 157.5, z: 818.5, height: 0 }, { x: 157.5, z: 822.25, height: 0 },
]];
const slab = { x: 0, z: 0, w: 18.6, d: 18.4, minY: 4.85, maxY: 5.1 };
const tower = { x: -1, z: 0.42, w: 14.56, d: 14.08, minY: 5.1, maxY: 22 };
const top = { x: -1, z: 0.5, w: 14.8, d: 14.2, minY: 22, maxY: 22.25 };
const canopy = { x: 0, z: -9.75, w: 7.4, d: 1.7, minY: 3.4, maxY: 3.62 };
const toWorld = ({ x, z, w, d, minY, maxY }) => ({ minX: WORKSPACE_OFFICE.x - x - w / 2, maxX: WORKSPACE_OFFICE.x - x + w / 2, minZ: WORKSPACE_OFFICE.z - z - d / 2, maxZ: WORKSPACE_OFFICE.z - z + d / 2, minY, maxY });
export const WORKSPACE_ROOFS = [slab, tower, top, canopy].map(toWorld);
export const WORKSPACE_VOLUMES = WORKSPACE_ROOFS;
const BOX = new THREE.BoxGeometry(1, 1, 1), CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const mats = {
  concrete: new THREE.MeshStandardMaterial({ color: 0xd3d9d7, roughness: 0.75 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xb5c4c2, roughness: 0.8 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x263f48, metalness: 0.5, roughness: 0.43 }),
  tower: new THREE.MeshStandardMaterial({ color: 0x355b69, metalness: 0.48, roughness: 0.35 }),
  window: new THREE.MeshStandardMaterial({ color: 0x769ca7, metalness: 0.35, roughness: 0.3 }),
  wood: new THREE.MeshStandardMaterial({ color: 0xae8767, roughness: 0.75 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf0efdf, roughness: 0.72 }),
  teal: new THREE.MeshStandardMaterial({ color: 0x4c8580, roughness: 0.7 }),
  foliage: new THREE.MeshStandardMaterial({ color: 0x567b63, roughness: 0.8 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xc4ded8, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false, roughness: 0.2 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x24373b, roughness: 0.5 }),
};
function label(title, sub, width, height) {
  const canvas = document.createElement('canvas'); canvas.width = Math.ceil(width / height * 160); canvas.height = 160;
  const ctx = canvas.getContext('2d'); if (!ctx) throw new Error(`共享办公空间无法创建标识：${title}`);
  ctx.fillStyle = '#274a50'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.textAlign = 'center';
  ctx.fillStyle = '#f0fbf8'; ctx.font = 'bold 50px sans-serif'; ctx.fillText(title, canvas.width / 2, 65);
  ctx.fillStyle = '#b7d8d0'; ctx.font = '22px sans-serif'; ctx.fillText(sub, canvas.width / 2, 122);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture })); sign.rotation.y = Math.PI; return sign;
}
export function createWorkspaceOffice() {
  const group = new THREE.Group(), colliders = [], layerColliders = [], batches = new Map(), anchor = new THREE.Object3D();
  group.name = 'MESH shared workspace';
  const light = new THREE.MeshStandardMaterial({ color: 0xe5fff7, emissive: 0x9be5d1, emissiveIntensity: 0.3 });
  const deskLight = new THREE.MeshStandardMaterial({ color: 0xffedc8, emissive: 0xf6d8a0, emissiveIntensity: 0.25 });
  function part(geometry, material, x, y, z, w, h, d) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const byMaterial = batches.get(geometry); if (!byMaterial.has(material)) byMaterial.set(material, []);
    anchor.position.set(x, y, z); anchor.rotation.set(0, 0, 0); anchor.scale.set(w, h, d); anchor.updateMatrix(); byMaterial.get(material).push(anchor.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d) => part(BOX, material, x, y, z, w, h, d);
  const cylinder = (material, x, y, z, w, h, d) => part(CYLINDER, material, x, y, z, w, h, d);
  function solid(x, z, w, d, top) { colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, kind: 'building', cameraMaxY: top, flightMaxY: top, walkMaxY: top }); }
  function layer({ x, z, w, d, minY, maxY }) { layerColliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind: 'building' }); }
  function block(material, x, y, z, w, h, d) { box(material, x, y, z, w, h, d); solid(x, z, w, d, y + h / 2); }
  box(mats.floor, 0, -0.03, 0, 18.6, 0.06, 18.4);
  for (const x of [-8, -4, 0, 4, 8]) box(mats.concrete, x, 0.006, 0, 0.02, 0.01, 18);
  for (const z of [-8, -4, 0, 4, 8]) box(mats.concrete, 0, 0.008, z, 18, 0.01, 0.02);
  box(mats.concrete, 0, 4.975, 0, 18.6, 0.25, 18.4); layer(slab);
  box(mats.tower, -1, 13.55, 0.5, 14.4, 16.9, 13.8); layer(tower);
  box(mats.frame, -1, 22.125, 0.5, 14.8, 0.25, 14.2); layer(top);
  for (const y of [7.1, 10.3, 13.5, 16.7, 19.9]) {
    for (const x of [-6.8, -3.9, -1, 1.9, 4.8]) {
      box(mats.window, x, y, -6.43, 2.55, 2.4, 0.06); box(mats.window, x, y, 7.43, 2.55, 2.4, 0.06);
    }
    for (const x of [-8.23, 6.23]) for (const z of [-4.7, -2.1, 0.5, 3.1, 5.7]) box(mats.window, x, y, z, 0.06, 2.4, 2.25);
  }
  for (const x of [-7.8, -5.0, -2.2, 0.6, 3.4, 6.2]) {
    box(mats.concrete, x, 13.55, -6.52, 0.14, 16.9, 0.2);
    layer({ x, z: -6.52, w: 0.14, d: 0.2, minY: 5.1, maxY: 22 });
  }
  for (const x of [-9.05, 9.05]) {
    box(mats.glass, x, 2.45, 0, 0.08, 4.5, 18.1); solid(x, 0, 0.26, 18.2, 4.9);
    for (const z of [-9, -6, -3, 0, 3, 6, 9]) box(mats.frame, x, 2.45, z, 0.18, 4.9, 0.12);
  }
  block(mats.concrete, 0, 2.4, 9.05, 18.1, 4.8, 0.2);
  for (const x of [-5.55, 5.55]) {
    box(mats.glass, x, 2.45, -9.05, 6.9, 4.4, 0.08); solid(x, -9.05, 7, 0.26, 4.9);
    for (const dx of [-3.45, -1.72, 0, 1.72, 3.45]) box(mats.frame, x + dx, 2.45, -9.08, 0.1, 4.9, 0.14);
  }
  box(mats.frame, 0, 4.2, -9.08, 4.1, 1.4, 0.2); layer({ x: 0, z: -9.08, w: 4.1, d: 0.2, minY: 3.5, maxY: 4.9 });
  box(mats.frame, 0, 3.51, -9.75, 7.4, 0.22, 1.7); layer(canopy);
  for (const x of [-3.45, 3.45]) block(mats.frame, x, 1.7, -10.25, 0.14, 3.4, 0.14);
  box(mats.frame, 0, 4.45, -9.15, 8.2, 0.65, 0.12);
  const fascia = label('MESH / 共享办公', 'COMMUNITY WORKSPACE', 8.2, 0.65); fascia.name = 'workspace entrance sign'; fascia.position.set(0, 4.45, -9.215); group.add(fascia);
  layer({ x: 0, z: -9.155, w: 8.2, d: 0.13, minY: 4.125, maxY: 4.775 });
  // Reception and workstations leave a central aisle from the entrance to the rear.
  block(mats.teal, -5.7, 0.55, -4.7, 3.6, 1.1, 1.2);
  box(mats.wood, -5.7, 1.13, -4.7, 3.8, 0.06, 1.35); solid(-5.7, -4.7, 3.8, 1.35, 1.16);
  box(mats.dark, -5.7, 1.35, -4.7, 0.8, 0.4, 0.1); layer({ x: -5.7, z: -4.7, w: 0.8, d: 0.1, minY: 1.16, maxY: 1.55 });
  for (const [x, z] of [[-4.5, 0.5], [4.5, 0.5], [-4.5, 5.3], [4.5, 5.3]]) {
    box(mats.wood, x, 0.76, z, 2.4, 0.1, 1.2);
    for (const dx of [-1.05, 1.05]) for (const dz of [-0.45, 0.45]) box(mats.frame, x + dx, 0.355, z + dz, 0.08, 0.71, 0.08);
    solid(x, z, 2.4, 1.2, 0.81);
    box(mats.dark, x, 1.12, z, 0.85, 0.52, 0.1); box(mats.frame, x, 0.88, z, 0.12, 0.14, 0.12);
    layer({ x, z, w: 0.85, d: 0.15, minY: 0.81, maxY: 1.38 });
    box(mats.white, x, 0.825, z - 0.35, 0.62, 0.03, 0.22);
    box(mats.dark, x + 0.5, 0.84, z - 0.35, 0.12, 0.06, 0.18);
    layer({ x: x + 0.2, z: z - 0.35, w: 1.04, d: 0.22, minY: 0.81, maxY: 0.87 });
    box(mats.teal, x + 0.75, 0.825, z + 0.3, 0.52, 0.03, 0.34);
    box(mats.white, x + 0.75, 0.845, z + 0.3, 0.42, 0.01, 0.25);
    layer({ x: x + 0.75, z: z + 0.3, w: 0.52, d: 0.34, minY: 0.81, maxY: 0.85 });
    box(mats.frame, x - 0.93, 0.84, z + 0.3, 0.2, 0.06, 0.2);
    box(mats.frame, x - 0.93, 1.07, z + 0.3, 0.04, 0.4, 0.04);
    box(deskLight, x - 0.77, 1.3, z + 0.3, 0.36, 0.06, 0.16);
    layer({ x: x - 0.81, z: z + 0.3, w: 0.48, d: 0.2, minY: 0.81, maxY: 1.33 });
    box(mats.teal, x, 0.46, z - 1.18, 0.65, 0.1, 0.65);
    box(mats.teal, x, 0.88, z - 1.46, 0.65, 0.78, 0.1);
    for (const dx of [-0.25, 0.25]) for (const dz of [-0.2, 0.2]) box(mats.frame, x + dx, 0.205, z - 1.18 + dz, 0.06, 0.41, 0.06);
    solid(x, z - 1.2, 0.65, 0.7, 1.27);
  }
  block(mats.teal, 7.4, 0.45, -4.5, 2.2, 0.9, 1.1);
  box(mats.white, 7.4, 0.96, -4.5, 2.25, 0.12, 1.15); solid(7.4, -4.5, 2.25, 1.15, 1.02);
  box(mats.teal, 7.4, 1.38, -5.0, 2.25, 0.72, 0.12);
  for (const dx of [-1.0, 1.0]) box(mats.teal, 7.4 + dx, 1.15, -4.5, 0.18, 0.26, 1.1);
  solid(7.4, -4.5, 2.25, 1.15, 1.74);
  block(mats.frame, -7.6, 1.1, 4.5, 1.5, 2.2, 0.8);
  for (const y of [0.36, 0.91, 1.46, 1.96]) {
    box(mats.wood, -7.6, y, 4.075, 1.32, 0.45, 0.05);
    box(mats.white, -7.6, y, 4.04, 0.34, 0.04, 0.02);
  }
  solid(-7.6, 4.45, 1.5, 0.92, 2.2);
  block(mats.wood, 6.5, 0.55, 7.6, 3.2, 1.1, 0.8);
  box(mats.white, 6.5, 1.13, 7.6, 3.4, 0.06, 0.9); solid(6.5, 7.6, 3.4, 0.9, 1.16);
  box(mats.dark, 6.5, 1.38, 7.6, 0.45, 0.44, 0.35); layer({ x: 6.5, z: 7.6, w: 0.45, d: 0.35, minY: 1.16, maxY: 1.6 });
  for (const [x, z] of [[-7.7, 7.2], [7.7, -7.3]]) {
    cylinder(mats.wood, x, 0.27, z, 0.7, 0.54, 0.7); cylinder(mats.foliage, x, 0.95, z, 0.8, 0.82, 0.8); solid(x, z, 0.8, 0.8, 1.36);
  }
  for (const x of [-6, -2, 2, 6]) for (const z of [-5, 0, 5]) {
    box(light, x, 4.83, z, 1.3, 0.04, 0.12); layer({ x, z, w: 1.3, d: 0.12, minY: 4.81, maxY: 4.85 });
  }
  for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length); mesh.name = 'shared workspace detail'; matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix)); mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  }
  const lamp = new THREE.PointLight(0xd7fff0, 48, 22, 2); lamp.position.set(0, 4.2, 0); group.add(lamp);
  return { group, colliders, layerColliders, width: 18.8, depth: 21.2, height: 22.25,
    shelters: [slab, canopy].map(({ x, z, w, d, minY, maxY }) => ({ x, z, w, d, y: (minY + maxY) / 2, h: maxY - minY })),
    entrances: [{ axis: 'z', side: -1, offset: 9.05, width: 4.1 }], setNight(night) { light.emissiveIntensity = 0.3 + night * 0.95; deskLight.emissiveIntensity = 0.25 + night * 0.8; } };
}
