import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const SPOKE_CYCLE = { x: 337.5, z: 292.5, entranceX: 337.5, entranceZ: 282.25 };
export const SPOKE_NAVIGATION_AREAS = [
  { minX: 335, maxX: 340, minZ: 279.5, maxZ: 283.5 },
  { minX: 336, maxX: 355.5, minZ: 279.5, maxZ: 281.5 },
  { minX: 349.2, maxX: 355.5, minZ: 229.5, maxZ: 281.5 },
];
export const SPOKE_NAVIGATION_ROUTES = [
  [{ x: 337.5, z: 280.5, height: 0 }, { x: SPOKE_CYCLE.entranceX, z: SPOKE_CYCLE.entranceZ, height: 0 }],
  [{ x: 337.5, z: 280.5, height: 0 }, { x: 354.5, z: 280.5, height: 0 },
    { x: 354.5, z: 259.5, height: 0 }, { x: 350.2, z: 259.5, height: 0 },
    { x: 350.2, z: 230.5, height: 0 }, { x: 337.5, z: 230.5, height: 0 }],
];

const slabs = [
  { x: 0, z: 0, w: 18.6, d: 18.4, minY: 6.15, maxY: 6.38 },
  { x: 0, z: 9.45, w: 7.4, d: 1.1, minY: 3.55, maxY: 3.75 },
  { x: -3.5, z: -1.4, w: 9.8, d: 14.2, minY: 6.38, maxY: 7.66 },
];
export const SPOKE_ROOFS = slabs.map(({ x, z, w, d, minY, maxY }) => ({
  minX: SPOKE_CYCLE.x - x - w / 2, maxX: SPOKE_CYCLE.x - x + w / 2,
  minZ: SPOKE_CYCLE.z - z - d / 2, maxZ: SPOKE_CYCLE.z - z + d / 2, minY, maxY,
}));

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
const WHEEL = new THREE.TorusGeometry(0.92, 0.095, 10, 48);
const RIM = new THREE.TorusGeometry(0.84, 0.025, 8, 48);
const SIDE_RIM = RIM.clone().rotateY(Math.PI / 2);
const AXLE = CYLINDER.clone().rotateX(Math.PI / 2);
const WRENCH_HEAD = new THREE.TorusGeometry(0.09, 0.025, 8, 20, Math.PI * 1.55);
const WASHER = new THREE.TorusGeometry(0.06, 0.012, 6, 16).rotateX(Math.PI / 2);
const M = {
  wall: new THREE.MeshStandardMaterial({ color: 0xd4d9d2, roughness: 0.84 }),
  concrete: new THREE.MeshStandardMaterial({ color: 0xb7c3c0, roughness: 0.94 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xb8c6c2, roughness: 0.92 }),
  charcoal: new THREE.MeshStandardMaterial({ color: 0x24383f, roughness: 0.54, metalness: 0.3 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xa7bbc0, roughness: 0.36, metalness: 0.7 }),
  orange: new THREE.MeshStandardMaterial({ color: 0xe28b4e, roughness: 0.62 }),
  blue: new THREE.MeshStandardMaterial({ color: 0x346779, roughness: 0.48, metalness: 0.3 }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x17272e, roughness: 0.95 }),
  light: new THREE.MeshStandardMaterial({ color: 0xe8f5eb, emissive: 0xb0d5c6, emissiveIntensity: 0.4 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xb6dcda, roughness: 0.2, transparent: true, opacity: 0.23, depthWrite: false, side: THREE.DoubleSide }),
};

function sign(title, detail, width, height) {
  const canvas = document.createElement('canvas'); canvas.height = 160; canvas.width = Math.ceil(160 * width / height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error(`单车服务所无法创建标识：${title}`);
  context.fillStyle = '#263e46'; context.fillRect(0, 0, canvas.width, canvas.height);
  context.textAlign = 'center'; context.font = 'bold 62px sans-serif';
  const accentX = Math.max(18, (canvas.width - context.measureText(title).width) / 2 - 26);
  context.fillStyle = '#e59b63'; context.fillRect(accentX, 18, 8, 122);
  context.fillStyle = '#f2f5e9'; context.fillText(title, canvas.width / 2, 78);
  context.fillStyle = '#c6dcd6'; context.font = '24px sans-serif'; context.fillText(detail, canvas.width / 2, 125);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
}

export function createSpokeCycle() {
  const group = new THREE.Group(), colliders = [], layerColliders = [], batches = new Map(), anchor = new THREE.Object3D();
  group.name = 'SPOKE coastal cycle service';
  function part(geometry, material, x, y, z, w, h, d, rotation = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry);
    if (!materials.has(material)) materials.set(material, []);
    anchor.position.set(x, y, z); anchor.rotation.set(0, 0, rotation); anchor.scale.set(w, h, d); anchor.updateMatrix();
    materials.get(material).push(anchor.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d, rotation = 0) => part(BOX, material, x, y, z, w, h, d, rotation);
  const cylinder = (material, x, y, z, diameter, height, rotation = 0) => part(CYLINDER, material, x, y, z, diameter, height, diameter, rotation);
  function rod(material, a, b, diameter) {
    const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy);
    cylinder(material, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, diameter, length, -Math.atan2(dx, dy));
  }
  function solid(x, z, w, d, height) {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      kind: 'building', cameraMaxY: height, flightMaxY: height, walkMaxY: height });
  }
  function layer({ x, z, w, d, minY, maxY }) {
    layerColliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind: 'building' });
  }
  function label(title, detail, x, y, z, w, h, angle = 0) {
    const face = sign(title, detail, w, h); face.position.set(x, y, z); face.rotation.y = angle; face.name = title; group.add(face);
  }

  // An open street entry between opaque piers and glazed bays.
  box(M.floor, 0, -0.025, 0, 20, 0.05, 20);
  box(M.concrete, 0, 0.005, 0, 18.4, 0.01, 18.4);
  for (const x of [-7, -3.5, 0, 3.5, 7]) box(M.metal, x, 0.012, 0, 0.018, 0.006, 18.2);
  for (const z of [-7, -3.5, 0, 3.5, 7]) box(M.metal, 0, 0.013, z, 18.2, 0.006, 0.018);
  for (const x of [-5.75, 5.75]) {
    solid(x, 9.215, 6.9, 0.33, 6.35);
    box(M.wall, x, 0.19, 9.15, 4.7, 0.38, 0.2);
    box(M.wall, x, 3.48, 9.15, 4.7, 0.44, 0.2);
    box(M.glass, x, 1.83, 9.15, 4.5, 2.9, 0.06);
  }
  for (const x of [-8.6, -2.9, 2.9, 8.6]) box(M.wall, x, 1.85, 9.15, 1.2, 3.7, 0.2);
  for (const x of [-8.05, -3.45, 3.45, 8.05]) box(M.charcoal, x, 1.8, 9.31, 0.12, 2.9, 0.1);
  for (const y of [0.32, 3.28]) for (const x of [-5.75, 5.75]) box(M.charcoal, x, y, 9.31, 4.7, 0.12, 0.1);
  box(M.charcoal, 0, 4.34, 9.15, 18.5, 1.28, 0.2);
  box(M.wall, 0, 5.68, 9.15, 18.5, 1.4, 0.2);
  box(M.charcoal, 0, 3.65, 9.45, 7.4, 0.2, 1.1);
  box(M.light, 0, 3.53, 9.45, 6.8, 0.025, 0.85);
  label('SPOKE / 滨海单车服务所', 'CYCLE CARE  ·  TOOLS  ·  COMMUNITY', 0, 5.45, 9.29, 17.5, 0.84);
  for (const x of [-8.8, -8.25, -7.7, 7.7, 8.25, 8.8]) box(M.orange, x, 4.4, 9.3, 0.16, 1.9, 0.16);

  // The stepped clerestory keeps a recognizable roofline in the neighborhood.
  for (const side of [-1, 1]) {
    for (const z of [-6.8, 6.8]) box(M.wall, side * 9.2, 3.08, z, 0.2, 6.16, 4.8);
    box(M.glass, side * 9.2, 3.08, 0, 0.08, 5.8, 8.8);
    for (const z of [-4.45, 0, 4.45]) box(M.charcoal, side * 9.09, 3.08, z, 0.08, 6.16, 0.12);
    solid(side * 9.175, 0, 0.25, 18.4, 6.35);
  }
  box(M.wall, 0, 3.08, -9.2, 18.6, 6.16, 0.2); solid(0, -9.2, 18.6, 0.2, 6.35);
  box(M.charcoal, 0, 6.265, 0, 18.6, 0.23, 18.4);
  box(M.wall, -3.5, 6.83, -1.4, 9.4, 0.9, 13.8);
  box(M.glass, -3.5, 7.32, -1.4, 9.4, 0.16, 13.8);
  box(M.charcoal, -3.5, 7.47, -1.4, 9.8, 0.16, 14.2);
  for (const x of [-7.5, -5.9, -4.3, -2.7, -1.1, 0.5]) box(M.metal, x, 7.60, -1.4, 0.08, 0.12, 13.6);
  for (const z of [-5, 0, 5]) for (const x of [-5, 0, 5]) box(M.light, x, 6.04, z, 2.6, 0.035, 0.14);
  slabs.forEach(layer);
  layer({ x: 0, z: 9.15, w: 18.5, d: 0.2, minY: 3.7, maxY: 6.38 });
  layer({ x: 0, z: 9.45, w: 6.8, d: 0.85, minY: 3.5175, maxY: 3.5425 });
  for (const z of [-5, 0, 5]) for (const x of [-5, 0, 5])
    layer({ x, z, w: 2.6, d: 0.14, minY: 6.0225, maxY: 6.0575 });

  // Bicycle on a repair stand: a 0.77 m wheel and 1.22 m wheelbase, raised for service.
  const bikeScale = 0.38, bikeX = (x) => -5.3 + (x + 5.3) * bikeScale;
  const bikeY = (y) => 0.38 + y * bikeScale, bikeZ = (z) => -2.7 + (z + 2.7) * bikeScale;
  const bikePart = (geometry, material, x, y, z, w, h, d, rotation = 0) =>
    part(geometry, material, bikeX(x), bikeY(y), bikeZ(z), w * bikeScale, h * bikeScale, d * bikeScale, rotation);
  const bikeRod = (material, a, b, diameter) => rod(material,
    [bikeX(a[0]), bikeY(a[1]), bikeZ(a[2])], [bikeX(b[0]), bikeY(b[1]), bikeZ(b[2])], diameter * bikeScale);
  for (const x of [-6.85, -3.65]) {
    bikePart(WHEEL, M.rubber, x, 1.17, -2.7, 1, 1, 1);
    bikePart(RIM, M.metal, x, 1.17, -2.69, 1, 1, 1);
    bikePart(AXLE, M.charcoal, x, 1.17, -2.65, 0.18, 0.18, 0.12);
    for (let i = 0; i < 12; i += 1) {
      const a = i * Math.PI / 6;
      bikeRod(M.metal, [x, 1.17, -2.68], [x + Math.cos(a) * 0.8, 1.17 + Math.sin(a) * 0.8, -2.68], 0.025);
    }
  }
  const rear = [-6.85, 1.17, -2.62], crank = [-5.4, 1.12, -2.62], seat = [-5.8, 2.1, -2.62], head = [-4.35, 2.07, -2.62], front = [-3.65, 1.17, -2.62];
  for (const [a, b] of [[rear, seat], [seat, crank], [crank, rear], [seat, head], [head, crank], [head, front]]) bikeRod(M.blue, a, b, 0.105);
  bikeRod(M.metal, seat, [-5.92, 2.39, -2.62], 0.07); bikePart(BOX, M.charcoal, -5.98, 2.4, -2.62, 0.58, 0.10, 0.26);
  bikeRod(M.metal, head, [-4.23, 2.37, -2.62], 0.07); bikePart(BOX, M.charcoal, -4.23, 2.39, -2.62, 0.12, 0.08, 0.55);
  for (const z of [-2.87, -2.37]) {
    bikePart(AXLE, M.rubber, -4.23, 2.39, z, 0.13, 0.13, 0.22);
    bikeRod(M.metal, [-4.23, 2.36, z], [-4.08, 2.19, z], 0.045);
  }
  bikePart(RIM, M.metal, -5.4, 1.12, -2.50, 0.24, 0.24, 0.24);
  bikePart(RIM, M.metal, -6.85, 1.17, -2.50, 0.14, 0.14, 0.14);
  for (const [a, b] of [
    [[-6.85, 1.288, -2.48], [-5.4, 1.322, -2.48]],
    [[-6.85, 1.052, -2.48], [-5.4, 0.918, -2.48]],
  ]) bikeRod(M.charcoal, a, b, 0.035);
  bikeRod(M.metal, [-5.4, 1.12, -2.55], [-5.12, 0.91, -2.55], 0.06);
  bikePart(BOX, M.charcoal, -5.08, 0.91, -2.55, 0.28, 0.06, 0.18);
  box(M.charcoal, -5.3, 0.10, -3.15, 1.1, 0.2, 0.6);
  cylinder(M.metal, -5.3, 0.69, -3.15, 0.10, 1.18);
  box(M.orange, -5.3, 1.25, -2.9, 0.14, 0.12, 0.56);
  for (const x of [-5.37, -5.23]) box(M.charcoal, x, 1.16, -2.67, 0.04, 0.16, 0.14);
  solid(-5.3, -2.95, 2.3, 1.1, 1.38);

  // Workbench, tool board and a distinct freestanding floor pump.
  box(M.charcoal, 5.1, 0.84, -3.3, 4.8, 0.16, 1.8); solid(5.1, -3.3, 4.8, 1.8, 1.15);
  for (const x of [3, 7.2]) for (const z of [-4, -2.6]) box(M.metal, x, 0.41, z, 0.1, 0.82, 0.1);
  box(M.wall, 5.1, 2.1, -4.22, 4.2, 1.9, 0.10); solid(5.1, -4.165, 4.2, 0.29, 3.05);
  for (const x of [3.35, 3.65, 3.95, 4.25, 4.55, 4.85, 5.15, 5.45, 5.75, 6.05, 6.35, 6.65, 6.95]) {
    for (const y of [1.35, 1.65, 1.95, 2.25, 2.55, 2.85]) box(M.charcoal, x, y, -4.158, 0.025, 0.025, 0.012);
  }
  for (const x of [3.45, 4.55, 5.65, 6.75]) {
    cylinder(M.metal, x, 1.98, -4.14, 0.055, 0.38);
    part(WRENCH_HEAD, M.metal, x, 2.24, -4.14, 1, 1, 1);
  }
  for (const x of [4.0, 5.1]) {
    cylinder(M.metal, x, 1.92, -4.14, 0.035, 0.26);
    cylinder(M.orange, x, 2.1, -4.14, 0.11, 0.18);
  }
  for (const side of [-1, 1]) {
    rod(M.metal, [6.2, 2.2, -4.14], [6.2 + side * 0.11, 2.34, -4.14], 0.045);
    rod(M.orange, [6.2, 2.2, -4.14], [6.2 + side * 0.12, 1.93, -4.14], 0.065);
  }
  part(AXLE, M.charcoal, 6.2, 2.2, -4.095, 0.08, 0.08, 0.03);
  for (const x of [4.1, 5.1, 6.1]) {
    box(M.blue, x, 0.945, -3.2, 0.6, 0.04, 0.5);
    for (const z of [-3.43, -2.97]) box(M.blue, x, 1.035, z, 0.6, 0.18, 0.04);
    for (const dx of [-0.28, 0.28]) box(M.blue, x + dx, 1.035, -3.2, 0.04, 0.18, 0.42);
  }
  for (const dx of [-0.14, 0, 0.14]) for (const z of [-3.29, -3.11]) cylinder(M.metal, 4.1 + dx, 1.005, z, 0.07, 0.08);
  for (const dx of [-0.14, 0, 0.14]) part(WASHER, M.metal, 5.1 + dx, 0.977, -3.2, 1, 1, 1);
  for (const dx of [-0.14, 0.14]) box(M.charcoal, 6.1 + dx, 0.995, -3.2, 0.16, 0.06, 0.23);
  cylinder(M.blue, 7.6, 0.73, 2.9, 0.28, 1.3);
  box(M.charcoal, 7.6, 0.12, 2.9, 0.8, 0.12, 0.55);
  box(M.charcoal, 7.6, 1.42, 2.9, 0.75, 0.1, 0.1);
  solid(7.6, 2.9, 0.9, 0.65, 1.5);
  label('TOOLS / 自助工具', 'DISPLAY  ·  SERVICE EQUIPMENT', 5.1, 3.45, -4.11, 4.8, 0.55);

  // Shelves are open at the front so the parts remain visible.
  box(M.wall, -8.7, 1.65, 4.0, 0.12, 3.2, 3.4);
  for (const z of [2.35, 5.65]) box(M.charcoal, -8.1, 1.65, z, 1.2, 3.2, 0.1);
  for (const y of [0.22, 0.95, 1.68, 2.41, 3.08]) box(M.metal, -8.1, y, 4, 1.2, 0.08, 3.3);
  for (const y of [0.58, 1.31, 2.04, 2.77]) for (const z of [2.85, 4, 5.15]) {
    part(SIDE_RIM, M.rubber, -7.92, y, z, 0.33, 0.33, 0.33);
    box(M.orange, -8.4, y, z, 0.16, 0.12, 0.15);
  }
  solid(-8.1, 4, 1.32, 3.5, 3.25);
  label('CHECK / 单车检查', 'PRESS E  ·  SIMULATED DISPLAY', 0, 3.8, -9.06, 8.5, 0.62);
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.43, 32).rotateX(-Math.PI / 2), M.light);
  marker.name = 'SPOKE check interaction marker'; marker.position.set(0, 0.025, 0.5); group.add(marker);

  for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
    mesh.name = 'SPOKE architectural detail'; matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  }
  const light = new THREE.PointLight(0xffebd5, 80, 24, 2); light.position.set(0, 4.2, -1); group.add(light);
  return { group, colliders, layerColliders, width: 20, depth: 20, height: 7.7,
    shelters: slabs.map(({ x, z, w, d, minY, maxY }) => ({ x, z, w, d, y: (minY + maxY) / 2, h: maxY - minY })),
    entrances: [{ axis: 'z', side: 1, offset: 9.15, width: 4.6 }] };
}

export function nearSpokeCheck(position) {
  const x = SPOKE_CYCLE.x - position.x, z = SPOKE_CYCLE.z - position.z;
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.7 && Math.hypot(x, z - 0.5) < 1.3;
}

function checkBoard(index, title, lines) {
  const canvas = document.createElement('canvas'); canvas.width = 1200; canvas.height = 512;
  const context = canvas.getContext('2d');
  if (!context) throw new Error(`单车检查无法创建示意：${title}`);
  context.fillStyle = '#263e46'; context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = '#a8d9cd'; context.lineWidth = 13; context.lineCap = 'round';
  if (index === 0) {
    context.beginPath(); context.arc(220, 245, 126, 0, Math.PI * 2); context.stroke();
    context.beginPath(); context.arc(220, 245, 96, 0, Math.PI * 2); context.stroke();
    for (let i = 0; i < 12; i += 1) {
      const angle = i * Math.PI / 6;
      context.beginPath(); context.moveTo(220 + 100 * Math.cos(angle), 245 + 100 * Math.sin(angle));
      context.lineTo(220 + 122 * Math.cos(angle), 245 + 122 * Math.sin(angle)); context.stroke();
    }
  } else if (index === 1) {
    context.beginPath(); context.arc(220, 250, 120, 0, Math.PI * 2); context.stroke();
    context.beginPath(); context.arc(220, 250, 52, 0, Math.PI * 2); context.stroke();
    context.strokeStyle = '#eaa16c'; context.lineWidth = 24;
    context.beginPath(); context.moveTo(124, 160); context.lineTo(162, 190); context.lineTo(162, 310); context.lineTo(124, 340); context.stroke();
  } else {
    context.beginPath(); context.arc(165, 245, 75, -Math.PI / 2, Math.PI / 2); context.stroke();
    context.beginPath(); context.moveTo(165, 170); context.lineTo(165, 320); context.stroke();
    context.strokeStyle = '#eaa16c';
    for (const offset of [-75, 0, 75]) {
      context.beginPath(); context.moveTo(265, 245 + offset * 0.45); context.lineTo(345, 245 + offset); context.stroke();
    }
  }
  context.fillStyle = '#f4f6eb'; context.textAlign = 'left'; context.font = 'bold 70px sans-serif';
  context.fillText(title, 420, 145);
  context.fillStyle = '#d3e4df'; context.font = '36px sans-serif';
  context.fillText(lines[0], 420, 240); context.fillText(lines[1], 420, 300);
  context.fillStyle = '#e8ac7c'; context.font = '28px sans-serif';
  context.fillText('模拟示意  ·  SIMULATED  ·  按 E 切换', 420, 420);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(5.7, 2.4), new THREE.MeshBasicMaterial({ map: texture }));
}

export function createSpokeActivity() {
  const group = new THREE.Group(); group.name = 'SPOKE simulated safety check';
  group.position.set(SPOKE_CYCLE.x, 0, SPOKE_CYCLE.z); group.rotation.y = Math.PI;
  const modes = [
    ['轮胎检查', ['检查胎面、侧壁与异物', '参考胎侧标示检查胎压'], 'TIRE'],
    ['刹车检查', ['检查刹把回弹', '确认刹车片磨损情况'], 'BRAKE'],
    ['车灯检查', ['出行前检查前后车灯', '确认反光片保持清洁'], 'LIGHTS'],
  ];
  const boards = modes.map(([title, lines, name], index) => {
    const board = checkBoard(index, title, lines); board.name = `SPOKE ${name}`;
    board.position.set(0, 1.95, -9.04); board.visible = index === 0; group.add(board); return board;
  });
  let current = 0; group.visible = false;
  return {
    group,
    hint(position) { return nearSpokeCheck(position) ? '单车检查示意（模拟）· 按 E 或点击互动切换' : ''; },
    interact() { boards[current].visible = false; current = (current + 1) % boards.length; boards[current].visible = true; return { message: `单车检查示意：${modes[current][0]}（模拟）` }; },
    update(visible) { group.visible = visible; },
  };
}
