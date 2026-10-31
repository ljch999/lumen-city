import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const PLUVIA_CENTER = { x: 67.5, z: 787.5, entranceX: 67.5, entranceZ: 797.75 };
export const PLUVIA_NAVIGATION_AREAS = [{ minX: 49, maxX: 69, minZ: 796, maxZ: 824 }];
export const PLUVIA_NAVIGATION_ROUTES = [[
  { x: 67.5, z: 797.75, height: 0 }, { x: 67.5, z: 800, height: 0 },
  { x: 50.5, z: 800, height: 0 }, { x: 50.5, z: 820, height: 0 },
  { x: 67.5, z: 820, height: 0 }, { x: 67.5, z: 822.25, height: 0 },
]];
export const PLUVIA_TANKS = [
  { x: -4.35, z: 0, radius: 2.3, top: 15.2 },
  { x: 4.35, z: 0, radius: 2.0, top: 17.2 },
];
const slab = { x: 0, z: 0, w: 18.4, d: 18.4, minY: 4.85, maxY: 5.1 };
const canopy = { x: 0, z: -9.75, w: 7.2, d: 1.7, minY: 3.4, maxY: 3.62 };
const canopyLight = { x: 0, z: -9.75, w: 6.5, d: 1.35, minY: 3.37, maxY: 3.4 };
const overheadPipe = { x: 0.15, z: 0, w: 4.44, d: 0.18, minY: 7.11, maxY: 7.29 };
function circleSections(x, z, radius, minY, maxY) {
  const count = Math.ceil(radius * 2 / 0.075);
  return Array.from({ length: count }, (_, i) => {
    const low = -radius + 2 * radius * i / count, high = -radius + 2 * radius * (i + 1) / count;
    const nearest = low <= 0 && high >= 0 ? 0 : Math.min(Math.abs(low), Math.abs(high));
    const half = Math.sqrt(Math.max(0, radius * radius - nearest * nearest));
    return { x, z: z + (low + high) / 2, w: 2 * half, d: high - low, minY, maxY };
  });
}
const ribs = PLUVIA_TANKS.flatMap((tank) => Array.from({ length: 12 }, (_, index) => {
  const angle = index * Math.PI / 6, radius = tank.radius + 0.02;
  return { x: tank.x + Math.sin(angle) * radius, z: tank.z + Math.cos(angle) * radius,
    y: 8.6, w: 0.12, h: 4.8, d: 0.12, angle };
}));
function ribVolume({ x, y, z, w, h, d, angle }) {
  const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle));
  return { x, z, w: c * w + s * d, d: s * w + c * d, minY: y - h / 2, maxY: y + h / 2 };
}
const tankVolumes = PLUVIA_TANKS.flatMap(({ x, z, radius, top }) => [
  ...circleSections(x, z, radius, 5.1, top - 0.2),
  ...circleSections(x, z, radius + 0.12, top - 0.2, top),
  ...circleSections(x, z, 0.12, top, top + 1.0),
  { x, z, w: 0.34, d: 0.34, minY: top + 1.0, maxY: top + 1.34 },
]);
const worldBox = ({ x, z, w, d, minY, maxY }) => ({
  minX: PLUVIA_CENTER.x - x - w / 2, maxX: PLUVIA_CENTER.x - x + w / 2,
  minZ: PLUVIA_CENTER.z - z - d / 2, maxZ: PLUVIA_CENTER.z - z + d / 2, minY, maxY,
});
export const PLUVIA_ROOFS = [slab, canopy].map(worldBox);
export const PLUVIA_VOLUMES = [slab, canopy, canopyLight, overheadPipe, ...tankVolumes, ...ribs.map(ribVolume)].map(worldBox);

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 32);
const PIPE_X = CYLINDER.clone().rotateZ(Math.PI / 2);
const PIPE_Z = CYLINDER.clone().rotateX(Math.PI / 2);
const BALL = new THREE.SphereGeometry(0.5, 20, 12);
const roofShape = new THREE.Shape();
roofShape.moveTo(-0.5, 0); roofShape.lineTo(0, 0.5); roofShape.lineTo(0.5, 0); roofShape.closePath();
const PITCHED_ROOF = new THREE.ExtrudeGeometry(roofShape, { depth: 1, bevelEnabled: false });
PITCHED_ROOF.translate(0, 0, -0.5);
const M = {
  floor: new THREE.MeshStandardMaterial({ color: 0xc4d1d0, roughness: 0.85 }),
  seam: new THREE.MeshStandardMaterial({ color: 0x90a4a5, roughness: 0.85 }),
  stone: new THREE.MeshStandardMaterial({ color: 0xdfe5dd, roughness: 0.72 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x304b58, metalness: 0.68, roughness: 0.35 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xb8c9c8, metalness: 0.8, roughness: 0.28 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xa8d9df, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, roughness: 0.23 }),
  tankBand: new THREE.MeshStandardMaterial({ color: 0x3c8190, metalness: 0.45, roughness: 0.32 }),
  water: new THREE.MeshStandardMaterial({ color: 0x2687aa, metalness: 0.25, roughness: 0.18 }),
  land: new THREE.MeshStandardMaterial({ color: 0x6f978b, roughness: 0.82 }),
  road: new THREE.MeshStandardMaterial({ color: 0x536c72, roughness: 0.82 }),
  orange: new THREE.MeshStandardMaterial({ color: 0xe0a65b, metalness: 0.35, roughness: 0.44 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x21363d, metalness: 0.45, roughness: 0.42 }),
  light: new THREE.MeshStandardMaterial({ color: 0xd1fff8, emissive: 0x75dbd4, emissiveIntensity: 0.3 }),
};

function label(title, subtitle, width, height) {
  const canvas = document.createElement('canvas'); canvas.height = 160; canvas.width = Math.ceil(160 * width / height);
  const ctx = canvas.getContext('2d'); if (!ctx) throw new Error(`防涝体验馆无法创建标识：${title}`);
  ctx.fillStyle = '#214450'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center'; ctx.fillStyle = '#f0fbf5'; ctx.font = 'bold 52px sans-serif'; ctx.fillText(title, canvas.width / 2, 70);
  ctx.fillStyle = '#abdfdc'; ctx.font = '22px sans-serif'; ctx.fillText(subtitle, canvas.width / 2, 124);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
  mesh.rotation.y = Math.PI; return mesh;
}

export function createPluviaCenter() {
  const group = new THREE.Group(), colliders = [], layerColliders = [], batches = new Map(), anchor = new THREE.Object3D();
  group.name = 'PLUVIA flood resilience center';
  const evening = M.light.clone();
  function part(geometry, material, x, y, z, w, h, d, ry = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry); if (!materials.has(material)) materials.set(material, []);
    anchor.position.set(x, y, z); anchor.rotation.set(0, ry, 0); anchor.scale.set(w, h, d); anchor.updateMatrix();
    materials.get(material).push(anchor.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d, ry = 0) => part(BOX, material, x, y, z, w, h, d, ry);
  function named(name, geometry, material, x, y, z, w, h, d) {
    const mesh = new THREE.Mesh(geometry, material); mesh.name = `PLUVIA ${name}`;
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
  function exhibit(name, geometry, material, x, y, z, w, h, d) {
    named(name, geometry, material, x, y, z, w, h, d);
    layer({ x, z, w, d, minY: y - h / 2, maxY: y + h / 2 });
  }
  function sign(title, subtitle, x, y, z, w, h) {
    const face = label(title, subtitle, w, h); face.name = `PLUVIA sign ${title}`;
    face.position.set(x, y, z); group.add(face);
  }

  box(M.floor, 0, -0.025, 0, 18.4, 0.05, 18.4);
  for (const x of [-8, -4, 0, 4, 8]) box(M.seam, x, 0.008, 0, 0.018, 0.01, 18);
  for (const z of [-8, -4, 0, 4, 8]) box(M.seam, 0, 0.012, z, 18, 0.01, 0.018);
  named('roof slab', BOX, M.stone, 0, 4.975, 0, 18.4, 0.25, 18.4); layer(slab);
  for (const [index, tank] of PLUVIA_TANKS.entries()) {
    const { x, z, radius, top } = tank, diameter = radius * 2;
    named(`tank ${index} base`, CYLINDER, M.stone, x, 5.65, z, diameter, 1.1, diameter);
    named(`tank ${index} band`, CYLINDER, M.tankBand, x, 8.6, z, diameter, 4.8, diameter);
    named(`tank ${index} upper`, CYLINDER, M.stone, x, (11 + top - 0.2) / 2, z, diameter, top - 11.2, diameter);
    named(`tank ${index} cap`, CYLINDER, M.frame, x, top - 0.1, z, diameter + 0.24, 0.2, diameter + 0.24);
    named(`tank ${index} mast`, CYLINDER, M.steel, x, top + 0.5, z, 0.24, 1.0, 0.24);
    named(`tank ${index} beacon`, BALL, evening, x, top + 1.17, z, 0.34, 0.34, 0.34);
  }
  for (const rib of ribs) {
    const { x, y, z, w, h, d, angle } = rib;
    box(M.steel, x, y, z, w, h, d, angle); layer(ribVolume(rib));
  }
  for (const volume of tankVolumes) layer(volume);
  named('upper connecting pipe', PIPE_X, M.steel, 0.15, 7.2, 0, 4.44, 0.18, 0.18); layer(overheadPipe);

  for (const side of [-1, 1]) {
    box(M.stone, side * 9.05, 0.35, 0, 0.18, 0.7, 18.2);
    box(M.glass, side * 9.05, 2.65, 0, 0.08, 3.9, 18.2);
    for (const z of [-8.9, -6, -3, 0, 3, 6, 8.9]) box(M.frame, side * 9.05, 2.45, z, 0.18, 4.9, 0.12);
    solid(side * 9.05, 0, 0.26, 18.2, 4.9);
  }
  box(M.stone, 0, 2.4, 9.05, 18.1, 4.8, 0.2); solid(0, 9.05, 18.1, 0.26, 4.8);
  for (const x of [-5.55, 5.55]) {
    box(M.stone, x, 0.35, -9.05, 7.0, 0.7, 0.2);
    box(M.glass, x, 2.65, -9.05, 6.9, 3.9, 0.08);
    for (const dx of [-3.45, -1.72, 0, 1.72, 3.45]) box(M.frame, x + dx, 2.45, -9.07, 0.1, 4.9, 0.14);
    solid(x, -9.05, 7.0, 0.26, 4.9);
  }
  box(M.frame, 0, 4.2, -9.08, 4.1, 1.4, 0.2);
  layer({ x: 0, z: -9.08, w: 4.1, d: 0.2, minY: 3.5, maxY: 4.9 });
  for (const x of [-2.05, 2.05]) {
    box(M.steel, x, 1.8, -9.08, 0.12, 3.6, 0.18);
    layer({ x, z: -9.08, w: 0.12, d: 0.18, minY: 0, maxY: 3.6 });
  }
  named('entry canopy', BOX, M.frame, 0, 3.51, -9.75, 7.2, 0.22, 1.7);
  box(evening, 0, 3.385, -9.75, 6.5, 0.03, 1.35); layer(canopy); layer(canopyLight);
  for (const x of [-3.35, 3.35]) {
    named(`canopy post ${x}`, BOX, M.steel, x, 1.7, -10.25, 0.14, 3.4, 0.14);
    solid(x, -10.25, 0.14, 0.14, 3.4);
  }
  box(M.frame, 0, 4.5, -9.19, 8.4, 0.65, 0.08);
  sign('PLUVIA / 城市防涝体验馆', 'FLOOD RESILIENCE  ·  SIMULATION', 0, 4.5, -9.232, 8.4, 0.65);
  layer({ x: 0, z: -9.19, w: 8.4, d: 0.084, minY: 4.175, maxY: 4.825 });

  named('flume plinth', BOX, M.frame, 0, 0.5, 1.4, 6.4, 1.0, 2.8);
  named('flume top', BOX, M.stone, 0, 1.04, 1.4, 6.7, 0.08, 3.1);
  named('flume bed', BOX, M.land, 0, 1.095, 1.4, 5.8, 0.03, 2.4);
  solid(0, 1.4, 6.7, 3.1, 1.08);
  layer({ x: 0, z: 1.4, w: 5.8, d: 2.4, minY: 1.08, maxY: 1.11 });
  for (const z of [0.2, 2.6]) exhibit(`flume glass ${z}`, BOX, M.glass, 0, 1.37, z, 5.8, 0.52, 0.08);
  for (const x of [-2.86, 2.86]) exhibit(`flume end ${x}`, BOX, M.glass, x, 1.37, 1.4, 0.08, 0.52, 2.32);
  exhibit('flood barrier', BOX, M.steel, -0.15, 1.37, 1.4, 0.12, 0.52, 2.32);
  exhibit('dry district', BOX, M.land, 1.27, 1.22, 1.4, 2.6, 0.22, 2.25);
  exhibit('district road', BOX, M.road, 1.27, 1.335, 0.65, 2.45, 0.01, 0.22);
  for (const [index, x, h] of [[0, 0.38, 0.38], [1, 1.18, 0.52], [2, 2.02, 0.3]]) {
    exhibit(`district building ${index}`, BOX, M.stone, x, 1.33 + h / 2, 1.75, 0.46, h, 0.48);
    exhibit(`district roof ${index}`, BOX, M.frame, x, 1.34 + h, 1.75, 0.5, 0.02, 0.52);
    exhibit(`district window ${index}`, BOX, M.dark, x, 1.33 + h * 0.55, 1.505, 0.28, 0.12, 0.01);
  }
  exhibit('district solar panel', BOX, M.tankBand, 0.38, 1.74, 1.75, 0.32, 0.02, 0.34);
  exhibit('district tower setback', BOX, M.stone, 1.18, 1.96, 1.75, 0.3, 0.18, 0.3);
  named('district pitched roof', PITCHED_ROOF, M.orange, 2.02, 1.65, 1.75, 0.46, 0.20, 0.40);
  for (let i = 0; i < 6; i += 1) {
    const left = -0.23 + i * 0.46 / 6, right = -0.23 + (i + 1) * 0.46 / 6;
    const nearest = left <= 0 && right >= 0 ? 0 : Math.min(Math.abs(left), Math.abs(right));
    layer({ x: 2.02 + (left + right) / 2, z: 1.75, w: right - left, d: 0.40,
      minY: 1.65, maxY: 1.65 + 0.1 * (1 - nearest / 0.23) });
  }
  exhibit('district drain', BOX, M.dark, 1.95, 1.347, 0.65, 0.3, 0.014, 0.14);
  for (const x of [1.86, 1.95, 2.04]) exhibit('drain grate', BOX, M.steel, x, 1.356, 0.65, 0.018, 0.004, 0.12);
  exhibit('district car body', BOX, M.orange, 0.65, 1.415, 0.65, 0.36, 0.11, 0.16);
  exhibit('district car roof', BOX, M.dark, 0.65, 1.485, 0.65, 0.20, 0.03, 0.13);
  for (const x of [0.55, 0.75]) for (const z of [0.57, 0.73]) exhibit('district car wheel', PIPE_Z, M.dark, x, 1.365, z, 0.05, 0.05, 0.03);
  exhibit('district streetlight post', BOX, M.frame, 2.35, 1.60, 1.0, 0.06, 0.54, 0.06);
  exhibit('district streetlight lamp', BOX, M.light, 2.25, 1.86, 1.0, 0.22, 0.08, 0.08);
  for (const y of [1.22, 1.40, 1.58]) exhibit(`water level mark ${y}`, BOX, M.orange, -2.68, y, 0.155, 0.30, 0.025, 0.01);
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.43, 32).rotateX(-Math.PI / 2), M.light);
  marker.name = 'PLUVIA water simulation marker'; marker.position.set(0, 0.025, -2.0); group.add(marker);
  sign('城市防涝剖面 / 模拟', 'E  ·  SIMULATED WATER LEVEL', 0, 3.5, 8.94, 7.0, 0.6);
  sign('上部设备层未开放', 'SERVICE LEVEL  ·  CLOSED', 0, 2.8, 8.94, 5.1, 0.5);

  named('pump plinth', BOX, M.frame, -5.65, 0.5, 4.3, 2.3, 1.0, 1.8);
  named('pump top', BOX, M.stone, -5.65, 1.04, 4.3, 2.4, 0.08, 1.9);
  solid(-5.65, 4.3, 2.4, 1.9, 1.08);
  exhibit('pump housing', PIPE_X, M.tankBand, -5.65, 1.35, 4.3, 1.0, 0.6, 0.6);
  exhibit('pump intake', PIPE_X, M.steel, -3.7, 1.35, 1.4, 1.6, 0.18, 0.18);
  exhibit('pump elbow front', BALL, M.steel, -4.5, 1.35, 1.4, 0.18, 0.18, 0.18);
  exhibit('pump riser', PIPE_Z, M.steel, -4.5, 1.35, 2.85, 0.18, 0.18, 2.9);
  exhibit('pump elbow rear', BALL, M.steel, -4.5, 1.35, 4.3, 0.18, 0.18, 0.18);
  exhibit('pump inlet', PIPE_X, M.steel, -4.825, 1.35, 4.3, 0.65, 0.18, 0.18);
  for (const z of [2, 3.7]) {
    named(`pipe support ${z}`, BOX, M.frame, -4.5, 0.63, z, 0.12, 1.26, 0.12);
    solid(-4.5, z, 0.12, 0.12, 1.26);
  }
  exhibit('pump gauge foot', BOX, M.steel, -5.65, 1.72, 4.3, 0.12, 0.14, 0.12);
  exhibit('pump gauge', PIPE_Z, M.dark, -5.65, 1.97, 4.3, 0.36, 0.36, 0.12);
  exhibit('pump gauge face', PIPE_Z, M.light, -5.65, 1.97, 4.235, 0.28, 0.28, 0.01);
  sign('泵与挡水设施 / 模型', 'PUMP  ·  BARRIER  ·  DISPLAY', -5.65, 3.5, 8.94, 4.8, 0.6);
  for (const x of [-6, -2, 2, 6]) for (const z of [-6, 0, 6]) {
    box(evening, x, 4.83, z, 1.25, 0.04, 0.12);
    layer({ x, z, w: 1.25, d: 0.12, minY: 4.81, maxY: 4.85 });
  }
  for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length); mesh.name = 'PLUVIA architectural detail';
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix)); mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  }
  const light = new THREE.PointLight(0xc8fff7, 54, 23, 2); light.position.set(0, 4.3, 0); group.add(light);
  return { group, colliders, layerColliders, width: 18.6, depth: 21.2, height: 18.54,
    shelters: [slab, canopy].map(({ x, z, w, d, minY, maxY }) => ({ x, z, w, d, y: (minY + maxY) / 2, h: maxY - minY })),
    entrances: [{ axis: 'z', side: -1, offset: 9.05, width: 4.1 }],
    setNight(night) { evening.emissiveIntensity = 0.3 + night * 0.95; } };
}

export function nearPluviaConsole(position) {
  const x = PLUVIA_CENTER.x - position.x, z = PLUVIA_CENTER.z - position.z;
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.7 && Math.hypot(x, z + 2.0) < 1.2;
}

export function createPluviaActivity() {
  const group = new THREE.Group(); group.name = 'PLUVIA simulated flood level';
  group.position.set(PLUVIA_CENTER.x, 0, PLUVIA_CENTER.z); group.rotation.y = Math.PI;
  const water = new THREE.Mesh(BOX, M.water); water.name = 'PLUVIA simulated water'; group.add(water);
  const levels = [0.10, 0.28, 0.46], labels = ['低', '中', '高'];
  const waterObstacle = { ...worldBox({ x: -1.515, z: 1.4, w: 2.61, d: 2.32, minY: 1.11, maxY: 1.21 }),
    kind: 'building', flightSweep: true, walkMaxY: 1.21, cameraMinY: 1.11, cameraMaxY: 1.21, flightMaxY: 1.21 };
  let state = 0;
  function sync(detailed) {
    const height = levels[state], top = 1.11 + height;
    water.position.set(-1.515, 1.11 + height / 2, 1.4); water.scale.set(2.61, height, 2.32);
    waterObstacle.maxY = waterObstacle.cameraMaxY = waterObstacle.flightMaxY = waterObstacle.walkMaxY = top;
    group.visible = detailed;
  }
  sync(false);
  return {
    group, waterObstacle,
    hint(position) { return nearPluviaConsole(position) ? `模拟水位 ${labels[state]} · 按 E 切换演示` : ''; },
    interact() { state = (state + 1) % levels.length; sync(true); return { message: `模拟水位：${labels[state]}` }; },
    update(_delta, detailed) { sync(detailed); },
  };
}
