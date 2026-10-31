import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const HARBOR_STATION = { x: 382.5, z: 202.5, entranceX: 382.5, entranceZ: 191.8 };
export const HARBOR_NAVIGATION_AREA = { minX: 379.5, maxX: 385.5, minZ: 183.5, maxZ: 193.3 };
export const HARBOR_NAVIGATION_ROUTES = [[{ x: 382.5, z: 184, height: 0 }, { x: 382.5, z: 191.8, height: 0 }]];

const structure = [
  { x: 0, z: 0, w: 21.4, d: 19.2, minY: 5.98, maxY: 6.24, collisionTop: 6.46 },
  { x: 0, z: 10, w: 10, d: 2, minY: 3.98, maxY: 4.16 },
  { x: -10.8, z: 0, w: 1.4, d: 6.2, minY: 4.08, maxY: 4.24 },
  { x: 0, z: 9.2, w: 20.8, d: 0.25, minY: 5.05, maxY: 5.9 },
  { x: -10.35, z: 0, w: 0.22, d: 18.4, minY: 5.05, maxY: 5.9 },
];
const ceilingLights = [-7.5, 0, 7.5].flatMap((x) => [-6, 0, 6].map((z) => ({ x, z, w: 2.7, d: 0.12, minY: 5.825, maxY: 5.855 })));
const volumes = [...structure, ...ceilingLights, { x: 7.9, z: -7, w: 2.2, d: 0.75, minY: 6.3, maxY: 8.75 }];
export const HARBOR_ROOFS = volumes.map(({ x, z, w, d, minY, maxY, collisionTop }) => ({
  minX: HARBOR_STATION.x - x - w / 2, maxX: HARBOR_STATION.x - x + w / 2,
  minZ: HARBOR_STATION.z - z - d / 2, maxZ: HARBOR_STATION.z - z + d / 2,
  minY, maxY: collisionTop ?? maxY,
}));

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
const SPHERE = new THREE.SphereGeometry(0.5, 16, 12);
const M = {
  paving: new THREE.MeshStandardMaterial({ color: 0xa6b5af, roughness: 0.95 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xd1d5c8, roughness: 0.82 }),
  white: new THREE.MeshStandardMaterial({ color: 0xdce3dc, roughness: 0.8 }),
  wall: new THREE.MeshStandardMaterial({ color: 0xbcccca, roughness: 0.8 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x1c3842, roughness: 0.5, metalness: 0.27 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x92aeb0, roughness: 0.38, metalness: 0.65 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x9a7658, roughness: 0.82 }),
  teal: new THREE.MeshStandardMaterial({ color: 0x428d88, roughness: 0.54, metalness: 0.12 }),
  water: new THREE.MeshStandardMaterial({ color: 0x5c9fa4, roughness: 0.28, metalness: 0.15 }),
  green: new THREE.MeshStandardMaterial({ color: 0x668a6b, roughness: 0.92 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xd4a65c, roughness: 0.66 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xb4e0dc, transparent: true, opacity: 0.23, depthWrite: false, side: THREE.DoubleSide, roughness: 0.2 }),
  solar: new THREE.MeshStandardMaterial({ color: 0x28566b, roughness: 0.32, metalness: 0.48 }),
  light: new THREE.MeshStandardMaterial({ color: 0xd6f4e8, emissive: 0x75b7a9, emissiveIntensity: 0.55 }),
};

function sign(title, detail, width, height) {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 192;
  const context = canvas.getContext('2d');
  if (!context) throw new Error(`海港服务站无法创建标识：${title}`);
  context.fillStyle = '#173940'; context.fillRect(0, 0, 1024, 192);
  context.fillStyle = '#70d6c2'; context.fillRect(24, 24, 10, 145);
  context.fillStyle = '#edf4e9'; context.font = 'bold 62px sans-serif'; context.fillText(title, 58, 86);
  context.fillStyle = '#b9d8d1'; context.font = '30px sans-serif'; context.fillText(detail, 60, 146);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
}

export function createHarborStation() {
  const group = new THREE.Group(), colliders = [], batches = new Map(), anchor = new THREE.Object3D();
  group.name = 'Harbor public service station';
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

  // A flat floor keeps both doors on the same walkable ground as the street.
  box(M.paving, 0, -0.026, 0, 22, 0.05, 22);
  box(M.floor, 0, -0.005, 0, 20.4, 0.01, 18.2);
  for (const x of [-8, -4, 0, 4, 8]) box(M.metal, x, 0.006, 0, 0.025, 0.005, 18);
  for (const z of [-8, -4, 0, 4, 8]) box(M.metal, 0, 0.007, z, 20.2, 0.005, 0.025);
  for (const x of [-2.2, 2.2]) box(M.teal, x, 0.008, 9.9, 0.07, 0.006, 2.0);

  box(M.wall, 0, 3.0, -9.2, 20.8, 6.0, 0.22); solid(0, -9.2, 20.8, 0.22, 6);
  box(M.wall, 10.3, 3.0, 0, 0.22, 6, 18.4); solid(10.3, 0, 0.22, 18.4, 6);
  for (const x of [-6.45, 6.45]) {
    box(M.glass, x, 2.6, 9.2, 7.7, 4.65, 0.06);
    box(M.dark, x, 0.18, 9.2, 7.7, 0.36, 0.18);
    solid(x, 9.2, 7.7, 0.2, 5.05);
    for (const dx of [-3.8, -1.9, 0, 1.9, 3.8]) box(M.metal, x + dx, 2.6, 9.25, 0.09, 4.8, 0.12);
  }
  for (const z of [-5.8, 5.8]) {
    box(M.glass, -10.3, 2.6, z, 0.06, 4.65, 6.75);
    box(M.dark, -10.3, 0.18, z, 0.18, 0.36, 6.75);
    solid(-10.3, z, 0.2, 6.75, 5.05);
    for (const dz of [-3.3, -1.65, 0, 1.65, 3.3]) box(M.metal, -10.35, 2.6, z + dz, 0.12, 4.8, 0.09);
  }
  for (const x of [-2.5, 2.5]) {
    box(M.teal, x, 2.0, 9.25, 0.13, 4, 0.2); solid(x, 9.25, 0.13, 0.2, 4);
  }
  for (const z of [-2.4, 2.4]) {
    box(M.teal, -10.35, 2.0, z, 0.2, 4, 0.13); solid(-10.35, z, 0.2, 0.13, 4);
  }
  for (const x of [-10.25, -5, 5, 10.25]) {
    box(M.metal, x, 3.0, 9.35, 0.12, 5.8, 0.16);
    solid(x, 9.35, 0.12, 0.16, 5.9);
    if (Math.abs(x) > 9) box(M.metal, x, 3.0, -9.2, 0.16, 5.8, 0.16);
  }
  for (const z of [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5]) {
    box(M.teal, 10.45, 3.0, z, 0.12, 5.6, 0.16);
    box(M.metal, -10.47, 5.55, z, 0.18, 0.18, 0.11);
  }
  for (const item of structure) {
    const y = (item.minY + item.maxY) / 2, h = item.maxY - item.minY;
    box(M.dark, item.x, y, item.z, item.w, h, item.d);
  }
  box(M.light, 0, 3.96, 10.0, 8.5, 0.03, 1.2);
  box(M.light, -10.78, 4.06, 0, 1.0, 0.03, 4.8);
  box(M.white, 0, 6.3, 0, 21.4, 0.12, 19.2);
  for (const x of [-7.4, -3.7, 0, 3.7, 7.4]) for (const z of [-5.8, 0, 5.8]) {
    box(M.solar, x, 6.4, z, 3.3, 0.08, 4.8);
    for (const dx of [-0.8, 0, 0.8]) box(M.metal, x + dx, 6.45, z, 0.025, 0.015, 4.65);
    for (const dz of [-1.2, 1.2]) box(M.metal, x, 6.45, z + dz, 3.2, 0.015, 0.025);
  }
  cylinder(M.metal, 7.9, 7.3, -7, 0.14, 2.0);
  cylinder(M.dark, 7.9, 8.33, -7, 0.75, 0.15);
  sphere(M.teal, 7.9, 8.53, -7, 0.45, 0.4, 0.45);
  box(M.metal, 7.9, 8.36, -7, 2.2, 0.08, 0.12);
  label('HARBOR / 海港服务', 'VISITOR INFORMATION  /  海岸城市导览', 0, 5.46, 9.37, 16.8, 0.72);

  // Coastal model: layered shore, navigation markers and a small pier on a solid table.
  box(M.dark, -5.5, 0.48, -4.0, 5.4, 0.96, 3.6); solid(-5.5, -4, 5.5, 3.7, 1.14);
  box(M.metal, -5.5, 1.01, -4, 5.5, 0.1, 3.7);
  box(M.water, -5.5, 1.08, -4, 5.15, 0.05, 3.35);
  box(M.paving, -6.9, 1.16, -4.0, 2.15, 0.12, 3.0); solid(-6.9, -4, 2.15, 3, 1.22);
  box(M.green, -7.45, 1.24, -4.6, 0.9, 0.06, 1.1); solid(-7.45, -4.6, 0.9, 1.1, 1.27);
  for (const [x, z, height] of [[-7.3,-3.7,0.45],[-6.6,-4.5,0.7],[-6.7,-3.15,0.32]]) {
    box(M.white, x, 1.22 + height / 2, z, 0.5, height, 0.48);
    box(M.teal, x, 1.23 + height, z, 0.53, 0.04, 0.5);
    for (let row = 0; row < Math.floor((height - 0.08) / 0.14); row += 1) for (const dx of [-0.12, 0.12]) {
      box(M.solar, x + dx, 1.3 + row * 0.14, z + 0.246, 0.16, 0.09, 0.008);
    }
    solid(x, z, 0.53, 0.5, 1.25 + height);
  }
  box(M.wood, -5.7, 1.19, -4, 1.6, 0.1, 0.33); solid(-5.7, -4, 1.6, 0.33, 1.38);
  for (const x of [-6.3, -6.05, -5.8, -5.55, -5.3, -5.05]) box(M.dark, x, 1.245, -4, 0.015, 0.01, 0.3);
  for (const z of [-4.14, -3.86]) {
    box(M.metal, -5.7, 1.36, z, 1.5, 0.025, 0.025);
    for (const x of [-6.35, -5.05]) box(M.metal, x, 1.3, z, 0.025, 0.12, 0.025);
  }
  for (const [x, z] of [[-4.5, -4.8], [-3.9, -3.3]]) {
    cylinder(M.gold, x, 1.21, z, 0.2, 0.18); cylinder(M.metal, x, 1.34, z, 0.045, 0.2);
    cylinder(M.teal, x, 1.46, z, 0.085, 0.04); solid(x, z, 0.2, 0.2, 1.48);
  }
  box(M.white, -4.1, 1.15, -3.75, 0.75, 0.09, 0.32);
  box(M.dark, -4.18, 1.25, -3.75, 0.33, 0.13, 0.25);
  box(M.metal, -4.18, 1.34, -3.75, 0.34, 0.04, 0.25);
  box(M.glass, -4.18, 1.26, -3.618, 0.22, 0.08, 0.01);
  solid(-4.1, -3.75, 0.75, 0.32, 1.36);
  label('海岸模型 / COAST', 'PIER  /  RIVER  /  WATERFRONT', -5.5, 0.48, -2.17, 4.2, 0.5);
  label('COASTAL / 海岸模型', 'PIER  /  RIVER  /  WATERFRONT', -5.5, 3.25, -9.06, 6, 0.9);

  // The visitor desk is separate from the public circulation between doors.
  box(M.wood, 6.6, 0.53, -4.8, 5.4, 1.06, 1.65); solid(6.6, -4.8, 5.55, 1.8, 1.35);
  box(M.white, 6.6, 1.09, -4.8, 5.55, 0.08, 1.8);
  box(M.dark, 5.3, 1.45, -4.8, 1.05, 0.62, 0.13);
  box(M.teal, 5.3, 1.46, -4.71, 0.89, 0.46, 0.025);
  box(M.light, 5.3, 1.59, -4.688, 0.65, 0.028, 0.01);
  for (const [dx, height] of [[-0.25, 0.1], [-0.12, 0.16], [0.01, 0.12], [0.14, 0.19], [0.27, 0.15]]) {
    box(M.light, 5.3 + dx, 1.28 + height / 2, -4.688, 0.06, height, 0.01);
  }
  solid(5.3, -4.76, 1.05, 0.21, 1.76);
  box(M.metal, 5.3, 1.18, -4.8, 0.08, 0.22, 0.35);
  box(M.dark, 5.3, 1.15, -4.18, 0.9, 0.035, 0.32);
  for (let key = -4; key <= 4; key += 1) box(M.metal, 5.3 + key * 0.085, 1.171, -4.18, 0.05, 0.008, 0.22);
  for (const x of [7.0, 7.35, 7.7]) {
    box(M.white, x, 1.22, -4.5, 0.26, 0.15, 0.32);
    box(M.teal, x, 1.299, -4.5, 0.2, 0.008, 0.25);
    box(M.light, x, 1.305, -4.47, 0.15, 0.004, 0.025);
  }
  box(M.dark, 6.6, 0.63, -3.96, 4.5, 0.6, 0.035);
  label('HARBOR / 服务台', 'COASTAL INFORMATION', 6.6, 0.63, -3.925, 4.25, 0.54);
  label('INFORMATION / 服务台', 'CITY GUIDE  /  HARBOUR ACCESS', 6.4, 3.35, -9.06, 6.7, 0.9);
  for (const x of [5.8, 8.2]) {
    box(M.wood, x, 0.48, 5.8, 2.05, 0.13, 0.8); solid(x, 5.815, 2.05, 0.83, 1.175);
    box(M.teal, x, 0.85, 6.18, 2.05, 0.65, 0.1);
    for (const dx of [-0.8, 0.8]) for (const dz of [-0.3, 0.3]) box(M.metal, x + dx, 0.22, 5.8 + dz, 0.07, 0.44, 0.07);
    for (const dx of [-0.92, 0.92]) {
      box(M.metal, x + dx, 0.66, 5.8, 0.04, 0.3, 0.04);
      box(M.metal, x + dx, 0.8, 5.8, 0.05, 0.04, 0.66);
    }
    for (const dx of [-0.5, 0, 0.5]) box(M.dark, x + dx, 0.548, 5.8, 0.016, 0.006, 0.7);
  }
  for (const z of [-7.2, 7.2]) {
    box(M.white, 9.45, 0.28, z, 1.0, 0.56, 1.0); solid(9.45, z, 1.25, 1, 1.9);
    cylinder(M.wood, 9.45, 0.95, z, 0.12, 0.8);
    for (const [dx, dz] of [[0,0],[-0.3,0.12],[0.28,-0.12]]) sphere(M.green, 9.45 + dx, 1.45, z + dz, 0.65, 0.9, 0.65);
  }

  // Control pedestal sits to one side of the entrance-to-screen aisle.
  box(M.dark, 4.8, 0.62, 0.5, 1.35, 1.24, 1.15); solid(4.8, 0.5, 1.48, 1.28, 1.55);
  box(M.metal, 4.8, 1.28, 0.5, 1.48, 0.1, 1.28);
  box(M.teal, 4.8, 1.41, 0.5, 1.1, 0.16, 0.78);
  for (const x of [4.45, 4.8, 5.15]) box(M.light, x, 1.51, 0.5, 0.15, 0.03, 0.38);
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.48, 32).rotateX(-Math.PI / 2), M.light);
  marker.name = 'Harbor display interaction marker'; marker.position.set(3.2, 0.015, 0.5); group.add(marker);
  box(M.dark, 0.0, 2.75, -9.05, 5.4, 2.5, 0.08);
  for (const { x, z, w, d, minY, maxY } of ceilingLights) box(M.light, x, (minY + maxY) / 2, z, w, maxY - minY, d);

  for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
    mesh.name = 'Harbor station architectural detail';
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  }
  const light = new THREE.PointLight(0xe2fff0, 90, 24, 2); light.position.set(0, 5.2, 0); group.add(light);
  const layerColliders = volumes.map(({ x, z, w, d, minY, maxY, collisionTop }) => ({ minX: x - w / 2, maxX: x + w / 2,
    minZ: z - d / 2, maxZ: z + d / 2, minY, maxY: collisionTop ?? maxY,
    cameraMinY: minY, cameraMaxY: collisionTop ?? maxY, flightMaxY: collisionTop ?? maxY, kind: 'building' }));
  return { group, colliders, layerColliders, width: 23, depth: 22, height: 8.75,
    shelters: structure.slice(0, 3).map(({ x, z, w, d, minY, maxY }) => ({ x, z, w, d, y: (minY + maxY) / 2, h: maxY - minY })),
    entrances: [{ axis: 'z', side: 1, offset: 9.2, width: 5 }, { axis: 'x', side: -1, offset: 10.3, width: 4.8 }] };
}

export function nearHarborConsole(position) {
  const x = HARBOR_STATION.x - position.x, z = HARBOR_STATION.z - position.z;
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.7 && Math.hypot(x - 3.2, z - 0.5) < 1.4;
}

export function createHarborActivity() {
  const group = new THREE.Group(); group.name = 'Harbor simulated sea conditions';
  group.position.set(HARBOR_STATION.x, 0, HARBOR_STATION.z); group.rotation.y = Math.PI;
  const canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 320;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('海港服务站无法创建模拟海况屏幕');
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 2.08), new THREE.MeshBasicMaterial({ map: texture }));
  face.name = 'Harbor conditions display'; face.position.set(0, 2.75, -8.99); group.add(face);
  const modes = [
    { title: 'TIDE LEVEL', subtitle: 'SIMULATED / WATER LEVEL', message: '潮位示意' },
    { title: 'WIND DIRECTION', subtitle: 'SIMULATED / WIND', message: '风向示意' },
    { title: 'HARBOUR ROUTES', subtitle: 'SIMULATED / WATERWAYS', message: '航道示意' },
  ];
  let mode = 0;
  function draw() {
    const item = modes[mode];
    context.fillStyle = '#173b46'; context.fillRect(0, 0, 768, 320);
    context.fillStyle = '#83e2d1'; context.font = 'bold 42px sans-serif'; context.fillText(item.title, 30, 60);
    context.fillStyle = '#d0e7df'; context.font = '22px sans-serif'; context.fillText(item.subtitle, 32, 96);
    context.strokeStyle = '#46717a'; context.lineWidth = 2;
    if (mode === 0) {
      for (const y of [135, 175, 215, 255, 295]) { context.beginPath(); context.moveTo(32, y); context.lineTo(736, y); context.stroke(); }
      context.strokeStyle = '#9af6d3'; context.lineWidth = 6; context.beginPath();
      for (let x = 0; x <= 660; x += 12) {
        const y = 215 - 55 * Math.sin(x / 125);
        if (x === 0) context.moveTo(50, y); else context.lineTo(50 + x, y);
      }
      context.stroke();
      context.fillStyle = '#b9d8d1'; context.font = '18px sans-serif';
      for (const [x, label] of [[45, '00'], [210, '06'], [375, '12'], [540, '18'], [695, '24']]) context.fillText(label, x, 315);
    } else if (mode === 1) {
      context.beginPath(); context.arc(230, 208, 78, 0, Math.PI * 2); context.stroke();
      context.fillStyle = '#b9d8d1'; context.font = 'bold 22px sans-serif';
      for (const [x, y, label] of [[222, 117, 'N'], [316, 216, 'E'], [222, 314, 'S'], [127, 216, 'W']]) context.fillText(label, x, y);
      context.strokeStyle = '#9af6d3'; context.lineWidth = 7;
      context.beginPath(); context.moveTo(190, 248); context.lineTo(275, 163); context.lineTo(274, 193);
      context.moveTo(275, 163); context.lineTo(245, 164); context.stroke();
      context.fillStyle = '#edf4e9'; context.font = 'bold 46px sans-serif'; context.fillText('NE  /  045°', 390, 197);
      context.fillStyle = '#b9d8d1'; context.font = '24px sans-serif'; context.fillText('DIRECTION EXAMPLE', 390, 236);
    } else {
      context.fillStyle = '#3c706e'; context.beginPath(); context.moveTo(35, 125); context.lineTo(265, 125);
      context.lineTo(218, 170); context.lineTo(250, 202); context.lineTo(195, 300); context.lineTo(35, 300); context.closePath(); context.fill();
      context.strokeStyle = '#9af6d3'; context.lineWidth = 5; context.setLineDash([12, 9]);
      context.beginPath(); context.moveTo(250, 210); context.lineTo(430, 165); context.lineTo(650, 245); context.stroke(); context.setLineDash([]);
      context.fillStyle = '#edf4e9'; context.font = 'bold 20px sans-serif';
      for (const [x, y, label] of [[250, 210, 'PIER'], [430, 165, 'BAY'], [650, 245, 'LOOKOUT']]) {
        context.beginPath(); context.arc(x, y, 7, 0, Math.PI * 2); context.fill(); context.fillText(label, x + 13, y - 10);
      }
    }
    texture.needsUpdate = true;
  }
  draw(); group.visible = false;
  return {
    group,
    hint(position) { return nearHarborConsole(position) ? '海港海况示意 · 按 E 或点击互动切换' : ''; },
    interact() { mode = (mode + 1) % modes.length; draw(); return { message: `海况演示：${modes[mode].message}（模拟）` }; },
    update(_delta, visible) { group.visible = visible; },
  };
}
