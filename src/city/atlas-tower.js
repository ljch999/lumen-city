import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT, PLAYER_WALK_HEAD_ABOVE_EYE } from './flight-train-collision.js';

export const ATLAS_TOWER = { x: 382.5, z: 382.5, entranceX: 382.5, entranceZ: 372.25 };
export const ATLAS_NAVIGATION_AREAS = [
  { minX: 381.5, maxX: 384, minZ: 364.5, maxZ: 373.5 },
  { minX: 381.5, maxX: 397.5, minZ: 350.5, maxZ: 366.5 },
  { minX: 392.5, maxX: 397.5, minZ: 326, maxZ: 352.5 },
  { minX: 381.5, maxX: 395, minZ: 326, maxZ: 328.5 },
];
export const ATLAS_NAVIGATION_ROUTES = [
  [{ x: 382.5, z: 365.5, height: 0 }, { x: ATLAS_TOWER.entranceX, z: ATLAS_TOWER.entranceZ, height: 0 }],
  [{ x: 382.5, z: 365.5, height: 0 }, { x: 396.5, z: 365.5, height: 0 }, { x: 396.5, z: 351.5, height: 0 },
    { x: 394, z: 351.5, height: 0 }, { x: 394, z: 327.25, height: 0 }, { x: 382.5, z: 327.25, height: 0 }],
];

const UPPER = 3.2, RISE = 0.16, TREAD = 0.8;
const RING = new THREE.TorusGeometry(3.2, 0.08, 8, 48).rotateX(Math.PI / 2);
const localSlabs = [
  { x: 2.6, z: 0, w: 13.2, d: 18.4, minY: 3.02, maxY: UPPER },
  { x: -6.6, z: -7.1, w: 5.2, d: 4.2, minY: 3.02, maxY: UPPER },
  { x: -6.6, z: 7.1, w: 5.2, d: 4.2, minY: 3.02, maxY: UPPER },
  { x: 0, z: 0, w: 19.2, d: 18.6, minY: 8.1, maxY: 8.35 },
  { x: 0, z: 9.6, w: 7.2, d: 1.2, minY: 3.35, maxY: 3.55 },
  { x: 1, z: -1, w: 15, d: 14, minY: 8.35, maxY: 21.5 },
  { x: 1.8, z: -1.5, w: 12, d: 11, minY: 21.5, maxY: 29.5 },
  { x: 2.3, z: -1.8, w: 8, d: 8, minY: 29.5, maxY: 34 },
  { x: 2.3, z: -1.8, w: 8.3, d: 8.3, minY: 34, maxY: 34.25 },
  { x: 2.3, z: -1.8, w: 0.16, d: 0.16, minY: 36.1, maxY: 38.3 },
];
localSlabs.push(...localSlabs.slice(5, 8).map((tier) => ({ ...tier, w: tier.w + 0.16, d: tier.d + 0.16 })));
for (const [dx, dz] of [[-2.5, -2.5], [-2.5, 2.5], [2.5, -2.5], [2.5, 2.5]]) {
  localSlabs.push({ x: 2.3 + dx, z: -1.8 + dz, w: 0.16, d: 0.16, minY: 34.25, maxY: 36.15 });
}
const ringPosition = RING.getAttribute('position'), ringPoint = new THREE.Vector3();
for (let segment = 0; segment < 48; segment += 1) {
  const bounds = new THREE.Box3();
  for (let radial = 0; radial <= 8; radial += 1) for (const i of [segment, segment + 1]) {
    ringPoint.fromBufferAttribute(ringPosition, radial * 49 + i); bounds.expandByPoint(ringPoint);
  }
  localSlabs.push({ x: 2.3 + (bounds.min.x + bounds.max.x) / 2, z: -1.8 + (bounds.min.z + bounds.max.z) / 2,
    w: bounds.max.x - bounds.min.x, d: bounds.max.z - bounds.min.z, minY: 36.1 + bounds.min.y, maxY: 36.1 + bounds.max.y });
}
function worldSlab({ x, z, w, d, minY, maxY }) {
  return { minX: ATLAS_TOWER.x - x - w / 2, maxX: ATLAS_TOWER.x - x + w / 2,
    minZ: ATLAS_TOWER.z - z - d / 2, maxZ: ATLAS_TOWER.z - z + d / 2, minY, maxY };
}
export const ATLAS_SLABS = localSlabs.map(worldSlab);

export function atlasSurface(x, z, referenceFeet) {
  if (Math.abs(x) > 9.2 || Math.abs(z) > 9.2) return 0;
  if (referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= 8.1) return null;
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
const M = {
  wall: new THREE.MeshStandardMaterial({ color: 0xcad9d9, roughness: 0.8 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xc5d1ce, roughness: 0.9 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x183947, roughness: 0.45, metalness: 0.45 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x446770, roughness: 0.45, metalness: 0.45 }),
  silver: new THREE.MeshStandardMaterial({ color: 0xa4c4c5, roughness: 0.38, metalness: 0.6 }),
  tower: new THREE.MeshStandardMaterial({ color: 0x376674, roughness: 0.26, metalness: 0.55 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xa7d6d5, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide, roughness: 0.18 }),
  light: new THREE.MeshStandardMaterial({ color: 0xa5f3e2, emissive: 0x43bcb1, emissiveIntensity: 0.6 }),
  amber: new THREE.MeshStandardMaterial({ color: 0xd99c5d, roughness: 0.8 }),
  seat: new THREE.MeshStandardMaterial({ color: 0x5c8b87, roughness: 0.88 }),
  green: new THREE.MeshStandardMaterial({ color: 0x3eaa68, roughness: 0.85 }),
  water: new THREE.MeshStandardMaterial({ color: 0x168dbf, roughness: 0.45 }),
  facadeGlass: new THREE.MeshStandardMaterial({ name: 'ATLAS facade glass', color: 0x4a7a84, emissive: 0x153f47, emissiveIntensity: 0.16, roughness: 0.32, metalness: 0.5 }),
  facadeShade: new THREE.MeshStandardMaterial({ name: 'ATLAS facade shade', color: 0x3f6e7b, emissive: 0x153c46, emissiveIntensity: 0.16, roughness: 0.32, metalness: 0.5 }),
};

function sign(title, detail, width, height) {
  const canvas = document.createElement('canvas'); canvas.height = 160; canvas.width = Math.ceil(160 * width / height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error(`数字孪生中心无法创建标识：${title}`);
  context.fillStyle = '#173d4a'; context.fillRect(0, 0, canvas.width, canvas.height);
  context.textAlign = 'center'; context.font = 'bold 62px sans-serif'; context.fillStyle = '#f2f5e9'; context.fillText(title, canvas.width / 2, 78);
  context.fillStyle = '#a4ded3'; context.font = '24px sans-serif'; context.fillText(detail, canvas.width / 2, 125);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
}

export function createAtlasTower() {
  const group = new THREE.Group(), colliders = [], layerColliders = [], batches = new Map(), anchor = new THREE.Object3D();
  const facadeLight = new THREE.MeshStandardMaterial({ name: 'ATLAS facade light', color: 0x31565c, emissive: 0x49b6af, emissiveIntensity: 0, roughness: 0.5 });
  const facadeWarm = new THREE.MeshStandardMaterial({ name: 'ATLAS facade warm', color: 0x51493d, emissive: 0xa07744, emissiveIntensity: 0, roughness: 0.6 });
  group.name = 'ATLAS coastal digital twin center';
  function part(geometry, material, x, y, z, w, h, d) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry); if (!materials.has(material)) materials.set(material, []);
    anchor.position.set(x, y, z); anchor.rotation.set(0, 0, 0); anchor.scale.set(w, h, d); anchor.updateMatrix();
    materials.get(material).push(anchor.matrix.clone());
  }
  const box = (m, x, y, z, w, h, d) => part(BOX, m, x, y, z, w, h, d);
  function solid(x, z, w, d, height) {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      kind: 'building', cameraMaxY: height, flightMaxY: height, walkMaxY: height });
  }
  function layer(x, z, w, d, minY, maxY, kind = 'building') {
    layerColliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind });
  }
  function label(title, detail, x, y, z, width, height, angle = 0) {
    const face = sign(title, detail, width, height); face.position.set(x, y, z); face.rotation.y = angle; group.add(face);
  }

  box(M.floor, 0, -0.025, 0, 22, 0.05, 22);
  for (const x of [-8, -4, 0, 4, 8]) box(M.frame, x, 0.008, 0, 0.02, 0.012, 18.2);
  for (const z of [-8, -4, 0, 4, 8]) box(M.frame, 0, 0.009, z, 18.2, 0.012, 0.02);
  for (const x of [-5.55, 5.55]) {
    box(M.wall, x, 0.35, 9.2, 7.3, 0.7, 0.2); box(M.glass, x, 1.95, 9.2, 7.0, 2.5, 0.08);
    box(M.wall, x, 3.55, 9.2, 7.3, 0.7, 0.2);
    solid(x, 9.2, 7, 0.08, 3.2); solid(x, 9.2, 7.3, 0.2, 0.7);
    layer(x, 9.2, 7.3, 0.2, 3.2, 3.9);
    for (const dx of [-3.4, 0, 3.4]) { box(M.dark, x + dx, 1.95, 9.27, 0.1, 2.55, 0.12); layer(x + dx, 9.27, 0.1, 0.12, 0.675, 3.225); }
  }
  for (const x of [-1.94, 1.94]) { box(M.dark, x, 1.7, 9.26, 0.12, 3.4, 0.12); solid(x, 9.26, 0.12, 0.12, 3.4); }
  box(M.dark, 0, 3.7, 9.2, 3.8, 0.6, 0.2); layer(0, 9.2, 3.8, 0.2, 3.4, 4.0);
  box(M.wall, 0, 7.68, 9.2, 18.4, 1.0, 0.2);
  box(M.glass, 0, 5.75, 9.2, 18.1, 2.8, 0.08);
  layer(0, 9.2, 18.1, 0.08, 4.35, 7.15);
  layer(0, 9.2, 18.4, 0.2, 7.18, 8.18);
  for (const x of [-9.1, -6, -3, 0, 3, 6, 9.1]) { box(M.dark, x, 5.75, 9.27, 0.12, 2.9, 0.12); layer(x, 9.27, 0.12, 0.12, 4.3, 7.2); }
  box(M.dark, 0, 3.45, 9.6, 7.2, 0.2, 1.2); box(M.light, 0, 3.33, 9.6, 6.2, 0.03, 0.9);
  label('ATLAS / 滨海数字孪生中心', 'CITY MODEL  ·  SCENARIO GALLERY', 0, 7.55, 9.32, 17.8, 0.8);
  for (const side of [-1, 1]) {
    box(M.wall, side * 9.2, 3.95, -7.2, 0.2, 7.9, 4);
    box(M.wall, side * 9.2, 3.95, 7.2, 0.2, 7.9, 4);
    box(M.glass, side * 9.2, 1.7, 0, 0.08, 3.0, 10.4);
    box(M.glass, side * 9.2, 5.75, 0, 0.08, 3.3, 10.4);
    box(M.dark, side * 9.2, 3.27, 0, 0.2, 0.15, 10.4);
    for (const z of [-5.2, 0, 5.2]) box(M.frame, side * 9.2, 4, z, 0.2, 8, 0.12);
    solid(side * 9.2, 0, 0.2, 18.4, 8.35);
  }
  box(M.wall, 0, 4, -9.2, 18.6, 8, 0.2); solid(0, -9.2, 18.6, 0.2, 8.35);
  for (const slab of localSlabs) layer(slab.x, slab.z, slab.w, slab.d, slab.minY, slab.maxY);
  for (const slab of localSlabs.slice(0, 3)) box(M.wall, slab.x, 3.11, slab.z, slab.w, 0.18, slab.d);
  box(M.dark, 0, 8.225, 0, 19.2, 0.25, 18.6);

  // A pair of switchback flights shares a landing and an unobstructed exit.
  for (let i = 0; i < 10; i += 1) {
    const lowTop = (i + 1) * RISE, lowZ = 5 - (i + 0.5) * TREAD;
    box(M.wall, -7.9, lowTop / 2, lowZ, 2.5, lowTop, TREAD);
    box(M.light, -7.9, lowTop + 0.008, lowZ + 0.36, 2.42, 0.016, 0.035);
    layer(-7.9, lowZ, 2.5, TREAD, 0, lowTop + 0.016, 'stair-step');
    const highTop = 1.6 + (i + 1) * RISE, highZ = -3 + (i + 0.5) * TREAD;
    box(M.wall, -5.3, (1.6 + highTop) / 2, highZ, 2.5, highTop - 1.6, TREAD);
    box(M.light, -5.3, highTop + 0.008, highZ - 0.36, 2.42, 0.016, 0.035);
    layer(-5.3, highZ, 2.5, TREAD, 1.6, highTop + 0.016, 'stair-step');
  }
  box(M.wall, -6.6, 1.51, -4, 5.2, 0.18, 2); layer(-6.6, -4, 5.2, 2, 1.42, 1.6, 'stair-step');
  box(M.glass, -6.6, 4, 1, 0.09, 8, 8); solid(-6.6, 1, 0.14, 8, 8);
  for (const z of [-2.8, -0.2, 2.4, 4.9]) box(M.frame, -6.6, 4, z, 0.14, 8, 0.1);
  for (const [x, z, w, d] of [[-4, 0, 0.14, 10], [-6.6, -5, 5.2, 0.14], [-7.9, 5, 2.6, 0.14]]) {
    box(M.glass, x, 3.77, z, w, 1.14, d); box(M.frame, x, 4.35, z, w, 0.08, d); layer(x, z, w, d, 3.2, 4.39);
  }
  label('UP / 城市展廊', 'STAIRS  ·  PUBLIC GALLERY', -7.6, 2.6, 9.04, 3, 0.5, Math.PI);

  // Upper floors are enclosed equipment volumes, visibly stepped back from the gallery.
  const glowGroups = [[-0.4, -0.18], [0.16, 0.36], [-0.1, 0.08]];
  for (const [tierIndex, { x, z, w, d, minY, maxY }] of localSlabs.slice(5, 8).entries()) {
    const height = maxY - minY; box(M.tower, x, (minY + maxY) / 2, z, w, height, d);
    for (let y = minY + 3; y < maxY - 0.1; y += 3.4) {
      for (const side of [-1, 1]) box(M.silver, x, y, z + side * (d / 2 + 0.02), w, 0.07, 0.06);
      for (const side of [-1, 1]) box(M.silver, x + side * (w / 2 + 0.02), y, z, 0.06, 0.07, d);
    }
    for (const dx of [-0.4, -0.2, 0, 0.2, 0.4]) for (const side of [-1, 1]) box(M.frame, x + dx * w, (minY + maxY) / 2, z + side * (d / 2 + 0.02), 0.08, height, 0.06);
    for (const dz of [-0.4, -0.2, 0, 0.2, 0.4]) for (const side of [-1, 1]) box(M.frame, x + side * (w / 2 + 0.02), (minY + maxY) / 2, z + dz * d, 0.06, height, 0.08);
    for (const side of [-1, 1]) {
      const across = Math.max(4, Math.round(w / 1.5)), along = Math.max(4, Math.round(d / 1.5));
      for (let i = 0; i < across; i += 1) {
        box(i % 3 === 0 ? M.facadeShade : M.facadeGlass, x - w / 2 + (i + 0.5) * w / across, (minY + maxY) / 2,
          z + side * (d / 2 + 0.014), w / across - 0.12, height - 0.2, 0.018);
      }
      for (let i = 0; i < along; i += 1) {
        box(i % 3 === 0 ? M.facadeShade : M.facadeGlass, x + side * (w / 2 + 0.014), (minY + maxY) / 2,
          z - d / 2 + (i + 0.5) * d / along, 0.018, height - 0.2, d / along - 0.12);
      }
      box(facadeLight, x - w * 0.29, (minY + maxY) / 2, z + side * (d / 2 + 0.061), 0.12, height - 0.5, 0.012);
      box(facadeLight, x + side * (w / 2 + 0.061), (minY + maxY) / 2, z + d * 0.29, 0.012, height - 0.5, 0.12);
      for (let y = minY + 1.4, row = 0; y < maxY - 0.7; y += 3.4, row += 1) {
        const accent = tierIndex % 2 === 0 ? facadeWarm : facadeLight;
        box(accent, x + w * 0.12, y + 1, z + side * (d / 2 + 0.061), 0.9, 0.16, 0.012);
        box(accent, x + side * (w / 2 + 0.061), y + 1, z - d * 0.12, 0.012, 0.16, 0.9);
        for (const offset of glowGroups[(row + tierIndex + (side > 0 ? 1 : 0)) % glowGroups.length]) {
          box(facadeLight, x + w * offset, y, z + side * (d / 2 + 0.061), 0.22, 1.45, 0.012);
          box(facadeLight, x + side * (w / 2 + 0.061), y, z - d * offset, 0.012, 1.45, 0.22);
        }
      }
    }
    box(M.silver, x, maxY - 0.05, z, w + 0.16, 0.1, d + 0.16);
  }
  box(M.dark, 2.3, 34.125, -1.8, 8.3, 0.25, 8.3);
  for (const [dx, dz] of [[-2.5,-2.5], [-2.5,2.5], [2.5,-2.5], [2.5,2.5]]) box(M.light, 2.3 + dx, 35.2, -1.8 + dz, 0.16, 1.9, 0.16);
  part(RING, M.light, 2.3, 36.1, -1.8, 1, 1, 1);
  box(M.light, 2.3, 37.2, -1.8, 0.16, 2.2, 0.16);

  // An explorable city model occupies the ground floor, with a reading gallery above.
  box(M.dark, 3, 0.75, -2.7, 5.2, 0.2, 3.5); solid(3, -2.7, 5.2, 3.5, 2.15);
  for (const x of [0.7, 5.3]) for (const z of [-4.1, -1.3]) box(M.frame, x, 0.35, z, 0.1, 0.7, 0.1);
  box(M.floor, 3, 0.9, -2.7, 4.7, 0.1, 3);
  for (const [x, z, w, d, h] of [[1.5,-3.45,0.5,0.5,0.7], [2.4,-3.2,0.55,0.55,0.5], [3.6,-3.5,0.6,0.5,0.9], [4.6,-3.2,0.5,0.6,0.65], [1.7,-1.9,0.6,0.55,0.45], [4.4,-1.9,0.7,0.55,0.55]]) {
    box(M.silver, x, 0.95 + h / 2, z, w, h, d); box(M.light, x, 0.96 + h, z, w * 0.8, 0.02, d * 0.8);
  }
  label('城市情景 / 模拟', 'NOT LIVE DATA  ·  PRESS E', -1.1, 2.8, -9.04, 6.7, 0.65);
  label('设备层不开放', 'UPPER EQUIPMENT FLOORS CLOSED', 6.1, 2.75, -9.04, 4.7, 0.6);
  box(M.seat, 3, 3.66, 7.3, 4.2, 0.18, 1.0); box(M.seat, 3, 4.0, 7.72, 4.2, 0.62, 0.12); layer(3, 7.3, 4.2, 1.1, 3.2, 4.35, 'landmark');
  for (const x of [1.3, 4.7]) for (const z of [6.95, 7.65]) box(M.dark, x, 3.43, z, 0.1, 0.46, 0.1);
  box(M.dark, 4.3, 4.0, -1.8, 4.0, 0.16, 1.7); layer(4.3, -1.8, 4, 1.7, 3.2, 4.6, 'landmark');
  for (const x of [2.6, 6]) for (const z of [-2.4, -1.2]) box(M.frame, x, 3.6, z, 0.1, 0.8, 0.1);
  for (const x of [3.1, 4.3, 5.5]) box(M.amber, x, 4.11, -1.8, 0.94, 0.06, 1.3);
  // Three tabletop models explain the same scenarios as the ground-floor exhibit.
  box(M.tower, 3.1, 4.34, -1.8, 0.24, 0.4, 0.32);
  box(M.silver, 2.83, 4.27, -2.05, 0.18, 0.26, 0.22);
  box(M.silver, 3.36, 4.25, -1.57, 0.18, 0.22, 0.2);
  box(M.green, 4.3, 4.17, -1.8, 0.82, 0.06, 1.16);
  for (const [x, z] of [[4.3, -1.8], [4.05, -2.15], [4.56, -1.48]]) {
    box(M.dark, x, 4.27, z, 0.06, 0.2, 0.06); box(M.green, x, 4.45, z, 0.25, 0.18, 0.25);
  }
  box(M.water, 5.5, 4.18, -1.8, 0.18, 0.08, 1.08);
  box(M.water, 5.5, 4.34, -1.8, 0.3, 0.4, 0.3);
  for (const z of [-2.15, -1.45]) box(M.water, 5.5, 4.2, z, 0.72, 0.12, 0.12);
  label('CITY GALLERY / 公共展廊', 'MODEL MATERIALS  ·  SEA VIEW', 2.5, 6.8, -9.04, 9.5, 0.7);
  label('建筑体量', '模拟 · 建成空间', 1.1, 5.3, -9.04, 2.6, 0.85);
  label('公共绿地', '模拟 · 绿色空间', 4.1, 5.3, -9.04, 2.6, 0.85);
  label('雨水路径', '模拟 · 排水示意', 7.1, 5.3, -9.04, 2.6, 0.85);
  for (const x of [-2, 2, 6]) for (const z of [-6, 0, 6]) box(M.light, x, 2.9, z, 2, 0.03, 0.12);
  for (const x of [-5, 0, 5]) for (const z of [-5, 0, 5]) box(M.light, x, 7.9, z, 2.5, 0.035, 0.14);
  // Individual lights and shallow displays keep the gallery and stairwell open.
  layer(0, 9.32, 17.8, 0.002, 7.15, 7.95);
  layer(-7.6, 9.04, 3, 0.002, 2.35, 2.85);
  layer(0, 9.6, 6.2, 0.9, 3.315, 3.345);
  layer(-1.1, -9.03, 5.4, 0.002, 0.4, 2.5);
  layer(-1.1, -9.04, 6.7, 0.002, 2.475, 3.125);
  layer(6.1, -9.04, 4.7, 0.002, 2.45, 3.05);
  layer(2.5, -9.04, 9.5, 0.002, 6.45, 7.15);
  for (const x of [1.1, 4.1, 7.1]) layer(x, -9.04, 2.6, 0.002, 4.875, 5.725);
  for (const x of [-2, 2, 6]) for (const z of [-6, 0, 6]) layer(x, z, 2, 0.12, 2.885, 2.915);
  for (const x of [-5, 0, 5]) for (const z of [-5, 0, 5]) layer(x, z, 2.5, 0.14, 7.8825, 7.9175);
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.44, 32).rotateX(-Math.PI / 2), M.light);
  marker.name = 'ATLAS model interaction marker'; marker.position.set(0, 0.025, 1); group.add(marker);
  for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length); mesh.name = 'ATLAS architectural detail';
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix)); mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  }
  const light = new THREE.PointLight(0xc5fff2, 70, 24, 2); light.position.set(2, 3, 0); group.add(light);
  return { group, colliders, layerColliders, width: 22, depth: 22, height: 38.3,
    setNight(night) { facadeLight.emissiveIntensity = night * 0.9; facadeWarm.emissiveIntensity = night * 0.7; },
    shelters: localSlabs.slice(3).map(({ x, z, w, d, minY, maxY }) => ({ x, z, w, d, y: (minY + maxY) / 2, h: maxY - minY })),
    entrances: [{ axis: 'z', side: 1, offset: 9.2, width: 3.76 }] };
}

export function nearAtlasControl(position) {
  const x = ATLAS_TOWER.x - position.x, z = ATLAS_TOWER.z - position.z;
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.7 && Math.hypot(x, z - 1) < 1.35;
}

export function createAtlasActivity() {
  const group = new THREE.Group(); group.name = 'ATLAS simulated city scenarios';
  group.position.set(ATLAS_TOWER.x, 0, ATLAS_TOWER.z); group.rotation.y = Math.PI;
  const materials = [0xf09a22, 0x20a654, 0x068bc7].map((color) => new THREE.MeshBasicMaterial({ color }));
  const trunks = new THREE.MeshBasicMaterial({ color: 0x3b7756 });
  const samples = [new THREE.Group(), new THREE.Group(), new THREE.Group()];
  function add(target, material, x, y, z, w, h, d) {
    const mesh = new THREE.Mesh(BOX, material); mesh.position.set(x, y, z); mesh.scale.set(w, h, d); target.add(mesh);
  }
  add(samples[0], materials[0], 3, 0.98, -2.7, 4.45, 0.035, 0.16);
  for (const x of [1.2, 2.3, 3.4, 4.5]) add(samples[0], materials[0], x, 1.08, -2.7, 0.28, 0.15, 0.18);
  for (const [x, z] of [[1.4,-2.2], [2.5,-3.7], [3.6,-1.9], [4.7,-3.7]]) add(samples[1], materials[1], x, 1.02, z, 0.65, 0.08, 0.55);
  add(samples[2], materials[2], 3, 0.99, -2.7, 4.45, 0.05, 0.22);
  for (const x of [1.3, 2.4, 3.5, 4.6]) add(samples[2], materials[2], x, 1.04, -2.95, 0.14, 0.1, 0.55);
  // Raised front-edge markers stay within the existing model-table collision.
  add(samples[0], materials[0], 3, 1.1, -1.3, 4.2, 0.2, 0.12);
  for (const x of [1.05, 2.15, 3.25, 4.35]) {
    add(samples[0], materials[0], x, 1.34, -1.3, 0.16, 0.36, 0.16);
    add(samples[1], trunks, x, 1.17, -1.3, 0.1, 0.44, 0.1);
    add(samples[1], materials[1], x, 1.49, -1.3, 0.42, 0.36, 0.25);
    add(samples[2], materials[2], x, 1.35, -1.3, 0.2, 0.5, 0.2);
    add(samples[2], materials[2], x, 1.61, -1.3, 0.4, 0.08, 0.22);
  }
  add(samples[2], materials[2], 3, 1.1, -1.3, 4.2, 0.2, 0.12);
  samples.forEach((sample, index) => { sample.name = ['Traffic scenario', 'Green space scenario', 'Rainwater scenario'][index]; sample.visible = index === 0; group.add(sample); });
  const canvas = document.createElement('canvas'); canvas.width = 720; canvas.height = 280;
  const context = canvas.getContext('2d'); if (!context) throw new Error('数字孪生中心无法创建模拟说明');
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 2.1), new THREE.MeshBasicMaterial({ map: texture }));
  screen.position.set(-1.1, 1.45, -9.03); group.add(screen);
  const modes = ['交通连线', '绿色空间', '雨水通路']; let current = 0;
  function apply() {
    context.fillStyle = '#173d4a'; context.fillRect(0, 0, 720, 280);
    context.fillStyle = '#a4ded3'; context.font = 'bold 30px sans-serif'; context.fillText('城市模型 / 模拟情景', 35, 55);
    context.fillStyle = '#f2f5e9'; context.font = 'bold 68px sans-serif'; context.fillText(modes[current], 35, 153);
    context.fillStyle = '#e6bd83'; context.font = '25px sans-serif'; context.fillText('按 E 切换 · 非实时数据', 35, 235); texture.needsUpdate = true;
  }
  apply(); group.visible = false;
  return {
    group,
    hint(position) { return nearAtlasControl(position) ? '城市情景 · 按 E 或点击互动切换（模拟）' : ''; },
    interact() { samples[current].visible = false; current = (current + 1) % samples.length; samples[current].visible = true; apply(); return { message: `城市情景：${modes[current]}（模拟）` }; },
    update(visible) { group.visible = visible; },
  };
}
