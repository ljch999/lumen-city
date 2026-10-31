import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const SIGNAL_STUDIO = { x: 337.5, z: 202.5, entranceX: 337.5, entranceZ: 191.8 };
export const SIGNAL_NAVIGATION_AREAS = [
  { minX: 335, maxX: 340, minZ: 184.5, maxZ: 193.5 },
  { minX: 335, maxX: 384, minZ: 184.5, maxZ: 186.5 },
];
export const SIGNAL_NAVIGATION_ROUTES = [
  [{ x: SIGNAL_STUDIO.x, z: 185.5, height: 0 }, { x: SIGNAL_STUDIO.entranceX, z: SIGNAL_STUDIO.entranceZ, height: 0 }],
  [{ x: SIGNAL_STUDIO.x, z: 185.5, height: 0 }, { x: 360, z: 185.5, height: 0 }, { x: 382.5, z: 185.5, height: 0 }],
];

const structure = [
  { x: 0, z: 0, w: 21.5, d: 19, minY: 5.8, maxY: 6.31 },
  { x: 0, z: 10, w: 9, d: 2, minY: 3.95, maxY: 4.13 },
  { x: 0, z: 9.1, w: 21, d: 0.25, minY: 5.0, maxY: 5.8 },
  { x: 6.2, z: -4, w: 6.8, d: 6.8, minY: 6.28, maxY: 25.41 },
  { x: 6.2, z: -4, w: 0.35, d: 0.35, minY: 25.4, maxY: 28.82 },
  { x: -1.8, z: 2.85, w: 0.22, d: 3.5, minY: 4.445, maxY: 5.795 },
];
export const SIGNAL_ROOFS = structure.map(({ x, z, w, d, minY, maxY }) => ({
  minX: SIGNAL_STUDIO.x - x - w / 2, maxX: SIGNAL_STUDIO.x - x + w / 2,
  minZ: SIGNAL_STUDIO.z - z - d / 2, maxZ: SIGNAL_STUDIO.z - z + d / 2, minY, maxY,
}));

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
const SPHERE = new THREE.SphereGeometry(0.5, 18, 12);
const MIC_RING = new THREE.TorusGeometry(0.16, 0.012, 8, 24).rotateX(Math.PI / 2);
const POP_RIM = new THREE.TorusGeometry(0.16, 0.012, 8, 24);
const POP_FACE = new THREE.CircleGeometry(0.15, 24);
const M = {
  paving: new THREE.MeshStandardMaterial({ color: 0xaab8b5, roughness: 0.96 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xc5ceca, roughness: 0.86 }),
  wall: new THREE.MeshStandardMaterial({ color: 0xd0dad8, roughness: 0.8 }),
  acoustic: new THREE.MeshStandardMaterial({ color: 0x31424d, roughness: 0.92 }),
  acousticAlt: new THREE.MeshStandardMaterial({ color: 0x485964, roughness: 0.9 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x1d303a, roughness: 0.53, metalness: 0.3 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xa5b8b6, roughness: 0.34, metalness: 0.68 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xb6dfdc, transparent: true, opacity: 0.22, roughness: 0.2, depthWrite: false, side: THREE.DoubleSide }),
  popFilter: new THREE.MeshStandardMaterial({ color: 0x26363d, transparent: true, opacity: 0.5, roughness: 1, depthWrite: false, side: THREE.DoubleSide }),
  blue: new THREE.MeshStandardMaterial({ color: 0x315566, roughness: 0.35, metalness: 0.48 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x9d7255, roughness: 0.8 }),
  fabric: new THREE.MeshStandardMaterial({ color: 0x557d7c, roughness: 0.92 }),
  coral: new THREE.MeshStandardMaterial({ color: 0xdf956d, roughness: 0.7 }),
  green: new THREE.MeshStandardMaterial({ color: 0x698b6b, roughness: 0.92 }),
  light: new THREE.MeshStandardMaterial({ color: 0xdbf5eb, emissive: 0x82c8b8, emissiveIntensity: 0.55 }),
};

function sign(title, detail, width, height) {
  const canvas = document.createElement('canvas'); canvas.height = 192; canvas.width = Math.ceil(192 * width / height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error(`滨海声音工作室无法创建标识：${title}`);
  context.fillStyle = '#203b45'; context.fillRect(0, 0, canvas.width, canvas.height);
  context.textAlign = 'center'; context.font = 'bold 78px sans-serif';
  const accentX = Math.max(24, (canvas.width - context.measureText(title).width) / 2 - 30);
  context.fillStyle = '#f1a980'; context.fillRect(accentX, 24, 10, 145);
  context.fillStyle = '#f1f5e9'; context.fillText(title, canvas.width / 2, 92);
  context.fillStyle = '#bbdcd5'; context.font = '30px sans-serif'; context.fillText(detail, canvas.width / 2, 150);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
}

export function createSignalStudio() {
  const group = new THREE.Group(), colliders = [], flightDetails = [], batches = new Map(), anchor = new THREE.Object3D();
  group.name = 'SIGNAL coastal audio studio';
  function part(geometry, material, x, y, z, w, h, d, rotation = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry);
    if (!materials.has(material)) materials.set(material, []);
    anchor.position.set(x, y, z); anchor.rotation.set(0, 0, rotation); anchor.scale.set(w, h, d); anchor.updateMatrix();
    materials.get(material).push(anchor.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d, rotation = 0) => part(BOX, material, x, y, z, w, h, d, rotation);
  const detailBox = (material, x, y, z, w, h, d) => {
    box(material, x, y, z, w, h, d);
    flightDetails.push({ x, z, w, d, minY: y - h / 2, maxY: y + h / 2 });
  };
  const cylinder = (material, x, y, z, diameter, height, rotation = 0) => part(CYLINDER, material, x, y, z, diameter, height, diameter, rotation);
  const sideCylinder = (material, x, y, z, diameter, height) => {
    cylinder(material, x, y, z, diameter, height, Math.PI / 2);
    flightDetails.push({ x, z, w: height, d: diameter, minY: y - diameter / 2, maxY: y + diameter / 2 });
  };
  const sphere = (material, x, y, z, w, h, d) => part(SPHERE, material, x, y, z, w, h, d);
  const detailSphere = (material, x, y, z, w, h, d) => {
    sphere(material, x, y, z, w, h, d);
    flightDetails.push({ x, z, w, d, minY: y - h / 2, maxY: y + h / 2 });
  };
  function solid(x, z, w, d, height) {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      kind: 'building', flightMaxY: height, cameraMaxY: height, walkMaxY: height });
  }
  function label(title, detail, x, y, z, w, h) {
    const face = sign(title, detail, w, h); face.name = title; face.position.set(x, y, z); group.add(face);
  }

  box(M.paving, 0, -0.026, 0, 22, 0.05, 22);
  box(M.floor, 0, -0.004, 0, 20.4, 0.012, 18);
  box(M.acousticAlt, -6, 0.009, -3, 7.4, 0.014, 7.4);
  for (const x of [-8, -4, 0, 4, 8]) box(M.metal, x, 0.005, 0, 0.025, 0.006, 18);
  for (const z of [-8, -4, 0, 4, 8]) box(M.metal, 0, 0.006, z, 20.2, 0.006, 0.025);
  for (const x of [-2.0, 2.0]) box(M.coral, x, 0.009, 9.85, 0.07, 0.008, 2.0);
  for (const side of [-1, 1]) {
    box(M.glass, side * 6.4, 2.65, 9.1, 8.2, 5.1, 0.1);
    box(M.dark, side * 6.4, 0.25, 9.1, 8.2, 0.5, 0.22); solid(side * 6.4, 9.1, 8.2, 0.22, 5.8);
    for (const x of [2.3, 6.4, 10.5]) detailBox(M.dark, side * x, 2.7, 9.1, 0.14, 5.4, 0.22);
    box(M.glass, side * 10.45, 2.65, 2.5, 0.1, 5.1, 13.2);
    box(M.dark, side * 10.45, 0.25, 2.5, 0.22, 0.5, 13.2); solid(side * 10.45, 0, 0.22, 18.2, 5.8);
    box(M.wall, side * 10.45, 2.9, -6.55, 0.22, 5.8, 5.1);
    for (const z of [-4, 0, 4, 8.9]) box(M.dark, side * 10.45, 2.7, z, 0.22, 5.4, 0.14);
  }
  box(M.wall, 0, 2.9, -9.1, 20.9, 5.8, 0.2); solid(0, -9.1, 20.9, 0.2, 5.8);
  box(M.dark, 0, 5.4, 9.1, 21, 0.8, 0.25);
  box(M.dark, 0, 5.89, 0, 21.5, 0.18, 19);
  box(M.wall, 0, 6.05, 0, 21.5, 0.14, 19);
  box(M.dark, 0, 4.04, 10, 9, 0.18, 2);
  detailBox(M.light, 0, 3.93, 10, 8.1, 0.035, 1.5);
  label('SIGNAL / 滨海声音工作室', 'RECORDING  ·  STORIES  ·  COMMUNITY', 0, 5.4, 9.24, 18.8, 1.0);

  // The upper volume is an equipment tower, not an accessible floor.
  box(M.blue, 6.2, 15.7, -4, 6.4, 19, 6.4);
  for (const y of [7.4, 11.0, 14.6, 18.2, 21.8, 25.2]) {
    box(M.metal, 6.2, y, -0.77, 6.6, 0.13, 0.1);
    box(M.metal, 9.43, y, -4, 0.1, 0.13, 6.5);
    box(M.metal, 2.97, y, -4, 0.1, 0.13, 6.5);
    box(M.metal, 6.2, y, -7.23, 6.6, 0.13, 0.1);
  }
  for (const x of [3.3, 4.75, 6.2, 7.65, 9.1]) box(M.coral, x, 15.8, -0.7, 0.06, 17.8, 0.07);
  box(M.dark, 6.2, 25.3, -4, 6.8, 0.22, 6.8);
  cylinder(M.metal, 6.2, 27.0, -4, 0.18, 3.2);
  cylinder(M.coral, 6.2, 28.7, -4, 0.35, 0.24);
  for (const [x, z] of [[-6.3, -5], [-6.3, 0], [-1.1, -5], [-1.1, 0]]) {
    box(M.blue, x, 6.2, z, 4, 0.15, 3.7);
    for (const dx of [-1.2, 0, 1.2]) box(M.metal, x + dx, 6.29, z, 0.025, 0.02, 3.5);
  }
  for (const z of [-6, 0, 6]) for (const x of [-6.5, 0, 6.5]) detailBox(M.light, x, 5.68, z, 2.8, 0.03, 0.16);

  // A glazed partition keeps the recording booth distinct while allowing entry.
  for (const [z, depth] of [[-4, 10.2], [6.85, 4.5]]) {
    box(M.glass, -1.8, 2.45, z, 0.1, 4.9, depth);
    box(M.dark, -1.8, 0.24, z, 0.2, 0.48, depth); solid(-1.8, z, 0.2, depth, 5.8);
  }
  for (const z of [-9, -5, -1, 1.1, 4.6, 9]) detailBox(M.dark, -1.8, 2.65, z, 0.22, 5.3, 0.14);
  box(M.dark, -1.8, 5.12, 2.85, 0.22, 1.35, 3.5);
  for (const x of [-9.3, -7.6, -5.9, -4.2, -2.5]) {
    detailBox(M.acoustic, x, 2.9, -8.96, 1.5, 4.4, 0.12);
    for (const dx of [-0.48, -0.24, 0, 0.24, 0.48]) detailBox(M.acousticAlt, x + dx, 2.9, -8.86, 0.06, 4.0, 0.09);
  }
  label('STUDIO 01 / 录音间', 'MICROPHONES  ·  STORIES  ·  DEMONSTRATION', -6, 5.0, -8.78, 7.5, 0.7);
  label('CONTROL / 调音台', 'WAVEFORM DISPLAY  ·  SIMULATED', 4.2, 5.0, -8.98, 7.8, 0.7);

  box(M.wood, -6.0, 0.79, -3.0, 4.6, 0.16, 2.1); solid(-6, -3, 4.6, 2.1, 2.0);
  for (const x of [-8, -4]) for (const z of [-3.8, -2.2]) box(M.dark, x, 0.38, z, 0.13, 0.76, 0.13);
  for (const x of [-7.0, -5.0]) {
    cylinder(M.dark, x, 0.92, -3.0, 0.38, 0.08);
    cylinder(M.metal, x, 1.28, -3.0, 0.07, 0.7);
    cylinder(M.dark, x, 1.73, -3.0, 0.24, 0.36);
    sphere(M.metal, x, 1.92, -3.0, 0.25, 0.25, 0.25);
    box(M.coral, x, 1.57, -2.87, 0.1, 0.1, 0.04);
    for (const y of [1.59, 1.81]) part(MIC_RING, M.metal, x, y, -3, 1, 1, 1);
    for (const dx of [-0.15, 0.15]) cylinder(M.metal, x + dx, 1.7, -3, 0.025, 0.22);
    cylinder(M.dark, x + 0.15, 1.28, -2.75, 0.025, 0.8);
    part(POP_RIM, M.dark, x, 1.72, -2.75, 1, 1, 1);
    part(POP_FACE, M.popFilter, x, 1.72, -2.75, 1, 1, 1);
    solid(x, -3.0, 0.38, 0.38, 2.05);
  }
  const headphones = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.04, 8, 24, Math.PI), M.dark);
  headphones.name = 'Studio headphones'; headphones.position.set(-6, 1.08, -2.5); group.add(headphones);
  for (const dx of [-0.24, 0.24]) {
    box(M.dark, -6 + dx, 0.99, -2.5, 0.15, 0.25, 0.16);
    box(M.fabric, -6 + dx, 0.99, -2.405, 0.12, 0.19, 0.035);
    sphere(M.metal, -6 + dx, 1.1, -2.5, 0.08, 0.08, 0.08);
  }
  box(M.wall, -7.85, 0.885, -3.65, 0.55, 0.025, 0.42);
  for (const z of [-3.77, -3.68, -3.59]) box(M.blue, -7.85, 0.901, z, 0.4, 0.006, 0.012);
  cylinder(M.coral, -7.85, 0.91, -3.42, 0.035, 0.48, Math.PI / 2);
  for (const z of [-4.8, -1.2]) {
    box(M.fabric, -6, 0.48, z, 1.2, 0.14, 0.85); solid(-6, z, 1.2, 0.9, 1.1);
    detailBox(M.fabric, -6, 0.85, z + (z < -3 ? -0.36 : 0.36), 1.2, 0.65, 0.1);
    for (const x of [-6.45, -5.55]) for (const dz of [-0.25, 0.25]) box(M.dark, x, 0.24, z + dz, 0.07, 0.48, 0.07);
  }
  for (const x of [-9.4, -2.6]) {
    box(M.dark, x, 1.55, -7.4, 0.7, 1.6, 0.65); solid(x, -7.4, 0.75, 0.7, 2.35);
    for (const y of [1.15, 1.9]) sideCylinder(M.metal, x, y, -7.05, 0.33, 0.07);
  }
  box(M.dark, 4.2, 0.65, -3.6, 6.6, 1.3, 2.1); solid(4.2, -3.6, 6.6, 2.1, 1.95);
  detailBox(M.metal, 4.2, 1.33, -3.6, 6.7, 0.06, 2.2);
  box(M.blue, 4.2, 1.38, -3.6, 6.0, 0.04, 1.7);
  for (const x of [1.7, 2.2, 2.7, 3.2, 3.7, 4.2, 4.7, 5.2, 5.7, 6.2, 6.7]) {
    box(M.dark, x, 1.42, -3.45, 0.12, 0.03, 0.9);
    for (const z of [-4.15, -3.95, -3.75]) cylinder(M.coral, x, 1.45, z, 0.11, 0.08);
    for (const z of [-3.75, -3.55, -3.35, -3.15]) box(M.metal, x - 0.12, 1.407, z, 0.07, 0.008, 0.018);
    cylinder(M.light, x, 1.42, -2.88, 0.07, 0.03);
  }
  const monitorFace = sign('TRACK / 轨道', 'SIMULATED DISPLAY', 1.42, 0.36);
  for (const x of [2.6, 5.6]) {
    box(M.dark, x, 1.63, -4.28, 1.6, 0.5, 0.16);
    box(M.blue, x, 1.63, -4.17, 1.42, 0.36, 0.02);
    part(monitorFace.geometry, monitorFace.material, x, 1.63, -4.145, 1, 1, 1);
    box(M.metal, x, 1.39, -4.25, 0.18, 0.1, 0.4);
  }
  for (const x of [2.8, 5.8]) {
    box(M.fabric, x, 0.55, -0.9, 1.1, 0.14, 0.9); solid(x, -0.9, 1.15, 0.95, 1.15);
    detailBox(M.fabric, x, 0.9, -0.5, 1.1, 0.65, 0.1);
    cylinder(M.metal, x, 0.28, -0.9, 0.1, 0.5);
    for (const dx of [-0.35, 0.35]) for (const dz of [-0.3, 0.3]) box(M.dark, x + dx, 0.05, -0.9 + dz, 0.18, 0.1, 0.18);
  }
  box(M.fabric, 6.8, 0.46, 6.0, 4.0, 0.15, 1.0); solid(6.8, 6, 4, 1, 1.2);
  box(M.fabric, 6.8, 0.82, 6.43, 4, 0.7, 0.12);
  for (const x of [5.1, 8.5]) for (const z of [5.7, 6.3]) box(M.dark, x, 0.22, z, 0.09, 0.44, 0.09);
  for (const z of [-7, 7]) {
    box(M.wall, 9.65, 0.3, z, 1, 0.6, 1); solid(9.65, z, 1.1, 1.1, 1.8);
    cylinder(M.wood, 9.65, 1, z, 0.12, 0.8);
    for (const [dx, dz] of [[0, 0], [-0.25, 0.2], [0.25, -0.2]]) detailSphere(M.green, 9.65 + dx, 1.53, z + dz, 0.6, 0.85, 0.6);
  }
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.45, 32).rotateX(-Math.PI / 2), M.light);
  marker.name = 'Signal studio interaction marker'; marker.position.set(0.8, 0.015, -2.0); group.add(marker);
  for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
    mesh.name = 'SIGNAL studio architectural detail';
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  }
  const light = new THREE.PointLight(0xd9fff5, 95, 25, 2); light.position.set(0, 5.2, 0); group.add(light);
  const layerColliders = [...structure, ...flightDetails].map(({ x, z, w, d, minY, maxY }) => ({
    minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, minY, maxY,
    cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind: 'building',
  }));
  return { group, colliders, layerColliders, width: 22, depth: 22, height: 29.2,
    shelters: structure.slice(0, 2).map(({ x, z, w, d, minY, maxY }) => ({ x, z, w, d, y: (minY + maxY) / 2, h: maxY - minY })),
    entrances: [{ axis: 'z', side: 1, offset: 9.1, width: 4.6 }] };
}

export function nearSignalConsole(position) {
  const x = SIGNAL_STUDIO.x - position.x, z = SIGNAL_STUDIO.z - position.z;
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.7 && Math.hypot(x - 0.8, z + 2.0) < 1.25;
}

export function createSignalActivity() {
  const group = new THREE.Group(); group.name = 'SIGNAL waveform demonstration';
  group.position.set(SIGNAL_STUDIO.x, 0, SIGNAL_STUDIO.z); group.rotation.y = Math.PI;
  const canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 320;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('声音工作室无法创建模拟波形屏幕');
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 2.2), new THREE.MeshBasicMaterial({ map: texture }));
  face.name = 'Signal simulated waveform display'; face.position.set(4.2, 3.25, -8.96); group.add(face);
  const modes = [
    { title: 'VOICE / 语音示意', message: '语音波形', pattern: 0 },
    { title: 'MUSIC / 节拍示意', message: '音乐节拍', pattern: 1 },
    { title: 'MUTE / 静音', message: '静音', pattern: 2 },
  ];
  let mode = 0, phase = 0;
  function draw() {
    context.fillStyle = '#1d3640'; context.fillRect(0, 0, 768, 320);
    context.fillStyle = '#f1a980'; context.font = 'bold 42px sans-serif'; context.fillText(modes[mode].title, 28, 60);
    context.fillStyle = '#c7dfd7'; context.font = '24px sans-serif'; context.fillText('SIMULATED DISPLAY / 非实时音频', 30, 100);
    context.strokeStyle = '#4b7277'; context.lineWidth = 2;
    for (const y of [150, 205, 260]) { context.beginPath(); context.moveTo(30, y); context.lineTo(738, y); context.stroke(); }
    context.strokeStyle = '#8ee3c9'; context.lineWidth = 5; context.beginPath();
    for (let x = 0; x <= 690; x += 10) {
      const amplitude = modes[mode].pattern === 0 ? 38 * Math.sin(x / 73) * Math.sin(x / 15) : modes[mode].pattern === 1 ? 48 * Math.max(0, Math.sin(x / 40)) * Math.sin(x / 9) : 0;
      if (x === 0) context.moveTo(35, 205 + amplitude); else context.lineTo(35 + x, 205 + amplitude);
    }
    context.stroke(); texture.needsUpdate = true;
  }
  draw();
  const meterMaterial = new THREE.MeshStandardMaterial({ color: 0xa5f3d5, emissive: 0x62cda8, emissiveIntensity: 0.7 });
  const meterGeometry = new THREE.BoxGeometry(0.12, 1, 0.06), meters = [];
  for (let i = 0; i < 10; i += 1) {
    const meter = new THREE.Mesh(meterGeometry, meterMaterial); meter.name = 'Signal simulated level meter';
    meter.position.set(2.8 + i * 0.31, 1.48, -4.08); group.add(meter); meters.push(meter);
  }
  const positions = Array.from({ length: 11 }, (_, i) => -3.35 + 0.18 * Math.sin(1.7 + i * 0.5));
  const faders = new THREE.InstancedMesh(BOX, M.metal, positions.length), knob = new THREE.Object3D();
  faders.name = 'Signal simulated faders'; faders.frustumCulled = false;
  faders.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(faders);
  function updateFaders(delta) {
    const blend = 1 - Math.exp(-8 * delta);
    for (const [i, position] of positions.entries()) {
      const x = 1.7 + i * 0.5;
      const target = mode === 0 ? -3.35 + 0.18 * Math.sin(x) : mode === 1 ? -3.52 + 0.06 * Math.cos(i * 0.7) : -3.05;
      positions[i] = THREE.MathUtils.lerp(position, target, blend);
      knob.position.set(x, 1.46, positions[i]); knob.scale.set(0.22, 0.07, 0.2); knob.updateMatrix();
      faders.setMatrixAt(i, knob.matrix);
    }
    faders.instanceMatrix.needsUpdate = true;
  }
  updateFaders(0);
  group.visible = false;
  return {
    group,
    hint(position) { return nearSignalConsole(position) ? '模拟音频工作台 · 按 E 或点击互动切换' : ''; },
    interact() { mode = (mode + 1) % modes.length; draw(); return { message: `音频展示：${modes[mode].message}（模拟）` }; },
    update(delta, visible) {
      group.visible = visible;
      if (!visible) return;
      phase += delta * (mode === 1 ? 7 : 3.5);
      updateFaders(delta);
      for (const [index, meter] of meters.entries()) {
        const height = mode === 2 ? 0.03 : 0.08 + 0.34 * (0.5 + 0.5 * Math.sin(phase + index * 0.7));
        meter.scale.y = height; meter.position.y = 1.48 + height / 2;
      }
    },
  };
}
