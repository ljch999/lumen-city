import * as THREE from 'three';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
const PLANE = new THREE.PlaneGeometry(1, 1);
const M = {
  wall: new THREE.MeshStandardMaterial({ color: 0xe1e5df, roughness: 0.84 }),
  facade: new THREE.MeshStandardMaterial({ color: 0xb9c8c4, roughness: 0.74, metalness: 0.12 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xc6d2ca, roughness: 0.9 }),
  floorLine: new THREE.MeshStandardMaterial({ color: 0x92a69f, roughness: 0.95 }),
  teal: new THREE.MeshStandardMaterial({ color: 0x276a70, roughness: 0.68 }),
  red: new THREE.MeshStandardMaterial({ color: 0xb83d40, roughness: 0.65 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x284249, roughness: 0.68, metalness: 0.18 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x9cadad, roughness: 0.42, metalness: 0.56 }),
  window: new THREE.MeshStandardMaterial({ color: 0x547e84, roughness: 0.32, metalness: 0.22 }),
  litWindow: new THREE.MeshStandardMaterial({ color: 0x668b8d, emissive: 0xd4b894, emissiveIntensity: 0, roughness: 0.38, metalness: 0.16 }),
  litRed: new THREE.MeshStandardMaterial({ color: 0xb83d40, emissive: 0xbd343a, emissiveIntensity: 0.15, roughness: 0.65 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xa3d2cf, roughness: 0.22, metalness: 0.06, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }),
  wood: new THREE.MeshStandardMaterial({ color: 0xb29678, roughness: 0.88 }),
  seat: new THREE.MeshStandardMaterial({ color: 0x548d8b, roughness: 0.9 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf1f3ec, roughness: 0.8 }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x293339, roughness: 0.96 }),
  foliage: new THREE.MeshStandardMaterial({ color: 0x5a8061, roughness: 1 }),
  screen: new THREE.MeshBasicMaterial({ color: 0x80d8d0 }),
  lamp: new THREE.MeshBasicMaterial({ color: 0xfff0cf }),
  signal: new THREE.MeshBasicMaterial({ color: 0xf37466 }),
};

function builder(group) {
  const batches = new Map(), colliders = [], dummy = new THREE.Object3D();
  function item(geometry, material, x, y, z, sx, sy, sz, rz = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const byMaterial = batches.get(geometry);
    if (!byMaterial.has(material)) byMaterial.set(material, []);
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, 0, rz);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    byMaterial.get(material).push(dummy.matrix.clone());
  }
  function box(material, x, y, z, w, h, d) { item(BOX, material, x, y, z, w, h, d); }
  function cylinder(material, x, y, z, diameter, height, rz = 0) { item(CYLINDER, material, x, y, z, diameter, height, diameter, rz); }
  function solid(x, z, w, d) { colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, kind: 'landmark' }); }
  function wall(x, z, w, d, height = 4.8) { box(M.wall, x, height / 2, z, w, height, d); solid(x, z, w, d); }
  function finish() {
    for (const [geometry, byMaterial] of batches) for (const [material, transforms] of byMaterial) {
      const mesh = new THREE.InstancedMesh(geometry, material, transforms.length);
      transforms.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = !material.transparent && ![M.lamp, M.signal, M.screen].includes(material);
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return colliders;
  }
  return { box, cylinder, solid, wall, finish };
}

function sign(text, width, height, x, y, z, background = '#276a70', fontSize = 86) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 160;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('医疗中心标牌无法创建：Canvas 2D 不可用');
  context.fillStyle = background; context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#f4f7ed'; context.font = `bold ${fontSize}px sans-serif`;
  context.textAlign = 'center'; context.textBaseline = 'middle';
  context.fillText(text, canvas.width / 2, canvas.height / 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: texture }));
  mesh.position.set(x, y, z); mesh.scale.set(width, height, 1);
  return mesh;
}

function shell(b) {
  const { box, wall, solid } = b;
  box(M.floor, 0, 0.04, 0, 22.4, 0.08, 21.0);
  for (let x = -9; x <= 9; x += 3) box(M.floorLine, x, 0.085, 0, 0.03, 0.01, 20.8);
  for (let z = -9; z <= 9; z += 3) box(M.floorLine, 0, 0.086, z, 22.2, 0.01, 0.03);
  box(M.teal, -6.5, 0.093, 3.6, 2.4, 0.01, 10.6);
  box(M.wall, -4.5, 4.85, -0.1, 13.6, 0.2, 20.9);
  box(M.wall, 6.55, 4.85, -0.1, 8.4, 0.2, 20.9);
  wall(-11.0, 0, 0.35, 20.9);
  wall(11.0, 0, 0.35, 20.9);
  wall(0, -10.45, 22.2, 0.35);
  wall(2.05, -6.4, 0.35, 8.1);
  wall(2.05, 6.4, 0.35, 8.1);
  wall(-9.5, -3.15, 3, 0.2);
  wall(-1.4, -3.15, 6.9, 0.2);

  for (const [x, width] of [[-9.55, 2.9], [-1.45, 6.9]]) {
    box(M.glass, x, 2.38, 10.42, width, 4.45, 0.06);
    box(M.dark, x, 0.18, 10.42, width, 0.28, 0.16);
    box(M.dark, x, 4.65, 10.42, width, 0.14, 0.16);
    solid(x, 10.42, width, 0.2);
  }
  for (const x of [-10.95, -8.1, -4.9, -1.5, 1.95]) box(M.dark, x, 2.4, 10.44, 0.12, 4.7, 0.17);
  for (const x of [2.1, 10.9]) { box(M.wall, x, 2.4, 10.42, 0.45, 4.8, 0.45); solid(x, 10.42, 0.45, 0.45); }
  box(M.dark, 0, 5.05, 10.53, 22.2, 0.5, 0.42);
  box(M.teal, -4.5, 5.28, 10.60, 13.5, 0.52, 0.45);
  box(M.red, 6.55, 5.28, 10.60, 8.6, 0.52, 0.45);
  box(M.metal, -6.5, 4.8, 10.65, 4.7, 0.14, 1.15);
  box(M.lamp, -6.5, 4.70, 10.68, 4.2, 0.04, 0.85);
  box(M.metal, 6.6, 4.8, 10.50, 8.2, 0.14, 0.65);
  for (let i = 0; i < 4; i += 1) box(M.metal, 6.6, 4.63, 9.3 - i * 0.68, 7.8, 0.06, 0.10);

  box(M.facade, -4.5, 11.45, -0.1, 13.6, 12.8, 20.9);
  box(M.dark, -4.5, 17.95, -0.1, 14.0, 0.25, 21.3);
  box(M.metal, -4.5, 18.12, -0.1, 13.8, 0.12, 21.1);
  box(M.facade, 6.55, 6.65, -4.65, 8.4, 3.2, 11.6);
  box(M.dark, 6.55, 8.3, -4.65, 8.7, 0.22, 11.9);
  for (const [floor, y] of [6.6, 10.3, 14.0].entries()) {
    for (const [column, x] of [-9.35, -6.1, -2.85, 0.4].entries()) {
      box(M.dark, x, y, 10.40, 2.84, 2.65, 0.08);
      box((floor + column * 2) % 3 === 0 ? M.litWindow : M.window, x, y, 10.46, 2.62, 2.43, 0.04);
      box(M.metal, x, y, 10.49, 0.06, 2.43, 0.04);
    }
    for (const [column, z] of [-8.1, -4.1, -0.1, 3.9, 7.9].entries()) {
      box(M.dark, -11.34, y, z, 0.07, 2.65, 3.2);
      box((floor + column) % 4 === 0 ? M.litWindow : M.window, -11.39, y, z, 0.04, 2.43, 2.98);
      box(M.metal, -11.42, y, z, 0.04, 2.43, 0.06);
      box(M.dark, 2.34, y, z, 0.07, 2.65, 3.2);
      box((floor + column * 2) % 4 === 0 ? M.litWindow : M.window, 2.39, y, z, 0.04, 2.43, 2.98);
      box(M.metal, 2.42, y, z, 0.04, 2.43, 0.06);
    }
    box(M.teal, -4.5, y + 1.57, 10.48, 13.6, 0.13, 0.08);
  }
  for (const x of [3.7, 6.5, 9.3]) {
    box(M.window, x, 6.65, 1.18, 2.2, 2.1, 0.08);
    box(M.metal, x, 6.65, 1.23, 0.06, 2.1, 0.05);
  }
  box(M.white, 8.7, 9.70, 1.14, 2.2, 2.6, 0.18);
  box(M.litRed, 8.7, 9.70, 1.25, 1.7, 0.45, 0.08);
  box(M.litRed, 8.7, 9.70, 1.26, 0.45, 1.7, 0.08);
  box(M.metal, -8.0, 18.48, -7.6, 3.4, 0.6, 2.5);
  for (let i = 0; i < 5; i += 1) box(M.dark, -9.3 + i * 0.65, 18.81, -7.6, 0.16, 0.08, 1.9);
}

function chair(b, x, z) {
  const { box, solid } = b;
  box(M.seat, x, 0.52, z, 0.95, 0.13, 0.85);
  box(M.seat, x - 0.4, 0.92, z, 0.13, 0.8, 0.85);
  for (const dx of [-0.32, 0.32]) for (const dz of [-0.29, 0.29]) box(M.metal, x + dx, 0.26, z + dz, 0.06, 0.50, 0.06);
  solid(x, z, 0.95, 0.85);
}

function ambulance(b) {
  const { box, cylinder, solid } = b, x = 7.2, z = -5.5;
  box(M.dark, x, 0.55, z, 2.35, 0.38, 5.4);
  box(M.white, x, 1.25, z - 0.4, 2.25, 1.35, 4.5);
  box(M.white, x, 0.98, z + 2.15, 2.20, 0.80, 0.65);
  box(M.window, x, 1.65, z + 1.90, 2.05, 0.45, 0.08);
  box(M.dark, x, 1.65, z + 1.95, 0.07, 0.46, 0.04);
  box(M.dark, x, 0.82, z + 2.53, 1.32, 0.29, 0.08);
  for (const y of [0.74, 0.81, 0.88]) box(M.metal, x, y, z + 2.58, 1.18, 0.025, 0.02);
  box(M.dark, x, 0.57, z + 2.62, 2.3, 0.16, 0.18);
  box(M.metal, x, 0.58, z - 2.75, 2.28, 0.15, 0.18);
  box(M.red, x, 1.39, z + 2.1, 0.78, 0.02, 0.18);
  box(M.red, x, 1.40, z + 2.1, 0.18, 0.02, 0.52);
  box(M.red, x, 1.17, z + 2.52, 0.55, 0.11, 0.04);
  box(M.red, x, 1.17, z + 2.53, 0.11, 0.36, 0.04);
  box(M.dark, x, 1.36, z - 2.67, 0.045, 1.1, 0.04);
  for (const side of [-1, 1]) {
    box(M.red, x + side * 1.14, 1.1, z - 0.3, 0.04, 0.20, 4.4);
    box(M.window, x + side * 1.15, 1.65, z + 1.0, 0.04, 0.43, 1.55);
    box(M.dark, x + side * 1.18, 1.35, z + 0.17, 0.035, 1.12, 0.045);
    box(M.dark, x + side * 1.18, 1.35, z + 1.77, 0.035, 1.12, 0.045);
    box(M.dark, x + side * 1.20, 1.30, z + 0.45, 0.045, 0.06, 0.32);
    box(M.dark, x + side * 1.24, 0.48, z + 0.6, 0.16, 0.08, 1.65);
    box(M.metal, x + side * 1.25, 1.56, z + 1.72, 0.20, 0.07, 0.07);
    box(M.dark, x + side * 1.32, 1.58, z + 1.72, 0.12, 0.29, 0.25);
    box(M.red, x + side * 1.17, 1.7, z - 1.1, 0.04, 0.65, 0.20);
    box(M.red, x + side * 1.18, 1.7, z - 1.1, 0.04, 0.20, 0.65);
    box(M.dark, x + side * 0.8, 0.95, z + 2.52, 0.47, 0.25, 0.06);
    box(M.lamp, x + side * 0.8, 0.95, z + 2.56, 0.35, 0.16, 0.03);
    box(M.signal, x + side * 0.8, 1.05, z - 2.70, 0.35, 0.2, 0.05);
    box(M.window, x + side * 0.56, 1.66, z - 2.67, 0.86, 0.38, 0.04);
    box(M.dark, x + side * 0.25, 1.24, z - 2.70, 0.22, 0.07, 0.05);
    for (const offset of [-1.65, 1.65]) {
      cylinder(M.rubber, x + side * 1.15, 0.50, z + offset, 0.83, 0.24, Math.PI / 2);
      cylinder(M.metal, x + side * 1.29, 0.50, z + offset, 0.42, 0.04, Math.PI / 2);
      cylinder(M.dark, x + side * 1.315, 0.50, z + offset, 0.16, 0.02, Math.PI / 2);
      for (let lug = 0; lug < 5; lug += 1) {
        const angle = lug * Math.PI * 2 / 5;
        cylinder(M.dark, x + side * 1.315, 0.50 + Math.sin(angle) * 0.145, z + offset + Math.cos(angle) * 0.145, 0.035, 0.02, Math.PI / 2);
      }
    }
  }
  box(M.dark, x, 2.01, z + 1.1, 1.5, 0.10, 0.33);
  box(M.signal, x - 0.37, 2.10, z + 1.1, 0.64, 0.12, 0.28);
  box(M.screen, x + 0.37, 2.10, z + 1.1, 0.64, 0.12, 0.28);
  solid(x, z, 2.8, 5.7);
}

function interior(b) {
  const { box, cylinder, solid } = b;
  box(M.wood, -1.45, 0.65, 3.0, 3.9, 1.3, 1.3);
  box(M.white, -1.45, 1.34, 3.0, 4.05, 0.1, 1.4);
  solid(-1.45, 3.0, 4.05, 1.4);
  for (const x of [-2.5, -0.7]) {
    box(M.dark, x, 1.73, 2.8, 0.85, 0.62, 0.08);
    box(M.screen, x, 1.73, 2.74, 0.72, 0.48, 0.03);
    box(M.metal, x, 1.42, 2.8, 0.08, 0.18, 0.08);
    box(M.dark, x, 1.40, 3.35, 0.68, 0.035, 0.24);
  }
  for (const z of [2.5, 4.0, 5.5, 7.0]) chair(b, -9.6, z);
  for (const z of [0, 4.5]) {
    box(M.dark, -10.79, 2.95, z, 0.06, 1.9, 2.6);
    box(M.white, -10.74, 2.95, z, 0.04, 1.7, 2.4);
    box(M.teal, -10.71, 3.55, z, 0.02, 0.14, 2.1);
    for (let row = 0; row < 4; row += 1) box(M.seat, -10.70, 3.25 - row * 0.22, z, 0.02, 0.04, 1.8 - row * 0.2);
  }
  for (const x of [-9.8, -3.7]) {
    cylinder(M.white, x, 0.33, 8.6, 0.70, 0.66);
    cylinder(M.foliage, x, 1.06, 8.6, 0.55, 0.85);
    solid(x, 8.6, 0.7, 0.7);
  }
  box(M.dark, -1.0, 2.72, -3.01, 3.0, 1.3, 0.08);
  box(M.screen, -1.0, 2.72, -2.95, 2.75, 1.1, 0.04);
  for (let row = 0; row < 4; row += 1) box(M.teal, -1.0, 2.97 - row * 0.18, -2.92, 2.3 - row * 0.25, 0.04, 0.02);

  // The examination room stays open to the public corridor.
  box(M.dark, -9.1, 0.55, -7.3, 2.4, 0.18, 4.4);
  box(M.white, -9.1, 0.71, -7.3, 2.3, 0.2, 4.2);
  box(M.seat, -9.1, 0.86, -8.8, 2.15, 0.12, 1.0);
  for (const dx of [-0.95, 0.95]) for (const dz of [-1.8, 1.8]) box(M.metal, -9.1 + dx, 0.29, -7.3 + dz, 0.12, 0.5, 0.12);
  solid(-9.1, -7.3, 2.4, 4.4);
  box(M.metal, -2.5, 1.0, -8.4, 1.5, 2.0, 0.8);
  box(M.white, -2.5, 1.75, -7.98, 1.3, 0.36, 0.04);
  box(M.red, -2.5, 1.75, -7.94, 0.46, 0.12, 0.02);
  box(M.red, -2.5, 1.75, -7.93, 0.12, 0.46, 0.02);
  solid(-2.5, -8.4, 1.5, 0.8);
  box(M.dark, -4.2, 1.64, -9.9, 1.1, 0.76, 0.1);
  box(M.screen, -4.2, 1.64, -9.83, 0.96, 0.62, 0.04);
  for (let i = 0; i < 4; i += 1) box(M.white, -4.2 + i * 0.18, 1.64 + (i % 2 ? 0.12 : -0.05), -9.80, 0.12, 0.035, 0.02);
  box(M.teal, -9.1, 1.60, -10.24, 3.2, 0.45, 0.06);
  for (const x of [-10.1, -9.4, -8.7, -8.0]) {
    cylinder(M.white, x, 1.61, -10.18, 0.18, 0.08, Math.PI / 2);
    cylinder(M.red, x, 1.61, -10.12, 0.07, 0.04, Math.PI / 2);
  }
  box(M.metal, -4.0, 0.70, -6.9, 1.2, 1.4, 0.9);
  box(M.white, -4.0, 1.43, -6.9, 1.28, 0.07, 0.98);
  for (const y of [0.5, 0.9, 1.2]) box(M.dark, -4.0, y, -6.43, 0.95, 0.05, 0.04);
  solid(-4.0, -6.9, 1.25, 0.95);
  cylinder(M.metal, -7.15, 0.08, -9.2, 0.55, 0.12);
  cylinder(M.metal, -7.15, 1.45, -9.2, 0.06, 2.75);
  box(M.metal, -7.15, 2.82, -9.2, 0.65, 0.06, 0.06);
  box(M.glass, -6.9, 2.56, -9.2, 0.25, 0.36, 0.08);
  solid(-7.15, -9.2, 0.55, 0.55);
  box(M.teal, 10.79, 1.5, -4.5, 0.05, 0.15, 9.5);
  box(M.metal, 10.15, 1.15, -7.2, 1.3, 2.3, 2.4);
  for (const z of [-7.9, -7.2, -6.5]) box(M.dark, 9.47, 1.2, z, 0.04, 0.08, 0.48);
  solid(10.15, -7.2, 1.3, 2.4);
  for (const x of [-9, -5, -1, 5, 9]) for (const z of [-7, 0, 7]) {
    box(M.dark, x, 4.66, z, 2.5, 0.08, 0.34);
    box(M.lamp, x, 4.60, z, 2.3, 0.04, 0.24);
  }
  ambulance(b);
}

export function createMedicalCenter() {
  const group = new THREE.Group();
  group.name = 'Lumen medical center';
  const b = builder(group);
  shell(b);
  interior(b);
  group.add(sign('LUMEN  /  MEDICAL', 8.3, 0.64, -4.5, 5.29, 10.84));
  group.add(sign('EMERGENCY', 6.5, 0.56, 6.55, 5.29, 10.84, '#a43236', 100));
  group.add(sign('CONSULTATION  /  CARE', 4.4, 0.32, -8.2, 4.25, -3.01, '#276a70', 68));
  const lobby = new THREE.PointLight(0xffedcf, 145, 27, 2);
  lobby.position.set(-4.6, 4.1, -0.5); lobby.name = 'medical center interior light';
  group.add(lobby);
  const bay = new THREE.PointLight(0xffedcf, 80, 15, 2);
  bay.position.set(7, 4.2, -1); bay.name = 'medical center bay light';
  group.add(bay);
  return { group, colliders: b.finish(), width: 23, depth: 23, height: 19 };
}

export function setMedicalCenterLighting(night) {
  M.litWindow.emissiveIntensity = night * 0.9;
  M.litRed.emissiveIntensity = 0.15 + night * 0.8;
}
