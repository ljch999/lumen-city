import * as THREE from 'three';
import { PLAYER_RADIUS } from './navigation.js';

export const NORTH_HOUSE = { x: -67.5, z: -67.5, ceiling: 4.42, bridgeHeight: 22.21, entranceX: -67.5, entranceZ: -55.8 };
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(1, 1, 1, 20);
const LEAF = new THREE.SphereGeometry(1, 10, 8);
const materials = {
  floor: new THREE.MeshStandardMaterial({ color: 0xc4c0b3, roughness: 0.7 }),
  floorLine: new THREE.MeshStandardMaterial({ color: 0x827f75, roughness: 0.9 }),
  carpet: new THREE.MeshStandardMaterial({ color: 0x87998b, roughness: 0.96 }),
  wall: new THREE.MeshStandardMaterial({ color: 0xd7d2c2, roughness: 0.83 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x283b3d, roughness: 0.5, metalness: 0.28 }),
  bronze: new THREE.MeshStandardMaterial({ color: 0xa88c68, roughness: 0.38, metalness: 0.68 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x806a55, roughness: 0.77 }),
  stone: new THREE.MeshStandardMaterial({ color: 0xe3ded0, roughness: 0.58 }),
  upholstery: new THREE.MeshStandardMaterial({ color: 0x657a74, roughness: 0.9 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x5f8167, roughness: 0.9 }),
  accent: new THREE.MeshStandardMaterial({ color: 0x9be2d1, emissive: 0x45ab98, emissiveIntensity: 0.5 }),
};

export function northHouseArea(x, z) {
  return Math.abs(x) <= 10.6 + PLAYER_RADIUS && Math.abs(z) <= 11.6 + PLAYER_RADIUS;
}

export function northHouseSurface(x, z, feet) {
  const roof = Math.abs(x) <= 10.4 + PLAYER_RADIUS && Math.abs(z) <= 10.4 + PLAYER_RADIUS && feet + 0.2 >= NORTH_HOUSE.ceiling;
  const canopy = Math.abs(x) <= 3.5 + PLAYER_RADIUS && z >= 10.1 - PLAYER_RADIUS && z <= 11.6 + PLAYER_RADIUS && feet + 0.2 >= 3.5;
  return roof || canopy ? null : 0;
}

function directoryMaterial() {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('NORTH HOUSE 无法创建住宅导览：Canvas 2D 不可用');
  ctx.fillStyle = '#213c3b'; ctx.fillRect(0, 0, 1024, 512);
  ctx.fillStyle = '#9ed5bf'; ctx.fillRect(38, 38, 8, 102);
  ctx.fillStyle = '#e5eadb'; ctx.font = 'bold 54px sans-serif'; ctx.fillText('NORTH HOUSE', 72, 92);
  ctx.fillStyle = '#a7c7b6'; ctx.font = '27px sans-serif'; ctx.fillText('CITY LIVING  /  RESIDENT DIRECTORY', 74, 136);
  ctx.strokeStyle = '#668b78'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(72, 164); ctx.lineTo(954, 164); ctx.stroke();
  ctx.fillStyle = '#e6d5ae'; ctx.font = 'bold 36px sans-serif'; ctx.fillText('A  /  NORTH TOWER', 72, 236); ctx.fillText('B  /  SOUTH TOWER', 72, 324);
  ctx.fillStyle = '#c4d8c8'; ctx.font = '25px sans-serif'; ctx.fillText('RESIDENCES  ·  LIFTS  ·  LOUNGE', 72, 276);
  ctx.fillText('RESIDENCES  ·  MAIL  ·  RECEPTION', 72, 364);
  ctx.fillStyle = '#a5bcaa'; ctx.font = '23px sans-serif'; ctx.fillText('A PLACE TO PAUSE IN THE CITY', 72, 451);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.12, roughness: 0.8 });
}

function towerLetterMaterial(letter) {
  const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('NORTH HOUSE 无法创建电梯标识：Canvas 2D 不可用');
  ctx.fillStyle = '#263f3e'; ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#dfeee0'; ctx.font = 'bold 88px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(letter, 64, 96);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.16 });
}

export function createNorthHouse(shared) {
  const group = new THREE.Group(), colliders = [];
  group.name = 'North House residential lobby';
  const { frame, lobbyGlass: glass, warm } = shared;
  function box(material, name, x, y, z, width, height, depth) {
    const mesh = new THREE.Mesh(BOX, material); mesh.name = name;
    mesh.position.set(x, y, z); mesh.scale.set(width, height, depth); mesh.receiveShadow = true; group.add(mesh); return mesh;
  }
  function round(material, name, x, y, z, radius, height) {
    const mesh = new THREE.Mesh(CYLINDER, material); mesh.name = name;
    mesh.position.set(x, y, z); mesh.scale.set(radius, height, radius); mesh.receiveShadow = true; group.add(mesh); return mesh;
  }
  function solid(x, z, width, depth, top, kind = 'building') {
    colliders.push({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2, kind, cameraMaxY: top });
  }
  function plant(x, z) {
    round(materials.dark, 'lobby planter', x, 0.3, z, 0.44, 0.6);
    round(materials.wood, 'lobby plant trunk', x, 0.95, z, 0.04, 0.8);
    const foliage = new THREE.InstancedMesh(LEAF, materials.leaf, 18), transform = new THREE.Object3D();
    foliage.name = 'lobby plant leaves';
    for (let i = 0; i < 18; i += 1) {
      const angle = i * Math.PI * 2 / 6, level = Math.floor(i / 6);
      transform.position.set(x + Math.cos(angle) * 0.25, 1.12 + level * 0.22, z + Math.sin(angle) * 0.25);
      transform.rotation.set(0, -angle, 0.28); transform.scale.set(0.35, 0.1, 0.15); transform.updateMatrix();
      foliage.setMatrixAt(i, transform.matrix);
    }
    foliage.instanceMatrix.needsUpdate = true; group.add(foliage); solid(x, z, 0.9, 0.9, 1.8, 'landmark');
  }

  box(materials.floor, 'lobby limestone floor', 0, -0.04, 0, 20.8, 0.08, 20.8);
  for (let x = -9.6; x <= 9.6; x += 2.4) box(materials.floorLine, 'lobby stone joint', x, 0.006, 0, 0.015, 0.01, 20.6);
  for (let z = -9.6; z <= 9.6; z += 2.4) box(materials.floorLine, 'lobby stone joint', 0, 0.008, z, 20.6, 0.01, 0.015);
  box(materials.carpet, 'lobby entry runner', 0, 0.016, 2.5, 3.5, 0.018, 14.8);
  for (const x of [-1.68, 1.68]) box(materials.bronze, 'lobby runner edge', x, 0.028, 2.5, 0.025, 0.006, 14.5);
  for (const [x1, x2, z1, z2] of [[-10.4, -1.15, -10.4, 10.4], [1.15, 10.4, -10.4, 10.4], [-1.15, 1.15, -7.1, 10.4], [-1.15, 1.15, -10.4, -9.5]]) {
    box(materials.wall, 'lobby ceiling', (x1 + x2) / 2, 4.56, (z1 + z2) / 2, x2 - x1, 0.28, z2 - z1);
  }
  box(materials.wood, 'lobby rear wall', 0, 2.2, -10.3, 20.8, 4.4, 0.2); solid(0, -10.3, 20.8, 0.2, 4.42);
  for (const side of [-1, 1]) {
    const x = side * 10.3;
    box(glass, 'lobby side glazing', x, 2.1, 0, 0.08, 3.8, 20.4);
    box(frame, 'lobby side sill', x, 0.18, 0, 0.18, 0.36, 20.4); solid(x, 0, 0.2, 20.4, 4.42);
    for (const z of [-10, -7.5, -5, -2.5, 0, 2.5, 5, 7.5, 10]) box(frame, 'lobby side mullion', x, 2.1, z, 0.18, 4.2, 0.09);
    box(glass, 'lobby front glazing', side * 6.2, 2.1, 10.3, 8.2, 3.8, 0.08);
    box(frame, 'lobby front sill', side * 6.2, 0.18, 10.3, 8.2, 0.36, 0.18); solid(side * 6.2, 10.3, 8.2, 0.18, 4.42);
    for (const dx of [-4, -2, 0, 2, 4]) box(frame, 'lobby front mullion', side * 6.2 + dx, 2.1, 10.3, 0.09, 4.2, 0.18);
    box(glass, 'lobby open door', side * 2.07, 1.75, 10.37, 0.18, 3.4, 0.07);
    box(materials.bronze, 'lobby door handle', side * 1.95, 1.2, 10.41, 0.06, 0.55, 0.08);
    box(materials.bronze, 'lobby facade fin', side * 9.8, 2.15, 10.39, 0.11, 4.1, 0.2);
  }
  box(materials.dark, 'lobby fascia', 0, 4.14, 10.3, 20.8, 0.58, 0.2);
  box(materials.bronze, 'lobby entrance canopy', 0, 3.62, 10.8, 7, 0.18, 1.5);
  box(warm, 'lobby canopy light', 0, 3.51, 10.8, 6.6, 0.04, 1.3);
  for (const x of [-8.8, -8.45, -8.1, -7.75, 7.75, 8.1, 8.45, 8.8]) box(materials.bronze, 'lobby rear batten', x, 2.18, -10.15, 0.055, 4.15, 0.08);

  for (const side of [-1, 1]) {
    const x = side * 4.8;
    box(materials.dark, 'elevator recess', x, 1.75, -10.17, 2.5, 3.5, 0.15);
    for (const half of [-1, 1]) box(materials.stone, 'closed elevator door', x + half * 0.55, 1.68, -10.07, 1.06, 3.25, 0.06);
    for (const dx of [-1.25, 1.25]) box(materials.bronze, 'elevator frame', x + dx, 1.75, -10.04, 0.08, 3.5, 0.08);
    box(materials.bronze, 'elevator lintel', x, 3.49, -10.04, 2.55, 0.08, 0.08);
    box(materials.dark, 'elevator indicator panel', x, 3.68, -10.05, 0.6, 0.22, 0.08);
    box(materials.accent, 'elevator indicator', x, 3.68, -9.99, 0.22, 0.06, 0.02);
    const letter = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.44), towerLetterMaterial(side < 0 ? 'A' : 'B'));
    letter.name = 'North House tower letter'; letter.position.set(x, 4.03, -10.17); group.add(letter);
    box(materials.bronze, 'elevator call panel', x + side * 1.5, 1.2, -10.04, 0.17, 0.36, 0.06);
    round(materials.accent, 'elevator call light', x + side * 1.5, 1.22, -9.99, 0.035, 0.025).rotation.x = Math.PI / 2;
  }
  const directory = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 1.55), directoryMaterial());
  directory.name = 'North House resident directory'; directory.position.set(0, 2.7, -10.16); group.add(directory);
  box(materials.dark, 'mail cabinet', -8.9, 1.25, -7.7, 0.45, 2.1, 3.6); solid(-8.9, -7.7, 0.45, 3.6, 2.4, 'landmark');
  for (let row = 0; row < 4; row += 1) for (let column = 0; column < 5; column += 1) {
    const y = 0.52 + row * 0.45, z = -9.12 + column * 0.68;
    box(materials.bronze, 'individual mailbox', -8.65, y, z, 0.035, 0.38, 0.6);
    box(materials.dark, 'mailbox slot', -8.625, y + 0.08, z, 0.02, 0.025, 0.28);
    box(materials.stone, 'mailbox label', -8.625, y - 0.07, z, 0.02, 0.035, 0.18);
  }
  box(materials.wood, 'lobby reception desk', 0, 0.55, -4.5, 5.7, 1.1, 1.5);
  box(materials.stone, 'lobby reception stone top', 0, 1.13, -4.5, 5.9, 0.08, 1.7);
  for (let x = -2.7; x <= 2.7; x += 0.3) box(materials.bronze, 'reception vertical inlay', x, 0.54, -3.73, 0.03, 0.9, 0.02);
  box(materials.dark, 'reception monitor', -1.4, 1.45, -4.55, 0.75, 0.5, 0.09);
  box(materials.accent, 'reception monitor display', -1.4, 1.45, -4.49, 0.65, 0.4, 0.015);
  box(materials.stone, 'reception ledger', 1.25, 1.2, -4.15, 0.48, 0.06, 0.38);
  solid(0, -4.5, 5.9, 1.7, 1.7, 'landmark');

  for (const side of [-1, 1]) {
    const x = side * 7.35;
    box(materials.wood, 'lobby sofa base', x, 0.28, 2.4, 1.35, 0.42, 4.8);
    box(materials.upholstery, 'lobby sofa cushion', x, 0.54, 2.4, 1.34, 0.16, 4.6);
    for (const z of [1.4, 3.4]) box(materials.wood, 'lobby cushion seam', x, 0.625, z, 1.24, 0.008, 0.018);
    box(materials.upholstery, 'lobby sofa back', x + side * 0.58, 0.95, 2.4, 0.18, 0.8, 4.8);
    for (const z of [0.15, 4.65]) box(materials.wood, 'lobby sofa arm', x, 0.7, z, 1.35, 0.48, 0.15);
    solid(x, 2.4, 1.35, 4.8, 1.4, 'landmark');
    round(materials.stone, 'lobby side table', side * 5.5, 0.58, 2.4, 0.64, 0.1);
    round(materials.bronze, 'lobby table pedestal', side * 5.5, 0.29, 2.4, 0.055, 0.58);
    round(materials.dark, 'lobby table base', side * 5.5, 0.035, 2.4, 0.33, 0.07);
    box(materials.dark, 'lobby table magazine', side * 5.5, 0.66, 2.4, 0.44, 0.04, 0.3);
    box(materials.stone, 'magazine title strip', side * 5.5, 0.683, 2.4, 0.3, 0.006, 0.08);
    solid(side * 5.5, 2.4, 1.28, 1.28, 0.9, 'landmark');
    plant(side * 8.7, 7.6);
  }
  for (const x of [-6.5, 0, 6.5]) for (const z of [-6, 0, 6]) {
    box(materials.dark, 'lobby light recess', x, 4.39, z, 2.1, 0.04, 0.2);
    box(warm, 'lobby ceiling light', x, 4.36, z, 1.85, 0.025, 0.12);
  }
  for (const z of [-2, 4]) {
    round(materials.dark, 'lobby pendant cord', 0, 3.87, z, 0.018, 0.9);
    round(materials.bronze, 'lobby pendant shade', 0, 3.42, z, 0.37, 0.16);
    round(warm, 'lobby pendant diffuser', 0, 3.33, z, 0.27, 0.03);
  }
  const light = new THREE.PointLight(0xffe8ca, 50, 28, 2); light.name = 'North House lobby light';
  light.position.set(0, 3.7, 0); light.visible = false; group.add(light);
  return { group, colliders, update(visual, night) {
    light.visible = visual.y < 10 && Math.hypot(visual.x, visual.z) < 35;
    light.intensity = 50 + night * 18;
  } };
}
