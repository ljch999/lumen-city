import * as THREE from 'three';
import { PLAYER_RADIUS } from './navigation.js';

export const NOVA_LOBBY = { x: 22.5, z: -22.5, ceiling: 4.42 };
const BOX = new THREE.BoxGeometry(1, 1, 1);
const POT = new THREE.CylinderGeometry(0.38, 0.31, 0.7, 12);
const LEAF = new THREE.SphereGeometry(1, 10, 7);

export function novaLobbyArea(x, z) {
  return Math.abs(x) <= 10.85 + PLAYER_RADIUS && Math.abs(z) <= 10.85 + PLAYER_RADIUS;
}

export function novaLobbySurface(x, z, feet) {
  const roof = Math.abs(x) <= 10.6 + PLAYER_RADIUS && Math.abs(z) <= 9.8 + PLAYER_RADIUS && feet + 0.2 >= NOVA_LOBBY.ceiling;
  const frontCanopy = Math.abs(x) <= 2.9 + PLAYER_RADIUS && z >= 9.65 - PLAYER_RADIUS && z <= 10.85 + PLAYER_RADIUS && feet + 0.2 >= 3.62;
  const sideCanopy = x >= -10.85 - PLAYER_RADIUS && x <= -10.45 + PLAYER_RADIUS && Math.abs(z) <= 2.9 + PLAYER_RADIUS && feet + 0.2 >= 3.62;
  return roof || frontCanopy || sideCanopy ? null : 0;
}

function directoryMaterial() {
  const canvas = document.createElement('canvas');
  canvas.width = 768; canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('NOVA 大堂无法创建导览：Canvas 2D 不可用');
  ctx.fillStyle = '#19373e'; ctx.fillRect(0, 0, 768, 512);
  ctx.fillStyle = '#91e4d5'; ctx.fillRect(30, 34, 9, 438);
  ctx.fillStyle = '#e7f8f2'; ctx.font = 'bold 60px sans-serif'; ctx.fillText('NOVA', 68, 105);
  ctx.fillStyle = '#acd9d1'; ctx.font = '27px sans-serif'; ctx.fillText('CITY LOUNGE  /  PUBLIC ATRIUM', 70, 150);
  ctx.fillStyle = '#71a9a5'; ctx.fillRect(70, 180, 628, 3);
  ctx.fillStyle = '#e4f2ee'; ctx.font = '30px sans-serif';
  ctx.fillText('01   RECEPTION', 70, 254);
  ctx.fillText('02   CITY LOUNGE', 70, 316);
  ctx.fillText('03   WORKSPACE  /  MEETING', 70, 378);
  ctx.fillStyle = '#99c9be'; ctx.font = '21px sans-serif'; ctx.fillText('WELCOME TO LUMEN CITY', 70, 449);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.2, roughness: 0.7 });
}

export function createNovaCityLobby(materials) {
  const group = new THREE.Group(), colliders = [], batches = new Map(), transform = new THREE.Object3D();
  group.name = 'NOVA city lounge';
  const { dark, frame, stone, lobbyGlass: glass, lobbyWall: wall, lobbyWood: wood, cool, warm, blueAlt, foliageLight } = materials;
  function box(material, x, y, z, width, height, depth) {
    if (!batches.has(material)) batches.set(material, []);
    transform.position.set(x, y, z); transform.rotation.set(0, 0, 0); transform.scale.set(width, height, depth); transform.updateMatrix();
    batches.get(material).push(transform.matrix.clone());
  }
  function solid(x, z, width, depth, top = NOVA_LOBBY.ceiling, kind = 'building') {
    colliders.push({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2, kind, cameraMaxY: top });
  }

  box(stone, 0, -0.04, 0, 21.0, 0.08, 19.4);
  for (const x of [-9, -6, -3, 0, 3, 6, 9]) box(frame, x, 0.004, 0, 0.018, 0.008, 19.2);
  for (const z of [-8, -4, 0, 4, 8]) box(frame, 0, 0.005, z, 20.8, 0.008, 0.018);
  box(blueAlt, 0, 0.012, 5.2, 3.4, 0.015, 8.8);
  box(wall, 0, 4.56, 0, 21.2, 0.28, 19.6);
  box(dark, 0, 2.21, -9.65, 21, 4.42, 0.15);
  solid(0, -9.65, 21, 0.15);

  for (const side of [-1, 1]) {
    const x = side * 6.3;
    box(glass, x, 2.15, 9.68, 8.3, 4.0, 0.06);
    box(frame, x, 0.17, 9.7, 8.3, 0.34, 0.15);
    solid(x, 9.7, 8.3, 0.15);
    for (const dx of [-4.1, -2.05, 0, 2.05, 4.1]) box(frame, x + dx, 2.12, 9.71, 0.08, 4.15, 0.12);
    box(glass, side * 2.2, 1.67, 9.76, 0.25, 3.05, 0.05);
    box(frame, side * 2.07, 1.67, 9.79, 0.06, 3.05, 0.08);
  }
  box(glass, 10.48, 2.14, 0, 0.06, 4.0, 19.3);
  box(frame, 10.5, 0.17, 0, 0.15, 0.34, 19.4);
  solid(10.5, 0, 0.15, 19.4);
  for (const z of [-9.5, -6.3, -3.15, 0, 3.15, 6.3, 9.5]) box(frame, 10.51, 2.12, z, 0.12, 4.15, 0.08);
  for (const side of [-1, 1]) {
    const z = side * 5.9;
    box(glass, -10.48, 2.14, z, 0.06, 4.0, 7.6);
    box(frame, -10.5, 0.17, z, 0.15, 0.34, 7.6);
    solid(-10.5, z, 0.15, 7.6);
    for (const dz of [-3.7, -1.85, 0, 1.85, 3.7]) box(frame, -10.51, 2.12, z + dz, 0.12, 4.15, 0.08);
    box(glass, -10.56, 1.67, side * 2.2, 0.05, 3.05, 0.25);
    box(frame, -10.59, 1.67, side * 2.07, 0.08, 3.05, 0.06);
  }
  box(dark, 0, 4.17, 9.72, 21, 0.5, 0.18);
  box(dark, -10.52, 4.17, 0, 0.18, 0.5, 19.4);
  box(frame, 0, 3.72, 10.22, 5.8, 0.2, 1.05);
  box(warm, 0, 3.6, 10.2, 5.4, 0.04, 0.88);
  box(frame, -10.65, 3.72, 0, 0.4, 0.2, 5.8);
  box(warm, -10.65, 3.6, 0, 0.35, 0.04, 5.4);

  box(wood, -4.6, 2.15, -9.53, 8.4, 3.6, 0.08);
  for (let x = -8.2; x <= -1; x += 0.6) box(frame, x, 2.14, -9.47, 0.035, 3.3, 0.04);
  box(stone, -4.5, 0.58, -5.1, 5.0, 1.16, 1.35);
  box(wood, -4.5, 1.18, -5.1, 5.2, 0.08, 1.5);
  box(cool, -4.5, 0.25, -4.4, 4.2, 0.05, 0.03);
  box(dark, -5.1, 1.48, -5.15, 0.7, 0.43, 0.08);
  box(cool, -5.1, 1.48, -5.09, 0.6, 0.32, 0.02);
  box(wall, -3.2, 1.25, -5.0, 0.7, 0.06, 0.4);
  solid(-4.5, -5.1, 5.2, 1.5, 1.23, 'landmark');
  const directory = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.3), directoryMaterial());
  directory.name = 'NOVA lobby directory'; directory.position.set(1.7, 2.55, -9.53); group.add(directory);
  for (const x of [5.2, 8.2]) {
    box(frame, x, 1.68, -9.52, 2.4, 3.35, 0.12);
    for (const side of [-1, 1]) box(materials.silverAlt, x + side * 0.53, 1.56, -9.43, 1.05, 3.05, 0.05);
    box(cool, x, 3.46, -9.4, 0.45, 0.12, 0.03);
  }
  for (const z of [-1.6, 3.0]) {
    box(dark, 6.6, 0.45, z, 3.5, 0.32, 1.2);
    box(blueAlt, 6.6, 0.66, z, 3.4, 0.12, 1.1);
    box(blueAlt, 6.6, 1.03, z - 0.53, 3.4, 0.66, 0.14);
    for (const dx of [-1.4, 1.4]) box(frame, 6.6 + dx, 0.2, z, 0.1, 0.4, 0.9);
    solid(6.6, z, 3.5, 1.2, 1.36, 'landmark');
  }
  box(wood, 4.65, 0.44, 0.7, 1.0, 0.1, 1.4);
  box(frame, 4.65, 0.22, 0.7, 0.12, 0.44, 0.12);
  solid(4.65, 0.7, 1.0, 1.4, 0.49, 'landmark');
  for (const [x, z] of [[-8.5, 7.4], [8.5, 7.4], [-8.5, -7.1]]) {
    const pot = new THREE.Mesh(POT, frame); pot.position.set(x, 0.35, z); pot.name = 'NOVA lobby planter'; group.add(pot);
    box(wood, x, 1.05, z, 0.08, 0.8, 0.08);
    for (const [dx, dy, dz] of [[-0.2, 1.42, 0], [0.2, 1.52, 0], [0, 1.72, -0.1]]) {
      const leaf = new THREE.Mesh(LEAF, foliageLight); leaf.position.set(x + dx, dy, z + dz); leaf.scale.set(0.34, 0.3, 0.34); group.add(leaf);
    }
    solid(x, z, 0.8, 0.8, 2, 'landmark');
  }
  for (const x of [-7, 0, 7]) for (const z of [-6, 0, 6]) box(warm, x, 4.39, z, 1.8, 0.04, 0.16);
  for (const [material, matrices] of batches) {
    const mesh = new THREE.InstancedMesh(BOX, material, matrices.length);
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    mesh.instanceMatrix.needsUpdate = true; mesh.receiveShadow = true; group.add(mesh);
  }
  const light = new THREE.PointLight(0xffe5c5, 42, 24, 2); light.position.set(0, 3.45, 0); light.visible = false; group.add(light);
  return {
    group, colliders,
    routes: [{ points: [{ x: 0, z: 11.8 }, { x: 0, z: 6.5 }, { x: -4.3, z: 1 }, { x: -4.5, z: -3.5 }], capacity: 1, cycleGroup: 'nova-city-lounge', pauseEnd: 8 }],
    update(position, night) {
      light.visible = position.y < 10 && Math.hypot(position.x, position.z) < 35;
      light.intensity = 42 + night * 16;
    },
  };
}
