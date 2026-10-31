import * as THREE from 'three';
import { PLAYER_RADIUS } from './navigation.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
const SPHERE = new THREE.SphereGeometry(1, 12, 8);
const ARC = new THREE.TorusGeometry(1, 0.055, 8, 48, Math.PI);
const M = {
  paving: new THREE.MeshStandardMaterial({ color: 0xa4b6b2, roughness: 0.92 }),
  floor: new THREE.MeshStandardMaterial({ color: 0x5b7072, roughness: 0.86 }),
  concrete: new THREE.MeshStandardMaterial({ color: 0xc2c8bc, roughness: 0.88 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x1a3039, roughness: 0.65, metalness: 0.18 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x92aaad, roughness: 0.43, metalness: 0.62 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xb3d6d4, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide, roughness: 0.26 }),
  window: new THREE.MeshStandardMaterial({ color: 0x567a83, roughness: 0.31, metalness: 0.25, emissive: 0x365960, emissiveIntensity: 0.15 }),
  teal: new THREE.MeshStandardMaterial({ color: 0x4e9c98, roughness: 0.58, metalness: 0.1 }),
  coral: new THREE.MeshStandardMaterial({ color: 0xc07865, roughness: 0.72 }),
  warm: new THREE.MeshStandardMaterial({ color: 0xffdfa8, emissive: 0xe3a25e, emissiveIntensity: 0.35, roughness: 0.48 }),
  cyan: new THREE.MeshStandardMaterial({ color: 0x83e6d9, emissive: 0x43b9ad, emissiveIntensity: 0.35, roughness: 0.43 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x977657, roughness: 0.82 }),
  white: new THREE.MeshStandardMaterial({ color: 0xe7e9db, roughness: 0.67 }),
  plants: new THREE.MeshStandardMaterial({ color: 0x507e67, roughness: 1 }),
  plantsLight: new THREE.MeshStandardMaterial({ color: 0x79a37c, roughness: 1 }),
  grass: new THREE.MeshStandardMaterial({ color: 0x7b9b7d, roughness: 1 }),
  solar: new THREE.MeshStandardMaterial({ color: 0x304f6a, metalness: 0.35, roughness: 0.34 }),
};
const signs = new Map();

export function setTideQuarterLighting(night) {
  M.window.emissiveIntensity = 0.15 + 0.5 * night;
  M.warm.emissiveIntensity = 0.35 + 0.9 * night;
  M.cyan.emissiveIntensity = 0.35 + 0.85 * night;
  for (const material of signs.values()) material.emissiveIntensity = 0.2 + 0.7 * night;
}

function builder(group) {
  const batches = new Map(), colliders = [], layers = [], shelters = [], matrix = new THREE.Object3D();
  function part(geometry, material, x, y, z, w, h, d, rz = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const byMaterial = batches.get(geometry);
    if (!byMaterial.has(material)) byMaterial.set(material, []);
    matrix.position.set(x, y, z); matrix.scale.set(w, h, d); matrix.rotation.set(0, 0, rz); matrix.updateMatrix();
    byMaterial.get(material).push(matrix.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d, rz) => part(BOX, material, x, y, z, w, h, d, rz);
  const round = (material, x, y, z, w, h) => part(CYLINDER, material, x, y, z, w, h, w);
  const sphere = (material, x, y, z, w, h, d) => part(SPHERE, material, x, y, z, w, h, d);
  const arc = (material, x, y, z, w, h, d) => part(ARC, material, x, y, z, w, h, d);
  const solid = (x, z, w, d, top) => colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
    kind: 'building', cameraMaxY: top, flightMaxY: top });
  const layer = (x, z, w, d, minY, maxY) => layers.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
    minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind: 'building' });
  function roof(x, z, w, d, y, h, material = M.dark) {
    box(material, x, y, z, w, h, d);
    layer(x, z, w, d, y - h / 2, y + h / 2);
    shelters.push({ x, y, z, w, h, d });
  }
  function finish() {
    for (const [geometry, byMaterial] of batches) for (const [material, matrices] of byMaterial) {
      const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
      matrices.forEach((transform, index) => mesh.setMatrixAt(index, transform));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = !material.transparent;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return { colliders, layerColliders: layers, shelters };
  }
  return { box, round, sphere, arc, solid, layer, roof, finish };
}

function sign(group, key, title, subtitle, x, y, z, width, height) {
  if (!signs.has(key)) {
    const canvas = document.createElement('canvas');
    canvas.width = 768; canvas.height = 192;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error(`潮汐创新街区无法创建${title}标识`);
    ctx.fillStyle = '#17343b'; ctx.fillRect(0, 0, 768, 192);
    ctx.fillStyle = '#7bdacf'; ctx.fillRect(22, 25, 10, 142);
    ctx.fillStyle = '#f1f4e9'; ctx.font = 'bold 62px sans-serif'; ctx.fillText(title, 56, 88);
    ctx.fillStyle = '#b6d9cd'; ctx.font = '29px sans-serif'; ctx.fillText(subtitle, 58, 143);
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    signs.set(key, new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.2, roughness: 0.7 }));
  }
  const face = new THREE.Mesh(new THREE.PlaneGeometry(width, height), signs.get(key));
  face.name = `${key} sign`; face.position.set(x, y, z); group.add(face);
}

function shell(b, roofY, accent, wideCanopy = false) {
  b.box(M.paving, 0, -0.025, 0, 24, 0.05, 24);
  b.box(M.floor, 0, 0.013, -0.25, 21.4, 0.026, 18.7);
  for (const x of [-8, -4, 0, 4, 8]) b.box(M.concrete, x, 0.028, -0.25, 0.025, 0.004, 18.5);
  for (const z of [-8, -4, 0, 4, 8]) b.box(M.concrete, 0, 0.029, z, 21.3, 0.004, 0.025);
  for (const x of [-10.6, 10.6]) {
    b.box(M.concrete, x, roofY / 2, -0.3, 0.2, roofY, 18.8); b.solid(x, -0.3, 0.2, 18.8, roofY);
    for (const z of [-8, -5, -2, 1, 4, 7]) {
      b.box(accent, x * 1.005, roofY / 2, z, 0.12, roofY - 0.4, 0.14);
      b.box(M.dark, x * 0.985, roofY / 2, z + 0.6, 0.06, roofY - 0.8, 0.9);
    }
  }
  b.box(M.concrete, 0, roofY / 2, -9.6, 21.4, roofY, 0.2); b.solid(0, -9.6, 21.4, 0.2, roofY);
  for (const x of [-6.65, 6.65]) {
    b.box(M.glass, x, 3.1, 9, 8.1, 6.0, 0.08); b.solid(x, 9, 8.1, 0.18, 6.1);
    for (const dx of [-3.95, -2, 0, 2, 3.95]) b.box(M.metal, x + dx, 3.1, 9.04, 0.07, 6.0, 0.12);
    b.box(M.dark, x, 0.18, 9.04, 8.1, 0.32, 0.16);
  }
  for (const x of [-2.52, 2.52]) b.box(accent, x, 1.9, 9.03, 0.12, 3.8, 0.2);
  b.box(M.dark, 0, 3.88, 9.03, 5, 0.18, 0.2);
  b.box(M.glass, 0, 5.0, 9.03, 5, 2.1, 0.08);
  b.layer(0, 9.03, 5, 0.2, 3.95, 6.05);
  b.layer(0, 8.98, 12.2, 0.16, 6.025, 7.975);
  b.roof(0, -0.3, 21.6, 19.2, roofY + 0.1, 0.2);
  b.roof(0, wideCanopy ? 10.25 : 10, wideCanopy ? 19.4 : 13.4, wideCanopy ? 2.8 : 2.2, 4.38, 0.2, accent);
  for (const x of wideCanopy ? [-9.2, 9.2] : [-6.35, 6.35]) {
    const z = wideCanopy ? 11.3 : 10.7;
    b.round(M.metal, x, 2.15, z, 0.18, 4.3); b.solid(x, z, 0.22, 0.22, 4.3);
  }
  for (const x of [-7, 0, 7]) for (const z of [-6, -1, 4]) b.box(M.warm, x, roofY - 0.12, z, 1.8, 0.04, 0.16);
}

function table(b, x, z) {
  b.round(M.metal, x, 0.38, z, 0.12, 0.72);
  b.round(M.wood, x, 0.76, z, 1.6, 0.12);
  b.round(M.white, x, 0.93, z, 0.24, 0.22);
  b.solid(x, z, 1.6, 1.6, 1.05);
  for (const dx of [-1.3, 1.3]) {
    b.box(M.wood, x + dx, 0.42, z, 0.62, 0.1, 0.7);
    b.box(M.coral, x + dx, 0.84, z - 0.31, 0.62, 0.8, 0.1);
    for (const sx of [-0.23, 0.23]) for (const sz of [-0.25, 0.25]) b.box(M.dark, x + dx + sx, 0.2, z + sz, 0.06, 0.4, 0.06);
    b.solid(x + dx, z, 0.62, 0.7, 1.24);
  }
}

function tree(b, x, z) {
  b.box(M.concrete, x, 0.3, z, 1.8, 0.6, 1.8); b.solid(x, z, 1.8, 1.8, 0.6);
  b.round(M.wood, x, 1.65, z, 0.18, 2.1);
  for (const [dx, dy, dz, scale] of [[0, 0, 0, 1.2], [-0.75, -0.25, 0.1, 0.8], [0.7, -0.2, -0.15, 0.9], [0, 0.35, 0, 0.85]]) {
    b.sphere(dy ? M.plantsLight : M.plants, x + dx, 3.0 + dy, z + dz, scale, scale * 0.85, scale);
  }
}

function lab(group, b) {
  shell(b, 6.1, M.teal);
  sign(group, 'tide-lab', 'TIDE LAB', 'MAKE  /  TEST  /  SHARE', 0, 7.0, 9.12, 10.8, 1.65);
  b.box(M.dark, 0, 7.0, 8.98, 11.2, 1.95, 0.16);
  sign(group, 'tide-lab-front', 'FABRICATION', 'TOOLS  /  MATERIALS', -7.2, 4.75, 9.15, 4.3, 1.0);
  sign(group, 'tide-lab-wall', 'OPEN WORKSHOP', 'DESIGN  /  BUILD  /  REPAIR', 0, 3.8, -9.45, 7.6, 1.25);
  for (const x of [-10, -9.45, 9.45, 10]) b.box(M.teal, x, 3.05, 9.15, 0.2, 5.8, 0.18);
  b.box(M.dark, 0, 6.9, 8.96, 20.6, 1.2, 0.16);
  b.box(M.dark, 0, 8.45, 8.96, 20.6, 1.9, 0.16);
  for (const x of [-8.2, -4.1, 0, 4.1, 8.2]) {
    b.box(M.window, x, 8.45, 9.06, 3.6, 1.35, 0.05);
    b.box(M.metal, x, 8.45, 9.1, 0.08, 1.35, 0.06);
  }
  b.layer(0, 8.96, 20.6, 0.2, 6.3, 9.4);
  for (const x of [-7.8, -4.5, -1.2]) {
    b.box(M.teal, x, 9.25, -5.6, 2.5, 0.3, 6.1, 0.15);
  }
  b.box(M.dark, -4.5, 7.6, -5.6, 11.5, 2.6, 6.4);
  for (const x of [-8, -4.5, -1]) b.box(M.window, x, 7.65, -2.35, 2.6, 1.65, 0.07);
  b.box(M.metal, -4.5, 8.95, -5.6, 11.6, 0.12, 6.5);
  b.layer(-4.5, -5.6, 11.6, 6.5, 6.2, 9.6);
  b.box(M.wood, -7, 0.9, 0, 4, 0.15, 1.8); b.solid(-7, 0, 4, 1.8, 1.8);
  for (const x of [-8.7, -5.3]) for (const z of [-0.7, 0.7]) b.box(M.metal, x, 0.45, z, 0.1, 0.9, 0.1);
  for (const x of [-8.2, -7.4, -6.6, -5.8]) {
    b.box(x < -7 ? M.coral : M.teal, x, 1.2, 0, 0.35, 0.5, 0.4);
    b.round(M.metal, x, 1.5, 0, 0.17, 0.12);
  }
  b.box(M.dark, -7, 0.6, 0.94, 3.6, 0.48, 0.08);
  for (const x of [-8.1, -7, -5.9]) b.box(M.metal, x, 0.68, 0.99, 0.5, 0.04, 0.04);
  b.box(M.dark, -8, 1.04, 0.52, 0.85, 0.08, 0.24, -0.35);
  b.box(M.metal, -8.35, 1.07, 0.52, 0.24, 0.08, 0.3, -0.35);
  b.box(M.coral, -6.1, 1.05, 0.56, 0.7, 0.09, 0.14, 0.28);
  b.box(M.metal, -6.42, 1.07, 0.56, 0.18, 0.11, 0.18, 0.28);
  b.box(M.teal, -7.2, 0.037, 0, 5.8, 0.012, 3.2);
  b.box(M.dark, -8.7, 0.48, 4.4, 2.2, 0.85, 1.2); b.solid(-8.7, 4.4, 2.2, 1.2, 1.5);
  b.box(M.metal, -8.7, 0.94, 4.4, 2.35, 0.1, 1.3);
  b.box(M.coral, -8.7, 1.2, 4.4, 0.5, 0.45, 0.5);
  sign(group, 'tide-lab-tools', 'TOOL STATION', 'CUT  /  ASSEMBLE', -8.0, 3.65, -9.45, 4.0, 0.9);
  sign(group, 'tide-lab-materials', 'MATERIALS', 'WOOD  /  METAL', 8.0, 3.65, -9.45, 4.0, 0.9);
  for (const x of [-7.3, 7.3]) {
    b.box(M.dark, x, 0.55, -6.1, 3.6, 1.1, 2.3); b.solid(x, -6.1, 3.6, 2.3, 2.9);
    b.box(M.dark, x, 2.45, -6.1, 3.6, 0.5, 2.3);
    for (const dx of [-1.65, 1.65]) b.box(M.dark, x + dx, 1.75, -6.1, 0.3, 1.4, 2.3);
    b.box(M.dark, x, 1.75, -7.2, 3.0, 1.4, 0.1);
    b.box(M.metal, x, 2.17, -5.45, 2.8, 0.1, 0.12);
    b.box(M.white, x, 1.16, -5.85, 2.4, 0.12, 1.8);
    b.box(M.dark, x, 1.96, -5.47, 0.52, 0.42, 0.35);
    b.round(M.metal, x, 1.63, -5.47, 0.1, 0.38);
    b.box(x < 0 ? M.coral : M.teal, x, 1.34, -5.47, 0.6, 0.22, 0.6);
    b.box(M.glass, x, 1.75, -4.89, 2.7, 1.4, 0.04);
    b.box(M.cyan, x + 1.45, 1.65, -4.85, 0.25, 0.35, 0.04);
  }
  b.box(M.dark, 9.65, 1.8, 2, 1.5, 3.6, 3.6); b.solid(9.65, 2, 1.5, 3.6, 3.6);
  for (const y of [0.6, 1.4, 2.2, 3]) {
    b.box(M.wood, 9.0, y, 2, 0.4, 0.08, 3.4);
    for (const z of [0.7, 1.5, 2.3, 3.1]) b.box(z < 2 ? M.white : M.coral, 8.76, y + 0.25, z, 0.18, 0.42, 0.42);
  }
  const light = new THREE.PointLight(0xe8f6e6, 60, 21, 2); light.position.set(0, 4, -2); group.add(light);
}

function cafe(group, b) {
  shell(b, 6.1, M.coral, true);
  sign(group, 'tide-cafe', 'TIDE KITCHEN', 'FOOD  /  COFFEE  /  COAST', 0, 7.0, 9.12, 11.8, 1.65);
  b.box(M.dark, 0, 7.0, 8.98, 12.2, 1.95, 0.16);
  sign(group, 'tide-cafe-front', 'COFFEE BAR', 'BAKERY  /  ALL DAY', -7.2, 4.7, 9.15, 4.2, 1.0);
  for (const x of [-10, -8.1, 8.1, 10]) b.box(M.coral, x, 3.0, 9.14, 0.32, 5.8, 0.2);
  b.box(M.coral, 0, 5.85, 9.16, 20.5, 0.42, 0.2);
  for (const x of [-8.1, -5.4, -2.7, 0, 2.7, 5.4, 8.1]) b.box(M.white, x, 4.255, 10.25, 1.3, 0.03, 2.7);
  b.box(M.concrete, 4.2, 7.5, -4.5, 12.5, 2.4, 8);
  for (const x of [0, 4, 8]) b.box(M.window, x, 7.5, -0.45, 3.0, 1.7, 0.06);
  b.box(M.coral, 4.2, 8.75, -4.5, 12.6, 0.12, 8.1);
  b.layer(4.2, -4.5, 12.6, 8.1, 6.2, 8.81);
  for (const x of [-6.2, 6.2]) for (const z of [-1.4, 3.2]) table(b, x, z);
  for (const x of [-9.65, 9.65]) {
    b.box(M.coral, x, 0.43, 1, 1.3, 0.86, 9.2);
    b.box(M.coral, x + Math.sign(x) * 0.55, 1.08, 1, 0.2, 0.9, 9.2);
    b.solid(x, 1, 1.4, 9.4, 1.55);
  }
  for (const x of [-6.2, 6.2]) for (const z of [-1.4, 3.2]) {
    b.round(M.metal, x, 4.05, z, 0.06, 3.7);
    b.round(M.warm, x, 2.2, z, 0.7, 0.25);
    b.layer(x, z, 0.7, 0.7, 2.07, 5.9);
  }
  b.box(M.dark, 0, 0.64, -6.5, 10.6, 1.28, 1.5);
  b.box(M.wood, 0, 1.32, -6.5, 10.8, 0.08, 1.65); b.solid(0, -6.5, 10.8, 1.65, 2.75);
  b.box(M.cyan, 0, 0.75, -5.72, 9.8, 0.05, 0.02);
  b.box(M.metal, -3.5, 1.85, -6.5, 1.55, 1.0, 1.0);
  b.box(M.dark, -3.5, 1.88, -5.97, 1.25, 0.72, 0.08);
  b.box(M.cyan, -3.5, 2.1, -5.92, 0.8, 0.12, 0.04);
  for (const x of [-3.85, -3.15]) {
    b.round(M.metal, x, 1.62, -5.87, 0.1, 0.25);
    b.round(M.white, x, 1.45, -5.87, 0.28, 0.18);
  }
  b.box(M.dark, -1.85, 1.71, -6.5, 0.65, 0.75, 0.75);
  b.round(M.glass, -1.85, 2.27, -6.5, 0.48, 0.4);
  b.box(M.dark, 2, 1.42, -6.5, 2.5, 0.16, 1.15);
  b.box(M.glass, 2, 1.94, -6.5, 2.42, 0.95, 1.04);
  for (const x of [1.25, 2, 2.75]) {
    b.round(M.white, x, 1.55, -6.25, 0.58, 0.08);
    b.box(x === 2 ? M.coral : M.wood, x, 1.72, -6.25, 0.38, 0.28, 0.38);
  }
  for (const x of [4, 4.45, 4.9]) {
    b.round(M.white, x, 1.48, -6.25, 0.3, 0.22);
    b.round(M.dark, x, 1.6, -6.25, 0.24, 0.035);
  }
  b.box(M.metal, -7.8, 1.25, -7.2, 2.8, 2.4, 2.3); b.solid(-7.8, -7.2, 2.8, 2.3, 2.45);
  for (const y of [0.65, 1.25, 1.85]) b.box(M.dark, -7.8, y, -5.99, 2.5, 0.07, 0.06);
  for (const y of [2.7, 3.5]) {
    b.box(M.wood, 7.6, y, -9.35, 4.4, 0.1, 0.45);
    for (const x of [6, 7, 8, 9]) b.round(M.white, x, y + 0.28, -9.2, 0.24, 0.45);
  }
  b.layer(7.6, -9.2, 4.4, 0.6, 2.65, 4.0);
  sign(group, 'tide-menu', 'FRESH DAILY', 'COFFEE  /  BAKERY  /  LOCAL', 0, 3.8, -9.45, 7.2, 1.25);
  const light = new THREE.PointLight(0xffe4bc, 55, 20, 2); light.position.set(0, 3.8, -4.5); group.add(light);
}

function plaza(group, b) {
  b.box(M.paving, 0, -0.025, 0, 24, 0.05, 24);
  for (const [x, z, w, d] of [[-8, 6.5, 5, 9], [8, 6.5, 5, 9], [-8, -8, 5, 5], [8, 8, 4, 5]]) b.box(M.grass, x, 0.012, z, w, 0.024, d);
  for (const x of [-9, 9]) for (const z of [8, -8]) tree(b, x, z);
  for (const x of [-9.45, -2.05]) for (const z of [-6.6, -0.4]) {
    b.box(M.metal, x, 1.72, z, 0.14, 3.4, 0.14); b.solid(x, z, 0.16, 0.16, 3.4);
  }
  b.roof(-5.75, -3.5, 8, 7, 3.52, 0.18, M.dark);
  for (let x = -8.8; x <= -2.6; x += 1.55) {
    b.box(M.solar, x, 3.65, -3.5, 1.4, 0.08, 6.2);
    for (const z of [-5.6, -3.5, -1.4]) b.box(M.metal, x, 3.70, z, 1.4, 0.02, 0.025);
  }
  b.box(M.wood, -5.75, 0.75, -3.5, 2.8, 0.12, 1.7); b.solid(-5.75, -3.5, 2.8, 1.7, 0.82);
  for (const x of [-6.85, -4.65]) for (const z of [-4.1, -2.9]) b.box(M.metal, x, 0.38, z, 0.08, 0.75, 0.08);
  b.box(M.dark, 5.5, 0.28, -3.6, 3.2, 0.55, 3.2); b.solid(5.5, -3.6, 3.2, 3.2, 1.9);
  b.box(M.teal, 5.5, 0.59, -3.6, 2.8, 0.06, 2.8);
  for (let i = 0; i < 4; i += 1) {
    b.box(M.cyan, 5.5, 0.85 + i * 0.28, -3.6, 0.22, 0.18, 0.22, Math.PI / 4);
    b.box(M.metal, 5.5, 0.9 + i * 0.28, -3.6, 1.65 - i * 0.22, 0.06, 0.06, 0.55 - i * 0.35);
  }
  b.box(M.dark, 7.7, 1.4, 2.5, 2.2, 2.8, 0.25); b.solid(7.7, 2.5, 2.2, 0.25, 2.8);
  b.box(M.cyan, 7.7, 1.65, 2.66, 1.9, 1.7, 0.04);
  sign(group, 'tide-plaza', 'TIDE COMMON', 'SOLAR  /  COMMUNITY', 7.7, 2.7, 2.68, 2, 0.45);
  for (const x of [-4, 4]) {
    b.box(M.wood, x, 0.49, 7, 2.2, 0.12, 0.62); b.solid(x, 7, 2.2, 0.8, 0.9);
    b.box(M.wood, x, 0.88, 6.68, 2.2, 0.7, 0.09);
    for (const dx of [-0.9, 0.9]) b.box(M.metal, x + dx, 0.23, 7, 0.08, 0.46, 0.45);
  }
}

function gallery(group, b) {
  shell(b, 6.1, M.metal);
  sign(group, 'tide-gallery', 'TIDE GALLERY', 'COAST  /  SCIENCE  /  CITY', 0, 7.0, 9.12, 11.8, 1.65);
  b.box(M.dark, 0, 7.0, 8.98, 12.2, 1.95, 0.16);
  sign(group, 'tide-gallery-front', 'OCEAN LAB', 'TIDAL  /  WIND  /  CITY', -7.2, 4.7, 9.15, 4.2, 1.0);
  for (const x of [-10, -9.5, 9.5, 10]) b.box(M.white, x, 3.0, 9.15, 0.16, 5.8, 0.18);
  b.box(M.cyan, 0, 8.16, 9.02, 15, 0.1, 0.18);
  b.layer(0, 9.02, 15, 0.18, 8.11, 8.21);
  b.arc(M.cyan, 0, 6.05, 9.2, 9.4, 2.4, 0.6);
  b.layer(0, 9.2, 19.9, 0.2, 5.9, 8.65);
  b.box(M.dark, 0, 7.3, -4.4, 17.5, 2.1, 9.2);
  for (const x of [-6, -2, 2, 6]) b.box(M.window, x, 7.3, 0.24, 3.4, 1.45, 0.08);
  b.box(M.metal, 0, 8.4, -4.4, 17.6, 0.1, 9.3);
  b.layer(0, -4.4, 17.6, 9.3, 6.2, 8.45);
  for (const x of [-6, 6]) b.box(M.concrete, x, 0.55, -3, 2.4, 1.1, 2.4);
  b.solid(-6, -3, 3.8, 2.4, 4.35); b.solid(6, -3, 2.4, 2.4, 3.25);
  b.box(M.teal, -6, 1.2, -3, 2.0, 0.1, 2.0);
  b.round(M.white, -6, 2.2, -3, 0.2, 2.0);
  b.sphere(M.cyan, -6, 3.25, -2.96, 0.22, 0.22, 0.22);
  for (const angle of [0, 2 * Math.PI / 3, 4 * Math.PI / 3]) {
    b.box(M.white, -6 - Math.sin(angle) * 0.65, 3.25 + Math.cos(angle) * 0.65, -2.96, 0.14, 1.3, 0.08, angle);
  }
  sign(group, 'tide-gallery-wind', 'WIND', 'CLEAN ENERGY', -6, 0.65, -1.78, 1.9, 0.45);
  b.box(M.solar, 6, 1.17, -3, 2.05, 0.12, 2.05);
  for (const z of [-3.75, -3.25, -2.75, -2.25]) b.box(M.cyan, 6, 1.25, z, 1.85, 0.04, 0.08);
  b.round(M.white, 6, 2.03, -3, 0.55, 1.55);
  for (const y of [1.55, 2.1, 2.65]) b.round(M.coral, 6, y, -3, 0.57, 0.16);
  b.round(M.dark, 6, 2.92, -3, 0.7, 0.24);
  b.sphere(M.warm, 6, 3.13, -3, 0.22, 0.22, 0.22);
  sign(group, 'tide-gallery-tide', 'TIDAL', 'OCEAN ENERGY', 6, 0.65, -1.78, 1.9, 0.45);
  b.box(M.dark, 0, 0.55, -7, 2.6, 1.1, 2.6); b.solid(0, -7, 2.6, 2.6, 2.4);
  b.round(M.metal, 0, 1.45, -7, 0.16, 0.8);
  for (const angle of [-0.8, 0, 0.8]) b.box(M.cyan, 0, 1.95, -7, 0.15, 1.35, 0.12, angle);
  b.box(M.dark, 8.9, 1.7, 4.2, 2.8, 3.4, 0.3); b.solid(8.9, 4.2, 2.8, 0.3, 3.4);
  b.box(M.cyan, 8.9, 1.9, 4.38, 2.4, 2.1, 0.03);
  sign(group, 'tide-gallery-guide', 'START HERE', 'WIND  /  TIDAL  /  COAST', 8.9, 1.9, 4.41, 2.2, 1.55);
  for (const z of [-4, -1, 2, 5]) b.box(M.cyan, 0, 0.039, z, 0.12, 0.012, 1.4);
  b.box(M.metal, 0, 5.45, -0.5, 17, 0.12, 0.25);
  b.layer(0, -0.5, 17, 0.3, 5.39, 5.51);
  sign(group, 'tide-gallery-wind-wall', 'WIND POWER', 'THE ENERGY OF AIR', -7.3, 3.8, -9.45, 4.2, 0.9);
  sign(group, 'tide-gallery-tide-wall', 'TIDAL POWER', 'THE ENERGY OF WATER', 7.3, 3.8, -9.45, 4.2, 0.9);
  sign(group, 'tide-gallery-wall', 'OCEAN FUTURES', 'ENERGY  /  LIFE  /  DATA', 0, 3.7, -9.45, 7.4, 1.25);
  const light = new THREE.PointLight(0xe2f7ef, 60, 21, 2); light.position.set(0, 4, -2); group.add(light);
}

export function createTideQuarter(type) {
  const group = new THREE.Group(); group.name = `tide quarter ${type}`;
  const b = builder(group);
  const definitions = {
    tideLab: { build: lab, height: 9.6, routes: [
      { points: [{ x: -0.8, z: 13.3 }, { x: -0.8, z: 7 }, { x: -2.2, z: 4.3 }, { x: -4, z: 3 }], capacity: 1, pauseEnd: 9 },
      { points: [{ x: 0.8, z: 13.3 }, { x: 0.8, z: 7 }, { x: 3, z: 3 }, { x: 3.9, z: -2.5 }], capacity: 1, pauseEnd: 12 },
    ] },
    tideCafe: { build: cafe, height: 8.82, routes: [
      { points: [{ x: -0.7, z: 13.3 }, { x: -0.7, z: 7 }, { x: 0, z: -3.7 }], capacity: 1, pauseEnd: 10 },
      { points: [{ x: 0.7, z: 13.3 }, { x: 0.7, z: 7 }, { x: 3.5, z: 5.2 }, { x: 3.7, z: 3.2 }], capacity: 1, pauseEnd: 12 },
    ] },
    tidePlaza: { build: plaza, height: 4.5, routes: [
      { points: [{ x: -0.8, z: 13.3 }, { x: -0.8, z: 9 }, { x: -1.1, z: 5 }, { x: -3.1, z: 1.7 }], capacity: 1, pauseEnd: 8 },
      { points: [{ x: 0.8, z: 13.3 }, { x: 0.8, z: 9 }, { x: 1.0, z: 5 }, { x: 4.9, z: 3.8 }], capacity: 1, pauseEnd: 8 },
    ] },
    tideGallery: { build: gallery, height: 8.65, routes: [
      { points: [{ x: -0.8, z: 13.3 }, { x: -0.8, z: 7 }, { x: -2, z: 3.5 }, { x: -3.3, z: -1.8 }], capacity: 1, pauseEnd: 9 },
      { points: [{ x: 0.8, z: 13.3 }, { x: 0.8, z: 7 }, { x: 0, z: 3 }, { x: 0, z: -4.5 }], capacity: 1, pauseEnd: 12 },
    ] },
  };
  if (!Object.hasOwn(definitions, type)) throw new Error(`未知潮汐创新街区建筑：${type}`);
  const { build, height, routes } = definitions[type];
  build(group, b);
  return { group, ...b.finish(), width: 24, depth: 24, height, routes,
    entrances: [{ axis: 'z', side: 1, offset: type === 'tidePlaza' ? 12 : 9, width: 5 }] };
}

export function tideQuarterLayeredArea(x, z) {
  return Math.abs(x) <= 12 + PLAYER_RADIUS && Math.abs(z) <= 12 + PLAYER_RADIUS;
}

export function tideQuarterWalkSurface(type, x, z, feet) {
  const tolerance = PLAYER_RADIUS;
  if (type === 'tidePlaza') {
    if (Math.abs(x + 5.75) <= 4 + tolerance && Math.abs(z + 3.5) <= 3.5 + tolerance && feet + 0.2 >= 3.61) return null;
  } else {
    if (Math.abs(x) <= 10.8 + tolerance && z >= -9.9 - tolerance && z <= 9.3 + tolerance && feet + 0.2 >= 6.3) return null;
    const canopyHalfWidth = type === 'tideCafe' ? 9.7 : 6.7;
    const canopyFar = type === 'tideCafe' ? 11.65 : 11.1;
    if (Math.abs(x) <= canopyHalfWidth + tolerance && z >= 8.85 - tolerance && z <= canopyFar + tolerance && feet + 0.2 >= 4.48) return null;
  }
  return 0;
}

export function createTideQuarterProxy(type) {
  const box = (palette, x, y, z, w, h, d) => ({ shape: 'box', palette, x, y, z, w, h, d });
  if (type === 'tidePlaza') return [box('forecourt', 0, 0.02, 0, 24, 0.04, 24), box('roof', -5.75, 3.52, -3.5, 8, 0.18, 7),
    box('innovationAccent', 5.5, 1, -3.6, 0.8, 1.8, 0.8), ...[-9, 9].flatMap((x) => [-8, 8].map((z) => box('foliage', x, 2.8, z, 2.5, 2.5, 2.5)))];
  const upper = type === 'tideLab' ? [-4.5, 7.6, -5.6, 11.5, 2.6, 6.4] : type === 'tideCafe' ? [4.2, 7.5, -4.5, 12.5, 2.4, 8] : [0, 7.3, -4.4, 17.5, 2.1, 9.2];
  return [box('forecourt', 0, 0.02, 0, 24, 0.04, 24), box('glass', 0, 3.05, -0.3, 21.4, 6.1, 18.8),
    box('roof', 0, 6.2, -0.3, 21.6, 0.2, 19.2),
    box('roof', 0, 4.38, type === 'tideCafe' ? 10.25 : 10, type === 'tideCafe' ? 19.4 : 13.4, 0.2, type === 'tideCafe' ? 2.8 : 2.2),
    box('neutral', ...upper), ...(type === 'tideLab' ? [box('innovationAccent', -4.5, 9.25, -5.6, 10.5, 0.3, 6.1)] : []),
    ...(type === 'tideLab' ? [box('neutral', 0, 6.9, 8.96, 20.6, 1.2, 0.2)] : []),
    ...(type === 'tideLab' ? [box('glass', 0, 8.45, 8.96, 20.6, 1.9, 0.2)] : []),
    ...(type === 'tideGallery' ? [box('innovationAccent', 0, 8.2, 9.2, 15, 0.1, 0.2)] : []),
    box('innovationAccent', 0, 7, 9.12, 11.5, 1.6, 0.1)];
}
