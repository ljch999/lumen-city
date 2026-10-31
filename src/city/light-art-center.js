import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const LIGHT_ART_BASE = 0.08;
export const LIGHT_ART_UPPER = 4.28;
export const LIGHT_ART_ROOF = 9.18;
const EDGE = 11.1;
const LEFT = -10.7, DIVIDER = -8, RIGHT = -5.1;
const STAIR_FRONT = 5.5, STAIR_BACK = -8.5, STEP = 0.15;
const CONSOLE_X = 3, CONSOLE_Z = 1.7;
const BOX = new THREE.BoxGeometry(1, 1, 1);
const COLUMN = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const SPHERE = new THREE.SphereGeometry(1, 16, 10);
const M = {
  paving: new THREE.MeshStandardMaterial({ color: 0x84938f, roughness: 0.93 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xc9c9bd, roughness: 0.83 }),
  tile: new THREE.MeshStandardMaterial({ color: 0x9caba5, roughness: 0.9 }),
  concrete: new THREE.MeshStandardMaterial({ color: 0x9da5a0, roughness: 0.81 }),
  shell: new THREE.MeshStandardMaterial({ color: 0x25313c, roughness: 0.56, metalness: 0.32 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x172731, roughness: 0.48, metalness: 0.55 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xb5c8c3, roughness: 0.36, metalness: 0.65 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xabc7cf, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, roughness: 0.2 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x9d785a, roughness: 0.8 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x587d66, roughness: 0.98 }),
  violet: new THREE.MeshStandardMaterial({ color: 0xb071c2, emissive: 0x9638a3, emissiveIntensity: 0.3, roughness: 0.42 }),
  cyan: new THREE.MeshStandardMaterial({ color: 0x81dfda, emissive: 0x4bc4c5, emissiveIntensity: 0.3, roughness: 0.42 }),
  amber: new THREE.MeshStandardMaterial({ color: 0xe8b471, emissive: 0xc77934, emissiveIntensity: 0.25, roughness: 0.5 }),
  light: new THREE.MeshStandardMaterial({ color: 0xf1f3e6, emissive: 0xb6e3da, emissiveIntensity: 0.28, roughness: 0.5 }),
};
let signMaterials;

export function lightArtSurface(x, z, referenceFeet) {
  if (Math.abs(x) > EDGE || Math.abs(z) > EDGE) return null;
  const heights = [LIGHT_ART_BASE, LIGHT_ART_ROOF];
  const stairwell = x >= LEFT && x <= RIGHT && z < STAIR_FRONT;
  if (!stairwell) heights.push(LIGHT_ART_UPPER);
  if (x >= LEFT && x <= RIGHT && z >= -EDGE && z <= STAIR_FRONT) {
    if (z <= STAIR_BACK) heights.push(LIGHT_ART_BASE + 2.1);
    else if (x < DIVIDER) heights.push(LIGHT_ART_BASE + Math.min(14, Math.floor(STAIR_FRONT - z) + 1) * STEP);
    else heights.push(LIGHT_ART_BASE + 2.1 + Math.min(14, Math.floor(z - STAIR_BACK) + 1) * STEP);
  }
  const reachable = heights.filter((height) => height <= referenceFeet + 0.2 + 1e-6);
  return reachable.length ? Math.max(...reachable) : null;
}

export function lightArtSlabs(centerX, centerZ) {
  return [
    { minX: centerX + RIGHT, maxX: centerX + EDGE, minZ: centerZ - EDGE, maxZ: centerZ + EDGE, minY: LIGHT_ART_UPPER - 0.18, maxY: LIGHT_ART_UPPER },
    { minX: centerX + LEFT, maxX: centerX + RIGHT, minZ: centerZ + STAIR_FRONT, maxZ: centerZ + EDGE, minY: LIGHT_ART_UPPER - 0.18, maxY: LIGHT_ART_UPPER },
    { minX: centerX - EDGE, maxX: centerX + EDGE, minZ: centerZ - EDGE, maxZ: centerZ + EDGE, minY: LIGHT_ART_ROOF - 0.18, maxY: LIGHT_ART_ROOF },
  ];
}

export function setLightArtLighting(night) {
  M.violet.emissiveIntensity = 0.3 + night * 0.9;
  M.cyan.emissiveIntensity = 0.3 + night * 0.9;
  M.amber.emissiveIntensity = 0.25 + night * 0.75;
  M.light.emissiveIntensity = 0.28 + night;
  if (signMaterials) for (const material of signMaterials) material.emissiveIntensity = 0.16 + night * 0.7;
}

function signs() {
  if (signMaterials) return signMaterials;
  signMaterials = [
    ['SIGNAL HOUSE', 'DIGITAL ART  /  LIGHT  /  PUBLIC SPACE'],
    ['01   SIGNAL GALLERY', 'LIGHT, COLOUR AND THE CITY'],
    ['02   LIGHT LAB', 'USE THE CONSOLE TO CHANGE THE SCULPTURE'],
    ['CHROMA  /  MOTION', 'AN INTERACTIVE LIGHT STUDY'],
  ].map(([title, subtitle]) => {
    const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 256;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('光场数字艺术馆无法创建导览牌：Canvas 2D 不可用');
    context.fillStyle = '#1a2434'; context.fillRect(0, 0, 1024, 256);
    context.fillStyle = '#de88dc'; context.fillRect(28, 28, 10, 198);
    context.fillStyle = '#f1ece9'; context.font = 'bold 60px sans-serif'; context.fillText(title, 65, 110);
    context.fillStyle = '#a4dad5'; context.font = '26px sans-serif'; context.fillText(subtitle, 68, 176);
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.16, roughness: 0.68 });
  });
  return signMaterials;
}

function makeBuilder(group) {
  const batches = new Map(), colliders = [], layerColliders = [], object = new THREE.Object3D();
  function push(geometry, material) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry);
    if (!materials.has(material)) materials.set(material, []);
    object.updateMatrix(); materials.get(material).push(object.matrix.clone());
  }
  function part(geometry, material, x, y, z, w, h, d) {
    object.position.set(x, y, z); object.rotation.set(0, 0, 0); object.scale.set(w, h, d); push(geometry, material);
  }
  function beam(material, from, to, width) {
    const start = new THREE.Vector3(...from), end = new THREE.Vector3(...to), direction = end.clone().sub(start);
    object.position.copy(start.add(end).multiplyScalar(0.5));
    object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize());
    object.scale.set(width, direction.length(), width); push(COLUMN, material);
  }
  function solid(x, z, w, d, height = LIGHT_ART_ROOF) {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, kind: 'building', cameraMaxY: height, flightMaxY: height });
  }
  function layer(x, z, w, d, minY, maxY) {
    layerColliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind: 'landmark' });
  }
  function finish() {
    for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
      const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
      matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true; mesh.receiveShadow = true; mesh.castShadow = !material.transparent; group.add(mesh);
    }
  }
  return { box: (...args) => part(BOX, ...args), column: (...args) => part(COLUMN, ...args), sphere: (...args) => part(SPHERE, ...args), beam, solid, layer, finish, colliders, layerColliders };
}

function buildShell(b, group) {
  b.box(M.paving, 0, 0.025, 0, 24.6, 0.05, 24.6);
  b.box(M.floor, 0, 0.065, 0, 22.2, 0.03, 22.2);
  for (const x of [-9, -6, -3, 0, 3, 6, 9]) b.box(M.tile, x, 0.082, 0, 0.022, 0.004, 22.1);
  for (const z of [-9, -6, -3, 0, 3, 6, 9]) b.box(M.tile, 0, 0.082, z, 22.1, 0.004, 0.022);
  b.box(M.concrete, 3, LIGHT_ART_UPPER - 0.09, 0, 16.2, 0.18, 22.2);
  b.box(M.concrete, -7.9, LIGHT_ART_UPPER - 0.09, 8.3, 5.6, 0.18, 5.6);
  b.box(M.shell, 0, LIGHT_ART_ROOF - 0.09, 0, 22.2, 0.18, 22.2);
  for (const x of [-10.9, -7.3, -3.7, -0.1, 3.5, 7.1, 10.7]) b.box(M.metal, x, LIGHT_ART_ROOF + 0.035, 0, 0.08, 0.07, 22.2);

  for (let i = 0; i < 14; i += 1) {
    const first = LIGHT_ART_BASE + (i + 1) * STEP;
    b.box(M.concrete, -9.35, (LIGHT_ART_BASE + first) / 2, STAIR_FRONT - i - 0.5, 2.6, first - LIGHT_ART_BASE, 1);
    b.box(M.metal, -9.35, first + 0.008, STAIR_FRONT - i - 0.98, 2.55, 0.016, 0.05);
    const second = LIGHT_ART_BASE + 2.1 + (i + 1) * STEP;
    b.box(M.concrete, -6.55, (LIGHT_ART_BASE + 2.1 + second) / 2, STAIR_BACK + i + 0.5, 2.8, second - LIGHT_ART_BASE - 2.1, 1);
    b.box(M.metal, -6.55, second + 0.008, STAIR_BACK + i + 0.98, 2.75, 0.016, 0.05);
  }
  b.box(M.concrete, -7.9, LIGHT_ART_BASE + 2.1 - 0.09, -9.8, 5.6, 0.18, 2.6);
  b.beam(M.metal, [-10.48, 1.05, 5.45], [-10.48, 3.15, -8.45], 0.07);
  b.beam(M.metal, [-5.32, 3.15, -8.45], [-5.32, 5.25, 5.45], 0.07);
  b.box(M.glass, -9.35, LIGHT_ART_UPPER + 0.55, STAIR_FRONT, 2.6, 1.1, 0.08);
  b.box(M.metal, -9.35, LIGHT_ART_UPPER + 1.1, STAIR_FRONT, 2.6, 0.08, 0.1);
  b.layer(-9.35, STAIR_FRONT, 2.6, 0.12, LIGHT_ART_UPPER, LIGHT_ART_UPPER + 1.14);
  for (const x of [DIVIDER, RIGHT]) {
    b.box(M.glass, x, 4.58, -1.5, 0.08, 9, 14);
    b.solid(x, -1.5, 0.14, 14);
    for (const z of [-8.3, -4.9, -1.5, 1.9, 5.3]) b.box(M.frame, x, 4.6, z, 0.11, 9.2, 0.11);
  }

  for (const x of [-EDGE, EDGE]) {
    b.box(M.glass, x, 4.6, 0, 0.08, 9.2, 22.2);
    b.solid(x, 0, 0.16, 22.2);
    for (const z of [-10, -7.5, -5, -2.5, 0, 2.5, 5, 7.5, 10]) b.box(M.frame, x, 4.6, z, 0.15, 9.2, 0.12);
    for (const y of [0.18, 4.28, 9.15]) b.box(M.frame, x, y, 0, 0.18, 0.16, 22.2);
  }
  b.box(M.shell, 0, 4.6, -EDGE, 22.2, 9.2, 0.15); b.solid(0, -EDGE, 22.2, 0.2);
  for (const x of [-9, -6, -3, 0, 3, 6, 9]) b.box(M.metal, x, 4.6, -EDGE - 0.09, 0.09, 9.15, 0.09);
  for (const side of [-1, 1]) {
    b.box(M.glass, side * 6.75, 4.6, EDGE, 8.7, 9.2, 0.08); b.solid(side * 6.75, EDGE, 8.7, 0.16);
    for (const x of [3.2, 5.5, 7.8, 10]) b.box(M.frame, side * x, 4.6, EDGE, 0.12, 9.2, 0.16);
  }
  b.box(M.glass, 0, 6.27, EDGE, 4.8, 5.82, 0.08);
  b.layer(0, EDGE, 4.8, 0.16, 3.36, LIGHT_ART_ROOF);
  for (const y of [0.2, 4.28, 9.15]) {
    b.box(M.frame, 0, y, -EDGE, 22.2, 0.16, 0.18);
    if (y === 0.2) for (const side of [-1, 1]) b.box(M.frame, side * 6.75, y, EDGE, 8.7, 0.16, 0.18);
    else b.box(M.frame, 0, y, EDGE, 22.2, 0.16, 0.18);
  }
  b.box(M.frame, 0, 3.55, 11.55, 8.2, 0.18, 1.55);
  b.box(M.violet, 0, 3.46, 12.3, 8.1, 0.07, 0.08);
  b.box(M.light, 0, 3.44, 11.55, 7.6, 0.035, 1.3);
  for (const side of [-1, 1]) for (const x of [8.3, 9.1, 9.9]) {
    b.box(M.shell, side * x, 7.2, EDGE + 0.15, 0.32, 4.1, 0.25);
    b.box(x === 9.1 ? M.violet : M.cyan, side * x, 7.2, EDGE + 0.3, 0.045, 3.8, 0.04);
  }
  for (const side of [-1, 1]) {
    b.box(M.glass, side * EDGE, LIGHT_ART_ROOF + 0.53, 0, 0.08, 1.06, 22.2);
    b.box(M.metal, side * EDGE, LIGHT_ART_ROOF + 1.09, 0, 0.12, 0.08, 22.2);
    b.layer(side * EDGE, 0, 0.16, 22.2, LIGHT_ART_ROOF, LIGHT_ART_ROOF + 1.13);
    b.box(M.glass, 0, LIGHT_ART_ROOF + 0.53, side * EDGE, 22.2, 1.06, 0.08);
    b.box(M.metal, 0, LIGHT_ART_ROOF + 1.09, side * EDGE, 22.2, 0.08, 0.12);
    b.layer(0, side * EDGE, 22.2, 0.16, LIGHT_ART_ROOF, LIGHT_ART_ROOF + 1.13);
  }
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 1.0), signs()[0]);
  sign.name = 'Signal House entrance sign'; sign.position.set(0, 4.17, 11.36); group.add(sign);
}

function buildInterior(b, group) {
  function sign(index, x, y, z, width, height) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), signs()[index]);
    mesh.position.set(x, y, z); group.add(mesh);
  }
  function planter(x, y, z, size = 1) {
    b.column(M.shell, x, y + 0.32 * size, z, 0.9 * size, 0.64 * size, 0.9 * size);
    for (const [dx, dz] of [[-0.18, 0], [0.2, 0], [0, -0.18], [0, 0.15]]) b.sphere(M.leaf, x + dx * size, y + 1.15 * size, z + dz * size, 0.38 * size, 0.55 * size, 0.34 * size);
    b.layer(x, z, size, size, y, y + 1.8 * size);
  }
  function bench(x, y, z) {
    b.box(M.wood, x, y + 0.48, z, 2.5, 0.18, 0.9);
    b.box(M.wood, x, y + 0.86, z - 0.38, 2.5, 0.62, 0.12);
    for (const dx of [-0.95, 0.95]) b.box(M.frame, x + dx, y + 0.23, z, 0.1, 0.46, 0.7);
    b.layer(x, z, 2.55, 1.0, y, y + 1.2);
  }
  for (const x of [-3, 2, 7]) for (const z of [-7, 0, 7]) {
    b.box(M.light, x, 4.11, z, 2.0, 0.035, 0.14);
    b.box(M.light, x, 9.0, z, 2.0, 0.035, 0.14);
  }
  sign(1, 3.5, 2.95, -10.98, 7.6, 1.7);
  b.box(M.frame, 7.7, 0.6, 5.4, 4.0, 1.2, 1.3);
  b.box(M.wood, 7.7, 1.23, 5.4, 4.2, 0.08, 1.4);
  b.box(M.violet, 7.7, 0.55, 6.07, 3.4, 0.08, 0.03);
  b.layer(7.7, 5.4, 4.2, 1.4, 0, 1.4);
  for (const [index, x] of [-1, 3, 7].entries()) {
    const accent = [M.cyan, M.violet, M.amber][index];
    b.box(M.frame, x, 0.59, -5.1, 2.15, 1.18, 1.6);
    b.box(accent, x, 1.2, -5.1, 1.95, 0.06, 1.4);
    b.box(M.shell, x, 1.36, -5.1, 1.55, 0.24, 1.05);
    for (let i = 0; i < 5; i += 1) b.box(accent, x - 0.56 + i * 0.28, 1.55 + i % 2 * 0.18, -5.1, 0.07, 0.35 + i % 2 * 0.35, 0.07);
    b.layer(x, -5.1, 2.2, 1.7, 0, 2.15);
  }
  bench(-2.7, LIGHT_ART_BASE, 6.7);
  planter(9.4, LIGHT_ART_BASE, -8.6, 0.8);
  planter(-3.8, LIGHT_ART_BASE, -9.2, 0.8);

  sign(2, 1.9, 7.65, -10.98, 7.0, 1.4);
  sign(3, 7.5, 6.9, -10.98, 3.3, 0.9);
  for (const x of [-3, 0, 3, 6, 9]) b.box(M.tile, x, LIGHT_ART_UPPER + 0.009, 0, 0.025, 0.018, 22.1);
  for (const z of [-9, -6, -3, 0, 3, 6, 9]) b.box(M.tile, 3, LIGHT_ART_UPPER + 0.01, z, 16.1, 0.018, 0.025);
  for (let z = 3.2; z < 8; z += 0.5) b.box(M.cyan, -1.3, LIGHT_ART_UPPER + 0.022, z, 0.075, 0.012, 0.3);
  for (const [panel, z] of [-6.8, -2.4, 2.0].entries()) {
    const accent = [M.cyan, M.violet, M.amber][panel];
    b.box(M.frame, 10.98, LIGHT_ART_UPPER + 2.5, z, 0.16, 2.5, 3.4);
    b.box(M.shell, 10.87, LIGHT_ART_UPPER + 2.5, z, 0.06, 2.25, 3.12);
    for (let bar = 0; bar < 9; bar += 1) {
      const height = 0.25 + (0.3 + 0.5 * Math.abs(Math.sin((bar + panel * 2) * 0.73))) * 1.35;
      b.box(accent, 10.82, LIGHT_ART_UPPER + 1.55 + height / 2, z - 1.18 + bar * 0.29, 0.035, height, 0.1);
    }
    b.box(M.light, 10.82, LIGHT_ART_UPPER + 1.44, z, 0.035, 0.035, 2.5);
  }
  b.box(M.frame, 3, LIGHT_ART_UPPER + 0.2, -4, 3.0, 0.4, 3.0);
  b.box(M.metal, 3, LIGHT_ART_UPPER + 0.43, -4, 2.85, 0.06, 2.85);
  b.layer(3, -4, 3.1, 3.1, LIGHT_ART_UPPER, LIGHT_ART_UPPER + 3.6);
  b.box(M.frame, CONSOLE_X, LIGHT_ART_UPPER + 0.55, CONSOLE_Z, 1.35, 1.1, 0.85);
  b.box(M.metal, CONSOLE_X, LIGHT_ART_UPPER + 1.13, CONSOLE_Z, 1.45, 0.08, 0.95);
  b.layer(CONSOLE_X, CONSOLE_Z, 1.45, 0.95, LIGHT_ART_UPPER, LIGHT_ART_UPPER + 1.5);
  bench(8, LIGHT_ART_UPPER, 6.8);
  planter(9.5, LIGHT_ART_UPPER, -8.7, 0.8);
  planter(-3.5, LIGHT_ART_UPPER, -8.5, 0.8);
  for (const x of [-3.4, 9.9]) for (const z of [-5, 5]) {
    b.box(M.shell, x, LIGHT_ART_ROOF + 0.35, z, 1.3, 0.7, 1.3);
    b.box(M.metal, x, LIGHT_ART_ROOF + 0.73, z, 1.4, 0.08, 1.4);
    b.layer(x, z, 1.4, 1.4, LIGHT_ART_ROOF, LIGHT_ART_ROOF + 0.8);
  }
}

export function createLightArtCenter() {
  const group = new THREE.Group(); group.name = 'Signal House digital art center';
  const b = makeBuilder(group);
  buildShell(b, group); buildInterior(b, group); b.finish();
  const routes = [-1, 3, 7].map((x, index) => ({
    points: [{ x: 0, z: 16.1 }, { x: (index - 1) * 0.9, z: 13 }, { x: (index - 1) * 0.9, z: 3.2 }, { x, z: 3.2 }, { x, z: -3.1 }],
    capacity: 1, cycleGroup: 'light-art-center', pauseEnd: [7, 9, 8][index],
  }));
  return { group, colliders: b.colliders, layerColliders: b.layerColliders, width: 24.6, depth: 24.6, height: 10.31,
    entrances: [{ axis: 'z', side: 1, offset: EDGE, width: 4.8 }], routes,
    shelters: [{ x: 0, y: LIGHT_ART_ROOF - 0.09, z: 0, w: 22.2, h: 0.18, d: 22.2 }, { x: 0, y: 3.55, z: 11.55, w: 8.2, h: 0.18, d: 1.55 }] };
}

export function createLightArtCenterProxy() {
  const box = (palette, x, y, z, w, h, d) => ({ shape: 'box', palette, x, y, z, w, h, d });
  return [box('forecourt', 0, 0.04, 0, 24.6, 0.08, 24.6), box('glass', 0, 4.6, 0, 22.2, 9.2, 22.2),
    box('roof', 0, 4.2, 0, 22.2, 0.18, 22.2), box('roof', 0, 9.09, 0, 22.2, 0.18, 22.2),
    box('innovationAccent', 0, 3.5, 11.55, 8.2, 0.16, 1.55), ...[-9.1, 9.1].map((x) => box('roof', x, 7.2, 11.25, 0.5, 4.1, 0.3))];
}

export function createLightArtInstallation(centerX, centerZ) {
  const group = new THREE.Group(); group.name = 'Interactive light sculpture';
  group.position.set(centerX, 0, centerZ);
  const material = new THREE.MeshStandardMaterial({ color: 0x76eee4, emissive: 0x51d8d1, emissiveIntensity: 0.65, roughness: 0.28, metalness: 0.4 });
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.33, 20, 14), material);
  core.position.set(3, LIGHT_ART_UPPER + 2.12, -4); group.add(core);
  const rings = [0.92, 1.12, 1.28].map((radius, index) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.035, 8, 48), material);
    ring.position.copy(core.position); ring.rotation.set(index * 0.7, index * 0.55, 0); group.add(ring); return ring;
  });
  const screen = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.045, 0.65), material);
  screen.position.set(CONSOLE_X, LIGHT_ART_UPPER + 1.19, CONSOLE_Z); group.add(screen);
  const modes = [
    { name: '极光', color: 0x76eee4, emissive: 0x51d8d1, speed: 0.65 },
    { name: '霓虹', color: 0xf19ee5, emissive: 0xdc59c9, speed: 1.0 },
    { name: '日出', color: 0xffca7c, emissive: 0xe68d39, speed: 0.42 },
  ];
  let mode = 0;
  const reachable = (position) => Math.abs(position.y - PLAYER_EYE_HEIGHT - LIGHT_ART_UPPER) < 0.8 &&
    Math.hypot(position.x - centerX - CONSOLE_X, position.z - centerZ - CONSOLE_Z) < 2;
  return {
    group,
    hint(position) { return reachable(position) ? '按 E 切换光雕色彩与运动' : ''; },
    interact(position) {
      if (!reachable(position)) return null;
      mode = (mode + 1) % modes.length;
      material.color.setHex(modes[mode].color); material.emissive.setHex(modes[mode].emissive);
      return { message: `光雕模式：${modes[mode].name}` };
    },
    update(delta, camera, night) {
      group.visible = Math.hypot(camera.x - centerX, camera.z - centerZ) < 150;
      if (!group.visible) return;
      material.emissiveIntensity = 0.65 + night * 0.75;
      rings.forEach((ring, index) => { ring.rotation.x += delta * modes[mode].speed * (index % 2 ? -0.6 : 0.5); ring.rotation.y += delta * modes[mode].speed * (0.45 + index * 0.17); });
    },
  };
}
