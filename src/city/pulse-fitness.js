import * as THREE from 'three';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
const M = {
  paving: new THREE.MeshStandardMaterial({ color: 0xa2aba5, roughness: 0.93 }),
  floor: new THREE.MeshStandardMaterial({ color: 0x898d82, roughness: 0.9 }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x323d3d, roughness: 0.96 }),
  wall: new THREE.MeshStandardMaterial({ color: 0xd8d9ca, roughness: 0.83, emissive: 0x7e988c, emissiveIntensity: 0.02 }),
  tower: new THREE.MeshStandardMaterial({ color: 0x384f58, roughness: 0.42, metalness: 0.48 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x1f3035, roughness: 0.58, metalness: 0.28 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xa8b9b6, roughness: 0.36, metalness: 0.7 }),
  accent: new THREE.MeshStandardMaterial({ color: 0x319e91, roughness: 0.48, metalness: 0.22 }),
  warm: new THREE.MeshStandardMaterial({ color: 0xd28b51, roughness: 0.75 }),
  upholstery: new THREE.MeshStandardMaterial({ color: 0x42635f, roughness: 0.92 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xc5e3d9, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, roughness: 0.22 }),
  windows: new THREE.MeshStandardMaterial({ color: 0x729994, emissive: 0x38615c, emissiveIntensity: 0.08, roughness: 0.3, metalness: 0.35 }),
  glow: new THREE.MeshStandardMaterial({ color: 0xffedcb, emissive: 0xffc98b, emissiveIntensity: 0.34, roughness: 0.5 }),
  screen: new THREE.MeshStandardMaterial({ color: 0x83cfc2, emissive: 0x4bb2a1, emissiveIntensity: 0.22, roughness: 0.5 }),
};
let signMaterial, displayMaterial, displayContext, displayFrame = -1;

export function setPulseFitnessLighting(night) {
  M.wall.emissiveIntensity = 0.02 + night * 0.12;
  M.windows.emissiveIntensity = 0.08 + night * 0.55;
  M.glow.emissiveIntensity = 0.34 + night * 1.1;
  M.screen.emissiveIntensity = 0.22 + night * 0.7;
  if (signMaterial) signMaterial.emissiveIntensity = 0.1 + night * 0.8;
}

export function updatePulseFitnessScreen(time) {
  if (!displayContext) return;
  const frame = Math.floor(time * 4);
  if (frame === displayFrame) return;
  displayFrame = frame;
  const ctx = displayContext, phase = frame / 4;
  ctx.fillStyle = '#173b3b'; ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = '#d9f1df'; ctx.font = 'bold 28px sans-serif'; ctx.fillText('PULSE / TRAINING', 24, 40);
  ctx.fillStyle = '#8cd7c2'; ctx.font = '18px sans-serif'; ctx.fillText('MOVE  ·  TRAIN  ·  RECOVER', 24, 68);
  ctx.strokeStyle = '#67d8bd'; ctx.lineWidth = 4; ctx.beginPath();
  for (let x = 0; x <= 440; x += 8) {
    const wave = Math.sin((x / 23) - phase * 2) * 13 + Math.sin((x / 9) - phase * 3) * 5;
    if (x === 0) ctx.moveTo(34, 132 + wave); else ctx.lineTo(34 + x, 132 + wave);
  }
  ctx.stroke();
  ctx.fillStyle = '#6b9290'; ctx.fillRect(34, 186, 440, 12);
  ctx.fillStyle = '#78dfc3'; ctx.fillRect(34, 186, 440 * (phase % 12) / 12, 12);
  ctx.fillStyle = '#d9f1df'; ctx.font = '17px sans-serif'; ctx.fillText('STUDIO PROGRAM  /  OPEN DAILY', 34, 230);
  displayMaterial.map.needsUpdate = true;
}

function builder(group) {
  const buckets = new Map(), colliders = [], dummy = new THREE.Object3D();
  function push(geometry, material) {
    if (!buckets.has(geometry)) buckets.set(geometry, new Map());
    const materials = buckets.get(geometry);
    if (!materials.has(material)) materials.set(material, []);
    dummy.updateMatrix();
    materials.get(material).push(dummy.matrix.clone());
  }
  function part(geometry, material, x, y, z, w, h, d, rz = 0) {
    dummy.position.set(x, y, z); dummy.rotation.set(0, 0, rz); dummy.scale.set(w, h, d);
    push(geometry, material);
  }
  const box = (material, x, y, z, w, h, d) => part(BOX, material, x, y, z, w, h, d);
  const round = (material, x, y, z, w, h, d, rz = 0) => part(CYLINDER, material, x, y, z, w, h, d, rz);
  function rail(material, from, to, width) {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), vector = b.clone().sub(a);
    dummy.position.copy(a.add(b).multiplyScalar(0.5));
    dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vector.clone().normalize());
    dummy.scale.set(width, vector.length(), width); push(CYLINDER, material);
  }
  const solid = (x, z, w, d, top) => colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, kind: 'building', cameraMaxY: top, flightMaxY: top });
  function finish() {
    for (const [geometry, materials] of buckets) for (const [material, matrices] of materials) {
      const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
      matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = !material.transparent;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return colliders;
  }
  return { box, round, rail, solid, finish };
}

function addSigns(group) {
  if (!signMaterial) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024; canvas.height = 192;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('健身中心标识无法创建：Canvas 2D 不可用');
    ctx.fillStyle = '#193d3e'; ctx.fillRect(0, 0, 1024, 192);
    ctx.fillStyle = '#66d9bb'; ctx.fillRect(26, 27, 11, 137);
    ctx.fillStyle = '#f5f4e3'; ctx.font = 'bold 78px sans-serif'; ctx.fillText('PULSE  /  FITNESS', 62, 102);
    ctx.fillStyle = '#bdd9cb'; ctx.font = '28px sans-serif'; ctx.fillText('MOVE   ·   TRAIN   ·   RECOVER', 66, 155);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    signMaterial = new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.1, roughness: 0.72 });
  }
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(9.8, 1.5), signMaterial);
  sign.name = 'Pulse fitness sign'; sign.position.set(0, 5.5, 8.32); group.add(sign);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(5.1, 0.78), signMaterial);
  wall.name = 'Pulse fitness interior sign'; wall.position.set(0, 4.07, -8.86); group.add(wall);
  if (!displayMaterial) {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 256;
    displayContext = canvas.getContext('2d');
    if (!displayContext) throw new Error('健身中心信息屏无法创建：Canvas 2D 不可用');
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
    displayMaterial = new THREE.MeshBasicMaterial({ map: texture });
  }
  const display = new THREE.Mesh(new THREE.PlaneGeometry(4.25, 2.1), displayMaterial);
  display.name = 'Pulse fitness training display'; display.position.set(5.1, 3.18, -8.86); group.add(display);
  updatePulseFitnessScreen(0);
}

function building(b) {
  b.box(M.paving, 0, -0.025, 0, 24, 0.05, 24);
  b.box(M.floor, 0, 0.005, -0.65, 20, 0.01, 17.7);
  for (const x of [-8, -4, 0, 4, 8]) b.box(M.metal, x, 0.012, -0.65, 0.018, 0.004, 17.6);
  for (const z of [-7, -3, 1, 5]) b.box(M.metal, 0, 0.012, z, 19.9, 0.004, 0.018);
  b.box(M.wall, 0, 2.55, -9, 20.4, 5.1, 0.22); b.solid(0, -9, 20.4, 0.22, 5.1);
  for (const side of [-1, 1]) {
    b.box(M.wall, side * 10.1, 2.55, -0.6, 0.22, 5.1, 17);
    b.solid(side * 10.1, -0.6, 0.22, 17, 5.1);
    for (const z of [-6, -1.6, 2.8]) {
      b.box(M.tower, side * 10.23, 2.6, z, 0.04, 3.2, 3.5);
      b.box(M.metal, side * 10.26, 2.6, z, 0.05, 3.3, 0.07);
    }
    b.box(M.glass, side * 6, 2.02, 7.8, 8.15, 4.04, 0.07);
    b.solid(side * 6, 7.8, 8.15, 0.2, 5.1);
    b.box(M.dark, side * 6, 0.12, 7.8, 8.15, 0.24, 0.2);
    for (const x of [2, 4, 6, 8, 10]) b.box(M.dark, side * x, 2.04, 7.83, 0.09, 4.1, 0.15);
  }
  b.box(M.dark, 0, 4.6, 7.8, 20.5, 0.7, 0.3);
  b.box(M.wall, 0, 5.18, -0.6, 20.7, 0.3, 17.4);
  b.box(M.dark, 0, 5.39, -0.6, 20.9, 0.12, 17.6);
  b.box(M.tower, 0, 15.7, -1.3, 16.2, 20.5, 13.6);
  for (const y of [7.15, 9.75, 12.35, 14.95, 17.55, 20.15, 22.75, 25.35]) {
    for (const x of [-6, -3.6, -1.2, 1.2, 3.6, 6]) b.box(M.windows, x, y, 5.53, 2.12, 1.92, 0.05);
    for (const z of [-6.5, -3.9, -1.3, 1.3, 3.9]) for (const side of [-1, 1]) b.box(M.windows, side * 8.13, y, z, 0.05, 1.92, 2.25);
    b.box(M.metal, 0, y - 1.16, 5.58, 16.4, 0.07, 0.09);
  }
  for (const x of [-8.1, -4.8, 0, 4.8, 8.1]) b.box(M.dark, x, 15.7, 5.62, 0.12, 20.5, 0.1);
  b.box(M.dark, 0, 26.1, -1.3, 16.5, 0.4, 13.9);
  b.box(M.accent, 0, 26.36, 5.5, 16.3, 0.12, 0.15);
  b.box(M.dark, 0, 4.12, 9.5, 20.5, 0.16, 3.4);
  b.box(M.accent, 0, 4.02, 11.17, 20.4, 0.12, 0.09);
  for (const x of [-9.6, 9.6]) {
    b.box(M.metal, x, 2, 10.8, 0.16, 4, 0.16); b.solid(x, 10.8, 0.25, 0.25, 4.1);
  }
  for (const x of [-7, 0, 7]) for (const z of [-6, -1, 4]) b.box(M.glow, x, 4.99, z, 1.5, 0.04, 0.15);
}

function treadmill(b, x, z) {
  b.box(M.dark, x, 0.2, z, 1.25, 0.4, 2.3);
  b.box(M.rubber, x, 0.42, z + 0.05, 1.02, 0.04, 1.95);
  for (const side of [-1, 1]) {
    b.rail(M.metal, [x + side * 0.57, 0.3, z - 0.85], [x + side * 0.57, 1.32, z - 1.05], 0.09);
    b.rail(M.dark, [x + side * 0.57, 1.32, z - 1.05], [x + side * 0.57, 1.02, z - 0.25], 0.07);
  }
  b.box(M.dark, x, 1.38, z - 1.04, 1.08, 0.42, 0.12);
  b.box(M.screen, x, 1.4, z - 0.97, 0.76, 0.25, 0.02);
  b.solid(x, z, 1.35, 2.45, 1.65);
}

function equipment(b) {
  b.box(M.rubber, -5.6, 0.02, -3.8, 7.6, 0.03, 7.4);
  for (const x of [-8, -5.7, -3.4]) treadmill(b, x, -4.2);
  for (const y of [0.2, 0.72, 1.22]) b.box(M.metal, 6.25, y, -6.6, 6.8, 0.08, 0.9);
  for (const x of [2.9, 9.6]) b.box(M.dark, x, 0.7, -6.6, 0.12, 1.4, 0.9);
  for (const x of [3.6, 4.6, 5.6, 6.6, 7.6, 8.6]) for (const y of [0.4, 0.92]) {
    b.rail(M.metal, [x - 0.24, y, -6.6], [x + 0.24, y, -6.6], 0.07);
    b.round(M.dark, x - 0.25, y, -6.6, 0.24, 0.1, 0.24, Math.PI / 2);
    b.round(M.dark, x + 0.25, y, -6.6, 0.24, 0.1, 0.24, Math.PI / 2);
  }
  b.solid(6.25, -6.6, 6.8, 0.95, 1.2);
  for (const x of [4.2, 7.4]) {
    b.box(M.upholstery, x, 0.55, -3.3, 0.74, 0.16, 1.8);
    b.box(M.metal, x, 0.26, -3.3, 0.12, 0.52, 1.55);
    for (const z of [-3.9, -2.7]) b.box(M.dark, x, 0.08, z, 0.9, 0.16, 0.13);
    b.solid(x, -3.3, 0.9, 1.95, 0.7);
  }
  for (const x of [4.6, 7.1]) {
    b.round(M.dark, x, 0.55, 1.38, 0.86, 0.16, 0.86, Math.PI / 2);
    b.round(M.metal, x, 0.55, 1.38, 0.43, 0.18, 0.43, Math.PI / 2);
    b.rail(M.metal, [x, 0.25, 0.3], [x, 0.8, 1.38], 0.1);
    b.rail(M.metal, [x, 0.8, 1.38], [x, 1.18, 0.15], 0.1);
    b.box(M.dark, x, 1.25, 0.15, 0.6, 0.1, 0.42);
    b.rail(M.metal, [x, 0.8, 1.38], [x, 1.28, 2.0], 0.09);
    b.box(M.dark, x, 1.31, 2.0, 0.65, 0.09, 0.16);
    b.box(M.screen, x, 1.38, 1.93, 0.38, 0.18, 0.06);
    b.solid(x, 1, 1.0, 2.1, 1.5);
  }
  b.box(M.accent, 0, 0.025, -5.4, 1.2, 0.03, 2.4);
  b.solid(0, -8.1, 0.8, 1.4, 2.8);
  b.box(M.dark, -5.5, 0.53, 3.8, 5.4, 1.06, 1.35);
  b.box(M.wall, -5.5, 1.09, 3.8, 5.6, 0.1, 1.5);
  b.box(M.accent, -5.5, 0.55, 4.49, 4.8, 0.09, 0.04);
  b.box(M.dark, -4.3, 1.34, 3.8, 0.65, 0.42, 0.18);
  b.box(M.screen, -4.3, 1.34, 3.91, 0.52, 0.3, 0.02);
  b.solid(-5.5, 3.8, 5.6, 1.5, 1.2);
  for (const z of [-0.8, 0.6, 2, 3.4, 4.8]) {
    b.box(M.dark, 9.55, 1.25, z, 0.8, 2.5, 1.28);
    b.box(M.metal, 9.1, 1.25, z, 0.03, 2.35, 1.16);
    b.box(M.dark, 9.07, 1.22, z + 0.35, 0.04, 0.18, 0.05);
  }
  b.solid(9.55, 2, 0.85, 6.85, 2.5);
  b.box(M.wall, 6.15, 1.9, 5.65, 0.16, 3.8, 4.3);
  b.box(M.accent, 6.04, 3.35, 5.65, 0.06, 0.12, 4);
  b.solid(6.15, 5.65, 0.16, 4.3, 3.8);
  b.box(M.upholstery, 7.7, 0.5, 4.1, 0.75, 0.14, 2.0);
  for (const z of [3.4, 4.8]) b.box(M.metal, 7.7, 0.25, z, 0.12, 0.5, 0.12);
  b.solid(7.7, 4.1, 0.8, 2.1, 0.6);
  b.box(M.wall, 7.4, 0.5, 6.5, 1.2, 1, 0.8);
  b.box(M.metal, 7.4, 1.04, 6.5, 1.22, 0.08, 0.82);
  b.box(M.screen, 7.4, 1.3, 6.2, 0.45, 0.45, 0.04);
  b.solid(7.4, 6.5, 1.25, 0.85, 1.55);
}

export function createPulseFitness() {
  const group = new THREE.Group(); group.name = 'Pulse Fitness';
  const b = builder(group);
  building(b); equipment(b); addSigns(group);
  const light = new THREE.PointLight(0xe5fff0, 60, 23, 2);
  light.name = 'Pulse fitness interior light'; light.position.set(0, 4.25, -0.5); group.add(light);
  const routes = [
    { points: [{ x: 0, z: 13.8 }, { x: 0, z: 6 }, { x: -2.15, z: 5.4 }], capacity: 1, pauseEnd: 7 },
    { points: [{ x: 0, z: 13.8 }, { x: 0, z: 5.6 }, { x: 0, z: -4.2 }, { x: -1.9, z: -4.2 }], capacity: 1, pauseEnd: 9 },
    { points: [{ x: 0, z: 13.8 }, { x: 0, z: 5.7 }, { x: 3, z: 5.7 }, { x: 3, z: 2.65 }, { x: 8.5, z: 2.65 }], capacity: 1, pauseEnd: 8 },
  ];
  return {
    group, colliders: b.finish(), routes,
    shelters: [{ x: 0, y: 5.18, z: -0.6, w: 20.7, h: 0.3, d: 17.4 }, { x: 0, y: 4.12, z: 9.5, w: 20.5, h: 0.16, d: 3.4 }],
    entrances: [{ axis: 'z', side: 1, offset: 7.8, width: 3.8 }], width: 24, depth: 24, height: 26.45,
  };
}

export function createPulseFitnessProxy() {
  const volume = (palette, x, y, z, w, h, d) => ({ shape: 'box', palette, x, y, z, w, h, d });
  return [volume('forecourt', 0, -0.025, 0, 24, 0.05, 24), volume('neutral', 0, 2.55, -0.6, 20.4, 5.1, 17),
    volume('glass', 0, 15.7, -1.3, 16.2, 20.5, 13.6), volume('roof', 0, 26.1, -1.3, 16.5, 0.4, 13.9),
    volume('roof', 0, 4.12, 9.5, 20.5, 0.16, 3.4), volume('innovationAccent', 0, 26.36, 5.5, 16.3, 0.12, 0.15)];
}
