import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT, PLAYER_WALK_HEAD_ABOVE_EYE } from './flight-train-collision.js';

export const MOSAIC_MARKET = { x: 382.5, z: 652.5, entranceX: 382.5, entranceZ: 642.25 };
export const MOSAIC_NAVIGATION_AREAS = [
  { minX: 381.5, maxX: 397.5, minZ: 639.5, maxZ: 643.5 },
  { minX: 393.5, maxX: 397.5, minZ: 591.5, maxZ: 641.5 },
];
export const MOSAIC_NAVIGATION_ROUTES = [
  [{ x: 382.5, z: 640.5, height: 0 }, { x: MOSAIC_MARKET.entranceX, z: MOSAIC_MARKET.entranceZ, height: 0 }],
  [{ x: 382.5, z: 640.5, height: 0 }, { x: 394.5, z: 640.5, height: 0 }, { x: 394.5, z: 636, height: 0 },
    { x: 396.5, z: 636, height: 0 }, { x: 396.5, z: 630, height: 0 }, { x: 396.5, z: 624, height: 0 },
    { x: 394.5, z: 624, height: 0 }, { x: 394.5, z: 591.5, height: 0 }],
];

const roof = { x: 0, z: 0, w: 19.15, d: 18.95, minY: 5.55, maxY: 5.93 };
const canopy = { x: 0, z: 9.75, w: 8.6, d: 1.5, minY: 3.65, maxY: 3.87 };
const roofPlant = { x: -5.8, z: -5.9, w: 3.4, d: 1.5, minY: 5.83, maxY: 6.57 };
const roofVent = { x: 5.6, z: -5.8, w: 2.8, d: 1.8, minY: 5.83, maxY: 6.65 };
const beacon = { x: -7.4, z: 9.365, w: 2.1, d: 0.39, minY: 5.83, maxY: 8.8 };
const solarPanels = [-2.5, 0.5, 3.5].flatMap((x) => [-2.6, 1.2, 5].map((z) => ({ x, z, w: 2.5, d: 3, minY: 5.92, maxY: 6.02 })));
const aisleSigns = [
  { x: 0, z: -4.5, w: 5.6, d: 0.06, minY: 3.275, maxY: 3.825 },
  ...[-2.5, 2.5].map((x) => ({ x, z: -4.5, w: 0.06, d: 0.06, minY: 3.7, maxY: 5.3 })),
  { x: -5, z: 0.8, w: 5.5, d: 0.06, minY: 3, maxY: 3.5 },
  ...[-7.25, -2.75].map((x) => ({ x, z: 0.8, w: 0.06, d: 0.06, minY: 3.5, maxY: 5.3 })),
  { x: 5, z: 0.8, w: 4.8, d: 0.06, minY: 3, maxY: 3.5 },
  ...[3, 7].map((x) => ({ x, z: 0.8, w: 0.06, d: 0.06, minY: 3.5, maxY: 5.3 })),
];
const toWorld = ({ x, z, w, d, minY, maxY }) => ({ minX: MOSAIC_MARKET.x - x - w / 2, maxX: MOSAIC_MARKET.x - x + w / 2,
  minZ: MOSAIC_MARKET.z - z - d / 2, maxZ: MOSAIC_MARKET.z - z + d / 2, minY, maxY });
export const MOSAIC_ROOFS = [roof, canopy].map(toWorld);
export const MOSAIC_ROOF_DETAILS = [roofPlant, roofVent, beacon, ...solarPanels].map(toWorld);

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
const SPHERE = new THREE.SphereGeometry(0.5, 12, 8);
const APPLE = new THREE.SphereGeometry(0.5, 16, 12);
const applePositions = APPLE.getAttribute('position');
for (let i = 0; i < applePositions.count; i += 1) {
  const x = applePositions.getX(i), y = applePositions.getY(i), z = applePositions.getZ(i);
  if (y > 0) applePositions.setY(i, y - 0.14 * y * Math.exp(-18 * (x * x + z * z)));
}
APPLE.computeVertexNormals();
const M = {
  floor: new THREE.MeshStandardMaterial({ color: 0xd6d1c5, roughness: 0.9 }),
  pale: new THREE.MeshStandardMaterial({ color: 0xe9e2d2, roughness: 0.8 }),
  stone: new THREE.MeshStandardMaterial({ color: 0xb9b4a6, roughness: 0.9 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x273a3e, metalness: 0.3, roughness: 0.55 }),
  teal: new THREE.MeshStandardMaterial({ color: 0x397e78, roughness: 0.63 }),
  wood: new THREE.MeshStandardMaterial({ color: 0xb3895e, roughness: 0.8 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x9daea9, metalness: 0.65, roughness: 0.34 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x5a8b58, roughness: 1 }),
  yellow: new THREE.MeshStandardMaterial({ color: 0xe9c864, roughness: 0.68 }),
  orange: new THREE.MeshStandardMaterial({ color: 0xe78249, roughness: 0.72 }),
  red: new THREE.MeshStandardMaterial({ color: 0xb94e43, roughness: 0.72 }),
  cream: new THREE.MeshStandardMaterial({ color: 0xf3e8c8, roughness: 0.85 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xc7e8dd, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide, roughness: 0.18 }),
  light: new THREE.MeshStandardMaterial({ color: 0xf8f0d2, emissive: 0xe3c993, emissiveIntensity: 0.45 }),
  screen: new THREE.MeshStandardMaterial({ color: 0x7cd9bf, emissive: 0x4ca899, emissiveIntensity: 0.45 }),
  solar: new THREE.MeshStandardMaterial({ color: 0x325a6c, metalness: 0.4, roughness: 0.32 }),
};

function sign(title, detail, width, height) {
  const canvas = document.createElement('canvas'); canvas.height = 160; canvas.width = Math.ceil(160 * width / height);
  const context = canvas.getContext('2d'); if (!context) throw new Error(`滨海生鲜店无法创建标识：${title}`);
  context.fillStyle = '#285954'; context.fillRect(0, 0, canvas.width, canvas.height);
  context.textAlign = 'center'; context.fillStyle = '#f8f1db'; context.font = 'bold 60px sans-serif'; context.fillText(title, canvas.width / 2, 76);
  context.fillStyle = '#c8e9d8'; context.font = '24px sans-serif'; context.fillText(detail, canvas.width / 2, 124);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
}

export function createMosaicMarket() {
  const group = new THREE.Group(), colliders = [], layerColliders = [], batches = new Map(), anchor = new THREE.Object3D();
  group.name = 'MOSAIC coastal fresh market';
  const eveningLight = M.screen.clone();
  function part(geometry, material, x, y, z, w, h, d) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry); if (!materials.has(material)) materials.set(material, []);
    anchor.position.set(x, y, z); anchor.rotation.set(0, 0, 0); anchor.scale.set(w, h, d); anchor.updateMatrix();
    materials.get(material).push(anchor.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d) => part(BOX, material, x, y, z, w, h, d);
  const round = (material, x, y, z, width, height) => part(CYLINDER, material, x, y, z, width, height, width);
  function namedBox(name, material, x, y, z, w, h, d) {
    const mesh = new THREE.Mesh(BOX, material); mesh.name = name;
    mesh.position.set(x, y, z); mesh.scale.set(w, h, d); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh);
  }
  function solid(x, z, w, d, top, kind = 'building') {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      kind, cameraMaxY: top, flightMaxY: top, walkMaxY: top });
  }
  function layer({ x, z, w, d, minY, maxY }, kind = 'building') {
    layerColliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind });
  }
  function label(title, detail, x, y, z, width, height, angle = 0) {
    const face = sign(title, detail, width, height); face.position.set(x, y, z); face.rotation.y = angle; group.add(face);
  }
  box(M.floor, 0, -0.025, 0, 20, 0.05, 20);
  for (const x of [-8, -4, 0, 4, 8]) box(M.metal, x, 0.008, 0, 0.018, 0.01, 18.3);
  for (const z of [-8, -4, 0, 4, 8]) box(M.metal, 0, 0.009, z, 18.3, 0.01, 0.018);
  // The open central doorway keeps the original site's public shop accessible.
  for (const x of [-5.9, 5.9]) {
    box(M.stone, x, 0.25, 9.2, 6.6, 0.5, 0.22);
    box(M.glass, x, 2.1, 9.2, 6.45, 3.2, 0.08);
    for (const dx of [-3.25, 0, 3.25]) box(M.dark, x + dx, 2.3, 9.22, 0.11, 4.6, 0.16);
    solid(x, 9.2, 6.6, 0.32, 4.5);
  }
  for (const x of [-2.6, 2.6]) {
    box(M.dark, x, 1.9, 9.2, 0.12, 3.8, 0.2);
    layer({ x, z: 9.2, w: 0.12, d: 0.2, minY: 0, maxY: 3.8 });
  }
  box(M.dark, 0, 4.0, 9.22, 18.4, 0.6, 0.22);
  box(M.teal, 0, 4.92, 9.22, 18.4, 1.25, 0.22);
  label('MOSAIC / 滨海生鲜铺', 'FRESH MARKET  ·  DAILY ESSENTIALS', 0, 4.93, 9.35, 17.2, 0.9);
  layer({ x: 0, z: 9.23, w: 18.4, d: 0.26, minY: 3.7, maxY: 5.55 });
  box(M.dark, 0, 3.76, 9.75, 8.6, 0.22, 1.5);
  box(M.light, 0, 3.635, 9.75, 7.4, 0.025, 1.1);
  layer({ x: 0, z: 9.75, w: 7.4, d: 1.1, minY: 3.6225, maxY: 3.6475 });
  for (const side of [-1, 1]) {
    box(M.stone, side * 9.2, 0.3, 0, 0.22, 0.6, 18.4);
    box(M.glass, side * 9.2, 2.0, 1, 0.08, 2.8, 11.6);
    box(M.pale, side * 9.2, 4.2, 0, 0.22, 2.8, 18.4);
    box(M.pale, side * 9.2, 2.0, -7, 0.22, 3.4, 4.4);
    for (const z of [-4.8, -1, 2.8, 6.6]) box(M.dark, side * 9.22, 2.0, z, 0.16, 3.4, 0.1);
    solid(side * 9.2, 0, 0.28, 18.4, 5.55);
  }
  box(M.pale, 0, 2.775, -9.2, 18.4, 5.55, 0.22); solid(0, -9.2, 18.4, 0.28, 5.55);
  box(M.dark, 0, 5.69, 0, 19, 0.28, 18.8);
  box(M.teal, 0, 5.87, 0, 19.15, 0.12, 18.95);
  for (const slab of [roof, canopy, roofPlant, roofVent, beacon, ...solarPanels, ...aisleSigns]) layer(slab);
  box(M.wood, -5.8, 6.02, -5.9, 3.4, 0.38, 1.5);
  for (const x of [-6.8, -5.8, -4.8]) part(SPHERE, M.leaf, x, 6.34, -5.9, 0.78, 0.45, 0.9);
  box(M.metal, 5.6, 6.15, -5.8, 2.8, 0.64, 1.8);
  for (const x of [4.6, 5.1, 5.6, 6.1, 6.6]) box(M.dark, x, 6.49, -5.8, 0.12, 0.04, 1.55);
  for (const x of [-2.5, 0.5, 3.5]) for (const z of [-2.6, 1.2, 5]) {
    box(M.solar, x, 5.96, z, 2.5, 0.08, 3.0);
    for (const dx of [-0.6, 0, 0.6]) box(M.metal, x + dx, 6.005, z, 0.025, 0.012, 2.9);
  }
  box(M.dark, -7.4, 7.3, 9.32, 2.1, 3.0, 0.3);
  box(eveningLight, -7.4, 7.3, 9.51, 1.7, 2.6, 0.06);
  label('M', 'FRESH', -7.4, 7.3, 9.56, 1.35, 1.9);

  // Wall-mounted groceries, a chilled case and a growing rack leave a broad central aisle.
  for (const side of [-1, 1]) {
    const x = side * 8.05;
    solid(x, -1.5, 1.8, 10.6, 2.35, 'prop');
    box(M.wood, x + side * 0.87, 1.15, -1.5, 0.06, 2.3, 10.6);
    for (const z of [-6.77, 3.77]) box(M.wood, x, 1.15, z, 1.8, 2.3, 0.06);
    for (const y of [0.43, 0.98, 1.53, 2.08]) {
      box(M.wood, x, y, -1.5, 1.8, 0.07, 10.6);
      box(M.dark, x - side * 0.93, y, -1.5, 0.06, 0.07, 10.5);
      layer({ x: x - side * 0.93, z: -1.5, w: 0.06, d: 10.5, minY: y - 0.035, maxY: y + 0.035 });
      for (let i = 0; i < 6; i += 1) box(M.cream, x - side * 0.953, y, -6.2 + i * 1.64, 0.012, 0.045, 0.22);
    }
    for (let row = 0; row < 3; row += 1) for (let i = 0; i < 12; i += 1) {
      const material = [M.red, M.cream, M.teal, M.yellow][(row + i + (side > 0 ? 1 : 0)) % 4];
      const px = x - side * 0.55, z = -6.2 + i * 0.82, base = 0.465 + row * 0.55;
      if (row === 0) {
        box(material, px, base + 0.21, z, 0.42, 0.42, 0.52);
        box(M.pale, px - side * 0.216, base + 0.24, z, 0.012, 0.12, 0.35);
        box(M.pale, px, base + 0.44, z, 0.16, 0.04, 0.16);
      } else if (row === 1) {
        round(material, px, base + 0.16, z, 0.37, 0.32);
        round(material === M.cream ? M.teal : M.cream, px, base + 0.17, z, 0.378, 0.12);
        round(M.metal, px, base + 0.33, z, 0.37, 0.02);
      } else {
        round(material, px, base + 0.15, z, 0.3, 0.3);
        round(M.pale, px, base + 0.14, z, 0.308, 0.09);
        round(M.dark, px, base + 0.325, z, 0.12, 0.05);
      }
    }
    const fx = side * 5.1;
    solid(fx, -8.05, 4.4, 1.7, 2.7, 'prop');
    box(M.dark, fx, 1.35, -8.85, 4.4, 2.7, 0.1);
    for (const dx of [-2.15, 2.15]) box(M.dark, fx + dx, 1.35, -8.05, 0.1, 2.7, 1.7);
    for (const y of [0.12, 0.62, 1.12, 1.62, 2.12, 2.62]) box(M.dark, fx, y, -8.05, 4.4, 0.08, 1.7);
    if (side < 0) {
      box(M.glass, fx, 1.45, -7.16, 4.1, 2.15, 0.05);
      layer({ x: fx, z: -7.16, w: 4.1, d: 0.05, minY: 0.375, maxY: 2.525 });
      for (const dx of [-1.45, 0, 1.45]) {
        box(M.metal, fx + dx, 1.45, -7.11, 0.07, 2.2, 0.08);
        box(M.light, fx + dx + 0.5, 1.45, -7.08, 0.06, 1.8, 0.05);
        layer({ x: fx + dx, z: -7.11, w: 0.07, d: 0.08, minY: 0.35, maxY: 2.55 });
        layer({ x: fx + dx + 0.5, z: -7.08, w: 0.06, d: 0.05, minY: 0.55, maxY: 2.35 });
      }
      for (let row = 0; row < 4; row += 1) for (const [index, dx] of [-1.55, -0.8, 0, 0.8, 1.55].entries()) {
        const base = 0.16 + row * 0.5, height = index % 2 ? 0.29 : 0.34, x = fx + dx;
        const material = [M.cream, M.teal, M.orange][(row + index) % 3];
        round(material, x, base + height / 2, -7.45, 0.25, height);
        round(material === M.cream ? M.teal : M.pale, x, base + 0.16, -7.45, 0.258, 0.1);
        round(M.dark, x, base + height + 0.025, -7.45, 0.13, 0.05);
      }
    } else {
      for (const y of [0.62, 1.12, 1.62, 2.12]) for (const dx of [-1.55, -0.8, 0, 0.8, 1.55]) {
        round(M.cream, fx + dx, y + 0.14, -7.65, 0.28, 0.23);
        part(SPHERE, M.leaf, fx + dx, y + 0.30, -7.65, 0.48, 0.24, 0.42);
      }
      for (const dx of [-2.15, 2.15]) {
        box(M.teal, fx + dx, 1.35, -7.08, 0.08, 2.5, 0.08);
        layer({ x: fx + dx, z: -7.08, w: 0.08, d: 0.08, minY: 0.1, maxY: 2.6 });
      }
    }
  }
  label('冷藏 / CHILLED', 'DRINKS  ·  DAIRY', -5.1, 3.2, -9.03, 4.4, 0.55);
  label('立体种植 / GROW', 'LIGHT  ·  WATER  ·  LEAF', 5.1, 3.2, -9.03, 4.4, 0.55);
  for (const x of [-5.1, 5.1]) layer({ x, z: -9.03, w: 4.4, d: 0.02, minY: 2.925, maxY: 3.475 });
  // The island has open crates, individual fruit and a clear route on both sides.
  box(M.wood, 0, 0.55, -2.5, 5.0, 1.1, 3.2); solid(0, -2.5, 5, 3.2, 1.42, 'prop');
  for (const x of [-1.65, 0, 1.65]) for (const z of [-3.2, -1.8]) {
    box(M.dark, x, 1.12, z, 1.35, 0.08, 1.16);
    for (const dx of [-0.645, 0.645]) box(M.wood, x + dx, 1.2, z, 0.06, 0.08, 1.16);
    for (const dz of [-0.55, 0.55]) box(M.wood, x, 1.2, z + dz, 1.35, 0.08, 0.06);
    for (const dx of [-0.38, 0, 0.38]) for (const dz of [-0.3, 0.3]) {
      const fruitX = x + dx, fruitZ = z + dz;
      part(x > 1 ? APPLE : SPHERE, x < -1 ? M.orange : x > 1 ? M.red : M.yellow, fruitX, 1.28, fruitZ,
        x === 0 ? 0.38 : 0.33, 0.24, x === 0 ? 0.26 : 0.33);
      if (x > 1) {
        round(M.wood, fruitX, 1.39, fruitZ, 0.03, 0.03);
        box(M.leaf, fruitX + 0.045, 1.388, fruitZ, 0.08, 0.012, 0.045);
      }
    }
  }
  label('当季果蔬 / PRODUCE', 'LOCAL  ·  SEASONAL', 0, 3.55, -4.5, 5.6, 0.55);
  for (const x of [-2.5, 2.5]) box(M.metal, x, 4.5, -4.5, 0.06, 1.6, 0.06);
  // The checkout counter and physical scanner occupy a single collision footprint.
  box(M.wood, -5.0, 0.5, 2.5, 3.4, 1.0, 1.6); solid(-5, 2.5, 3.5, 1.7, 1.12, 'prop');
  box(M.pale, -5, 1.03, 2.5, 3.5, 0.12, 1.7);
  namedBox('MOSAIC checkout conveyor', M.dark, -5, 1.105, 2.85, 3.0, 0.03, 0.9);
  namedBox('MOSAIC checkout support', M.metal, -4.6, 1.43, 2.3, 0.12, 0.75, 0.12);
  namedBox('MOSAIC checkout display', M.dark, -4.6, 1.82, 2.3, 1.0, 0.48, 0.18);
  box(eveningLight, -4.6, 1.82, 2.41, 0.82, 0.34, 0.03);
  layer({ x: -4.6, z: 2.3, w: 0.12, d: 0.12, minY: 1.055, maxY: 1.805 });
  layer({ x: -4.6, z: 2.3175, w: 1.0, d: 0.215, minY: 1.58, maxY: 2.06 });
  for (const x of [-5.85, -5.28, -4.71, -4.14]) box(M.metal, x, 0.57, 3.33, 0.05, 0.7, 0.03);
  label('自助收银 / SELF CHECK', 'SCANNER DEMO  ·  PRESS E', -5.0, 3.25, 0.8, 5.5, 0.5);
  for (const x of [-7.25, -2.75]) box(M.metal, x, 4.4, 0.8, 0.06, 1.8, 0.06);
  box(M.dark, 5, 0.5, 2.5, 1.6, 1, 1.4); solid(5, 2.5, 1.7, 1.5, 1.09, 'prop');
  box(M.pale, 5, 1.03, 2.5, 1.7, 0.12, 1.5);
  namedBox('MOSAIC grow support', M.metal, 5, 1.43, 2.3, 0.12, 0.75, 0.12);
  namedBox('MOSAIC grow display', M.dark, 5, 1.82, 2.3, 1.0, 0.48, 0.18);
  layer({ x: 5, z: 2.3, w: 0.12, d: 0.12, minY: 1.055, maxY: 1.805 });
  layer({ x: 5, z: 2.3175, w: 1.0, d: 0.215, minY: 1.58, maxY: 2.06 });
  label('种植光谱 / GROW', 'LIGHT MODES  ·  PRESS E', 5, 3.25, 0.8, 4.8, 0.5);
  for (const x of [3, 7]) box(M.metal, x, 4.4, 0.8, 0.06, 1.8, 0.06);
  for (const x of [-6, -2, 2, 6]) for (const z of [-5.8, 0, 5.8]) {
    box(M.light, x, 5.31, z, 2.2, 0.035, 0.12);
    layer({ x, z, w: 2.2, d: 0.12, minY: 5.2925, maxY: 5.3275 });
  }
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.43, 32).rotateX(-Math.PI / 2), M.light);
  marker.name = 'MOSAIC self-checkout marker'; marker.position.set(-5, 0.025, 4.35); group.add(marker);
  const growMarker = marker.clone(); growMarker.name = 'MOSAIC grow light marker'; growMarker.position.set(5, 0.025, 4.35); group.add(growMarker);
  for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length); mesh.name = 'MOSAIC architectural detail';
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix)); mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  }
  const light = new THREE.PointLight(0xfff2d8, 78, 24, 2); light.position.set(0, 4.8, 0); group.add(light);
  return { group, colliders, layerColliders, width: 20, depth: 21, height: 8.8,
    shelters: [roof, canopy].map(({ x, z, w, d, minY, maxY }) => ({ x, z, w, d, y: (minY + maxY) / 2, h: maxY - minY })),
    entrances: [{ axis: 'z', side: 1, offset: 9.2, width: 5.2 }],
    setNight(night) { eveningLight.emissiveIntensity = 0.45 + night * 0.65; } };
}

export function nearMosaicCheckout(position) {
  const x = MOSAIC_MARKET.x - position.x, z = MOSAIC_MARKET.z - position.z;
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.7 && Math.hypot(x + 5, z - 4.35) < 1.25;
}

export function nearMosaicGrow(position) {
  const x = MOSAIC_MARKET.x - position.x, z = MOSAIC_MARKET.z - position.z;
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.7 && Math.hypot(x - 5, z - 4.35) < 1.25;
}

export function createMosaicActivity() {
  const group = new THREE.Group(); group.name = 'MOSAIC scanner demonstration';
  group.position.set(MOSAIC_MARKET.x, 0, MOSAIC_MARKET.z); group.rotation.y = Math.PI;
  const packageMaterial = M.orange.clone();
  // shortcut: the moving sample is non-solid; add dynamic collision if it must block players.
  const product = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.27, 0.42), packageMaterial);
  product.name = 'MOSAIC moving sample'; product.position.set(-6.0, 1.255, 2.85); group.add(product);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.045, 0.3), M.cream);
  stripe.position.set(0, 0.03, 0); product.add(stripe);
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.012, 0.025), M.screen);
  beam.position.set(-5.8, 1.18, 2.85); beam.visible = false; group.add(beam);
  const modes = [
    { name: '育苗', color: 0x88d9bd }, { name: '生长', color: 0x91bffc }, { name: '成熟', color: 0xf6b994 },
  ];
  const growLight = new THREE.MeshBasicMaterial({ color: modes[0].color });
  const lights = new THREE.Group(); lights.name = 'MOSAIC cultivation lights'; group.add(lights);
  for (const y of [1.05, 1.55, 2.05, 2.55]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.055, 0.08), growLight);
    strip.position.set(5.1, y, -7.30); lights.add(strip);
  }
  const growScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.34), growLight);
  growScreen.position.set(5, 1.82, 2.41); group.add(growScreen);
  let growMode = 0;
  let running = false, elapsed = 0;
  group.visible = false;
  return {
    group,
    hint(position) { return nearMosaicCheckout(position) ? '自助收银台 · 按 E 扫码演示（模拟）'
      : nearMosaicGrow(position) ? '立体种植架 · 按 E 切换光谱演示（模拟）' : ''; },
    interact(position) {
      if (nearMosaicGrow(position)) {
        growMode = (growMode + 1) % modes.length; growLight.color.setHex(modes[growMode].color);
        return { message: `种植光谱：${modes[growMode].name}（模拟）` };
      }
      if (running) return { message: '扫码演示进行中（模拟）' };
      running = true; elapsed = 0; beam.visible = true; product.position.x = -6;
      return { message: '扫码演示开始（模拟）' };
    },
    update(delta, visible) {
      group.visible = visible;
      if (!running) return;
      elapsed = Math.min(3, elapsed + delta);
      product.position.x = -6 + Math.min(elapsed / 2, 1) * 2.05;
      if (elapsed === 3) { running = false; beam.visible = false; }
    },
  };
}
