import * as THREE from 'three';
import { createRealisticTree } from './realistic-trees.js';

export const FRONTAGE_TREE_SCALE = 0.53;
export const FRONTAGE_TREE_BASE = 0.02;

const BOX = new THREE.BoxGeometry(1, 1, 1);
const GROUND_COVER = new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2);
const material = {
  paving: new THREE.MeshStandardMaterial({ color: 0xa2aba4, roughness: 0.95 }),
  asphalt: new THREE.MeshStandardMaterial({ color: 0x424f51, roughness: 0.94 }),
  lawn: new THREE.MeshStandardMaterial({ color: 0x6d8e70, roughness: 1 }),
  stone: new THREE.MeshStandardMaterial({ color: 0xe1dfd0, roughness: 0.82 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x344e52, roughness: 0.45, metalness: 0.42 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x172e34, roughness: 0.65, metalness: 0.22 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x6caaa9, roughness: 0.25, metalness: 0.38 }),
  accent: new THREE.MeshStandardMaterial({ color: 0x71cfc3, roughness: 0.48 }),
  warm: new THREE.MeshStandardMaterial({ color: 0xe9c08f, emissive: 0x564126, emissiveIntensity: 0.45, roughness: 0.8 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x8c7255, roughness: 0.88 }),
  soil: new THREE.MeshStandardMaterial({ color: 0x4c4c39, roughness: 1 }),
  paint: new THREE.MeshStandardMaterial({ color: 0xd3d9cf, roughness: 0.9 }),
  groundCover: new THREE.MeshStandardMaterial({ color: 0x557858, roughness: 1 }),
};

function lawnTexture() {
  const size = 64, pixels = new Uint8Array(size * size * 4);
  let value = 8461;
  for (let i = 0; i < size * size; i += 1) {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    const shade = 222 + value % 34;
    pixels[i * 4] = pixels[i * 4 + 1] = pixels[i * 4 + 2] = shade;
    pixels[i * 4 + 3] = 255;
  }
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(8, 8);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
material.lawn.map = lawnTexture();

function box(parent, mat, x, y, z, width, height, depth) {
  const mesh = new THREE.Mesh(BOX, mat);
  mesh.position.set(x, y, z);
  mesh.scale.set(width, height, depth);
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function sign(parent, label, width, x, y, z) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(`主干道门面标牌无法创建：${label}`);
  ctx.fillStyle = '#1a373c';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#daf7eb';
  ctx.font = 'bold 46px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 51);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(width, 0.38), new THREE.MeshBasicMaterial({ map: texture }));
  panel.position.set(x, y, z);
  panel.rotation.y = Math.PI;
  parent.add(panel);
  return panel;
}

function guideMap(parent) {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('城市信息亭地图无法创建');
  ctx.fillStyle = '#d9e8db';
  ctx.fillRect(0, 0, 384, 256);
  ctx.fillStyle = '#294e50';
  ctx.fillRect(0, 0, 384, 36);
  ctx.fillStyle = '#e6f3e8';
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText('LUMEN CITY GUIDE', 18, 25);
  ctx.strokeStyle = '#9db9ae';
  ctx.lineWidth = 8;
  for (let x = 45; x < 380; x += 56) { ctx.beginPath(); ctx.moveTo(x, 48); ctx.lineTo(x, 242); ctx.stroke(); }
  for (let y = 72; y < 245; y += 46) { ctx.beginPath(); ctx.moveTo(12, y); ctx.lineTo(372, y); ctx.stroke(); }
  ctx.strokeStyle = '#32a594';
  ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(22, 204); ctx.lineTo(157, 204); ctx.lineTo(157, 118); ctx.lineTo(326, 118); ctx.stroke();
  ctx.fillStyle = '#e2935f';
  for (const [x, y] of [[22, 204], [157, 118], [326, 118]]) { ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill(); }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.65), new THREE.MeshBasicMaterial({ map: texture }));
  panel.position.set(0, 1.95, 3.075);
  panel.rotation.y = Math.PI;
  parent.add(panel);
}

function collider(colliders, x, z, width, depth, kind = 'prop') {
  colliders.push({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2, kind });
}

function frame(group, colliders, height) {
  box(group, material.stone, 0, height, 0, 9.6, 0.2, 7.6);
  box(group, material.metal, 0, height - 0.15, -3.7, 9.7, 0.24, 0.16);
  for (const z of [-1.9, 1.9]) box(group, material.warm, 0, height - 0.12, z, 5.8, 0.04, 0.07);
  for (const x of [-4.45, 4.45]) for (const z of [-3.35, 3.35]) {
    box(group, material.metal, x, height / 2, z, 0.18, height, 0.18);
    collider(colliders, x, z, 0.3, 0.3);
  }
}

function chargingStation(group, colliders) {
  box(group, material.asphalt, 0, 0.045, 0, 9.9, 0.09, 7.9);
  frame(group, colliders, 3.8);
  sign(group, 'LUMEN CHARGE', 4.3, 0, 3.73, -3.83);
  box(group, material.stone, -2.85, 1.45, 1.65, 3.0, 2.9, 2.65);
  box(group, material.glass, -2.85, 1.70, 0.315, 2.5, 1.45, 0.035);
  box(group, material.metal, -2.85, 0.85, 0.285, 2.5, 0.08, 0.06);
  for (const x of [-3.65, -2.55]) box(group, material.metal, x, 1.7, 0.28, 0.05, 1.45, 0.06);
  box(group, material.stone, -1.91, 1.25, 0.27, 0.30, 2.3, 0.08);
  box(group, material.metal, -2.05, 1.05, 0.21, 0.08, 0.22, 0.05);
  collider(colliders, -2.85, 1.65, 3.1, 2.95, 'building');
  let label;
  for (const x of [1.25, 3.25]) {
    box(group, material.stone, x, 0.90, 1.25, 0.62, 1.8, 0.65);
    box(group, material.dark, x, 1.25, 0.91, 0.48, 0.65, 0.04);
    box(group, material.accent, x, 1.32, 0.88, 0.35, 0.20, 0.035);
    box(group, material.dark, x + 0.25, 0.75, 0.87, 0.12, 0.24, 0.08);
    box(group, material.stone, x + 0.25, 0.87, 0.82, 0.09, 0.06, 0.07);
    box(group, material.dark, x + 0.36, 0.62, 1.25, 0.10, 1.0, 0.12);
    if (!label) label = sign(group, 'EV', 0.24, x - 0.12, 0.78, 0.87);
    else { const next = label.clone(); next.position.x = x - 0.12; group.add(next); }
    collider(colliders, x + 0.05, 1.22, 0.8, 1.05);
    box(group, material.paint, x, 0.11, -1.5, 0.07, 0.02, 2.9);
  }
}

function informationStop(group, colliders) {
  box(group, material.paving, 0, 0.045, 0, 9.9, 0.09, 7.9);
  frame(group, colliders, 3.35);
  sign(group, 'CITY INFORMATION', 5, 0, 3.28, -3.83);
  box(group, material.glass, 0, 1.60, 3.15, 8.5, 2.55, 0.12);
  box(group, material.metal, 0, 2.8, 3.06, 8.5, 0.08, 0.10);
  for (const x of [-2.1, 0, 2.1]) box(group, material.metal, x, 1.65, 3.04, 0.06, 2.35, 0.11);
  guideMap(group);
  collider(colliders, 0, 3.15, 8.6, 0.3);
  box(group, material.wood, -0.2, 0.57, 1.75, 3.8, 0.12, 0.6);
  box(group, material.wood, -0.2, 1.03, 2.04, 3.8, 0.65, 0.10);
  for (const x of [-1.8, 1.4]) box(group, material.metal, x, 0.28, 1.75, 0.11, 0.55, 0.40);
  collider(colliders, -0.2, 1.86, 3.9, 0.85);
  box(group, material.stone, 3.45, 1.25, 2.20, 0.75, 2.5, 0.45);
  box(group, material.dark, 3.45, 1.65, 1.96, 0.60, 0.98, 0.04);
  box(group, material.accent, 3.45, 1.82, 1.93, 0.48, 0.48, 0.02);
  collider(colliders, 3.45, 2.2, 0.85, 0.55);
}

function gardenPavilion(group, colliders) {
  box(group, material.paving, 0, 0.045, 0, 9.9, 0.09, 7.9);
  box(group, material.metal, -2.2, 3.1, 0.45, 5.3, 0.14, 4.7);
  box(group, material.wood, -2.2, 3.0, 0.45, 5.1, 0.07, 4.5);
  for (const x of [-4.55, 0.15]) for (const z of [-1.55, 2.45]) {
    box(group, material.metal, x, 1.55, z, 0.16, 3.1, 0.16);
    collider(colliders, x, z, 0.3, 0.3);
  }
  sign(group, 'REST & GREEN', 2.9, -2.2, 3.03, -1.91);
  box(group, material.wood, -2.2, 0.54, 1.6, 3.0, 0.12, 0.62);
  box(group, material.wood, -2.2, 0.95, 1.91, 3.0, 0.58, 0.10);
  for (const x of [-3.4, -1]) box(group, material.metal, x, 0.27, 1.6, 0.10, 0.52, 0.40);
  collider(colliders, -2.2, 1.72, 3.1, 0.85);
  box(group, material.stone, 2.45, 0.35, 0.75, 3.35, 0.7, 3.2);
  box(group, material.soil, 2.45, 0.72, 0.75, 3.1, 0.08, 2.95);
  collider(colliders, 2.45, 0.75, 3.4, 3.25);
  const tree = createRealisticTree('broadleaf');
  tree.position.set(2.45, 0.73, 0.75);
  tree.scale.setScalar(FRONTAGE_TREE_SCALE);
  group.add(tree);
  for (const x of [-0.7, 0, 0.7]) box(group, material.stone, x + 2.45, 0.78, 1.75, 0.25, 0.16, 0.25);
}

const BUILDERS = { frontageCharge: chargingStation, frontageInfo: informationStop, frontageGarden: gardenPavilion };

export function createArterialForecourt(site) {
  const group = new THREE.Group();
  const surface = site.type === 'frontageGarden' ? material.lawn : site.type === 'frontageCharge' ? material.asphalt : material.paving;
  const mesh = new THREE.Mesh(BOX, surface);
  mesh.position.set(site.pad.x, 0.01, site.pad.z);
  mesh.scale.set(site.pad.width, 0.02, site.pad.depth);
  mesh.receiveShadow = true;
  group.add(mesh);
  const left = site.pad.x - site.pad.width / 2, right = site.pad.x + site.pad.width / 2;
  const near = site.pad.z - site.pad.depth / 2, far = site.pad.z + site.pad.depth / 2;
  if (site.type === 'frontageGarden') {
    const direction = site.rotation === 0 ? 1 : -1;
    const end = site.z - direction * 1.9, edge = direction > 0 ? near : far;
    box(group, material.paving, site.x - direction * 2.2, 0.03, (edge + end) / 2, 1.25, 0.02, Math.abs(edge - end));
    for (const position of site.trees) {
      const tree = createRealisticTree('broadleaf');
      tree.position.set(position.x, FRONTAGE_TREE_BASE, position.z);
      tree.scale.setScalar(FRONTAGE_TREE_SCALE);
      group.add(tree);
    }
    const entries = [];
    let value = Math.floor((site.x + 1080) * 17 + (site.z + 1080) * 31);
    for (let i = 0; i < Math.floor(site.pad.width * site.pad.depth / 18); i += 1) {
      value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
      const x = left + 0.7 + (value / 0x100000000) * Math.max(0, site.pad.width - 1.4);
      value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
      const z = near + 0.7 + (value / 0x100000000) * Math.max(0, site.pad.depth - 1.4);
      if (Math.abs(x - site.x) < 5 && Math.abs(z - site.z) < 4) continue;
      entries.push({ x, z, size: 0.18 + (value % 8) * 0.025 });
    }
    if (entries.length) {
      const cover = new THREE.InstancedMesh(GROUND_COVER, material.groundCover, entries.length), dummy = new THREE.Object3D();
      entries.forEach(({ x, z, size }, index) => {
        dummy.position.set(x, 0.023, z);
        dummy.scale.set(size, 1, size * 0.7);
        dummy.updateMatrix();
        cover.setMatrixAt(index, dummy.matrix);
      });
      cover.instanceMatrix.needsUpdate = true;
      group.add(cover);
    }
  } else if (site.type === 'frontageCharge') {
    for (let x = left + 2.0; x < right - 1; x += 2.6) for (const z of [near + 2.3, far - 2.3]) {
      if (Math.abs(x - site.x) < 6 && Math.abs(z - site.z) < 6) continue;
      box(group, material.paint, x, 0.026, z, 0.07, 0.012, 3.2);
    }
  }
  return group;
}

export function createArterialFrontage(type) {
  const group = new THREE.Group();
  const colliders = [];
  BUILDERS[type](group, colliders);
  group.name = type;
  return { group, colliders, width: 10, depth: 8, height: type === 'frontageInfo' ? 3.5 : 4 };
}
