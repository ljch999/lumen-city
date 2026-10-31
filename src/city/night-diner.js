import * as THREE from 'three';
import { PLAYER_RADIUS } from './navigation.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const SPHERE = new THREE.SphereGeometry(0.5, 12, 8);
const M = {
  paving: new THREE.MeshStandardMaterial({ color: 0x8c9993, roughness: 0.95 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xe4ded0, roughness: 0.78 }),
  darkFloor: new THREE.MeshStandardMaterial({ color: 0x354953, roughness: 0.8 }),
  wall: new THREE.MeshStandardMaterial({ color: 0xd9d9cb, roughness: 0.82 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x253943, roughness: 0.57, metalness: 0.24 }),
  panel: new THREE.MeshStandardMaterial({ color: 0x44636b, roughness: 0.62, metalness: 0.2 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x9ea9a5, roughness: 0.38, metalness: 0.65 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xb5dbd4, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, roughness: 0.18 }),
  window: new THREE.MeshStandardMaterial({ color: 0x537780, roughness: 0.32, metalness: 0.28, emissive: 0x33474b, emissiveIntensity: 0.12 }),
  leather: new THREE.MeshStandardMaterial({ color: 0x965b4f, roughness: 0.85 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x9c7558, roughness: 0.82 }),
  teal: new THREE.MeshStandardMaterial({ color: 0x69c9b9, emissive: 0x35b8a8, emissiveIntensity: 0.35, roughness: 0.5 }),
  warm: new THREE.MeshStandardMaterial({ color: 0xf2d6a5, emissive: 0xffad68, emissiveIntensity: 0.4, roughness: 0.5 }),
  foliage: new THREE.MeshStandardMaterial({ color: 0x57806a, roughness: 0.96 }),
  food: new THREE.MeshStandardMaterial({ color: 0xc88752, roughness: 0.9 }),
};
let exteriorSign, menuSign;

export function setNightDinerLighting(night) {
  M.window.emissiveIntensity = 0.12 + night * 0.4;
  M.teal.emissiveIntensity = 0.35 + night * 1.25;
  M.warm.emissiveIntensity = 0.4 + night * 0.75;
  if (exteriorSign) exteriorSign.emissiveIntensity = 0.3 + night * 1.1;
  if (menuSign) menuSign.emissiveIntensity = 0.15 + night * 0.55;
}

function builder(group) {
  const batches = new Map(), colliders = [], item = new THREE.Object3D();
  function part(geometry, material, x, y, z, w, h, d) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry);
    if (!materials.has(material)) materials.set(material, []);
    item.position.set(x, y, z); item.scale.set(w, h, d); item.updateMatrix();
    materials.get(material).push(item.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d) => part(BOX, material, x, y, z, w, h, d);
  const column = (material, x, y, z, w, h) => part(CYLINDER, material, x, y, z, w, h, w);
  const sphere = (material, x, y, z, w, h, d) => part(SPHERE, material, x, y, z, w, h, d);
  const solid = (x, z, w, d, top) => colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
    kind: 'building', cameraMaxY: top, flightMaxY: top });
  function finish() {
    for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
      const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
      matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = !material.transparent;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return colliders;
  }
  return { box, column, sphere, solid, finish };
}

function sign(draw, label) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(`星港餐厅无法创建${label}：Canvas 2D 不可用`);
  draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.6 });
}

function signs(group) {
  if (!exteriorSign) exteriorSign = sign((ctx) => {
    ctx.fillStyle = '#1a343d'; ctx.fillRect(0, 0, 1024, 256);
    ctx.fillStyle = '#75e2cb'; ctx.fillRect(38, 33, 14, 185);
    ctx.fillStyle = '#f5e8ce'; ctx.font = 'bold 94px sans-serif'; ctx.fillText('NIGHT  /  HARBOR', 82, 116);
    ctx.fillStyle = '#9fd7cd'; ctx.font = '32px sans-serif'; ctx.fillText('DINER  ·  COFFEE  ·  ALL DAY', 88, 187);
  }, '门头标识');
  if (!menuSign) menuSign = sign((ctx) => {
    ctx.fillStyle = '#27434b'; ctx.fillRect(0, 0, 1024, 256);
    ctx.fillStyle = '#82e0cb'; ctx.font = 'bold 47px sans-serif'; ctx.fillText('NIGHT HARBOR  /  MENU', 35, 66);
    ctx.fillStyle = '#e6eee4'; ctx.font = '32px sans-serif';
    ctx.fillText('COFFEE     TEA     BAKERY', 38, 132);
    ctx.fillText('NOODLES   SOUP   RICE BOWL', 38, 193);
  }, '菜单');
  const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(9.1, 1.15), exteriorSign);
  signMesh.position.set(-2.7, 4.25, 9.49); signMesh.name = 'night diner entrance sign'; group.add(signMesh);
  const menu = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 1.38), menuSign);
  menu.position.set(0, 3.12, -7.88); menu.name = 'night diner menu'; group.add(menu);
}

function shell(b) {
  b.box(M.paving, 0, -0.02, 0, 23, 0.04, 23);
  b.box(M.floor, 0, 0.012, -0.15, 20.4, 0.024, 18.3);
  for (let x = -9; x <= 9; x += 1.5) for (let z = -8.25; z <= 8.25; z += 1.5) {
    if ((Math.round((x + 9) / 1.5) + Math.round((z + 8.25) / 1.5)) % 2 === 0) b.box(M.darkFloor, x, 0.029, z, 1.48, 0.01, 1.48);
  }
  b.box(M.wall, 0, 2.35, -9.2, 20.6, 4.7, 0.2); b.solid(0, -9.2, 20.6, 0.2, 4.7);
  for (const side of [-1, 1]) {
    b.box(M.wall, side * 10.2, 2.35, -5.2, 0.2, 4.7, 8);
    b.box(M.glass, side * 10.2, 2.35, 3.9, 0.08, 4.7, 10.2);
    b.solid(side * 10.2, -0.6, 0.2, 17.3, 4.7);
    for (const z of [-1, 1.4, 3.8, 6.2, 8.8]) b.box(M.metal, side * 10.2, 2.35, z, 0.15, 4.7, 0.11);
    b.box(M.dark, side * 10.2, 0.22, 3.9, 0.22, 0.44, 10.2);
    b.box(M.glass, side * 6, 2.3, 9, 8.1, 4.1, 0.08);
    b.solid(side * 6, 9, 8.1, 0.18, 4.7);
    for (const dx of [-3.95, -2, 0, 2, 3.95]) b.box(M.metal, side * 6 + dx, 2.3, 9.04, 0.1, 4.2, 0.16);
    b.box(M.dark, side * 6, 0.22, 9.04, 8.1, 0.44, 0.18);
  }
  for (const x of [-1.95, 1.95]) b.box(M.metal, x, 1.9, 9.03, 0.12, 3.8, 0.18);
  for (const side of [-1, 1]) {
    b.box(M.glass, side * 2.75, 1.65, 9.17, 1.6, 3.1, 0.06);
    b.box(M.metal, side * 1.96, 1.65, 9.21, 0.06, 3.1, 0.08);
    b.box(M.metal, side * 2.15, 1.5, 9.25, 0.06, 0.55, 0.1);
  }
  b.box(M.dark, 0, 3.86, 9.03, 3.85, 0.14, 0.2);
  b.box(M.wall, 0, 4.48, 9.05, 20.6, 0.45, 0.24);
  b.box(M.dark, 0, 4.8, -0.1, 20.8, 0.28, 18.5);
  b.box(M.panel, 0, 4.96, -0.1, 20.9, 0.06, 18.6);
  b.box(M.teal, 0, 4.98, 9.2, 20.8, 0.08, 0.09);
  b.box(M.dark, 0, 3.92, 9.95, 12.4, 0.2, 2);
  b.box(M.teal, 0, 3.8, 10.94, 12.2, 0.045, 0.08);
  for (const x of [-5.9, 5.9]) {
    b.column(M.metal, x, 1.9, 10.7, 0.2, 3.8);
    b.solid(x, 10.7, 0.24, 0.24, 3.8);
  }
  for (const x of [-6, 0, 6]) for (const z of [-6, -2, 2, 6]) b.box(M.warm, x, 4.62, z, 2.2, 0.04, 0.15);
  b.box(M.panel, 3.8, 7.0, -6.4, 12.8, 4.1, 5.4);
  for (const x of [-1.5, 1, 3.5, 6, 8.5]) {
    b.box(M.window, x, 6.9, -3.66, 1.8, 2.8, 0.06);
    b.box(M.metal, x, 5.45, -3.61, 1.9, 0.08, 0.08);
  }
  b.box(M.dark, 3.8, 9.12, -6.4, 13, 0.18, 5.6);
  b.box(M.teal, 3.8, 9.15, -3.57, 12.8, 0.07, 0.07);
  for (const x of [-6.5, -3.3]) {
    b.box(M.dark, x, 5.15, -5.5, 2, 0.45, 2.2);
    b.box(M.metal, x, 5.42, -5.5, 1.8, 0.12, 2);
  }
  b.box(M.dark, 8.6, 6.5, 9.05, 2.2, 5.6, 0.35);
  b.box(M.teal, 8.6, 6.5, 9.24, 1.8, 5.1, 0.07);
  for (const y of [4.65, 5.55, 6.45, 7.35, 8.25]) b.box(M.warm, 8.6, y, 9.29, 1.25, 0.12, 0.06);
}

function furnishings(b) {
  b.box(M.dark, 0, 0.55, -4.9, 12.3, 1.1, 1.3);
  b.box(M.wood, 0, 1.15, -4.9, 12.6, 0.1, 1.45);
  b.box(M.teal, 0, 0.24, -4.22, 12, 0.045, 0.04);
  b.solid(0, -4.9, 12.6, 1.45, 1.35);
  b.box(M.dark, 0, 1.42, -4.8, 0.8, 0.45, 0.12);
  b.box(M.window, 0, 1.42, -4.72, 0.68, 0.32, 0.03);
  b.column(M.floor, 0.75, 1.28, -4.65, 0.25, 0.18);
  b.box(M.metal, -5.45, 1.5, -4.95, 1.15, 0.7, 0.85);
  b.box(M.dark, -5.45, 1.51, -4.49, 0.95, 0.5, 0.06);
  for (const x of [-5.72, -5.2]) {
    b.column(M.metal, x, 1.37, -4.43, 0.09, 0.2);
    b.column(M.floor, x, 1.24, -4.42, 0.22, 0.16);
  }
  b.box(M.glass, 5.1, 1.52, -4.85, 1.8, 0.6, 0.9);
  b.box(M.metal, 5.1, 1.21, -4.85, 1.9, 0.08, 1);
  for (const x of [4.6, 5.1, 5.6]) b.column(M.food, x, 1.31, -4.85, 0.3, 0.12);
  b.box(M.glass, 0, 2.0, -7.95, 18.4, 3.7, 0.1);
  b.solid(0, -7.95, 18.4, 0.12, 4.2);
  for (const x of [-8.8, -6.6, -4.4, -2.2, 0, 2.2, 4.4, 6.6, 8.8]) b.box(M.metal, x, 2.0, -7.9, 0.08, 3.7, 0.12);
  for (const x of [-7, -4, -1, 2, 5, 8]) {
    b.box(M.metal, x, 0.7, -8.7, 2.5, 1.4, 0.8);
    b.box(M.dark, x, 1.43, -8.7, 2.4, 0.08, 0.75);
    for (const dx of [-0.7, 0, 0.7]) b.column(M.food, x + dx, 1.55, -8.7, 0.24, 0.18);
  }
  b.box(M.metal, 0, 3.9, -8.6, 16.8, 0.25, 1);
  for (const x of [-7, -4, -1, 2, 5, 8]) b.box(M.dark, x, 3.7, -8.4, 2.2, 0.12, 0.32);
  for (const side of [-1, 1]) for (const z of [-1.5, 6.4]) {
    const x = side * 6.8;
    b.box(M.wood, x, 0.78, z, 2.2, 0.12, 1.3);
    b.column(M.metal, x, 0.39, z, 0.18, 0.75);
    b.solid(x, z, 2.2, 1.3, 0.86);
    for (const dz of [-1.9, 1.3]) {
      b.box(M.leather, x, 0.44, z + dz, 2.3, 0.28, 0.7);
      b.box(M.leather, x, 0.9, z + dz + Math.sign(dz) * 0.32, 2.3, 0.9, 0.14);
      b.box(M.dark, x, 0.19, z + dz, 2.2, 0.35, 0.6);
      b.solid(x, z + dz, 2.3, 0.78, 1.35);
    }
    b.column(M.floor, x - 0.4, 0.88, z, 0.42, 0.05);
    b.column(M.food, x - 0.4, 0.94, z, 0.2, 0.08);
    b.column(M.floor, x + 0.5, 0.93, z + 0.12, 0.18, 0.24);
  }
  for (const x of [-8.7, 8.7]) {
    b.column(M.dark, x, 0.35, 7.6, 0.7, 0.7);
    b.column(M.wood, x, 0.95, 7.6, 0.08, 0.8);
    b.sphere(M.foliage, x, 1.55, 7.6, 0.9, 1.1, 0.9);
    b.solid(x, 7.6, 0.75, 0.75, 2.1);
  }
}

export function dinerLayeredArea(x, z) {
  return Math.abs(x) <= 10.5 + PLAYER_RADIUS && z >= -9.4 - PLAYER_RADIUS && z <= 11 + PLAYER_RADIUS;
}

export function dinerWalkSurface(x, z, feet) {
  const roof = Math.abs(x) <= 10.5 + PLAYER_RADIUS && z >= -9.4 - PLAYER_RADIUS && z <= 9.2 + PLAYER_RADIUS && feet + 0.2 >= 4.99;
  const canopy = Math.abs(x) <= 6.2 + PLAYER_RADIUS && z >= 8.95 - PLAYER_RADIUS && z <= 10.95 + PLAYER_RADIUS && feet + 0.2 >= 4.02;
  return roof || canopy ? null : 0;
}

export function createNightDiner() {
  const group = new THREE.Group(); group.name = 'Night Harbor diner';
  const b = builder(group);
  shell(b); furnishings(b); signs(group);
  const light = new THREE.PointLight(0xffd8ac, 72, 25, 2);
  light.name = 'night diner interior light'; light.position.set(0, 4.15, 0); group.add(light);
  const layer = (x, z, w, d, minY, maxY) => ({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
    minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind: 'building' });
  return {
    group, colliders: b.finish(), width: 23, depth: 23, height: 9.3,
    layerColliders: [layer(0, -0.1, 20.9, 18.6, 4.66, 4.99), layer(0, 9.95, 12.4, 2, 3.82, 4.02),
      layer(3.8, -6.4, 13, 5.6, 4.99, 9.25), layer(8.6, 9.05, 2.2, 0.35, 4.7, 9.3),
      ...[-6.5, -3.3].map((x) => layer(x, -5.5, 2, 2.2, 4.99, 5.5))],
    shelters: [{ x: 0, y: 4.8, z: -0.1, w: 20.9, h: 0.36, d: 18.6 }, { x: 0, y: 3.92, z: 9.95, w: 12.4, h: 0.2, d: 2 },
      { x: 3.8, y: 9.12, z: -6.4, w: 13, h: 0.18, d: 5.6 }],
    entrances: [{ axis: 'z', side: 1, offset: 9, width: 3.85 }],
    routes: [
      { points: [{ x: -0.8, z: 13.5 }, { x: -0.8, z: 5.4 }, { x: -6.8, z: 5.4 }, { x: -6.8, z: 5.28 }], capacity: 1, pauseEnd: 14, seat: true },
      { points: [{ x: 0.8, z: 13.5 }, { x: 0.8, z: 5.4 }, { x: 6.8, z: 5.4 }, { x: 6.8, z: 5.28 }], capacity: 1, pauseEnd: 14, seat: true },
      { points: [{ x: 0, z: 13.5 }, { x: 0, z: 5.5 }, { x: 0, z: -3.55 }], capacity: 1, pauseEnd: 8 },
    ],
  };
}

export function createNightDinerProxy() {
  const box = (palette, x, y, z, w, h, d) => ({ shape: 'box', palette, x, y, z, w, h, d });
  return [box('forecourt', 0, -0.02, 0, 23, 0.04, 23), box('glass', 0, 2.35, -0.1, 20.5, 4.7, 18.4),
    box('roof', 0, 4.8, -0.1, 20.8, 0.28, 18.5), box('glass', 3.8, 7, -6.4, 12.8, 4.1, 5.4),
    box('roof', 3.8, 9.12, -6.4, 13, 0.18, 5.6), box('innovationAccent', 3.8, 9.15, -3.57, 12.8, 0.07, 0.07),
    box('roof', 0, 3.92, 9.95, 12.4, 0.2, 2), box('innovationAccent', 8.6, 6.5, 9.05, 2.2, 5.6, 0.35)];
}
