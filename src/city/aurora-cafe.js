import * as THREE from 'three';
import { PLAYER_RADIUS } from './navigation.js';
import { createAuroraBarista } from './aurora-barista.js';

export const AURORA_CAFE = { x: -22.5, z: -67.5, ceiling: 4.42, entranceX: -22.5, entranceZ: -57.1 };

const cube = new THREE.BoxGeometry(1, 1, 1);
const cylinder = new THREE.CylinderGeometry(1, 1, 1, 20);
const cupHandle = new THREE.TorusGeometry(0.065, 0.018, 8, 16);
const leaves = new THREE.SphereGeometry(0.5, 8, 6);
const material = {
  floor: new THREE.MeshStandardMaterial({ color: 0xada598, roughness: 0.9 }),
  floorInset: new THREE.MeshStandardMaterial({ color: 0x7b786d, roughness: 0.92 }),
  wall: new THREE.MeshStandardMaterial({ color: 0xd1c5ae, roughness: 0.9 }),
  plaster: new THREE.MeshStandardMaterial({ color: 0xe0d6c4, roughness: 0.88 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x765742, roughness: 0.76 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x252f2e, roughness: 0.68, metalness: 0.12 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xb1aba0, roughness: 0.27, metalness: 0.8 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xb69768, roughness: 0.4, metalness: 0.62 }),
  cream: new THREE.MeshStandardMaterial({ color: 0xe7ddc5, roughness: 0.82 }),
  leather: new THREE.MeshStandardMaterial({ color: 0x8b614d, roughness: 0.89 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x617e5a, roughness: 0.9 }),
  pastry: new THREE.MeshStandardMaterial({ color: 0xc88d50, roughness: 0.95 }),
  coffee: new THREE.MeshStandardMaterial({ color: 0x5a3824, roughness: 0.48 }),
  glow: new THREE.MeshStandardMaterial({ color: 0xffdfab, emissive: 0xedaa56, emissiveIntensity: 0.7 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xd5e6da, transparent: true, opacity: 0.25, roughness: 0.16, metalness: 0.06, depthWrite: false, side: THREE.DoubleSide }),
};

export function auroraCafeArea(x, z) {
  return Math.abs(x) <= 9.8 + PLAYER_RADIUS && Math.abs(z) <= 10.4 + PLAYER_RADIUS;
}

export function auroraCafeSurface(x, z, feet) {
  const roof = Math.abs(x) <= 9.6 + PLAYER_RADIUS && Math.abs(z) <= 9.2 + PLAYER_RADIUS && feet + 0.2 >= AURORA_CAFE.ceiling;
  const canopy = Math.abs(x) <= 3.3 + PLAYER_RADIUS && z >= 8.9 - PLAYER_RADIUS && z <= 10.2 + PLAYER_RADIUS && feet + 0.2 >= 3.5;
  return roof || canopy ? null : 0;
}

function menuMaterial() {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('AURORA 咖啡店无法创建菜单：Canvas 2D 不可用');
  ctx.fillStyle = '#253b37'; ctx.fillRect(0, 0, 1024, 512);
  ctx.fillStyle = '#e7cf9d'; ctx.font = 'bold 49px sans-serif'; ctx.fillText('AURORA  /  COFFEE HOUSE', 52, 83);
  ctx.fillStyle = '#d8e1cf'; ctx.font = '27px sans-serif'; ctx.fillText('ROASTED IN THE CITY   ·   BREWED WITH CARE', 52, 130);
  ctx.strokeStyle = '#b89b69'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(52, 156); ctx.lineTo(972, 156); ctx.stroke();
  ctx.fillStyle = '#f3ead8'; ctx.font = 'bold 33px sans-serif';
  ctx.fillText('ESPRESSO', 52, 224); ctx.fillText('FILTER COFFEE', 530, 224);
  ctx.font = '27px sans-serif'; ctx.fillStyle = '#cdd5c5';
  ctx.fillText('Espresso  /  Americano', 52, 279); ctx.fillText('Seasonal single origin', 530, 279);
  ctx.fillText('Cappuccino  /  Latte', 52, 326); ctx.fillText('Cold brew  /  Pour over', 530, 326);
  ctx.fillText('Oat milk available', 52, 373); ctx.fillText('Fresh pastries daily', 530, 373);
  ctx.fillStyle = '#c19f71'; ctx.font = '24px sans-serif'; ctx.fillText('A MOMENT BETWEEN CITY AND SKY', 52, 463);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.08, roughness: 0.85 });
}

function packagingMaterial(index) {
  const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('AURORA 咖啡店无法创建咖啡包装：Canvas 2D 不可用');
  const colors = [['#e2d2ae', '#3d6255'], ['#b77a5f', '#f1dfb8'], ['#44665e', '#ebd6ad']][index];
  ctx.fillStyle = colors[0]; ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = colors[1]; ctx.fillRect(18, 18, 220, 7); ctx.fillRect(18, 220, 220, 5);
  ctx.font = 'bold 29px sans-serif'; ctx.fillText('AURORA', 28, 72);
  ctx.font = '18px sans-serif'; ctx.fillText('CITY COFFEE', 28, 105);
  ctx.beginPath(); ctx.arc(128, 157, 27, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = colors[0]; ctx.fillRect(125, 133, 6, 48);
  ctx.fillStyle = colors[1]; ctx.font = '14px sans-serif'; ctx.fillText(['HOUSE BLEND', 'SUNRISE', 'NIGHT ROAST'][index], 28, 205);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, roughness: 0.9 });
}

export function createAuroraCafe(palette) {
  const group = new THREE.Group(), colliders = [];
  group.name = 'Aurora coffee house';
  const { frame, lobbyGlass, warm } = palette;
  function box(mat, name, x, y, z, w, h, d) {
    const item = new THREE.Mesh(cube, mat);
    item.name = name; item.position.set(x, y, z); item.scale.set(w, h, d); item.receiveShadow = true; group.add(item); return item;
  }
  function round(mat, name, x, y, z, radius, height) {
    const item = new THREE.Mesh(cylinder, mat);
    item.name = name; item.position.set(x, y, z); item.scale.set(radius, height, radius); item.receiveShadow = true; group.add(item); return item;
  }
  function solid(x, z, w, d, top = AURORA_CAFE.ceiling, kind = 'building') {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, kind, cameraMaxY: top });
  }
  function cup(x, y, z, radius = 0.15, height = 0.22) {
    round(material.cream, 'coffee cup', x, y, z, radius, height);
    round(material.coffee, 'coffee in cup', x, y + height / 2 + 0.001, z, radius * 0.78, 0.004);
    const handle = new THREE.Mesh(cupHandle, material.cream);
    handle.name = 'coffee cup handle'; handle.position.set(x + radius, y + 0.005, z); group.add(handle);
  }

  box(material.floor, 'cafe terrazzo floor', 0, -0.04, 0, 19.2, 0.08, 18.4);
  box(material.floorInset, 'cafe entrance inlay', 0, 0.004, 2.3, 3.2, 0.008, 13.2);
  for (const x of [-8, -4, 4, 8]) box(material.dark, 'floor joint', x, 0.008, 0, 0.012, 0.008, 18.2);
  for (const z of [-8, -4, 0, 4, 8]) box(material.dark, 'floor joint', 0, 0.01, z, 19, 0.008, 0.012);
  box(material.plaster, 'cafe ceiling', 0, 4.56, 0, 19.2, 0.28, 18.4);
  box(material.wall, 'cafe back wall', 0, 2.2, -9.1, 19.2, 4.4, 0.2); solid(0, -9.1, 19.2, 0.2);
  for (const side of [-1, 1]) {
    const x = side * 9.5;
    box(lobbyGlass, 'cafe side glazing', x, 2.1, 0, 0.08, 3.8, 18.2);
    box(frame, 'cafe side sill', x, 0.18, 0, 0.18, 0.36, 18.2); solid(x, 0, 0.18, 18.2);
    for (const z of [-9, -6, -3, 0, 3, 6, 9]) box(frame, 'cafe side mullion', x, 2.1, z, 0.18, 4.2, 0.09);
    box(lobbyGlass, 'cafe front glazing', side * 5.8, 2.1, 9.1, 7.4, 3.8, 0.08);
    box(frame, 'cafe front sill', side * 5.8, 0.18, 9.1, 7.4, 0.36, 0.18); solid(side * 5.8, 9.1, 7.4, 0.18);
    for (const dx of [-3.65, -1.8, 0, 1.8, 3.65]) box(frame, 'cafe front mullion', side * 5.8 + dx, 2.1, 9.1, 0.09, 4.2, 0.18);
    box(lobbyGlass, 'cafe open door', side * 2.06, 1.7, 9.18, 0.24, 3.2, 0.07);
    box(material.brass, 'cafe door handle', side * 1.94, 1.08, 9.23, 0.06, 0.55, 0.08);
  }
  box(material.dark, 'cafe fascia', 0, 4.13, 9.1, 19.2, 0.58, 0.2);
  box(material.wood, 'cafe entrance canopy', 0, 3.62, 9.55, 6.6, 0.18, 1.3);
  box(warm, 'cafe canopy light', 0, 3.51, 9.55, 6.2, 0.04, 1.1);
  for (const x of [-8.7, -7.8, 7.8, 8.7]) box(material.brass, 'cafe facade fin', x, 2.05, 9.2, 0.07, 3.7, 0.16);

  const menu = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 4.8), menuMaterial());
  menu.name = 'coffee house menu'; menu.scale.set(0.82, 0.68, 1); menu.position.set(-1.45, 2.65, -8.98); group.add(menu);
  for (const x of [-8.8, -8.1, -7.4, 6.4, 7.1, 7.8, 8.5]) box(material.wood, 'cafe wall batten', x, 2.2, -8.97, 0.13, 4.2, 0.14);

  box(material.wood, 'coffee service counter', -0.4, 0.55, -5.15, 11.1, 1.1, 1.5);
  box(material.cream, 'coffee counter stone top', -0.4, 1.13, -5.15, 11.3, 0.09, 1.7);
  for (let x = -5.55; x < 5; x += 0.28) box(material.brass, 'coffee counter front detail', x, 0.55, -4.385, 0.035, 0.85, 0.025);
  solid(-0.4, -5.15, 11.3, 1.7, 1.6, 'landmark');
  const barista = createAuroraBarista();
  group.add(barista.group);
  solid(-0.7, -6.55, 0.9, 0.8, 2, 'landmark');

  box(material.metal, 'espresso machine body', -2.4, 1.61, -5.16, 2.5, 0.88, 0.85);
  box(material.dark, 'espresso machine front', -2.4, 1.6, -4.72, 2.32, 0.65, 0.04);
  box(material.brass, 'espresso machine top', -2.4, 2.07, -5.16, 2.5, 0.06, 0.86);
  box(material.glow, 'espresso machine display', -2.4, 1.82, -4.685, 0.42, 0.11, 0.015);
  box(material.metal, 'espresso drip tray', -2.4, 1.19, -4.5, 2.18, 0.04, 0.46);
  for (let i = 0; i < 13; i += 1) box(material.dark, 'espresso drip tray groove', -3.4 + i * 0.17, 1.214, -4.5, 0.035, 0.012, 0.4);
  for (const x of [-3.0, -1.8]) {
    round(material.metal, 'espresso group head', x, 1.57, -4.65, 0.19, 0.14).rotation.x = Math.PI / 2;
    box(material.metal, 'espresso group nozzle', x, 1.45, -4.57, 0.12, 0.15, 0.1);
    box(material.dark, 'espresso portafilter', x + 0.23, 1.43, -4.51, 0.55, 0.07, 0.09);
    cup(x, 1.277, -4.48, 0.15, 0.18);
    round(material.cream, 'espresso saucer', x, 1.17, -4.48, 0.23, 0.035);
  }
  round(material.metal, 'espresso steam wand', -1.18, 1.53, -4.66, 0.026, 0.57);
  round(material.dark, 'espresso steam tip', -1.18, 1.22, -4.66, 0.04, 0.08);
  for (let i = 0; i < 5; i += 1) round(i === 2 ? material.glow : material.brass, 'espresso control', -3.3 + i * 0.15, 1.87, -4.69, 0.035, 0.035).rotation.x = Math.PI / 2;
  for (let i = 0; i < 5; i += 1) round(material.cream, 'stacked cafe cup', -3.35 + i * 0.36, 2.18, -5.15, 0.13, 0.2);
  const coffeeFlow = new THREE.Group(); coffeeFlow.name = 'espresso pouring';
  for (const x of [-3.0, -1.8]) {
    const stream = new THREE.Mesh(cylinder, material.coffee); stream.position.set(x, 1.43, -4.48); stream.scale.set(0.012, 0.13, 0.012);
    stream.userData.spatialChunk = true; coffeeFlow.add(stream);
  }
  coffeeFlow.visible = false; group.add(coffeeFlow);

  round(material.dark, 'coffee grinder base', 0.15, 1.31, -5.15, 0.31, 0.34);
  round(material.metal, 'coffee grinder body', 0.15, 1.64, -5.15, 0.24, 0.43);
  round(material.glass, 'coffee grinder hopper', 0.15, 2.02, -5.15, 0.28, 0.34);
  round(material.dark, 'coffee grinder lid', 0.15, 2.21, -5.15, 0.29, 0.05);
  box(material.dark, 'checkout terminal', 4.1, 1.49, -4.97, 0.8, 0.5, 0.12);
  box(material.glow, 'checkout screen', 4.1, 1.49, -4.895, 0.66, 0.35, 0.02);

  box(material.dark, 'pastry case base', 2.05, 1.28, -5.1, 2.2, 0.22, 0.95);
  box(material.glass, 'pastry case glazing', 2.05, 1.67, -5.1, 2.2, 0.62, 0.9);
  for (const x of [1.3, 1.8, 2.3, 2.8]) {
    const pastry = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.07, 6, 16), material.pastry);
    pastry.name = 'display pastry'; pastry.position.set(x, 1.42, -5.08); pastry.rotation.x = Math.PI / 2; group.add(pastry);
  }

  const packages = [0, 1, 2].map(packagingMaterial);
  for (const y of [1.0, 1.8, 2.6]) {
    box(material.wood, 'coffee retail shelf', 6.9, y, -7.95, 4.4, 0.12, 1.0);
    for (let i = 0; i < 7; i += 1) box(packages[i % 3], 'coffee retail bag', 5.15 + i * 0.58, y + 0.32, -7.83, 0.43, 0.52, 0.2);
  }
  solid(6.9, -7.95, 4.4, 1, 3.15, 'landmark');

  for (const side of [-1, 1]) {
    const x = side * 7.65;
    box(material.wood, 'window banquette base', x, 0.22, 2.15, 1.1, 0.44, 9.3);
    box(material.leather, 'window banquette cushion', x, 0.48, 2.15, 1.12, 0.14, 9.15);
    box(material.leather, 'window banquette back', side * 8.13, 0.9, 2.15, 0.16, 0.75, 9.1);
    solid(x, 2.15, 1.1, 9.3, 1.3, 'landmark');
    for (const z of [-0.6, 3.4, 6.7]) {
      const tableX = side * 5.7;
      round(material.wood, 'cafe table top', tableX, 0.76, z, 0.7, 0.1);
      round(material.dark, 'cafe table pedestal', tableX, 0.37, z, 0.065, 0.72);
      round(material.dark, 'cafe table foot', tableX, 0.04, z, 0.38, 0.08);
      cup(tableX + 0.12, 0.9, z, 0.11, 0.16);
      solid(tableX, z, 1.4, 1.4, 1.1, 'landmark');
      const seatX = side * 4.25;
      box(material.leather, 'cafe chair seat', seatX, 0.46, z, 0.72, 0.12, 0.75);
      box(material.leather, 'cafe chair back', seatX - side * 0.31, 0.83, z, 0.12, 0.7, 0.76);
      for (const dx of [-0.25, 0.25]) for (const dz of [-0.24, 0.24]) box(material.dark, 'cafe chair leg', seatX + dx, 0.22, z + dz, 0.05, 0.44, 0.05);
      solid(seatX, z, 0.72, 0.75, 1.1, 'landmark');
    }
  }
  for (const x of [-6, 0, 6]) for (const z of [-6, 0, 6]) {
    box(warm, 'cafe ceiling light', x, 4.39, z, 1.65, 0.04, 0.15);
  }
  for (const x of [-3.9, 3.9]) {
    const pendant = round(material.brass, 'cafe pendant shade', x, 3.1, -4.4, 0.34, 0.18);
    pendant.scale.x = 0.34; pendant.scale.z = 0.34;
    round(material.glow, 'cafe pendant lamp', x, 2.99, -4.4, 0.2, 0.04);
    round(material.dark, 'cafe pendant cord', x, 3.73, -4.4, 0.018, 1.1);
  }
  for (const side of [-1, 1]) {
    const x = side * 8.75, z = -5.4;
    round(material.cream, 'cafe plant pot', x, 0.36, z, 0.42, 0.72);
    round(material.wood, 'cafe plant stem', x, 1, z, 0.045, 0.8);
    for (let i = 0; i < 7; i += 1) {
      const angle = i * Math.PI * 2 / 7;
      const leaf = new THREE.Mesh(leaves, material.leaf);
      leaf.name = 'cafe plant leaf'; leaf.position.set(x + Math.cos(angle) * 0.24, 1.15 + (i % 2) * 0.22, z + Math.sin(angle) * 0.24);
      leaf.rotation.y = -angle; leaf.rotation.z = 0.22; leaf.scale.set(0.5, 0.13, 0.22); group.add(leaf);
    }
    solid(x, z, 0.84, 0.84, 1.8, 'landmark');
  }
  // These fins distinguish the cafe tower while staying inside its upper collision volume.
  for (const x of [-4.7, -2.4, 2.4, 4.7]) box(material.brass, 'aurora tower facade fin', x, 21, 6.28, 0.09, 27, 0.13);
  const light = new THREE.PointLight(0xffe0a8, 44, 25, 2); light.name = 'cafe interior light'; light.position.set(0, 3.7, 0); light.visible = false; group.add(light);
  let brewTime = 0;
  return { group, colliders, update(visual, night, delta, player) {
    light.visible = visual.y < 10 && Math.hypot(visual.x, visual.z) < 35;
    light.intensity = 44 + night * 18;
    coffeeFlow.visible = player.y < 4 && Math.hypot(player.x + 2.4, player.z + 4.5) < 3.5;
    barista.update(delta, coffeeFlow.visible);
    if (coffeeFlow.visible) {
      brewTime += delta;
      coffeeFlow.children.forEach((stream, index) => { stream.scale.y = 0.11 + 0.02 * (1 + Math.sin(brewTime * 7 + index)); });
    }
  } };
}
