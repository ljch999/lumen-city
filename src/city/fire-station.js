import * as THREE from 'three';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
const PLANE = new THREE.PlaneGeometry(1, 1);

const materials = {
  wall: new THREE.MeshStandardMaterial({ color: 0xc2c7bf, roughness: 0.9 }),
  concrete: new THREE.MeshStandardMaterial({ color: 0x939f9a, roughness: 0.96 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x283b40, roughness: 0.68, metalness: 0.22 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x9daaa7, roughness: 0.42, metalness: 0.65 }),
  red: new THREE.MeshStandardMaterial({ color: 0xa6312b, roughness: 0.63, metalness: 0.16 }),
  fireEngine: new THREE.MeshStandardMaterial({ color: 0xc83228, roughness: 0.42, metalness: 0.28 }),
  white: new THREE.MeshStandardMaterial({ color: 0xe0ded0, roughness: 0.8 }),
  black: new THREE.MeshStandardMaterial({ color: 0x1f292c, roughness: 0.8 }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x252a2b, roughness: 0.98 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x96c1c1, roughness: 0.24, metalness: 0.12, transparent: true, opacity: 0.31, depthWrite: false, side: THREE.DoubleSide }),
  window: new THREE.MeshStandardMaterial({ color: 0x405d64, roughness: 0.3, metalness: 0.25 }),
  timber: new THREE.MeshStandardMaterial({ color: 0x91725b, roughness: 0.85 }),
  yellow: new THREE.MeshStandardMaterial({ color: 0xe2be61, roughness: 0.72 }),
  green: new THREE.MeshStandardMaterial({ color: 0x54715b, roughness: 1 }),
  lamp: new THREE.MeshBasicMaterial({ color: 0xffe1a3 }),
  signalRed: new THREE.MeshBasicMaterial({ color: 0xff5b50 }),
  signalBlue: new THREE.MeshBasicMaterial({ color: 0x83c9ff }),
};

function builder(group) {
  const batches = new Map(), colliders = [], dummy = new THREE.Object3D();
  function item(geometry, material, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const byMaterial = batches.get(geometry);
    if (!byMaterial.has(material)) byMaterial.set(material, []);
    dummy.position.set(x, y, z); dummy.rotation.set(rx, ry, rz); dummy.scale.set(sx, sy, sz); dummy.updateMatrix();
    byMaterial.get(material).push(dummy.matrix.clone());
  }
  function box(material, x, y, z, w, h, d, ry = 0) { item(BOX, material, x, y, z, w, h, d, 0, ry); }
  function cylinder(material, x, y, z, diameter, height, rz = 0) { item(CYLINDER, material, x, y, z, diameter, height, diameter, 0, 0, rz); }
  function solid(x, z, w, d) { colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, kind: 'landmark' }); }
  function wall(material, x, z, w, d, height = 5.2) {
    box(material, x, height / 2, z, w, height, d);
    solid(x, z, w, d);
  }
  function finish() {
    for (const [geometry, byMaterial] of batches) for (const [material, transforms] of byMaterial) {
      const mesh = new THREE.InstancedMesh(geometry, material, transforms.length);
      transforms.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = !material.transparent && material !== materials.lamp && material !== materials.signalRed && material !== materials.signalBlue;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return colliders;
  }
  return { box, cylinder, solid, wall, finish };
}

function sign(text, width, height, x, y, z, options = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 160;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('消防站标牌无法创建：Canvas 2D 不可用');
  context.fillStyle = options.background || '#293e41';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.font = `bold ${options.fontSize || 90}px sans-serif`;
  context.textAlign = 'center'; context.textBaseline = 'middle';
  context.fillStyle = options.color || '#f2eee0';
  context.fillText(text, canvas.width / 2, canvas.height / 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: texture }));
  mesh.position.set(x, y, z); mesh.scale.set(width, height, 1);
  mesh.name = `fire station ${text.toLowerCase()} sign`;
  return mesh;
}

function fireEngine(b) {
  const { box, cylinder, solid } = b;
  const x = 7.35, z = -3.25;
  box(materials.black, x, 0.53, z, 2.5, 0.3, 7.0);
  box(materials.fireEngine, x, 1.18, z - 1.25, 2.5, 1.45, 4.5);
  box(materials.fireEngine, x, 1.48, z + 2.25, 2.45, 1.95, 2.35);
  box(materials.white, x, 0.91, z, 2.54, 0.13, 6.95);
  box(materials.dark, x, 2.22, z + 3.44, 2.23, 0.72, 0.06);
  box(materials.window, x, 2.22, z + 3.48, 2.08, 0.58, 0.025);
  box(materials.dark, x, 2.22, z + 3.50, 0.07, 0.6, 0.03);
  for (const side of [-1, 1]) box(materials.black, x + side * 0.5, 1.93, z + 3.51, 0.75, 0.035, 0.025);
  box(materials.metal, x, 1.13, z + 3.45, 1.74, 0.53, 0.08);
  for (let y = 0; y < 3; y += 1) box(materials.dark, x, 0.97 + y * 0.17, z + 3.50, 1.58, 0.055, 0.025);
  box(materials.metal, x, 0.65, z + 3.5, 2.57, 0.20, 0.25);
  for (const side of [-1, 1]) {
    box(materials.lamp, x + side * 0.91, 1.10, z + 3.50, 0.35, 0.23, 0.035);
    box(materials.yellow, x + side * 0.91, 0.91, z + 3.50, 0.35, 0.1, 0.035);
    box(materials.window, x + side * 1.24, 2.13, z + 2.22, 0.025, 0.70, 1.32);
    box(materials.black, x + side * 1.37, 1.86, z + 2.8, 0.22, 0.25, 0.16);
    for (const offset of [-2.3, 2.15]) {
      cylinder(materials.rubber, x + side * 1.25, 0.53, z + offset, 0.9, 0.26, Math.PI / 2);
      cylinder(materials.metal, x + side * 1.40, 0.53, z + offset, 0.48, 0.04, Math.PI / 2);
    }
    for (const offset of [-2.7, -1.4, -0.1]) {
      box(materials.metal, x + side * 1.257, 1.40, z + offset, 0.035, 1.10, 1.04);
      for (let line = 0; line < 5; line += 1) box(materials.dark, x + side * 1.278, 0.98 + line * 0.20, z + offset, 0.02, 0.025, 0.92);
    }
    box(materials.yellow, x + side * 1.27, 0.87, z, 0.035, 0.10, 6.55);
    box(materials.metal, x + side * 1.27, 1.48, z + 1.66, 0.035, 0.06, 0.45);
    box(materials.metal, x + side * 0.85, 2.72, z - 1.2, 0.12, 0.12, 4.7);
  }
  for (let step = -3; step <= 1; step += 0.5) box(materials.metal, x, 2.76, z + step, 1.7, 0.08, 0.10);
  box(materials.signalRed, x - 0.45, 2.52, z + 2.2, 0.63, 0.12, 0.27);
  box(materials.signalBlue, x + 0.45, 2.52, z + 2.2, 0.63, 0.12, 0.27);
  box(materials.metal, x, 1.18, z - 3.51, 1.55, 0.55, 0.04);
  for (const dx of [-0.55, 0, 0.55]) cylinder(materials.dark, x + dx, 1.2, z - 3.55, 0.18, 0.08, Math.PI / 2);
  solid(x, z, 3.0, 7.35);
}

function stationShell(b) {
  const { box, wall, solid } = b;
  box(materials.concrete, 0, 0.04, 0, 22.6, 0.08, 21.8);
  for (let line = -9; line <= 9; line += 3) {
    box(materials.wall, line, 0.085, 0, 0.035, 0.01, 20.8);
    box(materials.wall, 0, 0.086, line, 21.9, 0.01, 0.035);
  }
  wall(materials.wall, 0, -10.55, 22.6, 0.38);
  wall(materials.wall, -11.1, 0, 0.4, 21.0);
  wall(materials.wall, 11.1, 0, 0.4, 21.0);
  wall(materials.wall, -3.05, -6.4, 0.35, 8.3);
  wall(materials.wall, -3.05, 6.4, 0.35, 8.3);
  box(materials.dark, -7.15, 5.3, 0, 8.4, 0.24, 21.6);
  box(materials.dark, 4.15, 5.3, 0, 14.2, 0.24, 21.6);
  box(materials.wall, -7.15, 7.2, -10.55, 8.4, 3.8, 0.38);
  box(materials.wall, -11.1, 7.2, 0, 0.4, 3.8, 21.0);
  box(materials.wall, -3.05, 7.2, 0, 0.35, 3.8, 21.0);
  box(materials.wall, -7.15, 7.2, 10.55, 8.4, 3.8, 0.38);
  box(materials.dark, -7.15, 9.18, 0, 8.8, 0.25, 22.0);
  box(materials.metal, -7.15, 9.39, 0, 8.8, 0.18, 22.0);
  box(materials.red, 0, 5.08, 10.58, 22.6, 0.7, 0.5);
  box(materials.dark, 0, 4.62, 10.55, 22.6, 0.22, 0.5);

  // The two glass storefront sections leave a clear 2.4 m opening in the lobby.
  for (const [x, width] of [[-10.05, 2.2], [-4.65, 3.1]]) {
    box(materials.glass, x, 2.0, 10.54, width, 3.75, 0.05);
    box(materials.dark, x, 0.18, 10.54, width, 0.3, 0.20);
    box(materials.dark, x, 3.88, 10.54, width, 0.17, 0.20);
    solid(x, 10.54, width, 0.25);
  }
  for (const x of [-11.15, -8.95, -6.2, -3.1]) box(materials.dark, x, 2.0, 10.54, 0.14, 4.0, 0.20);
  box(materials.lamp, -7.57, 3.18, 10.72, 2.2, 0.10, 0.06);
  for (const x of [-2.8, 4.05, 10.95]) {
    box(materials.wall, x, 2.35, 10.55, 0.5, 4.7, 0.5);
    solid(x, 10.55, 0.5, 0.5);
  }
  for (const x of [0.62, 7.5]) {
    box(materials.metal, x, 4.42, 10.45, 6.25, 0.15, 0.24);
    for (const dx of [-3.05, 3.05]) box(materials.metal, x + dx, 2.24, 10.4, 0.10, 4.42, 0.14);
    for (let rail = 0; rail < 5; rail += 1) box(materials.metal, x, 4.91, 9.1 - rail * 0.55, 6.0, 0.08, 0.12);
  }
  for (let i = 0; i < 3; i += 1) {
    const x = -9.65 + i * 2.45;
    box(materials.dark, x, 7.3, 10.77, 2.12, 2.5, 0.08);
    box(materials.window, x, 7.3, 10.82, 1.94, 2.32, 0.03);
    box(materials.metal, x, 7.3, 10.85, 0.07, 2.4, 0.06);
  }
  for (let i = 0; i < 6; i += 1) {
    const z = -8.2 + i * 3.2;
    box(materials.dark, -11.32, 7.3, z, 0.06, 2.5, 2.7);
    box(materials.window, -11.36, 7.3, z, 0.03, 2.3, 2.5);
  }
  // Set the exterior glazing and panel joints forward of the solid shell.
  for (const z of [-8.0, -3.0, 2.0, 7.0]) {
    box(materials.dark, -11.32, 3.0, z, 0.06, 1.55, 3.4);
    box(materials.window, -11.36, 3.0, z, 0.03, 1.38, 3.22);
    box(materials.metal, -11.38, 3.0, z, 0.05, 1.4, 0.07);
    box(materials.metal, -11.38, 2.24, z, 0.12, 0.10, 3.5);
  }
  for (const z of [-8, -4, 0, 4, 8]) {
    box(materials.dark, 11.32, 2.65, z, 0.04, 5.1, 0.045);
    box(materials.dark, z, 2.65, -10.76, 0.045, 5.1, 0.04);
  }
  box(materials.red, -10.35, 5.77, 10.78, 1.2, 1.2, 0.18);
  box(materials.white, -10.35, 5.77, 10.89, 0.72, 0.18, 0.05);
  box(materials.white, -10.35, 5.77, 10.9, 0.18, 0.72, 0.05);
  box(materials.metal, -7.6, 4.12, 10.89, 3.1, 0.16, 0.62);
  box(materials.concrete, -7.15, 9.53, -7.0, 3.0, 0.4, 2.6);
  for (let i = 0; i < 6; i += 1) box(materials.dark, -8.3 + i * 0.45, 9.78, -7.0, 0.15, 0.12, 2.1);
}

function stationInterior(b) {
  const { box, cylinder, solid } = b;
  box(materials.timber, -9.15, 0.8, -4.4, 3.1, 1.6, 1.0);
  box(materials.dark, -9.15, 1.65, -4.4, 3.3, 0.12, 1.2);
  solid(-9.15, -4.4, 3.3, 1.2);
  box(materials.dark, -9.15, 2.1, -4.55, 1.05, 0.75, 0.09);
  box(materials.window, -9.15, 2.1, -4.48, 0.93, 0.62, 0.04);
  for (const z of [3.1, 4.1]) {
    box(materials.dark, -10.2, 0.47, z, 0.9, 0.14, 0.8);
    box(materials.dark, -10.55, 0.83, z, 0.14, 0.75, 0.8);
    for (const dx of [-0.3, 0.3]) for (const dz of [-0.28, 0.28]) box(materials.metal, -10.2 + dx, 0.23, z + dz, 0.07, 0.46, 0.07);
    solid(-10.2, z, 0.9, 0.8);
  }
  for (const z of [-1.5, 1.1]) {
    box(materials.dark, -10.86, 2.55, z, 0.08, 1.55, 1.9);
    box(materials.white, -10.80, 2.55, z, 0.04, 1.36, 1.7);
    box(materials.red, -10.76, 2.93, z, 0.04, 0.16, 1.45);
    for (let line = 0; line < 4; line += 1) box(materials.dark, -10.75, 2.67 - line * 0.19, z, 0.03, 0.045, 1.22);
  }
  cylinder(materials.dark, -10.15, 0.3, 7.5, 0.8, 0.6);
  cylinder(materials.green, -10.15, 0.95, 7.5, 0.55, 0.85);
  solid(-10.15, 7.5, 0.8, 0.8);
  box(materials.white, -8.1, 1.73, -4.28, 0.5, 0.025, 0.35);
  box(materials.dark, -9.95, 1.75, -4.22, 0.35, 0.10, 0.2);
  for (const x of [-9.8, -8.7, -7.6]) {
    box(materials.red, x, 1.0, -10.17, 0.95, 2.0, 0.6);
    box(materials.metal, x + 0.28, 1.1, -9.85, 0.08, 0.25, 0.03);
    solid(x, -10.17, 0.95, 0.6);
  }
  box(materials.dark, -11.0, 2.55, -7.4, 0.06, 1.8, 1.2);
  box(materials.yellow, -10.95, 2.55, -7.4, 0.04, 1.45, 0.85);
  box(materials.dark, -10.92, 2.55, -7.4, 0.04, 1.25, 0.65);
  for (const x of [-1.5, 0, 1.5, 3]) {
    box(materials.dark, x, 1.15, -10.12, 1.3, 2.3, 0.65);
    box(materials.yellow, x, 1.3, -9.77, 1.0, 0.1, 0.04);
    box(materials.red, x, 1.75, -9.76, 0.7, 0.55, 0.05);
    solid(x, -10.12, 1.3, 0.65);
  }
  for (const x of [-0.8, 4.0, 8.6]) for (const z of [-6, 0, 6]) {
    box(materials.lamp, x, 4.93, z, 2.3, 0.045, 0.25);
    box(materials.dark, x, 4.98, z, 2.5, 0.08, 0.4);
  }
  for (const z of [-5.5, 2.0, 7.0]) {
    box(materials.dark, -7.2, 4.95, z, 2.0, 0.08, 0.32);
    box(materials.lamp, -7.2, 4.89, z, 1.8, 0.04, 0.2);
  }
  cylinder(materials.red, 10.45, 0.62, 7.7, 0.36, 1.24);
  cylinder(materials.metal, 10.45, 1.3, 7.7, 0.2, 0.16);
  solid(10.45, 7.7, 0.42, 0.42);
  for (const x of [-2.2, 3.25, 4.8, 10.2]) box(materials.yellow, x, 0.10, 3.3, 0.08, 0.015, 12.6);
}

export function createFireStation() {
  const group = new THREE.Group();
  group.name = 'Lumen fire station';
  const b = builder(group);
  stationShell(b);
  stationInterior(b);
  fireEngine(b);
  group.add(sign('FIRE STATION 07', 7.5, 0.72, 2.5, 5.09, 10.85, { background: '#a6312b', fontSize: 83 }));
  group.add(sign('FIRE & RESCUE', 6.6, 0.62, -7.15, 8.7, 10.85, { background: '#263c40', fontSize: 88 }));
  group.add(sign('EMERGENCY 119', 3.3, 0.5, -7.15, 4.55, 10.86, { background: '#263c40', fontSize: 84 }));
  const engineMark = sign('FIRE 119', 2.6, 0.38, 8.635, 1.83, -4.8, { background: '#c83228', fontSize: 92 });
  engineMark.rotation.y = Math.PI / 2;
  group.add(engineMark);
  const light = new THREE.PointLight(0xffdfb4, 170, 28, 2);
  light.position.set(0, 4.4, 0);
  light.name = 'fire station interior light';
  group.add(light);
  return { group, colliders: b.finish() };
}
