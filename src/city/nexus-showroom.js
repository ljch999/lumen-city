import * as THREE from 'three';
import { PLAYER_RADIUS } from './navigation.js';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
const SPHERE = new THREE.SphereGeometry(0.5, 16, 10);
const M = {
  pavement: new THREE.MeshStandardMaterial({ color: 0xaab5b0, roughness: 0.92 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xb1bfbc, roughness: 0.77 }),
  lightStone: new THREE.MeshStandardMaterial({ color: 0xc5d0c8, roughness: 0.72 }),
  structure: new THREE.MeshStandardMaterial({ color: 0x263c46, metalness: 0.48, roughness: 0.52 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x93a9a8, metalness: 0.72, roughness: 0.3 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x987652, roughness: 0.76 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xb4d9d5, transparent: true, opacity: 0.21, depthWrite: false, side: THREE.DoubleSide, roughness: 0.14 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x243947, roughness: 0.5, metalness: 0.28 }),
  screen: new THREE.MeshStandardMaterial({ color: 0x558a98, emissive: 0x174f60, emissiveIntensity: 0.45, roughness: 0.38 }),
  accent: new THREE.MeshStandardMaterial({ color: 0x7ce7d8, emissive: 0x20ad9c, emissiveIntensity: 0.5, roughness: 0.42 }),
  warm: new THREE.MeshStandardMaterial({ color: 0xffdfab, emissive: 0xf5b45f, emissiveIntensity: 0.25, roughness: 0.5 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x527d64, roughness: 1 }),
};
let signMaterial, wallMaterial, pylonMaterial, displayMaterials;

export function setShowroomLighting(night) {
  M.accent.emissiveIntensity = 0.5 + night;
  M.screen.emissiveIntensity = 0.45 + night * 0.65;
  M.warm.emissiveIntensity = 0.25 + night * 0.55;
  if (signMaterial) signMaterial.emissiveIntensity = 0.25 + night * 0.9;
  if (wallMaterial) wallMaterial.emissiveIntensity = 0.2 + night * 0.7;
  if (pylonMaterial) pylonMaterial.emissiveIntensity = 0.2 + night * 0.8;
  if (displayMaterials) for (const material of displayMaterials) material.emissiveIntensity = 0.22 + night * 0.7;
}

function builder(group) {
  const batches = new Map(), colliders = [], item = new THREE.Object3D();
  function part(geometry, material, x, y, z, w, h, d, rx = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry);
    if (!materials.has(material)) materials.set(material, []);
    item.position.set(x, y, z); item.rotation.set(rx, 0, 0); item.scale.set(w, h, d); item.updateMatrix();
    materials.get(material).push(item.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d, rx = 0) => part(BOX, material, x, y, z, w, h, d, rx);
  const column = (material, x, y, z, w, h) => part(CYLINDER, material, x, y, z, w, h, w);
  const sphere = (material, x, y, z, w, h, d) => part(SPHERE, material, x, y, z, w, h, d);
  const solid = (x, z, w, d, top) => colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
    kind: 'building', cameraMaxY: top, flightMaxY: top });
  function finish() {
    for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
      const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
      matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = !material.transparent; mesh.receiveShadow = true;
      group.add(mesh);
    }
    return colliders;
  }
  return { box, column, sphere, solid, finish };
}

function textMaterial(title, subtitle) {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('科技体验馆无法创建标识：Canvas 2D 不可用');
  ctx.fillStyle = '#263e48'; ctx.fillRect(0, 0, 1024, 256);
  ctx.fillStyle = '#80ecd9'; ctx.fillRect(32, 34, 14, 185);
  ctx.fillStyle = '#eef5ed'; ctx.font = 'bold 92px sans-serif'; ctx.fillText(title, 78, 118);
  ctx.fillStyle = '#98dcd2'; ctx.font = '32px sans-serif'; ctx.fillText(subtitle, 82, 185);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.25, roughness: 0.6 });
}

function signs(group) {
  if (!signMaterial) signMaterial = textMaterial('NEXUS  /  LAB', 'CITY TECH  ·  DISCOVER  ·  EXPERIENCE');
  if (!wallMaterial) wallMaterial = textMaterial('LIVING  TOMORROW', 'CONNECTED  ·  CLEAN  ·  HUMAN');
  const entrance = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 1.18), signMaterial);
  entrance.position.set(-1.4, 6.05, 11.26); entrance.name = 'nexus showroom entrance sign'; group.add(entrance);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(7.3, 1.8), wallMaterial);
  wall.position.set(0, 3.85, -9.06); wall.name = 'nexus showroom feature wall'; group.add(wall);
  if (!pylonMaterial) {
    const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 768;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('科技体验馆无法创建立式标识：Canvas 2D 不可用');
    ctx.fillStyle = '#17343c'; ctx.fillRect(0, 0, 256, 768);
    ctx.fillStyle = '#74e2d0'; ctx.fillRect(18, 22, 8, 724);
    ctx.fillStyle = '#e3f6ed'; ctx.font = 'bold 90px sans-serif';
    for (const [index, letter] of [...'NEXUS'].entries()) ctx.fillText(letter, 83, 135 + index * 108);
    ctx.fillStyle = '#79d9c9'; ctx.font = 'bold 34px sans-serif'; ctx.fillText('LAB', 86, 689);
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    pylonMaterial = new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.2, roughness: 0.6 });
  }
  const pylon = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 3.9), pylonMaterial);
  pylon.position.set(8.7, 7.8, 9.105); pylon.name = 'nexus showroom vertical sign'; group.add(pylon);
  if (!displayMaterials) displayMaterials = [['CONNECTED DEVICES', 'PERSONAL TECHNOLOGY'], ['SMART ENVIRONMENTS', 'DESIGNED FOR EVERYDAY LIFE']].map(([title, subtitle], index) => {
    const canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 384;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('科技体验馆无法创建展区屏幕：Canvas 2D 不可用');
    ctx.fillStyle = '#1c3a43'; ctx.fillRect(0, 0, 768, 384);
    ctx.fillStyle = '#8ce8d7'; ctx.fillRect(25, 26, 8, 330);
    ctx.fillStyle = '#e1f4ed'; ctx.font = 'bold 38px sans-serif'; ctx.fillText(title, 55, 82);
    ctx.fillStyle = '#92c9c3'; ctx.font = '22px sans-serif'; ctx.fillText(subtitle, 58, 122);
    for (let i = 0; i < 5; i += 1) {
      ctx.fillStyle = i === index + 1 ? '#8ce8d7' : '#477b79';
      ctx.fillRect(58 + i * 125, 185, 75, 120 - Math.abs(i - 2) * 22);
    }
    ctx.fillStyle = '#69bcb0'; ctx.fillRect(58, 327, 630, 4);
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.22, roughness: 0.65 });
  });
  for (const [index, x] of [-7.2, 7.2].entries()) {
    const display = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.2), displayMaterials[index]);
    display.position.set(x, 3.7, -9.055); display.name = 'nexus showroom exhibit display'; group.add(display);
  }
}

function building(b) {
  b.box(M.pavement, 0, -0.02, 0, 25, 0.04, 25);
  b.box(M.floor, 0, 0.015, 0, 20.8, 0.03, 18.5);
  for (const x of [-8, -4, 0, 4, 8]) b.box(M.lightStone, x, 0.033, 0, 0.025, 0.01, 18.4);
  for (const z of [-8, -4, 0, 4, 8]) b.box(M.lightStone, 0, 0.034, z, 20.7, 0.01, 0.025);
  b.box(M.lightStone, 0, 2.8, -9.2, 20.8, 5.6, 0.2); b.solid(0, -9.2, 20.8, 0.2, 5.6);
  for (const side of [-1, 1]) {
    b.box(M.lightStone, side * 10.3, 2.8, -6.6, 0.2, 5.6, 5.2);
    b.box(M.glass, side * 10.3, 2.7, 2.6, 0.08, 5.3, 13.2);
    b.solid(side * 10.3, 0, 0.2, 18.5, 5.6);
    for (const z of [-3.7, -0.5, 2.7, 5.9, 9]) b.box(M.metal, side * 10.31, 2.7, z, 0.15, 5.4, 0.12);
    b.box(M.structure, side * 10.3, 0.2, 2.6, 0.22, 0.4, 13.2);
    b.box(M.glass, side * 6.4, 2.5, 9.2, 7.8, 4.9, 0.08);
    b.solid(side * 6.4, 9.2, 7.8, 0.18, 5.6);
    for (const x of [2.5, 5, 7.5, 10]) b.box(M.metal, side * x, 2.5, 9.24, 0.11, 5, 0.16);
    b.box(M.structure, side * 6.4, 0.2, 9.25, 7.8, 0.4, 0.18);
    b.box(M.metal, side * 6.4, 4.85, 9.25, 7.8, 0.08, 0.15);
    b.box(M.glass, side * 2.95, 1.7, 9.34, 1, 3.1, 0.05);
    b.box(M.metal, side * 2.43, 1.7, 9.38, 0.06, 3.1, 0.08);
    b.box(M.metal, side * 2.55, 1.5, 9.42, 0.06, 0.55, 0.12);
    b.box(M.structure, side * 3.47, 1.7, 9.35, 0.07, 3.2, 0.11);
    for (const y of [0.3, 3.1]) b.box(M.metal, side * 2.95, y, 9.37, 1.0, 0.06, 0.08);
  }
  b.box(M.structure, 0, 3.36, 9.3, 4.8, 0.15, 0.22);
  b.box(M.metal, 0, 0.045, 9.34, 4.7, 0.03, 0.2);
  b.box(M.structure, 0, 4.65, 9.2, 20.8, 0.22, 0.3);
  b.box(M.structure, 0, 5.55, 0, 21, 0.22, 18.6);
  b.box(M.lightStone, 0, 5.7, 0, 21.1, 0.08, 18.7);
  b.box(M.structure, 0, 4.82, 10.25, 14.2, 0.18, 2.3);
  b.box(M.accent, 0, 4.72, 11.37, 13.7, 0.045, 0.05);
  b.box(M.metal, 0, 4.72, 9.18, 14.1, 0.12, 0.12);
  for (const x of [-6.9, -3.5, 0, 3.5, 6.9]) b.box(M.metal, x, 4.72, 10.25, 0.08, 0.12, 2.1);
  for (const x of [-4.7, 0, 4.7]) b.box(M.warm, x, 4.71, 10.25, 1.8, 0.025, 0.12);
  for (const x of [-5.6, 2.8]) b.box(M.structure, x, 5.48, 11.16, 0.14, 1.14, 0.14);
  for (const x of [-6.8, 6.8]) { b.column(M.metal, x, 2.35, 11, 0.16, 4.7); b.solid(x, 11, 0.2, 0.2, 4.7); }
  b.box(M.lightStone, -5, 8.0, -5.8, 10.8, 4.5, 6.8);
  b.box(M.structure, -5, 10.3, -5.8, 11, 0.18, 7);
  for (const x of [-9.3, -6.5, -3.7, -0.9]) {
    b.box(M.screen, x, 8, -2.36, 2.1, 3.3, 0.07);
    b.box(M.metal, x, 8, -2.31, 0.09, 3.4, 0.08);
    b.box(M.accent, x, 6.23, -2.29, 2.15, 0.06, 0.08);
  }
  b.box(M.structure, 8.7, 7.8, 8.9, 2.4, 4.5, 0.28);
  b.box(M.accent, 8.7, 7.8, 9.06, 2.05, 4.1, 0.06);
  for (const x of [7.61, 9.79]) b.box(M.metal, x, 7.8, 9.07, 0.09, 4.3, 0.09);
  for (const x of [-7.5, -2.5, 2.5, 7.5]) for (const z of [-6, -1.5, 3, 7.3]) b.box(M.warm, x, 5.42, z, 2.3, 0.04, 0.12);
}

function interior(b) {
  function screenDevice(x, kind) {
    if (kind === 'hub') {
      b.column(M.metal, x, 1.19, -7.04, 0.48, 0.08);
      b.column(M.dark, x, 1.43, -7.04, 0.34, 0.42);
      b.column(M.screen, x, 1.64, -7.04, 0.31, 0.04);
      b.box(M.accent, x, 1.48, -6.862, 0.17, 0.035, 0.02);
      return;
    }
    const [width, height, tilt] = kind === 'phone' ? [0.34, 0.58, 0] : kind === 'tablet' ? [0.52, 0.43, -0.12]
      : kind === 'fold' ? [0.62, 0.48, -0.06] : [0.62, 0.4, -0.18];
    b.box(M.metal, x, 1.18, -6.98, width + 0.16, 0.06, 0.42);
    if (kind === 'laptop') b.box(M.dark, x, 1.22, -6.94, width, 0.035, 0.36);
    else b.box(M.metal, x, 1.27, -7.06, 0.07, 0.16, 0.08);
    const y = 1.24 + height / 2;
    b.box(M.dark, x, y, -7.05, width, height, 0.055, tilt);
    b.box(M.screen, x, y, -7.014, width - 0.05, height - 0.07, 0.012, tilt);
    b.box(M.accent, x, y - height * 0.22, -7.003, width * 0.6, 0.018, 0.014, tilt);
    if (kind === 'fold') b.box(M.metal, x, y, -7.002, 0.014, height - 0.06, 0.012, tilt);
    if (kind === 'phone') b.sphere(M.dark, x, y + height * 0.4, -6.997, 0.035, 0.035, 0.012);
  }
  for (const side of [-1, 1]) {
    const x = side * 5.6;
    b.box(M.structure, x, 0.54, -7.1, 4.1, 1.08, 1.4);
    b.box(M.wood, x, 1.1, -7.1, 4.25, 0.08, 1.55);
    b.box(M.accent, x, 0.26, -6.36, 4, 0.05, 0.06);
    b.box(M.dark, x, 0.08, -7.1, 3.8, 0.12, 1.22);
    for (const dx of [-1.82, 1.82]) b.box(M.metal, x + dx, 0.55, -6.39, 0.035, 0.76, 0.018);
    const devices = side < 0 ? ['phone', 'tablet', 'laptop', 'hub'] : ['fold', 'phone', 'tablet', 'hub'];
    for (const [index, dx] of [-1.35, -0.46, 0.46, 1.35].entries()) screenDevice(x + dx, devices[index]);
    b.solid(x, -7.1, 4.3, 1.6, 1.8);
  }
  b.box(M.structure, 0, 0.5, 0, 4.8, 1, 2.8);
  b.box(M.wood, 0, 1.02, 0, 5, 0.08, 3);
  b.box(M.accent, 0, 0.22, 1.43, 4.65, 0.055, 0.055);
  b.box(M.dark, 0, 0.08, 0, 4.7, 0.12, 2.7);
  for (const x of [-2.2, 2.2]) b.box(M.metal, x, 0.55, 1.42, 0.04, 0.76, 0.025);
  b.solid(0, 0, 5, 3, 1.15);
  b.box(M.structure, 8.05, 0.52, 3.2, 3.3, 1.04, 1.2);
  b.box(M.wood, 8.05, 1.06, 3.2, 3.5, 0.07, 1.35);
  b.box(M.dark, 8.05, 1.35, 3.08, 0.8, 0.55, 0.08);
  b.box(M.screen, 8.05, 1.35, 3.025, 0.68, 0.43, 0.03);
  b.box(M.metal, 8.05, 1.1, 3.08, 0.16, 0.12, 0.24);
  b.box(M.lightStone, 7.05, 1.115, 3.1, 0.46, 0.025, 0.32);
  b.box(M.accent, 7.05, 1.13, 3.16, 0.32, 0.01, 0.02);
  b.solid(8.05, 3.2, 3.5, 1.35, 1.5);
  b.box(M.wood, -8.2, 0.45, 3.1, 2.8, 0.25, 1.05);
  b.box(M.structure, -8.2, 0.2, 3.1, 2.65, 0.36, 0.95);
  b.box(M.lightStone, -9.47, 1, 3.1, 0.18, 1.1, 1.05);
  b.box(M.wood, -8.2, 0.94, 2.67, 2.8, 0.82, 0.16);
  for (const x of [-9.1, -7.3]) b.box(M.metal, x, 0.22, 3.1, 0.1, 0.44, 0.7);
  b.solid(-8.2, 3.1, 2.9, 1.1, 1.5);
  for (const side of [-1, 1]) {
    b.column(M.structure, side * 8.8, 0.33, 7.55, 0.65, 0.65);
    b.column(M.metal, side * 8.8, 0.93, 7.55, 0.08, 0.7);
    b.sphere(M.leaf, side * 8.8, 1.5, 7.55, 0.85, 1.05, 0.85);
    b.solid(side * 8.8, 7.55, 0.7, 0.7, 2);
  }
}

export function showroomLayeredArea(x, z) {
  return Math.abs(x) <= 10.55 + PLAYER_RADIUS && z >= -9.4 - PLAYER_RADIUS && z <= 11.45 + PLAYER_RADIUS;
}

export function showroomWalkSurface(x, z, feet) {
  const roof = Math.abs(x) <= 10.55 + PLAYER_RADIUS && z >= -9.35 - PLAYER_RADIUS && z <= 9.35 + PLAYER_RADIUS && feet + 0.2 >= 5.74;
  const canopy = Math.abs(x) <= 7.1 + PLAYER_RADIUS && z >= 9.1 - PLAYER_RADIUS && z <= 11.4 + PLAYER_RADIUS && feet + 0.2 >= 4.91;
  return roof || canopy ? null : 0;
}

export function createNexusShowroom() {
  const group = new THREE.Group(); group.name = 'Nexus technology showroom';
  const b = builder(group); building(b); interior(b); signs(group);
  const light = new THREE.PointLight(0xffe3bd, 85, 25, 2);
  light.name = 'nexus showroom interior light'; light.position.set(0, 5.1, 0); group.add(light);
  const layer = (x, z, w, d, minY, maxY) => ({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
    minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind: 'building' });
  return {
    group, colliders: b.finish(), width: 25, depth: 25, height: 10.4,
    layerColliders: [layer(0, 0, 21.1, 18.7, 5.44, 5.74), layer(0, 10.25, 14.2, 2.3, 4.73, 4.91),
      layer(-5, -5.8, 11, 7, 5.74, 10.39), layer(8.7, 8.9, 2.4, 0.28, 5.55, 10.05)],
    shelters: [{ x: 0, y: 5.59, z: 0, w: 21.1, h: 0.3, d: 18.7 }, { x: 0, y: 4.82, z: 10.25, w: 14.2, h: 0.18, d: 2.3 },
      { x: -5, y: 10.3, z: -5.8, w: 11, h: 0.18, d: 7 }],
    entrances: [{ axis: 'z', side: 1, offset: 9.2, width: 4.8 }],
    routes: [-1, 1].map((side) => ({ points: [{ x: side * 0.8, z: 13.15 }, { x: side * 0.8, z: 4.6 },
      { x: side * 5.6, z: 4.6 }, { x: side * 5.6, z: -5.8 }], capacity: 1, cycleGroup: 'nexus-showroom', pauseEnd: 10 })),
  };
}

export function createNexusShowroomProxy() {
  const box = (palette, x, y, z, w, h, d) => ({ shape: 'box', palette, x, y, z, w, h, d });
  return [box('forecourt', 0, -0.02, 0, 25, 0.04, 25), box('glass', 0, 2.8, 0, 20.8, 5.6, 18.5),
    box('roof', 0, 5.55, 0, 21, 0.22, 18.6), box('neutral', -5, 8, -5.8, 10.8, 4.5, 6.8),
    box('roof', -5, 10.3, -5.8, 11, 0.18, 7), box('innovationAccent', -5, 6.23, -2.29, 10.2, 0.06, 0.08),
    box('roof', 0, 4.82, 10.25, 14.2, 0.18, 2.3), box('innovationAccent', 8.7, 7.8, 8.9, 2.4, 4.5, 0.3)];
}

function miniature(group, geometry, material, x, y, z, w, h, d) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z); mesh.scale.set(w, h, d); group.add(mesh);
  return mesh;
}

export function createShowroomActivity(centerX, centerZ) {
  const group = new THREE.Group(); group.name = 'Nexus city models'; group.position.set(centerX, 0, centerZ);
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('科技体验馆无法创建展示屏：Canvas 2D 不可用');
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 0.54), new THREE.MeshBasicMaterial({ map: texture }));
  screen.position.set(0, 1.55, -0.88); screen.name = 'nexus model information'; group.add(screen);
  const examples = Array.from({ length: 3 }, () => new THREE.Group());
  const [mobility, energy, garden] = examples;
  mobility.name = 'nexus mobility model'; energy.name = 'nexus energy model'; garden.name = 'nexus garden model';
  group.add(...examples);
  const box = (parent, mat, x, y, z, w, h, d) => miniature(parent, BOX, mat, x, y, z, w, h, d);
  box(mobility, M.dark, 0, 1.09, 0, 4.3, 0.06, 1.7);
  for (const x of [-1.5, -0.45, 0.8, 1.65]) {
    const height = 0.22 + (x + 1.5) * 0.14;
    box(mobility, M.screen, x, 1.12 + height / 2, -0.4, 0.45, height, 0.55);
    box(mobility, M.accent, x, 1.13 + height, -0.4, 0.45, 0.035, 0.55);
    for (let y = 1.2; y < 1.1 + height; y += 0.13) box(mobility, M.metal, x, y, -0.117, 0.35, 0.018, 0.015);
  }
  box(mobility, M.lightStone, 0, 1.13, 0.08, 3.9, 0.04, 0.3);
  for (const z of [0.27, 0.57]) box(mobility, M.metal, 0, 1.145, z, 4.1, 0.025, 0.025);
  for (const x of [-1.8, -1.2, -0.6, 0, 0.6, 1.2, 1.8]) box(mobility, M.warm, x, 1.13, 0.42, 0.035, 0.02, 0.4);
  for (const x of [-1.78, -1.1]) miniature(mobility, CYLINDER, M.metal, x, 1.31, 0.08, 0.035, 0.34, 0.035);
  box(mobility, M.lightStone, -1.44, 1.49, 0.08, 0.9, 0.06, 0.35);
  const train = new THREE.Group(); train.name = 'nexus model train'; train.position.set(-1.1, 1.23, 0.42); mobility.add(train);
  box(train, M.accent, 0, 0, 0, 0.75, 0.2, 0.3);
  box(train, M.dark, 0, 0.05, 0.153, 0.55, 0.09, 0.018);
  for (const x of [-0.22, 0, 0.22]) box(train, M.screen, x, 0.05, 0.166, 0.14, 0.055, 0.009);
  for (const x of [-0.32, 0.32]) box(train, M.warm, x, -0.03, 0.164, 0.045, 0.035, 0.012);
  box(energy, M.leaf, 0, 1.09, 0, 4.3, 0.06, 1.7);
  for (const x of [-1.55, -1.0, -0.45, 0.1]) {
    for (const z of [-0.12, 0.34]) miniature(energy, CYLINDER, M.metal, x, 1.18, z, 0.035, 0.16, 0.035);
    const panel = box(energy, M.structure, x, 1.27, 0.12, 0.43, 0.04, 0.75);
    panel.rotation.x = -0.18;
    const surface = box(energy, M.screen, x, 1.295, 0.12, 0.4, 0.018, 0.7);
    surface.rotation.x = -0.18;
    for (const dz of [-0.17, 0.17]) {
      const seam = box(energy, M.metal, x, 1.305 + dz * 0.18, 0.12 + dz, 0.4, 0.008, 0.012);
      seam.rotation.x = -0.18;
    }
  }
  box(energy, M.dark, 0.66, 1.32, -0.45, 0.45, 0.42, 0.35);
  box(energy, M.screen, 0.66, 1.34, -0.265, 0.31, 0.18, 0.02);
  box(energy, M.accent, 0.66, 1.2, -0.255, 0.27, 0.025, 0.02);
  box(energy, M.metal, 0.4, 1.13, -0.1, 0.85, 0.018, 0.025);
  miniature(energy, CYLINDER, M.lightStone, 1.15, 1.55, 0, 0.09, 0.85, 0.09);
  const turbine = new THREE.Group(); turbine.name = 'nexus model turbine'; turbine.position.set(1.15, 1.98, 0.03); energy.add(turbine);
  miniature(turbine, SPHERE, M.metal, 0, 0, 0, 0.15, 0.15, 0.15);
  for (const angle of [0, Math.PI * 2 / 3, Math.PI * 4 / 3]) {
    const blade = miniature(turbine, BOX, M.lightStone, Math.sin(angle) * 0.22, Math.cos(angle) * 0.22, 0, 0.07, 0.43, 0.035);
    blade.rotation.z = -angle;
  }
  box(garden, M.leaf, 0, 1.09, 0, 4.3, 0.06, 1.7);
  for (const [x, z, height] of [[-1.4, -0.3, 0.55], [-0.4, 0.25, 0.8], [0.65, -0.3, 0.65]]) {
    box(garden, M.lightStone, x, 1.12 + height / 2, z, 0.65, height, 0.6);
    box(garden, M.screen, x, 1.25 + height / 2, z + 0.31, 0.52, height * 0.55, 0.025);
    box(garden, M.leaf, x, 1.14 + height, z, 0.7, 0.06, 0.64);
    for (let y = 1.25; y < 1.08 + height; y += 0.16) box(garden, M.metal, x, y, z + 0.327, 0.5, 0.02, 0.01);
    box(garden, M.lightStone, x, 1.18 + height, z, 0.3, 0.04, 0.08);
  }
  box(garden, M.lightStone, 0, 1.13, 0.58, 4, 0.025, 0.25);
  box(garden, M.lightStone, -1.0, 1.135, 0, 0.23, 0.028, 1.45);
  for (const x of [-1.8, -1.2, -0.6, 0, 0.6, 1.2, 1.8]) box(garden, M.accent, x, 1.15, 0.58, 0.2, 0.01, 0.018);
  box(garden, M.metal, 1.45, 1.22, -0.52, 0.45, 0.18, 0.32);
  box(garden, M.screen, 1.45, 1.32, -0.52, 0.4, 0.03, 0.27);
  for (const [x, z] of [[-1.8, 0.45], [-0.9, -0.5], [1.4, 0.35], [1.8, -0.4]]) {
    miniature(garden, CYLINDER, M.wood, x, 1.23, z, 0.05, 0.25, 0.05);
    miniature(garden, SPHERE, M.leaf, x, 1.42, z, 0.29, 0.34, 0.29);
  }
  const labels = [['MOBILITY', '城市交通'], ['CLEAN ENERGY', '清洁能源'], ['GREEN CITY', '绿色城市']];
  let current = 0, time = 0;
  function display() {
    examples.forEach((example, index) => { example.visible = index === current; });
    ctx.fillStyle = '#203b49'; ctx.fillRect(0, 0, 512, 192);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#88e7d7'; ctx.font = 'bold 42px sans-serif'; ctx.fillText(labels[current][0], 256, 69);
    ctx.fillStyle = '#edf5ee'; ctx.font = '24px sans-serif'; ctx.fillText('E  /  NEXT CITY MODEL', 256, 134);
    texture.needsUpdate = true;
  }
  const reachable = (position) => Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.8 && Math.abs(position.x - centerX) < 2 &&
    position.z - centerZ > 1.8 && position.z - centerZ < 3.3;
  display();
  return {
    group,
    hint(position) { return reachable(position) ? `城市沙盘：${labels[current][1]} · 按 E / 互动切换` : ''; },
    interact(position) {
      if (!reachable(position)) return null;
      current = (current + 1) % labels.length; display();
      return { message: `城市沙盘：${labels[current][1]} · 按 E / 互动切换` };
    },
    update(delta, buildingVisible) {
      group.visible = buildingVisible;
      if (!group.visible) return;
      time += delta;
      if (current === 0) train.position.x = Math.sin(time * 0.65) * 1.5;
      if (current === 1) turbine.rotation.z = time * 1.4;
    },
  };
}
