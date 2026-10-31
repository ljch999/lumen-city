import * as THREE from 'three';
import { createTree, createBench, createKiosk, createStreetLamp } from './street.js';
import { PLAYER_RADIUS } from './navigation.js';

export const MARKET_OFFICE = { x: 41, z: -40.5, width: 28, depth: 27, ceiling: 5.85 };

export function marketOfficeLayeredArea(x, z) {
  return Math.abs(x - MARKET_OFFICE.x) <= MARKET_OFFICE.width / 2 + PLAYER_RADIUS &&
    Math.abs(z - MARKET_OFFICE.z) <= MARKET_OFFICE.depth / 2 + PLAYER_RADIUS;
}

export function marketOfficeWalkSurface(x, z, feet) {
  return feet + 0.2 >= MARKET_OFFICE.ceiling ? null : 0;
}

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 24);
const SPHERE = new THREE.SphereGeometry(0.5, 16, 12);
const RING = new THREE.TorusGeometry(1, 0.045, 8, 48);

const materials = {
  paving: new THREE.MeshStandardMaterial({ color: 0x9daaa6, roughness: 0.95 }),
  street: new THREE.MeshStandardMaterial({ color: 0x637676, roughness: 0.94 }),
  edge: new THREE.MeshStandardMaterial({ color: 0xc0ccc3, roughness: 0.85 }),
  stone: new THREE.MeshStandardMaterial({ color: 0xb7bdb5, roughness: 0.84 }),
  concrete: new THREE.MeshStandardMaterial({ color: 0xd3d4c9, roughness: 0.86 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x263d44, metalness: 0.28, roughness: 0.58 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x9aada9, metalness: 0.68, roughness: 0.36 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x5a828b, metalness: 0.34, roughness: 0.27 }),
  glassLight: new THREE.MeshStandardMaterial({ color: 0x76a2a6, metalness: 0.24, roughness: 0.28 }),
  clearGlass: new THREE.MeshStandardMaterial({ color: 0x88b7b7, metalness: 0.1, roughness: 0.22, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }),
  warmGlass: new THREE.MeshStandardMaterial({ color: 0xb99e7d, emissive: 0x70563c, emissiveIntensity: 0.45, roughness: 0.38, metalness: 0.12 }),
  brick: new THREE.MeshStandardMaterial({ color: 0x9a7663, roughness: 0.92 }),
  timber: new THREE.MeshStandardMaterial({ color: 0x987257, roughness: 0.82 }),
  canopy: new THREE.MeshStandardMaterial({ color: 0x53867d, roughness: 0.72 }),
  planter: new THREE.MeshStandardMaterial({ color: 0x586c65, roughness: 0.94 }),
  green: new THREE.MeshStandardMaterial({ color: 0x5c835f, roughness: 1 }),
  greenLight: new THREE.MeshStandardMaterial({ color: 0x7c9e73, roughness: 1 }),
  water: new THREE.MeshStandardMaterial({ color: 0x397f88, metalness: 0.32, roughness: 0.23 }),
  light: new THREE.MeshBasicMaterial({ color: 0xc7fbef }),
  amber: new THREE.MeshBasicMaterial({ color: 0xffd99b }),
  red: new THREE.MeshStandardMaterial({ color: 0xb16f58, roughness: 0.75 }),
  wheel: new THREE.MeshStandardMaterial({ color: 0x293338, roughness: 0.85 }),
  galleryFloor: new THREE.MeshStandardMaterial({ color: 0xadafa5, roughness: 0.92 }),
  galleryJoint: new THREE.MeshStandardMaterial({ color: 0x7f8983, roughness: 1 }),
  galleryMat: new THREE.MeshStandardMaterial({ color: 0x657572, roughness: 1 }),
  galleryCase: new THREE.MeshStandardMaterial({ color: 0xb8d7d0, roughness: 0.13, metalness: 0.1, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }),
  artworkBlue: new THREE.MeshStandardMaterial({ color: 0x407c88, emissive: 0x102f38, emissiveIntensity: 0.3, roughness: 0.5 }),
  marketYellow: new THREE.MeshStandardMaterial({ color: 0xdfad51, roughness: 0.83 }),
  marketCream: new THREE.MeshStandardMaterial({ color: 0xeee4d0, roughness: 0.88 }),
  marketRose: new THREE.MeshStandardMaterial({ color: 0xd68079, roughness: 0.9 }),
  marketBread: new THREE.MeshStandardMaterial({ color: 0xc68b48, roughness: 0.94 }),
};

const GLYPHS = {
  A:[14,17,17,31,17,17,17], B:[30,17,17,30,17,17,30], C:[14,17,16,16,16,17,14],
  D:[30,17,17,17,17,17,30], E:[31,16,16,30,16,16,31], F:[31,16,16,30,16,16,16],
  G:[14,17,16,23,17,17,15], H:[17,17,17,31,17,17,17], I:[31,4,4,4,4,4,31],
  K:[17,18,20,24,20,18,17], L:[16,16,16,16,16,16,31], M:[17,27,21,21,17,17,17],
  N:[17,25,21,19,17,17,17], O:[14,17,17,17,17,17,14], P:[30,17,17,30,16,16,16],
  R:[30,17,17,30,20,18,17], S:[15,16,16,14,1,1,30], T:[31,4,4,4,4,4,4],
  U:[17,17,17,17,17,17,14], V:[17,17,17,17,17,10,4], Y:[17,17,10,4,4,4,4],
};

function pavingTexture() {
  const side = 128, pixels = new Uint8Array(side * side * 4);
  let value = 4187;
  for (let y = 0; y < side; y += 1) for (let x = 0; x < side; x += 1) {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    const seam = y % 32 === 0 || (x + (Math.floor(y / 32) % 2) * 32) % 64 === 0;
    const shade = seam ? 188 : 222 + value % 26;
    const index = (y * side + x) * 4;
    pixels[index] = pixels[index + 1] = pixels[index + 2] = shade;
    pixels[index + 3] = 255;
  }
  const texture = new THREE.DataTexture(pixels, side, side, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(18, 18);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function builder(group) {
  const batches = new Map(), colliders = [], dummy = new THREE.Object3D();
  function item(geometry, material, name, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
    let byMaterial = batches.get(geometry);
    if (!byMaterial) { byMaterial = new Map(); batches.set(geometry, byMaterial); }
    if (!byMaterial.has(material)) byMaterial.set(material, { name, matrices: [] });
    dummy.position.set(x, y, z);
    dummy.rotation.set(rx, ry, rz);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    byMaterial.get(material).matrices.push(dummy.matrix.clone());
  }
  const box = (material, name, x, y, z, w, h, d, ry = 0) => item(BOX, material, name, x, y, z, w, h, d, 0, ry);
  const cylinder = (material, name, x, y, z, diameter, h, rx = 0, rz = 0) => item(CYLINDER, material, name, x, y, z, diameter, h, diameter, rx, 0, rz);
  const sphere = (material, name, x, y, z, sx, sy, sz) => item(SPHERE, material, name, x, y, z, sx, sy, sz);
  const ring = (material, name, x, y, z, scale, rx = Math.PI / 2) => item(RING, material, name, x, y, z, scale, scale, scale, rx);
  const solid = (x, z, w, d, kind = 'landmark', cameraMaxY) => colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, kind, ...(cameraMaxY === undefined ? {} : { cameraMaxY }) });
  function finish() {
    for (const [geometry, byMaterial] of batches) for (const [material, batch] of byMaterial) {
      const mesh = new THREE.InstancedMesh(geometry, material, batch.matrices.length);
      mesh.name = batch.name;
      batch.matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = !material.transparent && material !== materials.light && material !== materials.amber;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return colliders;
  }
  return { group, box, cylinder, sphere, ring, solid, finish };
}

function ribbon(group, points, width, material, y, offset = 0) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  const segments = 120, vertices = [], uv = [], indices = [];
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments, point = curve.getPointAt(t), tangent = curve.getTangentAt(t);
    const nx = -tangent.z, nz = tangent.x;
    for (const side of [-1, 1]) {
      const distance = offset + side * width / 2;
      vertices.push(point.x + nx * distance, y, point.z + nz * distance);
      uv.push(i / segments, (side + 1) / 2);
    }
    if (i < segments) {
      const n = i * 2;
      indices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'curving pedestrian street';
  mesh.receiveShadow = true;
  group.add(mesh);
}

function lettering(b, text, x, y, z, size, facing = 1, material = materials.light) {
  const start = x - facing * text.length * 3 * size;
  for (let i = 0; i < text.length; i += 1) {
    const rows = GLYPHS[text[i]];
    if (!rows) continue;
    for (let row = 0; row < 7; row += 1) for (let col = 0; col < 5; col += 1) {
      if (rows[row] & (1 << (4 - col))) b.box(material, 'illuminated lettering', start + facing * (i * 6 + col) * size, y + (3 - row) * size, z, size * 0.82, size * 0.82, 0.035);
    }
  }
}

function windowGrid(b, x, z, width, floorCount, firstY, floorHeight, face, material = materials.glass) {
  const columns = Math.max(2, Math.floor(width / 3.2)), gap = width / columns;
  for (let floor = 0; floor < floorCount; floor += 1) {
    const y = firstY + floor * floorHeight;
    for (let col = 0; col < columns; col += 1) {
      const wx = x - width / 2 + gap * (col + 0.5);
      const glass = (floor + col) % 7 === 0 ? materials.warmGlass : material;
      b.box(glass, 'individual windows', wx, y, z, gap - 0.16, floorHeight - 0.25, 0.08);
    }
    b.box(materials.metal, 'window sill', x, y - floorHeight / 2 + 0.11, z + face * 0.06, width + 0.1, 0.13, 0.18);
  }
}

function sideWindowGrid(b, x, z, depth, floorCount, firstY, floorHeight, face, material = materials.glass) {
  const columns = Math.max(2, Math.floor(depth / 3.2)), gap = depth / columns;
  for (let floor = 0; floor < floorCount; floor += 1) {
    const y = firstY + floor * floorHeight;
    for (let col = 0; col < columns; col += 1) {
      const wz = z - depth / 2 + gap * (col + 0.5);
      b.box((floor + col) % 7 === 0 ? materials.warmGlass : material, 'side windows', x, y, wz, 0.08, floorHeight - 0.25, gap - 0.16);
    }
    b.box(materials.metal, 'side window sill', x + face * 0.06, y - floorHeight / 2 + 0.11, z, 0.18, 0.13, depth + 0.1);
  }
}

function galleryExhibit(b, x, z, index, side) {
  b.box(materials.dark, 'exhibit case base', x, 1.49, z, 2.35, 0.14, 1.85);
  for (const dx of [-1.1, 1.1]) for (const dz of [-0.85, 0.85]) {
    b.box(materials.metal, 'exhibit case upright', x + dx, 2.06, z + dz, 0.045, 1.0, 0.045);
  }
  for (const dx of [-1.1, 1.1]) b.box(materials.galleryCase, 'exhibit case glass', x + dx, 2.06, z, 0.025, 1.0, 1.7);
  for (const dz of [-0.85, 0.85]) b.box(materials.galleryCase, 'exhibit case glass', x, 2.06, z + dz, 2.2, 1.0, 0.025);
  b.box(materials.galleryCase, 'exhibit case top', x, 2.57, z, 2.2, 0.025, 1.7);
  b.box(materials.concrete, 'exhibit caption', x - side * 1.16, 1.46, z, 0.035, 0.11, 0.55);
  if (index === 0) {
    b.box(materials.stone, 'architectural model base', x, 1.62, z, 1.7, 0.12, 1.25);
    for (const [dx, dz, h] of [[-0.55,-0.3,0.38],[-0.05,-0.3,0.65],[0.45,-0.3,0.46],[-0.3,0.3,0.28],[0.35,0.3,0.38]]) {
      b.box(materials.artworkBlue, 'architectural miniature', x + dx, 1.69 + h / 2, z + dz, 0.32, h, 0.35);
      b.box(materials.metal, 'miniature roof', x + dx, 1.69 + h, z + dz, 0.33, 0.035, 0.36);
    }
  } else if (index === 1) {
    b.cylinder(materials.stone, 'sculpture plinth', x, 1.67, z, 0.55, 0.25);
    b.cylinder(materials.metal, 'sculpture support', x, 1.82, z, 0.12, 0.12);
    b.sphere(materials.artworkBlue, 'sculpture core', x, 2.06, z, 0.42, 0.42, 0.42);
    b.ring(materials.metal, 'sculpture orbit', x, 2.06, z, 0.6, 0);
    b.ring(materials.amber, 'sculpture accent', x, 2.06, z, 0.42, Math.PI / 3);
  } else {
    b.box(materials.stone, 'art object pedestal', x, 1.66, z, 0.65, 0.22, 0.65);
    b.sphere(materials.red, 'organic art form', x - 0.2, 2.02, z, 0.55, 0.78, 0.55);
    b.sphere(materials.galleryFloor, 'organic art form', x + 0.28, 1.91, z, 0.45, 0.52, 0.45);
    b.box(materials.amber, 'art object accent', x + 0.06, 2.03, z + 0.28, 0.06, 0.58, 0.04);
  }
}

function galleryFurnishings(b, x, z) {
  b.box(materials.galleryFloor, 'gallery floor', x, 0.01, z, 28, 0.02, 27);
  for (let dx = -12; dx <= 12; dx += 3) b.box(materials.galleryJoint, 'gallery floor joints', x + dx, 0.022, z, 0.025, 0.003, 26.4);
  for (let dz = -12; dz <= 12; dz += 3) b.box(materials.galleryJoint, 'gallery floor joints', x, 0.024, z + dz, 27.4, 0.003, 0.025);
  for (const side of [-1, 1]) {
    const displayX = x + side * 7;
    b.box(materials.galleryMat, 'display floor mat', displayX, 0.026, -43, 4.5, 0.004, 8.4);
    for (let exhibit = 0; exhibit < 3; exhibit += 1) galleryExhibit(b, displayX, -45.2 + exhibit * 2.2, (exhibit + (side > 0 ? 1 : 0)) % 3, side);
    const benchX = x + side * 11;
    b.box(materials.timber, 'gallery bench seat', benchX, 0.49, -32, 2.4, 0.14, 0.85);
    for (const dx of [-0.9, 0.9]) b.box(materials.metal, 'gallery bench legs', benchX + dx, 0.25, -32, 0.09, 0.5, 0.7);
    b.box(materials.concrete, 'gallery bench back', benchX, 0.9, -32.37, 2.4, 0.75, 0.12);
    b.solid(benchX, -32, 2.4, 0.85);
    const plantX = x + side * 11;
    b.cylinder(materials.planter, 'gallery planter', plantX, 0.35, -49, 1.3, 0.7);
    b.cylinder(materials.timber, 'gallery plant stem', plantX, 1.05, -49, 0.09, 0.8);
    for (const [dx, dy, dz] of [[0,0,0],[-0.35,-0.18,0],[0.35,-0.15,0],[0,-0.2,-0.32],[0,-0.2,0.32]]) {
      b.sphere(materials.green, 'gallery plant leaves', plantX + dx, 1.65 + dy, -49 + dz, 0.7, 0.8, 0.7);
    }
    b.solid(plantX, -49, 1.3, 1.3);
  }
  b.box(materials.dark, 'gallery information pedestal', -45.5, 0.52, -30.5, 1.2, 1.04, 0.55);
  b.box(materials.galleryFloor, 'gallery information sign', -45.5, 1.35, -30.5, 1.6, 0.68, 0.1);
  lettering(b, 'GALLERY', -45.5, 1.35, -30.42, 0.035, 1, materials.dark);
  b.solid(-45.5, -30.5, 1.6, 0.6);
}

function gallery(b) {
  const x = -41, z = -40.5;
  const interiorLight = new THREE.PointLight(0xffe1b5, 70, 28, 2);
  interiorLight.name = 'gallery interior light';
  interiorLight.position.set(x, 2.65, z);
  b.group.add(interiorLight);
  galleryFurnishings(b, x, z);
  b.box(materials.brick, 'gallery rear wall', x, 2.2, -54, 28, 4.4, 0.55);
  b.box(materials.brick, 'gallery side walls', -55, 2.2, z, 0.55, 4.4, 27);
  b.box(materials.brick, 'gallery side walls', -27, 2.2, z, 0.55, 4.4, 27);
  b.solid(x, -54, 28, 0.6);
  b.solid(-55, z, 0.6, 27);
  b.solid(-27, z, 0.6, 27);
  for (const side of [-1, 1]) {
    const center = x + side * 8.5;
    b.box(materials.dark, 'gallery storefront sill', center, 0.2, -27, 11, 0.4, 0.35);
    b.box(materials.dark, 'gallery storefront header', center, 4.1, -27, 11, 0.4, 0.35);
    for (const dx of [-5.4, 5.4]) b.box(materials.dark, 'gallery storefront posts', center + dx, 2.15, -27, 0.2, 3.9, 0.35);
    b.box(materials.clearGlass, 'gallery storefront glazing', center, 2.25, -26.78, 10.3, 3.55, 0.06);
    b.box(materials.metal, 'gallery storefront mullion', x + side * 7, 2.25, -26.72, 0.15, 3.6, 0.16);
    b.solid(center, -27, 11, 0.45);
    b.box(materials.concrete, 'gallery display plinth', x + side * 7, 0.65, -43, 3, 1.3, 7);
    b.box(materials.dark, 'gallery display plinth foot', x + side * 7, 0.12, -43, 3.05, 0.24, 7.05);
    b.box(materials.metal, 'gallery display countertop', x + side * 7, 1.34, -43, 3.2, 0.12, 7.2);
    b.solid(x + side * 7, -43, 3.2, 7.2);
  }
  for (const dx of [-7, 0, 7]) {
    b.box(materials.dark, 'gallery artwork frame', x + dx, 2.35, -53.65, 4.9, 2.8, 0.12);
    b.box(materials.concrete, 'gallery artwork canvas', x + dx, 2.35, -53.55, 4.5, 2.4, 0.08);
    b.box(dx === 0 ? materials.glassLight : materials.red, 'gallery artwork color', x + dx - 0.65, 2.35, -53.48, 1.8, 1.8, 0.04);
    b.box(materials.amber, 'gallery artwork accent', x + dx + 1.15, 2.35, -53.44, 0.12, 1.8, 0.05);
  }
  b.box(materials.concrete, 'gallery upper floors', x, 9, z, 28, 9.2, 27);
  for (const px of [-48, -34]) for (const pz of [-47, -36]) b.box(materials.amber, 'gallery ceiling lights', px, 4.36, pz, 4.5, 0.06, 0.22);
  b.box(materials.brick, 'gallery parapet', x, 13.75, z, 28.4, 0.4, 27.4);
  windowGrid(b, x, -26.94, 26, 3, 5.9, 2.65, 1, materials.glass);
  windowGrid(b, x, -54.06, 26, 3, 5.9, 2.65, -1, materials.glass);
  for (const side of [-1, 1]) sideWindowGrid(b, x + side * 14.06, z, 25, 3, 5.9, 2.65, side, materials.glass);
  b.box(materials.dark, 'gallery sign fascia', x, 4.14, -26.6, 17.5, 0.95, 0.18);
  lettering(b, 'LUMEN GALLERY', x, 4.15, -26.48, 0.12, 1, materials.amber);
  b.box(materials.canopy, 'gallery entrance canopy', x, 3.82, -24.9, 10.2, 0.18, 3.5);
  for (const sx of [-3.8, 3.8]) b.box(materials.metal, 'gallery canopy support', x + sx, 3.45, -25.2, 0.12, 0.5, 2.7);
  for (const sx of [-11, 11]) {
    b.box(materials.planter, 'gallery roof planter', x + sx, 14.2, -30, 3.6, 0.65, 1.4);
    for (const dx of [-1, 0, 1]) b.sphere(materials.green, 'roof plants', x + sx + dx, 14.85, -30, 1.2, 1.05, 1.1);
  }
}

function office(b) {
  const x = 41, z = -40.5;
  b.box(materials.galleryFloor, 'nova studio floor', x, 0.025, z, 27.4, 0.05, 26.4);
  for (const px of [29, 33, 37, 41, 45, 49, 53]) b.box(materials.galleryJoint, 'nova studio floor seams', px, 0.055, z, 0.022, 0.008, 26);
  for (const pz of [-51, -47, -43, -39, -35, -31]) b.box(materials.galleryJoint, 'nova studio floor seams', x, 0.055, pz, 27, 0.008, 0.022);
  b.box(materials.concrete, 'nova studio ceiling', x, 5.92, z, 27.6, 0.16, 26.6);
  for (const side of [-1, 1]) {
    b.box(materials.dark, 'nova studio side wall', x + side * 13.9, 3, z, 0.2, 6, 27);
    b.solid(x + side * 13.9, z, 0.2, 27, 'building', 6);
    const paneX = x + side * 8;
    b.box(materials.clearGlass, 'nova studio front window', paneX, 2.6, -26.88, 11.8, 4.6, 0.08);
    b.box(materials.dark, 'nova studio window sill', paneX, 0.28, -26.9, 12, 0.5, 0.2);
    b.box(materials.dark, 'nova studio window header', paneX, 5.05, -26.9, 12, 0.5, 0.2);
    b.solid(paneX, -26.9, 12, 0.2, 'building', 6);
    for (const dx of [-5.8, -2.9, 0, 2.9, 5.8]) b.box(materials.metal, 'nova studio window mullions', paneX + dx, 2.6, -26.78, 0.08, 4.55, 0.12);
    b.box(materials.clearGlass, 'nova studio open door', x + side * 2.1, 1.7, -27.4, 0.08, 3.4, 0.95);
    b.box(materials.metal, 'nova studio door frame', x + side * 2.08, 1.7, -27.0, 0.09, 3.4, 0.13);
  }
  b.box(materials.dark, 'nova studio rear wall', x, 3, -53.9, 28, 6, 0.2);
  b.solid(x, -53.9, 28, 0.2, 'building', 6);
  b.box(materials.dark, 'nova studio doorway header', x, 4.7, -26.9, 4, 2.6, 0.2);
  b.box(materials.concrete, 'technology offices upper mass', x, 16.5, z, 27, 21, 26);
  b.box(materials.metal, 'technology offices roof band', x, 27.25, z, 27.5, 0.5, 26.5);
  b.box(materials.dark, 'technology offices rooftop', x + 3, 29.1, z - 4, 17, 3.2, 15);
  b.box(materials.light, 'technology offices roof light', x + 3, 30.78, z - 4, 17.2, 0.08, 15.2);
  windowGrid(b, x, -27.40, 26, 7, 7.3, 2.85, 1, materials.glassLight);
  windowGrid(b, x, -53.60, 26, 7, 7.3, 2.85, -1, materials.glass);
  for (const side of [-1, 1]) sideWindowGrid(b, x + side * 13.56, z, 25, 7, 7.3, 2.85, side, materials.glass);
  b.box(materials.dark, 'office entry canopy', x, 4.5, -25.0, 13, 0.18, 3.7);
  b.box(materials.light, 'office entry canopy light', x, 4.36, -23.3, 10.8, 0.035, 0.08);
  b.box(materials.dark, 'office sign fascia', x, 5.4, -26.75, 17, 0.8, 0.12);
  lettering(b, 'NOVA LAB', x, 5.4, -26.66, 0.11);

  b.box(materials.timber, 'nova reception desk', 33.5, 0.58, -38, 5, 1.16, 1.4);
  b.box(materials.concrete, 'nova reception countertop', 33.5, 1.2, -38, 5.2, 0.08, 1.55);
  b.box(materials.glassLight, 'nova reception accent', 33.5, 0.42, -37.27, 4.3, 0.07, 0.02);
  b.box(materials.dark, 'nova reception monitor', 33.8, 1.53, -38, 0.9, 0.55, 0.12);
  b.box(materials.glassLight, 'nova reception display', 33.8, 1.53, -37.93, 0.75, 0.42, 0.015);
  b.solid(33.5, -38, 5.2, 1.55, 'landmark', 1.24);
  b.box(materials.canopy, 'nova entry runner', 41, 0.065, -31.7, 2.6, 0.012, 8.8);
  b.box(materials.glassLight, 'nova studio directory', 41, 2.7, -53.75, 6.8, 2.8, 0.04);
  b.box(materials.dark, 'nova studio directory band', 41, 3.55, -53.70, 6.3, 0.6, 0.04);
  lettering(b, 'NOVA LAB', 41, 3.55, -53.66, 0.07);
  for (const y of [1.8, 2.2, 2.6]) b.box(materials.light, 'nova studio directory lines', 41, y, -53.64, 5.3, 0.035, 0.02);

  for (const px of [32, 50]) {
    b.box(materials.timber, 'nova shared worktable', px, 0.79, -44, 5.8, 0.12, 2.3);
    for (const dx of [-2.4, 2.4]) for (const dz of [-0.8, 0.8]) b.box(materials.metal, 'nova worktable legs', px + dx, 0.38, -44 + dz, 0.11, 0.76, 0.11);
    b.solid(px, -44, 5.8, 2.3, 'landmark', 0.85);
    for (const dx of [-1.5, 1.5]) {
      b.box(materials.dark, 'nova workstation monitor', px + dx, 1.27, -44.25, 1.15, 0.68, 0.10);
      b.box(materials.glassLight, 'nova workstation display', px + dx, 1.27, -44.18, 1, 0.53, 0.018);
      b.box(materials.dark, 'nova keyboard', px + dx, 0.87, -43.52, 0.8, 0.035, 0.30);
      b.box(materials.dark, 'nova chair seat', px + dx, 0.48, -42.15, 0.72, 0.12, 0.72);
      b.box(materials.metal, 'nova chair stem', px + dx, 0.24, -42.15, 0.12, 0.48, 0.12);
      b.box(materials.dark, 'nova chair back', px + dx, 0.94, -41.82, 0.72, 0.82, 0.12);
      b.solid(px + dx, -42.15, 0.72, 0.72, 'landmark', 1.35);
    }
  }
  b.box(materials.timber, 'nova meeting table', 49.5, 0.77, -50, 7, 0.14, 2.4);
  b.solid(49.5, -50, 7, 2.4, 'landmark', 0.85);
  for (const px of [47, 49.5, 52]) for (const pz of [-51.9, -48.1]) {
    b.box(materials.dark, 'nova meeting chair', px, 0.48, pz, 0.75, 0.12, 0.75);
    b.box(materials.metal, 'nova meeting chair stem', px, 0.24, pz, 0.12, 0.48, 0.12);
    b.solid(px, pz, 0.75, 0.75, 'landmark', 0.65);
  }
  for (const px of [29, 53]) {
    b.cylinder(materials.planter, 'nova lobby planter', px, 0.34, -30, 0.7, 0.68);
    b.sphere(materials.green, 'nova lobby foliage', px, 1.1, -30, 1, 1.2, 1);
    b.solid(px, -30, 0.75, 0.75, 'landmark', 1.7);
  }
  for (const px of [31, 37, 45, 51]) for (const pz of [-49, -41, -33]) b.box(materials.amber, 'nova ceiling lights', px, 5.82, pz, 2.5, 0.035, 0.12);
  const light = new THREE.PointLight(0xffe5c8, 50, 30, 2);
  light.name = 'nova studio interior light'; light.position.set(x, 4.3, z); light.visible = false; b.group.add(light);
  return light;
}

function residence(b) {
  const x = 41.5, z = 40.5;
  b.box(materials.stone, 'residence podium', x, 2.2, z, 27, 4.4, 27);
  b.box(materials.brick, 'residence tower', x, 12.7, z + 1.0, 25, 17, 24);
  b.box(materials.concrete, 'residence setback', x + 1.5, 23.1, z + 3, 20, 3.8, 18);
  b.box(materials.dark, 'residence rooftop cornice', x + 1.5, 25.13, z + 3, 20.4, 0.25, 18.4);
  windowGrid(b, x, 29.44, 23, 6, 6, 2.62, -1, materials.glass);
  windowGrid(b, x, 53.56, 23, 6, 6, 2.62, 1, materials.glass);
  for (const side of [-1, 1]) sideWindowGrid(b, x + side * 12.56, z + 1, 22, 6, 6, 2.62, side, materials.glass);
  for (let floor = 0; floor < 6; floor += 1) {
    const y = 5.2 + floor * 2.62;
    for (const dx of [-7.8, 0, 7.8]) {
      b.box(materials.concrete, 'residence balcony deck', x + dx, y - 0.55, 28.75, 6.3, 0.2, 1.6);
      b.box(materials.clearGlass, 'residence balcony glass', x + dx, y + 0.05, 27.95, 6.2, 1.0, 0.08);
      b.box(materials.metal, 'residence balcony handrail', x + dx, y + 0.57, 27.9, 6.3, 0.08, 0.12);
    }
  }
  for (const side of [-1, 1]) {
    b.box(materials.clearGlass, 'residence shops', x + side * 8, 2.05, 26.95, 9.8, 3.6, 0.08);
    b.box(materials.metal, 'residence shop frame', x + side * 8, 3.9, 26.9, 10, 0.12, 0.14);
  }
  b.box(materials.dark, 'residence ground sign', x, 4.05, 26.85, 13, 0.75, 0.18);
  lettering(b, 'CANOPY HOUSE', x, 4.05, 26.72, 0.1, -1);
  for (const dx of [-7, -2, 3, 8]) {
    b.box(materials.planter, 'residence rooftop planter', x + dx, 21.8, 30, 3.5, 0.55, 1.6);
    b.sphere(materials.greenLight, 'residence roof shrubs', x + dx, 22.35, 30, 2.6, 1.1, 1.3);
  }
  b.solid(x, z, 27, 27, 'building');
}

function stallSign(group, x, z, side, title, subtitle, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('市集摊位招牌无法创建：缺少 Canvas 2D');
  ctx.fillStyle = color; ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#eee9d7'; ctx.fillRect(18, 18, 5, 92);
  ctx.font = 'bold 48px sans-serif'; ctx.fillText(title, 38, 66);
  ctx.font = '21px sans-serif'; ctx.fillText(subtitle, 40, 101);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.05), new THREE.MeshBasicMaterial({ map: texture }));
  sign.name = `market ${title.toLowerCase()} sign`;
  sign.position.set(x + side * 3.16, 2.75, z);
  sign.rotation.y = side * Math.PI / 2;
  group.add(sign);
}

function stallGoods(b, x, z, type) {
  if (type === 'produce') {
    for (const [i, material] of [materials.red, materials.marketYellow, materials.greenLight].entries()) {
      const px = x + (i - 1) * 1.55;
      b.box(materials.timber, 'produce crates', px, 1.52, z, 1.35, 0.18, 1.9);
      for (const dz of [-0.56, 0, 0.56]) for (const dx of [-0.35, 0.35]) {
        b.sphere(material, 'fresh produce', px + dx, 1.74, z + dz, 0.43, 0.38, 0.43);
      }
    }
  } else if (type === 'bakery') {
    for (const row of [-1, 1]) for (let i = -2; i <= 2; i += 1) {
      const px = x + i * 0.8, pz = z + row * 0.65;
      b.sphere(materials.marketBread, 'bakery loaves', px, 1.59, pz, 0.65, 0.32, 0.6);
      b.box(materials.marketCream, 'bread scoring', px, 1.75, pz, 0.38, 0.018, 0.035, 0.18);
    }
    b.box(materials.timber, 'bakery trays', x, 1.45, z, 4.8, 0.08, 1.8);
    b.box(materials.marketCream, 'bakery bags', x + 2.45, 1.69, z + 1.3, 0.43, 0.48, 0.3);
  } else if (type === 'flowers') {
    for (let i = -2; i <= 2; i += 1) {
      const px = x + i * 0.9, pz = z + (i % 2) * 0.45;
      b.cylinder(materials.planter, 'flower buckets', px, 1.71, pz, 0.55, 0.48);
      for (const [dx, dz] of [[-0.15, 0], [0.12, -0.12], [0.1, 0.14]]) {
        b.cylinder(materials.green, 'flower stems', px + dx, 2.09, pz + dz, 0.035, 0.5);
        b.sphere(i % 2 ? materials.marketRose : materials.marketCream, 'flower blossoms', px + dx, 2.36, pz + dz, 0.28, 0.24, 0.28);
      }
    }
    b.box(materials.marketCream, 'flower wrapping paper', x + 2.5, 1.6, z - 1.1, 0.4, 0.36, 0.55);
  } else {
    b.box(materials.dark, 'espresso machine body', x - 0.6, 1.85, z, 1.8, 0.86, 0.9);
    b.box(materials.metal, 'espresso machine front', x - 0.6, 1.85, z - 0.47, 1.7, 0.7, 0.08);
    b.box(materials.dark, 'espresso machine tray', x - 0.6, 1.52, z - 0.7, 1.45, 0.08, 0.55);
    for (const dx of [-1.05, -0.65, -0.25]) {
      b.cylinder(materials.dark, 'coffee controls', x + dx, 2.08, z - 0.52, 0.12, 0.07, Math.PI / 2);
    }
    for (const dx of [1.1, 1.55, 2.0]) {
      b.cylinder(materials.marketCream, 'coffee cups', x + dx, 1.64, z + 0.45, 0.29, 0.4);
      b.cylinder(materials.dark, 'coffee cup rims', x + dx, 1.86, z + 0.45, 0.3, 0.045);
    }
    b.box(materials.marketBread, 'coffee beans bag', x + 2.4, 1.75, z - 0.9, 0.48, 0.65, 0.38);
    b.box(materials.marketCream, 'coffee bag label', x + 2.4, 1.76, z - 1.1, 0.3, 0.32, 0.02);
  }
}

function coveredMarket(b) {
  const x = -41, z = 40.5;
  b.box(materials.stone, 'open market floor', x, 0.01, z, 28, 0.02, 27);
  b.box(materials.canopy, 'market roof', x, 5.15, z, 28.4, 0.35, 27.5);
  for (const dx of [-9, -3, 3, 9]) {
    b.box(materials.dark, 'market solar panel frame', x + dx, 5.36, z, 4.3, 0.12, 20);
    b.box(materials.glass, 'market solar panels', x + dx, 5.44, z, 4.0, 0.05, 19.7);
  }
  b.box(materials.metal, 'market roof edge', x, 5.35, 26.75, 28.4, 0.13, 0.18);
  b.box(materials.dark, 'market sign fascia', x, 4.72, 26.74, 18, 0.9, 0.2);
  lettering(b, 'LUMEN MARKET', x, 4.72, 26.60, 0.12, -1, materials.amber);
  for (const px of [-54, -28]) for (const pz of [28, 40.5, 53]) {
    b.box(materials.metal, 'market columns', px, 2.55, pz, 0.28, 5.0, 0.28);
    b.solid(px, pz, 0.4, 0.4);
  }
  const stalls = [
    { x: -48, z: 34, type: 'produce', title: 'FRESH PRODUCE', subtitle: 'SEASONAL FRUIT & VEGETABLES', color: '#376759' },
    { x: -34, z: 34, type: 'bakery', title: 'BAKERY', subtitle: 'FRESHLY BAKED EVERY DAY', color: '#9a6941' },
    { x: -48, z: 47, type: 'flowers', title: 'FLOWER SHOP', subtitle: 'LOCAL FLOWERS & BOUQUETS', color: '#935d62' },
    { x: -34, z: 47, type: 'coffee', title: 'COFFEE BAR', subtitle: 'ESPRESSO  /  FRESH BREW', color: '#384950' },
  ];
  for (const { x: px, z: pz, type, title, subtitle, color } of stalls) {
    const side = px < x ? 1 : -1;
    b.box(materials.timber, 'market counter', px, 0.65, pz, 6, 1.3, 4.2);
    b.box(materials.dark, 'market counter plinth', px, 0.1, pz, 6.1, 0.2, 4.3);
    const panel = { produce: materials.canopy, bakery: materials.marketCream, flowers: materials.marketRose, coffee: materials.glass }[type];
    b.box(panel, 'market counter front panel', px + side * 3.02, 0.74, pz, 0.06, 0.97, 3.95);
    for (const dz of [-1.98, -1.0, 0, 1.0, 1.98]) {
      b.box(materials.timber, 'market counter panel frame', px + side * 3.06, 0.74, pz + dz, 0.06, 1.04, 0.07);
    }
    for (const y of [0.22, 1.26]) b.box(materials.timber, 'market counter panel frame', px + side * 3.06, y, pz, 0.06, 0.07, 4.0);
    b.box(materials.concrete, 'market countertop', px, 1.36, pz, 6.2, 0.14, 4.4);
    b.box(materials.dark, 'market display shelf', px, 2.4, pz + 1.6, 5.4, 0.15, 0.5);
    b.solid(px, pz, 6.2, 4.4);
    stallGoods(b, px, pz, type);
    stallSign(b.group, px, pz, side, title, subtitle, color);
    for (const dx of [-2.5, 2.5]) b.box(materials.metal, 'market awning supports', px + dx, 2.5, pz, 0.08, 2.2, 0.08);
    b.box(pz < 40 ? materials.canopy : materials.timber, 'market stall awnings', px, 3.65, pz, 6.3, 0.2, 4.6);
    b.box(materials.amber, 'market stall lights', px, 3.5, pz - 1.95, 4.7, 0.05, 0.08);
  }
}

function skybridge(b) {
  b.box(materials.dark, 'skybridge floor', 0, 8.75, -40, 54, 0.55, 4.4);
  b.box(materials.dark, 'skybridge roof', 0, 12.5, -40, 54, 0.4, 4.4);
  for (const side of [-1, 1]) {
    b.box(materials.clearGlass, 'skybridge glazing', 0, 10.6, -40 + side * 2.15, 53.7, 3.5, 0.09);
    b.box(materials.light, 'skybridge light strips', 0, 9.2, -40 + side * 2.2, 53.8, 0.06, 0.08);
    for (let x = -24; x <= 24; x += 6) b.box(materials.metal, 'skybridge mullions', x, 10.6, -40 + side * 2.18, 0.12, 3.5, 0.12);
  }
}

function centralFeatures(b) {
  const x = 10, z = 10;
  b.cylinder(materials.stone, 'fountain surround', x, 0.16, z, 7.0, 0.3);
  b.cylinder(materials.water, 'fountain water', x, 0.34, z, 6.4, 0.08);
  b.cylinder(materials.metal, 'fountain core', x, 1.15, z, 0.65, 1.8);
  b.ring(materials.light, 'fountain ring', x, 2.12, z, 1.45, Math.PI / 2.2);
  b.ring(materials.metal, 'fountain ring', x, 2.2, z, 1.85, Math.PI / 3);
  b.sphere(materials.light, 'fountain light', x, 2.2, z, 0.55, 0.55, 0.55);
  b.solid(x, z, 7, 7);
  for (const [px, pz, r] of [[14, 18, 0], [20, 11, Math.PI / 2]]) {
    const bench = createBench();
    bench.position.set(px, 0, pz);
    bench.rotation.y = r;
    b.group.add(bench);
    b.solid(px, pz, r ? 0.85 : 2.1, r ? 2.1 : 0.85);
  }
  const kiosk = createKiosk();
  kiosk.position.set(-26, 0, 10);
  kiosk.rotation.y = Math.PI / 2;
  b.group.add(kiosk);
  b.solid(-26, 10, 0.7, 1.2);
  for (const [px, pz] of [[-48,-19], [-32,-14]]) {
    b.cylinder(materials.metal, 'cafe table pedestal', px, 0.45, pz, 0.13, 0.9);
    b.cylinder(materials.timber, 'cafe tabletop', px, 0.92, pz, 2.2, 0.12);
    b.cylinder(materials.metal, 'cafe parasol pole', px, 2.0, pz, 0.08, 2.1);
    b.sphere(materials.canopy, 'cafe parasol', px, 3.08, pz, 3.8, 0.7, 3.8);
    for (const [dx, dz] of [[-1.3,0],[1.3,0],[0,-1.3],[0,1.3]]) {
      b.box(materials.timber, 'cafe chair seat', px + dx, 0.5, pz + dz, 0.75, 0.1, 0.75);
      b.box(materials.metal, 'cafe chair base', px + dx, 0.25, pz + dz, 0.08, 0.5, 0.08);
    }
    b.solid(px, pz, 3.5, 3.5);
  }
  for (const [px, pz] of [[-21,-12], [21,-13], [-17,22], [22,15], [-48,17], [47,14], [-15,-48], [15,48]]) {
    const tree = createTree();
    tree.position.set(px, 0, pz);
    b.group.add(tree);
    b.solid(px, pz, 1.94, 1.94, 'landmark', tree.position.y + tree.userData.cameraHeight * tree.scale.y);
  }
  for (const [px, pz, rotation] of [[-17,-8,0],[17,8,Math.PI],[-48,15,0],[48,-15,Math.PI]]) {
    const lamp = createStreetLamp();
    lamp.position.set(px, 0, pz);
    lamp.rotation.y = rotation;
    b.group.add(lamp);
    b.solid(px, pz, 0.56, 0.56, 'streetlight');
  }
  for (const [px, pz] of [[-15,-30], [15,-31], [-15,31], [15,32]]) {
    b.box(materials.planter, 'neighborhood garden bed', px, 0.14, pz, 10.4, 0.28, 3.4);
    b.box(materials.green, 'neighborhood garden planting', px, 0.3, pz, 10, 0.06, 3);
    for (const dx of [-3.8,-1.9,0,1.9,3.8]) {
      b.sphere(dx === 0 ? materials.greenLight : materials.green, 'garden shrubs', px + dx, 0.85, pz, 1.5, 1.15, 1.4);
    }
    b.solid(px, pz, 10.4, 3.4);
  }
  for (const [x, z] of [[-12.5,-57],[-3.5,-57],[3.5,57],[12.5,57],[-57,2.5],[-57,11.5],[57,-9.5],[57,-0.5]]) {
    b.cylinder(materials.dark, 'street entrance bollards', x, 0.45, z, 0.22, 0.9);
    b.cylinder(materials.light, 'bollard reflectors', x, 0.82, z, 0.23, 0.08);
    b.solid(x, z, 0.3, 0.3);
  }
  for (const px of [34, 37, 40, 43, 46]) {
    b.ring(materials.metal, 'cycle parking hoops', px, 0.72, 9, 0.58, 0);
    b.box(materials.metal, 'cycle rack base', px, 0.12, 9, 0.1, 0.24, 0.1);
    b.solid(px, 9, 0.4, 0.4);
  }
}

export function createMarketDistrict() {
  const group = new THREE.Group();
  group.name = 'Lumen Market neighborhood';
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(118, 118), new THREE.MeshStandardMaterial({ map: pavingTexture(), color: 0xb6c2b8, roughness: 0.96 }));
  ground.name = 'market neighborhood paving';
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0.001;
  ground.receiveShadow = true;
  group.add(ground);
  const eastWest = [[-58.5,7],[-45,6],[-30,3],[-16,0],[0,0],[16,-1],[30,-3],[45,-4],[58.5,-5]];
  const northSouth = [[-8,-58.5],[-8,-45],[-6,-30],[-3,-16],[0,0],[2,16],[5,30],[7,45],[8,58.5]];
  const galleryPath = [[0,0],[-10,-10],[-23,-19],[-39,-23],[-41,-26],[-41,-35],[-41,-46]];
  const marketPath = [[0,0],[-10,10],[-22,18],[-38,24],[-41,30],[-41,41],[-41,50]];
  const officePath = [[0,0],[8,-8],[13,-16],[24,-21],[41,-24]];
  const residencePath = [[0,0],[0,15],[8,22],[22,24],[41,24]];
  for (const [points, y] of [[eastWest, 0.012], [northSouth, 0.014]]) {
    ribbon(group, points, 11, materials.street, y);
    for (const side of [-1, 1]) ribbon(group, points, 0.12, materials.edge, y + 0.003, side * 5.25);
  }
  for (const points of [galleryPath, marketPath, officePath, residencePath]) ribbon(group, points, 3.4, materials.concrete, 0.008);
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(10.5, 64), materials.paving);
  plaza.name = 'central market plaza';
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.y = 0.018;
  plaza.receiveShadow = true;
  group.add(plaza);
  const b = builder(group);
  gallery(b);
  const officeLight = office(b);
  residence(b);
  coveredMarket(b);
  skybridge(b);
  centralFeatures(b);
  const colliders = b.finish();
  const routes = [
    eastWest.map(([x,z]) => ({x,z})),
    northSouth.map(([x,z]) => ({x,z})),
    galleryPath.map(([x,z]) => ({x,z})),
    marketPath.map(([x,z]) => ({x,z})),
    officePath.map(([x,z]) => ({x,z})),
    residencePath.map(([x,z]) => ({x,z})),
  ];
  const customerRoutes = [];
  for (const z of [34, 47]) for (const x of [-44.4, -37.6]) {
    customerRoutes.push({ points: [{ x: -41, z: 40.5 }, { x: -41, z }, { x, z }], capacity: 1, pauseEnd: 4, cycleGroup: 'market-stalls', detourBounds: { minX: -59, maxX: 59, minZ: -59, maxZ: 59 } });
  }
  const marketLight = new THREE.PointLight(0xffddb0, 0, 25, 2);
  marketLight.name = 'market stall night light';
  marketLight.position.set(-41, 3.8, 40.5);
  marketLight.visible = false;
  group.add(marketLight);
  return {
    group, colliders, routes, customerRoutes,
    officeRoutes: [{ points: [{ x: 41, z: -24 }, { x: 41, z: -30 }, { x: 36, z: -32 }, { x: 33.5, z: -35.9 }],
      capacity: 1, cycleGroup: 'market-office', pauseEnd: 8 }],
    update(position, night) {
      marketLight.visible = night > 0.02 && Math.hypot(position.x + 41, position.y - 3.8, position.z - 40.5) < 55;
      marketLight.intensity = 120 * night;
      officeLight.visible = position.y < 10 && Math.hypot(position.x - 41, position.z + 40.5) < 45;
      officeLight.intensity = 50 + night * 25;
    },
  };
}
