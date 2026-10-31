import * as THREE from 'three';
import { createAquaHouse } from './aqua-house.js';
import { createNestHome } from './nest-home.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const SPHERE = new THREE.SphereGeometry(0.5, 12, 8);
const M = {
  paving: new THREE.MeshStandardMaterial({ color: 0xabb9ae, roughness: 0.96 }),
  grass: new THREE.MeshStandardMaterial({ color: 0x73916d, roughness: 1 }),
  sand: new THREE.MeshStandardMaterial({ color: 0xc3b798, roughness: 0.96 }),
  stone: new THREE.MeshStandardMaterial({ color: 0xd2d0be, roughness: 0.86 }),
  cream: new THREE.MeshStandardMaterial({ color: 0xddd5c1, roughness: 0.9 }),
  brick: new THREE.MeshStandardMaterial({ color: 0xa17866, roughness: 0.94 }),
  blue: new THREE.MeshStandardMaterial({ color: 0x76969b, roughness: 0.85 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x334951, metalness: 0.2, roughness: 0.72 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xa5b5af, metalness: 0.5, roughness: 0.45 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x71999e, metalness: 0.15, roughness: 0.32 }),
  clear: new THREE.MeshStandardMaterial({ color: 0x91c6c5, transparent: true, opacity: 0.28, depthWrite: false, roughness: 0.25, side: THREE.DoubleSide }),
  warm: new THREE.MeshStandardMaterial({ color: 0xcfbd9b, emissive: 0xffbd7e, emissiveIntensity: 0, roughness: 0.55 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x967658, roughness: 0.86 }),
  canopy: new THREE.MeshStandardMaterial({ color: 0x648d80, roughness: 0.9 }),
  terracotta: new THREE.MeshStandardMaterial({ color: 0xc0775c, roughness: 0.88 }),
  foliage: new THREE.MeshStandardMaterial({ color: 0x587f59, roughness: 1 }),
  foliageLight: new THREE.MeshStandardMaterial({ color: 0x799c6a, roughness: 1 }),
  rug: new THREE.MeshStandardMaterial({ color: 0x678f87, roughness: 1 }),
  yellow: new THREE.MeshStandardMaterial({ color: 0xe4b950, roughness: 0.76 }),
  lamp: new THREE.MeshStandardMaterial({ color: 0xffe9c6, emissive: 0xffc475, emissiveIntensity: 0.3 }),
  bread: new THREE.MeshStandardMaterial({ color: 0xbe7e42, roughness: 0.88 }),
  icing: new THREE.MeshStandardMaterial({ color: 0xedddc2, roughness: 0.8 }),
  screen: new THREE.MeshStandardMaterial({ color: 0x59c6bc, emissive: 0x287069, emissiveIntensity: 0.3, roughness: 0.55 }),
};

export function setNeighborhoodLighting(night) {
  M.warm.emissiveIntensity = night * 0.6;
  M.lamp.emissiveIntensity = 0.25 + night * 0.8;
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
  const sphere = (material, x, y, z, w, h, d) => part(SPHERE, material, x, y, z, w, h, d);
  const solid = (x, z, w, d, heights = {}) => colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, kind: 'building', ...heights });
  function finish() {
    for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
      const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
      matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.receiveShadow = true;
      mesh.castShadow = !material.transparent;
      group.add(mesh);
    }
    return colliders;
  }
  return { box, cylinder, sphere, solid, finish };
}

function sign(group, title, x, y, z, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(`邻里标识无法创建：${title} 缺少 Canvas 2D`);
  ctx.fillStyle = '#324e4e';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#dcebe1';
  ctx.font = 'bold 59px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 384, 84);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
  plane.position.set(x, y, z);
  group.add(plane);
}

function tree(b, x, z, size = 1) {
  b.cylinder(M.wood, x, 1.32 * size, z, 0.35 * size, 2.64 * size);
  b.sphere(M.foliage, x, 3.15 * size, z, 3.4 * size, 2.6 * size, 3.4 * size);
  b.sphere(M.foliageLight, x - 0.65 * size, 3.8 * size, z + 0.25 * size, 2.2 * size, 1.8 * size, 2.2 * size);
  b.solid(x, z, 0.5 * size, 0.5 * size);
}

function planter(b, x, z, w, d) {
  b.box(M.stone, x, 0.32, z, w, 0.64, d);
  b.box(M.foliage, x, 0.83, z, w - 0.18, 0.48, d - 0.18);
  b.solid(x, z, w, d);
}

function bench(b, x, z, w = 3.4) {
  b.box(M.wood, x, 0.54, z, w, 0.14, 0.8);
  b.box(M.wood, x, 0.98, z - 0.37, w, 0.66, 0.12);
  for (const dx of [-w / 2 + 0.3, w / 2 - 0.3]) b.box(M.dark, x + dx, 0.29, z, 0.14, 0.5, 0.7);
  b.solid(x, z, w, 0.8);
}

function glazedFront(b, x, z, width, height, doorWidth) {
  const part = (width - doorWidth) / 2;
  for (const side of [-1, 1]) {
    const cx = x + side * (doorWidth / 2 + part / 2);
    b.box(M.clear, cx, height / 2 + 0.08, z, part, height - 0.15, 0.08);
    b.box(M.dark, cx, 0.26, z, part, 0.35, 0.18);
    b.box(M.dark, cx, height - 0.03, z, part, 0.18, 0.18);
    for (const dx of [-part / 2, 0, part / 2]) b.box(M.dark, cx + dx, height / 2, z, 0.10, height, 0.18);
    b.solid(cx, z, part, 0.18);
  }
  for (const side of [-1, 1]) b.box(M.metal, x + side * doorWidth / 2, height / 2, z, 0.12, height, 0.2);
  b.box(M.lamp, x, height - 0.27, z + 0.08, doorWidth - 0.2, 0.07, 0.04);
}

function townhouses(group, b, layerColliders) {
  b.box(M.grass, -5, 0.015, 0, 20, 0.03, 30);
  b.box(M.grass, 14, 0.015, 0, 2, 0.03, 30);
  b.box(M.grass, 9, 0.015, -13.5, 8, 0.03, 3);
  b.box(M.grass, 9, 0.015, 7.5, 8, 0.03, 15);
  b.box(M.paving, 0, 0.035, 7.4, 4.2, 0.04, 15.2);
  const aqua = createAquaHouse();
  aqua.group.position.x = -9; group.add(aqua.group);
  for (const box of aqua.colliders) b.solid(-9 + (box.minX + box.maxX) / 2, (box.minZ + box.maxZ) / 2, box.maxX - box.minX, box.maxZ - box.minZ);
  const nest = createNestHome();
  nest.group.position.x = 9; group.add(nest.group);
  for (const box of nest.colliders) b.solid(9 + (box.minX + box.maxX) / 2, (box.minZ + box.maxZ) / 2, box.maxX - box.minX, box.maxZ - box.minZ,
    { cameraMaxY: box.cameraMaxY, flightMaxY: box.flightMaxY, walkMaxY: box.walkMaxY });
  layerColliders.push(...nest.layerColliders.map((box) => ({ ...box, minX: box.minX + 9, maxX: box.maxX + 9 })));
  for (const x of [-3.9, 3.9]) { b.box(M.cream, x, 1.85, -6, 0.2, 3.6, 12); b.solid(x, -6, 0.2, 12); }
  b.box(M.cream, 0, 1.85, -12, 8, 3.6, 0.25);
  b.solid(0, -12, 8, 0.25);
  glazedFront(b, 0, 0, 8, 3.55, 3.1);
  b.box(M.cream, 0, 5.3, -6, 8, 3.3, 12);
  b.box(M.dark, 0, 7.02, -6, 8.3, 0.2, 12.2);
  for (const x of [-2.2, 2.2]) {
    b.box(M.glass, x, 5.32, 0.08, 3.4, 2.2, 0.08);
    b.box(M.metal, x, 5.32, 0.17, 0.07, 2.2, 0.08);
    b.box(M.stone, x, 4.1, 0.18, 3.5, 0.15, 0.3);
  }
  b.box(M.rug, 0, 0.07, -5.4, 2.7, 0.025, 5.2);
  b.box(M.wood, -2.6, 0.55, -8.8, 1.8, 0.9, 2.0);
  b.box(M.cream, 2.6, 0.55, -8.7, 1.8, 0.9, 1.8);
  b.box(M.wood, -2.6, 1.1, -8.8, 1.8, 0.2, 2.0);
  b.solid(-2.6, -8.8, 1.8, 2.0);
  b.solid(2.6, -8.7, 1.8, 1.8);
  for (const x of [-10, 10]) {
    b.box(M.paving, x, 0.035, 5.5, 2.0, 0.04, 11);
    planter(b, x < 0 ? -13.3 : 13.3, 7.8, 1.8, 4.5);
  }
  for (const x of [-12.7, 12.7]) tree(b, x, 12.6, 0.85);
  const light = new THREE.PointLight(0xffe6bf, 35, 15, 2);
  light.position.set(0, 2.9, -5);
  group.add(light);
}

function apartments(group, b) {
  b.box(M.grass, 0, 0.015, 0, 30, 0.03, 30);
  b.box(M.paving, 0, 0.04, 7.5, 4.8, 0.04, 15);
  b.box(M.paving, 0, 0.04, 11.5, 25.5, 0.04, 3.5);
  for (const side of [-1, 1]) {
    const x = side * 7.7;
    b.box(side < 0 ? M.cream : M.stone, x, 5.55, -6.1, 12.6, 11, 12.8);
    b.box(M.dark, x, 11.14, -6.1, 12.9, 0.22, 13.1);
    for (const dx of [-4.2, 0, 4.2]) for (const floor of [0, 1, 2]) {
      const y = 2 + floor * 3.3;
      b.box((floor + dx) % 2 === 0 ? M.warm : M.glass, x + dx, y, 0.36, 2.5, 2.3, 0.07);
      b.box(M.metal, x + dx, y, 0.42, 0.07, 2.3, 0.1);
      b.box(M.stone, x + dx, y - 1.3, 0.5, 2.7, 0.15, 0.3);
    }
    for (const floor of [1, 2]) {
      b.box(M.stone, x - side * 3.6, 0.65 + floor * 3.3, 0.85, 3.4, 0.2, 1.2);
      b.box(M.metal, x - side * 3.6, 1.12 + floor * 3.3, 1.37, 3.4, 0.08, 0.08);
      for (const dx of [-1.55, 0, 1.55]) b.box(M.metal, x - side * 3.6 + dx, 0.9 + floor * 3.3, 1.37, 0.08, 0.52, 0.08);
    }
    b.box(M.dark, x, 1.65, 0.45, 2.4, 3.1, 0.12);
    b.box(M.glass, x, 2, 0.53, 1.8, 1.8, 0.03);
    b.solid(x, -6.1, 12.6, 12.8);
    tree(b, side * 12.5, 12.0, 0.95);
    bench(b, side * 8.5, 8.0, 3.4);
  }
}

function shop(group, b, x, title, color) {
  const width = 12.8, depth = 14.2, front = 1.3, back = front - depth;
  b.box(M.paving, x, 0.04, (front + back) / 2, width, 0.06, depth);
  for (const dx of [-4.8, -1.6, 1.6, 4.8]) b.box(M.stone, x + dx, 0.075, -5.8, 0.025, 0.008, 14);
  for (const z of [-11.5, -8.3, -5.1, -1.9]) b.box(M.stone, x, 0.075, z, 12.5, 0.008, 0.025);
  for (const side of [-1, 1]) {
    b.box(color, x + side * width / 2, 2.0, (front + back) / 2, 0.2, 3.8, depth);
    b.solid(x + side * width / 2, (front + back) / 2, 0.2, depth);
  }
  b.box(color, x, 2.0, back, width, 3.8, 0.2);
  b.solid(x, back, width, 0.2);
  glazedFront(b, x, front, width, 3.8, 3);
  b.box(color, x, 5.2, (front + back) / 2, width, 2.8, depth);
  b.box(M.dark, x, 6.68, (front + back) / 2, width + 0.3, 0.2, depth + 0.3);
  for (const dx of [-3.8, 0, 3.8]) {
    b.box(M.glass, x + dx, 5.25, front + 0.08, 2.7, 1.7, 0.08);
    b.box(M.stone, x + dx, 4.28, front + 0.17, 2.9, 0.13, 0.28);
  }
  b.box(M.canopy, x, 3.85, front + 0.85, width - 0.3, 0.18, 1.8);
  b.box(M.wood, x - 3.8, 0.7, -8.8, 3.8, 1.3, 1.5);
  b.box(M.stone, x - 3.8, 1.38, -8.8, 4.0, 0.12, 1.7);
  b.solid(x - 3.8, -8.8, 4.0, 1.7);
  for (const y of [0.7, 1.3, 1.9]) b.box(M.wood, x + 5.7, y, -7.2, 0.5, 0.12, 5.4);
  b.solid(x + 5.7, -7.2, 0.6, 5.4);
  if (title === 'CEDAR BAKERY') {
    b.box(M.clear, x - 3.8, 1.78, -8.8, 3.8, 0.75, 1.3);
    for (const dx of [-1.85, 1.85]) b.box(M.metal, x - 3.8 + dx, 1.78, -8.8, 0.06, 0.75, 1.3);
    for (const dx of [-1.25, -0.6, 0.05, 0.7, 1.3]) for (const dz of [-0.32, 0.32]) {
      b.sphere(M.bread, x - 3.8 + dx, 1.48, -8.8 + dz, 0.45, 0.18, 0.30);
      b.box(M.icing, x - 3.8 + dx, 1.57, -8.8 + dz, 0.25, 0.025, 0.05);
    }
    b.box(M.dark, x - 3.8, 1.35, -11.75, 3.2, 2.4, 1.55);
    for (const y of [0.75, 1.5, 2.25]) {
      b.box(M.metal, x - 3.8, y, -10.94, 2.7, 0.12, 0.1);
      b.box(M.glass, x - 3.8, y + 0.28, -10.91, 2.4, 0.43, 0.05);
      b.box(M.lamp, x - 2.55, y + 0.28, -10.87, 0.1, 0.1, 0.03);
    }
    b.solid(x - 3.8, -11.75, 3.2, 1.55);
    for (const z of [-9.2, -7.8, -6.4, -5.0]) for (const y of [0.9, 1.5, 2.1]) {
      b.sphere(M.bread, x + 5.5, y, z, 0.34, 0.22, 0.5);
    }
    b.box(M.wood, x + 2.7, 0.62, -6.2, 1.7, 1.15, 2.6);
    b.box(M.stone, x + 2.7, 1.22, -6.2, 1.85, 0.08, 2.75);
    b.solid(x + 2.7, -6.2, 1.85, 2.75);
    for (const z of [-7.05, -6.2, -5.35]) {
      b.box(M.cream, x + 2.7, 1.29, z, 1.35, 0.05, 0.68);
      for (const dx of [-0.35, 0.35]) b.sphere(M.bread, x + 2.7 + dx, 1.41, z, 0.48, 0.22, 0.46);
    }
    b.box(M.dark, x + 2.7, 1.63, -7.35, 1.1, 0.55, 0.05);
    b.box(M.lamp, x + 2.7, 1.67, -7.3, 0.8, 0.05, 0.02);
    sign(group, 'FRESH / EVERY DAY', x + 1, 2.7, -12.78, 5.0, 0.55);
  } else {
    b.box(M.dark, x - 3.8, 2.55, -12.78, 4.4, 1.65, 0.06);
    for (const dx of [-1.7, -0.85, 0, 0.85, 1.7]) {
      b.box(M.metal, x - 3.8 + dx, 2.55, -12.72, 0.07, 1.2, 0.05);
      b.box(M.screen, x - 3.8 + dx, 2.05, -12.68, 0.18, 0.16, 0.06);
    }
    for (const z of [-9.2, -7.8, -6.4, -5.0]) {
      b.cylinder(M.metal, x + 5.5, 0.95, z, 0.45, 0.42);
      b.cylinder(M.screen, x + 5.5, 1.6, z, 0.38, 0.55);
      b.sphere(M.terracotta, x + 5.5, 2.2, z, 0.42, 0.52, 0.42);
    }
    b.box(M.wood, x + 2.8, 0.83, -6.2, 1.8, 0.12, 2.7);
    for (const dx of [-0.7, 0.7]) for (const dz of [-1.1, 1.1]) b.box(M.dark, x + 2.8 + dx, 0.42, -6.2 + dz, 0.1, 0.82, 0.1);
    b.solid(x + 2.8, -6.2, 1.8, 2.7);
    b.box(M.cream, x + 2.8, 0.91, -6.9, 1.2, 0.025, 0.75);
    for (const dx of [-0.38, 0, 0.38]) b.box(M.screen, x + 2.8 + dx, 0.93, -6.9, 0.25, 0.02, 0.05);
    b.box(M.dark, x + 2.8, 1.15, -5.55, 0.55, 0.45, 0.55);
    b.box(M.metal, x + 2.8, 1.4, -5.55, 0.7, 0.05, 0.7);
    b.sphere(M.screen, x + 2.8, 1.64, -5.55, 0.4, 0.46, 0.4);
    b.box(M.dark, x + 4, 2.25, -12.78, 2.2, 1.5, 0.06);
    for (const [dx, y, w] of [[-0.6, 2.6, 0.7], [0.4, 2.35, 0.7], [-0.2, 1.95, 1.3]]) b.box(M.cream, x + 4 + dx, y, -12.72, w, 0.35, 0.04);
    sign(group, 'DESIGN / PRINT / MAKE', x, 2.7, -12.78, 3.2, 0.55);
  }
  for (const px of [x - 3.8, x, x + 3.8]) b.box(M.lamp, px, 3.78, -5.5, 2.2, 0.06, 0.13);
  sign(group, title, x, 3.22, front + 0.15, 5.0, 0.72);
}

function shops(group, b) {
  b.box(M.paving, 0, 0.015, 0, 30, 0.03, 30);
  shop(group, b, -7.7, 'CEDAR BAKERY', M.brick);
  shop(group, b, 7.7, 'MAKER STUDIO', M.stone);
  for (const side of [-1, 1]) {
    const x = side * 11.6, z = 9.5;
    b.cylinder(M.metal, x, 0.43, z, 0.12, 0.8);
    b.cylinder(M.wood, x, 0.86, z, 1.7, 0.12);
    b.solid(x, z, 1.7, 1.7);
    tree(b, side * 13.3, 13.1, 0.8);
  }
  b.box(M.paving, 0, 0.04, 8.5, 3.6, 0.04, 13);
  for (const [x, color] of [[-7.7, 0xffe2b4], [7.7, 0xd9f3e8]]) {
    const light = new THREE.PointLight(color, 45, 16, 2);
    light.position.set(x, 2.8, -5);
    group.add(light);
  }
}

function community(group, b) {
  b.box(M.grass, 0, 0.015, 0, 30, 0.03, 30);
  b.box(M.paving, 0, 0.035, 7, 4.4, 0.04, 16);
  b.box(M.paving, 0, 0.04, -7, 26, 0.08, 14);
  for (const side of [-1, 1]) {
    b.box(M.stone, side * 13, 2, -7, 0.22, 3.8, 14);
    b.solid(side * 13, -7, 0.22, 14);
  }
  b.box(M.stone, 0, 2, -14, 26, 3.8, 0.22);
  b.solid(0, -14, 26, 0.22);
  glazedFront(b, 0, 0, 26, 3.8, 3.8);
  b.box(M.cream, 0, 5.35, -7, 26, 2.9, 14);
  b.box(M.dark, 0, 6.9, -7, 26.3, 0.2, 14.3);
  for (const x of [-9, -4.5, 0, 4.5, 9]) {
    b.box(M.glass, x, 5.4, 0.1, 3.5, 1.8, 0.08);
    b.box(M.metal, x, 5.4, 0.17, 0.06, 1.8, 0.06);
  }
  for (const x of [-8, 8]) {
    b.box(M.wood, x, 0.8, -8.6, 5, 0.15, 2.1);
    for (const dx of [-2, 2]) for (const dz of [-0.8, 0.8]) b.box(M.dark, x + dx, 0.41, -8.6 + dz, 0.1, 0.75, 0.1);
    b.solid(x, -8.6, 5, 2.1);
    for (const dx of [-1.4, 1.4]) for (const z of [-11, -6.2]) {
      b.box(M.wood, x + dx, 0.48, z, 1.0, 0.12, 0.9);
      b.box(M.wood, x + dx, 0.9, z + (z < -8.6 ? -0.4 : 0.4), 1.0, 0.7, 0.1);
      for (const legX of [-0.4, 0.4]) for (const legZ of [-0.32, 0.32]) b.box(M.dark, x + dx + legX, 0.24, z + legZ, 0.08, 0.48, 0.08);
      b.solid(x + dx, z, 1.0, 0.9);
    }
    for (const dx of [-0.55, 0.35]) b.box(dx < 0 ? M.blue : M.terracotta, x + dx, 0.92, -8.6, 0.65, 0.08, 0.85);
  }
  b.box(M.dark, 0, 2.3, -13.83, 5.5, 1.8, 0.1);
  b.box(M.rug, 0, 2.3, -13.76, 5.1, 1.45, 0.03);
  for (const [x, y, w, h, material] of [[-1.65, 2.43, 0.95, 0.75, M.cream], [-0.4, 2.23, 1.1, 0.95, M.stone], [1.05, 2.45, 1.3, 0.66, M.sand], [1.8, 1.99, 0.52, 0.48, M.terracotta]]) {
    b.box(material, x, y, -13.72, w, h, 0.03);
  }
  for (const x of [-11.9, 11.9]) {
    b.box(M.wood, x, 1.2, -3.1, 1.3, 2.3, 3.3);
    for (const y of [0.55, 1.25, 1.95]) {
      b.box(M.cream, x, y, -1.65, 1.32, 0.09, 0.15);
      for (const [i, color] of [M.blue, M.brick, M.stone, M.dark].entries()) b.box(color, x - 0.45 + i * 0.28, y + 0.25, -1.58, 0.2, 0.42, 0.22);
    }
    b.solid(x, -3.1, 1.3, 3.3);
  }
  for (const x of [-7, 0, 7]) b.box(M.lamp, x, 3.78, -7, 1.8, 0.08, 0.55);
  sign(group, 'CEDAR COMMUNITY', 0, 3.4, 0.15, 9, 0.82);
  b.box(M.sand, 8.3, 0.035, 8.5, 11.5, 0.04, 11.5);
  for (const x of [5.4, 11.2]) {
    b.cylinder(M.metal, x, 1.65, 8.4, 0.18, 3.2);
    b.solid(x, 8.4, 0.3, 0.3);
  }
  b.box(M.metal, 8.3, 3.2, 8.4, 6.0, 0.16, 0.16);
  for (const x of [7, 9.6]) {
    for (const dx of [-0.65, 0.65]) b.cylinder(M.metal, x + dx, 2.0, 8.4, 0.04, 2.4);
    b.box(M.yellow, x, 0.8, 8.4, 1.45, 0.12, 0.55);
    b.solid(x, 8.4, 1.45, 0.55);
  }
  bench(b, -8.5, 8.8, 4.2);
  for (const x of [-13, 13]) tree(b, x, 12.5, 0.8);
  const light = new THREE.PointLight(0xffe5ba, 70, 20, 2);
  light.position.set(0, 3.1, -7);
  group.add(light);
}

export function createNeighborhoodBuilding(type) {
  const group = new THREE.Group();
  group.name = type;
  const b = builder(group), layerColliders = [];
  if (type === 'neighborhoodTownhouses') townhouses(group, b, layerColliders);
  else if (type === 'neighborhoodApartments') apartments(group, b);
  else if (type === 'neighborhoodShops') shops(group, b);
  else if (type === 'neighborhoodCenter') community(group, b);
  else throw new Error(`未知住宅社区建筑：${type}`);
  const shelters = type === 'neighborhoodTownhouses' ? [
    { x: -9, y: 5.7, z: -6, w: 8, h: 3.8, d: 12 },
    { x: -9, y: 3.31, z: 0.7, w: 7, h: 0.16, d: 1.4 },
    { x: -9, y: 3.76, z: 1.43, w: 7.2, h: 0.72, d: 0.08 },
    { x: 0, y: 5.3, z: -6, w: 8, h: 3.3, d: 12 },
    { x: 9, y: 7.01, z: -6, w: 8.1, h: 0.18, d: 12.1 },
    { x: 9, y: 3, z: 0.62, w: 4.4, h: 0.14, d: 1.24 },
  ] : type === 'neighborhoodShops' ? [-7.7, 7.7].flatMap((x) => [
    { x, y: 5.2, z: -5.8, w: 12.8, h: 2.8, d: 14.2 },
    { x, y: 3.85, z: 2.15, w: 12.5, h: 0.18, d: 1.8 },
  ]) : undefined;
  return { group, colliders: b.finish(), layerColliders, width: 30, depth: 30, height: type === 'neighborhoodApartments' ? 11.3 : 7.6, shelters };
}
