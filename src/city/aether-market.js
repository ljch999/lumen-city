import * as THREE from 'three';
import { PLAYER_RADIUS } from './navigation.js';

export const AETHER_MARKET = { x: 22.5, z: 67.5, ceiling: 4.42, entranceX: 22.5, entranceZ: 57.0 };
const BOX = new THREE.BoxGeometry(1, 1, 1);
const SPHERE = new THREE.SphereGeometry(1, 10, 8);
const CYLINDER = new THREE.CylinderGeometry(1, 1, 1, 16);
const materials = {
  floor: new THREE.MeshStandardMaterial({ color: 0xc3bcae, roughness: 0.83 }),
  grout: new THREE.MeshStandardMaterial({ color: 0x888777, roughness: 0.92 }),
  plaster: new THREE.MeshStandardMaterial({ color: 0xe0dfcf, roughness: 0.86 }),
  green: new THREE.MeshStandardMaterial({ color: 0x315b4f, roughness: 0.73 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x263b38, roughness: 0.55, metalness: 0.15 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xb9c4bb, roughness: 0.35, metalness: 0.72 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x967357, roughness: 0.78 }),
  pale: new THREE.MeshStandardMaterial({ color: 0xf0e8d4, roughness: 0.79 }),
  tomato: new THREE.MeshStandardMaterial({ color: 0xb6503f, roughness: 0.56 }),
  citrus: new THREE.MeshStandardMaterial({ color: 0xe5a540, roughness: 0.59 }),
  apple: new THREE.MeshStandardMaterial({ color: 0x9aaf60, roughness: 0.63 }),
  foliage: new THREE.MeshStandardMaterial({ color: 0x5d805d, roughness: 0.92 }),
  light: new THREE.MeshStandardMaterial({ color: 0xb8ecda, emissive: 0x60b89c, emissiveIntensity: 0.68 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xd2e8db, transparent: true, opacity: 0.24, roughness: 0.18, metalness: 0.08, depthWrite: false }),
};

export function aetherMarketArea(x, z) {
  return Math.abs(x) <= 9.8 + PLAYER_RADIUS && Math.abs(z) <= 10.3 + PLAYER_RADIUS;
}

export function aetherMarketSurface(x, z, feet) {
  const roof = Math.abs(x) <= 9.6 + PLAYER_RADIUS && Math.abs(z) <= 9.2 + PLAYER_RADIUS && feet + 0.2 >= AETHER_MARKET.ceiling;
  const canopy = Math.abs(x) <= 3.2 + PLAYER_RADIUS && z >= 8.9 - PLAYER_RADIUS && z <= 10.2 + PLAYER_RADIUS && feet + 0.2 >= 3.5;
  return roof || canopy ? null : 0;
}

function signMaterial(title, subtitle) {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 384;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('AETHER MARKET 无法创建店内标识：Canvas 2D 不可用');
  ctx.fillStyle = '#244e42'; ctx.fillRect(0, 0, 1024, 384);
  ctx.fillStyle = '#b8d3b3'; ctx.fillRect(36, 42, 9, 300);
  ctx.fillStyle = '#f2eddb'; ctx.font = 'bold 66px sans-serif'; ctx.fillText(title, 76, 139);
  ctx.fillStyle = '#c4dbb7'; ctx.font = '31px sans-serif'; ctx.fillText(subtitle, 78, 202);
  ctx.fillStyle = '#e1be80'; ctx.fillRect(77, 250, 850, 4);
  ctx.font = '27px sans-serif'; ctx.fillText('GOOD FOOD  /  CLOSE TO HOME', 78, 306);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.12, roughness: 0.85 });
}

function packageMaterial(base, ink, label) {
  const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('AETHER MARKET 无法创建商品包装：Canvas 2D 不可用');
  ctx.fillStyle = base; ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = ink; ctx.fillRect(18, 20, 220, 8); ctx.fillRect(18, 224, 220, 6);
  ctx.font = 'bold 30px sans-serif'; ctx.fillText('AETHER', 24, 76);
  ctx.font = '18px sans-serif'; ctx.fillText('CITY MARKET', 24, 104);
  ctx.beginPath(); ctx.arc(128, 151, 31, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = base; ctx.fillRect(125, 130, 6, 42);
  ctx.fillStyle = ink; ctx.font = 'bold 18px sans-serif'; ctx.fillText(label, 24, 204);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, roughness: 0.86 });
}

export function createAetherMarket(shared) {
  const group = new THREE.Group(), colliders = [];
  group.name = 'Aether city market';
  const { frame, lobbyGlass, warm } = shared;
  const packages = [
    packageMaterial('#e5d6b4', '#36594d', 'GRAINS'),
    packageMaterial('#b36f59', '#f1e5ca', 'ROASTED'),
    packageMaterial('#638577', '#f1e5ca', 'HERBS'),
    packageMaterial('#c6a15e', '#31574a', 'OAT'),
  ];
  function box(material, name, x, y, z, width, height, depth) {
    const mesh = new THREE.Mesh(BOX, material); mesh.name = name;
    mesh.position.set(x, y, z); mesh.scale.set(width, height, depth); mesh.receiveShadow = true; group.add(mesh); return mesh;
  }
  function round(material, name, x, y, z, radius, height) {
    const mesh = new THREE.Mesh(CYLINDER, material); mesh.name = name;
    mesh.position.set(x, y, z); mesh.scale.set(radius, height, radius); mesh.receiveShadow = true; group.add(mesh); return mesh;
  }
  function solid(x, z, width, depth, top = AETHER_MARKET.ceiling, kind = 'building') {
    colliders.push({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2, kind, cameraMaxY: top });
  }
  function displaySign(title, subtitle, x, y, z, width, height) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), signMaterial(title, subtitle));
    mesh.name = 'market information sign'; mesh.position.set(x, y, z); group.add(mesh);
  }
  function pack(x, y, z, index, width = 0.26, height = 0.38, depth = 0.27) {
    return box(packages[index % packages.length], 'packaged grocery', x, y, z, width, height, depth);
  }

  box(materials.floor, 'market tile floor', 0, -0.04, 0, 19.2, 0.08, 18.4);
  for (let x = -9; x <= 9; x += 1.5) box(materials.grout, 'market floor joint', x, 0.006, 0, 0.015, 0.008, 18.2);
  for (let z = -8; z <= 8; z += 2) box(materials.grout, 'market floor joint', 0, 0.007, z, 19, 0.008, 0.015);
  box(materials.plaster, 'market ceiling', 0, 4.56, 0, 19.2, 0.28, 18.4);
  box(materials.green, 'market back wall', 0, 2.2, -9.1, 19.2, 4.4, 0.2); solid(0, -9.1, 19.2, 0.2);
  for (const side of [-1, 1]) {
    const x = side * 9.5;
    box(lobbyGlass, 'market side glazing', x, 2.1, 0, 0.08, 3.8, 18.2);
    box(frame, 'market side sill', x, 0.18, 0, 0.18, 0.36, 18.2); solid(x, 0, 0.18, 18.2);
    for (const z of [-9, -6, -3, 0, 3, 6, 9]) box(frame, 'market side mullion', x, 2.1, z, 0.18, 4.2, 0.09);
    box(lobbyGlass, 'market front glazing', side * 5.8, 2.1, 9.1, 7.4, 3.8, 0.08);
    box(materials.green, 'market front sill', side * 5.8, 0.18, 9.1, 7.4, 0.36, 0.18); solid(side * 5.8, 9.1, 7.4, 0.18);
    for (const dx of [-3.65, -1.8, 0, 1.8, 3.65]) box(frame, 'market front mullion', side * 5.8 + dx, 2.1, 9.1, 0.09, 4.2, 0.18);
    box(lobbyGlass, 'market open door', side * 2.06, 1.7, 9.18, 0.24, 3.2, 0.07);
    box(materials.metal, 'market door handle', side * 1.94, 1.08, 9.23, 0.06, 0.55, 0.08);
    for (const xOffset of [7.9, 8.6]) box(materials.green, 'market facade fin', side * xOffset, 2.05, 9.2, 0.09, 3.8, 0.18);
  }
  box(materials.green, 'market fascia', 0, 4.13, 9.1, 19.2, 0.58, 0.2);
  box(materials.green, 'market canopy', 0, 3.62, 9.55, 6.4, 0.18, 1.3);
  box(warm, 'market canopy light', 0, 3.51, 9.55, 6, 0.04, 1.1);
  displaySign('FRESH EVERY DAY', 'LOCAL PRODUCE  ·  PANTRY  ·  COLD DRINKS', 0, 3.38, -8.96, 9, 1.05);

  for (const x of [-4.3, 4.3]) {
    box(materials.dark, 'grocery island base', x, 0.17, -1.3, 1.65, 0.34, 6.8);
    for (const y of [0.42, 0.96, 1.5, 2.04]) {
      box(materials.wood, 'grocery island shelf', x, y, -1.3, 1.65, 0.08, 6.8);
      box(materials.pale, 'grocery shelf label strip', x, y + 0.06, 2.12, 1.55, 0.08, 0.03);
      if (y > 2) continue;
      for (const side of [-1, 1]) for (let i = 0; i < 17; i += 1) {
        const h = 0.30 + (i % 3) * 0.035;
        pack(x + side * 0.39, y + 0.04 + h / 2, -4.35 + i * 0.38, i + Math.round(y * 10), 0.47, h, 0.27);
      }
    }
    for (const z of [-4.63, 2.03]) box(materials.green, 'grocery shelf end', x, 1.23, z, 1.67, 1.9, 0.08);
    displaySign(x < 0 ? 'PANTRY' : 'DAILY GOODS', 'AETHER MARKET', x, 1.72, 2.08, 1.48, 0.48);
    solid(x, -1.3, 1.67, 6.8, 2.15, 'landmark');
  }

  box(materials.green, 'seasonal display base', 0, 0.48, 0, 2.5, 0.96, 2.1);
  box(materials.wood, 'seasonal display top', 0, 0.99, 0, 2.6, 0.08, 2.2);
  let featured;
  for (let row = 0; row < 3; row += 1) for (let col = 0; col < 5; col += 1) {
    const product = pack(-0.9 + col * 0.45, 1.2, -0.66 + row * 0.65, row + col, 0.33, 0.34, 0.32);
    if (row === 2 && col === 2) {
      featured = product;
      featured.name = 'Aether featured grocery';
      featured.userData.spatialChunk = true;
    }
  }
  displaySign('CITY PICKS', 'SEASONAL SELECTION', 0, 0.69, 1.07, 1.8, 0.4);
  solid(0, 0, 2.6, 2.2, 1.5, 'landmark');

  box(materials.dark, 'cold cabinet back', 0, 1.25, -8.42, 16.2, 2.5, 0.08);
  box(materials.dark, 'cold cabinet base', 0, 0.16, -7.8, 16.2, 0.32, 1.3);
  for (const x of [-8.06, 8.06]) box(materials.dark, 'cold cabinet side', x, 1.35, -7.8, 0.08, 2.2, 1.3);
  box(materials.metal, 'cold cabinet crown', 0, 2.53, -7.8, 16.25, 0.12, 1.35);
  box(materials.light, 'cold cabinet light strip', 0, 2.41, -7.12, 15.8, 0.05, 0.04);
  for (const y of [0.48, 1.08, 1.68]) {
    box(materials.metal, 'cold cabinet shelf', 0, y, -7.8, 15.8, 0.06, 1.15);
    for (let i = 0; i < 24; i += 1) pack(-7.5 + i * 0.65, y + 0.24, -7.53, i + Math.round(y * 10), 0.39, 0.42, 0.24);
  }
  for (const x of [-7.95, -5.3, -2.65, 0, 2.65, 5.3, 7.95]) box(materials.metal, 'cold cabinet door frame', x, 1.36, -7.12, 0.07, 2.13, 0.08);
  for (const x of [-6.625, -3.975, -1.325, 1.325, 3.975, 6.625]) {
    box(materials.glass, 'cold cabinet glass', x, 1.36, -7.11, 2.57, 2.05, 0.04);
    box(materials.metal, 'cold cabinet handle', x + 1.08, 1.37, -7.04, 0.04, 0.55, 0.07);
  }
  solid(0, -7.8, 16.25, 1.35, 2.7, 'landmark');

  box(materials.wood, 'produce table body', 6.75, 0.42, 5.0, 3.1, 0.84, 2.1);
  box(materials.dark, 'produce table top', 6.75, 0.89, 5.0, 3.2, 0.1, 2.2);
  for (let bin = 0; bin < 3; bin += 1) {
    const x = 5.75 + bin;
    box(materials.wood, 'produce crate', x, 1.03, 5, 0.92, 0.22, 1.85);
    box(materials.dark, 'produce crate lining', x, 1.15, 5, 0.83, 0.02, 1.73);
    for (let row = 0; row < 4; row += 1) for (let col = 0; col < 3; col += 1) {
      const fruit = new THREE.Mesh(SPHERE, [materials.tomato, materials.citrus, materials.apple][bin]);
      fruit.name = 'market fresh produce'; fruit.position.set(x - 0.26 + col * 0.26, 1.28, 4.36 + row * 0.42);
      fruit.scale.set(0.13, 0.12, 0.13); fruit.receiveShadow = true; group.add(fruit);
    }
    box(materials.pale, 'produce label', x, 0.86, 6.07, 0.65, 0.12, 0.025);
  }
  solid(6.75, 5, 3.2, 2.2, 1.5, 'landmark');

  box(materials.green, 'checkout counter', -6.5, 0.55, 5.05, 4.6, 1.1, 1.5);
  box(materials.pale, 'checkout counter top', -6.5, 1.13, 5.05, 4.7, 0.09, 1.6);
  box(materials.dark, 'checkout monitor', -6.1, 1.52, 5, 0.9, 0.6, 0.12);
  box(materials.light, 'checkout monitor screen', -6.1, 1.52, 5.075, 0.75, 0.45, 0.025);
  box(materials.metal, 'checkout scanner', -7.7, 1.2, 5, 0.46, 0.09, 0.35);
  box(materials.dark, 'checkout payment terminal', -5.0, 1.31, 5.5, 0.38, 0.27, 0.35);
  box(materials.light, 'checkout payment screen', -5.0, 1.46, 5.5, 0.3, 0.025, 0.22);
  solid(-6.5, 5.05, 4.7, 1.6, 1.9, 'landmark');
  for (let i = 0; i < 3; i += 1) {
    box(materials.dark, 'stacked shopping basket', -8.4, 0.24 + i * 0.15, 7.1, 0.8, 0.16, 0.56);
    box(materials.metal, 'shopping basket rim', -8.4, 0.34 + i * 0.15, 7.1, 0.84, 0.04, 0.6);
  }
  solid(-8.4, 7.1, 0.85, 0.65, 0.8, 'landmark');
  for (const x of [-6, 0, 6]) for (const z of [-6, 0, 6]) box(warm, 'market ceiling light', x, 4.39, z, 1.8, 0.04, 0.16);
  for (const x of [-8.7, 8.7]) {
    round(materials.pale, 'market plant pot', x, 0.3, -5.6, 0.35, 0.6);
    round(materials.wood, 'market plant stem', x, 0.95, -5.6, 0.035, 0.75);
    for (let i = 0; i < 6; i += 1) {
      const angle = i * Math.PI / 3, leaf = new THREE.Mesh(SPHERE, materials.foliage);
      leaf.name = 'market plant leaf'; leaf.position.set(x + Math.cos(angle) * 0.18, 1.15 + (i % 2) * 0.13, -5.6 + Math.sin(angle) * 0.18);
      leaf.scale.set(0.23, 0.08, 0.14); group.add(leaf);
    }
    solid(x, -5.6, 0.75, 0.75, 1.6, 'landmark');
  }
  const light = new THREE.PointLight(0xffebcc, 48, 26, 2); light.name = 'market interior light';
  light.position.set(0, 3.7, 0); light.visible = false; group.add(light);
  const approach = [{ x: 8.5, z: 14 }, { x: 0, z: 14 }, { x: 0, z: 9.6 }, { x: 1.2, z: 7.4 }];
  const visitPaths = [
    [...approach, { x: 3.5, z: 6.7 }, { x: 4.35, z: 5 }],
    [...approach, { x: 2.5, z: 5.4 }, { x: 2.5, z: 3 }, { x: 4.3, z: 2.8 }],
  ];
  return { group, colliders, featured, visitPaths, update(visual, night) {
    light.visible = visual.y < 10 && Math.hypot(visual.x, visual.z) < 35;
    light.intensity = 48 + night * 18;
  } };
}
