import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const GRID_STATION = { x: 112.5, z: 832.5, entranceX: 112.5, entranceZ: 822.25 };
export const GRID_NAVIGATION_AREAS = [{ minX: 111, maxX: 159, minZ: 817, maxZ: 824 }];
export const GRID_NAVIGATION_ROUTES = [[
  { x: 112.5, z: 822.25, height: 0 }, { x: 112.5, z: 818.5, height: 0 },
  { x: 157.5, z: 818.5, height: 0 }, { x: 157.5, z: 822.25, height: 0 },
]];

const podium = { x: 0, z: 0, w: 19.2, d: 18.8, minY: 5.2, maxY: 5.5 };
const canopy = { x: 1.6, z: 10.15, w: 9, d: 3, minY: 3.672, maxY: 4.03 };
const tiers = [
  { x: -2, z: -1, w: 12, d: 13, minY: 5.5, maxY: 17 },
  { x: -2, z: -2, w: 9, d: 10, minY: 17, maxY: 24 },
];
const solarRoof = { x: -2, z: -2, w: 8.8, d: 9.6, minY: 24, maxY: 24.17 };
const ringBase = { x: -2, z: 2.55, w: 0.5, d: 0.5, minY: 24, maxY: 24.32 };
const ringLink = { x: -2, z: 2.55, w: 2.8, d: 0.12, minY: 25.75, maxY: 25.85 };
const ringNode = { x: -2, z: 2.55, w: 0.7, d: 0.7, minY: 25.45, maxY: 26.15 };
const ringSegments = Array.from({ length: 16 }, (_, index) => {
  const a = index * Math.PI / 8, b = (index + 1) * Math.PI / 8;
  const x1 = -2 + Math.cos(a) * 1.4, x2 = -2 + Math.cos(b) * 1.4;
  const y1 = 25.8 + Math.sin(a) * 1.4, y2 = 25.8 + Math.sin(b) * 1.4;
  return { x: (x1 + x2) / 2, z: 2.55, w: Math.abs(x2 - x1) + 0.18, d: 0.18,
    minY: Math.min(y1, y2) - 0.09, maxY: Math.max(y1, y2) + 0.09 };
});
const toWorld = ({ x, z, w, d, minY, maxY }) => ({
  minX: GRID_STATION.x - x - w / 2, maxX: GRID_STATION.x - x + w / 2,
  minZ: GRID_STATION.z - z - d / 2, maxZ: GRID_STATION.z - z + d / 2, minY, maxY,
});
export const GRID_ROOFS = [podium, canopy].map(toWorld);
export const GRID_SKY = [...tiers, solarRoof, ringBase, ringLink, ringNode, ...ringSegments].map(toWorld);

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
const RING = new THREE.TorusGeometry(1.4, 0.08, 8, 32);
const SPHERE = new THREE.SphereGeometry(0.5, 12, 8);
const M = {
  floor: new THREE.MeshStandardMaterial({ color: 0xc6d0c9, roughness: 0.82 }),
  seam: new THREE.MeshStandardMaterial({ color: 0x92a69d, roughness: 0.85 }),
  stone: new THREE.MeshStandardMaterial({ color: 0xe1e3d8, roughness: 0.75 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x314c4d, metalness: 0.7, roughness: 0.33 }),
  shell: new THREE.MeshStandardMaterial({ color: 0x3c5b5c, metalness: 0.62, roughness: 0.34 }),
  panel: new THREE.MeshStandardMaterial({ color: 0x6d8982, metalness: 0.48, roughness: 0.34 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xc2ded0, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false, roughness: 0.22 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x1b3031, metalness: 0.5, roughness: 0.42 }),
  solar: new THREE.MeshStandardMaterial({ color: 0x183d51, metalness: 0.44, roughness: 0.26 }),
  copper: new THREE.MeshStandardMaterial({ color: 0xc18851, metalness: 0.7, roughness: 0.32 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xc6d1ca, metalness: 0.75, roughness: 0.3 }),
  black: new THREE.MeshStandardMaterial({ color: 0x142526, metalness: 0.3, roughness: 0.48 }),
  light: new THREE.MeshStandardMaterial({ color: 0xc8fff0, emissive: 0x74dfbc, emissiveIntensity: 0.45 }),
};

function label(title, subtitle, width, height) {
  const canvas = document.createElement('canvas'); canvas.height = 160; canvas.width = Math.ceil(160 * width / height);
  const ctx = canvas.getContext('2d'); if (!ctx) throw new Error(`能源调度站无法创建标识：${title}`);
  ctx.fillStyle = '#27483f'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center'; ctx.fillStyle = '#eff9ef'; ctx.font = 'bold 52px sans-serif'; ctx.fillText(title, canvas.width / 2, 70);
  ctx.fillStyle = '#c0dfc8'; ctx.font = '22px sans-serif'; ctx.fillText(subtitle, canvas.width / 2, 124);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
}

export function createGridStation() {
  const group = new THREE.Group(), colliders = [], layerColliders = [], batches = new Map(), anchor = new THREE.Object3D();
  group.name = 'GRID energy dispatch station';
  const evening = M.light.clone();
  const occupied = new THREE.MeshStandardMaterial({ color: 0x788c78, emissive: 0xc4a66c, emissiveIntensity: 0, metalness: 0.4, roughness: 0.4 });
  function part(geometry, material, x, y, z, w, h, d) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry); if (!materials.has(material)) materials.set(material, []);
    anchor.position.set(x, y, z); anchor.rotation.set(0, 0, 0); anchor.scale.set(w, h, d); anchor.updateMatrix();
    materials.get(material).push(anchor.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d) => part(BOX, material, x, y, z, w, h, d);
  function named(name, geometry, material, x, y, z, w, h, d) {
    const mesh = new THREE.Mesh(geometry, material); mesh.name = `GRID ${name}`;
    mesh.position.set(x, y, z); mesh.scale.set(w, h, d); mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh); return mesh;
  }
  function solid(x, z, w, d, top) {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      kind: 'building', cameraMaxY: top, flightMaxY: top, walkMaxY: top });
  }
  function layer({ x, z, w, d, minY, maxY }) {
    layerColliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind: 'building' });
  }
  function sign(title, subtitle, x, y, z, w, h) {
    const face = label(title, subtitle, w, h); face.name = `GRID sign ${title}`;
    face.position.set(x, y, z); group.add(face);
  }

  box(M.floor, 0, -0.025, 0, 19, 0.05, 19);
  for (const x of [-8, -4, 0, 4, 8]) box(M.seam, x, 0.008, 0, 0.018, 0.01, 18);
  for (const z of [-8, -4, 0, 4, 8]) box(M.seam, 0, 0.012, z, 18, 0.01, 0.018);
  for (const x of [-5.75, 5.75]) {
    box(M.stone, x, 0.3, 9, 6.9, 0.6, 0.24);
    box(M.glass, x, 2.65, 9, 6.8, 4.1, 0.08);
    const mullions = x < 0 ? [-3.4, -1.7, 0, 1.7, 3.4] : [-3.4, -0.85, 1.7, 3.4];
    for (const dx of mullions) box(M.frame, x + dx, 2.6, 9, 0.12, 5.2, 0.16);
    solid(x, 9, 6.9, 0.3, 5.2);
  }
  for (const x of [-8.4, -7.1, -5.8, -4.5, -3.2]) box(M.copper, x, 2.6, 9.08, 0.1, 4.4, 0.08);
  for (const y of [1.1, 2.2, 3.3]) box(M.metal, 5.75, y, 9.09, 6.6, 0.06, 0.1);
  for (const x of [-2.3, 2.3]) {
    box(M.metal, x, 1.9, 9.02, 0.13, 3.8, 0.22);
    layer({ x, z: 9.02, w: 0.14, d: 0.25, minY: 0, maxY: 3.8 });
  }
  box(M.dark, 0, 4.5, 9.1, 18.4, 1.4, 0.24);
  layer({ x: 0, z: 9.1, w: 18.4, d: 0.28, minY: 3.8, maxY: 5.2 });
  sign('GRID / 城市能源调度站', 'MICROGRID  ·  STORAGE  ·  CITY', 0, 4.51, 9.24, 15.8, 0.8);
  named('porch roof', BOX, M.frame, 1.6, 3.82, 10.15, 9, 0.24, 3);
  box(evening, 1.6, 3.686, 10.15, 8.2, 0.028, 2.7);
  for (const x of [-2.65, 5.85]) {
    named(`porch post ${x}`, BOX, M.frame, x, 1.85, 11.4, 0.2, 3.7, 0.2);
    solid(x, 11.4, 0.2, 0.2, 3.7);
  }
  for (const x of [-1.6, 0.5, 2.6, 4.7]) {
    named(`porch solar panel ${x}`, BOX, M.solar, x, 3.98, 10.15, 1.85, 0.08, 2.5);
    box(M.metal, x, 4.025, 10.15, 1.75, 0.01, 0.035);
  }
  for (const side of [-1, 1]) {
    box(M.stone, side * 9, 0.3, 0, 0.24, 0.6, 18);
    box(M.glass, side * 9, 2.65, 0, 0.08, 4.1, 18);
    for (const z of [-8.9, -6, -3, 0, 3, 6, 8.9]) box(M.frame, side * 9, 2.6, z, 0.17, 5.2, 0.12);
    box(M.frame, side * 9, 5.1, 0, 0.24, 0.2, 18);
    solid(side * 9, 0, 0.32, 18, 5.2);
  }
  box(M.stone, 0, 2.6, -9, 18, 5.2, 0.24); solid(0, -9, 18, 0.32, 5.2);
  named('podium roof', BOX, M.frame, 0, 5.35, 0, 19.2, 0.3, 18.8);
  for (const volume of [podium, canopy, ...tiers, solarRoof, ringBase, ringLink, ringNode, ...ringSegments]) layer(volume);

  for (const [index, tier] of tiers.entries()) {
    const { x, z, w, d, minY, maxY } = tier;
    named(`tower tier ${index + 1}`, BOX, M.shell, x, (minY + maxY) / 2, z, w - 0.2, maxY - minY, d - 0.2);
    const floors = index ? 2 : 4, floorHeight = (maxY - minY) / floors;
    for (let floor = 0; floor < floors; floor += 1) {
      const y = minY + (floor + 0.5) * floorHeight;
      for (const side of [-1, 1]) {
        for (let panel = 0; panel < 5; panel += 1) {
          const px = x - w / 2 + (panel + 0.5) * w / 5;
          box((floor + panel + index) % 6 === 0 ? occupied : M.panel, px, y, z + side * (d / 2 - 0.04), w / 5 - 0.14, floorHeight - 0.2, 0.08);
        }
        for (let panel = 0; panel < 4; panel += 1) {
          const pz = z - d / 2 + (panel + 0.5) * d / 4;
          box((floor + panel * 2 + index) % 7 === 0 ? occupied : M.panel, x + side * (w / 2 - 0.04), y, pz, 0.08, floorHeight - 0.2, d / 4 - 0.14);
        }
        box(M.metal, x, minY + (floor + 1) * floorHeight - 0.05, z + side * (d / 2 - 0.04), w, 0.08, 0.08);
        box(M.metal, x + side * (w / 2 - 0.04), minY + (floor + 1) * floorHeight - 0.05, z, 0.08, 0.08, d);
      }
    }
    for (const side of [-1, 1]) for (const corner of [-1, 1]) {
      box(M.frame, x + side * (w / 2 - 0.1), (minY + maxY) / 2, z + corner * (d / 2 - 0.1), 0.2, maxY - minY, 0.2);
    }
  }
  for (const x of [-5, -2, 1]) for (const z of [-5, -2, 1]) {
    named(`solar panel ${x} ${z}`, BOX, M.solar, x, 24.08, z, 2.45, 0.16, 2.4);
    box(M.metal, x, 24.165, z, 2.3, 0.01, 0.035);
    box(M.metal, x, 24.165, z, 0.035, 0.01, 2.25);
  }
  named('energy ring base', BOX, M.frame, -2, 24.16, 2.55, 0.5, 0.32, 0.5);
  named('energy ring', RING, M.copper, -2, 25.8, 2.55, 1, 1, 1);
  named('energy ring crossbar', BOX, M.metal, -2, 25.8, 2.55, 2.8, 0.1, 0.12);
  named('energy ring core', SPHERE, evening, -2, 25.8, 2.55, 0.7, 0.7, 0.7);
  for (const x of [-7.8, -7.05, -6.3]) {
    box(M.copper, x, 11.2, 5.48, 0.14, 10.8, 0.08);
    layer({ x, z: 5.48, w: 0.14, d: 0.08, minY: 5.8, maxY: 16.6 });
  }
  box(evening, 3.9, 11.2, 5.48, 0.12, 10.8, 0.08);
  layer({ x: 3.9, z: 5.48, w: 0.12, d: 0.08, minY: 5.8, maxY: 16.6 });

  for (const [name, x] of [['storage cabinet', -6], ['switchgear cabinet', 6]]) {
    named(`${name} base`, BOX, M.frame, x, 0.18, -5.5, 2.4, 0.36, 2.1);
    named(name, BOX, M.dark, x, 1.75, -5.5, 2.2, 2.8, 1.9);
    for (let slot = 0; slot < 6; slot += 1) {
      const y = 0.65 + slot * 0.39;
      box(M.shell, x, y, -4.54, 1.92, 0.28, 0.035);
      box(M.metal, x - 0.15, y, -4.515, 1.0, 0.025, 0.016);
      box(evening, x + 0.68, y, -4.51, 0.07, 0.07, 0.02);
    }
    solid(x, -5.5, 2.5, 2.2, 3.2);
  }
  sign('城市微电网 / 模拟', 'SUPPLY  ·  STORAGE  ·  DEMAND', 0, 4.05, -8.86, 7, 0.55);
  named('display base', BOX, M.frame, 0, 0.5, -0.8, 5.3, 1.0, 3.7);
  named('display top', BOX, M.stone, 0, 1.04, -0.8, 5.6, 0.08, 4.0);
  for (const [x, z, h] of [[-1.9, 0.1, 0.5], [-0.9, 0.2, 0.75], [0.35, 0.15, 0.6], [1.55, 0.0, 0.85]]) {
    named(`city model ${x}`, BOX, M.shell, x, 1.08 + h / 2, z, 0.55, h, 0.55);
    box(M.metal, x, 1.08 + h + 0.015, z, 0.55, 0.03, 0.55);
    for (const fraction of [0.25, 0.5, 0.75]) box(evening, x, 1.08 + h * fraction, z + 0.281, 0.43, 0.035, 0.012);
  }
  named('micro grid trunk', BOX, M.copper, 0, 1.0925, -0.8, 4.8, 0.025, 0.07);
  for (const x of [-1.8, -0.9, 0.35, 1.55]) named(`city model lead ${x}`, BOX, M.copper, x, 1.0925, -0.35, 0.07, 0.025, 0.9);
  for (const [name, x, z] of [['solar', -2.4, 0.76], ['wind', 2.35, 0.8]]) {
    named(`micro ${name} lead`, BOX, M.copper, x, 1.0925, (z - 0.8) / 2, 0.07, 0.025, Math.abs(z + 0.8));
  }
  named('micro solar foundation', BOX, M.frame, -2.4, 1.11, 0.76, 0.65, 0.06, 0.7);
  named('micro solar support', BOX, M.metal, -2.4, 1.25, 0.76, 0.08, 0.22, 0.08);
  const solar = named('micro solar panel', BOX, M.solar, -2.4, 1.4, 0.76, 0.6, 0.08, 0.72);
  solar.rotation.x = 0.16;
  for (const z of [-0.25, 0.25]) {
    const line = new THREE.Mesh(BOX, M.metal); line.position.set(0, 0.51, z); line.scale.set(0.94, 0.06, 0.025); solar.add(line);
  }
  for (const x of [-0.25, 0.25]) {
    const line = new THREE.Mesh(BOX, M.metal); line.position.set(x, 0.51, 0); line.scale.set(0.025, 0.06, 0.94); solar.add(line);
  }
  named('micro wind base', CYLINDER, M.frame, 2.35, 1.11, 0.8, 0.38, 0.06, 0.38);
  named('micro wind mast', CYLINDER, M.metal, 2.35, 1.515, 0.8, 0.08, 0.75, 0.08);
  named('micro wind nacelle', BOX, M.frame, 2.35, 1.9, 0.8, 0.16, 0.14, 0.32);
  solid(0, -0.8, 5.7, 4.1, 1.08);
  layer({ x: 0, z: -0.8, w: 5.7, d: 4.1, minY: 1.08, maxY: 2.3 });
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.43, 32).rotateX(-Math.PI / 2), M.light);
  marker.name = 'GRID simulation console marker'; marker.position.set(0, 0.025, 2.6); group.add(marker);
  for (const x of [-6, -2, 2, 6]) for (const z of [-6.5, 0, 6.5]) {
    box(evening, x, 5.13, z, 1.25, 0.04, 0.11);
    layer({ x, z, w: 1.25, d: 0.11, minY: 5.11, maxY: 5.15 });
  }
  for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length); mesh.name = 'GRID architectural detail';
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix)); mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  }
  const light = new THREE.PointLight(0xd5ffdb, 54, 22, 2); light.position.set(0, 4.8, 0); group.add(light);
  return { group, colliders, layerColliders, width: 19.2, depth: 23.3, height: 27.28,
    shelters: [podium, canopy].map(({ x, z, w, d, minY, maxY }) => ({ x, z, w, d, y: (minY + maxY) / 2, h: maxY - minY })),
    entrances: [{ axis: 'z', side: 1, offset: 9, width: 4.6 }],
    setNight(night) { evening.emissiveIntensity = 0.45 + night * 0.9; occupied.emissiveIntensity = night * 0.55; } };
}

export function nearGridConsole(position) {
  const x = GRID_STATION.x - position.x, z = GRID_STATION.z - position.z;
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.7 && Math.hypot(x, z - 2.6) < 1.15;
}

export function createGridActivity() {
  const group = new THREE.Group(); group.name = 'GRID simulated energy dispatch';
  group.position.set(GRID_STATION.x, 0, GRID_STATION.z); group.rotation.y = Math.PI;
  const colors = [0x72e8bb, 0xffc578, 0x80c6ff], bars = [];
  for (const [index, x] of [-1.65, 0, 1.65].entries()) {
    const material = new THREE.MeshStandardMaterial({ color: colors[index], emissive: colors[index], emissiveIntensity: 0.5, metalness: 0.25, roughness: 0.38 });
    const bar = new THREE.Mesh(BOX, material); bar.name = `GRID simulated energy bar ${index + 1}`;
    bar.position.set(x, 1.25, -1.8); bar.scale.set(0.62, 0.34, 0.6); group.add(bar); bars.push(bar);
  }
  const pulse = new THREE.Mesh(BOX, new THREE.MeshBasicMaterial({ color: 0xc0ffde }));
  pulse.name = 'GRID simulated energy flow'; pulse.scale.set(0.22, 0.04, 0.12); pulse.position.set(-2, 1.13, -0.8); group.add(pulse);
  const rotor = new THREE.Group(); rotor.name = 'GRID micro wind rotor'; rotor.position.set(2.35, 1.9, 1); group.add(rotor);
  const hub = new THREE.Mesh(SPHERE, M.metal); hub.name = 'GRID micro wind hub'; hub.scale.setScalar(0.16); rotor.add(hub);
  for (let index = 0; index < 3; index += 1) {
    const angle = index * Math.PI * 2 / 3, blade = new THREE.Mesh(BOX, M.stone);
    blade.name = `GRID micro wind blade ${index + 1}`; blade.position.set(Math.cos(angle) * 0.16, Math.sin(angle) * 0.16, 0);
    blade.rotation.z = angle; blade.scale.set(0.3, 0.045, 0.03); rotor.add(blade);
  }
  const modes = [
    { name: '均衡', heights: [0.55, 0.55, 0.55] },
    { name: '储能', heights: [0.95, 0.72, 0.28] },
    { name: '高峰', heights: [0.35, 0.5, 1.05] },
  ];
  let mode = 0, time = 0;
  function sync(detailed) {
    group.visible = detailed;
    bars.forEach((bar, index) => { const height = modes[mode].heights[index]; bar.scale.y = height; bar.position.y = 1.08 + height / 2; });
  }
  sync(false);
  return {
    group,
    hint(position) { return nearGridConsole(position) ? `电网情景 · 按 E 切换模拟模式（${modes[mode].name}）` : ''; },
    interact() { mode = (mode + 1) % modes.length; sync(true); return { message: `模拟电网：${modes[mode].name}` }; },
    update(delta, detailed) { time += delta; pulse.position.x = -2 + (time % 4); rotor.rotation.z = time * 0.8; sync(detailed); },
  };
}
