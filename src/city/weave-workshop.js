import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT, PLAYER_WALK_HEAD_ABOVE_EYE } from './flight-train-collision.js';

export const WEAVE_WORKSHOP = { x: 337.5, z: 247.5, entranceX: 337.5, entranceZ: 237.9 };
export const WEAVE_NAVIGATION_AREAS = [
  { minX: 335, maxX: 340, minZ: 229.5, maxZ: 239 },
  { minX: 335, maxX: 384, minZ: 229.5, maxZ: 231.5 },
];
export const WEAVE_NAVIGATION_ROUTES = [
  [{ x: WEAVE_WORKSHOP.x, z: 230.5, height: 0 }, { x: WEAVE_WORKSHOP.entranceX, z: WEAVE_WORKSHOP.entranceZ, height: 0 }],
  [{ x: WEAVE_WORKSHOP.x, z: 230.5, height: 0 }, { x: 360, z: 230.5, height: 0 }, { x: 382.5, z: 230.5, height: 0 }],
];

const UPPER = 3.2, RISE = 0.16, TREAD = 0.8;
const localSlabs = [
  { x: 2.6, z: 0, w: 13.2, d: 18.4, minY: 3.02, maxY: UPPER },
  { x: -6.6, z: -7.1, w: 5.2, d: 4.2, minY: 3.02, maxY: UPPER },
  { x: -6.6, z: 7.1, w: 5.2, d: 4.2, minY: 3.02, maxY: UPPER },
  { x: 0, z: 0, w: 19.2, d: 18.4, minY: 7.65, maxY: 7.92 },
  { x: 0, z: 9.5, w: 7.2, d: 1.0, minY: 3.02, maxY: 3.2 },
];
function worldSlab({ x, z, w, d, minY, maxY }) {
  return { minX: WEAVE_WORKSHOP.x - x - w / 2, maxX: WEAVE_WORKSHOP.x - x + w / 2,
    minZ: WEAVE_WORKSHOP.z - z - d / 2, maxZ: WEAVE_WORKSHOP.z - z + d / 2, minY, maxY };
}
export const WEAVE_SLABS = localSlabs.map(worldSlab);
export const WEAVE_ROOFS = WEAVE_SLABS.slice(3);

// The two flights and their common landing match the actual tread tops.
export function weaveSurface(x, z, referenceFeet) {
  if (Math.abs(x) > 9.2 || Math.abs(z) > 9.2) return 0;
  if (referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= 7.65) return null;
  const heights = [0];
  const stairwell = x >= -9.2 && x <= -4 && z >= -5 && z <= 5;
  if (!stairwell) heights.push(UPPER);
  else if (z <= -3) heights.push(1.6);
  else if (x < -6.6) heights.push(Math.min(10, Math.floor((5 - z) / TREAD) + 1) * RISE);
  else heights.push(1.6 + Math.min(10, Math.floor((z + 3) / TREAD) + 1) * RISE);
  const reachable = heights.filter((height) => height <= referenceFeet + 0.2 + 1e-6);
  return reachable.length ? Math.max(...reachable) : null;
}

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
const SCISSOR_HANDLE = new THREE.TorusGeometry(0.10, 0.018, 6, 20).rotateX(Math.PI / 2);
const SCISSOR_BLADE_A = new THREE.BoxGeometry(0.58, 0.022, 0.035).rotateY(0.16);
const SCISSOR_BLADE_B = new THREE.BoxGeometry(0.58, 0.022, 0.035).rotateY(-0.16);
const M = {
  shell: new THREE.MeshStandardMaterial({ color: 0xd4d3c8, roughness: 0.86 }),
  pale: new THREE.MeshStandardMaterial({ color: 0xe8e3d5, roughness: 0.9 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xc9c6b9, roughness: 0.94 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x293c3c, roughness: 0.56, metalness: 0.25 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x48595a, roughness: 0.48, metalness: 0.38 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xaab8b1, roughness: 0.4, metalness: 0.65 }),
  wood: new THREE.MeshStandardMaterial({ color: 0xa77c5c, roughness: 0.83 }),
  clay: new THREE.MeshStandardMaterial({ color: 0xc27b5d, roughness: 0.86 }),
  teal: new THREE.MeshStandardMaterial({ color: 0x4c7d78, roughness: 0.78 }),
  ink: new THREE.MeshStandardMaterial({ color: 0x3d5970, roughness: 0.88 }),
  ochre: new THREE.MeshStandardMaterial({ color: 0xc5a36b, roughness: 0.9 }),
  thread: new THREE.MeshStandardMaterial({ color: 0xf0dbb5, roughness: 0.9 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xbadbd4, roughness: 0.2, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide }),
  light: new THREE.MeshStandardMaterial({ color: 0xf2eeda, emissive: 0xc7b796, emissiveIntensity: 0.48 }),
};

function sign(title, detail, width, height) {
  const canvas = document.createElement('canvas'); canvas.height = 160; canvas.width = Math.ceil(160 * width / height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error(`织造工作室无法创建标识：${title}`);
  context.fillStyle = '#344948'; context.fillRect(0, 0, canvas.width, canvas.height);
  context.textAlign = 'center'; context.font = 'bold 64px sans-serif';
  const accentX = Math.max(18, (canvas.width - context.measureText(title).width) / 2 - 26);
  context.fillStyle = '#d89c76'; context.fillRect(accentX, 19, 8, 120);
  context.fillStyle = '#f3efe2'; context.fillText(title, canvas.width / 2, 78);
  context.fillStyle = '#d3dfd3'; context.font = '24px sans-serif'; context.fillText(detail, canvas.width / 2, 125);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
}

export function createWeaveWorkshop() {
  const group = new THREE.Group(), colliders = [], layerColliders = [], batches = new Map(), anchor = new THREE.Object3D();
  group.name = 'WEAVE coastal repair workshop';
  function part(geometry, material, x, y, z, w, h, d, rz = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry);
    if (!materials.has(material)) materials.set(material, []);
    anchor.position.set(x, y, z); anchor.rotation.set(0, 0, rz); anchor.scale.set(w, h, d); anchor.updateMatrix();
    materials.get(material).push(anchor.matrix.clone());
  }
  const box = (m, x, y, z, w, h, d, rz = 0) => part(BOX, m, x, y, z, w, h, d, rz);
  const round = (m, x, y, z, diameter, h, rz = 0) => part(CYLINDER, m, x, y, z, diameter, h, diameter, rz);
  function solid(x, z, w, d, height) {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      kind: 'building', cameraMaxY: height, flightMaxY: height, walkMaxY: height });
  }
  function layer(x, z, w, d, minY, maxY, kind = 'building') {
    layerColliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind });
  }
  function label(title, detail, x, y, z, width, height, angle = 0) {
    const face = sign(title, detail, width, height); face.name = title; face.position.set(x, y, z); face.rotation.y = angle; group.add(face);
  }

  // Recessed street entry, solid ceramic panels and a glazed display bay.
  box(M.floor, 0, -0.025, 0, 20, 0.05, 20);
  box(M.pale, 0, 0.006, 0, 18.4, 0.012, 18.4);
  for (const x of [-7, -4, -1, 2, 5, 8]) box(M.frame, x, 0.014, 0, 0.018, 0.006, 18.3);
  for (const z of [-7, -4, -1, 2, 5, 8]) box(M.frame, 0, 0.015, z, 18.3, 0.006, 0.018);
  box(M.shell, -5.65, 1.6, 9.15, 7.5, 3.2, 0.2); solid(-5.65, 9.15, 7.5, 0.2, 3.2);
  box(M.glass, 5.65, 1.6, 9.15, 7.5, 3.1, 0.08); solid(5.65, 9.15, 7.5, 0.2, 3.2);
  for (const x of [2.0, 5.7, 9.3]) box(M.dark, x, 1.6, 9.15, 0.12, 3.2, 0.20);
  box(M.dark, 0, 3.12, 9.15, 3.8, 0.16, 0.2);
  box(M.shell, -5.075, 5.55, 9.15, 8.45, 4.7, 0.22);
  box(M.shell, 7.775, 5.55, 9.15, 3.05, 4.7, 0.22);
  box(M.shell, 2.7, 3.75, 9.15, 7.1, 1.1, 0.22);
  box(M.shell, 2.7, 7.08, 9.15, 7.1, 1.64, 0.22);
  layer(-5.075, 9.15, 8.45, 0.22, 3.2, 7.9);
  layer(7.775, 9.15, 3.05, 0.22, 3.2, 7.9);
  layer(2.7, 9.15, 7.1, 0.22, 3.2, 4.3);
  layer(2.7, 9.15, 7.1, 0.22, 6.26, 7.9);
  layer(2.7, 9.15, 6.8, 0.08, 4.405, 6.155);
  for (const x of [-0.85, 6.25]) layer(x, 9.15, 0.12, 0.2, 4.28, 6.28);
  for (const y of [4.28, 6.28]) layer(2.7, 9.15, 7.1, 0.2, y - 0.06, y + 0.06);
  box(M.glass, 2.7, 5.28, 9.15, 6.8, 1.75, 0.08);
  for (const x of [-0.85, 6.25]) box(M.dark, x, 5.28, 9.15, 0.12, 2, 0.2);
  for (const y of [4.28, 6.28]) box(M.dark, 2.7, y, 9.15, 7.1, 0.12, 0.2);
  for (const x of [-8.6, -7.9, -7.2, -6.5, -5.8, -5.1, -4.4]) box(M.clay, x, 5.35, 9.3, 0.11, 3.3, 0.18);
  box(M.dark, 0, 3.11, 9.5, 7.2, 0.18, 1.0);
  box(M.light, 0, 3.005, 9.5, 6.4, 0.025, 0.7);
  label('WEAVE / 滨海织补工坊', 'REPAIR  ·  TEXTILES  ·  COMMUNITY', 0, 7.2, 9.32, 18.5, 0.85);
  for (const x of [-2.4, 2.4]) box(M.clay, x, 0.02, 9.65, 0.055, 0.01, 0.7);

  // Side bays are framed openings, while the rear anchors the working areas.
  for (const side of [-1, 1]) {
    box(M.shell, side * 9.2, 3.82, -6.8, 0.2, 7.64, 4.8);
    box(M.shell, side * 9.2, 3.82, 6.8, 0.2, 7.64, 4.8);
    box(M.glass, side * 9.2, 1.62, 0, 0.08, 3.05, 8.8);
    box(M.glass, side * 9.2, 5.15, 0, 0.08, 3.5, 8.8);
    box(M.dark, side * 9.2, 3.2, 0, 0.2, 0.16, 9);
    for (const z of [-4.5, 0, 4.5]) box(M.frame, side * 9.2, 3.82, z, 0.2, 7.64, 0.12);
    solid(side * 9.2, 0, 0.2, 18.4, 7.9);
  }
  box(M.shell, 0, 3.82, -9.2, 18.6, 7.64, 0.2); solid(0, -9.2, 18.6, 0.2, 7.9);
  box(M.dark, 0, 7.75, 0, 19.2, 0.2, 18.4);
  box(M.shell, 0, 7.88, 0, 19.2, 0.06, 18.4);
  for (const x of [-7, -2, 3, 8]) for (const z of [-5, 0, 5]) box(M.light, x, 7.57, z, 2.5, 0.035, 0.15);
  for (const slab of localSlabs) layer(slab.x, slab.z, slab.w, slab.d, slab.minY, slab.maxY);
  for (const slab of localSlabs.slice(0, 3)) box(M.shell, slab.x, 3.11, slab.z, slab.w, 0.18, slab.d);

  // Two walkable switchback flights and a landing, kept clear of the floor slabs.
  for (let i = 0; i < 10; i += 1) {
    const lowTop = (i + 1) * RISE, lowZ = 5 - (i + 0.5) * TREAD;
    box(M.wood, -7.9, lowTop / 2, lowZ, 2.5, lowTop, TREAD);
    box(M.metal, -7.9, lowTop + 0.008, lowZ + 0.36, 2.42, 0.016, 0.035);
    layer(-7.9, lowZ, 2.5, TREAD, 0, lowTop + 0.016, 'stair-step');
    const highTop = 1.6 + (i + 1) * RISE, highZ = -3 + (i + 0.5) * TREAD;
    box(M.wood, -5.3, (1.6 + highTop) / 2, highZ, 2.5, highTop - 1.6, TREAD);
    box(M.metal, -5.3, highTop + 0.008, highZ - 0.36, 2.42, 0.016, 0.035);
    layer(-5.3, highZ, 2.5, TREAD, 1.6, highTop + 0.016, 'stair-step');
  }
  box(M.wood, -6.6, 1.51, -4, 5.2, 0.18, 2);
  layer(-6.6, -4, 5.2, 2, 1.42, 1.6, 'stair-step');
  box(M.glass, -6.6, 3.55, 1, 0.09, 7.1, 8); solid(-6.6, 1, 0.14, 8, 7.1);
  for (const z of [-2.8, -0.2, 2.4, 4.9]) box(M.frame, -6.6, 3.55, z, 0.14, 7.1, 0.1);
  // Upper guardrails leave the actual stair exit open.
  for (const [x, z, w, d] of [[-4, 0, 0.14, 10], [-6.6, -5, 5.2, 0.14], [-7.9, 5, 2.6, 0.14]]) {
    box(M.glass, x, 3.77, z, w, 1.14, d); box(M.frame, x, 4.35, z, w, 0.08, d);
    layer(x, z, w, d, 3.2, 4.39);
  }
  label('UP / 织物展廊', 'STAIRS  ·  MATERIAL LIBRARY', -7.6, 2.6, 9.04, 3.0, 0.50, Math.PI);

  // Ground floor: a real cutting bench, sewing machine, thread and fabric shelves.
  box(M.wood, 4.0, 0.82, -2.5, 4.8, 0.15, 2.3); solid(4, -2.5, 4.8, 2.3, 1.58);
  for (const x of [1.9, 6.1]) for (const z of [-3.45, -1.55]) box(M.dark, x, 0.39, z, 0.12, 0.78, 0.12);
  box(M.pale, 4.0, 0.99, -2.7, 1.8, 0.20, 0.9);
  box(M.pale, 4.6, 1.33, -2.8, 0.42, 0.62, 0.65);
  box(M.pale, 3.95, 1.60, -2.8, 1.70, 0.18, 0.65); solid(3.955, -2.8, 1.71, 0.65, 1.69);
  round(M.metal, 4.835, 1.33, -2.8, 0.12, 0.05, Math.PI / 2);
  round(M.dark, 4.91, 1.33, -2.8, 0.36, 0.12, Math.PI / 2);
  round(M.metal, 4.99, 1.33, -2.8, 0.23, 0.035, Math.PI / 2);
  round(M.dark, 5.015, 1.33, -2.8, 0.07, 0.02, Math.PI / 2);
  box(M.frame, 4.62, 1.36, -2.46, 0.28, 0.22, 0.025);
  box(M.ink, 4.62, 1.40, -2.439, 0.19, 0.075, 0.012);
  for (const x of [4.55, 4.62, 4.69]) box(M.light, x, 1.32, -2.438, 0.035, 0.025, 0.012);
  box(M.metal, 3.48, 1.098, -2.68, 0.74, 0.018, 0.50);
  box(M.clay, 3.42, 1.127, -2.62, 0.68, 0.025, 0.36);
  for (const x of [3.18, 3.3, 3.42, 3.54, 3.66]) box(M.thread, x, 1.141, -2.53, 0.07, 0.005, 0.018);
  box(M.metal, 3.25, 1.23, -2.48, 0.04, 0.55, 0.04);
  box(M.metal, 3.25, 1.14, -2.48, 0.16, 0.04, 0.16);
  box(M.teal, 3.55, 0.91, -2.2, 1.3, 0.025, 0.55);
  for (const [x, material] of [[5.0, M.clay], [5.3, M.ink], [5.6, M.ochre]]) {
    round(material, x, 1.05, -3.15, 0.16, 0.30);
    for (const y of [0.91, 1.20]) round(M.pale, x, y, -3.15, 0.21, 0.025);
    round(M.metal, x, 1.255, -3.15, 0.045, 0.09);
  }
  box(M.pale, 2.24, 0.905, -3.07, 0.96, 0.02, 0.64);
  for (const z of [-3.23, -3.10, -2.97]) box(M.ink, 2.24, 0.917, z, 0.72, 0.004, 0.014);
  for (const z of [-2.12, -1.88]) part(SCISSOR_HANDLE, M.dark, 2.03, 0.918, z, 1, 1, 1);
  part(SCISSOR_BLADE_A, M.metal, 2.39, 0.918, -2.04, 1, 1, 1);
  part(SCISSOR_BLADE_B, M.metal, 2.39, 0.94, -1.96, 1, 1, 1);
  round(M.ochre, 2.16, 0.95, -2.0, 0.07, 0.025);
  for (const [y, material] of [[0.92, M.ink], [0.96, M.teal], [1.0, M.clay]]) box(material, 5.55, y, -2.55, 0.75, 0.035, 0.55);
  for (const z of [-2.72, -2.55, -2.38]) box(M.thread, 5.55, 1.02, z, 0.6, 0.006, 0.012);
  box(M.metal, 5.6, 0.92, -1.8, 1.05, 0.03, 0.08);
  for (const dx of [-0.42, -0.21, 0, 0.21, 0.42]) box(M.dark, 5.6 + dx, 0.94, -1.8, 0.015, 0.01, 0.08);
  for (const x of [1.9, 6.0]) {
    box(M.teal, x, 0.5, -0.4, 0.8, 0.16, 0.8); solid(x, -0.4, 0.85, 0.85, 0.65);
    for (const dx of [-0.28, 0.28]) for (const dz of [-0.28, 0.28]) box(M.dark, x + dx, 0.25, -0.4 + dz, 0.07, 0.5, 0.07);
  }
  box(M.wood, 8.5, 1.35, 4.1, 1.2, 2.7, 3.0); solid(8.4025, 4.1, 1.395, 3.0, 2.7);
  for (const z of [3.1, 4.1, 5.1]) for (const y of [0.6, 1.25, 1.9]) {
    box([M.teal, M.clay, M.ink][Math.round(y * 10 + z * 10) % 3], 7.86, y, z, 0.10, 0.48, 0.75);
    for (const dz of [-0.22, 0, 0.22]) box(M.thread, 7.79, y, z + dz, 0.025, 0.36, 0.025);
  }
  for (const y of [0.35, 1, 1.65, 2.3]) box(M.dark, 7.78, y, 4.1, 0.15, 0.08, 3.0);
  label('REPAIR / 衣物修补', 'TOOLS  ·  CUTTING  ·  THREAD', -1.5, 2.7, -9.06, 7.8, 0.55);
  label('织补示意 / SAMPLE', 'PRESS E  ·  SIMULATED TECHNIQUES', -1.5, 2.03, -9.05, 7.2, 0.46);

  // Upper material library, with a seating corner and tangible fabric samples.
  box(M.wood, 4.3, 4.03, 0.2, 4.6, 0.16, 2.1); layer(4.3, 0.2, 4.6, 2.1, 3.2, 4.2, 'landmark');
  for (const x of [2.3, 6.3]) for (const z of [-0.65, 1.05]) box(M.dark, x, 3.58, z, 0.10, 0.76, 0.10);
  for (const [x, material] of [[2.8, M.clay], [3.5, M.teal], [4.2, M.ink], [4.9, M.ochre], [5.6, M.clay]]) {
    box(material, x, 4.13, 0.2, 0.55, 0.05, 1.25);
    for (const dz of [-0.4, 0, 0.4]) box(M.thread, x, 4.16, dz + 0.2, 0.45, 0.01, 0.02);
  }
  // Open cabinet: a back, sides and recessed shelves leave the fabric visible.
  box(M.wood, 8.91, 4.45, -6.6, 0.12, 2.5, 2.8);
  for (const z of [-7.95, -5.25]) box(M.wood, 7.9, 4.45, z, 2.1, 2.5, 0.10);
  box(M.wood, 7.9, 3.24, -6.6, 2.1, 0.08, 2.8);
  box(M.wood, 7.9, 5.66, -6.6, 2.1, 0.08, 2.8);
  layer(7.91, -6.6, 2.12, 2.8, 3.2, 5.7, 'landmark');
  for (const y of [3.3, 3.88, 4.46, 5.04]) {
    box(M.dark, 7.86, y, -6.6, 1.95, 0.07, 2.56);
    for (const [z, m] of [[-7.45, M.teal], [-6.6, M.clay], [-5.75, M.ink]]) box(m, 7.7, y + 0.20, z, 1.35, 0.30, 0.62);
  }
  box(M.teal, 3.0, 3.68, 7.2, 4.0, 0.18, 1.05); layer(3, 7.2, 4, 1.1, 3.2, 4.45, 'landmark');
  box(M.teal, 3.0, 4.02, 7.65, 4.0, 0.65, 0.12);
  for (const x of [1.3, 4.7]) for (const z of [6.9, 7.5]) box(M.dark, x, 3.43, z, 0.10, 0.46, 0.10);
  label('MATERIALS / 织物展廊', 'TOUCH-FREE DISPLAY  ·  COMMUNITY', 2.7, 6.35, -9.06, 8.5, 0.6);
  for (const [x, material] of [[-1.6, M.clay], [0, M.teal], [1.6, M.ink]]) {
    box(material, x, 5.15, -9.04, 1.15, 1.55, 0.07);
    for (const dx of [-0.35, -0.17, 0, 0.17, 0.35]) box(M.thread, x + dx, 5.15, -8.99, 0.025, 1.35, 0.02);
  }
  for (const x of [-2, 2, 6]) for (const z of [-6, 0, 6]) box(M.light, x, 2.90, z, 2, 0.03, 0.13);
  // Individual lights and shallow wall details preserve the stairwell and gallery airspace.
  layer(0, 9.32, 18.5, 0.002, 6.775, 7.625);
  for (const x of [-8.6, -7.9, -7.2, -6.5, -5.8, -5.1, -4.4]) layer(x, 9.3, 0.11, 0.18, 3.7, 7.0);
  layer(-7.6, 9.04, 3.0, 0.02, 2.35, 2.85);
  layer(-1.5, -9.04, 7.8, 0.08, 1.8, 2.975);
  layer(-1.5, -8.91, 3.6, 0.185, 0.6, 1.8);
  layer(2.3875, -9.04, 9.125, 0.12, 4.375, 6.65);
  layer(0, 9.5, 6.4, 0.7, 2.9925, 3.0175);
  for (const x of [-7, -2, 3, 8]) for (const z of [-5, 0, 5]) layer(x, z, 2.5, 0.15, 7.5525, 7.5875);
  for (const x of [-2, 2, 6]) for (const z of [-6, 0, 6]) layer(x, z, 2, 0.13, 2.885, 2.915);
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.43, 32).rotateX(-Math.PI / 2), M.light);
  marker.name = 'Weave repair interaction marker'; marker.position.set(0.1, 0.025, -1.2); group.add(marker);
  for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
    mesh.name = 'WEAVE architectural detail'; matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  }
  const light = new THREE.PointLight(0xffeed2, 65, 23, 2); light.position.set(3, 2.8, -1); group.add(light);
  return { group, colliders, layerColliders, width: 20, depth: 20, height: 7.92,
    shelters: localSlabs.slice(3).map(({ x, z, w, d, minY, maxY }) => ({ x, z, w, d, y: (minY + maxY) / 2, h: maxY - minY })),
    entrances: [{ axis: 'z', side: 1, offset: 9.15, width: 3.8 }] };
}

export function nearWeaveSample(position) {
  const x = WEAVE_WORKSHOP.x - position.x, z = WEAVE_WORKSHOP.z - position.z;
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.7 && Math.hypot(x - 0.1, z + 1.2) < 1.3;
}

export function createWeaveActivity() {
  const group = new THREE.Group(); group.name = 'WEAVE repair technique demonstration';
  group.position.set(WEAVE_WORKSHOP.x, 0, WEAVE_WORKSHOP.z); group.rotation.y = Math.PI;
  const samples = [];
  for (let index = 0; index < 3; index += 1) {
    const sample = new THREE.Group(); sample.name = ['Seam repair sample', 'Woven repair sample', 'Visible patch sample'][index];
    const textile = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.2, 0.08), [M.ink, M.teal, M.clay][index]);
    textile.position.set(3.8, 1.2, -8.96); sample.add(textile);
    const add = (x, y, w, h, material = M.thread, depth = -8.86) => {
      const stitch = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.025), material);
      stitch.position.set(x, y, depth); sample.add(stitch);
    };
    if (index === 0) {
      for (let x = 2.35; x <= 5.25; x += 0.32) add(x, 1.2, 0.18, 0.035);
      add(3.8, 1.2, 3.25, 0.02, M.clay, -8.90);
    } else if (index === 1) {
      for (let x = 2.6; x <= 5.0; x += 0.22) add(x, 1.2, 0.035, 0.85);
      for (let y = 0.85; y <= 1.55; y += 0.14) add(3.8, y, 2.65, 0.035, M.thread, -8.83);
    } else {
      add(3.8, 1.2, 1.8, 0.74, M.ink, -8.90);
      for (let x = 3.0; x <= 4.6; x += 0.22) { add(x, 0.89, 0.12, 0.03); add(x, 1.51, 0.12, 0.03); }
      for (let y = 0.99; y <= 1.41; y += 0.14) { add(2.94, y, 0.03, 0.08); add(4.66, y, 0.03, 0.08); }
    }
    sample.position.x = -5.3; sample.visible = index === 0; group.add(sample); samples.push(sample);
  }
  const modes = ['直线补缝', '网格织补', '可见补丁']; let mode = 0;
  group.visible = false;
  return {
    group,
    hint(position) { return nearWeaveSample(position) ? '织补示意 · 按 E 或点击互动切换' : ''; },
    interact() { samples[mode].visible = false; mode = (mode + 1) % samples.length; samples[mode].visible = true; return { message: `织补示意：${modes[mode]}（模拟）` }; },
    update(visible) { group.visible = visible; },
  };
}
