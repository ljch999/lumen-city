import * as THREE from 'three';
import { PLAYER_RADIUS } from './navigation.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const ROUND = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
const SPHERE = new THREE.SphereGeometry(1, 12, 8);
const RING = new THREE.TorusGeometry(0.5, 0.025, 4, 24);
const M = {
  paving: new THREE.MeshStandardMaterial({ color: 0xa6a8a6, roughness: 0.96 }),
  floor: new THREE.MeshStandardMaterial({ color: 0x3d4650, roughness: 0.82 }),
  tile: new THREE.MeshStandardMaterial({ color: 0x606c74, roughness: 0.87 }),
  wall: new THREE.MeshStandardMaterial({ color: 0x6b777a, roughness: 0.86 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x182632, roughness: 0.65, metalness: 0.15 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x7b8b91, roughness: 0.43, metalness: 0.65 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xbe9675, roughness: 0.47, metalness: 0.55 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xb3d8db, transparent: true, opacity: 0.23, depthWrite: false, side: THREE.DoubleSide, roughness: 0.23 }),
  window: new THREE.MeshStandardMaterial({ color: 0x54717a, roughness: 0.35, metalness: 0.25, emissive: 0x496370, emissiveIntensity: 0.08 }),
  warm: new THREE.MeshStandardMaterial({ color: 0xf4d8aa, emissive: 0xffbc76, emissiveIntensity: 0.35, roughness: 0.5 }),
  cyan: new THREE.MeshStandardMaterial({ color: 0x65ddd2, emissive: 0x32bdb6, emissiveIntensity: 0.25, roughness: 0.42 }),
  violet: new THREE.MeshStandardMaterial({ color: 0xc39ae4, emissive: 0x8b52d0, emissiveIntensity: 0.28, roughness: 0.46 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x8b5f47, roughness: 0.85 }),
  seat: new THREE.MeshStandardMaterial({ color: 0x605266, roughness: 0.92 }),
  cream: new THREE.MeshStandardMaterial({ color: 0xe3e0d7, roughness: 0.65 }),
  instrument: new THREE.MeshStandardMaterial({ color: 0x713e49, roughness: 0.45, metalness: 0.2 }),
};
let facadeMaterial, stageMaterial, menuMaterial;

export function setResonanceHallLighting(night) {
  M.window.emissiveIntensity = 0.08 + night * 0.35;
  M.warm.emissiveIntensity = 0.35 + night * 0.85;
  M.cyan.emissiveIntensity = 0.25 + night * 0.95;
  M.violet.emissiveIntensity = 0.28 + night * 1.1;
  if (facadeMaterial) facadeMaterial.emissiveIntensity = 0.2 + night * 0.7;
  if (stageMaterial) stageMaterial.emissiveIntensity = 0.25 + night * 0.55;
  if (menuMaterial) menuMaterial.emissiveIntensity = 0.18 + night * 0.55;
}

function builder(group) {
  const batches = new Map(), colliders = [], item = new THREE.Object3D();
  function part(geometry, material, x, y, z, w, h, d, rotation = 0, pitch = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const byMaterial = batches.get(geometry);
    if (!byMaterial.has(material)) byMaterial.set(material, []);
    item.position.set(x, y, z); item.scale.set(w, h, d); item.rotation.set(pitch, 0, rotation); item.updateMatrix();
    byMaterial.get(material).push(item.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d, rotation) => part(BOX, material, x, y, z, w, h, d, rotation);
  const round = (material, x, y, z, w, h) => part(ROUND, material, x, y, z, w, h, w);
  const disc = (material, x, y, z, w, d) => part(ROUND, material, x, y, z, w, d, w, 0, Math.PI / 2);
  const sphere = (material, x, y, z, w, h, d) => part(SPHERE, material, x, y, z, w, h, d);
  const ring = (material, x, y, z, size) => part(RING, material, x, y, z, size, size, size, 0, Math.PI / 2);
  const uprightRing = (material, x, y, z, size) => part(RING, material, x, y, z, size, size, size);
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
  return { box, round, disc, sphere, ring, uprightRing, solid, finish };
}

function sign(draw, label) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(`音乐现场馆无法创建${label}：Canvas 2D 不可用`);
  draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.2, roughness: 0.65 });
}

function addSigns(group) {
  if (!facadeMaterial) facadeMaterial = sign((ctx) => {
    ctx.fillStyle = '#172534'; ctx.fillRect(0, 0, 1024, 256);
    ctx.fillStyle = '#80e1d3'; ctx.fillRect(28, 31, 12, 194);
    ctx.fillStyle = '#f2f1eb'; ctx.font = 'bold 78px sans-serif'; ctx.fillText('RESONANCE', 72, 110);
    ctx.fillStyle = '#bba7da'; ctx.font = '36px sans-serif'; ctx.fillText('LIVE MUSIC  /  LUMEN CITY', 76, 178);
  }, '门头');
  if (!stageMaterial) stageMaterial = sign((ctx) => {
    ctx.fillStyle = '#182132'; ctx.fillRect(0, 0, 1024, 256);
    ctx.fillStyle = '#d3b4ed'; ctx.font = 'bold 74px sans-serif'; ctx.fillText('RESONANCE', 264, 114);
    ctx.fillStyle = '#78d6ce'; ctx.font = '30px sans-serif'; ctx.fillText('SOUND  /  LIGHT  /  CITY', 282, 172);
    for (let i = 0; i < 13; i += 1) {
      const h = 20 + (i % 5) * 19;
      ctx.fillStyle = i % 2 ? '#805b9c' : '#4d9d9d';
      ctx.fillRect(30 + i * 14, 128 - h / 2, 8, h);
      ctx.fillRect(814 + i * 14, 128 - h / 2, 8, h);
    }
  }, '舞台屏幕');
  if (!menuMaterial) menuMaterial = sign((ctx) => {
    ctx.fillStyle = '#1b2c37'; ctx.fillRect(0, 0, 1024, 256);
    ctx.fillStyle = '#7adbd0'; ctx.font = 'bold 37px sans-serif'; ctx.fillText('WELCOME  /  TICKETS', 45, 63);
    ctx.fillStyle = '#edf2ed'; ctx.font = '42px sans-serif'; ctx.fillText('LIVE MUSIC  ·  CITY NIGHTS', 45, 130);
    ctx.fillStyle = '#b7c8cc'; ctx.font = '28px sans-serif'; ctx.fillText('ENTRANCE  /  MERCHANDISE', 45, 204);
  }, '售票指示');
  const facade = new THREE.Mesh(new THREE.PlaneGeometry(12.8, 2.3), facadeMaterial);
  facade.name = 'resonance hall facade sign'; facade.position.set(0, 8.22, 9.16); group.add(facade);
  const stage = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.25), stageMaterial);
  stage.name = 'resonance hall stage screen'; stage.position.set(0, 4.55, -9.83); group.add(stage);
  const menu = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.95), menuMaterial);
  menu.name = 'resonance hall ticket guide'; menu.position.set(-7, 3.4, 3.94); group.add(menu);
}

function architecture(b) {
  b.box(M.paving, 0, -0.025, 0, 25, 0.05, 25);
  b.box(M.floor, 0, 0.012, -0.5, 22, 0.024, 19);
  for (const x of [-8, -4, 0, 4, 8]) b.box(M.tile, x, 0.027, -0.5, 0.025, 0.006, 18.8);
  for (const z of [-8, -4, 0, 4, 8]) b.box(M.tile, 0, 0.028, z, 21.8, 0.006, 0.025);
  for (const x of [-10.95, 10.95]) {
    b.box(M.wall, x, 3.45, -0.5, 0.18, 6.9, 19);
    b.solid(x, -0.5, 0.2, 19, 6.9);
    for (const z of [-8.8, -6.3, -3.8, -1.3, 1.2, 3.7, 6.2, 8.7]) {
      b.box(M.dark, x * 0.985, 3.3, z, 0.06, 5.8, 0.9);
      b.box(M.brass, x * 1.01, 3.4, z, 0.12, 6.7, 0.12);
    }
  }
  b.box(M.wall, 0, 3.45, -9.95, 22, 6.9, 0.2); b.solid(0, -9.95, 22, 0.2, 6.9);
  for (const x of [-6.7, 6.7]) {
    b.box(M.glass, x, 3.2, 9, 8.5, 6.4, 0.1); b.solid(x, 9, 8.5, 0.2, 6.4);
    for (const dx of [-4.15, -2.1, 0, 2.1, 4.15]) b.box(M.metal, x + dx, 3.2, 9.02, 0.09, 6.4, 0.13);
    b.box(M.dark, x, 0.16, 9.04, 8.5, 0.32, 0.16);
  }
  for (const x of [-2.42, 2.42]) b.box(M.brass, x, 1.9, 9.03, 0.14, 3.8, 0.2);
  b.box(M.dark, 0, 3.9, 9.03, 4.8, 0.18, 0.2);
  b.box(M.glass, 0, 5.2, 9.03, 4.8, 2.4, 0.1);
  b.box(M.dark, 0, 6.6, 9.03, 22, 0.4, 0.2);
  b.box(M.dark, 0, 6.96, -0.5, 22.3, 0.32, 19.2);
  b.box(M.brass, 0, 7.15, -0.5, 22.4, 0.06, 19.3);
  b.box(M.dark, 0, 4.5, 10, 13.5, 0.24, 2.6);
  b.box(M.cyan, 0, 4.36, 11.28, 13.2, 0.06, 0.08);
  for (const x of [-6.4, 6.4]) {
    b.round(M.brass, x, 2.15, 10.8, 0.24, 4.3); b.solid(x, 10.8, 0.3, 0.3, 4.3);
  }
  for (const x of [-7.2, 0, 7.2]) for (const z of [-7.4, -3.1, 1.2, 5.5]) {
    b.box(M.warm, x, 6.77, z, 2.2, 0.05, 0.15);
    b.box(M.dark, x, 6.6, z, 2.3, 0.12, 0.25);
  }
  b.box(M.dark, 0, 9.15, 8.99, 13.4, 3.8, 0.3);
  for (const x of [-9, -7.5, -6, -4.5, -3, -1.5, 0, 1.5, 3, 4.5, 6, 7.5, 9]) {
    const rise = 2.4 + 2.7 * (1 - Math.abs(x) / 11);
    b.box(M.brass, x, 7.13 + rise / 2, -4.65, 0.22, rise, 0.48);
    b.box(M.violet, x, 7.13 + rise - 0.12, -4.37, 0.15, 0.12, 0.06);
  }
  b.box(M.dark, 0, 8.65, -7.8, 18.5, 3.1, 4.2);
  for (const x of [-7.6, -4.6, -1.5, 1.5, 4.6, 7.6]) b.box(M.window, x, 8.65, -5.66, 2.25, 2.15, 0.06);
  b.box(M.brass, 0, 10.24, -7.8, 18.6, 0.12, 4.3);
}

function seat(b, x, z) {
  b.box(M.dark, x, 0.42, z, 1.22, 0.13, 1.0);
  b.box(M.seat, x, 0.54, z, 1.12, 0.16, 0.88);
  b.box(M.seat, x, 0.99, z + 0.41, 1.12, 0.9, 0.16);
  for (const dx of [-0.49, 0.49]) {
    b.box(M.metal, x + dx, 0.22, z, 0.08, 0.44, 0.76);
    b.box(M.brass, x + dx, 0.77, z, 0.08, 0.08, 0.72);
  }
  b.solid(x, z, 1.22, 1.04, 1.45);
}

function furnishings(b) {
  for (let z = 4.6; z <= 8.1; z += 0.7) for (const x of [-1.25, 1.25]) b.box(M.cyan, x, 0.036, z, 0.045, 0.012, 0.4);
  b.box(M.dark, -7, 0.55, 4.5, 5, 1.1, 1.15);
  b.box(M.wood, -7, 1.13, 4.5, 5.1, 0.08, 1.25);
  b.box(M.violet, -7, 0.58, 5.095, 4.4, 0.08, 0.025);
  b.solid(-7, 4.5, 5.1, 1.25, 1.68);
  b.box(M.dark, -7, 1.43, 4.44, 0.82, 0.48, 0.09);
  b.box(M.cyan, -7, 1.43, 4.5, 0.68, 0.34, 0.03);
  b.box(M.metal, -7, 1.2, 4.44, 0.08, 0.14, 0.08);
  b.box(M.dark, -9.9, 1.4, -0.6, 1.8, 2.8, 4.5);
  b.solid(-9.9, -0.6, 1.8, 4.5, 2.8);
  for (const y of [0.35, 1.05, 1.75, 2.45]) {
    b.box(M.wood, -9.2, y, -0.6, 0.9, 0.08, 4.3);
    for (const z of [-2, -1.3, -0.6, 0.1, 0.8]) {
      b.box(M.cream, -8.72, y + 0.25, z, 0.045, 0.43, 0.48);
      b.box(M.violet, -8.69, y + 0.25, z, 0.02, 0.28, 0.28);
    }
  }
  for (const x of [-7.2, -5.7, 5.7, 7.2]) for (const z of [-2.1, 0.1]) seat(b, x, z);
  for (const x of [-9.2, 9.2]) {
    b.round(M.dark, x, 0.32, 6.7, 0.7, 0.64);
    b.round(M.brass, x, 0.7, 6.7, 0.08, 0.28);
    b.sphere(M.cyan, x, 1.1, 6.7, 0.24, 0.24, 0.24);
    b.solid(x, 6.7, 0.7, 0.7, 1.34);
  }
  b.box(M.wood, 0, 0.24, -7.7, 18, 0.48, 4.4);
  b.box(M.dark, 0, 0.49, -7.7, 18, 0.05, 4.4);
  b.box(M.violet, 0, 0.27, -5.47, 17.6, 0.07, 0.03);
  b.solid(0, -7.7, 18, 4.4, 0.52);
  for (const x of [-8.1, 8.1]) {
    b.box(M.dark, x, 1.42, -8.7, 1.3, 1.86, 1.2);
    for (const y of [1.05, 1.8]) b.disc(M.metal, x, y, -8.05, 0.5, 0.04);
    b.box(M.dark, x * 0.92, 0.68, -5.9, 1.15, 0.4, 0.65);
    b.solid(x, -8.7, 1.3, 1.2, 2.35);
    b.solid(x * 0.92, -5.9, 1.15, 0.65, 0.88);
  }
  b.box(M.metal, 0, 6.2, -7.3, 16.8, 0.14, 0.14);
  for (const x of [-5.5, -2.75, 0, 2.75, 5.5]) {
    b.round(M.dark, x, 5.95, -7.3, 0.36, 0.42);
    b.round(x % 2 ? M.violet : M.cyan, x, 5.71, -7.3, 0.27, 0.05);
  }
  b.box(M.dark, -4.8, 1.42, -7.2, 3.2, 0.18, 0.95);
  b.solid(-4.8, -7.2, 3.2, 0.95, 1.6);
  for (let x = -6.15; x <= -3.45; x += 0.24) b.box(M.cream, x, 1.53, -7.04, 0.2, 0.04, 0.55);
  for (let x = -6.03; x <= -3.57; x += 0.48) b.box(M.dark, x, 1.57, -7.26, 0.1, 0.05, 0.3);
  for (const x of [-5.9, -3.7]) b.box(M.metal, x, 0.95, -7.2, 0.08, 0.9, 0.65);
  for (const [x, z, size] of [[2, -7.7, 1.15], [3.1, -7.9, 0.75], [3.9, -7.4, 0.75]]) {
    if (size > 1) {
      b.disc(M.instrument, x, 0.95, z, 0.86, 1.0);
      b.disc(M.cream, x, 0.95, z + 0.51, 0.8, 0.025);
      b.uprightRing(M.metal, x, 0.95, z + 0.53, 0.82);
      b.disc(M.dark, x, 0.95, z + 0.53, 0.17, 0.025);
      for (let lug = 0; lug < 8; lug += 1) {
        const angle = lug * Math.PI / 4;
        b.box(M.metal, x + Math.sin(angle) * 0.405, 0.95 + Math.cos(angle) * 0.405, z + 0.52, 0.045, 0.045, 0.04);
      }
      for (const dx of [-0.35, 0.35]) b.box(M.metal, x + dx, 0.54, z, 0.08, 0.04, 0.7);
    } else {
      b.round(M.instrument, x, 1.05, z, size, 0.6);
      b.round(M.cream, x, 1.36, z, size * 0.97, 0.04);
      b.round(M.metal, x, 0.67, z, size * 0.98, 0.05);
      b.ring(M.metal, x, 1.37, z, size * 0.94);
      for (let spoke = 0; spoke < 8; spoke += 1) {
        const angle = spoke * Math.PI / 4;
        b.round(M.metal, x + Math.sin(angle) * size * 0.48, 1.03, z + Math.cos(angle) * size * 0.48, 0.035, 0.52);
      }
      b.round(M.metal, x, 0.6, z, 0.08, 0.16);
      b.box(M.metal, x, 0.53, z, size * 0.55, 0.04, 0.06);
      b.box(M.metal, x, 0.53, z, 0.06, 0.04, size * 0.55);
    }
    b.solid(x, z, size, size, 1.4);
  }
  for (const [x, z] of [[1.1, -8.2], [4.5, -8.4]]) {
    b.round(M.metal, x, 1.15, z, 0.07, 1.35);
    b.round(M.brass, x, 1.83, z, 1.1, 0.04);
    b.ring(M.metal, x, 1.845, z, 0.82);
    b.round(M.dark, x, 1.85, z, 0.11, 0.04);
    b.box(M.metal, x, 0.54, z, 0.8, 0.04, 0.06);
    b.box(M.metal, x, 0.54, z, 0.06, 0.04, 0.8);
    b.solid(x, z, 1.1, 1.1, 1.87);
  }
  for (const x of [-1.4, 0, 1.4]) {
    b.round(M.metal, x, 1.24, -5.9, 0.06, 1.35);
    b.round(M.dark, x, 0.56, -5.9, 0.42, 0.06);
    b.box(M.dark, x, 1.94, -5.9, 0.12, 0.22, 0.12);
    b.solid(x, -5.9, 0.42, 0.42, 2.05);
  }
  b.sphere(M.instrument, 5.7, 0.97, -7.84, 0.46, 0.4, 0.15);
  b.sphere(M.instrument, 5.7, 1.43, -7.84, 0.36, 0.38, 0.15);
  b.box(M.wood, 5.82, 2.02, -7.84, 0.16, 1.35, 0.14, -0.16);
  b.box(M.dark, 5.82, 2.02, -7.76, 0.14, 1.3, 0.03, -0.16);
  b.box(M.wood, 5.91, 2.56, -7.84, 0.22, 0.25, 0.16, -0.16);
  for (const y of [1.55, 1.7, 1.85, 2, 2.15, 2.3, 2.45]) {
    b.box(M.metal, 5.82 + (y - 2.02) * 0.16, y, -7.74, 0.15, 0.014, 0.02, -0.16);
  }
  for (const dx of [-0.045, -0.015, 0.015, 0.045]) {
    b.box(M.metal, 5.82 + dx, 2.02, -7.72, 0.009, 1.25, 0.012, -0.16);
    b.box(M.metal, 5.7 + dx, 1.22, -7.632, 0.009, 0.82, 0.012, -0.05);
  }
  b.box(M.cream, 5.7, 1.22, -7.67, 0.38, 0.42, 0.03);
  for (const y of [1.1, 1.35]) b.box(M.dark, 5.7, y, -7.65, 0.27, 0.055, 0.025);
  for (const y of [2.48, 2.57, 2.66]) b.box(M.metal, 5.91 + (y - 2.56) * 0.16, y, -7.75, 0.32, 0.025, 0.03);
  b.box(M.dark, 5.7, 0.94, -7.91, 0.08, 0.85, 0.08);
  b.box(M.dark, 5.7, 0.54, -7.8, 0.68, 0.04, 0.25);
  b.solid(5.7, -7.8, 1.0, 0.35, 2.71);
}

export function resonanceLayeredArea(x, z) {
  return Math.abs(x) <= 11.2 + PLAYER_RADIUS && z >= -10.1 - PLAYER_RADIUS && z <= 11.3 + PLAYER_RADIUS;
}

export function resonanceWalkSurface(x, z, feet) {
  const roof = Math.abs(x) <= 11.2 + PLAYER_RADIUS && z >= -10.1 - PLAYER_RADIUS && z <= 9.1 + PLAYER_RADIUS && feet + 0.2 >= 7.18;
  const canopy = Math.abs(x) <= 6.75 + PLAYER_RADIUS && z >= 8.7 - PLAYER_RADIUS && z <= 11.3 + PLAYER_RADIUS && feet + 0.2 >= 4.62;
  return roof || canopy ? null : 0;
}

export function createResonanceHall() {
  const group = new THREE.Group(); group.name = 'Resonance live music hall';
  const b = builder(group);
  architecture(b); furnishings(b); addSigns(group);
  const light = new THREE.PointLight(0xffdeba, 100, 26, 2);
  light.name = 'resonance hall interior light'; light.position.set(0, 3.8, -5.7); group.add(light);
  const layer = (x, z, w, d, minY, maxY) => ({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
    minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind: 'building' });
  return {
    group, colliders: b.finish(), width: 25, depth: 25, height: 12.24,
    layerColliders: [layer(0, -0.5, 22.4, 19.3, 6.8, 7.18), layer(0, 10, 13.5, 2.6, 4.38, 4.62),
      layer(0, 9.03, 4.8, 0.2, 4, 6.4), layer(0, 9.03, 22, 0.2, 6.4, 6.8),
      layer(0, 8.99, 13.4, 0.3, 7.25, 11.05), layer(0, -7.8, 18.6, 4.3, 7.1, 10.3),
      ...[-9, -7.5, -6, -4.5, -3, -1.5, 0, 1.5, 3, 4.5, 6, 7.5, 9].map((x) => layer(x, -4.65, 0.22, 0.48, 7.13, 7.13 + 2.4 + 2.7 * (1 - Math.abs(x) / 11)))],
    shelters: [{ x: 0, y: 6.96, z: -0.5, w: 22.4, h: 0.38, d: 19.3 }, { x: 0, y: 4.5, z: 10, w: 13.5, h: 0.24, d: 2.6 }],
    entrances: [{ axis: 'z', side: 1, offset: 9, width: 4.8 }],
    routes: [
      { points: [{ x: -0.8, z: 13.8 }, { x: -0.8, z: 7.8 }, { x: -3, z: 6.8 }, { x: -6.7, z: 6.8 }], capacity: 1, pauseEnd: 8 },
      { points: [{ x: 0.8, z: 13.8 }, { x: 0.8, z: 7.3 }, { x: 2.6, z: 5.5 }, { x: 2.6, z: -2.8 }, { x: 0, z: -3.6 }], capacity: 1, pauseEnd: 12 },
    ],
  };
}

export function createResonanceHallProxy() {
  const box = (palette, x, y, z, w, h, d) => ({ shape: 'box', palette, x, y, z, w, h, d });
  return [box('forecourt', 0, -0.025, 0, 25, 0.05, 25), box('glass', 0, 3.45, -0.5, 22, 6.9, 19),
    box('roof', 0, 6.96, -0.5, 22.3, 0.32, 19.2), box('roof', 0, 9.15, 8.99, 13.4, 3.8, 0.3),
    box('glass', 0, 8.65, -7.8, 18.5, 3.1, 4.2), box('roof', 0, 10.24, -7.8, 18.6, 0.12, 4.3),
    box('roof', 0, 4.5, 10, 13.5, 0.24, 2.6),
    ...[-9, -6, -3, 0, 3, 6, 9].map((x) => {
      const rise = 2.4 + 2.7 * (1 - Math.abs(x) / 11);
      return box('innovationAccent', x, 7.13 + rise / 2, -4.65, 0.22, rise, 0.48);
    })];
}
