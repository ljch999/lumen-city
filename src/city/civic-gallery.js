import * as THREE from 'three';
import { PLAYER_RADIUS } from './navigation.js';

export const CIVIC_GALLERY = { x: -67.5, z: -22.5, ceiling: 5.56 };
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(1, 1, 1, 24);

export function civicGalleryArea(x, z) {
  return Math.abs(x) <= 10.85 + PLAYER_RADIUS && Math.abs(z) <= 11 + PLAYER_RADIUS;
}

export function civicGallerySurface(x, z, feet) {
  const roof = Math.abs(x) <= 10.75 + PLAYER_RADIUS && Math.abs(z) <= 9.95 + PLAYER_RADIUS && feet + 0.2 >= CIVIC_GALLERY.ceiling;
  const canopy = Math.abs(x) <= 6.4 + PLAYER_RADIUS && z >= 9.55 - PLAYER_RADIUS && z <= 10.95 + PLAYER_RADIUS && feet + 0.2 >= 4.05;
  const sideCanopy = x >= -10.84 - PLAYER_RADIUS && x <= -10.28 + PLAYER_RADIUS && Math.abs(z) <= 2.6 + PLAYER_RADIUS && feet + 0.2 >= 4.02;
  return roof || canopy || sideCanopy ? null : 0;
}

function artwork(index) {
  const canvas = document.createElement('canvas');
  canvas.width = 768; canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('街心艺术馆无法创建展品：Canvas 2D 不可用');
  ctx.fillStyle = ['#163542', '#d3b486', '#173a45'][index]; ctx.fillRect(0, 0, 768, 512);
  if (index === 0) {
    ctx.fillStyle = '#e4b876'; ctx.beginPath(); ctx.arc(548, 140, 74, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 8; i += 1) {
      ctx.strokeStyle = i % 2 ? '#89d2c1' : '#e5e7cc'; ctx.lineWidth = 5 + i * 1.1;
      ctx.beginPath(); ctx.moveTo(-30, 210 + i * 25);
      ctx.bezierCurveTo(150, 85 + i * 22, 315, 420 - i * 12, 800, 210 + i * 29); ctx.stroke();
    }
  } else if (index === 1) {
    ctx.fillStyle = '#3c756e'; ctx.fillRect(0, 280, 768, 232);
    ctx.fillStyle = '#ebded0'; ctx.beginPath(); ctx.arc(430, 213, 125, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#263f4c';
    for (let i = 0; i < 10; i += 1) {
      const height = 52 + (i * 37 % 120);
      ctx.fillRect(i * 86 - 8, 308 - height, 55, height + 98);
    }
    ctx.fillStyle = '#dfae6a'; ctx.fillRect(0, 390, 768, 12);
  } else {
    ctx.fillStyle = '#87cbbc';
    for (let i = 0; i < 7; i += 1) {
      ctx.beginPath(); ctx.arc(104 + i * 93, 115 + (i % 2) * 42, 30 + i * 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = '#e9d8b2'; ctx.lineWidth = 8;
    for (let i = 0; i < 6; i += 1) {
      ctx.beginPath(); ctx.moveTo(-10, 245 + i * 34); ctx.lineTo(780, 295 + i * 22); ctx.stroke();
    }
  }
  ctx.fillStyle = '#eaf3e9'; ctx.font = 'bold 27px sans-serif';
  ctx.fillText(['TIDAL LINES', 'CITY / HORIZON', 'CURRENTS'][index], 30, 477);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.12, roughness: 0.72 });
}

function exhibitSign() {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('街心艺术馆无法创建展品说明：Canvas 2D 不可用');
  ctx.fillStyle = '#173c43'; ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = '#9de1d0'; ctx.fillRect(22, 24, 6, 208);
  ctx.fillStyle = '#f4f1df'; ctx.font = 'bold 34px sans-serif'; ctx.fillText('KINETIC CURRENT', 48, 72);
  ctx.fillStyle = '#b9e2d6'; ctx.font = '27px sans-serif'; ctx.fillText('STEP CLOSER', 48, 133);
  ctx.font = '22px sans-serif'; ctx.fillText('and watch the rings move', 48, 185);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.2, roughness: 0.7 });
}

export function createCivicGallery(materials) {
  const group = new THREE.Group(), colliders = [];
  group.name = 'Civic gallery public exhibition';
  const { dark, frame, stone, lobbyGlass: glass, lobbyWall: wall, lobbyWood: wood, warm, blueAlt } = materials;
  const brass = new THREE.MeshStandardMaterial({ color: 0xcaa874, metalness: 0.76, roughness: 0.28 });
  const artLight = new THREE.MeshStandardMaterial({ color: 0x8de7d7, emissive: 0x42a999, emissiveIntensity: 0.7, roughness: 0.3, metalness: 0.35 });
  function box(material, x, y, z, width, height, depth) {
    const mesh = new THREE.Mesh(BOX, material);
    mesh.position.set(x, y, z); mesh.scale.set(width, height, depth); mesh.receiveShadow = true; group.add(mesh);
    return mesh;
  }
  function cylinder(material, x, y, z, radius, height) {
    const mesh = new THREE.Mesh(CYLINDER, material);
    mesh.position.set(x, y, z); mesh.scale.set(radius, height, radius); mesh.receiveShadow = true; group.add(mesh);
    return mesh;
  }
  function solid(x, z, width, depth, top = CIVIC_GALLERY.ceiling, kind = 'building') {
    colliders.push({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2, kind, cameraMaxY: top });
  }
  box(stone, 0, -0.04, 0, 20.6, 0.08, 19);
  for (const x of [-8, -4, 0, 4, 8]) box(frame, x, 0.004, 0, 0.018, 0.008, 18.9);
  for (const z of [-8, -4, 0, 4, 8]) box(frame, 0, 0.005, z, 20.5, 0.008, 0.018);
  box(wall, 0, 5.64, 0, 21.2, 0.16, 19.6);
  box(dark, 0, 2.8, -9.4, 20.6, 5.6, 0.2); solid(0, -9.4, 20.6, 0.2);
  for (const side of [-1, 1]) {
    const x = side * 6.25;
    box(glass, x, 2.7, 9.5, 8.1, 5.05, 0.07);
    box(frame, x, 0.14, 9.52, 8.1, 0.28, 0.16); solid(x, 9.52, 8.1, 0.16);
    for (const offset of [-4, -2, 0, 2, 4]) box(frame, x + offset, 2.7, 9.53, 0.08, 5.2, 0.12);
    box(glass, side * 2.28, 1.7, 9.6, 0.24, 3.1, 0.06);
    box(frame, side * 2.15, 1.7, 9.64, 0.06, 3.1, 0.08);
    const z = side * 5.85;
    box(glass, -10.3, 2.7, z, 0.07, 5.05, 7.3);
    box(frame, -10.32, 0.14, z, 0.16, 0.28, 7.3); solid(-10.32, z, 0.16, 7.3);
    for (const offset of [-3.6, -1.8, 0, 1.8, 3.6]) box(frame, -10.34, 2.7, z + offset, 0.12, 5.2, 0.08);
    box(glass, -10.4, 1.7, side * 2.28, 0.06, 3.1, 0.24);
  }
  box(glass, 10.3, 2.7, 0, 0.07, 5.05, 18.8);
  box(frame, 10.32, 0.14, 0, 0.16, 0.28, 18.9); solid(10.32, 0, 0.16, 18.9);
  for (const z of [-9.3, -6.2, -3.1, 0, 3.1, 6.2, 9.3]) box(frame, 10.34, 2.7, z, 0.12, 5.2, 0.08);
  box(dark, 0, 5.25, 9.52, 20.6, 0.55, 0.18);
  box(dark, -10.32, 5.25, 0, 0.18, 0.55, 19);
  box(stone, 0, 4.2, 10.25, 12.8, 0.25, 1.4);
  box(warm, 0, 4.055, 10.25, 12.4, 0.045, 1.2);
  box(frame, -10.56, 4.15, 0, 0.56, 0.18, 5.2);
  box(warm, -10.56, 4.045, 0, 0.5, 0.035, 5);

  for (const [index, x] of [-6.5, 0, 6.5].entries()) {
    box(frame, x, 2.86, -9.25, 5.4, 3.15, 0.16);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(5.15, 2.9), artwork(index));
    panel.name = ['Tidal Lines', 'City Horizon', 'Currents'][index]; panel.position.set(x, 2.86, -9.15); group.add(panel);
    box(wood, x, 0.95, -9.22, 2.1, 0.35, 0.08);
    box(warm, x, 5.32, -8.7, 2.7, 0.045, 0.14);
  }
  for (const x of [-7.2, 7.2]) {
    box(wood, x, 0.48, 5.9, 3.1, 0.18, 0.9);
    box(frame, x, 0.23, 5.9, 2.8, 0.46, 0.12);
    solid(x, 5.9, 3.1, 0.9, 0.6, 'landmark');
  }
  box(stone, -5.8, 0.36, -2.0, 1.7, 0.72, 1.7);
  solid(-5.8, -2.0, 1.7, 1.7, 2.9, 'landmark');
  for (let i = 0; i < 5; i += 1) {
    const shard = box(i % 2 ? brass : blueAlt, -5.8 + (i - 2) * 0.23, 1.72 + (i % 2) * 0.17, -2.0, 0.18, 1.7 + (i % 2) * 0.3, 0.22);
    shard.rotation.z = (i - 2) * 0.13;
  }
  box(stone, 6.2, 0.32, -2.0, 1.6, 0.64, 1.6);
  solid(6.2, -2.0, 1.6, 1.6, 2.75, 'landmark');
  const sculpture = new THREE.Mesh(new THREE.IcosahedronGeometry(0.8, 1), brass);
  sculpture.name = 'Folded light sculpture'; sculpture.position.set(6.2, 1.55, -2); sculpture.scale.set(1, 1.5, 0.6); group.add(sculpture);
  cylinder(stone, 0, 0.23, -2.0, 1.3, 0.46);
  cylinder(frame, 0, 0.49, -2.0, 1.08, 0.08);
  solid(0, -2.0, 2.7, 2.7, 4.7, 'landmark');
  const kinetic = new THREE.Group(); kinetic.name = 'Kinetic current'; kinetic.position.set(0, 2.35, -2); group.add(kinetic);
  for (let i = 0; i < 3; i += 1) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.14 - i * 0.21, 0.055, 8, 48), i === 1 ? artLight : brass);
    ring.rotation.set(i === 0 ? 0 : 0.7 + i * 0.24, i * 0.75, i * 0.4);
    ring.userData.spatialChunk = true; kinetic.add(ring);
  }
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 1), artLight);
  core.userData.spatialChunk = true; kinetic.add(core);
  box(wood, 2.65, 0.55, -0.1, 0.8, 1.1, 0.55);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.4), exhibitSign());
  sign.position.set(2.65, 1.15, 0.19); sign.name = 'Kinetic current exhibit sign'; group.add(sign);
  solid(2.65, -0.1, 0.8, 0.55, 1.2, 'landmark');
  for (const x of [-7, 0, 7]) for (const z of [-5, 1, 7]) box(warm, x, 5.52, z, 1.8, 0.04, 0.14);
  const light = new THREE.PointLight(0xffe6c4, 55, 25, 2); light.position.set(0, 4.9, 0); light.visible = false; group.add(light);
  return {
    group, colliders,
    update(visual, night, delta, player) {
      const near = player.y < 4 && Math.hypot(player.x, player.z + 2) < 4;
      kinetic.rotation.y += delta * (near ? 0.8 : 0.22);
      light.visible = visual.y < 12 && Math.hypot(visual.x, visual.z) < 35;
      light.intensity = 55 + night * 18;
      artLight.emissiveIntensity = near ? 1.5 : 0.7 + night * 0.4;
    },
  };
}
