import * as THREE from 'three';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
const PLANE = new THREE.PlaneGeometry(1, 1);

const materials = {
  wall: new THREE.MeshStandardMaterial({ color: 0xc8cfc9, roughness: 0.88 }),
  concrete: new THREE.MeshStandardMaterial({ color: 0x939f9d, roughness: 0.96 }),
  navy: new THREE.MeshStandardMaterial({ color: 0x27475c, roughness: 0.65, metalness: 0.18 }),
  blue: new THREE.MeshStandardMaterial({ color: 0x39758d, roughness: 0.62, metalness: 0.17 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x263a42, roughness: 0.72, metalness: 0.18 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xa2b0ad, roughness: 0.45, metalness: 0.58 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xa5d1d2, roughness: 0.22, metalness: 0.08, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }),
  window: new THREE.MeshStandardMaterial({ color: 0x4a707a, roughness: 0.35, metalness: 0.23 }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x202a2d, roughness: 0.97 }),
  seat: new THREE.MeshStandardMaterial({ color: 0x54737a, roughness: 0.94 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x9a8067, roughness: 0.88 }),
  white: new THREE.MeshStandardMaterial({ color: 0xe3e7de, roughness: 0.8 }),
  screen: new THREE.MeshBasicMaterial({ color: 0x7ec5c6 }),
  lamp: new THREE.MeshBasicMaterial({ color: 0xffe8c2 }),
  signalRed: new THREE.MeshBasicMaterial({ color: 0xef6058 }),
  signalBlue: new THREE.MeshBasicMaterial({ color: 0x78c3f4 }),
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
  function box(material, x, y, z, width, height, depth) { item(BOX, material, x, y, z, width, height, depth); }
  function cylinder(material, x, y, z, diameter, height, rz = 0) { item(CYLINDER, material, x, y, z, diameter, height, diameter, rz); }
  function solid(x, z, width, depth) { colliders.push({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2, kind: 'landmark' }); }
  function wall(material, x, z, width, depth, height = 5.0) {
    box(material, x, height / 2, z, width, height, depth);
    solid(x, z, width, depth);
  }
  function finish() {
    for (const [geometry, byMaterial] of batches) for (const [material, transforms] of byMaterial) {
      const mesh = new THREE.InstancedMesh(geometry, material, transforms.length);
      transforms.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = !material.transparent && ![materials.lamp, materials.screen, materials.signalRed, materials.signalBlue].includes(material);
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return colliders;
  }
  return { box, cylinder, wall, solid, finish };
}

function sign(text, width, height, x, y, z, fontSize = 90) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 160;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('警察局标牌无法创建：Canvas 2D 不可用');
  context.fillStyle = '#27475c';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#eef4eb';
  context.font = `bold ${fontSize}px sans-serif`;
  context.textAlign = 'center'; context.textBaseline = 'middle';
  context.fillText(text, canvas.width / 2, canvas.height / 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: texture }));
  mesh.position.set(x, y, z); mesh.scale.set(width, height, 1);
  return mesh;
}

function shield() {
  const outline = new THREE.Shape();
  outline.moveTo(-0.52, 0.57); outline.lineTo(0.52, 0.57);
  outline.lineTo(0.49, -0.15); outline.lineTo(0, -0.62);
  outline.lineTo(-0.49, -0.15); outline.closePath();
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(outline), materials.white);
  mesh.position.set(-10.0, 5.78, 10.86);
  return mesh;
}

function shell(b) {
  const { box, wall, solid } = b;
  box(materials.concrete, 0, 0.04, 0, 22.6, 0.08, 21.6);
  for (let p = -9; p <= 9; p += 3) {
    box(materials.wall, p, 0.085, 0, 0.035, 0.01, 21.2);
    box(materials.wall, 0, 0.086, p, 22.2, 0.01, 0.035);
  }
  box(materials.seat, -5.7, 0.095, 4.3, 2.65, 0.012, 8.8);
  wall(materials.wall, 0, -10.45, 22.6, 0.4);
  wall(materials.wall, -11.1, 0, 0.4, 21);
  wall(materials.wall, 11.1, 0, 0.4, 21);
  wall(materials.wall, 2.35, -6.15, 0.35, 8.6);
  wall(materials.wall, 2.35, 6.15, 0.35, 8.6);

  box(materials.dark, -4.35, 5.02, 0, 13.9, 0.24, 21.2);
  box(materials.dark, 6.75, 5.02, 0, 8.6, 0.24, 21.2);
  for (const [x, width] of [[-9.2, 3.8], [-1.95, 4.3]]) {
    box(materials.glass, x, 2.25, 10.48, width, 4.2, 0.06);
    box(materials.dark, x, 0.18, 10.48, width, 0.3, 0.16);
    box(materials.dark, x, 4.38, 10.48, width, 0.16, 0.16);
    solid(x, 10.48, width, 0.2);
  }
  for (const x of [-11.15, -7.35, -4.1, 0.2]) box(materials.dark, x, 2.25, 10.48, 0.13, 4.35, 0.17);
  box(materials.lamp, -5.7, 4.05, 10.57, 2.9, 0.08, 0.06);
  for (const x of [2.35, 11.0]) {
    box(materials.wall, x, 2.35, 10.47, 0.48, 4.7, 0.5);
    solid(x, 10.47, 0.48, 0.5);
  }
  box(materials.navy, 0, 5.27, 10.54, 22.6, 0.75, 0.48);
  box(materials.metal, 0, 4.85, 10.54, 22.6, 0.12, 0.48);
  box(materials.navy, -10.0, 5.80, 10.89, 0.13, 0.65, 0.03);
  box(materials.navy, -10.0, 5.80, 10.89, 0.55, 0.13, 0.03);
  box(materials.metal, 6.7, 4.65, 10.38, 8.1, 0.15, 0.28);
  for (let rail = 0; rail < 5; rail += 1) box(materials.metal, 6.7, 4.83, 9.4 - rail * 0.65, 8.0, 0.07, 0.10);

  box(materials.wall, -4.35, 7.25, -10.45, 13.9, 4.3, 0.4);
  box(materials.wall, -11.1, 7.25, 0, 0.4, 4.3, 21.0);
  box(materials.wall, 2.35, 7.25, 0, 0.35, 4.3, 21.0);
  box(materials.wall, -4.35, 7.25, 10.45, 13.9, 4.3, 0.4);
  box(materials.navy, -4.35, 9.45, 0, 14.2, 0.25, 21.6);
  box(materials.metal, -4.35, 9.66, 0, 14.2, 0.17, 21.6);
  for (const x of [-9.0, -5.0, -1.0]) {
    box(materials.dark, x, 7.3, 10.7, 3.3, 2.7, 0.08);
    box(materials.window, x, 7.3, 10.76, 3.08, 2.48, 0.03);
    box(materials.metal, x, 7.3, 10.79, 0.07, 2.52, 0.05);
    box(materials.metal, x, 7.3, 10.80, 3.1, 0.06, 0.04);
  }
  for (const z of [-8, -4, 0, 4, 8]) {
    box(materials.dark, -11.33, 7.25, z, 0.06, 2.6, 3.1);
    box(materials.window, -11.38, 7.25, z, 0.03, 2.4, 2.9);
    box(materials.metal, -11.40, 7.25, z, 0.04, 2.45, 0.06);
    box(materials.navy, 11.32, 2.6, z, 0.05, 5.0, 0.06);
    box(materials.navy, z, 2.6, -10.68, 0.06, 5.0, 0.05);
  }
  box(materials.concrete, -7.5, 9.95, -7.8, 3.0, 0.4, 2.6);
  for (let i = 0; i < 6; i += 1) box(materials.dark, -8.65 + i * 0.46, 10.18, -7.8, 0.14, 0.08, 2.0);
  box(materials.dark, 0, 10.2, -8.0, 0.12, 1.0, 0.12);
  box(materials.metal, 0, 10.75, -8.0, 0.06, 0.2, 2.0);
}

function patrolCar(b) {
  const { box, cylinder, solid } = b;
  const x = 7.4, z = -4.0;
  box(materials.dark, x, 0.51, z, 2.35, 0.35, 5.3);
  box(materials.white, x, 1.0, z, 2.25, 0.75, 4.9);
  box(materials.navy, x, 1.35, z - 0.15, 2.18, 0.60, 2.7);
  box(materials.window, x, 1.66, z + 0.1, 2.04, 0.30, 2.15);
  box(materials.white, x, 1.84, z + 0.05, 2.02, 0.1, 1.9);
  box(materials.dark, x, 1.12, z + 2.48, 1.55, 0.35, 0.06);
  box(materials.metal, x, 0.68, z + 2.56, 2.35, 0.17, 0.12);
  for (const side of [-1, 1]) {
    box(materials.blue, x + side * 1.14, 0.95, z, 0.04, 0.28, 4.6);
    box(materials.white, x + side * 1.17, 1.1, z - 0.2, 0.02, 0.3, 1.2);
    box(materials.lamp, x + side * 0.82, 1.0, z + 2.50, 0.35, 0.18, 0.05);
    box(materials.signalRed, x + side * 0.85, 1.02, z - 2.50, 0.34, 0.18, 0.05);
    for (const offset of [-1.6, 1.6]) {
      cylinder(materials.rubber, x + side * 1.15, 0.52, z + offset, 0.84, 0.24, Math.PI / 2);
      cylinder(materials.metal, x + side * 1.29, 0.52, z + offset, 0.42, 0.04, Math.PI / 2);
    }
  }
  box(materials.signalRed, x - 0.4, 1.95, z, 0.7, 0.12, 0.3);
  box(materials.signalBlue, x + 0.4, 1.95, z, 0.7, 0.12, 0.3);
  solid(x, z, 2.8, 5.5);
}

function interior(b) {
  const { box, cylinder, solid } = b;
  box(materials.wood, -8.6, 0.65, -6.5, 4.1, 1.3, 1.3);
  box(materials.dark, -8.6, 1.34, -6.5, 4.25, 0.1, 1.4);
  solid(-8.6, -6.5, 4.25, 1.4);
  for (const x of [-9.6, -7.6]) {
    box(materials.dark, x, 1.72, -6.75, 0.85, 0.60, 0.08);
    box(materials.screen, x, 1.72, -6.69, 0.73, 0.48, 0.03);
    box(materials.metal, x, 1.40, -6.75, 0.08, 0.20, 0.08);
    box(materials.dark, x, 1.41, -6.15, 0.72, 0.04, 0.28);
    for (let key = -2; key <= 2; key += 1) box(materials.metal, x + key * 0.11, 1.435, -6.15, 0.065, 0.008, 0.18);
  }
  box(materials.white, -10.1, 1.41, -6.1, 0.4, 0.035, 0.32);
  cylinder(materials.white, -7.0, 1.53, -6.15, 0.16, 0.20);
  for (const z of [4.0, 5.1, 6.2]) {
    box(materials.seat, 0.6, 0.47, z, 0.85, 0.15, 0.8);
    box(materials.dark, 0.96, 0.84, z, 0.12, 0.76, 0.8);
    for (const dx of [-0.3, 0.3]) for (const dz of [-0.28, 0.28]) box(materials.metal, 0.6 + dx, 0.22, z + dz, 0.06, 0.44, 0.06);
    solid(0.6, z, 0.85, 0.8);
  }
  box(materials.dark, -3.1, 2.6, -10.20, 4.6, 1.8, 0.06);
  box(materials.screen, -3.1, 2.6, -10.16, 4.3, 1.55, 0.04);
  box(materials.navy, -3.1, 2.97, -10.12, 3.7, 0.12, 0.03);
  for (let row = 0; row < 4; row += 1) box(materials.white, -3.1, 2.65 - row * 0.20, -10.12, 3.7 - row * 0.5, 0.035, 0.03);
  for (const z of [-5.0, 0]) {
    box(materials.dark, -10.85, 2.7, z, 0.06, 2.0, 3.4);
    box(materials.white, -10.80, 2.7, z, 0.04, 1.8, 3.2);
    box(materials.blue, -10.77, 3.30, z, 0.03, 0.22, 2.8);
    for (let row = 0; row < 4; row += 1) box(materials.navy, -10.75, 2.98 - row * 0.23, z - row * 0.12, 0.02, 0.045, 2.6 - row * 0.24);
  }
  for (const x of [-9.4, -6.8, -4.2, -1.6]) {
    box(materials.navy, x, 0.9, -10.0, 2.3, 1.8, 0.65);
    box(materials.metal, x + 0.8, 1.0, -9.65, 0.08, 0.25, 0.04);
    solid(x, -10.0, 2.3, 0.65);
  }
  for (const x of [-9.2, -5.5, -1.8, 5.0, 9.0]) for (const z of [-6, 0, 6]) {
    box(materials.dark, x, 4.78, z, 2.3, 0.08, 0.34);
    box(materials.lamp, x, 4.72, z, 2.1, 0.05, 0.22);
  }
  cylinder(materials.dark, -10.0, 0.3, 6.9, 0.75, 0.6);
  cylinder(materials.seat, -10.0, 0.85, 6.9, 0.52, 0.55);
  solid(-10.0, 6.9, 0.75, 0.75);
  box(materials.navy, 0.8, 0.55, -6.7, 0.85, 1.1, 0.75);
  box(materials.metal, 0.8, 1.15, -6.7, 0.9, 0.12, 0.8);
  box(materials.dark, 0.8, 1.61, -6.7, 1.05, 0.8, 0.12);
  box(materials.screen, 0.8, 1.61, -6.62, 0.9, 0.64, 0.04);
  for (let line = 0; line < 3; line += 1) box(materials.navy, 0.8, 1.77 - line * 0.17, -6.59, 0.72 - line * 0.15, 0.035, 0.02);
  solid(0.8, -6.7, 0.9, 0.8);
  for (const x of [3.3, 10.2]) box(materials.blue, x, 0.10, -1.6, 0.06, 0.015, 12.2);
  box(materials.dark, 10.3, 1.1, -8.5, 1.2, 2.2, 2.3);
  for (const z of [-9.15, -8.5, -7.85]) box(materials.metal, 9.67, 1.2, z, 0.04, 0.1, 0.45);
  solid(10.3, -8.5, 1.2, 2.3);
  patrolCar(b);
}

export function createPoliceStation() {
  const group = new THREE.Group();
  group.name = 'Lumen police station';
  const b = builder(group);
  shell(b);
  interior(b);
  group.add(sign('LUMEN  /  POLICE', 8.2, 0.68, -4.65, 5.28, 10.82));
  group.add(sign('PUBLIC SAFETY', 4.0, 0.37, -4.65, 4.54, 10.75, 100));
  group.add(sign('COMMUNITY  /  SAFETY', 3.9, 0.31, -3.1, 3.0, -10.08, 72));
  group.add(shield());
  const light = new THREE.PointLight(0xffe7c4, 140, 24, 2);
  light.position.set(-4.8, 4.4, 0);
  light.name = 'police station interior light';
  group.add(light);
  return { group, colliders: b.finish(), width: 23, depth: 23, height: 11 };
}
