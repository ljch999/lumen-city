import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const COVE_CAFE = { x: 425.5, z: 247.5, entranceX: 425.5, entranceZ: 238.7, coastEntranceX: 434.2, coastEntranceZ: 244.5 };
export const COVE_NAVIGATION_AREAS = [
  { minX: 412.5, maxX: 427, minZ: 229.5, maxZ: 231.5 },
  { minX: 423.5, maxX: 427.5, minZ: 229.5, maxZ: 246.3 },
  { minX: 424, maxX: 441, minZ: 243, maxZ: 246 },
];
export const COVE_NAVIGATION_ROUTES = [[
  { x: 413.5, z: 230.5, height: 0 }, { x: COVE_CAFE.x, z: 230.5, height: 0 },
  { x: COVE_CAFE.entranceX, z: COVE_CAFE.entranceZ, height: 0 },
  { x: COVE_CAFE.x, z: COVE_CAFE.coastEntranceZ, height: 0 },
  { x: COVE_CAFE.coastEntranceX, z: COVE_CAFE.coastEntranceZ, height: 0 }, { x: 440, z: COVE_CAFE.coastEntranceZ, height: 0 },
]];

const structure = [
  { x: 0, z: 0, w: 16.8, d: 16.6, minY: 5.3, maxY: 5.86 },
  { x: 0, z: 8.7, w: 8, d: 1.4, minY: 3.95, maxY: 4.13 },
  { x: 0, z: 8.05, w: 16.5, d: 0.24, minY: 4.65, maxY: 5.3 },
  { x: -8.2, z: 0, w: 0.22, d: 16.1, minY: 4.75, maxY: 5.3 },
  { x: 4.9, z: -5.0, w: 2, d: 1.6, minY: 5.67, maxY: 6.32 },
];
export const COVE_ROOFS = structure.map(({ x, z, w, d, minY, maxY }) => ({
  minX: COVE_CAFE.x - x - w / 2, maxX: COVE_CAFE.x - x + w / 2,
  minZ: COVE_CAFE.z - z - d / 2, maxZ: COVE_CAFE.z - z + d / 2, minY, maxY,
}));

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
const SPHERE = new THREE.SphereGeometry(0.5, 18, 12);
const CUP_RIM = new THREE.TorusGeometry(0.12, 0.009, 8, 24).rotateX(Math.PI / 2);
const CUP_HANDLE = new THREE.TorusGeometry(0.07, 0.013, 8, 20);
const M = {
  paving: new THREE.MeshStandardMaterial({ color: 0xb1bdb5, roughness: 0.96 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xd8d5c8, roughness: 0.86 }),
  white: new THREE.MeshStandardMaterial({ color: 0xe4e0d5, roughness: 0.78 }),
  wall: new THREE.MeshStandardMaterial({ color: 0xd5d8cb, roughness: 0.88 }),
  wood: new THREE.MeshStandardMaterial({ color: 0xa77650, roughness: 0.78 }),
  darkWood: new THREE.MeshStandardMaterial({ color: 0x5d4336, roughness: 0.8 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x263c3b, roughness: 0.55, metalness: 0.25 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xa6b4ad, roughness: 0.34, metalness: 0.7 }),
  teal: new THREE.MeshStandardMaterial({ color: 0x618b7d, roughness: 0.72 }),
  foliage: new THREE.MeshStandardMaterial({ color: 0x638b65, roughness: 0.9 }),
  ochre: new THREE.MeshStandardMaterial({ color: 0xc59456, roughness: 0.8 }),
  pastry: new THREE.MeshStandardMaterial({ color: 0xdca45f, roughness: 0.86 }),
  crust: new THREE.MeshStandardMaterial({ color: 0x9d613a, roughness: 0.86 }),
  berry: new THREE.MeshStandardMaterial({ color: 0xa44942, roughness: 0.6 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xc1e2d5, transparent: true, opacity: 0.22, roughness: 0.22, depthWrite: false, side: THREE.DoubleSide }),
  light: new THREE.MeshStandardMaterial({ color: 0xffebc5, emissive: 0xf5be73, emissiveIntensity: 0.6 }),
  display: new THREE.MeshStandardMaterial({ color: 0x5ea79a, emissive: 0x285d54, emissiveIntensity: 0.4, roughness: 0.5 }),
  coffee: new THREE.MeshStandardMaterial({ color: 0x6d3d25, roughness: 0.4 }),
};

function sign(title, detail, width, height) {
  const canvas = document.createElement('canvas'); canvas.height = 128; canvas.width = Math.ceil(128 * width / height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error(`海风咖啡馆无法创建标识：${title}`);
  context.fillStyle = '#244340'; context.fillRect(0, 0, canvas.width, canvas.height);
  context.textAlign = 'center'; context.font = 'bold 52px sans-serif';
  const accentX = Math.max(16, (canvas.width - context.measureText(title).width) / 2 - 20);
  context.fillStyle = '#d9af73'; context.fillRect(accentX, 16, 7, 96);
  context.fillStyle = '#f6f1df'; context.fillText(title, canvas.width / 2, 61);
  context.fillStyle = '#d5e4d5'; context.font = '20px sans-serif'; context.fillText(detail, canvas.width / 2, 88);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
}

export function createCoveCafe() {
  const group = new THREE.Group(), colliders = [], batches = new Map(), anchor = new THREE.Object3D();
  group.name = 'COVE coastal cafe';
  function part(geometry, material, x, y, z, w, h, d, rotation = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry);
    if (!materials.has(material)) materials.set(material, []);
    anchor.position.set(x, y, z); anchor.rotation.set(0, 0, rotation); anchor.scale.set(w, h, d); anchor.updateMatrix();
    materials.get(material).push(anchor.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d, rotation = 0) => part(BOX, material, x, y, z, w, h, d, rotation);
  const cylinder = (material, x, y, z, diameter, height, rotation = 0) => part(CYLINDER, material, x, y, z, diameter, height, diameter, rotation);
  const sphere = (material, x, y, z, w, h, d) => part(SPHERE, material, x, y, z, w, h, d);
  function solid(x, z, w, d, height) {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      kind: 'building', flightMaxY: height, cameraMaxY: height, walkMaxY: height });
  }
  function label(title, detail, x, y, z, w, h) {
    const face = sign(title, detail, w, h); face.name = title; face.position.set(x, y, z); group.add(face);
  }

  box(M.paving, 0, -0.026, 0, 17, 0.05, 18.4);
  box(M.floor, 0, -0.005, 0, 16.2, 0.012, 15.9);
  for (const x of [-6, -3, 0, 3, 6]) box(M.wood, x, 0.008, 0, 0.018, 0.007, 15.8);
  for (const z of [-6, -3, 0, 3, 6]) box(M.wood, 0, 0.008, z, 16, 0.007, 0.018);
  for (const x of [-1.9, 1.9]) box(M.ochre, x, 0.01, 8.6, 0.055, 0.008, 1.5);

  for (const side of [-1, 1]) {
    box(M.glass, side * 5.2, 2.4, 8.05, 5.9, 4.7, 0.1);
    box(M.dark, side * 5.2, 0.25, 8.05, 5.9, 0.5, 0.2); solid(side * 5.2, 8.05, 6.04, 0.22, 5.3);
    for (const x of [2.25, 5.2, 8.15]) box(M.dark, side * x, 2.5, 8.05, 0.14, 5, 0.22);
  }
  box(M.wall, 0, 2.65, -8.05, 16.4, 5.3, 0.2); solid(0, -8.05, 16.4, 0.2, 5.3);
  box(M.glass, 8.2, 2.4, 0, 0.1, 4.7, 16);
  box(M.dark, 8.2, 0.25, 0, 0.2, 0.5, 16); solid(8.2, 0, 0.22, 16.14, 5.3);
  for (const z of [-8, -4, 0, 4, 8]) box(M.dark, 8.2, 2.5, z, 0.22, 5, 0.14);
  for (const [z, depth] of [[-3.4, 9.2], [6.4, 3.2]]) {
    box(M.glass, -8.2, 2.4, z, 0.1, 4.7, depth);
    box(M.dark, -8.2, 0.25, z, 0.2, 0.5, depth); solid(-8.2, z, 0.22, depth + 0.14, 5.3);
  }
  for (const z of [-8, -4, 1.2, 4.8, 8]) box(M.dark, -8.2, 2.5, z, 0.22, 5, 0.14);
  box(M.dark, 0, 4.98, 8.05, 16.5, 0.65, 0.24);
  box(M.dark, -8.2, 5.03, 0, 0.22, 0.55, 16.1);
  box(M.dark, 0, 5.38, 0, 16.8, 0.16, 16.6);
  box(M.white, 0, 5.59, 0, 16.8, 0.14, 16.6);
  box(M.darkWood, 0, 4.04, 8.7, 8, 0.18, 1.4);
  box(M.light, 0, 3.93, 8.7, 7, 0.035, 0.95);
  label('COVE / 海风咖啡', 'COFFEE  ·  COMMUNITY  ·  COAST', 0, 4.98, 8.19, 13.8, 0.55);
  for (const x of [-7.6, -6.8, -6, 6, 6.8, 7.6]) box(M.wood, x, 5.05, 8.21, 0.12, 0.42, 0.08);
  box(M.dark, 4.9, 5.98, -5, 2, 0.64, 1.6);
  for (const x of [4.25, 4.6, 4.95, 5.3, 5.65]) box(M.metal, x, 6.31, -5, 0.08, 0.02, 1.3);
  for (const [x, z] of [[-4, -4], [-4, 0], [0, -4], [0, 0]]) {
    box(M.teal, x, 5.75, z, 3.1, 0.15, 3.1);
    for (const dx of [-0.9, 0, 0.9]) box(M.metal, x + dx, 5.84, z, 0.025, 0.02, 2.9);
  }
  for (const z of [-5, 0, 5]) for (const x of [-5.5, 0, 5.5]) {
    cylinder(M.dark, x, 5.015, z, 0.07, 0.57);
    cylinder(M.light, x, 4.7, z, 0.6, 0.1);
  }

  // Counter and machine are set back from a continuous aisle to both exits.
  box(M.wood, 0, 0.66, -6.2, 12, 1.32, 1.55); solid(0, -6.2, 12.2, 1.74, 2.25);
  box(M.white, 0, 1.36, -6.2, 12.2, 0.08, 1.7);
  for (const x of [-5, -3, -1, 1, 3, 5]) box(M.darkWood, x, 0.63, -5.42, 0.025, 1.08, 0.025);
  label('COFFEE BAR / 咖啡吧台', 'ESPRESSO  ·  HAND BREW  ·  TEA', 0, 4.0, -7.93, 10.8, 0.8);
  box(M.darkWood, 0, 2.95, -7.83, 12.4, 0.1, 0.35);
  for (const x of [-5.2, -4.4, -3.6, -2.8, -2.0, -1.2, 0.5, 1.3, 2.1, 2.9, 3.7, 4.5]) {
    cylinder(M.white, x, 3.12, -7.79, 0.28, 0.24);
    cylinder(M.teal, x, 3.26, -7.79, 0.25, 0.04);
  }
  box(M.dark, -2.5, 1.78, -6.1, 2.4, 0.76, 0.84);
  box(M.metal, -2.5, 2.18, -6.1, 2.48, 0.08, 0.9);
  box(M.metal, -2.5, 1.95, -5.66, 2.1, 0.24, 0.04);
  for (const x of [-3.25, -2.5, -1.75]) box(M.ochre, x, 1.97, -5.62, 0.16, 0.12, 0.04);
  box(M.dark, -2.5, 1.85, -5.61, 0.34, 0.12, 0.04);
  box(M.display, -2.5, 1.85, -5.585, 0.27, 0.07, 0.012);
  box(M.metal, -2.5, 1.404, -5.48, 2.24, 0.008, 0.52);
  for (let x = -3.55; x <= -1.45; x += 0.14) box(M.dark, x, 1.4085, -5.48, 0.02, 0.001, 0.46);
  for (const x of [-3, -2]) {
    cylinder(M.metal, x, 1.85, -5.62, 0.13, 0.16);
    box(M.dark, x, 1.74, -5.51, 0.26, 0.06, 0.18);
    cylinder(M.metal, x, 1.69, -5.47, 0.065, 0.07);
  }
  cylinder(M.metal, -1.24, 1.7, -5.7, 0.035, 0.36, -0.22);
  cylinder(M.dark, -1.2, 1.52, -5.7, 0.04, 0.04);
  cylinder(M.dark, 0.0, 1.7, -6.05, 0.62, 0.65);
  cylinder(M.metal, 0.0, 2.09, -6.05, 0.68, 0.12);
  cylinder(M.glass, 0.0, 2.3, -6.05, 0.48, 0.36);
  solid(0, -6.05, 0.68, 0.68, 2.49);
  for (const y of [2.18, 2.27, 2.36]) for (const [x, z] of [[-0.1, -0.08], [0.03, -0.1], [0.1, 0.04], [-0.05, 0.08]]) {
    sphere(M.darkWood, x, y, -6.05 + z, 0.09, 0.065, 0.065);
  }
  box(M.display, 0, 1.8, -5.73, 0.28, 0.12, 0.015);
  cylinder(M.metal, -0.82, 1.54, -5.78, 0.22, 0.25);
  part(CUP_HANDLE, M.metal, -0.69, 1.54, -5.78, 1, 1, 1);
  for (const [x, color] of [[1.4, M.teal], [2, M.ochre], [2.6, M.teal]]) {
    cylinder(color, x, 1.57, -6.12, 0.42, 0.36);
    cylinder(M.metal, x, 1.78, -6.12, 0.44, 0.06);
  }
  const cupGeometry = new THREE.CylinderGeometry(0.12, 0.1, 0.2, 16, 1, true);
  const cupMaterial = new THREE.MeshStandardMaterial({ color: 0xf4eee0, roughness: 0.7, side: THREE.DoubleSide });
  for (const x of [-3, -2]) {
    const cup = new THREE.Mesh(cupGeometry, cupMaterial); cup.position.set(x, 1.5, -5.47); group.add(cup);
    cylinder(M.white, x, 1.4, -5.47, 0.2, 0.02);
    part(CUP_RIM, M.white, x, 1.6, -5.47, 1, 1, 1);
    part(CUP_HANDLE, M.white, x + 0.15, 1.5, -5.47, 1, 1, 1);
  }
  box(M.darkWood, 4.5, 0.66, -2.7, 3.8, 1.32, 1.8); solid(4.5, -2.7, 3.9, 1.9, 2.34);
  box(M.metal, 4.5, 1.37, -2.7, 3.9, 0.08, 1.9);
  box(M.glass, 4.5, 1.87, -2.7, 3.7, 0.9, 1.7);
  for (const x of [2.66, 6.34]) for (const z of [-3.54, -1.86]) box(M.metal, x, 1.87, z, 0.04, 0.9, 0.04);
  for (const z of [-3.54, -1.86]) box(M.metal, 4.5, 2.31, z, 3.7, 0.04, 0.04);
  for (const x of [2.66, 6.34]) box(M.metal, x, 2.31, -2.7, 0.04, 0.04, 1.7);
  for (const x of [3.1, 4.0, 4.9, 5.8]) {
    box(M.white, x, 1.47, -2.7, 0.62, 0.04, 1.2);
    // Curved croissant, scored loaf and layered berry pastry are separate models.
    for (const [dx, dz] of [[-0.15, 0.04], [0, -0.015], [0.15, 0.04]]) {
      sphere(M.pastry, x + dx, 1.57, -3.05 + dz, 0.2, 0.17, 0.22);
    }
    box(M.crust, x, 1.565, -2.65, 0.42, 0.15, 0.25);
    for (const dx of [-0.1, 0, 0.1]) box(M.pastry, x + dx, 1.646, -2.65, 0.025, 0.012, 0.19, 0.25);
    box(M.pastry, x, 1.55, -2.25, 0.4, 0.12, 0.25);
    box(M.white, x, 1.615, -2.25, 0.37, 0.025, 0.22);
    sphere(M.berry, x, 1.665, -2.25, 0.10, 0.08, 0.10);
  }
  label('TODAY / 今日烘焙', 'BAKERY  ·  LOCAL FAVORITES', 4.5, 0.72, -1.75, 2.9, 0.45);

  // Two window tables and a shared bench provide seating without blocking the side exit.
  for (const z of [-3.1, 0.0]) {
    cylinder(M.metal, -5.7, 0.36, z, 0.09, 0.7);
    cylinder(M.dark, -5.7, 0.04, z, 0.65, 0.08);
    box(M.wood, -5.7, 0.75, z, 2.4, 0.12, 1.2); solid(-5.7, z, 2.4, 1.2, 0.925);
    for (const dz of [-1.0, 1.0]) {
      box(M.teal, -5.7, 0.48, z + dz, 0.75, 0.12, 0.7); solid(-5.7, z + dz, 0.8, 0.75, 0.6);
      for (const dx of [-0.3, 0.3]) for (const ddz of [-0.25, 0.25]) box(M.dark, -5.7 + dx, 0.24, z + dz + ddz, 0.06, 0.48, 0.06);
    }
    cylinder(M.white, -5.4, 0.86, z, 0.23, 0.13);
  }
  box(M.wood, 6.6, 0.44, 2.3, 1.3, 0.14, 4.7); solid(6.6, 2.3, 1.35, 4.7, 1.15);
  box(M.teal, 7.18, 0.8, 2.3, 0.12, 0.7, 4.7);
  for (const z of [0.6, 2.3, 4]) box(M.white, 6.6, 0.54, z, 0.75, 0.12, 1.2);
  for (const z of [0.7, 3.8]) box(M.dark, 6.6, 0.2, z, 1.1, 0.4, 0.1);
  for (const [x, z] of [[-7.1, -6.9], [7.0, -6.9], [7.0, 6.6]]) {
    cylinder(M.white, x, 0.35, z, 0.9, 0.7); solid(x, z, 1.0, 1.0, 2.2);
    cylinder(M.darkWood, x, 1.05, z, 0.12, 0.8);
    for (const [dx, dz] of [[0, 0], [-0.32, 0.18], [0.28, -0.18]]) sphere(M.foliage, x + dx, 1.68, z + dz, 0.72, 0.95, 0.72);
  }
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.44, 32).rotateX(-Math.PI / 2), M.light);
  marker.name = 'Cove coffee interaction marker'; marker.position.set(-2.5, 0.015, -4.3); group.add(marker);
  for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
    mesh.name = 'COVE cafe architectural detail';
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  }
  const light = new THREE.PointLight(0xffdeb0, 75, 22, 2); light.position.set(0, 4.5, 0); group.add(light);
  const layerColliders = structure.map(({ x, z, w, d, minY, maxY }) => ({
    minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, minY, maxY,
    cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind: 'building',
  }));
  for (const { x, z, w, d, minY, maxY } of [
    { x: 0, z: 8.21, w: 15.4, d: 0.08, minY: 4.65, maxY: 5.3 },
    { x: 0, z: 8.7, w: 7, d: 0.95, minY: 3.9125, maxY: 3.9475 },
    { x: -2.5, z: -5.48, w: 2.24, d: 0.52, minY: 1.4, maxY: 1.409 },
    { x: 0, z: -7.895, w: 12.4, d: 0.51, minY: 2.9, maxY: 3.28 },
    { x: 0, z: -7.94, w: 10.8, d: 0.02, minY: 3.6, maxY: 4.4 },
    ...[[-7.1, -6.9], [7, -6.9], [7, 6.6]].map(([x, z]) => ({ x: x - 0.02, z, w: 1.32, d: 1.08, minY: 0.7, maxY: 2.2 })),
  ]) layerColliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
    minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind: 'building' });
  for (const z of [-5, 0, 5]) for (const x of [-5.5, 0, 5.5]) layerColliders.push({
    minX: x - 0.3, maxX: x + 0.3, minZ: z - 0.3, maxZ: z + 0.3, minY: 4.65, maxY: 5.3,
    cameraMinY: 4.65, cameraMaxY: 5.3, flightMaxY: 5.3, kind: 'building',
  });
  return { group, colliders, layerColliders, width: 17, depth: 18.8, height: 6.32,
    shelters: structure.slice(0, 2).map(({ x, z, w, d, minY, maxY }) => ({ x, z, w, d, y: (minY + maxY) / 2, h: maxY - minY })),
    entrances: [{ axis: 'z', side: 1, offset: 8.05, width: 4.5 }, { axis: 'x', side: -1, offset: 8.2, width: 3.4, lateralOffset: 3 }] };
}

export function nearCoveCoffee(position) {
  const x = COVE_CAFE.x - position.x, z = COVE_CAFE.z - position.z;
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.7 && Math.hypot(x + 2.5, z + 4.3) < 1.2;
}

export function createCoveActivity() {
  const group = new THREE.Group(); group.name = 'COVE espresso demonstration';
  group.position.set(COVE_CAFE.x, 0, COVE_CAFE.z); group.rotation.y = Math.PI;
  const coffeeGeometry = new THREE.CircleGeometry(0.094, 20).rotateX(-Math.PI / 2);
  const streamGeometry = new THREE.CylinderGeometry(0.025, 0.025, 0.16, 10);
  const cups = [], streams = [];
  for (const x of [-3, -2]) {
    const coffee = new THREE.Mesh(coffeeGeometry, M.coffee); coffee.name = 'Cove coffee level'; coffee.position.set(x, 1.405, -5.47); group.add(coffee); cups.push(coffee);
    const stream = new THREE.Mesh(streamGeometry, M.coffee); stream.name = 'Cove espresso stream'; stream.position.set(x, 1.63, -5.47); stream.visible = false; group.add(stream); streams.push(stream);
  }
  let elapsed = 0, brewing = false; group.visible = false;
  return {
    group,
    hint(position) { return nearCoveCoffee(position) ? '咖啡冲煮示意 · 按 E 或点击互动' : ''; },
    interact() {
      if (brewing) return { message: '咖啡冲煮演示进行中' };
      elapsed = 0; brewing = true; for (const stream of streams) stream.visible = true;
      for (const cup of cups) cup.position.y = 1.405;
      return { message: '咖啡冲煮演示开始' };
    },
    update(delta, visible) {
      group.visible = visible;
      if (!visible || !brewing) return;
      elapsed = Math.min(elapsed + delta, 4);
      for (const cup of cups) cup.position.y = 1.405 + 0.15 * elapsed / 4;
      if (elapsed === 4) { brewing = false; for (const stream of streams) stream.visible = false; }
    },
  };
}
