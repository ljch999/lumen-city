import * as THREE from 'three';
import { PLAYER_RADIUS } from './navigation.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const COLUMN = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const LEAF = new THREE.SphereGeometry(1, 10, 8);
const M = {
  paving: new THREE.MeshStandardMaterial({ color: 0x9aa8a1, roughness: 0.95 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xd2d4c9, roughness: 0.83 }),
  seam: new THREE.MeshStandardMaterial({ color: 0x8b9b94, roughness: 0.94 }),
  wall: new THREE.MeshStandardMaterial({ color: 0xd8ded4, roughness: 0.79 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x263f47, roughness: 0.56, metalness: 0.3 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x9aada9, roughness: 0.4, metalness: 0.6 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xb3ded7, transparent: true, opacity: 0.23, depthWrite: false, side: THREE.DoubleSide, roughness: 0.2 }),
  window: new THREE.MeshStandardMaterial({ color: 0x557c84, emissive: 0x385e60, emissiveIntensity: 0.08, roughness: 0.33, metalness: 0.3 }),
  accent: new THREE.MeshStandardMaterial({ color: 0x65c6b3, emissive: 0x42b5a5, emissiveIntensity: 0.2, roughness: 0.5 }),
  screen: new THREE.MeshStandardMaterial({ color: 0x8bd7c8, emissive: 0x55bead, emissiveIntensity: 0.3, roughness: 0.45 }),
  light: new THREE.MeshStandardMaterial({ color: 0xf4efd5, emissive: 0xffd9a0, emissiveIntensity: 0.35, roughness: 0.5 }),
  wood: new THREE.MeshStandardMaterial({ color: 0xa67e5b, roughness: 0.88 }),
  parcel: new THREE.MeshStandardMaterial({ color: 0xc79d70, roughness: 0.9 }),
  tape: new THREE.MeshStandardMaterial({ color: 0xe5d2ad, roughness: 0.85 }),
  foliage: new THREE.MeshStandardMaterial({ color: 0x5d886b, roughness: 0.96 }),
  solar: new THREE.MeshStandardMaterial({ color: 0x2f576a, roughness: 0.5, metalness: 0.3 }),
};
let signMaterial, guideMaterial;

export function setParcelCenterLighting(night) {
  M.window.emissiveIntensity = 0.08 + night * 0.45;
  M.accent.emissiveIntensity = 0.2 + night * 0.95;
  M.screen.emissiveIntensity = 0.3 + night * 0.65;
  M.light.emissiveIntensity = 0.35 + night * 1.0;
  if (signMaterial) signMaterial.emissiveIntensity = 0.16 + night * 0.7;
  if (guideMaterial) guideMaterial.emissiveIntensity = 0.12 + night * 0.5;
}

function builder(group) {
  const batches = new Map(), colliders = [], item = new THREE.Object3D();
  function part(geometry, material, x, y, z, w, h, d) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const byMaterial = batches.get(geometry);
    if (!byMaterial.has(material)) byMaterial.set(material, []);
    item.position.set(x, y, z); item.scale.set(w, h, d); item.updateMatrix();
    byMaterial.get(material).push(item.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d) => part(BOX, material, x, y, z, w, h, d);
  const column = (material, x, y, z, w, h) => part(COLUMN, material, x, y, z, w, h, w);
  const leaf = (x, y, z, w, h, d) => part(LEAF, M.foliage, x, y, z, w, h, d);
  const solid = (x, z, w, d, top) => colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
    kind: 'building', cameraMaxY: top, flightMaxY: top });
  function finish() {
    for (const [geometry, byMaterial] of batches) for (const [material, matrices] of byMaterial) {
      const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
      matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = !material.transparent;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return colliders;
  }
  return { box, column, leaf, solid, finish };
}

function sign(draw, purpose) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(`城市驿站无法创建${purpose}：Canvas 2D 不可用`);
  draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.16, roughness: 0.65 });
}

function addSigns(group) {
  if (!signMaterial) signMaterial = sign((ctx) => {
    ctx.fillStyle = '#1c4147'; ctx.fillRect(0, 0, 1024, 256);
    ctx.fillStyle = '#70d6c2'; ctx.fillRect(32, 35, 15, 186);
    ctx.fillStyle = '#edf4e8'; ctx.font = 'bold 80px sans-serif'; ctx.fillText('STAR  /  PARCEL HUB', 80, 112);
    ctx.fillStyle = '#b2dccc'; ctx.font = '31px sans-serif'; ctx.fillText('SEND  ·  COLLECT  ·  COMMUNITY', 84, 179);
  }, '入口标识');
  if (!guideMaterial) guideMaterial = sign((ctx) => {
    ctx.fillStyle = '#1d4149'; ctx.fillRect(0, 0, 1024, 256);
    ctx.fillStyle = '#76ddc8'; ctx.font = 'bold 38px sans-serif'; ctx.fillText('CITY PARCEL SERVICE', 45, 57);
    ctx.fillStyle = '#e8f2e9'; ctx.font = 'bold 48px sans-serif'; ctx.fillText('COUNTER     /     LOCKERS', 45, 132);
    ctx.fillStyle = '#bddbd0'; ctx.font = '27px sans-serif'; ctx.fillText('PACK HERE     ·     COLLECT HERE', 48, 204);
  }, '室内导览');
  const exterior = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 1.25), signMaterial);
  exterior.name = 'parcel hub entrance sign'; exterior.position.set(0, 4.32, 11.23); group.add(exterior);
  const guide = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.3), guideMaterial);
  guide.name = 'parcel hub information display'; guide.position.set(-5, 3.15, -3.55); group.add(guide);
}

function shell(b) {
  b.box(M.paving, 0, -0.02, 0, 23, 0.04, 23);
  b.box(M.floor, 0, 0.012, -0.5, 20, 0.024, 19);
  for (const x of [-8, -4, 0, 4, 8]) b.box(M.seam, x, 0.027, -0.5, 0.024, 0.006, 18.9);
  for (const z of [-8, -4, 0, 4, 8]) b.box(M.seam, 0, 0.028, z, 19.9, 0.006, 0.024);
  for (const x of [-10, 10]) {
    b.box(M.glass, x, 2.5, -0.5, 0.1, 5, 19);
    b.solid(x, -0.5, 0.2, 19, 5);
    for (const z of [-9.8, -6.5, -3.2, 0.1, 3.4, 6.7, 8.8]) b.box(M.metal, x, 2.5, z, 0.14, 5, 0.1);
    b.box(M.dark, x, 0.14, -0.5, 0.2, 0.28, 19);
  }
  b.box(M.wall, 0, 2.5, -9.95, 20.2, 5, 0.2); b.solid(0, -9.95, 20.2, 0.2, 5);
  for (const x of [-6.1, 6.1]) {
    b.box(M.glass, x, 2.5, 9, 7.8, 5, 0.1); b.solid(x, 9, 7.8, 0.2, 5);
    for (const offset of [-3.85, -1.9, 0, 1.9, 3.85]) b.box(M.metal, x + offset, 2.5, 9, 0.1, 5, 0.16);
  }
  for (const x of [-2.18, 2.18]) b.box(M.metal, x, 1.85, 9.02, 0.12, 3.7, 0.2);
  b.box(M.dark, 0, 3.78, 9.02, 4.3, 0.17, 0.2);
  b.box(M.dark, 0, 5.15, -0.5, 20.4, 0.3, 19);
  b.box(M.metal, 0, 5.33, -0.5, 20.5, 0.06, 19.1);
  b.box(M.dark, 0, 4.2, 10, 12, 0.24, 2.4);
  b.box(M.accent, 0, 4.06, 11.16, 11.8, 0.05, 0.08);
  for (const x of [-5.7, 5.7]) {
    b.column(M.metal, x, 2.05, 10.8, 0.24, 4.1);
    b.solid(x, 10.8, 0.3, 0.3, 4.1);
  }
  for (const x of [-6.5, 0, 6.5]) for (const z of [-7.2, -2, 3.2, 7.2]) b.box(M.light, x, 4.96, z, 1.8, 0.04, 0.15);
}

function tower(b) {
  b.box(M.dark, 0, 9.55, -6.8, 16.8, 8.5, 6.4);
  for (let x = -7.4; x <= 7.4; x += 2.1) for (let y = 6.4; y <= 13; y += 2.2) {
    b.box(M.window, x, y, -3.57, 1.55, 1.65, 0.08);
    b.box(M.metal, x, y - 0.84, -3.52, 1.7, 0.06, 0.07);
  }
  for (const x of [-8.46, 8.46]) {
    for (let z = -9.4; z <= -4.3; z += 1.7) for (let y = 6.4; y <= 13; y += 2.2) b.box(M.window, x, y, z, 0.08, 1.65, 1.25);
    b.box(M.metal, x, 9.55, -6.8, 0.12, 8.6, 6.5);
  }
  b.box(M.metal, 0, 13.9, -6.8, 17, 0.22, 6.6);
  b.box(M.accent, 0, 13.8, -3.48, 16.7, 0.1, 0.08);
  for (const x of [-5.6, 0, 5.6]) for (const z of [0.4, 4.3]) {
    b.box(M.metal, x, 5.43, z, 3.3, 0.08, 2.7);
    b.box(M.solar, x, 5.49, z, 3.12, 0.04, 2.5);
    for (const dx of [-0.78, 0, 0.78]) b.box(M.metal, x + dx, 5.515, z, 0.025, 0.01, 2.45);
  }
  b.column(M.metal, 6.6, 14.45, -8.6, 0.12, 1);
  b.column(M.accent, 6.6, 14.95, -8.6, 0.22, 0.12);
}

function packageBox(b, x, y, z, w, h, d) {
  b.box(M.parcel, x, y, z, w, h, d);
  b.box(M.tape, x, y + h / 2 + 0.006, z, w * 0.15, 0.012, d * 0.98);
  b.box(M.floor, x, y + 0.02, z + d / 2 + 0.006, w * 0.34, h * 0.28, 0.012);
}

function furnishings(b) {
  for (const x of [-1.25, 1.25]) for (let z = 3; z <= 8; z += 0.8) b.box(M.accent, x, 0.036, z, 0.055, 0.012, 0.52);
  b.box(M.glass, 0, 1.8, -3.7, 19.8, 3.6, 0.1); b.solid(0, -3.7, 19.8, 0.16, 3.6);
  for (const x of [-9.8, -6.5, -3.2, 0.1, 3.4, 6.7, 9.8]) b.box(M.metal, x, 1.8, -3.68, 0.08, 3.6, 0.12);
  b.box(M.dark, -4.9, 0.58, -1.8, 5, 1.16, 1.2);
  b.box(M.floor, -4.9, 1.2, -1.8, 5.15, 0.08, 1.3);
  b.box(M.accent, -4.9, 0.65, -1.17, 4.4, 0.08, 0.025);
  b.solid(-4.9, -1.8, 5.15, 1.3, 1.7);
  for (const x of [-6.3, -3.6]) {
    b.box(M.dark, x, 1.46, -1.78, 0.8, 0.45, 0.08);
    b.box(M.screen, x, 1.46, -1.72, 0.68, 0.33, 0.03);
    b.box(M.metal, x, 1.23, -1.78, 0.08, 0.12, 0.08);
  }
  b.box(M.dark, 8.8, 1.35, 1.5, 1.7, 2.7, 7);
  b.solid(8.7, 1.5, 1.9, 7, 2.7);
  for (let z = -1.4; z <= 4.5; z += 1.15) for (const y of [0.48, 1.22, 1.96]) {
    b.box(M.metal, 7.92, y, z, 0.06, 0.62, 1.02);
    b.box(M.wall, 7.88, y, z, 0.025, 0.54, 0.92);
    b.box(M.dark, 7.85, y - 0.13, z + 0.28, 0.02, 0.05, 0.13);
  }
  b.box(M.dark, 7.83, 1.42, 1.5, 0.08, 0.6, 0.8);
  b.box(M.screen, 7.78, 1.42, 1.5, 0.025, 0.48, 0.67);
  b.box(M.wood, -5.6, 0.73, 4.2, 3.5, 0.12, 1.25);
  for (const x of [-7, -4.2]) for (const z of [3.75, 4.65]) b.box(M.metal, x, 0.35, z, 0.08, 0.7, 0.08);
  b.solid(-5.6, 4.2, 3.5, 1.25, 1.15);
  packageBox(b, -6.2, 0.94, 4.2, 0.72, 0.3, 0.58);
  b.box(M.tape, -4.8, 0.82, 4.25, 0.65, 0.06, 0.45);
  b.box(M.dark, -7.6, 0.36, 6.6, 3.2, 0.55, 0.9);
  b.box(M.wall, -7.6, 0.68, 6.6, 3.2, 0.12, 0.9);
  b.solid(-7.6, 6.6, 3.2, 0.9, 0.74);
  for (const x of [-3.1, 3.1]) {
    b.column(M.wall, x, 0.35, 7.8, 0.7, 0.7);
    b.column(M.wood, x, 0.85, 7.8, 0.08, 0.5);
    b.leaf(x, 1.35, 7.8, 0.45, 0.62, 0.4);
    b.solid(x, 7.8, 0.75, 0.75, 1.97);
  }
  for (const x of [-6.8, 6.8]) {
    b.box(M.dark, x, 1.4, -9.15, 4.5, 2.8, 0.12);
    for (const dx of [-2.2, 2.2]) for (const z of [-9.1, -7.8]) b.box(M.metal, x + dx, 1.4, z, 0.1, 2.8, 0.1);
    for (const y of [0.3, 1.1, 1.9, 2.7]) b.box(M.metal, x, y, -8.5, 4.4, 0.08, 1.45);
    for (const dx of [-1.4, 0, 1.4]) for (const y of [0.65, 1.45, 2.25]) packageBox(b, x + dx, y, -8.3, 0.95, 0.55, 0.75);
  }
  b.box(M.metal, 0, 0.75, -6.5, 8.2, 0.22, 1.6);
  b.box(M.dark, 0, 0.88, -6.5, 8, 0.08, 1.45);
  for (const x of [-3, -1.5, 0, 1.5, 3]) packageBox(b, x, 1.18, -6.5, 0.8, 0.52, 0.65);
  for (const z of [-7.28, -5.72]) b.box(M.metal, 1, 1.48, z, 0.12, 1.2, 0.12);
  b.box(M.dark, 1, 2.1, -6.5, 0.18, 0.16, 1.68);
  b.box(M.screen, 1, 2, -6.5, 0.12, 0.035, 1.5);
}

export function parcelLayeredArea(x, z) {
  return Math.abs(x) <= 10.25 + PLAYER_RADIUS && z >= -10.05 - PLAYER_RADIUS && z <= 11.2 + PLAYER_RADIUS;
}

export function parcelWalkSurface(x, z, feet) {
  const roof = Math.abs(x) <= 10.25 + PLAYER_RADIUS && z >= -10.05 - PLAYER_RADIUS && z <= 9 + PLAYER_RADIUS && feet + 0.2 >= 5.36;
  const canopy = Math.abs(x) <= 6 + PLAYER_RADIUS && z >= 8.8 - PLAYER_RADIUS && z <= 11.2 + PLAYER_RADIUS && feet + 0.2 >= 4.32;
  return roof || canopy ? null : 0;
}

export function createParcelCenter() {
  const group = new THREE.Group(); group.name = 'Star parcel hub';
  const b = builder(group);
  shell(b); tower(b); furnishings(b); addSigns(group);
  const light = new THREE.PointLight(0xffe4bc, 68, 24, 2);
  light.name = 'parcel hub interior light'; light.position.set(0, 4.4, 0); group.add(light);
  const layer = (x, z, w, d, minY, maxY) => ({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
    minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind: 'building' });
  return {
    group, colliders: b.finish(), width: 23, depth: 23, height: 15.01,
    layerColliders: [layer(0, -0.5, 20.5, 19.1, 5, 5.36), layer(0, 10, 12, 2.4, 4.08, 4.32), layer(0, -6.8, 17, 6.6, 5.3, 14.01),
      ...[-5.6, 0, 5.6].flatMap((x) => [0.4, 4.3].map((z) => layer(x, z, 3.3, 2.7, 5.39, 5.52))), layer(6.6, -8.6, 0.22, 0.22, 13.95, 15.01)],
    shelters: [{ x: 0, y: 5.18, z: -0.5, w: 20.5, h: 0.36, d: 19.1 }, { x: 0, y: 4.2, z: 10, w: 12, h: 0.24, d: 2.4 }],
    entrances: [{ axis: 'z', side: 1, offset: 9, width: 4.2 }],
    routes: [
      { points: [{ x: -0.8, z: 13.8 }, { x: -0.8, z: 5.2 }, { x: -0.8, z: 2 }, { x: -4.8, z: 2 }, { x: -4.8, z: -0.65 }], capacity: 1, pauseEnd: 8 },
      { points: [{ x: 0.8, z: 13.8 }, { x: 0.8, z: 5.8 }, { x: 7, z: 5.8 }, { x: 7, z: 1.5 }], capacity: 1, pauseEnd: 10 },
    ],
  };
}

export function createParcelCenterProxy() {
  const box = (palette, x, y, z, w, h, d) => ({ shape: 'box', palette, x, y, z, w, h, d });
  return [box('forecourt', 0, -0.02, 0, 23, 0.04, 23), box('glass', 0, 2.5, -0.5, 20, 5, 19),
    box('roof', 0, 5.15, -0.5, 20.4, 0.3, 19), box('glass', 0, 9.55, -6.8, 16.8, 8.5, 6.4),
    box('roof', 0, 13.9, -6.8, 17, 0.22, 6.6), box('innovationAccent', 0, 13.8, -3.48, 16.7, 0.1, 0.08),
    box('innovationAccent', 6.6, 14.45, -8.6, 0.22, 1.12, 0.22),
    box('roof', 0, 4.2, 10, 12, 0.24, 2.4)];
}
