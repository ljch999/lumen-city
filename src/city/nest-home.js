import * as THREE from 'three';
import { PLAYER_RADIUS } from './navigation.js';
import { PLAYER_EYE_HEIGHT, PLAYER_WALK_HEAD_ABOVE_EYE } from './flight-train-collision.js';

export const NEST_HOME = { x: -598.5, z: -877.5, entranceX: -598.5, entranceZ: -874.5, level: 3.2 };
export const NEST_NAVIGATION_AREA = { minX: NEST_HOME.x - 2.5, maxX: NEST_HOME.x + 2.5,
  minZ: NEST_HOME.z + 1.5, maxZ: NEST_HOME.z + 18 };
export const NEST_NAVIGATION_ROUTES = [[{ x: NEST_HOME.x, z: NEST_HOME.z + 17, height: 0 },
  { x: NEST_HOME.entranceX, z: NEST_HOME.entranceZ, height: 0 }]];

const LEFT = -4, RIGHT = 4, BACK = -12, FRONT = 0;
const STAIR_LEFT = 2.2, STAIR_FRONT = -1, STAIR_BACK = -10, STEP = 0.16, RUN = 0.45;
const ROOF_BOTTOM = 6.92, ROOF_TOP = 7.1, FLOOR_BOTTOM = 3.02;
const FLOOR_PANELS = [[LEFT, STAIR_LEFT, BACK, FRONT], [STAIR_LEFT, RIGHT, BACK, STAIR_BACK],
  [STAIR_LEFT, RIGHT, STAIR_FRONT, FRONT]];
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
const LEAF = new THREE.SphereGeometry(0.5, 12, 8);
const HOB_RING = new THREE.TorusGeometry(0.14, 0.008, 6, 24);
const M = {
  wall: new THREE.MeshStandardMaterial({ color: 0xe3e3d8, roughness: 0.86 }),
  stone: new THREE.MeshStandardMaterial({ color: 0xb9c3bb, roughness: 0.84 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xb69270, roughness: 0.84 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x8e6c51, roughness: 0.8 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x293c3d, metalness: 0.25, roughness: 0.58 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x9eaead, metalness: 0.55, roughness: 0.42 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xb3d9d3, transparent: true, opacity: 0.3, depthWrite: false, roughness: 0.2, side: THREE.DoubleSide }),
  fabric: new THREE.MeshStandardMaterial({ color: 0x829c8f, roughness: 0.98 }),
  linen: new THREE.MeshStandardMaterial({ color: 0xe7e4d8, roughness: 0.96 }),
  tile: new THREE.MeshStandardMaterial({ color: 0xc9d1c7, roughness: 0.88 }),
  green: new THREE.MeshStandardMaterial({ color: 0x60836a, roughness: 0.94 }),
  solar: new THREE.MeshStandardMaterial({ color: 0x344f57, metalness: 0.35, roughness: 0.48 }),
  grout: new THREE.MeshStandardMaterial({ color: 0x9caea5, roughness: 0.9 }),
  screen: new THREE.MeshStandardMaterial({ color: 0x203c40, emissive: 0x0d2527, emissiveIntensity: 0.3, roughness: 0.45 }),
  screenInk: new THREE.MeshStandardMaterial({ color: 0xa8d9cd, emissive: 0x398d7b, emissiveIntensity: 0.35 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x537f5e, roughness: 0.9 }),
};

function worldVolume([x1, x2, z1, z2], minY, maxY) {
  return { minX: NEST_HOME.x + x1, maxX: NEST_HOME.x + x2,
    minZ: NEST_HOME.z + z1, maxZ: NEST_HOME.z + z2, minY, maxY };
}
export const NEST_FLOORS = FLOOR_PANELS.map((panel) => worldVolume(panel, FLOOR_BOTTOM, NEST_HOME.level));
export const NEST_ROOF = worldVolume([-4.05, 4.05, -12.05, 0.05], ROOF_BOTTOM, ROOF_TOP);
export const NEST_CANOPY = worldVolume([-2.2, 2.2, 0, 1.24], 2.93, 3.07);

export function nestArea(x, z) {
  return x >= LEFT - PLAYER_RADIUS && x <= RIGHT + PLAYER_RADIUS && z >= BACK - PLAYER_RADIUS && z <= 1.24 + PLAYER_RADIUS;
}

export function nestSurface(x, z, referenceFeet) {
  if (x < LEFT || x > RIGHT || z < BACK || z > FRONT) return referenceFeet + 0.2 < NEST_HOME.level ? 0 : null;
  if (referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= ROOF_BOTTOM) return null;
  const inStair = x >= STAIR_LEFT && z < STAIR_FRONT && z > STAIR_BACK;
  const heights = [0];
  if (!inStair) heights.push(NEST_HOME.level);
  else heights.push(Math.min(20, Math.floor((STAIR_FRONT - z) / RUN) + 1) * STEP);
  const reachable = heights.filter((height) => height <= referenceFeet + 0.2 + 1e-6);
  return reachable.length ? Math.max(...reachable) : null;
}

function homeBuilder() {
  const group = new THREE.Group(), colliders = [], layerColliders = [];
  group.name = 'Nest smart home';
  function box(material, name, x, y, z, width, height, depth) {
    const mesh = new THREE.Mesh(BOX, material); mesh.name = name;
    mesh.position.set(x, y, z); mesh.scale.set(width, height, depth);
    mesh.receiveShadow = true; mesh.castShadow = !material.transparent; group.add(mesh); return mesh;
  }
  function cylinder(material, name, x, y, z, diameter, height) {
    const mesh = new THREE.Mesh(CYLINDER, material); mesh.name = name;
    mesh.position.set(x, y, z); mesh.scale.set(diameter, height, diameter);
    mesh.receiveShadow = true; mesh.castShadow = true; group.add(mesh); return mesh;
  }
  function solid(x, z, width, depth, height) {
    colliders.push({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2,
      kind: 'building', cameraMaxY: height, flightMaxY: height, walkMaxY: height });
  }
  function layer(x1, x2, z1, z2, minY, maxY, kind = 'building') {
    layerColliders.push({ minX: x1, maxX: x2, minZ: z1, maxZ: z2, minY, maxY,
      cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind });
  }
  return { group, colliders, layerColliders, box, cylinder, solid, layer };
}

function buildShell(b) {
  const { box, solid, layer } = b;
  box(M.floor, 'Nest ground floor', 0, -0.04, -6, 7.8, 0.08, 11.8);
  for (const x of [-3, -2, -1, 0, 1, 2, 3]) box(M.wood, 'Nest floorboard seam', x, 0.004, -6, 0.012, 0.006, 11.7);
  for (let column = 0; column < 8; column += 1) {
    for (let row = 0; row < 3; row += 1) {
      const z = -10.5 + row * 3.6 + (column % 2) * 1.2;
      box(M.wood, 'Nest ground floorboard end', -3.5 + column, 0.004, z, 0.97, 0.006, 0.012);
      box(M.wood, 'Nest upper floorboard end', -3.625 + column * 0.75, 3.204, z, 0.72, 0.006, 0.012);
    }
  }
  for (const x of [-3.25, -2.5, -1.75, -1, -0.25, 0.5, 1.25, 2])
    box(M.wood, 'Nest upper floorboard seam', x, 3.204, -6, 0.012, 0.006, 11.7);
  for (const side of [-1, 1]) {
    const wallX = side < 0 ? -3.9 : 3.95, wallWidth = side < 0 ? 0.2 : 0.1;
    box(M.wall, 'Nest side wall', wallX, 3.5, -6, wallWidth, 7, 12);
    if (side < 0) solid(wallX, -6, wallWidth, 12, 7);
    else solid(3.8975, -6, 0.205, 12, 7);
    box(M.stone, 'Nest facade pier', side * 3.83, 3.5, 0.03, 0.25, 7, 0.25);
    box(M.glass, 'Nest ground window', side * 2.55, 1.55, 0, 2.75, 2.9, 0.08);
    box(M.dark, 'Nest window sill', side * 2.55, 0.16, 0.02, 2.75, 0.3, 0.18); solid(side * 2.55, 0, 2.75, 0.18, 3.2);
    for (const x of [1.18, 2.55, 3.9]) box(M.dark, 'Nest window frame', side * x, 1.56, 0.05, 0.08, 3.1, 0.15);
    box(M.glass, 'Nest open door leaf', side * 1.12, 1.45, 0.18, 0.12, 2.8, 0.7);
    box(M.metal, 'Nest door pull', side * 1.08, 1.1, 0.4, 0.06, 0.38, 0.06);
    box(M.glass, 'Nest upper window', side * 2, 5, 0.03, 3.9, 3.2, 0.08);
    for (const x of [0.05, 2, 3.9]) box(M.dark, 'Nest upper window frame', side * x, 5, 0.09, 0.07, 3.3, 0.14);
  }
  box(M.wall, 'Nest rear wall', 0, 3.5, -11.9, 8, 7, 0.2); solid(0, -11.9, 8, 0.2, 7);
  box(M.wood, 'Nest living room picture frame', 0, 1.9, -11.77, 2.5, 1.45, 0.07);
  box(M.linen, 'Nest living room picture', 0, 1.9, -11.72, 2.34, 1.29, 0.035);
  box(M.green, 'Nest picture landscape', 0, 1.61, -11.69, 2.1, 0.32, 0.025);
  box(M.stone, 'Nest picture hillside', -0.46, 1.84, -11.67, 1.05, 0.28, 0.025);
  box(M.solar, 'Nest picture skyline', 0.45, 2.05, -11.67, 0.75, 0.14, 0.025);
  box(M.wood, 'Nest bedroom picture frame', -1.5, 5.1, -11.77, 2.0, 1.24, 0.07);
  box(M.linen, 'Nest bedroom picture', -1.5, 5.1, -11.72, 1.86, 1.1, 0.035);
  box(M.green, 'Nest bedroom picture land', -1.5, 4.85, -11.69, 1.68, 0.26, 0.025);
  box(M.solar, 'Nest bedroom picture horizon', -1.5, 5.13, -11.69, 1.68, 0.05, 0.025);
  box(M.dark, 'Nest entrance header', 0, 3.08, 0.02, 8, 0.24, 0.24);
  box(M.dark, 'Nest upper facade sill', 0, 3.35, 0.1, 8.1, 0.18, 0.28);
  layer(LEFT, RIGHT, -0.12, 0.12, 3.2, 7);
  box(M.wood, 'Nest entrance canopy', 0, 3, 0.62, 4.4, 0.14, 1.24);
  box(M.metal, 'Nest canopy edge', 0, 3.04, 1.24, 4.4, 0.09, 0.08);
  layer(-2.2, 2.2, 0, 1.24, 2.93, 3.07);
  box(M.dark, 'Nest house number backing', -3.0, 2.55, 0.16, 0.65, 0.5, 0.06);
  for (const x of [-3.2, -2.98, -2.76]) box(M.metal, 'Nest house number stroke', x, 2.55, 0.2, 0.06, 0.28, 0.025);
  for (const panel of FLOOR_PANELS) {
    const [x1, x2, z1, z2] = panel;
    box(M.floor, 'Nest upper floor', (x1 + x2) / 2, (FLOOR_BOTTOM + NEST_HOME.level) / 2, (z1 + z2) / 2,
      x2 - x1, NEST_HOME.level - FLOOR_BOTTOM, z2 - z1);
    layer(x1, x2, z1, z2, FLOOR_BOTTOM, NEST_HOME.level);
  }
  box(M.dark, 'Nest roof', 0, (ROOF_BOTTOM + ROOF_TOP) / 2, -6, 8.1, ROOF_TOP - ROOF_BOTTOM, 12.1);
  layer(LEFT, RIGHT, BACK, FRONT, ROOF_BOTTOM, ROOF_TOP);
  for (const x of [-2.7, -1.35, 0, 1.35, 2.7]) {
    box(M.solar, 'Nest roof solar panel', x, 7.16, -6, 1.18, 0.12, 6.4);
    for (const z of [-8, -6, -4]) box(M.metal, 'Nest solar cell divider', x, 7.226, z, 1.12, 0.012, 0.025);
  }
}

function buildStairs(b) {
  const { box, layer } = b;
  const handrail = box(M.wood, 'Nest wall stair handrail', 3.85, 2.6, -5.5, 0.11, 0.08, Math.hypot(9, 3.2));
  handrail.rotation.x = Math.atan(STEP / RUN);
  for (let i = 0; i < 20; i += 1) {
    const top = (i + 1) * STEP, z = STAIR_FRONT - (i + 0.5) * RUN;
    box(M.wood, 'Nest stair tread', 3.05, top / 2, z, 1.7, top, RUN);
    box(M.metal, 'Nest stair nosing', 3.05, top + 0.005, z + RUN / 2 - 0.03, 1.55, 0.01, 0.035);
    layer(STAIR_LEFT, RIGHT, z - RUN / 2, z + RUN / 2, 0, top, 'stair-step');
    const railHeight = 1 + (STAIR_FRONT - z) * STEP / RUN;
    if (i % 5 === 2) box(M.metal, 'Nest stair handrail bracket', 3.94, railHeight, z, 0.14, 0.06, 0.08);
  }
  box(M.glass, 'Nest upper stair glass guard', STAIR_LEFT, 3.75, -5.5, 0.07, 1.1, 9);
  box(M.wood, 'Nest upper stair handrail', STAIR_LEFT, 4.32, -5.5, 0.1, 0.06, 9);
  layer(STAIR_LEFT - 0.05, STAIR_LEFT + 0.05, STAIR_BACK, STAIR_FRONT, 3.2, 4.35);
  box(M.glass, 'Nest front stair glass guard', 3.1, 3.75, STAIR_FRONT, 1.8, 1.1, 0.07);
  box(M.wood, 'Nest front stair handrail', 3.1, 4.32, STAIR_FRONT, 1.8, 0.06, 0.1);
  layer(STAIR_LEFT, RIGHT, STAIR_FRONT - 0.05, STAIR_FRONT + 0.05, 3.2, 4.35);
}

function buildFurniture(b) {
  const { group, box, cylinder, solid, layer } = b;
  box(M.fabric, 'Nest living room rug', -2.0, 0.01, -3.5, 3.45, 0.02, 3.2);
  box(M.fabric, 'Nest sofa seat', -3.02, 0.47, -3.5, 1.38, 0.56, 2.45);
  box(M.fabric, 'Nest sofa back', -3.6, 0.91, -3.5, 0.22, 0.92, 2.45);
  for (const z of [-4.45, -2.55]) box(M.fabric, 'Nest sofa arm', -3.02, 0.72, z, 1.38, 0.5, 0.2);
  for (const z of [-4, -3]) box(M.linen, 'Nest sofa cushion', -2.98, 0.79, z, 0.48, 0.25, 0.65);
  for (const x of [-3.5, -2.55]) for (const z of [-4.4, -2.6]) box(M.dark, 'Nest sofa foot', x, 0.095, z, 0.12, 0.19, 0.12);
  solid(-3.02, -3.5, 1.38, 2.45, 1.15);
  box(M.wood, 'Nest coffee table', -1.45, 0.48, -3.5, 0.95, 0.12, 1.1);
  for (const x of [-1.78, -1.12]) for (const z of [-3.9, -3.1]) box(M.dark, 'Nest coffee table leg', x, 0.23, z, 0.06, 0.46, 0.06);
  box(M.dark, 'Nest coffee table book cover', -1.5, 0.558, -3.58, 0.34, 0.035, 0.47);
  box(M.linen, 'Nest coffee table book pages', -1.5, 0.579, -3.58, 0.31, 0.018, 0.43);
  box(M.green, 'Nest coffee table book binding', -1.67, 0.577, -3.58, 0.03, 0.04, 0.47);
  solid(-1.45, -3.5, 0.95, 1.1, 0.55);
  box(M.wood, 'Nest television wall', 2.16, 1.35, -3.6, 0.08, 2.7, 2.2);
  solid(2.16, -3.6, 0.08, 2.2, 2.7);
  box(M.dark, 'Nest wall television', 2.08, 1.65, -3.6, 0.08, 1.0, 1.7);
  box(M.screen, 'Nest television display', 2.034, 1.65, -3.6, 0.012, 0.86, 1.56);
  box(M.screenInk, 'Nest television title', 2.026, 1.94, -3.75, 0.004, 0.035, 0.93);
  box(M.screenInk, 'Nest television time', 2.026, 1.77, -3.95, 0.004, 0.09, 0.48);
  for (const [z, height] of [[-3.55, 0.11], [-3.43, 0.2], [-3.31, 0.15], [-3.19, 0.3]])
    box(M.screenInk, 'Nest television energy chart', 2.026, 1.36 + height / 2, z, 0.004, height, 0.065);
  box(M.stone, 'Nest kitchen cabinets', -3.17, 0.38, -8.7, 1.3, 0.76, 4.35);
  const sinkX1 = -3.59, sinkX2 = -2.75, sinkZ1 = -7.93, sinkZ2 = -7.27;
  for (const [x1, x2, z1, z2] of [
    [-3.82, -2.52, -10.875, sinkZ1], [-3.82, -2.52, sinkZ2, -6.525],
    [-3.82, sinkX1, sinkZ1, sinkZ2], [sinkX2, -2.52, sinkZ1, sinkZ2],
  ]) box(M.stone, 'Nest cabinet sink surround', (x1 + x2) / 2, 0.87, (z1 + z2) / 2, x2 - x1, 0.22, z2 - z1);
  for (const [x1, x2, z1, z2] of [
    [-3.845, -2.495, -10.9, sinkZ1], [-3.845, -2.495, sinkZ2, -6.5],
    [-3.845, sinkX1, sinkZ1, sinkZ2], [sinkX2, -2.495, sinkZ1, sinkZ2],
  ]) box(M.tile, 'Nest kitchen counter', (x1 + x2) / 2, 1.01, (z1 + z2) / 2, x2 - x1, 0.08, z2 - z1);
  box(M.tile, 'Nest kitchen backsplash', -3.78, 1.4, -8.7, 0.025, 0.7, 4.35);
  for (const z of [-10.45, -10, -9.55, -9.1, -8.65, -8.2, -7.75, -7.3, -6.85])
    box(M.grout, 'Nest backsplash vertical joint', -3.765, 1.4, z, 0.005, 0.67, 0.012);
  box(M.grout, 'Nest backsplash horizontal joint', -3.765, 1.4, -8.7, 0.005, 0.012, 4.3);
  box(M.wall, 'Nest kitchen wall cabinets', -3.4, 2.2, -8.7, 0.85, 0.9, 4.4);
  for (const z of [-10.2, -9.2, -8.2, -7.2]) box(M.metal, 'Nest upper cabinet pull', -2.96, 2.0, z, 0.035, 0.05, 0.3);
  layer(-3.825, -2.975, -10.9, -6.5, 1.75, 2.65);
  for (const z of [-10.2, -9.2, -8.2, -7.2]) box(M.metal, 'Nest cabinet pull', -2.48, 0.63, z, 0.035, 0.06, 0.42);
  for (const z of [-10.7, -9.7, -8.7, -7.7, -6.7]) box(M.grout, 'Nest cabinet door seam', -2.512, 0.49, z, 0.01, 0.88, 0.015);
  box(M.dark, 'Nest kitchen toe kick', -2.508, 0.07, -8.7, 0.015, 0.13, 4.2);
  box(M.dark, 'Nest induction hob', -3.17, 1.06, -9.8, 1.05, 0.025, 0.8);
  for (const z of [-10, -9.6]) {
    const ring = new THREE.Mesh(HOB_RING, M.metal); ring.name = 'Nest induction ring';
    ring.position.set(-3.17, 1.078, z); ring.rotation.x = Math.PI / 2; group.add(ring);
  }
  box(M.metal, 'Nest sink basin bottom', -3.17, 0.785, -7.6, 0.84, 0.03, 0.66);
  for (const x of [sinkX1, sinkX2]) box(M.metal, 'Nest sink basin side', x, 0.925, -7.6, 0.025, 0.25, 0.66);
  for (const z of [sinkZ1, sinkZ2]) box(M.metal, 'Nest sink basin end', -3.17, 0.925, z, 0.84, 0.25, 0.025);
  cylinder(M.dark, 'Nest sink drain', -3.17, 0.803, -7.6, 0.13, 0.006);
  cylinder(M.metal, 'Nest faucet stem', -3.56, 1.25, -7.6, 0.07, 0.38);
  box(M.metal, 'Nest faucet spout', -3.4, 1.44, -7.6, 0.34, 0.06, 0.06);
  solid(-3.17, -8.7, 1.35, 4.4, 1.5);
  box(M.wood, 'Nest dining table', -1.15, 0.79, -8.45, 1.2, 0.12, 1.55);
  for (const z of [-8.9, -8.05]) {
    box(M.fabric, 'Nest dining placemat', -1.15, 0.856, z, 0.8, 0.012, 0.5);
    cylinder(M.linen, 'Nest dining plate', -1.15, 0.8745, z, 0.4, 0.025);
    cylinder(M.stone, 'Nest drinking cup', -0.84, 0.942, z + 0.14, 0.12, 0.16);
  }
  for (const x of [-1.6, -0.7]) for (const z of [-9, -7.9]) box(M.dark, 'Nest dining table leg', x, 0.39, z, 0.06, 0.75, 0.06);
  solid(-1.15, -8.45, 1.2, 1.55, 0.86);
  for (const z of [-9.75, -7.15]) {
    box(M.wood, 'Nest dining chair seat', -1.15, 0.46, z, 0.65, 0.1, 0.62);
    box(M.wood, 'Nest dining chair back', -1.15, 0.84, z + (z < -8 ? -0.25 : 0.25), 0.65, 0.75, 0.1);
    for (const x of [-1.38, -0.92]) for (const dz of [-0.22, 0.22]) box(M.dark, 'Nest dining chair leg', x, 0.205, z + dz, 0.06, 0.41, 0.06);
    solid(-1.15, z, 0.65, 0.62, 1.24);
  }
  box(M.wood, 'Nest bed base', -2.55, 3.44, -8.15, 2.25, 0.48, 2.8);
  box(M.linen, 'Nest bed mattress', -2.55, 3.78, -8.15, 2.2, 0.22, 2.75);
  box(M.fabric, 'Nest bed blanket', -2.55, 3.92, -7.62, 2.18, 0.08, 1.65);
  for (const x of [-3.05, -2.55, -2.05]) box(M.linen, 'Nest blanket stitch', x, 3.963, -7.62, 0.012, 0.006, 1.5);
  box(M.linen, 'Nest blanket folded edge', -2.55, 3.97, -8.41, 2.1, 0.05, 0.11);
  for (const x of [-3.08, -2.02]) box(M.linen, 'Nest bed pillow', x, 3.96, -9.07, 0.8, 0.16, 0.5);
  box(M.wood, 'Nest bed headboard', -2.55, 3.93, -9.58, 2.25, 1.1, 0.12);
  layer(-3.675, -1.425, -9.55, -6.75, 3.2, 4.05);
  layer(-3.675, -1.425, -9.64, -9.52, 3.38, 4.48);
  box(M.wood, 'Nest bedside table', -0.85, 3.52, -9.1, 0.65, 0.64, 0.7);
  cylinder(M.metal, 'Nest bedside lamp stem', -0.85, 4.0, -9.1, 0.08, 0.32);
  cylinder(M.linen, 'Nest bedside lamp shade', -0.85, 4.2, -9.1, 0.3, 0.2);
  layer(-1.175, -0.525, -9.45, -8.75, 3.2, 4.3);
  box(M.wood, 'Nest work desk', -1.08, 3.99, -4.9, 1.65, 0.12, 0.85);
  for (const x of [-1.75, -0.42]) for (const z of [-5.2, -4.6]) box(M.dark, 'Nest desk leg', x, 3.6, z, 0.06, 0.76, 0.06);
  box(M.dark, 'Nest desk monitor', -1.08, 4.42, -5.2, 1.0, 0.57, 0.08);
  box(M.solar, 'Nest desk monitor screen', -1.08, 4.42, -5.145, 0.89, 0.45, 0.02);
  box(M.screen, 'Nest workstation interface', -1.08, 4.42, -5.132, 0.86, 0.42, 0.006);
  box(M.screenInk, 'Nest workstation title', -1.1, 4.56, -5.128, 0.66, 0.02, 0.003);
  for (const [x, height] of [[-1.27, 0.09], [-1.16, 0.15], [-1.05, 0.12], [-0.94, 0.2], [-0.83, 0.17]])
    box(M.screenInk, 'Nest workstation graph', x, 4.25 + height / 2, -5.128, 0.055, height, 0.003);
  box(M.metal, 'Nest desk monitor stand', -1.08, 4.15, -5.13, 0.12, 0.28, 0.12);
  box(M.dark, 'Nest desk keyboard', -1.08, 4.07, -4.8, 0.75, 0.04, 0.22);
  cylinder(M.linen, 'Nest desk mug', -1.7, 4.13, -4.85, 0.16, 0.16);
  layer(-1.905, -0.255, -5.325, -4.475, 3.2, 4.75);
  box(M.wood, 'Nest study chair seat', -1.08, 3.67, -3.95, 0.65, 0.1, 0.65);
  box(M.fabric, 'Nest study chair back', -1.08, 4.05, -3.65, 0.65, 0.7, 0.1);
  for (const x of [-1.31, -0.85]) for (const z of [-4.18, -3.72]) box(M.dark, 'Nest study chair leg', x, 3.41, z, 0.06, 0.42, 0.06);
  layer(-1.405, -0.755, -4.275, -3.625, 3.2, 4.4);
  box(M.wall, 'Nest wardrobe', -3.3, 4.36, -4.8, 1.0, 2.3, 2.1);
  box(M.grout, 'Nest wardrobe door seam', -2.797, 4.36, -4.8, 0.006, 2.18, 0.018);
  box(M.stone, 'Nest wardrobe plinth', -2.793, 3.28, -4.8, 0.01, 0.12, 1.98);
  for (const z of [-5.35, -4.25]) box(M.metal, 'Nest wardrobe handle', -2.78, 4.4, z, 0.04, 0.4, 0.04);
  layer(-3.8, -2.8, -5.85, -3.75, 3.2, 5.51);
  cylinder(M.stone, 'Nest planter', -3.15, 3.47, -1.1, 0.58, 0.5);
  cylinder(M.dark, 'Nest planter soil', -3.15, 3.728, -1.1, 0.49, 0.018);
  cylinder(M.wood, 'Nest plant stem', -3.15, 3.99, -1.1, 0.035, 0.52);
  for (let index = 0; index < 9; index += 1) {
    const angle = index * Math.PI * 2 / 5, height = 3.86 + Math.floor(index / 3) * 0.14;
    const leaf = new THREE.Mesh(LEAF, M.leaf); leaf.name = 'Nest plant leaf';
    leaf.position.set(-3.15 + Math.cos(angle) * 0.12, height, -1.1 + Math.sin(angle) * 0.12);
    leaf.scale.set(0.25, 0.08, 0.1); leaf.rotation.y = -angle; leaf.rotation.z = 0.22; group.add(leaf);
  }
  layer(-3.45, -2.85, -1.4, -0.8, 3.2, 4.27);
}

export function createNestHome() {
  const builder = homeBuilder();
  buildShell(builder);
  buildStairs(builder);
  buildFurniture(builder);
  return { group: builder.group, colliders: builder.colliders, layerColliders: builder.layerColliders };
}

export function nearNestSwitch(position) {
  const x = position.x - NEST_HOME.x, z = position.z - NEST_HOME.z;
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.7 && x > -3.5 && x < -2.0 && z > -1.9 && z < -0.35;
}

export function createNestActivity() {
  const group = new THREE.Group(); group.name = 'Nest home lighting';
  group.position.set(NEST_HOME.x, 0, NEST_HOME.z);
  const lampMaterial = new THREE.MeshStandardMaterial({ color: 0xffe4bd, emissive: 0xffcf8a, emissiveIntensity: 0.8 });
  for (const [x, y, z] of [[-1.4, 2.95, -3.7], [-1.4, 2.95, -8.4], [-0.8, 6.84, -4.8], [-1, 6.84, -8.5]]) {
    const lamp = new THREE.Mesh(BOX, lampMaterial); lamp.name = 'Nest ceiling light';
    lamp.position.set(x, y, z); lamp.scale.set(1.3, 0.035, 0.12); group.add(lamp);
  }
  const ground = [], upper = [];
  for (const z of [-3.2, -8.8]) {
    const downstairs = new THREE.PointLight(0xffddb0, 14, 4.5, 2); downstairs.name = 'Nest ground lighting';
    downstairs.position.set(0.5, 2.25, z); group.add(downstairs); ground.push(downstairs);
    const upstairs = new THREE.PointLight(0xffddb0, 12, 4.5, 2); upstairs.name = 'Nest upper lighting';
    upstairs.position.set(0.5, 6.15, z); group.add(upstairs); upper.push(upstairs);
  }
  const panel = new THREE.Mesh(BOX, M.dark); panel.name = 'Nest light switch';
  panel.position.set(-3.77, 1.45, -1.1); panel.scale.set(0.06, 0.45, 0.58); group.add(panel);
  const indicatorMaterial = new THREE.MeshStandardMaterial({ color: 0xbce9d9, emissive: 0x85e4cd, emissiveIntensity: 0.8 });
  const indicator = new THREE.Mesh(BOX, indicatorMaterial); indicator.name = 'Nest switch indicator';
  indicator.position.set(-3.73, 1.45, -1.1); indicator.scale.set(0.025, 0.21, 0.36); group.add(indicator);
  const modes = [
    { label: '住宅照明：暖光', color: 0xffddb0, ground: 14, upper: 12, glow: 0.55 },
    { label: '住宅照明：柔光', color: 0xc7e8db, ground: 6, upper: 5, glow: 0.25 },
    { label: '住宅照明：关闭', color: 0xffddb0, ground: 0, upper: 0, glow: 0 },
  ];
  let selected = 0; group.visible = false;
  function show() {
    const mode = modes[selected];
    for (const light of ground) { light.color.setHex(mode.color); light.intensity = mode.ground; }
    for (const light of upper) { light.color.setHex(mode.color); light.intensity = mode.upper; }
    lampMaterial.emissiveIntensity = mode.glow;
    indicatorMaterial.emissiveIntensity = selected === 2 ? 0.12 : 0.8;
  }
  show();
  return {
    group,
    hint(position) { return nearNestSwitch(position) ? '住宅照明 · 按 E 切换暖光 / 柔光 / 关闭' : ''; },
    interact() { selected = (selected + 1) % modes.length; show(); return { message: modes[selected].label }; },
    update(_delta, visible) { group.visible = visible; },
  };
}
