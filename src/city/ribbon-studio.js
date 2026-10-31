import * as THREE from 'three';
import { PLAYER_RADIUS } from './navigation.js';

export const RIBBON_STUDIO = { x: -22.5, z: 22.5, ceiling: 4.42 };
const BOX = new THREE.BoxGeometry(1, 1, 1);

export function ribbonStudioArea(x, z) {
  return Math.abs(x) <= 9.8 + PLAYER_RADIUS && Math.abs(z) <= 10 + PLAYER_RADIUS;
}

export function ribbonStudioSurface(x, z, feet) {
  const roof = Math.abs(x) <= 9.6 + PLAYER_RADIUS && Math.abs(z) <= 9.2 + PLAYER_RADIUS && feet + 0.2 >= RIBBON_STUDIO.ceiling;
  const canopy = Math.abs(x) <= 3.15 + PLAYER_RADIUS && z >= 8.9 - PLAYER_RADIUS && z <= 9.95 + PLAYER_RADIUS && feet + 0.2 >= 3.5;
  return roof || canopy ? null : 0;
}

function displayMaterial() {
  const canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('RIBBON 设计空间无法创建展示屏：Canvas 2D 不可用');
  ctx.fillStyle = '#143943'; ctx.fillRect(0, 0, 768, 512);
  ctx.fillStyle = '#9ce0d3'; ctx.font = 'bold 48px sans-serif'; ctx.fillText('RIBBON / DESIGN LAB', 35, 70);
  ctx.fillStyle = '#bdd8d1'; ctx.font = '25px sans-serif'; ctx.fillText('CITY SYSTEMS  ·  MATERIALS  ·  PUBLIC SPACE', 38, 113);
  ctx.strokeStyle = '#438981'; ctx.lineWidth = 3; ctx.strokeRect(40, 150, 688, 270);
  for (let x = 80; x < 720; x += 60) { ctx.beginPath(); ctx.moveTo(x, 150); ctx.lineTo(x, 420); ctx.stroke(); }
  for (let y = 180; y < 420; y += 60) { ctx.beginPath(); ctx.moveTo(40, y); ctx.lineTo(728, y); ctx.stroke(); }
  ctx.strokeStyle = '#b6f2de'; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(80, 370); ctx.lineTo(250, 370);
  ctx.lineTo(250, 270); ctx.lineTo(460, 270); ctx.lineTo(460, 195); ctx.lineTo(680, 195); ctx.stroke();
  ctx.fillStyle = '#f2e0ac';
  for (const [x, y] of [[250, 370], [250, 270], [460, 270], [460, 195]]) { ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = '#b7d8cf'; ctx.font = '23px sans-serif'; ctx.fillText('A SHARED SPACE FOR URBAN IDEAS', 40, 475);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.18, roughness: 0.7 });
}

export function createRibbonStudio(materials) {
  const group = new THREE.Group(), colliders = [];
  group.name = 'Ribbon design studio lobby';
  const { dark, frame, stone, lobbyGlass: glass, lobbyWall: wall, lobbyWood: wood, cool, warm, foliageLight } = materials;
  function box(material, name, x, y, z, width, height, depth) {
    const mesh = new THREE.Mesh(BOX, material); mesh.name = name;
    mesh.position.set(x, y, z); mesh.scale.set(width, height, depth); mesh.receiveShadow = true; group.add(mesh);
    return mesh;
  }
  function solid(x, z, width, depth, top, kind = 'building') {
    colliders.push({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2, kind, cameraMaxY: top });
  }

  box(stone, 'studio floor', 0, -0.035, 0, 19.2, 0.07, 18.4);
  for (const x of [-8, -4, 0, 4, 8]) box(frame, 'studio floor joint', x, 0.004, 0, 0.018, 0.008, 18.2);
  for (const z of [-8, -4, 0, 4, 8]) box(frame, 'studio floor joint', 0, 0.005, z, 19, 0.008, 0.018);
  box(wall, 'studio ceiling', 0, 4.56, 0, 19.2, 0.28, 18.4);
  box(wall, 'studio back wall', 0, 2.2, -9.1, 19.2, 4.4, 0.2); solid(0, -9.1, 19.2, 0.2, 4.42);
  for (const side of [-1, 1]) {
    box(glass, 'studio side glazing', side * 9.5, 2.1, 0, 0.08, 3.8, 18.2);
    box(frame, 'studio glazing base', side * 9.5, 0.18, 0, 0.18, 0.36, 18.2);
    solid(side * 9.5, 0, 0.18, 18.2, 4.42);
    for (const z of [-9, -6, -3, 0, 3, 6, 9]) box(frame, 'studio side mullion', side * 9.5, 2.1, z, 0.18, 4.2, 0.09);
    const x = side * 5.75;
    box(glass, 'studio front glazing', x, 2.1, 9.1, 7.5, 3.8, 0.08);
    box(frame, 'studio front glazing base', x, 0.18, 9.1, 7.5, 0.36, 0.18);
    solid(x, 9.1, 7.5, 0.18, 4.42);
    for (const offset of [-3.7, -1.85, 0, 1.85, 3.7]) box(frame, 'studio front mullion', x + offset, 2.1, 9.1, 0.09, 4.2, 0.18);
    box(glass, 'studio open door leaf', side * 2.06, 1.7, 9.18, 0.26, 3.2, 0.07);
    box(frame, 'studio door handle', side * 1.94, 1.08, 9.23, 0.06, 0.55, 0.08);
  }
  box(dark, 'studio entrance fascia', 0, 4.13, 9.1, 19.2, 0.58, 0.2);
  box(frame, 'studio entrance canopy', 0, 3.62, 9.43, 6.3, 0.18, 1.05);
  box(warm, 'studio canopy light', 0, 3.51, 9.43, 5.9, 0.04, 0.9);

  box(wood, 'studio reception wall', -6.2, 2.2, -8.96, 5.5, 3.7, 0.08);
  for (let x = -8.7; x < -3.7; x += 0.55) box(frame, 'studio reception slat', x, 2.2, -8.9, 0.04, 3.45, 0.05);
  box(stone, 'studio reception', -6.2, 0.58, -6.7, 4.5, 1.16, 1.1);
  box(wood, 'studio reception counter', -6.2, 1.2, -6.7, 4.65, 0.08, 1.25);
  box(frame, 'studio reception monitor', -6.5, 1.46, -6.72, 0.8, 0.45, 0.08);
  box(cool, 'studio reception display', -6.5, 1.46, -6.66, 0.66, 0.32, 0.02);
  solid(-6.2, -6.7, 4.65, 1.25, 1.25, 'landmark');
  box(dark, 'studio presentation surround', 1.8, 2.5, -8.95, 7.4, 3.5, 0.15);
  const display = new THREE.Mesh(new THREE.PlaneGeometry(7.0, 3.1), displayMaterial());
  display.name = 'Ribbon city design screen'; display.position.set(1.8, 2.5, -8.85); group.add(display);

  // Exhibit and worktables leave a clear route through the middle of the room.
  box(dark, 'urban model plinth', 4.8, 0.58, -2.8, 3.2, 1.16, 3.2);
  box(stone, 'urban model top', 4.8, 1.2, -2.8, 3.32, 0.08, 3.32);
  for (let i = 0; i < 5; i += 1) for (let j = 0; j < 5; j += 1) {
    const h = 0.22 + ((i * 5 + j * 3) % 7) * 0.11;
    box((i + j) % 3 ? materials.blueAlt : cool, 'urban model building', 3.65 + i * 0.57, 1.24 + h / 2, -3.95 + j * 0.57, 0.3, h, 0.3);
  }
  solid(4.8, -2.8, 3.32, 3.32, 2.2, 'landmark');
  for (const z of [-0.4, 4.0]) {
    box(wood, 'studio worktable', -5.2, 0.79, z, 3.6, 0.13, 1.55);
    for (const dx of [-1.45, 1.45]) for (const dz of [-0.5, 0.5]) box(frame, 'studio worktable leg', -5.2 + dx, 0.39, z + dz, 0.09, 0.78, 0.09);
    for (const dx of [-0.9, 0.9]) {
      box(frame, 'studio design monitor', -5.2 + dx, 1.25, z - 0.34, 0.85, 0.52, 0.08);
      box(cool, 'studio design screen', -5.2 + dx, 1.25, z - 0.29, 0.72, 0.39, 0.02);
      box(frame, 'studio monitor stand', -5.2 + dx, 0.98, z - 0.34, 0.08, 0.3, 0.08);
      box(dark, 'studio keyboard', -5.2 + dx, 0.87, z + 0.2, 0.72, 0.035, 0.25);
      const chairX = -5.2 + dx, chairZ = z + 1.35;
      box(dark, 'studio chair seat', chairX, 0.52, chairZ, 0.62, 0.12, 0.62);
      box(dark, 'studio chair back', chairX, 0.93, chairZ + 0.26, 0.62, 0.72, 0.12);
      box(frame, 'studio chair post', chairX, 0.25, chairZ, 0.08, 0.5, 0.08);
      box(frame, 'studio chair base', chairX, 0.07, chairZ, 0.62, 0.08, 0.12);
      box(frame, 'studio chair base', chairX, 0.07, chairZ, 0.12, 0.08, 0.62);
      solid(chairX, chairZ, 0.62, 0.62, 1.3, 'landmark');
    }
    solid(-5.2, z, 3.6, 1.55, 1.55, 'landmark');
  }
  for (const [x, z] of [[-8.2, 6.9], [8.2, 6.9], [8.2, -7.5]]) {
    box(dark, 'studio planter', x, 0.3, z, 0.8, 0.6, 0.8);
    for (const [dx, dz] of [[-0.18, -0.12], [0.16, 0.1], [0, 0.2]]) box(foliageLight, 'studio planting', x + dx, 0.94, z + dz, 0.32, 0.85, 0.32);
    solid(x, z, 0.8, 0.8, 1.4, 'landmark');
  }
  for (const x of [-6, 0, 6]) for (const z of [-6, 0, 6]) box(warm, 'studio ceiling light', x, 4.39, z, 1.8, 0.04, 0.16);
  const light = new THREE.PointLight(0xffe8c9, 45, 25, 2); light.name = 'studio lobby light'; light.position.set(0, 3.7, 0); light.visible = false; group.add(light);
  return { group, colliders, update(position, night) {
    light.visible = position.y < 10 && Math.hypot(position.x, position.z) < 35;
    light.intensity = 45 + night * 18;
  } };
}
