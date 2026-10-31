import * as THREE from 'three';
import { PLAYER_RADIUS } from './navigation.js';

export const ONE_LUMEN = { x: 67.5, z: 22.5, entranceX: 67.5, entranceZ: 10.8, ceiling: 4.42, bridgeHeight: 22.21 };
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(1, 1, 1, 20);
const LEAF = new THREE.SphereGeometry(1, 10, 8);
const M = {
  floor: new THREE.MeshStandardMaterial({ color: 0xb8c6c2, roughness: 0.78 }),
  joint: new THREE.MeshStandardMaterial({ color: 0x708887, roughness: 0.88 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x18363e, metalness: 0.48, roughness: 0.46 }),
  silver: new THREE.MeshStandardMaterial({ color: 0x9db6b8, metalness: 0.65, roughness: 0.34 }),
  stone: new THREE.MeshStandardMaterial({ color: 0xe0e5dc, roughness: 0.6 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x9b8064, roughness: 0.82 }),
  seat: new THREE.MeshStandardMaterial({ color: 0x446c6b, roughness: 0.89 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x648d71, roughness: 0.86 }),
  display: new THREE.MeshStandardMaterial({ color: 0x92dfd4, emissive: 0x51baad, emissiveIntensity: 0.5, roughness: 0.45 }),
};

export function oneLumenArea(x, z) {
  return Math.abs(x) <= 10.6 + PLAYER_RADIUS && Math.abs(z) <= 11.7 + PLAYER_RADIUS;
}

function signMaterial() {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('ONE LUMEN 无法创建城市展厅标识：Canvas 2D 不可用');
  ctx.fillStyle = '#16373d'; ctx.fillRect(0, 0, 1024, 512);
  ctx.fillStyle = '#80dacc'; ctx.fillRect(42, 42, 9, 140);
  ctx.fillStyle = '#edf4ed'; ctx.font = 'bold 62px sans-serif'; ctx.fillText('ONE LUMEN', 78, 115);
  ctx.fillStyle = '#b5d9d0'; ctx.font = '29px sans-serif'; ctx.fillText('CITY INNOVATION GALLERY', 80, 168);
  ctx.strokeStyle = '#4b8583'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(80, 205); ctx.lineTo(948, 205); ctx.stroke();
  ctx.fillStyle = '#e4e8d4'; ctx.font = 'bold 37px sans-serif'; ctx.fillText('01  /  FUTURE CITY', 80, 275);
  ctx.fillText('02  /  SKY LINK   22 M', 80, 355);
  ctx.fillStyle = '#9ec6ba'; ctx.font = '25px sans-serif'; ctx.fillText('PUBLIC GALLERY  ·  OBSERVATION BRIDGE', 80, 432);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.18 });
}

export function createOneLumenLobby(shared) {
  const group = new THREE.Group(), colliders = [];
  group.name = 'One Lumen innovation gallery';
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
    round(M.dark, 'One Lumen planter', x, 0.27, z, 0.45, 0.54);
    round(M.wood, 'One Lumen plant trunk', x, 0.95, z, 0.045, 0.85);
    const foliage = new THREE.InstancedMesh(LEAF, M.leaf, 18), transform = new THREE.Object3D();
    foliage.name = 'One Lumen plant leaves';
    for (let i = 0; i < 18; i += 1) {
      const angle = i * Math.PI * 2 / 6, level = Math.floor(i / 6);
      transform.position.set(x + Math.cos(angle) * 0.22, 1.2 + level * 0.2, z + Math.sin(angle) * 0.22);
      transform.rotation.set(0, -angle, 0.28); transform.scale.set(0.33, 0.1, 0.15); transform.updateMatrix();
      foliage.setMatrixAt(i, transform.matrix);
    }
    foliage.instanceMatrix.needsUpdate = true; group.add(foliage); solid(x, z, 0.9, 0.9, 1.9, 'landmark');
  }

  box(M.floor, 'One Lumen stone floor', 0, -0.04, 0, 20.8, 0.08, 20.8);
  for (let x = -9.6; x <= 9.6; x += 2.4) box(M.joint, 'One Lumen floor seam', x, 0.006, 0, 0.015, 0.01, 20.6);
  for (let z = -9.6; z <= 9.6; z += 2.4) box(M.joint, 'One Lumen floor seam', 0, 0.008, z, 20.6, 0.01, 0.015);
  box(M.dark, 'One Lumen entry inlay', 0, 0.018, 2.1, 2.55, 0.018, 15.9);
  for (const x of [-1.2, 1.2]) box(M.display, 'One Lumen wayfinding strip', x, 0.03, 2.1, 0.035, 0.007, 15.8);
  for (const x of [-5.775, 5.775]) box(M.stone, 'One Lumen ceiling', x, 4.56, 0, 9.25, 0.28, 20.8);
  box(M.stone, 'One Lumen ceiling front', 0, 4.56, 1.65, 2.3, 0.28, 17.5);
  box(M.stone, 'One Lumen ceiling rear', 0, 4.56, -9.95, 2.3, 0.28, 0.9);
  box(M.dark, 'One Lumen rear wall', 0, 2.2, -10.3, 20.8, 4.4, 0.2); solid(0, -10.3, 20.8, 0.2, 4.42);
  for (const side of [-1, 1]) {
    const x = side * 10.3;
    box(glass, 'One Lumen side glazing', x, 2.1, 0, 0.08, 3.8, 20.4);
    box(frame, 'One Lumen side sill', x, 0.18, 0, 0.18, 0.36, 20.4); solid(x, 0, 0.2, 20.4, 4.42);
    for (const z of [-10, -7.5, -5, -2.5, 0, 2.5, 5, 7.5, 10]) box(frame, 'One Lumen glazing mullion', x, 2.1, z, 0.18, 4.2, 0.09);
    box(glass, 'One Lumen front glazing', side * 6.2, 2.1, 10.3, 8.2, 3.8, 0.08);
    box(frame, 'One Lumen front sill', side * 6.2, 0.18, 10.3, 8.2, 0.36, 0.18); solid(side * 6.2, 10.3, 8.2, 0.18, 4.42);
    for (const dx of [-4, -2, 0, 2, 4]) box(frame, 'One Lumen front mullion', side * 6.2 + dx, 2.1, 10.3, 0.09, 4.2, 0.18);
    box(glass, 'One Lumen open glass door', side * 2.07, 1.75, 10.37, 0.18, 3.4, 0.07);
    box(M.silver, 'One Lumen door handle', side * 1.95, 1.2, 10.41, 0.06, 0.55, 0.08);
  }
  box(M.dark, 'One Lumen fascia', 0, 4.14, 10.3, 20.8, 0.58, 0.2);
  box(M.silver, 'One Lumen entrance canopy', 0, 3.62, 10.8, 7, 0.18, 1.5);
  box(warm, 'One Lumen canopy light', 0, 3.51, 10.8, 6.6, 0.04, 1.3);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 2.25), signMaterial());
  sign.name = 'One Lumen exhibition directory'; sign.position.set(-5.4, 2.65, -10.16); group.add(sign);
  for (const x of [2.1, 2.5, 2.9, 3.3, 3.7, 4.1, 4.5, 4.9, 5.3, 5.7, 6.1, 6.5, 6.9, 7.3, 7.7, 8.1, 8.5, 8.9]) box(M.silver, 'One Lumen rear wall batten', x, 2.1, -10.14, 0.035, 4, 0.04);

  box(M.dark, 'One Lumen reception', -5.45, 0.56, -5.4, 4.5, 1.12, 1.4);
  box(M.stone, 'One Lumen reception counter', -5.45, 1.16, -5.4, 4.65, 0.1, 1.55);
  box(M.display, 'One Lumen reception light', -5.45, 0.3, -4.68, 3.9, 0.06, 0.035);
  box(M.dark, 'One Lumen reception screen', -5.5, 1.47, -5.45, 0.7, 0.43, 0.08);
  box(M.display, 'One Lumen reception display', -5.5, 1.47, -5.4, 0.6, 0.33, 0.014);
  solid(-5.45, -5.4, 4.65, 1.55, 1.7, 'landmark');

  for (const side of [-1, 1]) {
    const x = side * 5.1, z = side < 0 ? 1.8 : -2.4;
    box(M.dark, 'One Lumen exhibition plinth', x, 0.48, z, 4.4, 0.96, 3.2);
    box(M.stone, 'One Lumen exhibition top', x, 0.99, z, 4.55, 0.08, 3.35);
    box(M.display, 'One Lumen exhibition edge', x, 0.6, z + 1.62, 3.8, 0.045, 0.025);
    solid(x, z, 4.55, 3.35, 1.8, 'landmark');
    if (side < 0) {
      for (const [dx, dz, height] of [[-1.35, -0.6, 0.8], [-0.5, -0.55, 1.25], [0.35, -0.45, 0.95], [1.18, -0.3, 1.45], [-0.9, 0.55, 1.05], [0, 0.6, 0.72], [0.9, 0.66, 1.1]]) {
        box(M.silver, 'One Lumen city model tower', x + dx, 1.03 + height / 2, z + dz, 0.4, height, 0.4);
        box(M.display, 'One Lumen city model crown', x + dx, 1.04 + height, z + dz, 0.42, 0.035, 0.42);
      }
      box(M.dark, 'One Lumen miniature city base', x, 1.045, z, 3.5, 0.06, 2.3);
    } else {
      for (const dz of [-0.72, 0, 0.72]) {
        box(M.silver, 'One Lumen transport model base', x, 1.08, z + dz, 3.3, 0.12, 0.5);
        for (const dx of [-1.1, 0, 1.1]) box(M.display, 'One Lumen transport model vehicle', x + dx, 1.25, z + dz, 0.65, 0.22, 0.32);
      }
    }
  }
  for (const side of [-1, 1]) {
    const x = side * 6.9, z = 6.6;
    box(M.wood, 'One Lumen bench base', x, 0.3, z, 3.4, 0.45, 1.15);
    box(M.seat, 'One Lumen bench cushion', x, 0.58, z, 3.45, 0.14, 1.18);
    box(M.seat, 'One Lumen bench back', x, 0.95, z + 0.48, 3.45, 0.68, 0.16);
    solid(x, z, 3.45, 1.18, 1.4, 'landmark');
    plant(side * 9, -7.5);
  }
  for (const x of [-7, -3.5, 0, 3.5, 7]) for (const z of [-5, 0, 5]) {
    box(M.dark, 'One Lumen recessed light', x, 4.39, z, 1.85, 0.04, 0.16);
    box(warm, 'One Lumen ceiling light', x, 4.36, z, 1.7, 0.025, 0.10);
  }
  const light = new THREE.PointLight(0xe2fff5, 52, 29, 2); light.name = 'One Lumen lobby light';
  light.position.set(0, 3.7, 0); light.visible = false; group.add(light);
  return { group, colliders, update(visual, night) {
    light.visible = visual.y < 10 && Math.hypot(visual.x, visual.z) < 35;
    light.intensity = 52 + night * 18;
  } };
}
