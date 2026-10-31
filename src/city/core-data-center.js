import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const CORE_CENTER = { x: 157.5, z: 832.5, entranceX: 157.5, entranceZ: 822.25 };
export const CORE_NAVIGATION_AREAS = [{ minX: 156, maxX: 204, minZ: 817, maxZ: 824 }];
export const CORE_NAVIGATION_ROUTES = [[
  { x: 157.5, z: 822.25, height: 0 }, { x: 157.5, z: 818.5, height: 0 },
  { x: 202.5, z: 818.5, height: 0 }, { x: 202.5, z: 822.25, height: 0 },
]];

const podium = { x: 0, z: 0, w: 19.2, d: 18.8, minY: 5.2, maxY: 5.5 };
const canopy = { x: 0, z: 9.7, w: 8.2, d: 1.6, minY: 3.7, maxY: 3.94 };
const tiers = [
  { x: -0.5, z: -1, w: 17.2, d: 14.2, minY: 5.5, maxY: 20.5 },
  { x: 1, z: -1.5, w: 12.2, d: 11.2, minY: 20.5, maxY: 29.5 },
];
const coolers = [-2, 1, 4].map((x) => ({ x, z: -1.5, w: 2.2, d: 3, minY: 29.5, maxY: 30.8 }));
const toWorld = ({ x, z, w, d, minY, maxY }) => ({
  minX: CORE_CENTER.x - x - w / 2, maxX: CORE_CENTER.x - x + w / 2,
  minZ: CORE_CENTER.z - z - d / 2, maxZ: CORE_CENTER.z - z + d / 2, minY, maxY,
});
export const CORE_ROOFS = [podium, canopy].map(toWorld);
export const CORE_SKY = [...tiers, ...coolers].map(toWorld);

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
const PIPE_X = CYLINDER.clone().rotateZ(Math.PI / 2);
const PIPE_Z = CYLINDER.clone().rotateX(Math.PI / 2);
const M = {
  floor: new THREE.MeshStandardMaterial({ color: 0xb9c8c7, roughness: 0.84 }),
  seam: new THREE.MeshStandardMaterial({ color: 0x8c9f9f, roughness: 0.85 }),
  stone: new THREE.MeshStandardMaterial({ color: 0xd9dfd8, roughness: 0.75 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x1d333d, metalness: 0.58, roughness: 0.38 }),
  shell: new THREE.MeshStandardMaterial({ color: 0x284753, metalness: 0.6, roughness: 0.32 }),
  panel: new THREE.MeshStandardMaterial({ color: 0x426e78, metalness: 0.5, roughness: 0.3 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x35515a, metalness: 0.72, roughness: 0.3 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xbbcdcc, metalness: 0.78, roughness: 0.3 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xb8ddda, transparent: true, opacity: 0.23, side: THREE.DoubleSide, depthWrite: false, roughness: 0.2 }),
  screen: new THREE.MeshStandardMaterial({ color: 0x122e38, emissive: 0x0b3034, emissiveIntensity: 0.3, roughness: 0.36 }),
  cold: new THREE.MeshStandardMaterial({ color: 0x4bacae, metalness: 0.4, roughness: 0.38 }),
  warm: new THREE.MeshStandardMaterial({ color: 0xdb9a64, metalness: 0.45, roughness: 0.4 }),
  black: new THREE.MeshStandardMaterial({ color: 0x0e1d23, metalness: 0.38, roughness: 0.48 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x739c80, roughness: 0.85 }),
  light: new THREE.MeshStandardMaterial({ color: 0xd2fffa, emissive: 0x8de4dd, emissiveIntensity: 0.45 }),
};

function label(title, subtitle, width, height) {
  const canvas = document.createElement('canvas'); canvas.height = 160; canvas.width = Math.ceil(160 * width / height);
  const ctx = canvas.getContext('2d'); if (!ctx) throw new Error(`算力中心无法创建标识：${title}`);
  ctx.fillStyle = '#193b46'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center'; ctx.fillStyle = '#f0f8f1'; ctx.font = 'bold 52px sans-serif'; ctx.fillText(title, canvas.width / 2, 70);
  ctx.fillStyle = '#a8dbd5'; ctx.font = '22px sans-serif'; ctx.fillText(subtitle, canvas.width / 2, 124);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
}

export function createCoreCenter() {
  const group = new THREE.Group(), colliders = [], layerColliders = [], batches = new Map(), anchor = new THREE.Object3D();
  group.name = 'CORE urban data center';
  const evening = M.light.clone();
  const occupied = new THREE.MeshStandardMaterial({ color: 0x537d7d, emissive: 0xa47c54, emissiveIntensity: 0, metalness: 0.45, roughness: 0.35 });
  function part(geometry, material, x, y, z, w, h, d, rz = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry); if (!materials.has(material)) materials.set(material, []);
    anchor.position.set(x, y, z); anchor.rotation.set(0, 0, rz); anchor.scale.set(w, h, d); anchor.updateMatrix();
    materials.get(material).push(anchor.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d, rz = 0) => part(BOX, material, x, y, z, w, h, d, rz);
  function named(name, geometry, material, x, y, z, w, h, d) {
    const mesh = new THREE.Mesh(geometry, material); mesh.name = `CORE ${name}`;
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
  function pipe(material, axis, x, y, z, length, diameter = 0.12) {
    const w = axis === 'x' ? length : diameter, h = axis === 'y' ? length : diameter, d = axis === 'z' ? length : diameter;
    part(axis === 'x' ? PIPE_X : axis === 'z' ? PIPE_Z : CYLINDER, material, x, y, z, w, h, d);
    layer({ x, z, w, d, minY: y - h / 2, maxY: y + h / 2 });
  }
  function sign(title, subtitle, x, y, z, w, h) {
    const face = label(title, subtitle, w, h); face.name = `CORE sign ${title}`;
    face.position.set(x, y, z); group.add(face);
  }

  box(M.floor, 0, -0.025, 0, 19, 0.05, 19);
  for (const x of [-8, -4, 0, 4, 8]) box(M.seam, x, 0.008, 0, 0.018, 0.01, 18);
  for (const z of [-8, -4, 0, 4, 8]) box(M.seam, 0, 0.012, z, 18, 0.01, 0.018);
  for (const x of [-5.75, 5.75]) {
    box(M.stone, x, 0.3, 9, 6.9, 0.6, 0.24);
    box(M.glass, x, 2.65, 9, 6.8, 4.1, 0.08);
    for (const dx of [-3.4, 0, 3.4]) box(M.frame, x + dx, 2.6, 9, 0.12, 5.2, 0.16);
    solid(x, 9, 6.9, 0.3, 5.2);
  }
  for (const x of [-2.3, 2.3]) {
    box(M.steel, x, 1.9, 9.02, 0.13, 3.8, 0.22);
    layer({ x, z: 9.02, w: 0.14, d: 0.25, minY: 0, maxY: 3.8 });
  }
  box(M.dark, 0, 4.5, 9.1, 18.4, 1.4, 0.24);
  layer({ x: 0, z: 9.1, w: 18.4, d: 0.28, minY: 3.8, maxY: 5.2 });
  sign('CORE / 城市算力中心', 'COMPUTE  ·  COOLING  ·  CITY', 0, 4.51, 9.24, 15.8, 0.8);
  box(M.frame, 0, 3.82, 9.7, 8.2, 0.24, 1.6);
  box(evening, 0, 3.686, 9.7, 7.4, 0.028, 1.3);
  for (const side of [-1, 1]) {
    box(M.stone, side * 9, 0.3, 0, 0.24, 0.6, 18);
    box(M.glass, side * 9, 2.65, 0, 0.08, 4.1, 18);
    for (const z of [-8.9, -6, -3, 0, 3, 6, 8.9]) box(M.frame, side * 9, 2.6, z, 0.17, 5.2, 0.12);
    box(M.frame, side * 9, 5.1, 0, 0.24, 0.2, 18);
    solid(side * 9, 0, 0.32, 18, 5.2);
  }
  box(M.stone, 0, 2.6, -9, 18, 5.2, 0.24); solid(0, -9, 18, 0.32, 5.2);
  named('podium roof', BOX, M.frame, 0, 5.35, 0, 19.2, 0.3, 18.8);
  for (const volume of [podium, canopy, ...tiers, ...coolers]) layer(volume);

  for (const [index, tier] of tiers.entries()) {
    const { x, z, w, d, minY, maxY } = tier;
    named(`tower tier ${index + 1}`, BOX, M.shell, x, (minY + maxY) / 2, z, w - 0.2, maxY - minY, d - 0.2);
    const floors = index ? 3 : 5, floorHeight = (maxY - minY) / floors;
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
        box(M.steel, x, minY + (floor + 1) * floorHeight - 0.05, z + side * (d / 2 - 0.04), w, 0.08, 0.08);
        box(M.steel, x + side * (w / 2 - 0.04), minY + (floor + 1) * floorHeight - 0.05, z, 0.08, 0.08, d);
      }
    }
    for (const side of [-1, 1]) for (const corner of [-1, 1]) {
      box(M.frame, x + side * (w / 2 - 0.1), (minY + maxY) / 2, z + corner * (d / 2 - 0.1), 0.2, maxY - minY, 0.2);
    }
  }
  for (const x of [-8.7, -7.9, -7.1]) box(M.steel, x, 13, 6.04, 0.11, 14.8, 0.12);
  box(evening, 6.95, 13, 6.04, 0.12, 14.8, 0.12);
  for (const [index, unit] of coolers.entries()) {
    named(`roof cooler ${index + 1}`, BOX, M.frame, unit.x, 30.0, unit.z, 2.0, 1.0, 2.8);
    for (const z of [-2.45, -1.95, -1.45, -0.95, -0.45]) box(M.steel, unit.x, 30.05, z, 1.85, 0.06, 0.05);
  }

  const rackRows = [-6, 6], rackPositions = [-4.2, -1.5, 1.2, 3.9];
  for (const x of rackRows) for (const z of rackPositions) {
    named(`server cabinet ${x} ${z}`, BOX, M.dark, x, 1.25, z, 1.8, 2.5, 1.5);
    box(M.frame, x, 1.26, z + 0.758, 1.62, 2.28, 0.03);
    for (let slot = 0; slot < 8; slot += 1) {
      const y = 0.31 + slot * 0.26;
      box(M.black, x, y, z + 0.78, 1.44, 0.18, 0.025);
      box(M.steel, x - 0.1, y, z + 0.796, 0.86, 0.018, 0.008);
      box(evening, x + 0.55, y, z + 0.796, 0.06, 0.06, 0.008);
    }
    solid(x, z, 1.85, 1.55, 2.52);
  }
  named('cooling base', BOX, M.frame, 0, 0.3, -6.55, 5.2, 0.6, 2.0);
  for (const x of [-1.4, 1.4]) {
    named(`coolant vessel ${x}`, CYLINDER, M.steel, x, 1.55, -6.55, 0.9, 1.9, 0.9);
    part(CYLINDER, M.cold, x, 1.95, -6.55, 0.92, 0.07, 0.92);
    named(`coolant inlet ${x}`, CYLINDER, M.cold, x, 2.52, -6.55, 0.14, 0.12, 0.14);
  }
  named('coolant header', PIPE_X, M.cold, 0, 2.58, -6.55, 3.2, 0.16, 0.16);
  named('coolant pump', BOX, M.dark, 0, 0.85, -5.75, 0.8, 0.5, 0.5);
  named('pump conduit', PIPE_Z, M.warm, 0, 0.85, -6.15, 0.14, 0.14, 0.8);
  named('return manifold', PIPE_X, M.warm, 0, 0.85, -6.55, 3.2, 0.14, 0.14);
  solid(0, -6.55, 5.3, 2.12, 0.62);
  layer({ x: 0, z: -6.55, w: 5.3, d: 2.12, minY: 0.6, maxY: 2.7 });
  sign('液冷回路 / 示意', 'PUMP  ·  COOLANT  ·  COMPUTE', 0, 4.0, -8.86, 5.6, 0.55);

  // Separate supply and return lines run above the aisles and drop into each cabinet.
  pipe(M.cold, 'y', -1.56, (2.58 + 3.35) / 2, -6.55, 3.35 - 2.58);
  pipe(M.warm, 'y', 0, (0.85 + 3.1) / 2, -6.2, 3.1 - 0.85);
  pipe(M.cold, 'x', 0, 3.35, -6.55, 12.6);
  pipe(M.warm, 'x', 0, 3.1, -6.2, 11.4);
  for (const x of rackRows) {
    const side = Math.sign(x), supplyX = x + side * 0.3, returnX = x - side * 0.3;
    pipe(M.cold, 'z', supplyX, 3.35, (-6.55 + 3.9) / 2, 3.9 + 6.55);
    pipe(M.warm, 'z', returnX, 3.1, (-6.2 + 3.9) / 2, 3.9 + 6.2);
    for (const z of rackPositions) {
      pipe(M.cold, 'y', supplyX, (2.5 + 3.35) / 2, z, 3.35 - 2.5);
      pipe(M.warm, 'y', returnX, (2.5 + 3.1) / 2, z, 3.1 - 2.5);
      pipe(M.steel, 'y', supplyX, 2.56, z, 0.12, 0.19);
      pipe(M.steel, 'y', returnX, 2.56, z, 0.12, 0.19);
    }
    for (const z of [rackPositions[0], rackPositions.at(-1)]) {
      pipe(M.steel, 'y', supplyX, (3.35 + 5.2) / 2, z, 5.2 - 3.35, 0.06);
    }
  }

  named('operator desk', BOX, M.dark, 3.0, 0.52, 6, 2.5, 1.04, 1.2);
  named('operator top', BOX, M.stone, 3.0, 1.08, 6, 2.6, 0.08, 1.3);
  named('screen support', BOX, M.steel, 3.0, 1.34, 5.8, 0.12, 0.46, 0.12);
  named('screen housing', BOX, M.screen, 3.0, 1.67, 5.8, 1.4, 0.68, 0.14);
  for (const x of [2.45, 2.72, 2.99, 3.26, 3.53]) part(PIPE_Z, M.warm, x, 1.42, 5.88, 0.08, 0.08, 0.03);
  solid(3, 6, 2.6, 1.3, 1.12);
  layer({ x: 3, z: 5.84, w: 1.5, d: 0.35, minY: 1.12, maxY: 2.02 });
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.43, 32).rotateX(-Math.PI / 2), M.light);
  marker.name = 'CORE cooling console marker'; marker.position.set(0.75, 0.025, 5.7); group.add(marker);
  for (const x of [-6, -2, 2, 6]) for (const z of [-6.5, 0, 6.5]) {
    box(evening, x, 5.13, z, 1.25, 0.04, 0.11);
    layer({ x, z, w: 1.25, d: 0.11, minY: 5.11, maxY: 5.15 });
  }
  for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length); mesh.name = 'CORE architectural detail';
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix)); mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  }
  const light = new THREE.PointLight(0xc3ffff, 58, 22, 2); light.position.set(0, 4.8, 0); group.add(light);
  return { group, colliders, layerColliders, width: 19.2, depth: 20.4, height: 30.8,
    shelters: [podium, canopy].map(({ x, z, w, d, minY, maxY }) => ({ x, z, w, d, y: (minY + maxY) / 2, h: maxY - minY })),
    entrances: [{ axis: 'z', side: 1, offset: 9, width: 4.6 }],
    setNight(night) { evening.emissiveIntensity = 0.45 + night * 0.9; occupied.emissiveIntensity = night * 0.55; } };
}

export function nearCoreConsole(position) {
  const x = CORE_CENTER.x - position.x, z = CORE_CENTER.z - position.z;
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.7 && Math.hypot(x - 0.75, z - 5.7) < 1.25;
}

export function createCoreActivity() {
  const group = new THREE.Group(); group.name = 'CORE simulated cooling operation';
  group.position.set(CORE_CENTER.x, 0, CORE_CENTER.z); group.rotation.y = Math.PI;
  const rotors = [];
  for (const x of [-2, 1, 4]) {
    const rotor = new THREE.Group(); rotor.name = `CORE rooftop fan ${x}`; rotor.position.set(x, 30.57, -1.5); group.add(rotor);
    for (let i = 0; i < 4; i += 1) {
      const blade = new THREE.Mesh(BOX, M.steel); blade.rotation.y = i * Math.PI / 2; blade.position.set(Math.cos(i * Math.PI / 2) * 0.37, 0, Math.sin(i * Math.PI / 2) * 0.37); blade.scale.set(0.7, 0.035, 0.14); rotor.add(blade);
    }
    rotors.push(rotor);
  }
  const pulse = new THREE.Mesh(BOX, new THREE.MeshBasicMaterial({ color: 0x9efbf2 }));
  pulse.name = 'CORE coolant flow indicator'; pulse.scale.set(0.22, 0.04, 0.1); pulse.position.set(-1.3, 2.68, -6.55); group.add(pulse);
  const indicator = new THREE.Mesh(BOX, new THREE.MeshBasicMaterial({ color: 0x8cdbd2 }));
  indicator.name = 'CORE cooling mode indicator'; indicator.position.set(3, 1.69, 5.88); indicator.scale.set(0.95, 0.3, 0.02); group.add(indicator);
  let mode = 0, time = 0;
  function sync(detailed) { group.visible = detailed; indicator.material.color.setHex(mode ? 0xffc58d : 0x8cdbd2); }
  sync(false);
  return {
    group,
    hint(position) { return nearCoreConsole(position) ? `散热控制 · 按 E 切换模拟模式（${mode ? '增强' : '节能'}）` : ''; },
    interact() { mode = 1 - mode; sync(true); return { message: `模拟散热：${mode ? '增强模式' : '节能模式'}` }; },
    update(delta, detailed) {
      time += delta * (mode ? 2.2 : 0.8);
      for (const rotor of rotors) rotor.rotation.y = time;
      pulse.position.x = -1.3 + (time % 2.6);
      sync(detailed);
    },
  };
}
