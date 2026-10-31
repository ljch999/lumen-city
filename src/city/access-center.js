import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const ACCESS_CENTER = { x: 22.5, z: 832.5, entranceX: 22.5, entranceZ: 822.25 };
export const ACCESS_NAVIGATION_AREAS = [{ minX: 21, maxX: 69, minZ: 817, maxZ: 824 }];
export const ACCESS_NAVIGATION_ROUTES = [[
  { x: 22.5, z: 822.25, height: 0 }, { x: 22.5, z: 818.5, height: 0 },
  { x: 67.5, z: 818.5, height: 0 }, { x: 67.5, z: 822.25, height: 0 },
]];

const slab = { x: 0, z: 0, w: 18.4, d: 18.4, minY: 4.85, maxY: 5.15 };
const upper = { x: -0.7, z: -0.4, w: 16.4, d: 15.7, minY: 5.15, maxY: 11.4 };
const canopy = { x: 0, z: 9.75, w: 7.2, d: 1.7, minY: 3.4, maxY: 3.62 };
const canopyLight = { x: 0, z: 9.75, w: 6.5, d: 1.35, minY: 3.37, maxY: 3.4 };
const roof = { x: -0.7, z: -0.4, w: 16.4, d: 15.7, minY: 11.35, maxY: 11.45 };
const roofPanels = [-5.5, -2.5, 0.5, 3.5].map((z) => ({ x: -0.7, z, w: 11.8, d: 2.3, minY: 11.4, maxY: 11.56 }));
const facade = [
  ...[-7.2, -4.8, -2.4, 0, 2.4, 4.8, 6.5].flatMap((x) => [
    { material: 'window', x, y: 8.25, z: 7.47, w: 1.65, h: 4.65, d: 0.04 },
    { material: 'copper', x: x + 0.93, y: 8.25, z: 7.54, w: 0.1, h: 4.95, d: 0.22 },
  ]),
  ...[-6.5, -4, -1.5, 1, 3.5, 6].flatMap((z) => [
    { material: 'window', x: -8.91, y: 8.25, z, w: 0.04, h: 4.65, d: 1.75 },
    { material: 'copper', x: -9.01, y: 8.25, z: z + 0.99, w: 0.22, h: 4.95, d: 0.1 },
  ]),
];
const facadeVolume = ({ x, y, z, w, h, d }) => ({ x, z, w, d, minY: y - h / 2, maxY: y + h / 2 });
const worldBox = ({ x, z, w, d, minY, maxY }) => ({
  minX: ACCESS_CENTER.x - x - w / 2, maxX: ACCESS_CENTER.x - x + w / 2,
  minZ: ACCESS_CENTER.z - z - d / 2, maxZ: ACCESS_CENTER.z - z + d / 2, minY, maxY,
});
export const ACCESS_ROOFS = [slab, canopy, roof].map(worldBox);
export const ACCESS_VOLUMES = [slab, upper, canopy, canopyLight, ...roofPanels, ...facade.map(facadeVolume)].map(worldBox);

const BOX = new THREE.BoxGeometry(1, 1, 1);
const DOT = new THREE.SphereGeometry(0.5, 20, 12);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
const DOME = new THREE.SphereGeometry(0.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
const COLLAR = new THREE.TorusGeometry(0.105, 0.012, 8, 20).rotateX(Math.PI / 2);
const roofShape = new THREE.Shape();
roofShape.moveTo(-0.5, 0); roofShape.lineTo(0, 0.5); roofShape.lineTo(0.5, 0); roofShape.closePath();
const PITCHED_ROOF = new THREE.ExtrudeGeometry(roofShape, { depth: 1, bevelEnabled: false });
PITCHED_ROOF.translate(0, 0, -0.5);
const M = {
  floor: new THREE.MeshStandardMaterial({ color: 0xd0d4ca, roughness: 0.84 }),
  seam: new THREE.MeshStandardMaterial({ color: 0x9ca9a3, roughness: 0.8 }),
  stone: new THREE.MeshStandardMaterial({ color: 0xebe8db, roughness: 0.72 }),
  wall: new THREE.MeshStandardMaterial({ color: 0xc9c8b9, roughness: 0.69 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x304047, metalness: 0.65, roughness: 0.36 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xa9d3cf, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false, roughness: 0.25 }),
  window: new THREE.MeshStandardMaterial({ color: 0x365b62, metalness: 0.55, roughness: 0.3 }),
  copper: new THREE.MeshStandardMaterial({ color: 0xc28a4a, metalness: 0.6, roughness: 0.35 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xbac7c2, metalness: 0.8, roughness: 0.3 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x24343b, metalness: 0.5, roughness: 0.4 }),
  guide: new THREE.MeshStandardMaterial({ color: 0xe3aa58, roughness: 0.52 }),
  map: new THREE.MeshStandardMaterial({ color: 0x749c96, roughness: 0.72 }),
  road: new THREE.MeshStandardMaterial({ color: 0x52686c, roughness: 0.85 }),
  water: new THREE.MeshStandardMaterial({ color: 0x357f8b, metalness: 0.25, roughness: 0.34 }),
  green: new THREE.MeshStandardMaterial({ color: 0x62846b, roughness: 0.8 }),
  light: new THREE.MeshStandardMaterial({ color: 0xffedca, emissive: 0xefad5b, emissiveIntensity: 0.25 }),
};

function label(title, subtitle, width, height) {
  const canvas = document.createElement('canvas'); canvas.height = 160; canvas.width = Math.ceil(160 * width / height);
  const ctx = canvas.getContext('2d'); if (!ctx) throw new Error(`无障碍导览中心无法创建标识：${title}`);
  ctx.fillStyle = '#293c40'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center'; ctx.fillStyle = '#fff5dc'; ctx.font = 'bold 52px sans-serif'; ctx.fillText(title, canvas.width / 2, 70);
  ctx.fillStyle = '#ecc58e'; ctx.font = '22px sans-serif'; ctx.fillText(subtitle, canvas.width / 2, 124);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
}

export function createAccessCenter() {
  const group = new THREE.Group(), colliders = [], layerColliders = [], batches = new Map(), anchor = new THREE.Object3D();
  group.name = 'ACCESS inclusive navigation center';
  const evening = M.light.clone();
  function part(geometry, material, x, y, z, w, h, d, rz = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry); if (!materials.has(material)) materials.set(material, []);
    anchor.position.set(x, y, z); anchor.rotation.set(0, 0, rz); anchor.scale.set(w, h, d); anchor.updateMatrix();
    materials.get(material).push(anchor.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d, rz = 0) => part(BOX, material, x, y, z, w, h, d, rz);
  function named(name, geometry, material, x, y, z, w, h, d) {
    const mesh = new THREE.Mesh(geometry, material); mesh.name = `ACCESS ${name}`;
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
    const face = label(title, subtitle, w, h); face.name = `ACCESS sign ${title}`;
    face.position.set(x, y, z); group.add(face);
  }

  box(M.floor, 0, -0.025, 0, 18.4, 0.05, 18.4);
  for (const x of [-8, -4, 0, 4, 8]) box(M.seam, x, 0.008, 0, 0.018, 0.01, 18);
  for (const z of [-8, -4, 0, 4, 8]) box(M.seam, 0, 0.012, z, 18, 0.01, 0.018);
  named('upper floor slab', BOX, M.stone, slab.x, (slab.minY + slab.maxY) / 2, slab.z, slab.w, slab.maxY - slab.minY, slab.d);
  named('upper service volume', BOX, M.wall, upper.x, (upper.minY + upper.maxY) / 2, upper.z, upper.w, upper.maxY - upper.minY, upper.d);
  layer(slab); layer(upper);

  for (const detail of facade) {
    const { material, x, y, z, w, h, d } = detail;
    box(M[material], x, y, z, w, h, d);
    layer(facadeVolume(detail));
  }
  box(M.stone, -0.7, 11.34, -0.4, 16.4, 0.12, 15.7);
  for (const panel of roofPanels) {
    const { z } = panel;
    box(M.dark, -0.7, 11.48, z, 11.8, 0.16, 2.3);
    for (const x of [-6.1, -2.5, 1.1, 4.7]) box(M.steel, x, 11.43, z, 0.08, 0.10, 2.3);
    layer(panel);
  }

  for (const side of [-1, 1]) {
    box(M.stone, side * 9.05, 0.35, 0, 0.18, 0.7, 18.2);
    box(M.glass, side * 9.05, 2.65, 0, 0.08, 3.9, 18.2);
    for (const z of [-8.9, -6, -3, 0, 3, 6, 8.9]) box(M.frame, side * 9.05, 2.45, z, 0.18, 4.9, 0.12);
    solid(side * 9.05, 0, 0.26, 18.2, 4.9);
  }
  box(M.stone, 0, 2.4, -9.05, 18.1, 4.8, 0.2); solid(0, -9.05, 18.1, 0.26, 4.8);
  for (const x of [-5.55, 5.55]) {
    box(M.stone, x, 0.35, 9.05, 7.0, 0.7, 0.2);
    box(M.glass, x, 2.65, 9.05, 6.9, 3.9, 0.08);
    for (const dx of [-3.45, -1.72, 0, 1.72, 3.45]) box(M.frame, x + dx, 2.45, 9.07, 0.1, 4.9, 0.14);
    solid(x, 9.05, 7.0, 0.26, 4.9);
  }
  box(M.frame, 0, 4.2, 9.08, 4.1, 1.4, 0.2);
  layer({ x: 0, z: 9.08, w: 4.1, d: 0.2, minY: 3.5, maxY: 4.9 });
  for (const x of [-2.05, 2.05]) {
    box(M.steel, x, 1.8, 9.08, 0.12, 3.6, 0.18);
    layer({ x, z: 9.08, w: 0.12, d: 0.18, minY: 0, maxY: 3.6 });
  }
  named('entry canopy', BOX, M.frame, canopy.x, (canopy.minY + canopy.maxY) / 2, canopy.z, canopy.w, canopy.maxY - canopy.minY, canopy.d);
  box(evening, 0, 3.385, 9.75, 6.5, 0.03, 1.35); layer(canopy); layer(canopyLight);
  for (const x of [-3.35, 3.35]) {
    named(`canopy post ${x}`, BOX, M.steel, x, 1.7, 10.25, 0.14, 3.4, 0.14);
    solid(x, 10.25, 0.14, 0.14, 3.4);
  }
  box(M.frame, 0, 4.5, 9.19, 8.4, 0.65, 0.08);
  sign('ACCESS / 无障碍导览中心', 'INCLUSIVE WAYFINDING  ·  SIMULATION', 0, 4.5, 9.232, 8.4, 0.65);
  layer({ x: 0, z: 9.19, w: 8.4, d: 0.084, minY: 4.175, maxY: 4.825 });
  for (const z of [8.5, 7.5, 6.5, 5.5, 4.5, 3.5]) for (const x of [-0.28, 0.28]) box(M.guide, x, 0.018, z, 0.16, 0.018, 0.72);

  named('map plinth', BOX, M.frame, 0, 0.5, -1.15, 6.4, 1.0, 3.3);
  named('map top', BOX, M.stone, 0, 1.04, -1.15, 6.7, 0.08, 3.6);
  named('map board', BOX, M.map, 0, 1.09, -1.15, 6.0, 0.02, 3.0);
  solid(0, -1.15, 6.7, 3.6, 1.08);
  layer({ x: 0, z: -1.15, w: 6.0, d: 3.0, minY: 1.08, maxY: 1.10 });
  function mapBox(name, material, x, y, z, w, h, d) {
    named(`map ${name}`, BOX, material, x, y, z, w, h, d);
    layer({ x, z, w, d, minY: y - h / 2, maxY: y + h / 2 });
  }
  for (const [x, z, w, d] of [[-0.815, -2.25, 4.17, 0.44], [2.215, -2.25, 1.37, 0.44],
    [1.4, -2.38, 0.26, 0.18], [1.4, -2.12, 0.26, 0.18], [1.4, -2.25, 0.14, 0.08]]) {
    mapBox('water', M.water, x, 1.111, z, w, 0.022, d);
  }
  mapBox('far quay', M.stone, 0, 1.115, -2.51, 5.8, 0.03, 0.08);
  mapBox('near quay', M.stone, 0, 1.115, -1.99, 5.8, 0.03, 0.08);
  mapBox('main road', M.road, 0, 1.115, -0.32, 5.6, 0.03, 0.28);
  mapBox('bridge road', M.road, 1.4, 1.115, -1.20, 0.25, 0.03, 1.48);
  mapBox('main road line', M.guide, 0, 1.135, -0.32, 5.3, 0.01, 0.04);
  mapBox('bridge road line', M.guide, 1.4, 1.135, -1.17, 0.04, 0.01, 1.42);
  for (const x of [1.3, 1.5]) mapBox(`bridge pier ${x}`, M.frame, x, 1.115, -2.25, 0.06, 0.03, 0.08);
  mapBox('bridge deck', M.steel, 1.4, 1.145, -2.25, 0.45, 0.03, 0.64);
  for (const x of [1.195, 1.605]) mapBox(`bridge rail ${x}`, M.frame, x, 1.19, -2.25, 0.035, 0.06, 0.64);

  mapBox('terrace base', M.stone, -2.2, 1.25, -1.2, 0.78, 0.30, 0.64);
  mapBox('terrace middle', M.stone, -2.2, 1.54, -1.2, 0.56, 0.28, 0.48);
  mapBox('terrace top', M.stone, -2.2, 1.77, -1.2, 0.36, 0.18, 0.32);
  mapBox('terrace roof', M.copper, -2.2, 1.875, -1.2, 0.4, 0.03, 0.36);
  mapBox('terrace window', M.window, -2.2, 1.27, -0.875, 0.62, 0.10, 0.01);
  mapBox('terrace upper window', M.window, -2.2, 1.53, -0.955, 0.43, 0.09, 0.01);

  mapBox('tower body', M.stone, -0.9, 1.48, -1.2, 0.55, 0.76, 0.62);
  mapBox('tower roof', M.frame, -0.9, 1.88, -1.2, 0.59, 0.04, 0.66);
  mapBox('tower antenna', M.copper, -0.9, 1.98, -1.2, 0.04, 0.16, 0.04);
  for (const y of [1.25, 1.5, 1.75]) mapBox(`tower window ${y}`, M.window, -0.9, y, -0.885, 0.43, 0.10, 0.01);

  mapBox('pavilion body', M.stone, 0.2, 1.26, -1.2, 0.72, 0.32, 0.62);
  mapBox('pavilion door', M.window, 0.2, 1.23, -0.885, 0.14, 0.24, 0.01);
  named('map pavilion pitched roof', PITCHED_ROOF, M.copper, 0.2, 1.42, -1.2, 0.78, 0.44, 0.68);
  for (let i = 0; i < 12; i += 1) {
    const left = -0.39 + i * 0.78 / 12, right = -0.39 + (i + 1) * 0.78 / 12;
    const nearest = left <= 0 && right >= 0 ? 0 : Math.min(Math.abs(left), Math.abs(right));
    layer({ x: 0.2 + (left + right) / 2, z: -1.2, w: right - left, d: 0.68,
      minY: 1.42, maxY: 1.42 + 0.22 * (1 - nearest / 0.39) });
  }

  named('map rotunda body', CYLINDER, M.stone, 2.2, 1.31, -1.2, 0.64, 0.42, 0.64);
  named('map rotunda dome', DOME, M.copper, 2.2, 1.52, -1.2, 0.64, 0.40, 0.64);
  for (let i = 0; i < 8; i += 1) {
    const low = -0.32 + i * 0.08, high = low + 0.08;
    const nearest = low <= 0 && high >= 0 ? 0 : Math.min(Math.abs(low), Math.abs(high));
    const halfWidth = Math.sqrt(Math.max(0, 0.32 ** 2 - nearest ** 2));
    const section = { x: 2.2, z: -1.2 + (low + high) / 2, w: 2 * halfWidth, d: high - low };
    layer({ ...section, minY: 1.1, maxY: 1.52 });
    layer({ ...section, minY: 1.52, maxY: 1.52 + 0.2 * Math.sqrt(1 - (nearest / 0.32) ** 2) });
  }

  for (const x of [-2.55, -1.7, 0.35, 2.55]) {
    named('map tree trunk', CYLINDER, M.frame, x, 1.19, 0.13, 0.04, 0.18, 0.04);
    named('map tree crown', DOT, M.green, x, 1.39, 0.13, 0.22, 0.22, 0.22);
    layer({ x, z: 0.13, w: 0.04, d: 0.04, minY: 1.1, maxY: 1.28 });
    layer({ x, z: 0.13, w: 0.22, d: 0.22, minY: 1.28, maxY: 1.5 });
  }
  sign('触觉城市地图 / 模拟', 'TACTILE CITY MODEL  ·  SIMULATION', 0, 3.45, -8.94, 6.6, 0.55);
  sign('上部设备层未开放', 'SERVICE LEVEL  ·  CLOSED', 0, 2.75, -8.94, 5.0, 0.5);

  named('braille plinth', BOX, M.frame, -6.0, 0.5, -4.15, 2.4, 1.0, 1.8);
  named('braille panel', BOX, M.stone, -6.0, 1.04, -4.15, 2.5, 0.08, 1.9);
  solid(-6.0, -4.15, 2.5, 1.9, 1.08);
  for (const x of [-6.17, -5.83]) for (const z of [-4.5, -4.15, -3.8]) {
    const ring = new THREE.Mesh(COLLAR, M.steel); ring.position.set(x, 1.092, z); group.add(ring);
    layer({ x, z, w: 0.234, d: 0.234, minY: 1.08, maxY: 1.22 });
  }
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.43, 32).rotateX(-Math.PI / 2), M.light);
  marker.name = 'ACCESS braille simulation marker'; marker.position.set(-6.0, 0.025, -2.5); group.add(marker);
  sign('点阵 / 视觉模拟', 'E  ·  STATE 1 / 2 / 3', -6.0, 3.45, -8.94, 4.5, 0.55);

  named('information counter', BOX, M.frame, 6.0, 0.5, -4.5, 2.7, 1.0, 1.8);
  named('counter top', BOX, M.stone, 6.0, 1.04, -4.5, 2.8, 0.08, 1.9);
  solid(6.0, -4.5, 2.8, 1.9, 1.08);
  named('screen foot', BOX, M.steel, 6.0, 1.14, -4.5, 0.65, 0.12, 0.45);
  named('screen post', BOX, M.steel, 6.0, 1.38, -4.5, 0.14, 0.36, 0.14);
  named('screen body', BOX, M.dark, 6.0, 1.7, -4.5, 1.25, 0.5, 0.12);
  box(M.light, 6.0, 1.7, -4.43, 1.08, 0.34, 0.02);
  layer({ x: 6, z: -4.5, w: 0.65, d: 0.45, minY: 1.08, maxY: 1.20 });
  layer({ x: 6, z: -4.5, w: 0.14, d: 0.14, minY: 1.20, maxY: 1.56 });
  layer({ x: 6, z: -4.5, w: 1.25, d: 0.12, minY: 1.45, maxY: 1.95 });
  layer({ x: 6, z: -4.43, w: 1.08, d: 0.02, minY: 1.53, maxY: 1.87 });
  sign('信息柜台', 'INFORMATION  ·  DISPLAY ONLY', 6.0, 3.45, -8.94, 4.3, 0.55);

  for (const side of [-1, 1]) {
    const x = side * 6.2;
    named(`bench seat ${side}`, BOX, M.stone, x, 0.48, 4.1, 2.5, 0.12, 0.8);
    for (const dx of [-0.95, 0.95]) named('bench leg', BOX, M.frame, x + dx, 0.21, 4.1, 0.12, 0.42, 0.7);
    named('bench back', BOX, M.stone, x, 0.78, 3.75, 2.5, 0.5, 0.1);
    solid(x, 4.1, 2.5, 0.8, 1.03);
  }
  for (const x of [-6, -2, 2, 6]) for (const z of [-6, 0, 6]) {
    box(evening, x, 4.83, z, 1.25, 0.04, 0.12);
    layer({ x, z, w: 1.25, d: 0.12, minY: 4.81, maxY: 4.85 });
  }
  for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length); mesh.name = 'ACCESS architectural detail';
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix)); mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  }
  const light = new THREE.PointLight(0xffe5b5, 52, 23, 2); light.position.set(0, 4.3, 0); group.add(light);
  return { group, colliders, layerColliders, width: 18.6, depth: 21.2, height: 11.56,
    shelters: [slab, canopy, roof].map(({ x, z, w, d, minY, maxY }) => ({ x, z, w, d, y: (minY + maxY) / 2, h: maxY - minY })),
    entrances: [{ axis: 'z', side: 1, offset: 9.05, width: 4.1 }],
    setNight(night) { evening.emissiveIntensity = 0.25 + night * 1.0; } };
}

export function nearAccessConsole(position) {
  const x = ACCESS_CENTER.x - position.x, z = ACCESS_CENTER.z - position.z;
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.7 && Math.hypot(x + 6.0, z + 2.5) < 1.2;
}

export function createAccessActivity() {
  const group = new THREE.Group(); group.name = 'ACCESS simulated braille display';
  group.position.set(ACCESS_CENTER.x, 0, ACCESS_CENTER.z); group.rotation.y = Math.PI;
  const dots = [];
  for (const x of [-6.17, -5.83]) for (const z of [-3.8, -4.15, -4.5]) {
    const dot = new THREE.Mesh(DOT, M.copper); dot.name = 'ACCESS simulated braille dot';
    dot.position.set(x, 1.02, z); dot.scale.set(0.18, 0.16, 0.18); group.add(dot); dots.push(dot);
  }
  const patterns = [[0], [0, 1], [0, 3]];
  let current = 0;
  function sync(detailed) {
    group.visible = detailed;
    dots.forEach((dot, index) => { dot.position.y = patterns[current].includes(index) ? 1.14 : 1.02; });
  }
  sync(false);
  return {
    group,
    hint(position) { return nearAccessConsole(position) ? `点阵视觉模拟 ${current + 1} · 按 E 切换演示` : ''; },
    interact() { current = (current + 1) % patterns.length; sync(true); return { message: `点阵视觉模拟：状态 ${current + 1}` }; },
    update(_delta, detailed) { sync(detailed); },
  };
}
