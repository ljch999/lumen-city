import * as THREE from 'three';
import { PLAYER_RADIUS } from './navigation.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const SPHERE = new THREE.SphereGeometry(1, 12, 8);
const PLANE = new THREE.PlaneGeometry(1, 1);

function floorTexture() {
  const size = 64, pixels = new Uint8Array(size * size * 4);
  let seed = 4193;
  for (let i = 0; i < size * size; i += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const shade = 236 + (seed >>> 28);
    pixels[i * 4] = pixels[i * 4 + 1] = pixels[i * 4 + 2] = shade;
    pixels[i * 4 + 3] = 255;
  }
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(7, 7);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

const materials = {
  stone: new THREE.MeshStandardMaterial({ color: 0xc8c6b9, roughness: 0.91 }),
  pale: new THREE.MeshStandardMaterial({ color: 0xe5e0cf, roughness: 0.85 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xb1b2a6, map: floorTexture(), roughness: 0.96 }),
  floorLine: new THREE.MeshStandardMaterial({ color: 0x7c8580, roughness: 0.95 }),
  rug: new THREE.MeshStandardMaterial({ color: 0x577570, roughness: 1 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x283b40, metalness: 0.4, roughness: 0.52 }),
  trim: new THREE.MeshStandardMaterial({ color: 0x748b89, metalness: 0.45, roughness: 0.48 }),
  wood: new THREE.MeshStandardMaterial({ color: 0xa47e5f, roughness: 0.86 }),
  woodDark: new THREE.MeshStandardMaterial({ color: 0x654d3c, roughness: 0.88 }),
  upholstery: new THREE.MeshStandardMaterial({ color: 0x496b68, roughness: 0.95 }),
  foliage: new THREE.MeshStandardMaterial({ color: 0x507b5e, roughness: 0.95 }),
  foliageLight: new THREE.MeshStandardMaterial({ color: 0x779676, roughness: 0.95 }),
  solar: new THREE.MeshStandardMaterial({ color: 0x1c3e52, metalness: 0.08, roughness: 0.72 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xa7d9d4, metalness: 0.08, roughness: 0.16, transparent: true, opacity: 0.23, depthWrite: false, side: THREE.DoubleSide }),
  screen: new THREE.MeshBasicMaterial({ color: 0x65c6be }),
  lamp: new THREE.MeshBasicMaterial({ color: 0xffe7be }),
  books: [0xd99072, 0x5f8990, 0xbca580, 0x506e69, 0x976d5c, 0xc1bbb0].map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.92 })),
};

function builder(group) {
  const batches = new Map(), colliders = [], dummy = new THREE.Object3D();
  function item(geometry, material, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const byMaterial = batches.get(geometry);
    if (!byMaterial.has(material)) byMaterial.set(material, []);
    dummy.position.set(x, y, z);
    dummy.rotation.set(rx, ry, rz);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    byMaterial.get(material).push(dummy.matrix.clone());
  }
  function box(material, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) { item(BOX, material, x, y, z, w, h, d, rx, ry, rz); }
  function cylinder(material, x, y, z, diameter, height) { item(CYLINDER, material, x, y, z, diameter, height, diameter); }
  function sphere(material, x, y, z, sx, sy, sz, rz = 0) { item(SPHERE, material, x, y, z, sx, sy, sz, 0, 0, rz); }
  function solid(x, z, w, d, height, kind = 'landmark') { colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, kind, cameraMaxY: height, flightMaxY: height }); }
  function wall(x, z, w, d) {
    box(materials.stone, x, 2.8, z, w, 5.6, d);
    solid(x, z, w, d, 5.6);
  }
  function finish() {
    for (const [geometry, byMaterial] of batches) for (const [material, transforms] of byMaterial) {
      const mesh = new THREE.InstancedMesh(geometry, material, transforms.length);
      transforms.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = !material.transparent && material !== materials.lamp && material !== materials.screen;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return colliders;
  }
  return { box, cylinder, sphere, solid, wall, finish };
}

function sign(text, width, height, x, y, z, background = '#283b40', color = '#ecf2eb', fontSize = 86) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 160;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('图书馆标牌无法创建：Canvas 2D 不可用');
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.font = `600 ${fontSize}px sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = color;
  context.fillText(text, canvas.width / 2, canvas.height / 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: texture }));
  mesh.position.set(x, y, z);
  mesh.scale.set(width, height, 1);
  mesh.name = `library ${text.toLowerCase()} sign`;
  return mesh;
}

function display() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 410;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('图书馆显示屏无法创建：Canvas 2D 不可用');
  context.fillStyle = '#203c43';
  context.fillRect(0, 0, 1024, 410);
  context.fillStyle = '#a3e0d0';
  context.fillRect(42, 37, 125, 8);
  context.font = '600 26px sans-serif';
  context.fillText('LUMEN LIBRARY  /  DISCOVER', 42, 82);
  context.font = '600 57px sans-serif';
  context.fillStyle = '#f0f4e9';
  context.fillText('Ideas for your city', 42, 161);
  context.font = '26px sans-serif';
  context.fillStyle = '#bfd7ce';
  context.fillText('BOOKS  ·  DIGITAL MEDIA  ·  COMMUNITY', 43, 205);
  context.fillStyle = '#6d9f98';
  context.fillRect(42, 240, 570, 2);
  context.font = '24px sans-serif';
  context.fillStyle = '#e0e8dc';
  context.fillText('READ', 42, 280);
  context.fillText('LEARN', 245, 280);
  context.fillText('CREATE', 455, 280);
  context.fillStyle = '#4b7776';
  context.fillRect(680, 45, 295, 320);
  context.fillStyle = '#79b5aa';
  for (let i = 0; i < 4; i += 1) context.fillRect(716 + i * 48, 150 - i * 20, 28, 150 + i * 20);
  context.fillStyle = '#d7ece1';
  context.font = '23px sans-serif';
  context.fillText('THE FUTURE', 716, 331);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: texture }));
  mesh.position.set(0, 3.0, -10.275);
  mesh.scale.set(5.1, 2.03, 1);
  mesh.name = 'library digital display';
  return mesh;
}

function shell(b) {
  const { box, wall, solid } = b;
  box(materials.floor, 0, 0.0125, -0.55, 22.5, 0.025, 20.5);
  for (let x = -9; x <= 9; x += 3) box(materials.floorLine, x, 0.028, -0.55, 0.022, 0.008, 20.4);
  for (let z = -9; z <= 9; z += 3) box(materials.floorLine, 0, 0.029, z, 22.4, 0.008, 0.022);
  box(materials.rug, 0, 0.032, -0.5, 2.2, 0.012, 15.1);
  wall(-11.05, -0.65, 0.4, 20.4);
  wall(11.05, -0.65, 0.4, 20.4);
  wall(0, -10.65, 22.5, 0.4);

  // Two glazed bays leave the centre entrance open at street level.
  for (const side of [-1, 1]) {
    const center = side * 6.37;
    box(materials.glass, center, 2.52, 9.35, 9.15, 4.78, 0.06);
    box(materials.frame, center, 0.18, 9.35, 9.15, 0.30, 0.2);
    box(materials.frame, center, 4.92, 9.35, 9.15, 0.18, 0.20);
    solid(center, 9.35, 9.15, 0.22, 5.01);
    for (const offset of [-4.55, -2.28, 0, 2.28, 4.55]) box(materials.frame, center + offset, 2.52, 9.35, 0.13, 4.8, 0.18);
  }
  for (const x of [-1.76, 1.76]) box(materials.trim, x, 2.53, 9.37, 0.15, 4.9, 0.22);
  box(materials.lamp, 0, 4.63, 9.48, 3.12, 0.09, 0.07);

  // Set-back glazed clerestory and a thin roof form a raised, light-filled hall.
  for (const x of [-10.25, 10.25]) {
    box(materials.glass, x, 7.1, -0.9, 0.08, 2.7, 18.4);
    for (let z = -9; z <= 7.5; z += 2.75) box(materials.frame, x, 7.1, z, 0.13, 2.72, 0.12);
    box(materials.frame, x, 5.72, -0.9, 0.15, 0.13, 18.5);
    box(materials.frame, x, 8.48, -0.9, 0.15, 0.13, 18.5);
  }
  box(materials.glass, 0, 7.1, -10.1, 20.5, 2.7, 0.08);
  for (let x = -10; x <= 10; x += 2.5) box(materials.frame, x, 7.1, -10.1, 0.12, 2.72, 0.13);
  box(materials.frame, 0, 5.72, -10.1, 20.5, 0.13, 0.15);
  box(materials.frame, 0, 8.48, -10.1, 20.5, 0.13, 0.15);
  box(materials.glass, 0, 7.1, 8.3, 20.5, 2.7, 0.08);
  for (let x = -10; x <= 10; x += 2.5) box(materials.frame, x, 7.1, 8.3, 0.12, 2.72, 0.13);
  box(materials.frame, 0, 8.53, -0.9, 21, 0.24, 19.4);
  box(materials.pale, 0, 8.72, -0.9, 21.8, 0.14, 20.0);
  for (let x = -9; x <= 9; x += 3) box(materials.wood, x, 8.46, -0.9, 0.11, 0.14, 18.8);
  box(materials.pale, 0, 5.52, 8.3, 22.6, 0.34, 5.2);
  box(materials.frame, 0, 5.30, 8.75, 22.6, 0.10, 4.3);
  box(materials.trim, 0, 5.39, 10.91, 22.6, 0.14, 0.12);
  for (const x of [-10.65, 10.65]) {
    box(materials.frame, x, 2.7, 10.55, 0.22, 5.4, 0.22);
    solid(x, 10.55, 0.22, 0.22, 5.4);
  }

  // Rhythm on the exterior makes the glazing and wall panels readable from the street.
  for (const side of [-1, 1]) {
    for (let z = -8.8; z <= 7.8; z += 3.3) {
      box(materials.frame, side * 11.27, 3.0, z, 0.05, 2.6, 2.55);
      box(materials.trim, side * 11.31, 3.0, z, 0.04, 2.42, 2.38);
      box(materials.frame, side * 11.34, 3.0, z, 0.05, 2.45, 0.06);
    }
    for (let z = -9.4; z <= 8.2; z += 2.2) box(materials.wood, side * 11.32, 3.4, z, 0.09, 4.4, 0.12);
    box(materials.frame, side * 11.31, 0.18, -0.7, 0.16, 0.35, 20.2);
  }
  for (let x = -9.6; x <= 9.6; x += 2.4) box(materials.wood, x, 2.8, -10.88, 0.1, 5.3, 0.08);
}

function bookshelf(b, x, z, index) {
  const { box, solid } = b;
  box(materials.wood, x, 1.30, z, 4.1, 2.5, 0.8);
  box(materials.woodDark, x, 1.3, z + 0.42, 4.2, 2.55, 0.08);
  for (let row = 0; row < 4; row += 1) {
    const y = 0.28 + row * 0.55;
    box(materials.pale, x, y, z + 0.465, 3.85, 0.46, 0.035);
    for (let book = 0; book < 18; book += 1) {
      const height = 0.30 + ((book + row + index) % 3) * 0.055;
      box(materials.books[(book * 5 + row * 3 + index) % materials.books.length], x - 1.78 + book * 0.20, y - 0.23 + height / 2, z + 0.495, 0.15, height, 0.04);
    }
  }
  solid(x, z, 4.2, 0.9, 3.1);
}

function table(b, x, z) {
  const { box, cylinder, solid } = b;
  box(materials.wood, x, 0.77, z, 2.8, 0.12, 1.35);
  for (const dx of [-1.05, 1.05]) for (const dz of [-0.42, 0.42]) box(materials.frame, x + dx, 0.36, z + dz, 0.075, 0.72, 0.075);
  cylinder(materials.frame, x + 0.78, 0.9, z, 0.2, 0.12);
  cylinder(materials.lamp, x + 0.78, 1.12, z, 0.11, 0.35);
  box(materials.pale, x - 0.42, 0.85, z, 0.6, 0.045, 0.42);
  box(materials.woodDark, x - 0.42, 0.875, z, 0.025, 0.008, 0.42);
  solid(x, z, 2.8, 1.35, 1.3);
}

function seat(b, x, z, direction) {
  const { box, solid } = b;
  box(materials.upholstery, x, 0.48, z, 0.68, 0.12, 0.67);
  box(materials.frame, x, 0.83, z + direction * 0.3, 0.68, 0.65, 0.08);
  for (const dx of [-0.25, 0.25]) for (const dz of [-0.25, 0.25]) box(materials.frame, x + dx, 0.23, z + dz, 0.055, 0.46, 0.055);
  solid(x, z, 0.7, 0.68, 1.16);
}

function planter(b, x, z) {
  const { cylinder, sphere, solid } = b;
  cylinder(materials.pale, x, 0.32, z, 0.72, 0.64);
  cylinder(materials.woodDark, x, 0.65, z, 0.63, 0.05);
  cylinder(materials.woodDark, x, 1.08, z, 0.075, 0.9);
  sphere(materials.foliage, x - 0.22, 1.33, z + 0.08, 0.27, 0.43, 0.18, -0.5);
  sphere(materials.foliageLight, x + 0.22, 1.40, z - 0.08, 0.23, 0.42, 0.18, 0.5);
  sphere(materials.foliage, x - 0.12, 1.65, z - 0.14, 0.20, 0.34, 0.17, -0.25);
  sphere(materials.foliageLight, x + 0.09, 1.75, z + 0.12, 0.19, 0.33, 0.16, 0.2);
  solid(x, z, 0.75, 0.75, 2.1);
}

function interior(b) {
  const { box, cylinder, solid } = b;
  const shelves = [[-8, -6.8], [-8, -2.8], [-8, 1.2], [8, -6.8], [8, -2.8]];
  shelves.forEach(([x, z], i) => bookshelf(b, x, z, i));
  for (const x of [-4.5, 4.5]) {
    table(b, x, -4.9);
    seat(b, x - 0.65, -6.0, -1);
    seat(b, x + 0.65, -3.8, 1);
  }
  box(materials.wood, 6.15, 0.52, 4.95, 6.25, 1.04, 1.25);
  box(materials.pale, 6.15, 1.08, 4.95, 6.45, 0.13, 1.4);
  solid(6.15, 4.95, 6.45, 1.4, 1.76);
  for (const x of [4.65, 7.65]) {
    box(materials.frame, x, 1.48, 4.77, 0.8, 0.55, 0.08);
    box(materials.screen, x, 1.48, 4.72, 0.69, 0.43, 0.025);
    box(materials.frame, x, 1.17, 4.77, 0.08, 0.16, 0.08);
  }
  box(materials.wood, -7.65, 0.28, 5.7, 5.8, 0.5, 0.85);
  box(materials.upholstery, -7.65, 0.55, 5.7, 5.8, 0.12, 0.85);
  solid(-7.65, 5.7, 5.8, 0.85, 0.61);
  // Self-service return station is beside the entry, clear of the reading aisle.
  box(materials.frame, -4.3, 0.64, 7.55, 1.1, 1.28, 0.82);
  box(materials.pale, -4.3, 1.32, 7.55, 1.14, 0.08, 0.86);
  box(materials.frame, -4.3, 1.52, 7.55, 0.78, 0.34, 0.18);
  box(materials.screen, -4.3, 1.52, 7.66, 0.68, 0.24, 0.025);
  box(materials.trim, -4.65, 1.37, 7.77, 0.18, 0.025, 0.18);
  box(materials.trim, -4.3, 0.98, 7.97, 0.75, 0.12, 0.025);
  box(materials.woodDark, -4.3, 0.99, 7.99, 0.55, 0.04, 0.02);
  box(materials.trim, -4.3, 0.075, 7.55, 1.14, 0.15, 0.86);
  box(materials.frame, -4.3, 0.92, 7.995, 0.66, 0.022, 0.02);
  box(materials.pale, -4.63, 1.39, 7.78, 0.13, 0.012, 0.13);
  box(materials.screen, -4.63, 1.399, 7.78, 0.08, 0.006, 0.08);
  for (const x of [-4.66, -3.94]) box(materials.trim, x, 1.28, 7.991, 0.025, 0.055, 0.016);
  for (const y of [0.21, 0.27, 0.33, 0.39]) box(materials.trim, -4.3, y, 7.973, 0.68, 0.012, 0.018);
  for (const x of [-4.45, -4.3, -4.15]) for (const y of [0.65, 0.76, 0.87]) box(materials.pale, x, y, 7.975, 0.07, 0.06, 0.025);
  solid(-4.3, 7.55, 1.14, 0.9, 1.82);
  for (const x of [-6.8, 6.8]) for (const z of [-8.2, 0, 7.0]) {
    box(materials.frame, x, 8.29, z, 2.25, 0.09, 0.34);
    box(materials.lamp, x, 8.22, z, 2.0, 0.05, 0.20);
  }
  box(materials.frame, 0, 3.0, -10.39, 5.6, 2.4, 0.12);
  box(materials.screen, 0, 3.0, -10.31, 5.3, 2.12, 0.04);
  box(materials.pale, 0, 0.65, -9.55, 5.4, 1.3, 1.4);
  box(materials.wood, 0, 1.33, -9.55, 5.55, 0.1, 1.5);
  solid(0, -9.55, 5.55, 1.5, 1.74);
  for (let i = 0; i < 10; i += 1) box(materials.books[(i + 2) % materials.books.length], -2.2 + i * 0.48, 1.55, -9.6, 0.29, 0.37, 0.30);
  for (const x of [-9.7, 9.7]) {
    cylinder(materials.frame, x, 0.26, 7.8, 0.7, 0.5);
    cylinder(materials.wood, x, 0.75, 7.8, 0.5, 0.65);
    solid(x, 7.8, 0.75, 0.75, 1.08);
  }
  for (const x of [-2.8, 2.8]) planter(b, x, 6.5);
}

function rooftop(b) {
  const { box, cylinder } = b;
  for (const x of [-8, -4, 0, 4, 8]) box(materials.floorLine, x, 8.795, -0.9, 0.025, 0.01, 19.4);
  for (const z of [-8, -4, 0, 4, 8]) box(materials.floorLine, 0, 8.797, z, 21.3, 0.01, 0.025);
  const tilt = 0.12;
  for (const x of [-5, 0, 5]) for (const z of [-0.6, 3.3]) {
    const y = 8.98;
    box(materials.frame, x, y, z, 2.6, 0.1, 1.9, tilt);
    box(materials.solar, x, y + 0.06 * Math.cos(tilt), z + 0.06 * Math.sin(tilt), 2.45, 0.03, 1.76, tilt);
    for (const dx of [-0.6, 0, 0.6]) box(materials.trim, x + dx, y + 0.082 * Math.cos(tilt), z + 0.082 * Math.sin(tilt), 0.018, 0.012, 1.73, tilt);
    for (const dz of [-0.44, 0.44]) box(materials.trim, x, y + 0.082 * Math.cos(tilt) - dz * Math.sin(tilt), z + 0.082 * Math.sin(tilt) + dz * Math.cos(tilt), 2.42, 0.012, 0.018, tilt);
  }
  for (const [x, width] of [[-6, 2.3], [5.5, 2.0]]) {
    box(materials.frame, x, 8.84, -7.4, width + 0.3, 0.1, 2.1);
    box(materials.trim, x, 9.24, -7.4, width, 0.78, 1.8);
    box(materials.frame, x, 9.66, -7.4, width + 0.08, 0.08, 1.88);
    cylinder(materials.trim, x, 9.72, -7.4, 1.15, 0.04);
    for (const offset of [-0.36, 0, 0.36]) box(materials.frame, x + offset, 9.75, -7.4, 0.045, 0.02, 1.0);
  }
  box(materials.trim, 0, 8.87, -7.4, 8.5, 0.12, 0.18);
}

export function libraryLayeredArea(x, z) {
  return Math.abs(x) <= 11.3 + PLAYER_RADIUS && z >= -10.9 - PLAYER_RADIUS && z <= 10.97 + PLAYER_RADIUS;
}

export function libraryWalkSurface(x, z, feet) {
  const mainRoof = Math.abs(x) <= 10.9 + PLAYER_RADIUS && z >= -10.9 - PLAYER_RADIUS && z <= 9.1 + PLAYER_RADIUS && feet + 0.2 >= 8.79;
  const canopy = Math.abs(x) <= 11.3 + PLAYER_RADIUS && z >= 5.7 - PLAYER_RADIUS && z <= 10.97 + PLAYER_RADIUS && feet + 0.2 >= 5.69;
  return mainRoof || canopy ? null : 0;
}

export function createLibraryLandmark() {
  const group = new THREE.Group();
  group.name = 'Lumen public library';
  const b = builder(group);
  shell(b);
  rooftop(b);
  interior(b);
  group.add(sign('LUMEN  /  PUBLIC LIBRARY', 9.8, 0.67, 0, 5.53, 10.98, '#283b40', '#ecf2eb', 62));
  group.add(sign('READ  ·  LEARN  ·  CREATE', 7.8, 0.48, 0, 4.72, -10.26, '#334b4b', '#d7f1e6', 73));
  for (const [text, x, z] of [['CITY & DESIGN', -8, 1.2], ['LITERATURE', -8, -2.8], ['SCIENCE', -8, -6.8], ['ART & MEDIA', 8, -2.8], ['HISTORY', 8, -6.8]]) {
    group.add(sign(text, 3.5, 0.35, x, 2.82, z + 0.5, '#344b4a', '#e8f0e3', 80));
  }
  group.add(sign('RETURN / BORROW', 0.9, 0.16, -4.3, 1.74, 7.66, '#283b40', '#ecf2eb', 78));
  group.add(display());
  const light = new THREE.PointLight(0xffe4bc, 160, 28, 2);
  light.position.set(0, 5.6, -0.4);
  light.name = 'library interior light';
  group.add(light);
  const layer = (x, z, w, d, minY, maxY) => ({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
    minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind: 'building' });
  const layerColliders = [
    layer(-10.25, -0.9, 0.13, 18.4, 5.75, 8.45), layer(10.25, -0.9, 0.13, 18.4, 5.75, 8.45),
    layer(0, -10.1, 20.5, 0.13, 5.75, 8.45), layer(0, 8.3, 20.5, 0.13, 5.75, 8.45),
    layer(0, -0.9, 21.8, 20, 8.41, 8.79), layer(0, 8.3, 22.6, 5.2, 5.25, 5.69),
  ];
  return {
    group, colliders: b.finish(), layerColliders, width: 23, depth: 23, height: 10,
    entrances: [{ axis: 'z', side: 1, offset: 9.35, width: 3.5 }],
    shelters: [{ x: 0, y: 8.72, z: -0.9, w: 21.8, h: 0.14, d: 20 }, { x: 0, y: 5.52, z: 8.3, w: 22.6, h: 0.34, d: 5.2 }],
    routes: [
      { points: [{ x: -0.75, z: 13.8 }, { x: -0.75, z: 3 }, { x: -8, z: 3 }, { x: -8, z: 2.35 }], capacity: 1, pauseEnd: 10 },
      { points: [{ x: 0.75, z: 13.8 }, { x: 0.75, z: 7.6 }, { x: 4.5, z: 7.6 }, { x: 4.5, z: 6.4 }], capacity: 1, pauseEnd: 8 },
    ],
  };
}
