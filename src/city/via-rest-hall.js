import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const VIA_HALL = { x: 337.5, z: 337.5, entranceX: 337.5, entranceZ: 327.25, sideX: 347.75, sideZ: 333.8 };
export const VIA_NAVIGATION_AREAS = [
  { minX: 334.5, maxX: 340, minZ: 320.5, maxZ: 328.5 },
  { minX: 336.5, maxX: 355.5, minZ: 320.5, maxZ: 322.5 },
  { minX: 349.2, maxX: 355.5, minZ: 279.5, maxZ: 322.5 },
  { minX: 336.5, maxX: 354, minZ: 332.7, maxZ: 338.3 },
];
export const VIA_NAVIGATION_ROUTES = [
  [{ x: 337.5, z: 321.5, height: 0 }, { x: VIA_HALL.entranceX, z: VIA_HALL.entranceZ, height: 0 }],
  [{ x: 337.5, z: 321.5, height: 0 }, { x: 354.5, z: 321.5, height: 0 },
    { x: 354.5, z: 308.5, height: 0 }, { x: 350.2, z: 308.5, height: 0 },
    { x: 350.2, z: 280.5, height: 0 }, { x: 337.5, z: 280.5, height: 0 }, { x: 337.5, z: 282.25, height: 0 }],
  [{ x: VIA_HALL.entranceX, z: VIA_HALL.entranceZ, height: 0 }, { x: 337.5, z: 333.8, height: 0 },
    { x: VIA_HALL.sideX, z: VIA_HALL.sideZ, height: 0 }, { x: 350.5, z: 333.8, height: 0 },
    { x: 353.5, z: 333.8, height: 0 }, { x: 353.5, z: 337.5, height: 0 }],
];

const ceilingLamps = [-5, 0, 5].flatMap((x) => [-4, 1, 6].map((z) => ({ x, z, w: 2.6, d: 0.14, minY: 5.9225, maxY: 5.9575 })));

const volumes = [
  { x: 0, z: 0, w: 18.6, d: 18.4, minY: 6.05, maxY: 6.32 },
  { x: 0, z: 9.45, w: 8, d: 1.1, minY: 3.45, maxY: 3.65 },
  { x: -9.5, z: 3.7, w: 1, d: 4.2, minY: 3.45, maxY: 3.65 },
  { x: 5.9, z: -5.4, w: 3, d: 3, minY: 6.32, maxY: 10.2 },
  { x: -2.4, z: -2, w: 8.4, d: 12, minY: 6.32, maxY: 7.15 },
];
export const VIA_ROOFS = volumes.map(({ x, z, w, d, minY, maxY }) => ({
  minX: VIA_HALL.x - x - w / 2, maxX: VIA_HALL.x - x + w / 2,
  minZ: VIA_HALL.z - z - d / 2, maxZ: VIA_HALL.z - z + d / 2, minY, maxY,
}));

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
const LEAF = new THREE.SphereGeometry(0.5, 12, 8);
const M = {
  wall: new THREE.MeshStandardMaterial({ color: 0xd8dcd3, roughness: 0.86 }),
  pale: new THREE.MeshStandardMaterial({ color: 0xe8e4d9, roughness: 0.92 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xc2ccc6, roughness: 0.92 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x38525a, roughness: 0.48, metalness: 0.42 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xa5b7b3, roughness: 0.38, metalness: 0.62 }),
  clay: new THREE.MeshStandardMaterial({ color: 0xb96e54, roughness: 0.8 }),
  seat: new THREE.MeshStandardMaterial({ color: 0x598b80, roughness: 0.88 }),
  wood: new THREE.MeshStandardMaterial({ color: 0xb69372, roughness: 0.86 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xb7dbd9, transparent: true, opacity: 0.22, depthWrite: false, roughness: 0.22, side: THREE.DoubleSide }),
  light: new THREE.MeshStandardMaterial({ color: 0xe9f5ed, emissive: 0x98d5c6, emissiveIntensity: 0.45 }),
  plant: new THREE.MeshStandardMaterial({ color: 0x5d8670, roughness: 0.96 }),
};

function sign(title, detail, width, height) {
  const canvas = document.createElement('canvas'); canvas.height = 160; canvas.width = Math.ceil(160 * width / height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error(`步行休息厅无法创建标识：${title}`);
  context.fillStyle = '#36575b'; context.fillRect(0, 0, canvas.width, canvas.height);
  context.font = 'bold 62px sans-serif'; context.textAlign = 'center';
  const accent = Math.max(18, (canvas.width - context.measureText(title).width) / 2 - 26);
  context.fillStyle = '#e7b18d'; context.fillRect(accent, 18, 8, 122);
  context.fillStyle = '#f5f2e8'; context.fillText(title, canvas.width / 2, 77);
  context.fillStyle = '#cee0d9'; context.font = '24px sans-serif'; context.fillText(detail, canvas.width / 2, 125);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
}

function neighborhoodMap() {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 520;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('步行休息厅无法创建街区导览');
  context.fillStyle = '#e9eee4'; context.fillRect(0, 0, 1024, 520);
  context.fillStyle = '#355960'; context.fillRect(0, 0, 1024, 90);
  context.fillStyle = '#f1f5eb'; context.font = 'bold 38px sans-serif'; context.fillText('附近步行地点  /  WALKING LINKS', 35, 59);
  context.strokeStyle = '#70a89a'; context.lineWidth = 14; context.beginPath();
  context.moveTo(140, 398); context.lineTo(140, 140); context.stroke();
  for (const [y, label, english] of [[390, 'VIA 休息厅', 'YOU ARE HERE'], [270, 'SPOKE 单车服务所', 'CYCLE CARE'], [150, 'WEAVE 织补工坊', 'TEXTILE REPAIR']]) {
    context.beginPath(); context.fillStyle = '#c87555'; context.arc(140, y, 18, 0, Math.PI * 2); context.fill();
    context.fillStyle = '#284c52'; context.font = 'bold 35px sans-serif'; context.fillText(label, 210, y + 8);
    context.fillStyle = '#5d7b75'; context.font = '22px sans-serif'; context.fillText(english, 620, y + 8);
  }
  context.fillStyle = '#526f69'; context.font = '22px sans-serif'; context.fillText('地点示意 · 过街请留意交通 · 详细路线见城市地图', 35, 482);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(7.2, 3.65), new THREE.MeshBasicMaterial({ map: texture }));
}

function walkingLeaflet() {
  const canvas = document.createElement('canvas'); canvas.width = 900; canvas.height = 480;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('步行休息厅无法创建导览折页');
  context.fillStyle = '#f1eee1'; context.fillRect(0, 0, 900, 480);
  context.strokeStyle = '#bdcbbf'; context.lineWidth = 3;
  for (const x of [300, 600]) { context.beginPath(); context.moveTo(x, 0); context.lineTo(x, 480); context.stroke(); }
  context.fillStyle = '#355960'; context.fillRect(0, 0, 300, 120);
  context.fillStyle = '#f1f5eb'; context.font = 'bold 48px sans-serif'; context.fillText('VIA', 30, 58);
  context.font = '26px sans-serif'; context.fillText('步行指南', 30, 101);
  context.fillStyle = '#355960'; context.font = 'bold 26px sans-serif';
  context.fillText('街区步行', 330, 70); context.fillText('附近地点', 630, 70);
  context.strokeStyle = '#70a89a'; context.lineWidth = 12; context.beginPath();
  context.moveTo(370, 390); context.lineTo(370, 145); context.lineTo(530, 145); context.stroke();
  context.fillStyle = '#c87555';
  for (const [x, y] of [[370, 390], [370, 265], [530, 145]]) { context.beginPath(); context.arc(x, y, 13, 0, Math.PI * 2); context.fill(); }
  context.fillStyle = '#355960'; context.font = '24px sans-serif';
  for (const [line, y] of [['VIA 休息厅', 150], ['SPOKE 单车服务所', 215], ['WEAVE 织补工坊', 280], ['过街留意交通', 390]]) context.fillText(line, 630, y);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const leaflet = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.48), new THREE.MeshBasicMaterial({ map: texture }));
  leaflet.name = 'VIA static walking leaflet'; leaflet.rotation.x = -Math.PI / 2;
  return leaflet;
}

export function createViaHall() {
  const group = new THREE.Group(), colliders = [], layerColliders = [], batches = new Map(), anchor = new THREE.Object3D();
  group.name = 'VIA coastal walking rest hall';
  function part(geometry, material, x, y, z, w, h, d, rotation = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry);
    if (!materials.has(material)) materials.set(material, []);
    anchor.position.set(x, y, z); anchor.rotation.set(0, 0, rotation); anchor.scale.set(w, h, d); anchor.updateMatrix();
    materials.get(material).push(anchor.matrix.clone());
  }
  const box = (m, x, y, z, w, h, d, r = 0) => part(BOX, m, x, y, z, w, h, d, r);
  const cylinder = (m, x, y, z, diameter, height) => part(CYLINDER, m, x, y, z, diameter, height, diameter);
  function solid(x, z, w, d, height) {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      kind: 'building', cameraMaxY: height, flightMaxY: height, walkMaxY: height });
  }
  function layer({ x, z, w, d, minY, maxY }) {
    layerColliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind: 'building' });
  }
  function label(title, detail, x, y, z, w, h, angle = 0) {
    const face = sign(title, detail, w, h); face.name = title; face.position.set(x, y, z); face.rotation.y = angle; group.add(face);
  }

  // Street-facing entrance and recessed glazing, with a second east-side door.
  box(M.floor, 0, -0.025, 0, 20, 0.05, 20);
  box(M.pale, 0, 0.005, 0, 18.4, 0.01, 18.4);
  for (const x of [-7, -3.5, 0, 3.5, 7]) box(M.metal, x, 0.012, 0, 0.018, 0.006, 18.2);
  for (const z of [-7, -3.5, 0, 3.5, 7]) box(M.metal, 0, 0.013, z, 18.2, 0.006, 0.018);
  for (const x of [-5.55, 5.55]) {
    solid(x, 9.15, 4.8, 0.08, 3.18);
    solid(x, 9.15, 5.0, 0.2, 0.38);
    layer({ x, z: 9.15, w: 5.0, d: 0.2, minY: 3.16, maxY: 3.6 });
    box(M.wall, x, 0.19, 9.15, 5.0, 0.38, 0.2);
    box(M.wall, x, 3.38, 9.15, 5.0, 0.44, 0.2);
    box(M.glass, x, 1.78, 9.15, 4.8, 2.8, 0.08);
    for (const dx of [-2.4, 2.4]) { box(M.frame, x + dx, 1.78, 9.3, 0.12, 2.9, 0.1); layer({ x: x + dx, z: 9.3, w: 0.12, d: 0.1, minY: 0.33, maxY: 3.23 }); }
    for (const y of [0.32, 3.22]) { box(M.frame, x, y, 9.3, 4.9, 0.12, 0.1); layer({ x, z: 9.3, w: 4.9, d: 0.1, minY: y - 0.06, maxY: y + 0.06 }); }
  }
  for (const x of [-8.65, -2.45, 2.45, 8.65]) { box(M.wall, x, 1.8, 9.15, 1.1, 3.6, 0.2); solid(x, 9.15, 1.1, 0.2, 3.6); }
  box(M.clay, 0, 4.2, 9.15, 18.4, 1.2, 0.2);
  box(M.wall, 0, 5.4, 9.15, 18.4, 1.2, 0.2);
  box(M.frame, 0, 3.55, 9.45, 8, 0.2, 1.1);
  box(M.light, 0, 3.43, 9.45, 7.2, 0.025, 0.85);
  label('VIA / 滨海步行休息厅', 'REST  ·  WALKING LINKS  ·  COMMUNITY', 0, 5.35, 9.29, 17.6, 0.84);
  for (const y of [4.86, 5.91]) box(M.frame, 0, y, 9.31, 18.3, 0.08, 0.12);
  for (const x of [-6.6, -5.2, -3.8, -2.4, -1.0, 0.4, 1.8, 3.2, 4.6, 6.0]) box(M.pale, x, 4.18, 9.29, 0.06, 0.68, 0.1);
  for (const x of [-1.98, 1.98]) box(M.frame, x, 1.78, 9.28, 0.12, 3.56, 0.12);
  for (const x of [-8.8, -8.2, -7.6, 7.6, 8.2, 8.8]) box(M.metal, x, 4.3, 9.31, 0.12, 2, 0.12);

  // Closed west side, east-side opening at local z=2.2..5.2, and rear wall.
  box(M.wall, 9.2, 3.03, 0, 0.2, 6.05, 18.4); solid(9.2, 0, 0.2, 18.4, 6.32);
  box(M.wall, -9.2, 3.03, -3.5, 0.2, 6.05, 11.4); solid(-9.2, -3.5, 0.2, 11.4, 6.32);
  box(M.wall, -9.2, 3.03, 7.2, 0.2, 6.05, 4.0); solid(-9.2, 7.2, 0.2, 4.0, 6.32);
  box(M.frame, -9.2, 4.82, 3.7, 0.2, 2.45, 3.0);
  for (const z of [2.18, 5.22]) box(M.frame, -9.09, 1.78, z, 0.08, 3.56, 0.12);
  box(M.frame, -9.5, 3.55, 3.7, 1.0, 0.2, 4.2);
  box(M.light, -9.51, 3.43, 3.7, 0.8, 0.025, 3.7);
  box(M.wall, 0, 3.03, -9.2, 18.6, 6.05, 0.2); solid(0, -9.2, 18.6, 0.2, 6.32);
  box(M.frame, 0, 6.185, 0, 18.6, 0.27, 18.4);
  box(M.wall, -2.4, 6.65, -2, 8.2, 0.66, 11.8);
  box(M.glass, -2.4, 7.01, -2, 8.2, 0.1, 11.8);
  box(M.frame, -2.4, 7.1, -2, 8.4, 0.1, 12);
  box(M.clay, 5.9, 8.22, -5.4, 2.8, 3.8, 2.8);
  box(M.frame, 5.9, 10.15, -5.4, 3, 0.1, 3);
  for (const x of [5.05, 5.6, 6.15, 6.7]) box(M.light, x, 8.2, -3.96, 0.15, 2.5, 0.08);
  volumes.forEach(layer);
  layer({ x: 0, z: 9.15, w: 18.4, d: 0.2, minY: 3.6, maxY: 6.0 });
  layer({ x: -9.2, z: 3.7, w: 0.2, d: 3.0, minY: 3.6, maxY: 6.05 });

  // Thin visible trim, signs and lamps keep the two entrances and the hall open.
  layer({ x: 0, z: 9.29, w: 17.6, d: 0.002, minY: 4.93, maxY: 5.77 });
  for (const x of [-6.6, -5.2, -3.8, -2.4, -1, 0.4, 1.8, 3.2, 4.6, 6]) layer({ x, z: 9.29, w: 0.06, d: 0.1, minY: 3.84, maxY: 4.52 });
  for (const x of [-1.98, 1.98]) layer({ x, z: 9.28, w: 0.12, d: 0.12, minY: 0, maxY: 3.56 });
  for (const x of [-8.8, -8.2, -7.6, 7.6, 8.2, 8.8]) layer({ x, z: 9.31, w: 0.12, d: 0.12, minY: 3.3, maxY: 5.3 });
  for (const y of [4.86, 5.91]) layer({ x: 0, z: 9.31, w: 18.3, d: 0.12, minY: y - 0.04, maxY: y + 0.04 });
  for (const z of [2.18, 5.22]) layer({ x: -9.09, z, w: 0.08, d: 0.12, minY: 0, maxY: 3.56 });
  layer({ x: 0, z: 9.45, w: 7.2, d: 0.85, minY: 3.4175, maxY: 3.4425 });
  layer({ x: -9.51, z: 3.7, w: 0.8, d: 3.7, minY: 3.4175, maxY: 3.4425 });
  layer({ x: -4, z: -9.04, w: 7.2, d: 0.002, minY: 1.17, maxY: 4.83 });
  layer({ x: 4.3, z: -9.04, w: 4.6, d: 0.002, minY: 3.275, maxY: 3.825 });
  layer({ x: 4.3, z: -9.01, w: 3.8, d: 0.14, minY: 1.13, maxY: 2.93 });
  ceilingLamps.forEach(layer);

  // Upholstered seats, low tables, planter and a static neighborhood guide.
  for (const x of [-5.4, 5.0]) {
    box(M.seat, x, 0.48, -5.4, 4.0, 0.18, 1.05);
    box(M.seat, x, 0.91, -5.84, 4.0, 0.7, 0.14);
    for (const dx of [-1.65, 1.65]) for (const z of [-5.75, -5.05]) box(M.frame, x + dx, 0.23, z, 0.10, 0.46, 0.10);
    for (const dx of [-1.9, 1.9]) {
      for (const z of [-5.72, -5.08]) box(M.frame, x + dx, 0.59, z, 0.08, 0.42, 0.08);
      box(M.wood, x + dx, 0.81, -5.4, 0.12, 0.08, 1.02);
    }
    for (const dx of [-0.67, 0.67]) {
      box(M.frame, x + dx, 0.583, -5.4, 0.018, 0.012, 0.92);
      box(M.frame, x + dx, 0.91, -5.762, 0.018, 0.58, 0.012);
    }
    solid(x, -5.4, 4.0, 1.1, 1.28);
  }
  for (const x of [-5.4, 5.4]) {
    box(M.wood, x, 0.58, -2.9, 2.2, 0.12, 1.2); solid(x, -2.9, 2.2, 1.2, 0.68);
    for (const dx of [-0.85, 0.85]) for (const z of [-3.3, -2.5]) box(M.frame, x + dx, 0.28, z, 0.08, 0.56, 0.08);
  }
  const leaflet = walkingLeaflet(); leaflet.position.set(5.4, 0.647, -2.9); group.add(leaflet);
  cylinder(M.clay, 7.6, 0.4, 4.0, 1.0, 0.8); solid(7.6, 4.0, 1.5, 1.5, 2.4);
  for (const [dx, dz, height] of [[0,0,1.8],[-0.22,0.1,1.45],[0.24,-0.12,1.55]]) {
    cylinder(M.plant, 7.6 + dx, height / 2 + 0.4, 4.0 + dz, 0.13, height);
  }
  for (const [x, y, z, angle] of [
    [7.33, 1.35, 4.08, -0.45], [7.87, 1.45, 3.91, 0.45],
    [7.32, 1.72, 4.06, -0.5], [7.91, 1.83, 3.9, 0.5],
    [7.55, 1.78, 3.72, -0.35], [7.67, 1.95, 4.27, 0.35],
    [7.61, 2.15, 4.0, 0.1],
  ]) part(LEAF, M.plant, x, y, z, 0.8, 0.32, 0.4, angle);
  const guide = neighborhoodMap(); guide.name = 'VIA walking guide'; guide.position.set(-4, 3.0, -9.04); group.add(guide);
  label('LIGHT / 照明控制', 'PRESS E  ·  LIGHTING', 4.3, 3.55, -9.04, 4.6, 0.55);
  box(M.frame, 4.3, 2.03, -9.02, 3.8, 1.8, 0.12);
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.43, 32).rotateX(-Math.PI / 2), M.light);
  marker.name = 'VIA lighting interaction marker'; marker.position.set(3, 0.025, -1.0); group.add(marker);
  for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
    mesh.name = 'VIA architectural detail'; matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  }
  return { group, colliders, layerColliders, width: 20, depth: 20, height: 10.2,
    shelters: volumes.map(({ x, z, w, d, minY, maxY }) => ({ x, z, w, d, y: (minY + maxY) / 2, h: maxY - minY })),
    entrances: [{ axis: 'z', side: 1, offset: 9.15, width: 3.8 }] };
}

export function nearViaLight(position) {
  const x = VIA_HALL.x - position.x, z = VIA_HALL.z - position.z;
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.7 && Math.hypot(x - 3, z + 1) < 1.4;
}

export function createViaActivity() {
  const group = new THREE.Group(); group.name = 'VIA adjustable lighting';
  group.position.set(VIA_HALL.x, 0, VIA_HALL.z); group.rotation.y = Math.PI;
  const lampMaterial = new THREE.MeshStandardMaterial({ color: 0xf2f3e6, emissive: 0xffd9ad, emissiveIntensity: 0.6 });
  const lights = [];
  for (const { x, z, w, d, minY, maxY } of ceilingLamps) {
    const lamp = new THREE.Mesh(BOX, lampMaterial); lamp.scale.set(w, maxY - minY, d); lamp.position.set(x, (minY + maxY) / 2, z); group.add(lamp);
  }
  for (const x of [-4, 4]) {
    const light = new THREE.PointLight(0xffd9ad, 45, 18, 2); light.position.set(x, 4.5, 0); group.add(light); lights.push(light);
  }
  const canvas = document.createElement('canvas'); canvas.width = 720; canvas.height = 320;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('步行休息厅无法创建照明面板');
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(3.55, 1.55), new THREE.MeshBasicMaterial({ map: texture }));
  screen.position.set(4.3, 2.03, -8.94); group.add(screen);
  const modes = [
    { name: '柔光', color: 0xffd9ad, intensity: 45, emissive: 0.6 },
    { name: '明亮', color: 0xd4f6ee, intensity: 90, emissive: 1.25 },
    { name: '关闭', color: 0xffd9ad, intensity: 0, emissive: 0 },
  ];
  let current = 0;
  function apply() {
    const mode = modes[current];
    lights.forEach((light) => { light.color.setHex(mode.color); light.intensity = mode.intensity; });
    lampMaterial.emissive.setHex(mode.color); lampMaterial.emissiveIntensity = mode.emissive;
    context.fillStyle = '#1f3c40'; context.fillRect(0, 0, 720, 320);
    context.fillStyle = '#b4dfd0'; context.font = 'bold 30px sans-serif'; context.fillText('休息厅照明  /  LIGHTING', 36, 60);
    context.fillStyle = '#f4f4e9'; context.font = 'bold 82px sans-serif'; context.fillText(mode.name, 36, 170);
    context.fillStyle = '#e6b48f'; context.font = '27px sans-serif'; context.fillText('按 E 切换室内灯光', 36, 255);
    texture.needsUpdate = true;
  }
  apply(); group.visible = false;
  return {
    group,
    hint(position) { return nearViaLight(position) ? '休息厅照明 · 按 E 或点击互动切换' : ''; },
    interact() { current = (current + 1) % modes.length; apply(); return { message: `休息厅照明：${modes[current].name}` }; },
    update(visible) { group.visible = visible; },
  };
}
