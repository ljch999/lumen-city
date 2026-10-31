import * as THREE from 'three';

export const PAVILION_BASE = 0.08;
export const PAVILION_LEVEL = 4.2;
export const PAVILION_STEP = 0.15;
const FLIGHT_FRONT = 5.5;
const FLIGHT_BACK = -8.5;
const STAIR_LEFT = -10.7;
const STAIR_DIVIDER = -8;
const STAIR_RIGHT = -5.1;
const PAVILION_EDGE = 11.1;
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
const BALL = new THREE.SphereGeometry(1, 12, 8);
const M = {
  floor: new THREE.MeshStandardMaterial({ color: 0xbacbc4, roughness: 0.8 }),
  tile: new THREE.MeshStandardMaterial({ color: 0x819993, roughness: 0.84 }),
  concrete: new THREE.MeshStandardMaterial({ color: 0x9baaa4, roughness: 0.85 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x29444a, roughness: 0.45, metalness: 0.6 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xa5beb8, roughness: 0.34, metalness: 0.72 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xadd8d0, transparent: true, opacity: 0.28, depthWrite: false, roughness: 0.18, side: THREE.DoubleSide }),
  wood: new THREE.MeshStandardMaterial({ color: 0x9b8063, roughness: 0.82 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x263e43, roughness: 0.68 }),
  green: new THREE.MeshStandardMaterial({ color: 0x547e68, roughness: 0.98 }),
  screen: new THREE.MeshStandardMaterial({ color: 0x8de4d5, emissive: 0x55baa9, emissiveIntensity: 0.35, roughness: 0.48 }),
  light: new THREE.MeshStandardMaterial({ color: 0xe4f9e9, emissive: 0x9cebd7, emissiveIntensity: 0.24, roughness: 0.5 }),
  modelBlue: new THREE.MeshStandardMaterial({ color: 0x3f7894, roughness: 0.42, metalness: 0.42 }),
  modelAmber: new THREE.MeshStandardMaterial({ color: 0xe0a55a, roughness: 0.65 }),
};
let signMaterials, exhibitLabelMaterial;

// Each flight and intermediate landing has two vertically overlapping copies.
// The stepped support follows the actual treads; floor slabs leave the stairwell open.
export function futurePavilionSurface(x, z, referenceFeet) {
  if (Math.abs(x) > PAVILION_EDGE || Math.abs(z) > PAVILION_EDGE) return null;
  const candidates = [PAVILION_BASE];
  const stairwell = x >= STAIR_LEFT && x <= STAIR_RIGHT && z < FLIGHT_FRONT;
  if (!stairwell) candidates.push(PAVILION_BASE + PAVILION_LEVEL, PAVILION_BASE + PAVILION_LEVEL * 2);
  if (x >= STAIR_LEFT && x <= STAIR_RIGHT && z >= -PAVILION_EDGE && z <= FLIGHT_FRONT) {
    for (const level of [0, PAVILION_LEVEL]) {
      const base = PAVILION_BASE + level;
      if (z <= FLIGHT_BACK) candidates.push(base + PAVILION_LEVEL / 2);
      else if (x < STAIR_DIVIDER) {
        const tread = Math.min(14, Math.floor(FLIGHT_FRONT - z) + 1);
        candidates.push(base + tread * PAVILION_STEP);
      } else {
        const tread = Math.min(14, Math.floor(z - FLIGHT_BACK) + 1);
        candidates.push(base + PAVILION_LEVEL / 2 + tread * PAVILION_STEP);
      }
    }
  }
  const reachable = candidates.filter((height) => height <= referenceFeet + 0.2 + 1e-6);
  return reachable.length ? Math.max(...reachable) : null;
}

export function futurePavilionSlabs(centerX, centerZ) {
  const slabs = [];
  for (const y of [PAVILION_BASE + PAVILION_LEVEL, PAVILION_BASE + PAVILION_LEVEL * 2]) {
    slabs.push({ minX: centerX + STAIR_RIGHT, maxX: centerX + PAVILION_EDGE, minZ: centerZ - PAVILION_EDGE, maxZ: centerZ + PAVILION_EDGE, minY: y - 0.18, maxY: y });
    slabs.push({ minX: centerX + STAIR_LEFT, maxX: centerX + STAIR_RIGHT, minZ: centerZ + FLIGHT_FRONT, maxZ: centerZ + PAVILION_EDGE, minY: y - 0.18, maxY: y });
  }
  return slabs;
}

export function setFuturePavilionLighting(night) {
  M.screen.emissiveIntensity = 0.35 + night * 0.95;
  M.light.emissiveIntensity = 0.24 + night * 1.0;
  if (signMaterials) for (const material of signMaterials) material.emissiveIntensity = 0.18 + night * 0.75;
  if (exhibitLabelMaterial) exhibitLabelMaterial.emissiveIntensity = 0.18 + night * 0.65;
}

function signs() {
  if (signMaterials) return signMaterials;
  const labels = [
    ['NEXUS HOUSE', 'CITY  /  PEOPLE  /  TOMORROW'],
    ['01  CITY LAB', 'EXHIBITION  +  PUBLIC LOUNGE'],
    ['02  SKY DECK', 'ROOFTOP  +  CITY VIEWS'],
    ['MOBILITY NETWORK', 'CONNECTED STREETS FOR EVERYONE'],
    ['CLEAN ENERGY', 'A BRIGHTER URBAN FUTURE'],
    ['URBAN LIFE', 'PEOPLE MAKE THE CITY'],
  ];
  signMaterials = labels.map(([title, subtitle], index) => {
    const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('城市未来馆无法创建导览牌：Canvas 2D 不可用');
    ctx.fillStyle = '#193c43'; ctx.fillRect(0, 0, 1024, 256);
    ctx.fillStyle = index < 3 ? '#9fe8d7' : '#85d3c7'; ctx.fillRect(28, 26, 10, 204);
    ctx.fillStyle = '#dcf4e9'; ctx.font = 'bold 61px sans-serif'; ctx.fillText(title, 65, 111);
    ctx.fillStyle = '#a3d6c9'; ctx.font = '27px sans-serif'; ctx.fillText(subtitle, 67, 174);
    if (index > 2) { ctx.fillStyle = '#7bd6c3'; ctx.fillRect(68, 200, 245 + index * 35, 5); }
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.18, roughness: 0.7 });
  });
  return signMaterials;
}

function exhibitLabels() {
  if (exhibitLabelMaterial) return exhibitLabelMaterial;
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 384;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('城市未来馆无法创建展品说明：Canvas 2D 不可用');
  for (const [index, [title, detail]] of [
    ['01 / CITY', 'BUILDINGS + PUBLIC SPACE'],
    ['02 / MOBILITY', 'CONNECTED CITY STREETS'],
    ['03 / ENERGY', 'SUN + WIND FOR THE CITY'],
  ].entries()) {
    const top = index * 128;
    ctx.fillStyle = '#16353c'; ctx.fillRect(0, top, 512, 128);
    ctx.fillStyle = '#82d9c7'; ctx.fillRect(18, top + 18, 6, 90);
    ctx.fillStyle = '#e1f7ef'; ctx.font = 'bold 32px sans-serif'; ctx.fillText(title, 38, top + 58);
    ctx.fillStyle = '#a0d5cb'; ctx.font = '18px sans-serif'; ctx.fillText(detail, 40, top + 93);
  }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  exhibitLabelMaterial = new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.18, roughness: 0.7 });
  return exhibitLabelMaterial;
}

export function createFuturePavilion() {
  const group = new THREE.Group(), colliders = [], layerColliders = [], batches = new Map();
  const object = new THREE.Object3D();
  group.name = 'Nexus House public future pavilion';
  function part(geometry, material, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry);
    if (!materials.has(material)) materials.set(material, []);
    object.position.set(x, y, z); object.rotation.set(rx, ry, rz); object.scale.set(w, h, d); object.updateMatrix();
    materials.get(material).push(object.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d) => part(BOX, material, x, y, z, w, h, d);
  const round = (material, x, y, z, w, h, d) => part(CYLINDER, material, x, y, z, w, h, d);
  const angledBox = (material, x, y, z, w, h, d, rx, rz) => part(BOX, material, x, y, z, w, h, d, rx, 0, rz);
  function wall(x, z, w, d) {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, kind: 'building', cameraMaxY: 9.65, flightMaxY: 9.65 });
  }
  function layer(x, z, w, d, minY, maxY, kind = 'building') {
    layerColliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind });
  }
  function rail(x, z, w, d, y) {
    box(M.glass, x, y + 0.56, z, w, 1.04, d);
    box(M.metal, x, y + 1.1, z, w, 0.09, d);
    const count = Math.ceil(Math.max(w, d) / 2);
    for (let n = 0; n <= count; n += 1) {
      const f = n / count - 0.5;
      box(M.frame, x + (w > d ? f * w : 0), y + 0.55, z + (d > w ? f * d : 0), 0.08, 1.1, 0.08);
    }
  }
  function sign(material, x, y, z, width, height) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    mesh.position.set(x, y, z); group.add(mesh);
  }
  function exhibitLabel(x, index) {
    const geometry = new THREE.PlaneGeometry(1.72, 0.34);
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i += 1) uv.setY(i, (uv.getY(i) + 2 - index) / 3);
    const mesh = new THREE.Mesh(geometry, exhibitLabels());
    mesh.position.set(x, 0.79, 0.382); group.add(mesh);
  }
  function plant(x, z, y, size = 1) {
    round(M.concrete, x, y + 0.32 * size, z, 0.9 * size, 0.64 * size, 0.9 * size);
    box(M.wood, x, y + 0.95 * size, z, 0.12 * size, 0.8 * size, 0.12 * size);
    for (const [dx, dy, dz] of [[-0.25, 1.45, 0], [0.25, 1.48, 0], [0, 1.75, 0], [0, 1.45, -0.23]]) part(BALL, M.green, x + dx * size, y + dy * size, z + dz * size, 0.42 * size, 0.34 * size, 0.36 * size);
  }
  function bench(x, z, y) {
    box(M.wood, x, y + 0.47, z, 2.4, 0.16, 0.9);
    box(M.wood, x, y + 0.88, z - 0.36, 2.4, 0.7, 0.16);
    for (const dx of [-0.95, 0.95]) box(M.frame, x + dx, y + 0.22, z, 0.12, 0.44, 0.7);
    layer(x, z, 2.5, 1.0, y, y + 1.25, 'landmark');
  }

  // Public foyer, two real suspended slabs, and an open rooftop.
  box(M.tile, 0, 0.035, 0, 24.6, 0.07, 24.6);
  box(M.floor, 0, 0.055, 0, 22.2, 0.05, 22.2);
  for (const y of [PAVILION_BASE + PAVILION_LEVEL, PAVILION_BASE + 2 * PAVILION_LEVEL]) {
    box(M.concrete, 3, y - 0.09, 0, 16.2, 0.18, 22.2);
    box(M.concrete, -7.9, y - 0.09, 8.3, 5.6, 0.18, 5.6);
    for (const x of [-3, 0, 3, 6, 9]) box(M.tile, x, y + 0.006, 0, 0.018, 0.012, 22);
    for (const z of [-9, -6, -3, 0, 3, 6, 9]) box(M.tile, 3, y + 0.007, z, 16.1, 0.012, 0.018);
  }

  // Four switchback flights, with tread tops matching futurePavilionSurface.
  for (const level of [0, PAVILION_LEVEL]) {
    const base = PAVILION_BASE + level;
    for (let i = 0; i < 14; i += 1) {
      const y = base + (i + 1) * PAVILION_STEP;
      box(M.concrete, -9.35, (base + y) / 2, FLIGHT_FRONT - i - 0.5, 2.6, y - base, 1.0);
      box(M.metal, -9.35, y + 0.007, FLIGHT_FRONT - i - 0.98, 2.55, 0.014, 0.045);
      const top = base + PAVILION_LEVEL / 2 + (i + 1) * PAVILION_STEP;
      box(M.concrete, -6.55, (base + PAVILION_LEVEL / 2 + top) / 2, FLIGHT_BACK + i + 0.5, 2.8, top - base - PAVILION_LEVEL / 2, 1.0);
      box(M.metal, -6.55, top + 0.007, FLIGHT_BACK + i + 0.98, 2.75, 0.014, 0.045);
    }
    box(M.concrete, -7.9, base + PAVILION_LEVEL / 2 - 0.09, -9.8, 5.6, 0.18, 2.6);
  }

  // Glazed stair enclosure preserves the stair opening at the south landing.
  box(M.glass, -5.1, 4.3, -2.8, 0.09, 8.4, 16.6);
  box(M.glass, -8, 4.3, -1.5, 0.09, 8.4, 14.0);
  for (const x of [-8, -5.1]) for (const z of [-8.3, -4.9, -1.5, 1.9, 5.3]) box(M.frame, x, 4.25, z, 0.09, 8.5, 0.09);
  rail(-5.1, -2.8, 0.12, 16.6, PAVILION_BASE + 2 * PAVILION_LEVEL);
  rail(-8, -1.5, 0.12, 14.0, PAVILION_BASE + 2 * PAVILION_LEVEL);
  wall(-5.1, -2.8, 0.14, 16.6); wall(-8, -1.5, 0.14, 14.0);

  // Perimeter glazing, with a genuinely open street entrance at ground level.
  for (const x of [-11.1, 11.1]) {
    box(M.glass, x, 4.28, 0, 0.08, 8.4, 22.2);
    wall(x, 0, 0.16, 22.2);
    for (let z = -10; z <= 10; z += 2.5) box(M.frame, x, 4.3, z, 0.15, 8.6, 0.12);
    rail(x, 0, 0.14, 22.2, PAVILION_BASE + 2 * PAVILION_LEVEL);
  }
  box(M.glass, 0, 4.28, -11.1, 22.2, 8.4, 0.08); wall(0, -11.1, 22.2, 0.16);
  rail(0, -11.1, 22.2, 0.14, PAVILION_BASE + 2 * PAVILION_LEVEL);
  for (const side of [-1, 1]) {
    box(M.glass, side * 6.55, 4.28, 11.1, 9.1, 8.4, 0.08);
    wall(side * 6.55, 11.1, 9.1, 0.16);
  }
  box(M.glass, 0, 6.38, 11.1, 4, 4.2, 0.08);
  layer(0, 11.1, 4, 0.16, PAVILION_BASE + PAVILION_LEVEL, 9.65);
  rail(0, 11.1, 22.2, 0.14, PAVILION_BASE + 2 * PAVILION_LEVEL);
  for (let x = -10; x <= 10; x += 2.5) {
    box(M.frame, x, 4.3, -11.1, 0.12, 8.6, 0.15);
    box(M.frame, x, x === 0 ? 6.4 : 4.3, 11.1, 0.12, x === 0 ? 4.4 : 8.6, 0.15);
  }
  for (const y of [0.2, 4.28, 8.5]) {
    box(M.frame, 0, y, -11.1, 22.3, 0.16, 0.18);
    if (y === 0.2) for (const side of [-1, 1]) box(M.frame, side * 6.55, y, 11.1, 9.1, 0.16, 0.18);
    else box(M.frame, 0, y, 11.1, 22.3, 0.16, 0.18);
    for (const x of [-11.1, 11.1]) box(M.frame, x, y, 0, 0.18, 0.16, 22.3);
  }
  // Keep the entrance header above the visitor's head.
  box(M.frame, 0, 3.55, 11.45, 5.2, 0.18, 1.2);
  box(M.light, 0, 3.44, 11.45, 4.8, 0.035, 1.0);
  sign(signs()[0], 0, 3.9, 11.75, 5.2, 1.05);

  // Ground-floor reception and tactile city exhibits.
  box(M.wood, 4.1, 0.56, -6.5, 4.2, 1.12, 1.25);
  box(M.floor, 4.1, 1.16, -6.5, 4.4, 0.1, 1.4);
  box(M.screen, 4.1, 0.34, -5.84, 3.6, 0.06, 0.03);
  layer(4.1, -6.5, 4.4, 1.4, 0, 1.3, 'landmark');
  for (const [index, x] of [0, 4, 8].entries()) {
    box(M.frame, x, 0.56, -0.5, 2.2, 1.12, 1.75);
    box(M.screen, x, 1.14, -0.5, 2.05, 0.06, 1.6);
    box(M.concrete, x, 1.18, -0.5, 1.94, 0.02, 1.44);
    exhibitLabel(x, index);
    layer(x, -0.5, 2.3, 1.85, 0, 2.0, 'landmark');
  }

  // A miniature mixed-use district, with streets, trees and distinct tower silhouettes.
  box(M.frame, 0, 1.195, -0.5, 1.88, 0.01, 0.18);
  box(M.frame, 0.1, 1.196, -0.5, 0.18, 0.01, 1.38);
  for (const [x, z, width, depth, height] of [[-0.58, -0.83, 0.35, 0.31, 0.47], [-0.25, -0.18, 0.31, 0.29, 0.67], [0.54, -0.81, 0.36, 0.30, 0.39]]) {
    box(M.modelBlue, x, 1.20 + height / 2, z, width, height, depth);
    box(M.metal, x, 1.205 + height, z, width + 0.025, 0.025, depth + 0.025);
    for (let y = 1.27; y < 1.20 + height - 0.05; y += 0.10) {
      box(M.light, x, y, z + depth / 2 + 0.002, width * 0.76, 0.018, 0.006);
    }
  }
  for (const [x, z] of [[-0.77, 0.02], [0.72, -0.10], [0.72, -1.08]]) {
    round(M.wood, x, 1.26, z, 0.024, 0.12, 0.024);
    part(BALL, M.green, x, 1.36, z, 0.09, 0.09, 0.09);
  }

  // A street and transit model with marked crossings and two different vehicles.
  box(M.frame, 4, 1.195, -0.5, 1.88, 0.01, 0.48);
  box(M.frame, 4.05, 1.196, -0.5, 0.36, 0.01, 1.38);
  for (const x of [3.25, 3.50, 4.55, 4.80]) box(M.light, x, 1.202, -0.5, 0.12, 0.008, 0.018);
  for (const x of [3.82, 3.94, 4.06, 4.18]) box(M.light, x, 1.203, -0.96, 0.055, 0.008, 0.20);
  for (const [x, z, material, length] of [[3.54, -0.61, M.modelAmber, 0.38], [4.55, -0.38, M.modelBlue, 0.52]]) {
    box(material, x, 1.27, z, length, 0.13, 0.19);
    box(M.dark, x, 1.35, z, length * 0.58, 0.06, 0.17);
    for (const dx of [-length * 0.3, length * 0.3]) for (const dz of [-0.10, 0.10]) box(M.dark, x + dx, 1.235, z + dz, 0.08, 0.065, 0.035);
  }
  box(M.metal, 4.70, 1.32, -1.05, 0.55, 0.23, 0.12);
  box(M.light, 4.70, 1.45, -1.05, 0.65, 0.025, 0.20);

  // Rooftop solar panels, storage cabinets and a small wind turbine.
  for (const x of [7.42, 7.94]) for (const z of [-0.92, -0.47]) {
    box(M.metal, x, 1.245, z, 0.03, 0.11, 0.03);
    angledBox(M.modelBlue, x, 1.31, z, 0.44, 0.025, 0.32, -0.25, 0);
    angledBox(M.light, x, 1.326, z, 0.025, 0.008, 0.31, -0.25, 0);
  }
  for (const z of [-0.91, -0.53]) {
    box(M.metal, 8.56, 1.30, z, 0.25, 0.22, 0.25);
    box(M.screen, 8.56, 1.32, z + 0.127, 0.15, 0.04, 0.006);
  }
  round(M.metal, 8.55, 1.45, 0.03, 0.04, 0.50, 0.04);
  for (let i = 0; i < 3; i += 1) {
    const angle = i * Math.PI * 2 / 3;
    angledBox(M.light, 8.55 - Math.sin(angle) * 0.115, 1.70 + Math.cos(angle) * 0.115, 0.055, 0.035, 0.23, 0.025, 0, angle);
  }
  part(BALL, M.metal, 8.55, 1.70, 0.07, 0.045, 0.045, 0.045);
  plant(-3.4, -8.9, PAVILION_BASE); plant(9.5, 8.4, PAVILION_BASE);
  layer(-3.4, -8.9, 0.95, 0.95, 0, 2.0, 'landmark');
  layer(9.5, 8.4, 0.95, 0.95, 0, 2.0, 'landmark');
  for (const x of [-2.5, 2.0, 6.5]) for (const z of [-8, 3, 8]) box(M.light, x, 4.04, z, 2.0, 0.035, 0.16);

  // First-floor gallery, roof seating, planters and a view across the city.
  for (const [index, x] of [-2, 3, 8].entries()) sign(signs()[index + 3], x, 6.5, -10.98, 4.0, 1.0);
  sign(signs()[1], 0, 7.5, 10.99, 3.8, 0.8);
  sign(signs()[2], -2.3, 7.2, 5.3, 2.8, 0.6);
  bench(2.2, 2.0, PAVILION_BASE + PAVILION_LEVEL);
  bench(7.5, 5.0, PAVILION_BASE + PAVILION_LEVEL);
  plant(8.8, -7.6, PAVILION_BASE + PAVILION_LEVEL, 0.8);
  for (const x of [-2, 3, 8]) for (const z of [-7, 0, 7]) box(M.light, x, 8.25, z, 2.0, 0.035, 0.16);
  const roof = PAVILION_BASE + 2 * PAVILION_LEVEL;
  bench(1.6, -7.7, roof); bench(7.5, -7.7, roof); bench(7.5, 6.5, roof);
  for (const [x, z] of [[-2.7, -8.4], [9, -2.3], [9, 8.6]]) { plant(x, z, roof, 0.85); layer(x, z, 1, 1, roof, roof + 1.8, 'landmark'); }
  for (const x of [-3.4, 10.4]) for (const z of [-4, 4]) box(M.frame, x, roof + 1.5, z, 0.14, 3, 0.14);
  for (const z of [-4, 4]) box(M.frame, 3.5, roof + 3, z, 14, 0.16, 0.16);
  for (const x of [-3, 0, 3, 6, 9]) box(M.metal, x, roof + 3, 0, 0.09, 0.10, 8.0);
  box(M.screen, 10.25, roof + 0.75, 0, 0.13, 1.5, 4.5);
  layer(10.25, 0, 0.2, 4.5, roof, roof + 1.6, 'landmark');

  for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    mesh.receiveShadow = true; mesh.castShadow = material !== M.glass; group.add(mesh);
  }
  return { group, colliders, layerColliders, width: 24.6, depth: 24.6, height: 11.6,
    shelters: [{ x: 3, y: 8.39, z: 0, w: 16.2, h: 0.18, d: 22.2 }, { x: -7.9, y: 8.39, z: 8.3, w: 5.6, h: 0.18, d: 5.6 }],
    entrances: [{ axis: 'z', side: 1, offset: 11.1, width: 4.0 }] };
}

export function createFuturePavilionProxy() {
  const box = (palette, x, y, z, w, h, d) => ({ shape: 'box', palette, x, y, z, w, h, d });
  return [box('forecourt', 0, 0.04, 0, 24.6, 0.08, 24.6),
    box('glass', 0, 4.28, 0, 22.2, 8.4, 22.2),
    box('roof', 0, 4.2, 0, 22.3, 0.18, 22.3), box('roof', 0, 8.4, 0, 22.3, 0.18, 22.3),
    box('innovationAccent', 0, 3.9, 11.35, 5.2, 0.65, 0.18),
    box('roof', 3.5, 11.48, 0, 14, 0.14, 8)];
}
