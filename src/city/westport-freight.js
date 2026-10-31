import * as THREE from 'three';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const M = {
  yard: new THREE.MeshStandardMaterial({ color: 0x899792, roughness: 1 }),
  concrete: new THREE.MeshStandardMaterial({ color: 0xb7c4bd, roughness: 0.9 }),
  white: new THREE.MeshStandardMaterial({ color: 0xd0d9d3, roughness: 0.83 }),
  blue: new THREE.MeshStandardMaterial({ color: 0x547985, roughness: 0.78, metalness: 0.18 }),
  brick: new THREE.MeshStandardMaterial({ color: 0x987461, roughness: 0.95 }),
  rust: new THREE.MeshStandardMaterial({ color: 0xa85e4b, roughness: 0.84 }),
  teal: new THREE.MeshStandardMaterial({ color: 0x4f8580, roughness: 0.8 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x354b50, roughness: 0.65, metalness: 0.26 }),
  roof: new THREE.MeshStandardMaterial({ color: 0x647c7c, roughness: 0.72, metalness: 0.24 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x9aafaa, roughness: 0.48, metalness: 0.52 }),
  yellow: new THREE.MeshStandardMaterial({ color: 0xd7ae4d, roughness: 0.8 }),
  tire: new THREE.MeshStandardMaterial({ color: 0x252f31, roughness: 0.95 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x95785b, roughness: 0.94 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x6e989b, roughness: 0.28, metalness: 0.18 }),
  clear: new THREE.MeshStandardMaterial({ color: 0x9cc7c2, transparent: true, opacity: 0.25, depthWrite: false, roughness: 0.24, side: THREE.DoubleSide }),
  lamp: new THREE.MeshStandardMaterial({ color: 0xffe7ba, emissive: 0xffc982, emissiveIntensity: 0.25 }),
  screen: new THREE.MeshStandardMaterial({ color: 0x71b6b4, emissive: 0x3c9d9a, emissiveIntensity: 0.2 }),
};

export function setWestportLighting(night) {
  M.lamp.emissiveIntensity = 0.25 + night * 1.0;
  M.screen.emissiveIntensity = 0.2 + night * 0.7;
}

function builder(group) {
  const batches = new Map(), colliders = [], object = new THREE.Object3D();
  function part(geometry, material, x, y, z, w, h, d, rotation = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry);
    if (!materials.has(material)) materials.set(material, []);
    object.position.set(x, y, z);
    object.rotation.set(0, 0, rotation);
    object.scale.set(w, h, d);
    object.updateMatrix();
    materials.get(material).push(object.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d, rotation = 0) => part(BOX, material, x, y, z, w, h, d, rotation);
  const cylinder = (material, x, y, z, diameter, height, rotation = 0) => part(CYLINDER, material, x, y, z, diameter, height, diameter, rotation);
  const solid = (x, z, w, d) => colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, kind: 'building' });
  function finish() {
    for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
      const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
      matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = !material.transparent;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return colliders;
  }
  return { box, cylinder, solid, finish };
}

function sign(group, title, x, y, z, w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(`西港标识无法创建：${title} 缺少 Canvas 2D`);
  ctx.fillStyle = '#344e52';
  ctx.fillRect(0, 0, 1024, 128);
  ctx.fillStyle = '#e4bd61';
  ctx.fillRect(22, 26, 10, 76);
  ctx.fillStyle = '#f4f3e7';
  ctx.font = 'bold 55px sans-serif';
  ctx.fillText(title, 58, 82);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texture }));
  plane.position.set(x, y, z);
  group.add(plane);
}

function dispatchScreen(group) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 400;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('西港调度屏无法创建：Canvas 2D 不可用');
  ctx.fillStyle = '#23444d';
  ctx.fillRect(0, 0, 1024, 400);
  ctx.fillStyle = '#e8c66d';
  ctx.fillRect(28, 28, 8, 55);
  ctx.fillStyle = '#ecf3eb';
  ctx.font = 'bold 38px sans-serif';
  ctx.fillText('WESTPORT / DISPATCH', 56, 68);
  ctx.font = '22px sans-serif';
  ctx.fillText('BAY', 58, 132); ctx.fillText('LOAD', 205, 132); ctx.fillText('STATUS', 735, 132);
  for (const [i, cargo, status] of [[1, 'PARCELS', 'READY'], [2, 'COLD CHAIN', 'LOADING'], [3, 'CONTAINERS', 'SCHEDULED']]) {
    const y = 130 + i * 68;
    ctx.fillStyle = '#3e6670';
    ctx.fillRect(55, y - 35, 900, 1);
    ctx.fillStyle = '#dce9df';
    ctx.fillText(`0${i}`, 58, y + 12); ctx.fillText(cargo, 205, y + 12);
    ctx.fillStyle = '#e8c66d';
    ctx.fillText(status, 735, y + 12);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.8), new THREE.MeshBasicMaterial({ map: texture }));
  plane.position.set(-5.2, 2.3, -11.74);
  group.add(plane);
}

function pad(b) {
  b.box(M.yard, 0, 0.015, 0, 26, 0.03, 26);
  for (const x of [-4.6, 4.6]) b.box(M.yellow, x, 0.045, 8, 0.12, 0.02, 8.5);
}

function pallet(b, x, z, withBoxes = true) {
  b.box(M.wood, x, 0.15, z, 2.3, 0.22, 1.8);
  for (const dx of [-0.8, 0, 0.8]) b.box(M.wood, x + dx, 0.29, z, 0.16, 0.1, 1.8);
  if (withBoxes) {
    b.box(M.concrete, x - 0.5, 0.85, z, 0.9, 1.0, 1.35);
    b.box(M.wood, x + 0.5, 0.75, z, 0.9, 0.8, 1.35);
  }
  b.solid(x, z, 2.3, 1.8);
}

function container(b, x, z, material, stacked = false) {
  const bottom = stacked ? 2.65 : 0.05, height = 2.55;
  b.box(material, x, bottom + height / 2, z, 6.0, height, 2.55);
  for (const side of [-1, 1]) {
    for (let dx = -2.65; dx <= 2.66; dx += 0.53) b.box(M.metal, x + dx, bottom + height / 2, z + side * 1.29, 0.055, 2.43, 0.045);
    for (const y of [bottom + 0.12, bottom + 2.43]) b.box(M.dark, x, y, z + side * 1.3, 6.05, 0.1, 0.08);
  }
  for (const dx of [-2.9, 2.9]) b.box(M.dark, x + dx, bottom + height / 2, z + 1.32, 0.12, 2.5, 0.1);
  if (!stacked) b.solid(x, z, 6.0, 2.55);
}

function forklift(b, x, z) {
  b.box(M.yellow, x, 0.86, z, 1.8, 1.0, 2.8);
  b.box(M.dark, x, 1.52, z - 0.55, 1.55, 0.25, 1.0);
  b.box(M.dark, x, 2.75, z - 0.55, 1.9, 0.16, 1.6);
  for (const dx of [-0.8, 0.8]) {
    b.box(M.dark, x + dx, 2.05, z - 0.55, 0.12, 1.4, 0.12);
    b.box(M.dark, x + dx, 1.6, z + 1.1, 0.12, 2.5, 0.12);
    b.box(M.metal, x + dx * 0.65, 0.28, z + 1.9, 0.16, 0.12, 1.8);
    for (const dz of [-0.8, 0.8]) b.cylinder(M.tire, x + dx, 0.4, z + dz, 0.75, 0.35, Math.PI / 2);
  }
  b.solid(x, z + 0.35, 2, 3.5);
}

function warehouseShell(b, wall, height) {
  b.box(M.concrete, 0, 0.05, -6.2, 22.8, 0.06, 12.2);
  for (const side of [-1, 1]) {
    b.box(wall, side * 11.4, height / 2, -6.2, 0.2, height, 12.4);
    b.solid(side * 11.4, -6.2, 0.2, 12.4);
    b.box(wall, side * 10.1, 2.1, 0, 2.8, 4.2, 0.2);
    b.solid(side * 10.1, 0, 2.8, 0.2);
  }
  b.box(wall, 0, height / 2, -12.3, 23, height, 0.2);
  b.solid(0, -12.3, 23, 0.2);
  b.box(wall, 0, 2.1, 0, 7.4, 4.2, 0.2);
  b.solid(0, 0, 7.4, 0.2);
  b.box(wall, 0, 4.2 + (height - 4.2) / 2, 0, 23, height - 4.2, 0.2);
  for (const x of [-6.2, 6.2]) {
    for (const side of [-1, 1]) b.box(M.dark, x + side * 2.55, 2.15, 0.15, 0.16, 4.3, 0.2);
    b.box(M.metal, x, 4.45, 0.18, 5.2, 0.52, 0.3);
    for (const y of [4.28, 4.45, 4.62]) b.box(M.roof, x, y, 0.35, 5.1, 0.035, 0.04);
    b.box(M.lamp, x, 4.85, 0.2, 2.5, 0.1, 0.2);
    b.box(M.concrete, x, 0.075, 1.45, 5.6, 0.12, 2.6);
    for (const side of [-1, 1]) b.box(M.yellow, x + side * 2.5, 0.15, 1.45, 0.12, 0.04, 2.5);
  }
  for (const x of [-4.25, 4.25]) b.box(M.yellow, x, 0.095, -6, 0.1, 0.02, 10.5);
  for (const z of [-3, -9]) b.box(M.lamp, 0, height - 0.22, z, 17, 0.08, 0.25);
}

function storageRack(b, x, cold) {
  const z = -8, width = 2.1, depth = 6.2;
  for (const dx of [-0.95, 0.95]) for (const dz of [-3, 3]) b.box(M.dark, x + dx, 1.9, z + dz, 0.12, 3.7, 0.12);
  for (const y of [0.45, 1.65, 2.85]) {
    b.box(M.metal, x, y, z, width, 0.12, depth);
    for (const dz of [-1.9, 0, 1.9]) {
      b.box(cold ? M.white : M.wood, x, y + 0.5, z + dz, 1.65, 0.9, 1.5);
      b.box(cold ? M.blue : M.concrete, x, y + 0.75, z + dz + 0.77, 1.25, 0.12, 0.05);
    }
  }
  b.solid(x, z, width, depth);
}

function warehouseLight(group, name, color) {
  const light = new THREE.PointLight(color, 85, 20, 2);
  light.name = name;
  light.position.set(0, 6.0, -6);
  group.add(light);
}

function freightWarehouse(group, b) {
  pad(b);
  warehouseShell(b, M.brick, 7.2);
  const shape = new THREE.Shape();
  shape.moveTo(-11.5, 7.25); shape.lineTo(0, 9.1); shape.lineTo(11.5, 7.25); shape.closePath();
  const gable = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 12.4, bevelEnabled: false }), M.brick);
  gable.position.z = -12.4;
  group.add(gable);
  for (const side of [-1, 1]) b.box(M.roof, side * 5.8, 8.18, -6.2, 11.9, 0.2, 12.8, -side * 0.16);
  b.box(M.roof, 0, 7.17, -6.2, 22.8, 0.1, 12.2);
  for (const x of [-9, 0, 9]) b.box(M.glass, x, 5.55, 0.08, 2.3, 1.1, 0.08);
  sign(group, 'WEST FREIGHT / SORTING', 0, 6.55, 0.22, 11, 0.9);
  for (const x of [-9.5, 9.5]) storageRack(b, x, false);
  b.box(M.dark, 0, 0.72, -7, 3.8, 0.42, 5.0);
  b.box(M.metal, 0, 0.95, -7, 3.65, 0.08, 4.85);
  for (const z of [-8.8, -7, -5.2]) {
    b.box(M.wood, 0, 1.35, z, 1.5, 0.72, 1.0);
    b.box(M.concrete, 0, 1.73, z, 1.52, 0.06, 1.02);
  }
  for (const x of [-1.65, 1.65]) b.box(M.yellow, x, 1.08, -7, 0.12, 0.2, 5.1);
  b.solid(0, -7, 3.8, 5.0);
  sign(group, 'SORTING / INBOUND', 0, 4.8, -12.16, 7, 0.7);
  warehouseLight(group, 'westport sorting interior light', 0xffe3ba);
  forklift(b, -8.5, 7.2);
  pallet(b, 8.5, 7.5);
}

function coldWarehouse(group, b) {
  pad(b);
  warehouseShell(b, M.white, 7.1);
  b.box(M.blue, 0, 6.25, 0.1, 23.1, 1.1, 0.13);
  b.box(M.roof, 0, 7.25, -6.15, 23.4, 0.2, 12.7);
  for (const x of [-7, 0, 7]) {
    b.box(M.metal, x, 7.75, -5.7, 3.4, 0.95, 2.5);
    for (const dx of [-1.2, -0.4, 0.4, 1.2]) b.box(M.dark, x + dx, 8.25, -5.7, 0.22, 0.05, 1.8);
  }
  sign(group, 'WESTPORT COLD CHAIN', 0, 6.25, 0.22, 12, 0.75);
  for (const x of [-9.5, 9.5]) storageRack(b, x, true);
  b.box(M.metal, 0, 0.24, -7, 4.2, 0.3, 5);
  for (const x of [-1.05, 1.05]) for (const z of [-8.4, -6.1]) {
    b.box(M.white, x, 1.05, z, 1.8, 1.4, 1.8);
    b.box(M.blue, x, 1.28, z + 0.92, 1.45, 0.2, 0.06);
    b.box(M.screen, x, 1.03, z + 0.96, 0.75, 0.2, 0.04);
  }
  b.solid(0, -7, 4.2, 5);
  b.box(M.blue, 0, 2.25, -11.75, 4.8, 3.8, 0.8);
  for (const x of [-1.6, -0.8, 0, 0.8, 1.6]) b.box(M.metal, x, 2.7, -11.28, 0.25, 2.3, 0.08);
  b.box(M.screen, 0, 1.05, -11.28, 1.5, 0.55, 0.08);
  b.solid(0, -11.75, 4.8, 0.8);
  sign(group, 'COLD STORE / 02 C', 0, 4.8, -12.16, 7.5, 0.7);
  warehouseLight(group, 'westport cold storage interior light', 0xc7eaff);
  container(b, 0, 8.3, M.white);
  pallet(b, 8.5, 8.2);
}

function containerYard(group, b) {
  pad(b);
  for (const x of [-8.3, 8.3]) for (const z of [-8.3, -4.8]) {
    const material = x < 0 ? (z < -6 ? M.blue : M.rust) : (z < -6 ? M.teal : M.white);
    container(b, x, z, material);
    if (z < -6) container(b, x, z, x < 0 ? M.rust : M.blue, true);
  }
  for (const x of [-11.7, 11.7]) {
    b.box(M.yellow, x, 5.0, -1.8, 0.5, 10.0, 0.7);
    b.box(M.dark, x, 0.28, -1.8, 1.1, 0.45, 1.2);
    b.solid(x, -1.8, 1.1, 1.2);
  }
  b.box(M.yellow, 0, 10.0, -1.8, 24, 0.65, 0.8);
  for (const x of [-7, 0, 7]) b.box(M.lamp, x, 9.55, -1.8, 1.8, 0.1, 0.45);
  b.box(M.dark, 2, 9.45, -1.8, 1.4, 0.45, 1.0);
  b.box(M.metal, 2, 7.5, -1.8, 0.08, 3.6, 0.08);
  b.box(M.yellow, 2, 5.7, -1.8, 1.7, 0.16, 0.5);
  sign(group, 'WESTPORT CONTAINER YARD', 0, 9.3, -1.1, 11.5, 0.8);
  pallet(b, -8.7, 8.3);
  forklift(b, 8.0, 7.8);
  const light = new THREE.PointLight(0xffe2b0, 115, 24, 2);
  light.name = 'westport container yard light';
  light.position.set(0, 9.2, -1.8);
  group.add(light);
}

function dispatch(group, b) {
  pad(b);
  b.box(M.concrete, 0, 0.05, -5, 23, 0.08, 14);
  for (const side of [-1, 1]) {
    b.box(M.blue, side * 11.4, 2.8, -5, 0.2, 5.4, 14);
    b.solid(side * 11.4, -5, 0.2, 14);
  }
  b.box(M.white, 0, 2.8, -12, 23, 5.4, 0.2);
  b.solid(0, -12, 23, 0.2);
  b.box(M.roof, 0, 5.55, -5, 23.4, 0.25, 14.4);
  for (const [z, depth] of [[-9.9, 4.2], [-0.2, 4.4]]) {
    b.box(M.white, 0, 2.8, z, 0.2, 5.4, depth);
    b.solid(0, z, 0.2, depth);
  }
  for (const x of [-9.45, -1.95]) {
    b.box(M.clear, x, 2.75, 2, 3.65, 5.1, 0.1);
    b.box(M.dark, x, 0.25, 2, 3.65, 0.3, 0.16);
    b.box(M.metal, x, 2.75, 2.08, 0.08, 5.1, 0.12);
    b.solid(x, 2, 3.65, 0.2);
  }
  for (const x of [-7.5, -3.9, 1.0, 10.9]) b.box(M.dark, x, 2.8, 2.08, 0.18, 5.3, 0.2);
  b.solid(1.0, 2, 0.3, 0.3);
  b.solid(10.9, 2, 0.3, 0.3);
  b.box(M.yellow, 5.95, 4.9, 2.1, 9.6, 0.25, 0.25);
  for (const z of [-8, -2]) b.box(M.lamp, 0, 5.32, z, 15.5, 0.08, 0.3);
  b.box(M.wood, -8.7, 0.75, -7.3, 3.3, 1.35, 1.6);
  b.box(M.concrete, -8.7, 1.47, -7.3, 3.4, 0.12, 1.8);
  b.box(M.dark, -8.7, 1.85, -7.5, 1.2, 0.7, 0.1);
  b.box(M.screen, -8.7, 1.85, -7.43, 1.05, 0.55, 0.04);
  b.solid(-8.7, -7.3, 3.4, 1.8);
  b.box(M.dark, -9, 0.53, -9.6, 1, 0.16, 0.9);
  b.box(M.dark, -9, 1.0, -10, 1, 0.8, 0.12);
  b.box(M.metal, -9, 0.26, -9.6, 0.2, 0.5, 0.2);
  b.solid(-9, -9.6, 1, 0.9);
  b.box(M.dark, -5.2, 2.3, -11.87, 5, 2.2, 0.1);
  b.box(M.screen, -5.2, 2.3, -11.79, 4.6, 1.8, 0.04);
  dispatchScreen(group);
  b.box(M.wood, 8.8, 0.75, -9.1, 4.2, 1.3, 1.5);
  b.box(M.metal, 8.8, 1.45, -9.1, 4.4, 0.12, 1.7);
  b.solid(8.8, -9.1, 4.4, 1.7);
  b.box(M.dark, 7.8, 2.95, -11.86, 5.5, 1.9, 0.12);
  for (const x of [5.8, 6.8, 7.8, 8.8, 9.8]) {
    b.box(M.metal, x, 3.0, -11.76, 0.13, 1.0, 0.08);
    b.box(M.yellow, x, 2.52, -11.71, 0.32, 0.18, 0.08);
  }
  for (const y of [0.55, 1.2, 1.85]) b.box(M.dark, 10.6, y, -4.6, 1, 0.12, 3.2);
  b.solid(10.6, -4.6, 1, 3.2);
  for (const y of [0.45, 1.35]) b.cylinder(M.tire, 8, y, -4.5, 0.9, 0.72);
  b.solid(8, -4.5, 0.9, 0.9);
  for (const x of [3.3, 9.5]) {
    b.box(M.yellow, x, 1.65, -0.9, 0.45, 3.3, 0.5);
    b.box(M.dark, x, 0.16, -0.9, 1.0, 0.28, 1.1);
    b.solid(x, -0.9, 1.0, 1.1);
  }
  b.cylinder(M.rust, 10.65, 0.67, 0.6, 0.45, 1.1);
  b.cylinder(M.metal, 10.65, 1.27, 0.6, 0.15, 0.2);
  b.solid(10.65, 0.6, 0.5, 0.5);
  for (const x of [-9.5, 9.5]) {
    b.box(M.lamp, x, 5.12, 2.15, 1.6, 0.1, 0.2);
  }
  sign(group, 'WESTPORT DISPATCH', -5.8, 4.65, 2.3, 8, 0.75);
  sign(group, 'SERVICE / 02', 6.0, 5.25, 2.16, 6, 0.65);
  const light = new THREE.PointLight(0xffe4bb, 55, 18, 2);
  light.name = 'westport dispatch interior light';
  light.position.set(0, 4.6, -5);
  group.add(light);
}

export function createWestportFreight(type) {
  const group = new THREE.Group();
  group.name = type;
  const b = builder(group);
  if (type === 'westFreightWarehouse') freightWarehouse(group, b);
  else if (type === 'westColdWarehouse') coldWarehouse(group, b);
  else if (type === 'westContainerYard') containerYard(group, b);
  else if (type === 'westDispatch') dispatch(group, b);
  else throw new Error(`未知西港货运地块：${type}`);
  const routes = type === 'westFreightWarehouse' || type === 'westColdWarehouse'
    ? [-6.2, 6.2].map((x) => ({ points: [{ x, z: 13 }, { x, z: -10 }], capacity: 1, workwear: true }))
    : [];
  return { group, colliders: b.finish(), routes, width: 26, depth: 26, height: type === 'westContainerYard' ? 10.5 : type === 'westFreightWarehouse' ? 9.5 : type === 'westColdWarehouse' ? 8.4 : 5.8 };
}
