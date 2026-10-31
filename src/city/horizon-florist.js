import * as THREE from 'three';
import { PLAYER_RADIUS } from './navigation.js';

export const HORIZON_FLORIST = { x: 67.5, z: -22.5, ceiling: 4.42 };

const boxGeometry = new THREE.BoxGeometry(1, 1, 1);
const potGeometry = new THREE.CylinderGeometry(0.5, 0.39, 1, 12);
const stemGeometry = new THREE.CylinderGeometry(0.5, 0.5, 1, 6);
const leafGeometry = new THREE.SphereGeometry(0.5, 8, 6);
const petalGeometry = new THREE.SphereGeometry(0.5, 8, 6);
const shopMaterials = {
  floor: new THREE.MeshStandardMaterial({ color: 0xc4bdb0, roughness: 0.86 }),
  floorInlay: new THREE.MeshStandardMaterial({ color: 0x9aaf9e, roughness: 0.86 }),
  green: new THREE.MeshStandardMaterial({ color: 0x476354, roughness: 0.87 }),
  deepGreen: new THREE.MeshStandardMaterial({ color: 0x2c4d3b, roughness: 0.88 }),
  lightGreen: new THREE.MeshStandardMaterial({ color: 0x749a71, roughness: 0.9 }),
  cream: new THREE.MeshStandardMaterial({ color: 0xeee4c5, roughness: 0.86 }),
  coral: new THREE.MeshStandardMaterial({ color: 0xc97069, roughness: 0.84 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xd6a75e, roughness: 0.86 }),
  mauve: new THREE.MeshStandardMaterial({ color: 0x9e779e, roughness: 0.87 }),
  clay: new THREE.MeshStandardMaterial({ color: 0xa66e55, roughness: 0.93 }),
  palePot: new THREE.MeshStandardMaterial({ color: 0xc2bca6, roughness: 0.92 }),
};

export function horizonFloristArea(x, z) {
  return Math.abs(x) <= 9.8 + PLAYER_RADIUS && Math.abs(z) <= 10.4 + PLAYER_RADIUS;
}

export function horizonFloristSurface(x, z, feet) {
  const roof = Math.abs(x) <= 9.6 + PLAYER_RADIUS && Math.abs(z) <= 9.2 + PLAYER_RADIUS && feet + 0.2 >= HORIZON_FLORIST.ceiling;
  const canopy = Math.abs(x) <= 3.15 + PLAYER_RADIUS && z >= 8.9 - PLAYER_RADIUS && z <= 10.2 + PLAYER_RADIUS && feet + 0.2 >= 3.5;
  return roof || canopy ? null : 0;
}

function wallSign() {
  const canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('HORIZON 花店无法创建招牌：Canvas 2D 不可用');
  ctx.fillStyle = '#344e43'; ctx.fillRect(0, 0, 768, 128);
  ctx.fillStyle = '#eceddb'; ctx.font = 'bold 34px sans-serif'; ctx.fillText('FRESH FLOWERS  /  BOTANICAL STUDIO', 28, 55);
  ctx.fillStyle = '#adc9ac'; ctx.font = '24px sans-serif'; ctx.fillText('PLANTS  ·  SEASONAL BOUQUETS  ·  FLORAL DESIGN', 30, 101);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: texture });
}

export function createHorizonFlorist(materials) {
  const group = new THREE.Group(), colliders = [];
  group.name = 'Horizon florist';
  const { dark, frame, stone, lobbyGlass: glass, lobbyWall: wall, lobbyWood: wood, cool, warm } = materials;
  const plantBatches = [];
  function mesh(geometry, material, name, x, y, z, sx, sy, sz) {
    const item = new THREE.Mesh(geometry, material);
    item.name = name; item.position.set(x, y, z); item.scale.set(sx, sy, sz); item.receiveShadow = true;
    group.add(item); return item;
  }
  const box = (material, name, x, y, z, w, h, d) => mesh(boxGeometry, material, name, x, y, z, w, h, d);
  function solid(x, z, w, d, height, kind = 'building') {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, kind, cameraMaxY: height });
  }
  function plantPart(geometry, material, x, y, z, sx, sy, sz, ry = 0, rz = 0) {
    let batch = plantBatches.find((item) => item.geometry === geometry && item.material === material);
    if (!batch) { batch = { geometry, material, parts: [] }; plantBatches.push(batch); }
    batch.parts.push([x, y, z, sx, sy, sz, ry, rz]);
  }

  box(shopMaterials.floor, 'florist floor', 0, -0.035, 0, 19.2, 0.07, 18.4);
  box(shopMaterials.floorInlay, 'florist floor inlay', 0, 0.004, 0, 2.7, 0.008, 15.5);
  for (const x of [-8, -4, 4, 8]) box(frame, 'florist floor joint', x, 0.004, 0, 0.012, 0.008, 18.2);
  for (const z of [-8, -4, 0, 4, 8]) box(frame, 'florist floor joint', 0, 0.005, z, 19, 0.008, 0.012);
  box(wall, 'florist ceiling', 0, 4.56, 0, 19.2, 0.28, 18.4);
  box(wall, 'florist back wall', 0, 2.2, -9.1, 19.2, 4.4, 0.2); solid(0, -9.1, 19.2, 0.2, 4.42);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 0.78), wallSign());
  sign.name = 'florist studio wall sign'; sign.position.set(0, 3.64, -8.98); group.add(sign);
  for (const side of [-1, 1]) {
    const x = side * 9.5;
    box(glass, 'florist side glazing', x, 2.1, 0, 0.08, 3.8, 18.2);
    box(frame, 'florist glazing base', x, 0.18, 0, 0.18, 0.36, 18.2); solid(x, 0, 0.18, 18.2, 4.42);
    for (const z of [-9, -6, -3, 0, 3, 6, 9]) box(frame, 'florist side mullion', x, 2.1, z, 0.18, 4.2, 0.09);
    box(glass, 'florist front glazing', side * 5.8, 2.1, 9.1, 7.4, 3.8, 0.08);
    box(frame, 'florist front glazing base', side * 5.8, 0.18, 9.1, 7.4, 0.36, 0.18); solid(side * 5.8, 9.1, 7.4, 0.18, 4.42);
    for (const dx of [-3.65, -1.8, 0, 1.8, 3.65]) box(frame, 'florist front mullion', side * 5.8 + dx, 2.1, 9.1, 0.09, 4.2, 0.18);
    box(glass, 'florist open door', side * 2.06, 1.7, 9.18, 0.24, 3.2, 0.07);
    box(frame, 'florist door handle', side * 1.94, 1.08, 9.23, 0.06, 0.55, 0.08);
  }
  box(dark, 'florist entrance fascia', 0, 4.13, 9.1, 19.2, 0.58, 0.2);
  box(shopMaterials.green, 'florist awning', 0, 3.62, 9.55, 6.3, 0.18, 1.3);
  box(warm, 'florist awning light', 0, 3.51, 9.55, 5.9, 0.04, 1.1);

  function plant(x, y, z, scale, flowers, tint = shopMaterials.clay) {
    plantPart(potGeometry, tint, x, y + scale * 0.18, z, scale * 0.6, scale * 0.36, scale * 0.6);
    for (let i = 0; i < 3; i += 1) {
      const angle = i * Math.PI * 2 / 3, px = x + Math.cos(angle) * scale * 0.14, pz = z + Math.sin(angle) * scale * 0.14;
      plantPart(stemGeometry, shopMaterials.deepGreen, px, y + scale * 0.52, pz, scale * 0.035, scale * 0.46, scale * 0.035);
      for (const [height, swing] of [[0.43, 0], [0.57, 1.3]]) {
        const leafAngle = angle + swing;
        plantPart(leafGeometry, i % 2 ? shopMaterials.green : shopMaterials.lightGreen,
          x + Math.cos(leafAngle) * scale * 0.25, y + scale * height, z + Math.sin(leafAngle) * scale * 0.25,
          scale * 0.38, scale * 0.12, scale * 0.19, -leafAngle, 0.18);
      }
      if (!flowers) continue;
      const color = [shopMaterials.coral, shopMaterials.cream, shopMaterials.gold, shopMaterials.mauve][flowers - 1];
      for (let j = 0; j < 5; j += 1) {
        const a = j * Math.PI * 2 / 5;
        plantPart(petalGeometry, color, px + Math.cos(a) * scale * 0.12, y + scale * (0.83 + Math.sin(a) * 0.12),
          pz + scale * 0.03, scale * 0.23, scale * 0.17, scale * 0.14, 0, a);
      }
      plantPart(petalGeometry, shopMaterials.gold, px, y + scale * 0.83, pz + scale * 0.1, scale * 0.12, scale * 0.12, scale * 0.12);
    }
  }

  // The worktops and planters frame an unobstructed path from the street.
  for (const side of [-1, 1]) {
    const x = side * 6.3;
    box(wood, 'window display table', x, 0.74, 6.65, 4.7, 0.16, 1.3);
    for (const dx of [-1.9, 1.9]) for (const dz of [-0.42, 0.42]) box(frame, 'window table leg', x + dx, 0.35, 6.65 + dz, 0.08, 0.7, 0.08);
    solid(x, 6.65, 4.7, 1.3, 1.6, 'landmark');
    for (let i = 0; i < 5; i += 1) plant(x - 1.68 + i * 0.84, 0.82, 6.65, 0.82 + (i % 2) * 0.1, (i + (side > 0 ? 1 : 0)) % 4 + 1);
  }
  for (const y of [0.78, 1.62, 2.46]) {
    box(wood, 'flower wall shelf', 0, y, -8.17, 16.0, 0.12, 1.25);
    for (const x of [-7.5, -3.75, 0, 3.75, 7.5]) box(frame, 'flower wall support', x, y - 0.36, -8.17, 0.06, 0.72, 0.9);
    for (let i = 0; i < 9; i += 1) plant(-7.2 + i * 1.8, y + 0.06, -8.16, 0.72 + (i % 2) * 0.08, (i + Math.round(y * 10)) % 4 + 1, i % 2 ? shopMaterials.clay : shopMaterials.palePot);
  }
  solid(0, -8.17, 16, 1.25, 3.2, 'landmark');
  box(wood, 'florist checkout', -6.2, 0.66, 0.2, 3.9, 1.32, 1.5);
  box(stone, 'florist checkout top', -6.2, 1.35, 0.2, 4.05, 0.09, 1.65);
  box(frame, 'florist register', -6.9, 1.58, 0.28, 0.7, 0.38, 0.12);
  box(cool, 'florist register screen', -6.9, 1.58, 0.36, 0.55, 0.25, 0.02);
  plant(-4.9, 1.4, 0.2, 0.85, 1, shopMaterials.palePot);
  solid(-6.2, 0.2, 4.05, 1.65, 1.7, 'landmark');
  box(wood, 'florist workbench', 6.0, 0.77, -2.3, 4.2, 0.14, 1.8);
  for (const dx of [-1.7, 1.7]) for (const dz of [-0.6, 0.6]) box(frame, 'workbench leg', 6 + dx, 0.38, -2.3 + dz, 0.09, 0.76, 0.09);
  box(dark, 'cutting mat', 6.0, 0.86, -2.3, 1.9, 0.035, 1.05);
  box(shopMaterials.cream, 'wrapping paper', 7.15, 0.88, -2.35, 0.7, 0.05, 0.72);
  box(frame, 'florist scissors blade', 6.6, 0.89, -2.45, 0.52, 0.035, 0.07).rotation.y = 0.35;
  box(dark, 'florist scissors handle', 6.3, 0.9, -2.35, 0.18, 0.04, 0.12);
  plant(4.55, 0.84, -2.35, 1.15, 2, shopMaterials.palePot);
  solid(6, -2.3, 4.2, 1.8, 1.7, 'landmark');
  for (const [x, z] of [[-8.2, -6.2], [8.2, -6.2], [-8.1, 3.8], [8.1, 3.8], [-3.25, 1.5], [3.25, 1.5]]) {
    plant(x, 0, z, 1.45, 0, shopMaterials.palePot);
    solid(x, z, 0.9, 0.9, 1.4, 'landmark');
  }
  const transform = new THREE.Object3D();
  for (const { geometry, material, parts } of plantBatches) {
    const batch = new THREE.InstancedMesh(geometry, material, parts.length);
    batch.name = 'florist plant details'; batch.receiveShadow = true;
    parts.forEach(([x, y, z, sx, sy, sz, ry, rz], index) => {
      transform.position.set(x, y, z); transform.scale.set(sx, sy, sz); transform.rotation.set(0, ry, rz); transform.updateMatrix();
      batch.setMatrixAt(index, transform.matrix);
    });
    batch.instanceMatrix.needsUpdate = true; group.add(batch);
  }
  for (const x of [-6, 0, 6]) for (const z of [-6, 0, 6]) box(warm, 'florist ceiling light', x, 4.39, z, 1.8, 0.04, 0.16);
  const light = new THREE.PointLight(0xffe8c9, 43, 25, 2); light.name = 'florist interior light'; light.position.set(0, 3.7, 0); light.visible = false; group.add(light);
  return { group, colliders, update(position, night) {
    light.visible = position.y < 10 && Math.hypot(position.x, position.z) < 35;
    light.intensity = 43 + night * 18;
  } };
}
