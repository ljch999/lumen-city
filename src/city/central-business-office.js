import * as THREE from 'three';
import { PLAYER_RADIUS } from './navigation.js';
import { BUSINESS_LOBBY_ROOF, BUSINESS_WORKSPACE } from './business-workspace.js';

export const CENTRAL_BUSINESS_OFFICE = { x: -67.5, z: 67.5, width: 20, depth: 18, ceiling: 4.42, height: 45.68, bridgeHeight: BUSINESS_WORKSPACE.floor };
const BOX = new THREE.BoxGeometry(1, 1, 1);
const POT = new THREE.CylinderGeometry(0.38, 0.3, 0.65, 14);
const LEAF = new THREE.SphereGeometry(0.5, 12, 8);

export function businessOfficeLayeredArea(x, z) {
  const main = Math.abs(x) <= 9.7 + PLAYER_RADIUS && Math.abs(z) <= 7.9 + PLAYER_RADIUS;
  const canopy = Math.abs(x) <= 2.9 + PLAYER_RADIUS && z >= 7.7 - PLAYER_RADIUS && z <= 8.9 + PLAYER_RADIUS;
  return main || canopy;
}

export function businessOfficeWalkSurface(x, z, feet) {
  const mainRoof = Math.abs(x) <= 9.7 + PLAYER_RADIUS && Math.abs(z) <= 7.9 + PLAYER_RADIUS && feet + 0.2 >= CENTRAL_BUSINESS_OFFICE.ceiling;
  const canopy = Math.abs(x) <= 2.9 + PLAYER_RADIUS && z >= 7.7 - PLAYER_RADIUS && z <= 8.9 + PLAYER_RADIUS && feet + 0.2 >= 3.6;
  return mainRoof || canopy ? null : 0;
}

function directoryMaterial() {
  const canvas = document.createElement('canvas');
  canvas.width = 768; canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('中央商务楼无法创建大厅导览：Canvas 2D 不可用');
  ctx.fillStyle = '#1c3640'; ctx.fillRect(0, 0, 768, 512);
  ctx.fillStyle = '#6dd8ca'; ctx.fillRect(32, 35, 12, 440);
  ctx.fillStyle = '#eaf6f1'; ctx.font = 'bold 56px sans-serif'; ctx.fillText('CENTRAL', 72, 106);
  ctx.fillStyle = '#a7d9d0'; ctx.font = '27px sans-serif'; ctx.fillText('CITY BUSINESS EXCHANGE', 74, 151);
  ctx.fillStyle = '#6eaaa7'; ctx.fillRect(72, 182, 620, 3);
  ctx.fillStyle = '#eef5ed'; ctx.font = '30px sans-serif';
  ctx.fillText('01   RECEPTION  /  LOUNGE', 74, 250);
  ctx.fillText('02   WORKSPACE  /  STUDIO', 74, 316);
  ctx.fillText('03   MEETING  /  EVENTS', 74, 382);
  ctx.fillStyle = '#93c8bf'; ctx.font = '22px sans-serif'; ctx.fillText('WELCOME TO LUMEN CITY', 74, 452);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.18, roughness: 0.7 });
}

export function createCentralBusinessLobby(materials) {
  const group = new THREE.Group(), colliders = [];
  group.name = 'Central business exchange lobby';
  const { dark, frame, lobbyWall: wall, lobbyWood: wood, stone, lobbyGlass: glass, cool, warm, foliageLight } = materials;
  function box(material, name, x, y, z, width, height, depth) {
    const mesh = new THREE.Mesh(BOX, material);
    mesh.name = name; mesh.position.set(x, y, z); mesh.scale.set(width, height, depth);
    mesh.receiveShadow = true; group.add(mesh);
    return mesh;
  }
  function solid(x, z, width, depth, top, kind = 'building') {
    colliders.push({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2, kind, cameraMaxY: top });
  }

  box(stone, 'business lobby floor', 0, -0.035, 0, 19.2, 0.07, 15.6);
  for (const x of [-8, -4, 0, 4, 8]) box(frame, 'business floor joint', x, 0.004, 0, 0.018, 0.008, 15.4);
  for (const z of [-6, -3, 0, 3, 6]) box(frame, 'business floor joint', 0, 0.005, z, 19, 0.008, 0.018);
  box(materials.blueAlt, 'business entry runner', 0, 0.01, 4.1, 2.7, 0.015, 7.2);
  for (const [x1, x2, z1, z2] of BUSINESS_LOBBY_ROOF) {
    box(wall, 'business lobby ceiling', (x1 + x2) / 2, 4.56, (z1 + z2) / 2, x2 - x1, 0.28, z2 - z1);
  }
  for (const side of [-1, 1]) {
    box(wall, 'business side wall', side * 9.5, 2.2, 0, 0.2, 4.4, 15.6);
    solid(side * 9.5, 0, 0.2, 15.6, 4.42);
    for (const z of [-6, -3, 0, 3, 6]) {
      box(materials.blueGlass, 'business side facade panel', side * 9.62, 2.1, z, 0.04, 3.2, 2.6);
      box(frame, 'business side transom', side * 9.65, 2.7, z, 0.04, 0.07, 2.6);
    }
    const x = side * 5.7;
    box(glass, 'business entrance glazing', x, 1.95, 7.76, 7.7, 3.55, 0.06);
    box(frame, 'business glazing base', x, 0.15, 7.78, 7.7, 0.3, 0.2);
    solid(x, 7.78, 7.7, 0.2, 4.42);
    for (const offset of [-3.8, -1.9, 0, 1.9, 3.8]) box(frame, 'business glazing mullion', x + offset, 1.97, 7.8, 0.08, 3.75, 0.12);
    box(glass, 'open business door leaf', side * 2.02, 1.65, 7.88, 0.30, 3, 0.06);
    box(frame, 'business door edge', side * 1.87, 1.65, 7.92, 0.06, 3, 0.08);
  }
  box(wall, 'business back wall', 0, 2.2, -7.7, 19.2, 4.4, 0.2);
  solid(0, -7.7, 19.2, 0.2, 4.42);
  box(frame, 'business doorway header', 0, 3.77, 7.8, 3.6, 0.18, 0.22);
  box(dark, 'business front fascia', 0, 4.12, 7.8, 19.2, 0.58, 0.22);
  box(frame, 'business entrance canopy', 0, 3.68, 8.32, 5.8, 0.16, 1.1);
  box(warm, 'business canopy light', 0, 3.57, 8.32, 5.4, 0.04, 0.9);

  box(wood, 'business reception feature', -5.0, 2.2, -7.56, 7.2, 3.8, 0.08);
  for (let x = -8.2; x <= -1.8; x += 0.64) box(frame, 'business reception slat', x, 2.2, -7.5, 0.04, 3.35, 0.05);
  box(stone, 'business reception desk', -5, 0.56, -4.2, 4.0, 1.12, 1.2);
  box(wood, 'business reception counter', -5, 1.14, -4.2, 4.18, 0.09, 1.32);
  box(cool, 'business desk light', -5, 0.28, -3.58, 3.45, 0.05, 0.04);
  box(frame, 'business reception monitor', -5, 1.43, -4.32, 0.75, 0.45, 0.08);
  box(cool, 'business reception display', -5, 1.43, -4.265, 0.64, 0.34, 0.018);
  solid(-5, -4.2, 4.18, 1.32, 1.2, 'landmark');
  const directory = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 2.2), directoryMaterial());
  directory.name = 'business lobby directory'; directory.position.set(0.45, 2.55, -7.57); group.add(directory);
  for (const x of [4.25, 7.2]) {
    box(frame, 'business lift surround', x, 1.65, -7.55, 2.5, 3.3, 0.14);
    for (const side of [-1, 1]) box(materials.silverAlt, 'business lift door', x + side * 0.55, 1.52, -7.45, 1.08, 2.9, 0.06);
    box(cool, 'business lift indicator', x, 3.38, -7.42, 0.45, 0.12, 0.03);
  }
  for (const z of [-0.5, 2.7]) {
    box(dark, 'business lounge seat', 6.6, 0.45, z, 3.4, 0.34, 1.2);
    box(materials.blueAlt, 'business lounge cushion', 6.6, 0.66, z, 3.3, 0.12, 1.1);
    box(materials.blueAlt, 'business lounge back', 6.6, 1.02, z - 0.53, 3.3, 0.65, 0.14);
    for (const dx of [-1.35, 1.35]) box(frame, 'business lounge leg', 6.6 + dx, 0.2, z, 0.12, 0.4, 0.95);
    solid(6.6, z, 3.4, 1.2, 1.36, 'landmark');
  }
  box(wood, 'business lounge table', 4.55, 0.43, 1.05, 1.0, 0.1, 1.35);
  box(frame, 'business table support', 4.55, 0.21, 1.05, 0.12, 0.42, 0.12);
  solid(4.55, 1.05, 1.0, 1.35, 0.48, 'landmark');
  for (const [x, z] of [[-8.2, 5.7], [8.2, 5.7], [-8.2, -5.8]]) {
    const pot = new THREE.Mesh(POT, frame); pot.name = 'business lobby planter'; pot.position.set(x, 0.325, z); group.add(pot);
    box(wood, 'business plant stem', x, 1.08, z, 0.08, 0.9, 0.08);
    for (const [dx, y, dz] of [[-0.2, 1.45, 0], [0.2, 1.55, 0], [0, 1.75, -0.1]]) {
      const leaf = new THREE.Mesh(LEAF, foliageLight); leaf.name = 'business lobby foliage';
      leaf.position.set(x + dx, y, z + dz); leaf.scale.set(0.7, 0.65, 0.65); group.add(leaf);
    }
    solid(x, z, 0.8, 0.8, 2, 'landmark');
  }
  for (const x of [-6, 0, 6]) for (const z of [-5, 0, 5]) {
    if (x === 0 && z === -5) continue;
    box(warm, 'business ceiling light', x, 4.39, z, 1.7, 0.04, 0.18);
  }
  const light = new THREE.PointLight(0xffe5c5, 42, 23, 2);
  light.name = 'business lobby light'; light.position.set(0, 3.5, 0); light.visible = false; group.add(light);
  return {
    group, colliders,
    routes: [{ points: [{ x: 0, z: 11.8 }, { x: 0, z: 6 }, { x: -4.5, z: 2 }, { x: -5, z: -2.9 }],
      capacity: 1, cycleGroup: 'central-business-office', pauseEnd: 9 }],
    update(position, night) {
      light.visible = position.y < 10 && Math.hypot(position.x, position.z) < 35;
      light.intensity = 42 + night * 16;
    },
  };
}
