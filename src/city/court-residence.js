import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT, PLAYER_WALK_HEAD_ABOVE_EYE } from './flight-train-collision.js';

export const COURT_RESIDENCE = { x: 382.5, z: 607.5, entranceX: 382.5, entranceZ: 597.25 };
export const COURT_NAVIGATION_AREAS = [
  { minX: 381.5, maxX: 397.5, minZ: 590.5, maxZ: 598.5 },
  { minX: 393.5, maxX: 397.5, minZ: 549, maxZ: 591.5 },
];
export const COURT_NAVIGATION_ROUTES = [
  [{ x: 382.5, z: 591.5, height: 0 }, { x: COURT_RESIDENCE.entranceX, z: COURT_RESIDENCE.entranceZ, height: 0 }],
  [{ x: 382.5, z: 591.5, height: 0 }, { x: 394.5, z: 591.5, height: 0 }, { x: 396.5, z: 591.5, height: 0 },
    { x: 396.5, z: 585, height: 0 }, { x: 396.5, z: 579, height: 0 }, { x: 394.5, z: 579, height: 0 },
    { x: 394.5, z: 551.5, height: 0 }, { x: 393.2, z: 551.5, height: 0 }, { x: 393.2, z: 549.5, height: 0 },
    { x: 382.5, z: 549.5, height: 0 }, { x: 382.5, z: 552.25, height: 0 }],
];

const UPPER = 3.2, RISE = 0.16, TREAD = 0.8, CEILING = 7.2;
const floorParts = [
  { x: 2.6, z: 0, w: 13.2, d: 18.4, minY: 3.02, maxY: UPPER },
  { x: -6.6, z: -7.1, w: 5.2, d: 4.2, minY: 3.02, maxY: UPPER },
  { x: -6.6, z: 7.1, w: 5.2, d: 4.2, minY: 3.02, maxY: UPPER },
];
const podiumRoof = { x: 0, z: 0, w: 19, d: 18.8, minY: CEILING, maxY: 7.45 };
const entryCanopy = { x: 0, z: 9.7, w: 7.6, d: 1.4, minY: 3.05, maxY: 3.25 };
const tower = { x: 1, z: -1, w: 14.4, d: 13.55, minY: 7.45, maxY: 23.8 };
const crown = { x: 1, z: -1, w: 14.6, d: 13.6, minY: 23.8, maxY: 24.2 };
const rearColumns = [-6.4, 8.4].map((x) => ({ x, z: -7.7, w: 0.35, d: 0.35, minY: 7.45, maxY: 23.55 }));
const balconyParts = Array.from({ length: 5 }, (_, floor) => {
  const y = 7.6 + floor * 3.05;
  return [
    { x: 1, z: 6.55, w: 12.2, d: 2.15, minY: y - 0.12, maxY: y + 0.12 },
    { x: 1, z: 7.55, w: 12.2, d: 0.14, minY: y + 0.12, maxY: y + 1.23 },
    { x: -5.05, z: 6.55, w: 0.12, d: 2.0, minY: y + 0.12, maxY: y + 1.23 },
    { x: 7.05, z: 6.55, w: 0.12, d: 2.0, minY: y + 0.12, maxY: y + 1.23 },
    ...[-3.65, 5.65].map((x) => ({ x, z: 7.13, w: 1.3, d: 0.6, minY: y + 0.13, maxY: y + 0.82 })),
  ];
}).flat();
const rooftopPlanters = [
  { x: -3.8, z: -4.4, w: 2.5, d: 1.4, minY: 24.08, maxY: 24.85 },
  { x: 5.8, z: -4.4, w: 2.5, d: 1.4, minY: 24.08, maxY: 24.85 },
];
const toWorld = ({ x, z, w, d, minY, maxY }) => ({ minX: COURT_RESIDENCE.x - x - w / 2, maxX: COURT_RESIDENCE.x - x + w / 2,
  minZ: COURT_RESIDENCE.z - z - d / 2, maxZ: COURT_RESIDENCE.z - z + d / 2, minY, maxY });
export const COURT_SLABS = [...floorParts, podiumRoof, entryCanopy, crown].map(toWorld);
export const COURT_TOWER = [tower, ...rearColumns, ...balconyParts, ...rooftopPlanters].map(toWorld);

export function courtSurface(x, z, referenceFeet) {
  if (Math.abs(x) > 9.2 || Math.abs(z) > 9.2) return 0;
  if (referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= CEILING) return null;
  const heights = [0], stairwell = x >= -9.2 && x <= -4 && z >= -5 && z <= 5;
  if (!stairwell) heights.push(UPPER);
  else if (z <= -3) heights.push(1.6);
  else if (x < -6.6) heights.push(Math.min(10, Math.floor((5 - z) / TREAD) + 1) * RISE);
  else heights.push(1.6 + Math.min(10, Math.floor((z + 3) / TREAD) + 1) * RISE);
  const reachable = heights.filter((height) => height <= referenceFeet + 0.2 + 1e-6);
  return reachable.length ? Math.max(...reachable) : null;
}

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 24);
const BALL = new THREE.SphereGeometry(0.5, 12, 8);
const M = {
  stone: new THREE.MeshStandardMaterial({ color: 0xd0c9bc, roughness: 0.87 }),
  plaster: new THREE.MeshStandardMaterial({ color: 0xe3ded0, roughness: 0.9 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xc8c3b5, roughness: 0.92 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x344441, metalness: 0.36, roughness: 0.54 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x9cb1a9, metalness: 0.6, roughness: 0.38 }),
  wood: new THREE.MeshStandardMaterial({ color: 0xa77d59, roughness: 0.8 }),
  brick: new THREE.MeshStandardMaterial({ color: 0xad7961, roughness: 0.9 }),
  foliage: new THREE.MeshStandardMaterial({ color: 0x598568, roughness: 1 }),
  linen: new THREE.MeshStandardMaterial({ color: 0xe0d3b8, roughness: 0.95 }),
  teal: new THREE.MeshStandardMaterial({ color: 0x5a8980, roughness: 0.7 }),
  towerGlass: new THREE.MeshStandardMaterial({ color: 0x587878, metalness: 0.35, roughness: 0.38, emissive: 0x50665a, emissiveIntensity: 0.04 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xc6e5dc, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide, roughness: 0.18 }),
  light: new THREE.MeshStandardMaterial({ color: 0xf6eed5, emissive: 0xd4b785, emissiveIntensity: 0.5 }),
  water: new THREE.MeshStandardMaterial({ color: 0x75c8c4, transparent: true, opacity: 0.86, depthWrite: false, roughness: 0.28 }),
  solar: new THREE.MeshStandardMaterial({ color: 0x2f5867, metalness: 0.4, roughness: 0.32 }),
};

function sign(title, detail, width, height) {
  const canvas = document.createElement('canvas'); canvas.height = 160; canvas.width = Math.ceil(160 * width / height);
  const context = canvas.getContext('2d'); if (!context) throw new Error(`邻里公寓无法创建标识：${title}`);
  context.fillStyle = '#354b46'; context.fillRect(0, 0, canvas.width, canvas.height);
  context.textAlign = 'center'; context.fillStyle = '#f7f0df'; context.font = 'bold 60px sans-serif'; context.fillText(title, canvas.width / 2, 76);
  context.fillStyle = '#cae0cf'; context.font = '24px sans-serif'; context.fillText(detail, canvas.width / 2, 124);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
}

export function createCourtResidence() {
  const group = new THREE.Group(), colliders = [], layerColliders = [], batches = new Map(), anchor = new THREE.Object3D();
  group.name = 'COURT coastal community residence';
  const windowLight = M.towerGlass.clone();
  function part(geometry, material, x, y, z, w, h, d, turn = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry); if (!materials.has(material)) materials.set(material, []);
    anchor.position.set(x, y, z); anchor.rotation.set(0, 0, turn); anchor.scale.set(w, h, d); anchor.updateMatrix();
    materials.get(material).push(anchor.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d, turn = 0) => part(BOX, material, x, y, z, w, h, d, turn);
  const round = (material, x, y, z, width, height) => part(CYLINDER, material, x, y, z, width, height, width);
  function solid(x, z, w, d, top) {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      kind: 'building', cameraMaxY: top, flightMaxY: top, walkMaxY: top });
  }
  function layer({ x, z, w, d, minY, maxY }, kind = 'building') {
    layerColliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind });
  }
  function label(title, detail, x, y, z, width, height, angle = 0) {
    const face = sign(title, detail, width, height); face.position.set(x, y, z); face.rotation.y = angle; group.add(face);
  }

  // A two-storey communal base supports the smaller residential tower.
  box(M.floor, 0, -0.025, 0, 20, 0.05, 20);
  for (const x of [-8, -4, 0, 4, 8]) box(M.metal, x, 0.008, 0, 0.018, 0.01, 18.3);
  for (const z of [-8, -4, 0, 4, 8]) box(M.metal, 0, 0.009, z, 18.3, 0.01, 0.018);
  for (const x of [-5.6, 5.6]) {
    box(M.stone, x, 0.3, 9.2, 7.2, 0.6, 0.2);
    box(M.glass, x, 2.0, 9.2, 7, 2.8, 0.08);
    box(M.glass, x, 5.1, 9.2, 7, 2.9, 0.08);
    for (const dx of [-3.5, 0, 3.5]) box(M.dark, x + dx, 3.6, 9.2, 0.12, 7.2, 0.16);
    solid(x, 9.2, 7.2, 0.36, 7.2);
  }
  for (const x of [-2.0, 2.0]) box(M.dark, x, 1.58, 9.2, 0.12, 3.16, 0.16);
  box(M.dark, 0, 3.12, 9.2, 4, 0.16, 0.2);
  box(M.glass, 0, 5.0, 9.2, 4, 3.55, 0.08);
  layer({ x: 0, z: 9.2, w: 4, d: 0.2, minY: 3.05, maxY: 7.2 });
  box(M.dark, 0, 6.75, 9.28, 18.4, 0.9, 0.18);
  layer({ x: 0, z: 9.28, w: 18.4, d: 0.22, minY: 6.3, maxY: 7.2 });
  label('COURT / 滨海邻里公寓', 'COMMUNITY  ·  KITCHEN  ·  LIVING', 0, 6.76, 9.38, 17.6, 0.7);
  box(M.dark, 0, 3.15, 9.7, 7.6, 0.2, 1.4); box(M.light, 0, 3.02, 9.7, 6.8, 0.035, 1);
  for (const side of [-1, 1]) {
    box(M.stone, side * 9.2, 0.35, 0, 0.2, 0.7, 18.4);
    box(M.glass, side * 9.2, 2, 0, 0.08, 2.8, 18.2);
    box(M.glass, side * 9.2, 5.1, 0, 0.08, 2.9, 18.2);
    box(M.stone, side * 9.2, 6.85, 0, 0.2, 0.7, 18.4); solid(side * 9.2, 0, 0.2, 18.4, 7.2);
    for (const z of [-9.15, -4.6, 0, 4.6, 9.15]) box(M.dark, side * 9.2, 3.6, z, 0.16, 7.2, 0.1);
  }
  box(M.stone, 0, 3.6, -9.2, 18.4, 7.2, 0.2); solid(0, -9.2, 18.4, 0.36, 7.2);
  for (const slab of floorParts) box(M.stone, slab.x, (slab.minY + slab.maxY) / 2, slab.z, slab.w, slab.maxY - slab.minY, slab.d);
  box(M.dark, 0, 7.325, 0, 19, 0.25, 18.8);
  for (const slab of [...floorParts, podiumRoof, entryCanopy, tower, crown, ...rearColumns, ...balconyParts, ...rooftopPlanters]) layer(slab);

  // Switchback stair and edge guards correspond to the walkable treads.
  for (let i = 0; i < 10; i += 1) {
    const lowTop = (i + 1) * RISE, lowZ = 5 - (i + 0.5) * TREAD;
    const highTop = 1.6 + (i + 1) * RISE, highZ = -3 + (i + 0.5) * TREAD;
    box(M.wood, -7.9, lowTop / 2, lowZ, 2.5, lowTop, TREAD);
    box(M.wood, -5.3, (1.6 + highTop) / 2, highZ, 2.5, highTop - 1.6, TREAD);
    box(M.metal, -7.9, lowTop + 0.008, lowZ + 0.36, 2.42, 0.016, 0.035);
    box(M.metal, -5.3, highTop + 0.008, highZ - 0.36, 2.42, 0.016, 0.035);
    layer({ x: -7.9, z: lowZ, w: 2.5, d: TREAD, minY: 0, maxY: lowTop }, 'stair-step');
    layer({ x: -5.3, z: highZ, w: 2.5, d: TREAD, minY: 1.6, maxY: highTop }, 'stair-step');
  }
  box(M.wood, -6.6, 1.51, -4, 5.2, 0.18, 2); layer({ x: -6.6, z: -4, w: 5.2, d: 2, minY: 1.42, maxY: 1.6 }, 'stair-step');
  box(M.glass, -6.6, 3.55, 1, 0.09, 7.1, 8); solid(-6.6, 1, 0.14, 8, 7.1);
  for (const z of [-2.8, -0.2, 2.4, 4.9]) box(M.dark, -6.6, 3.55, z, 0.14, 7.1, 0.1);
  for (const [x, z, w, d] of [[-4, 0, 0.14, 10], [-6.6, -5, 5.2, 0.14], [-7.9, 5, 2.6, 0.14]]) {
    box(M.glass, x, 3.77, z, w, 1.14, d); box(M.dark, x, 4.35, z, w, 0.08, d);
    layer({ x, z, w, d, minY: 3.2, maxY: 4.39 });
  }
  label('UP / 邻里会客层', 'STAIRS  ·  COMMUNITY LOUNGE', -7.4, 2.6, 9.04, 3.6, 0.48, Math.PI);

  // Residential storeys have recessed window bays and projecting planted balconies.
  box(M.stone, 1, (tower.minY + tower.maxY) / 2, -1, 14.2, tower.maxY - tower.minY, 13.2);
  for (let floor = 0; floor < 5; floor += 1) {
    const y = 8.9 + floor * 3.05, deckY = 7.6 + floor * 3.05;
    for (const x of [-4.3, -1.65, 1, 3.65, 6.3]) {
      box(windowLight, x, y, 5.66, 2.2, 2.1, 0.08);
      for (const dx of [-1.1, 0, 1.1]) box(M.dark, x + dx, y, 5.72, 0.055, 2.14, 0.09);
      box(M.metal, x, y + 1.08, 5.72, 2.24, 0.08, 0.09);
    }
    for (const side of [-1, 1]) for (const z of [-5.4, -1.1, 3.2]) {
      const x = side < 0 ? -6.16 : 8.16;
      box(windowLight, x, y, z, 0.08, 2.1, 3.3);
      for (const dz of [-1.65, 0, 1.65]) box(M.dark, x, y, z + dz, 0.08, 2.1, 0.06);
    }
    box(M.stone, 1, deckY, 6.55, 12.2, 0.24, 2.15);
    box(M.glass, 1, deckY + 0.67, 7.55, 12.2, 1.1, 0.08);
    box(M.dark, 1, deckY + 1.2, 7.55, 12.2, 0.06, 0.1);
    for (const x of [-5.05, -2.0, 1, 4, 7.05]) box(M.dark, x, deckY + 0.66, 7.55, 0.07, 1.05, 0.1);
    for (const x of [-5.05, 7.05]) {
      box(M.glass, x, deckY + 0.67, 6.55, 0.08, 1.1, 2.0);
      box(M.dark, x, deckY + 1.2, 6.55, 0.1, 0.06, 2.0);
    }
    for (const x of [-3.65, 5.65]) {
      box(M.brick, x, deckY + 0.3, 7.13, 1.3, 0.34, 0.6);
      for (const dx of [-0.4, 0, 0.4]) part(BALL, M.foliage, x + dx, deckY + 0.55, 7.13, 0.38, 0.48, 0.42);
    }
  }
  box(M.dark, 1, 23.95, -1, 14.6, 0.3, 13.6);
  for (const x of [-3.8, 5.8]) {
    box(M.brick, x, 24.27, -4.4, 2.5, 0.38, 1.4);
    for (const dx of [-0.7, 0, 0.7]) part(BALL, M.foliage, x + dx, 24.56, -4.4, 0.7, 0.55, 0.8);
  }
  for (const x of [-2.5, 0.5, 3.5]) for (const z of [-1, 3]) box(M.solar, x, 24.16, z, 2.4, 0.08, 3.2);
  for (const x of [-6.4, 8.4]) box(M.brick, x, 15.5, -7.7, 0.35, 16.1, 0.35);

  // Ground-floor shared kitchen, dining bench, and a public hot-water dispenser.
  solid(3, -6.3, 5.5, 2.4, 2.2);
  box(M.stone, 3, 0.44, -6.3, 5.5, 0.88, 2.2);
  box(M.dark, 3, 0.08, -5.185, 5.4, 0.16, 0.03);
  for (const x of [0.8, 1.9, 3, 4.1, 5.2]) {
    box(M.wood, x, 0.5, -5.185, 1.0, 0.66, 0.03);
    box(M.metal, x + 0.34, 0.57, -5.15, 0.055, 0.22, 0.04);
  }
  // Four counter pieces leave a real recess for the stainless sink.
  for (const [x, z, w, d] of [[0.4,-6.3,0.3,2.4], [3.75,-6.3,4,2.4], [1.15,-7.2,1.2,0.6], [1.15,-5.4,1.2,0.6]])
    box(M.wood, x, 0.95, z, w, 0.14, d);
  box(M.metal, 1.15, 0.9, -6.3, 1.2, 0.04, 1.2);
  for (const x of [0.58, 1.72]) box(M.metal, x, 0.97, -6.3, 0.06, 0.1, 1.2);
  for (const z of [-6.87, -5.73]) box(M.metal, 1.15, 0.97, z, 1.08, 0.1, 0.06);
  round(M.dark, 1.15, 0.925, -6.3, 0.18, 0.01);
  round(M.metal, 1.15, 1.23, -7.13, 0.12, 0.42);
  box(M.metal, 1.15, 1.41, -6.93, 0.1, 0.08, 0.4);
  // The induction surface, four rings and a lidded pot sit on the worktop.
  box(M.dark, 4.8, 1.04, -6.3, 1.35, 0.04, 1.45);
  for (const x of [4.48, 5.12]) for (const z of [-6.65, -6]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.19, 0.205, 24).rotateX(-Math.PI / 2), M.metal);
    ring.position.set(x, 1.062, z); group.add(ring);
  }
  round(M.plaster, 4.48, 1.19, -6.65, 0.48, 0.26);
  round(M.metal, 4.48, 1.34, -6.65, 0.54, 0.04);
  round(M.dark, 4.48, 1.4, -6.65, 0.12, 0.08);
  for (const x of [4.16, 4.8]) box(M.dark, x, 1.25, -6.65, 0.16, 0.07, 0.13);
  box(M.stone, 3, 1.58, -6.15, 1, 1.12, 0.7);
  box(M.dark, 3, 1.65, -5.78, 0.82, 0.7, 0.06);
  box(M.teal, 3, 1.83, -5.74, 0.62, 0.3, 0.03);
  box(M.metal, 3, 1.8, -5.67, 0.12, 0.15, 0.2);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.34, 20, 1, true), M.linen);
  cup.position.set(3, 1.19, -5.7); group.add(cup);
  const cupRim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.018, 8, 20), M.linen);
  cupRim.position.set(3, 1.36, -5.7); cupRim.rotation.x = Math.PI / 2; group.add(cupRim);
  const cupHandle = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.022, 8, 20), M.linen);
  cupHandle.position.set(3.18, 1.2, -5.7); group.add(cupHandle);
  label('共享餐厨 / COMMUNITY KITCHEN', 'HOT WATER DEMO  ·  PRESS E', 3.0, 2.8, -9.04, 8.8, 0.55);
  box(M.wood, 4.0, 0.82, 2.0, 4.0, 0.15, 1.7); solid(4, 2, 4, 1.7, 1.08);
  for (const x of [2.3, 5.7]) for (const z of [1.35, 2.65]) box(M.dark, x, 0.39, z, 0.12, 0.78, 0.12);
  for (const z of [0.45, 3.55]) {
    box(M.teal, 4, 0.5, z, 3.6, 0.14, 0.72); solid(4, z, 3.6, 0.72, 0.62);
    for (const x of [2.5, 5.5]) box(M.dark, x, 0.24, z, 0.12, 0.48, 0.6);
  }
  for (const x of [3.1, 4, 4.9]) { round(M.linen, x, 0.93, 2.0, 0.42, 0.035); round(M.teal, x, 1.0, 2.0, 0.14, 0.12); }
  box(M.wood, -4.1, 1.15, -7.9, 2.6, 2.3, 1.1); solid(-4.1, -7.9, 2.6, 1.1, 2.3);
  for (const y of [0.45, 1, 1.55, 2.1]) box(M.dark, -4.1, y, -7.32, 2.35, 0.05, 0.06);
  for (const x of [-4.8, -4.1, -3.4]) for (const y of [0.65, 1.2, 1.75]) box(M.linen, x, y, -7.3, 0.45, 0.35, 0.14);

  // Upper shared lounge: books, long table and seats remain outside the stair landing.
  box(M.wood, 3.7, 4.03, 1.2, 4.5, 0.16, 1.8);
  layer({ x: 3.7, z: 1.2, w: 4.5, d: 1.8, minY: 3.2, maxY: 4.2 }, 'landmark');
  box(M.dark, 3.3, 4.122, 1.2, 1.06, 0.024, 0.66);
  for (const x of [3.04, 3.56]) box(M.linen, x, 4.144, 1.2, 0.49, 0.02, 0.58);
  box(M.metal, 3.3, 4.157, 1.2, 0.025, 0.006, 0.58);
  round(M.metal, 5.2, 4.13, 1.2, 0.42, 0.04);
  round(M.dark, 5.2, 4.39, 1.2, 0.07, 0.48);
  box(M.dark, 5.2, 4.7, 1.2, 0.48, 0.14, 0.34);
  box(M.light, 5.2, 4.62, 1.2, 0.38, 0.02, 0.24);
  layer({ x: 5.2, z: 1.2, w: 0.48, d: 0.42, minY: 4.11, maxY: 4.78 }, 'landmark');
  round(M.brick, 2, 4.26, 1.2, 0.34, 0.3);
  part(BALL, M.foliage, 2, 4.53, 1.2, 0.6, 0.48, 0.6);
  layer({ x: 2, z: 1.2, w: 0.6, d: 0.6, minY: 4.11, maxY: 4.78 }, 'landmark');
  for (const x of [1.7, 5.7]) for (const z of [0.5, 1.9]) box(M.dark, x, 3.58, z, 0.1, 0.76, 0.1);
  for (const z of [-0.3, 2.7]) {
    box(M.teal, 3.7, 3.7, z, 3.8, 0.14, 0.7);
    layer({ x: 3.7, z, w: 3.8, d: 0.7, minY: 3.2, maxY: 3.85 }, 'landmark');
  }
  box(M.wood, 8.1, 4.4, -5.8, 1.8, 2.4, 4.5);
  layer({ x: 8.1, z: -5.8, w: 1.8, d: 4.5, minY: 3.2, maxY: 5.6 }, 'landmark');
  for (const y of [3.55, 4.1, 4.65, 5.2]) for (const z of [-7.3, -6.3, -5.3, -4.3]) {
    box(M.linen, 7.16, y, z, 0.12, 0.38, 0.72);
    for (const dz of [-0.22, 0, 0.22]) box(M.teal, 7.08, y, z + dz, 0.025, 0.3, 0.03);
  }
  box(M.teal, -0.7, 3.72, -7.0, 3.3, 0.16, 1.0);
  box(M.teal, -0.7, 4.1, -7.46, 3.3, 0.7, 0.12);
  layer({ x: -0.7, z: -7, w: 3.3, d: 1.0, minY: 3.2, maxY: 4.5 }, 'landmark');
  for (const x of [-2, 0.6]) for (const z of [-7.3, -6.7]) box(M.dark, x, 3.45, z, 0.1, 0.5, 0.1);
  label('邻里会客层', 'READING  ·  SHARED TABLE', 1, 6.3, -9.04, 8.2, 0.55);
  for (const x of [-2, 2, 6]) for (const z of [-6, 0, 6]) box(M.light, x, 2.9, z, 1.8, 0.03, 0.12);
  for (const x of [-2, 2, 6]) for (const z of [-6, 0, 6]) box(M.light, x, 6.9, z, 1.8, 0.03, 0.12);
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.43, 32).rotateX(-Math.PI / 2), M.light);
  marker.name = 'COURT hot water demonstration marker'; marker.position.set(3, 0.025, -4.0); group.add(marker);
  for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length); mesh.name = 'COURT architectural detail';
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix)); mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  }
  const light = new THREE.PointLight(0xffefd2, 85, 23, 2); light.position.set(2, 3.0, 0); group.add(light);
  return { group, colliders, layerColliders, width: 20, depth: 21, height: 24.85,
    shelters: [podiumRoof, entryCanopy, crown].map(({ x, z, w, d, minY, maxY }) => ({ x, z, w, d, y: (minY + maxY) / 2, h: maxY - minY })),
    entrances: [{ axis: 'z', side: 1, offset: 9.2, width: 4 }],
    setNight(night) { windowLight.emissiveIntensity = 0.04 + night * 0.5; } };
}

export function nearCourtDispenser(position) {
  const x = COURT_RESIDENCE.x - position.x, z = COURT_RESIDENCE.z - position.z;
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.7 && Math.hypot(x - 3, z + 4) < 1.25;
}

export function createCourtActivity() {
  const group = new THREE.Group(); group.name = 'COURT hot water demonstration';
  group.position.set(COURT_RESIDENCE.x, 0, COURT_RESIDENCE.z); group.rotation.y = Math.PI;
  const water = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.11, 1, 20), M.water);
  water.name = 'COURT cup water level'; group.add(water);
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.44, 12), M.water);
  stream.name = 'COURT water stream'; stream.position.set(3, 1.58, -5.7); stream.visible = false; group.add(stream);
  let filling = false, elapsed = 0;
  function setLevel(level) { water.scale.set(1, Math.max(0.001, level * 0.28), 1); water.position.set(3, 1.03 + level * 0.14, -5.7); }
  setLevel(0); group.visible = false;
  return {
    group,
    hint(position) { return nearCourtDispenser(position) ? '饮水装置 · 按 E 注水演示（模拟）' : ''; },
    interact() {
      if (filling) return { message: '注水演示进行中（模拟）' };
      filling = true; elapsed = 0; setLevel(0); stream.visible = true;
      return { message: '注水演示开始（模拟）' };
    },
    update(delta, visible) {
      group.visible = visible;
      if (!filling) return;
      elapsed = Math.min(3, elapsed + delta); setLevel(elapsed / 3);
      if (elapsed === 3) { filling = false; stream.visible = false; }
    },
  };
}
