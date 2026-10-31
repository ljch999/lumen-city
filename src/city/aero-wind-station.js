import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const AERO_STATION = { x: 382.5, z: 517.5, entranceX: 382.5, entranceZ: 507.25 };
export const AERO_NAVIGATION_AREAS = [
  { minX: 381.5, maxX: 397.5, minZ: 500.5, maxZ: 508.5 },
  { minX: 393.5, maxX: 397.5, minZ: 455.5, maxZ: 501.5 },
];
export const AERO_NAVIGATION_ROUTES = [
  [{ x: 382.5, z: 501.5, height: 0 }, { x: AERO_STATION.entranceX, z: AERO_STATION.entranceZ, height: 0 }],
  [{ x: 382.5, z: 501.5, height: 0 }, { x: 394.5, z: 501.5, height: 0 }, { x: 396.5, z: 501.5, height: 0 },
    { x: 396.5, z: 495, height: 0 }, { x: 396.5, z: 488.5, height: 0 }, { x: 394.5, z: 488.5, height: 0 },
    { x: 394.5, z: 456.5, height: 0 }, { x: 382.5, z: 456.5, height: 0 }],
];

const roofParts = [
  { x: 0, z: 0, w: 18.8, d: 18.8, minY: 6.08, maxY: 6.43 },
  { x: 0, z: 9.65, w: 7.6, d: 1.3, minY: 3.62, maxY: 3.82 },
  { x: 5.8, z: -5.5, w: 3.8, d: 3.8, minY: 10.15, maxY: 10.35 },
];
const toWorld = ({ x, z, w, d, minY, maxY }) => ({ minX: AERO_STATION.x - x - w / 2, maxX: AERO_STATION.x - x + w / 2,
  minZ: AERO_STATION.z - z - d / 2, maxZ: AERO_STATION.z - z + d / 2, minY, maxY });
export const AERO_ROOFS = roofParts.map(toWorld);
export const AERO_ROTOR = toWorld({ x: 5.8, z: -5.5, w: 4.4, d: 0.55, minY: 10.15, maxY: 14.55 });

const BOX = new THREE.BoxGeometry(1, 1, 1);
const ROUND = new THREE.CylinderGeometry(0.5, 0.5, 1, 24);
const CONE = new THREE.ConeGeometry(0.5, 1, 4);
const DISK = new THREE.CircleGeometry(0.5, 32);
const M = {
  wall: new THREE.MeshStandardMaterial({ color: 0xd8e3df, roughness: 0.78 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xb8c9c7, roughness: 0.88 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x263e49, metalness: 0.45, roughness: 0.44 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x9ab9bb, metalness: 0.68, roughness: 0.32 }),
  blue: new THREE.MeshStandardMaterial({ color: 0x3d7684, metalness: 0.28, roughness: 0.52 }),
  solar: new THREE.MeshStandardMaterial({ color: 0x244e68, metalness: 0.4, roughness: 0.3 }),
  wood: new THREE.MeshStandardMaterial({ color: 0xb69775, roughness: 0.8 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xb4e1df, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide, roughness: 0.16 }),
  light: new THREE.MeshStandardMaterial({ color: 0xd8fff2, emissive: 0x79dfcf, emissiveIntensity: 0.75 }),
};

function sign(title, detail, width, height) {
  const canvas = document.createElement('canvas'); canvas.height = 160; canvas.width = Math.ceil(160 * width / height);
  const context = canvas.getContext('2d'); if (!context) throw new Error(`风环境观测站无法创建标识：${title}`);
  context.fillStyle = '#263e49'; context.fillRect(0, 0, canvas.width, canvas.height);
  context.textAlign = 'center'; context.fillStyle = '#f4faf4'; context.font = 'bold 60px sans-serif'; context.fillText(title, canvas.width / 2, 78);
  context.fillStyle = '#9edbd3'; context.font = '23px sans-serif'; context.fillText(detail, canvas.width / 2, 125);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
}

export function createAeroStation() {
  const group = new THREE.Group(), colliders = [], layerColliders = [], batches = new Map(), anchor = new THREE.Object3D();
  group.name = 'AERO coastal wind observatory';
  const facadeLight = M.light.clone(); facadeLight.emissiveIntensity = 0.06;
  function part(geometry, material, x, y, z, w, h, d, turn = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry); if (!materials.has(material)) materials.set(material, []);
    anchor.position.set(x, y, z); anchor.rotation.set(0, 0, turn); anchor.scale.set(w, h, d); anchor.updateMatrix();
    materials.get(material).push(anchor.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d, turn = 0) => part(BOX, material, x, y, z, w, h, d, turn);
  const round = (material, x, y, z, width, height) => part(ROUND, material, x, y, z, width, height, width);
  function solid(x, z, w, d, top) {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      kind: 'building', cameraMaxY: top, flightMaxY: top, walkMaxY: top });
  }
  function layer({ x, z, w, d, minY, maxY }) {
    layerColliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind: 'building' });
  }
  function label(title, detail, x, y, z, w, h, turn = 0) {
    const face = sign(title, detail, w, h); face.position.set(x, y, z); face.rotation.y = turn; group.add(face);
  }

  box(M.floor, 0, -0.025, 0, 20, 0.05, 20);
  for (const x of [-8, -4, 0, 4, 8]) box(M.metal, x, 0.006, 0, 0.018, 0.012, 18.4);
  for (const z of [-8, -4, 0, 4, 8]) box(M.metal, 0, 0.007, z, 18.4, 0.012, 0.018);
  box(M.dark, 0, 0.02, 8.35, 3.4, 0.02, 1.1);
  for (const x of [-5.7, 5.7]) {
    box(M.wall, x, 0.28, 9.2, 7, 0.56, 0.2); box(M.glass, x, 2.12, 9.2, 6.8, 3.12, 0.08);
    box(M.wall, x, 3.91, 9.2, 7, 0.46, 0.2); solid(x, 9.2, 7, 0.22, 6.08);
    for (const dx of [-3.35, 0, 3.35]) box(M.dark, x + dx, 2.1, 9.27, 0.1, 3.2, 0.1);
    for (const y of [1.55, 2.8]) box(M.metal, x, y, 9.32, 6.7, 0.045, 0.05);
  }
  for (const x of [-2.2, 2.2]) box(M.dark, x, 1.8, 9.25, 0.12, 3.6, 0.15);
  box(M.dark, 0, 3.72, 9.2, 4.4, 0.24, 0.2); layer({ x: 0, z: 9.2, w: 4.4, d: 0.2, minY: 3.6, maxY: 6.08 });
  box(M.dark, 0, 4.9, 9.2, 18.4, 1.25, 0.25);
  label('AERO / 滨海风环境观测站', 'WIND  ·  EXHIBIT  ·  SIMULATION', 0, 4.92, 9.35, 17.7, 0.88);
  box(M.dark, 0, 3.72, 9.65, 7.6, 0.2, 1.3); box(M.light, 0, 3.59, 9.65, 6.8, 0.035, 0.95);
  for (const side of [-1, 1]) {
    box(M.wall, side * 9.2, 3.04, -5.2, 0.2, 6.08, 8);
    box(M.wall, side * 9.2, 0.32, 3.8, 0.2, 0.64, 10.8);
    box(M.glass, side * 9.2, 2.1, 3.8, 0.08, 2.92, 10.8);
    box(M.wall, side * 9.2, 4.78, 3.8, 0.2, 2.6, 10.8); solid(side * 9.2, 0, 0.2, 18.4, 6.08);
    for (const z of [-1.5, 2.2, 5.8, 9.1]) box(M.dark, side * 9.12, 2.1, z, 0.1, 3.2, 0.1);
    for (const y of [1.55, 2.8]) box(M.metal, side * 9.27, y, 3.8, 0.05, 0.045, 10.6);
    box(facadeLight, side * 9.3, 5.8, 0, 0.035, 0.08, 18.2);
  }
  box(M.wall, 0, 3.04, -9.2, 18.4, 6.08, 0.2); solid(0, -9.2, 18.4, 0.2, 6.08);
  box(M.dark, 0, 6.2, 0, 18.8, 0.24, 18.8);
  for (const x of [-8, 0, 8]) box(M.light, x, 5.91, 0, 2.2, 0.035, 16.6);
  for (const x of [-6.9, -4.9, -2.9, -0.9, 1.1]) for (const z of [-5.6, -0.5, 4.6]) {
    box(M.solar, x, 6.38, z, 1.7, 0.06, 4.3);
    box(M.metal, x, 6.42, z, 0.025, 0.015, 4.1);
  }
  for (const roof of roofParts) layer(roof);
  // The glazed equipment tower and the rotor are inaccessible rooftop exhibits.
  box(M.glass, 5.8, 8.25, -5.5, 3.6, 3.8, 3.6);
  for (const x of [4.03, 7.57]) for (const z of [-7.27, -3.73]) box(M.metal, x, 8.25, z, 0.12, 3.8, 0.12);
  box(M.dark, 5.8, 10.25, -5.5, 3.8, 0.2, 3.8); box(M.metal, 5.8, 11.35, -5.5, 0.26, 2, 0.26);
  layer({ x: 5.8, z: -5.5, w: 3.8, d: 3.8, minY: 6.32, maxY: 10.35 });
  layer({ x: 5.8, z: -5.5, w: 4.4, d: 0.55, minY: 10.15, maxY: 14.55 });
  label('EXIT / 出口', 'WALKWAY', 0, 3.35, 9.04, 2.0, 0.45, Math.PI);

  // The demonstration duct, fan and airflow remain inside the bench collision.
  box(M.dark, -4.8, 0.62, -4.4, 7.4, 1.24, 2.5); solid(-4.8, -4.4, 7.4, 2.5, 2.85);
  for (const x of [-7.8, -1.8]) box(M.metal, x, 1.9, -4.4, 0.16, 1.5, 2.2);
  box(M.glass, -4.8, 1.9, -4.4, 6.1, 1.5, 2.2);
  for (const y of [1.15, 2.65]) for (const z of [-5.45, -3.35]) box(M.metal, -4.8, y, z, 6.1, 0.1, 0.1);
  for (const x of [-6.8, -4.8, -2.8]) box(M.metal, x, 1.9, -3.32, 0.06, 1.5, 0.06);
  label('风洞演示 / SIMULATION', 'PRESS E  ·  NOT LIVE WIND DATA', -4.8, 3.2, -9.04, 7.8, 0.62);
  for (const [x, title, detail] of [[-6.9, '扇叶', 'FAN'], [-5.1, '流线', 'AIRFLOW'], [-3.3, '模型', 'MODEL']]) {
    box(M.blue, x, 0.73, -2.99, 1.5, 0.48, 0.06);
    label(title, detail, x, 0.73, -2.94, 1.32, 0.38);
  }
  // A miniature block shows how the simulated airflow moves past buildings.
  box(M.dark, -3.7, 1.3, -4.92, 1.9, 0.12, 0.85);
  for (const [x, height, width, material] of [[-4.3, 0.65, 0.38, M.metal], [-3.7, 1.05, 0.48, M.wall], [-3.1, 0.72, 0.38, M.blue]]) {
    box(material, x, 1.36 + height / 2, -4.92, width, height, 0.5);
    for (let y = 1.52; y < 1.36 + height - 0.06; y += 0.2) box(M.dark, x, y, -4.66, width * 0.75, 0.055, 0.025);
  }
  const fanRim = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.04, 8, 32), M.metal);
  fanRim.position.set(-6.8, 1.9, -4.4); fanRim.rotation.y = Math.PI / 2; group.add(fanRim);
  // Separate sensor bench, instruments and a physical console.
  box(M.dark, 5.1, 0.58, -4.9, 6.8, 1.16, 2.1); solid(5.1, -4.9, 6.8, 2.1, 2.8);
  box(M.metal, 5.1, 1.2, -4.9, 6.9, 0.12, 2.2);
  for (const x of [2.9, 5.1, 7.3]) {
    box(M.blue, x, 1.48, -4.85, 1.5, 0.5, 1.1); box(M.dark, x, 1.8, -5.15, 1.25, 0.45, 0.12);
    box(M.light, x, 1.8, -5.07, 1.05, 0.27, 0.04);
    for (const y of [1.75, 1.84]) box(M.dark, x, y, -5.04, 0.82, 0.018, 0.012);
    for (const dx of [-0.4, 0, 0.4]) box(M.metal, x + dx, 1.78, -4.28, 0.16, 0.07, 0.12);
  }
  round(M.metal, 2.9, 2.18, -4.9, 0.08, 0.76);
  box(M.metal, 2.9, 2.57, -4.9, 0.9, 0.06, 0.06);
  part(CONE, M.blue, 3.36, 2.57, -4.9, 0.16, 0.25, 0.16, -Math.PI / 2);
  box(M.blue, 2.49, 2.65, -4.9, 0.22, 0.22, 0.05);
  round(M.metal, 5.1, 2.18, -4.9, 0.08, 0.76);
  box(M.metal, 5.1, 2.57, -4.9, 0.8, 0.05, 0.05); box(M.metal, 5.1, 2.57, -4.9, 0.05, 0.05, 0.8);
  for (const [dx, dz] of [[-0.4, 0], [0.4, 0], [0, -0.4], [0, 0.4]]) {
    round(M.blue, 5.1 + dx, 2.57, -4.9 + dz, 0.24, 0.14);
    round(M.dark, 5.1 + dx, 2.646, -4.9 + dz, 0.16, 0.014);
  }
  for (const dx of [-0.28, 0, 0.28]) {
    round(M.glass, 7.3 + dx, 2.2, -4.9, 0.13, 0.75); round(M.metal, 7.3 + dx, 2.6, -4.9, 0.16, 0.08);
  }
  // A static pressure dial sits in front of the sample tubes.
  box(M.metal, 7.3, 1.79, -4.23, 0.12, 0.18, 0.09);
  part(DISK, M.dark, 7.3, 2.2, -4.21, 0.82, 0.82, 1);
  part(DISK, M.wall, 7.3, 2.2, -4.20, 0.7, 0.7, 1);
  for (let i = 0; i < 8; i += 1) {
    const angle = i * Math.PI / 4;
    box(M.dark, 7.3 + Math.sin(angle) * 0.28, 2.2 + Math.cos(angle) * 0.28, -4.18, 0.025, 0.075, 0.012, -angle);
  }
  box(M.blue, 7.35, 2.25, -4.16, 0.025, 0.28, 0.016, -Math.PI / 4);
  part(DISK, M.dark, 7.3, 2.2, -4.14, 0.075, 0.075, 1);
  for (const [x, title, detail] of [[2.9, '风向', 'DIRECTION'], [5.1, '风速', 'WIND SPEED'], [7.3, '气压', 'PRESSURE']]) {
    label(title, detail, x, 0.72, -3.83, 1.8, 0.42);
  }
  label('风速 · 风向 · 气压', 'SENSOR DISPLAY  ·  STATIC', 5.2, 3.2, -9.04, 7.0, 0.62);
  for (const x of [3.0, 5.0, 7.0]) {
    box(M.dark, x, 1.25, 5.2, 1.35, 2.5, 0.95); solid(x, 5.2, 1.35, 0.95, 2.5);
    box(M.blue, x, 1.38, 4.7, 1.12, 1.85, 0.06);
    for (const y of [0.72, 1.14, 1.56, 1.98]) box(M.metal, x, y, 4.66, 0.94, 0.035, 0.025);
  }
  label('观测设备', 'INSTRUMENTS', 5, 2.95, 4.65, 5.3, 0.48, Math.PI);
  box(M.wood, -5.2, 0.54, 5.3, 4.1, 0.16, 0.85); solid(-5.2, 5.3, 4.1, 0.95, 0.7);
  for (const x of [-6.95, -3.45]) for (const z of [5, 5.6]) box(M.dark, x, 0.25, z, 0.09, 0.5, 0.09);
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.43, 32).rotateX(-Math.PI / 2), M.light);
  marker.name = 'AERO wind demonstration marker'; marker.position.set(0, 0.025, 2.5); group.add(marker);
  label('按 E 切换风速', 'SIMULATED WIND', 0, 2.5, -0.66, 3.2, 0.55);
  box(M.dark, 0, 1.03, -1.1, 3.8, 2.06, 0.7); box(M.dark, 0, 2.5, -0.72, 3.4, 0.68, 0.08);
  solid(0, -1.1, 3.8, 0.8, 2.84);
  box(M.blue, 0, 1.42, -0.72, 3.3, 0.75, 0.05);
  for (const [x, name] of [[-1.1, 'LOW'], [0, 'MID'], [1.1, 'HIGH']]) label(name, '', x, 1.79, -0.64, 0.8, 0.2);
  for (const x of [-1.1, 0, 1.1]) {
    box(M.metal, x, 1.1, -0.66, 0.48, 0.08, 0.05);
    for (const dx of [-0.14, 0, 0.14]) box(M.dark, x + dx, 1.1, -0.63, 0.05, 0.04, 0.02);
  }

  for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length); mesh.name = 'AERO architectural detail';
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix)); mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  }
  const light = new THREE.PointLight(0xe0fff4, 85, 24, 2); light.position.set(0, 5.3, 0); group.add(light);
  return { group, colliders, layerColliders, width: 20, depth: 21, height: 14.55,
    shelters: roofParts.map(({ x, z, w, d, minY, maxY }) => ({ x, z, w, d, y: (minY + maxY) / 2, h: maxY - minY })),
    entrances: [{ axis: 'z', side: 1, offset: 9.2, width: 4.4 }],
    setNight(night) { facadeLight.emissiveIntensity = 0.06 + night * 1.1; } };
}

export function nearAeroControl(position) {
  const x = AERO_STATION.x - position.x, z = AERO_STATION.z - position.z;
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.7 && Math.hypot(x, z - 2.5) < 1.3;
}

export function createAeroActivity() {
  const group = new THREE.Group(); group.name = 'AERO simulated wind activity';
  group.position.set(AERO_STATION.x, 0, AERO_STATION.z); group.rotation.y = Math.PI;
  const rotor = new THREE.Group(); rotor.name = 'AERO rooftop demonstration rotor'; rotor.position.set(5.8, 12.35, -5.5); group.add(rotor);
  const hub = new THREE.Mesh(ROUND, M.metal); hub.rotation.x = Math.PI / 2; hub.scale.set(0.5, 0.24, 0.5); rotor.add(hub);
  for (let blade = 0; blade < 3; blade += 1) {
    const spoke = new THREE.Group(); spoke.rotation.z = blade * Math.PI * 2 / 3; rotor.add(spoke);
    const vane = new THREE.Mesh(BOX, M.wall); vane.position.y = 1.05; vane.scale.set(0.24, 1.8, 0.08); vane.rotation.z = -0.12; spoke.add(vane);
    const stripe = new THREE.Mesh(BOX, M.blue); stripe.position.set(0, 1.4, 0.05); stripe.scale.set(0.15, 0.48, 0.04); spoke.add(stripe);
  }
  const fan = new THREE.Group(); fan.name = 'AERO wind tunnel fan'; fan.position.set(-6.8, 1.9, -4.4); fan.rotation.y = Math.PI / 2; group.add(fan);
  const center = new THREE.Mesh(ROUND, M.metal); center.rotation.x = Math.PI / 2; center.scale.set(0.25, 0.1, 0.25); fan.add(center);
  for (let blade = 0; blade < 4; blade += 1) {
    const spoke = new THREE.Group(); spoke.rotation.z = blade * Math.PI / 2; fan.add(spoke);
    const vane = new THREE.Mesh(BOX, M.blue); vane.position.y = 0.3; vane.scale.set(0.14, 0.45, 0.06); vane.rotation.z = -0.25; spoke.add(vane);
  }
  const streamers = [];
  for (let row = 0; row < 3; row += 1) for (let i = 0; i < 3; i += 1) {
    const arrow = new THREE.Mesh(BOX, M.light); arrow.position.set(-5.7 + i * 1.25, 1.55 + row * 0.33, -3.75); arrow.scale.set(0.46, 0.035, 0.035); group.add(arrow); streamers.push(arrow);
  }
  const levels = [];
  for (let i = 0; i < 3; i += 1) {
    const material = M.light.clone(), bar = new THREE.Mesh(BOX, material); bar.position.set(-1.1 + i * 1.1, 1.4, -0.68); bar.scale.set(0.8, 0.35, 0.035); group.add(bar); levels.push(material);
  }
  const names = ['低风', '中风', '强风'], speeds = [0.5, 1.5, 3.0]; let mode = 0, time = 0;
  const updateLevels = () => levels.forEach((material, index) => { material.emissiveIntensity = index <= mode ? 0.9 : 0.04; material.color.setHex(index <= mode ? 0xb6f6e3 : 0x35525a); });
  updateLevels(); group.visible = false;
  return {
    group,
    hint(position) { return nearAeroControl(position) ? '风洞演示 · 按 E 切换风速（模拟）' : ''; },
    interact() { mode = (mode + 1) % names.length; updateLevels(); return { message: `风洞演示：${names[mode]}（模拟）` }; },
    update(delta, visible) {
      group.visible = visible; if (!visible) return;
      time += delta * speeds[mode]; rotor.rotation.z = time; fan.rotation.z = time * 2;
      streamers.forEach((arrow, index) => { arrow.position.x = -5.9 + ((index % 3 * 1.25 + time * 0.7) % 3.75); });
    },
  };
}
