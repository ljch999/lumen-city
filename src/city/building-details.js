import * as THREE from 'three';
import { addDisplayShop, displayShops, setDisplayLighting } from './rowhouse-displays.js';
import { createApartmentLobby } from './apartment-lobby.js';
import { createHotelLobby } from './hotel-lobby.js';
import { createIndustrialFlightLayers } from './industrial-flight.js';
import { createGarageFlightShapes } from './garage-flight-shapes.js';
import { createRowhouseFlightShapes } from './rowhouse-flight-shapes.js';
import { createOfficeFlightShapes } from './office-flight-shapes.js';
import { addCoastalResidence } from './coastal-residence.js';
import { addCoastalHotel } from './coastal-park-hotel.js';
import { addCoastalMarket } from './coastal-market.js';

const materials = {
  concrete: new THREE.MeshStandardMaterial({ color: 0x9c9c91, roughness: 0.87 }),
  lightConcrete: new THREE.MeshStandardMaterial({ color: 0xc0c0b1, roughness: 0.85 }),
  stone: new THREE.MeshStandardMaterial({ color: 0xb9a895, roughness: 0.83 }),
  brick: new THREE.MeshStandardMaterial({ color: 0x906f60, roughness: 0.92 }),
  brickDark: new THREE.MeshStandardMaterial({ color: 0x6c554d, roughness: 0.9 }),
  plaster: new THREE.MeshStandardMaterial({ color: 0xc1b9a6, roughness: 0.9 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x65747a, roughness: 0.5, metalness: 0.48 }),
  roof: new THREE.MeshStandardMaterial({ color: 0x3d4a50, roughness: 0.78, metalness: 0.2 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x313d41, roughness: 0.6, metalness: 0.35 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x3d5962, roughness: 0.26, metalness: 0.38, emissive: 0x081416, emissiveIntensity: 0.25 }),
  glassAlt: new THREE.MeshStandardMaterial({ color: 0x687c7f, roughness: 0.3, metalness: 0.33, emissive: 0x152629, emissiveIntensity: 0.18 }),
  shopGlass: new THREE.MeshStandardMaterial({ color: 0xa5c5bd, roughness: 0.22, metalness: 0.1, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }),
  lit: new THREE.MeshStandardMaterial({ color: 0xb09a7d, roughness: 0.43, emissive: 0x5a4030, emissiveIntensity: 0.35 }),
  white: new THREE.MeshStandardMaterial({ color: 0xe4e0d0, roughness: 0.72 }),
  red: new THREE.MeshStandardMaterial({ color: 0xa84740, roughness: 0.66, emissive: 0x40140e, emissiveIntensity: 0.26 }),
  darkRed: new THREE.MeshStandardMaterial({ color: 0x7e4140, roughness: 0.88 }),
  blue: new THREE.MeshStandardMaterial({ color: 0x4c6f79, roughness: 0.65, metalness: 0.12 }),
  bronze: new THREE.MeshStandardMaterial({ color: 0x94765c, roughness: 0.52, metalness: 0.42 }),
  green: new THREE.MeshStandardMaterial({ color: 0x4c6d59, roughness: 0.92 }),
  darkGreen: new THREE.MeshStandardMaterial({ color: 0x344b3d, roughness: 0.92 }),
  goldLight: new THREE.MeshStandardMaterial({ color: 0xd9b88b, emissive: 0x8e5933, emissiveIntensity: 0.7, roughness: 0.5 }),
};

export function setDetailedWindowLighting(night) {
  materials.lit.emissiveIntensity = 0.35 + night * 2.1;
  materials.goldLight.emissiveIntensity = 0.7 + night * 0.6;
  setDisplayLighting(night);
}

function surfaceTexture(kind) {
  const size = 128;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    const noise = Math.sin(x * 1.71 + y * 2.17) * Math.sin(x * 0.47 - y * 0.91) * 7;
    let value = 245 + noise;
    if (kind === 'brick') {
      const row = Math.floor(y / 13);
      const mortar = y % 13 < 1 || (x + row % 2 * 16) % 32 < 1;
      if (mortar) value = 188 + noise;
    } else if (kind === 'stone') {
      const row = Math.floor(y / 64);
      if (y % 64 < 1 || (x + row % 2 * 32) % 64 < 1) value = 215 + noise;
    }
    const offset = (y * size + x) * 4;
    pixels[offset] = pixels[offset + 1] = pixels[offset + 2] = Math.round(value);
    pixels[offset + 3] = 255;
  }
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export const facadeTextures = { brick: surfaceTexture('brick'), stone: surfaceTexture('stone'), concrete: surfaceTexture('concrete') };

function cafeTexture(kind) {
  const size = 128, pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    const floor = kind === 'floor', row = Math.floor(y / 32);
    const seam = floor ? y % 32 < 2 || (x + row % 2 * 64) % 128 < 2 : x % 32 < 1;
    const grain = floor ? Math.sin(x * 0.21 + y * 0.07) * 4 + Math.sin(x * 0.73 + y * 0.14) * 2 : Math.sin(x * 0.43 + y * 0.67) * 2;
    const base = floor ? [185, 143, 103] : [224, 217, 203];
    const offset = (y * size + x) * 4;
    for (let channel = 0; channel < 3; channel += 1) pixels[offset + channel] = Math.max(0, Math.min(255, base[channel] + grain - (seam ? (floor ? 30 : 10) : 0)));
    pixels[offset + 3] = 255;
  }
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(kind === 'floor' ? 2 : 6, kind === 'floor' ? 8 : 1);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

const cafeFloor = new THREE.MeshStandardMaterial({ map: cafeTexture('floor'), roughness: 0.78 });
const cafeWall = new THREE.MeshStandardMaterial({ map: cafeTexture('wall'), roughness: 0.9 });
const textures = facadeTextures;
const surfaces = new Map();
for (const [material, texture] of [
  [materials.brick, textures.brick], [materials.brickDark, textures.brick],
  [materials.stone, textures.stone], [materials.concrete, textures.concrete],
  [materials.lightConcrete, textures.concrete], [materials.plaster, textures.concrete], [materials.white, textures.concrete],
]) {
  const surface = material.clone();
  surface.map = texture;
  surfaces.set(material, surface);
}

const BOX = new THREE.BoxGeometry(1, 1, 1);
const SIGN = new THREE.PlaneGeometry(1, 1);
const SHOP_CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const CAFE_SHADE = new THREE.CylinderGeometry(0.2, 0.5, 0.45, 12);
const CAFE_HANDLE = new THREE.TorusGeometry(0.5, 0.12, 6, 12);
const signMaterials = new Map();
const glyphs = {
  A: [14,17,17,31,17,17,17], B: [30,17,17,30,17,17,30], C: [14,17,16,16,16,17,14], D: [30,17,17,17,17,17,30],
  E: [31,16,16,30,16,16,31], F: [31,16,16,30,16,16,16], G: [14,17,16,23,17,17,15],
  H: [17,17,17,31,17,17,17], I: [31,4,4,4,4,4,31], K: [17,18,20,24,20,18,17],
  L: [16,16,16,16,16,16,31], M: [17,27,21,21,17,17,17], N: [17,25,21,19,17,17,17],
  O: [14,17,17,17,17,17,14], P: [30,17,17,30,16,16,16], R: [30,17,17,30,20,18,17],
  S: [15,16,16,14,1,1,30], T: [31,4,4,4,4,4,4], U: [17,17,17,17,17,17,14],
  V: [17,17,17,17,17,10,4], W: [17,17,17,21,21,21,10], Y: [17,17,10,4,4,4,4],
};

function signMaterial(text) {
  if (signMaterials.has(text)) return signMaterials.get(text);
  const width = 256, height = 48, pixels = new Uint8Array(width * height * 4);
  const scale = text.length > 10 ? 3 : 4;
  const startX = Math.floor((width - text.length * 6 * scale) / 2);
  const startY = Math.floor((height - 7 * scale) / 2);
  for (let i = 0; i < width * height; i += 1) pixels.set([25, 43, 47, 255], i * 4);
  for (let letter = 0; letter < text.length; letter += 1) {
    const rows = glyphs[text[letter]];
    if (!rows) continue;
    for (let y = 0; y < 7; y += 1) for (let x = 0; x < 5; x += 1) {
      if (!(rows[y] & (1 << (4 - x)))) continue;
      for (let dy = 0; dy < scale; dy += 1) for (let dx = 0; dx < scale; dx += 1) {
        const px = startX + (letter * 6 + x) * scale + dx;
        const py = height - 1 - (startY + y * scale + dy);
        pixels.set([226, 218, 194, 255], (py * width + px) * 4);
      }
    }
  }
  const texture = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  const material = new THREE.MeshBasicMaterial({ map: texture });
  signMaterials.set(text, material);
  return material;
}

function sign(parent, text, x, y, z, width, height) {
  const mesh = new THREE.Mesh(SIGN, signMaterial(text));
  mesh.position.set(x, y, z);
  mesh.scale.set(width, height, 1);
  mesh.name = `${text.toLowerCase()} sign`;
  parent.add(mesh);
}

const shellGeometries = new Map();
const matrixObject = new THREE.Object3D();

function shellGeometry(width, height, depth) {
  const key = `${width}/${height}/${depth}`;
  if (shellGeometries.has(key)) return shellGeometries.get(key);
  const geometry = new THREE.BoxGeometry(width, height, depth);
  const normal = geometry.getAttribute('normal');
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i += 1) {
    const horizontal = Math.abs(normal.getX(i)) > 0.5 ? depth : width;
    const vertical = Math.abs(normal.getY(i)) > 0.5 ? depth : height;
    uv.setXY(i, uv.getX(i) * horizontal / 1.6, uv.getY(i) * vertical / 1.6);
  }
  uv.needsUpdate = true;
  shellGeometries.set(key, geometry);
  return geometry;
}

function box(parent, material, size, position, name = '') {
  const mesh = new THREE.Mesh(BOX, material);
  mesh.scale.set(...size);
  mesh.position.set(...position);
  mesh.name = name;
  parent.add(mesh);
  return mesh;
}

function instances(parent, material, items, name) {
  if (!items.length) return;
  const mesh = new THREE.InstancedMesh(BOX, material, items.length);
  mesh.name = name;
  items.forEach(({ x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0 }, index) => {
    matrixObject.position.set(x, y, z);
    matrixObject.rotation.set(rx, ry, rz);
    matrixObject.scale.set(sx, sy, sz);
    matrixObject.updateMatrix();
    mesh.setMatrixAt(index, matrixObject.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  parent.add(mesh);
  return mesh;
}

function foundation(parent, width, depth) {
  box(parent, materials.frame, [width, 0.3, depth], [0, 0.15, 0], 'foundation');
}

function shell(parent, width, depth, bottom, height, material) {
  const mesh = new THREE.Mesh(shellGeometry(width, height, depth), surfaces.get(material) || material);
  mesh.position.y = bottom + height / 2;
  mesh.name = 'building shell';
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function windows(parent, width, depth, bottom, floors, floorHeight, columnsX, columnsZ, seed = 0) {
  const frames = [], mullions = [], sills = [], panes = [[], [], []];
  for (let face = 0; face < 4; face += 1) {
    const front = face < 2;
    const side = face % 2 ? -1 : 1;
    const span = (front ? width : depth) - 1.4;
    const columns = front ? columnsX : columnsZ;
    const spacing = span / columns;
    const windowWidth = Math.min(spacing * 0.72, 2.0);
    const windowHeight = Math.min(floorHeight * 0.62, 2.15);
    for (let floor = 0; floor < floors; floor += 1) for (let col = 0; col < columns; col += 1) {
      const offset = -span / 2 + spacing * (col + 0.5);
      const y = bottom + floorHeight * (floor + 0.53);
      const color = (floor * 19 + col * 11 + face * 7 + seed) % 13;
      const index = color === 0 ? 2 : color < 6 ? 1 : 0;
      const frame = front
        ? { x: offset, y, z: side * (depth / 2 + 0.035), sx: windowWidth + 0.15, sy: windowHeight + 0.15, sz: 0.07 }
        : { x: side * (width / 2 + 0.035), y, z: offset, sx: 0.07, sy: windowHeight + 0.15, sz: windowWidth + 0.15 };
      const pane = front
        ? { x: offset, y, z: side * (depth / 2 + 0.085), sx: windowWidth, sy: windowHeight, sz: 0.035 }
        : { x: side * (width / 2 + 0.085), y, z: offset, sx: 0.035, sy: windowHeight, sz: windowWidth };
      frames.push(frame);
      panes[index].push(pane);
      if (front) {
        mullions.push({ x: offset, y, z: side * (depth / 2 + 0.11), sx: 0.055, sy: windowHeight, sz: 0.045 });
        mullions.push({ x: offset, y: y + 0.12, z: side * (depth / 2 + 0.11), sx: windowWidth, sy: 0.055, sz: 0.045 });
        sills.push({ x: offset, y: y - windowHeight / 2 - 0.08, z: side * (depth / 2 + 0.14), sx: windowWidth + 0.3, sy: 0.1, sz: 0.3 });
      } else {
        mullions.push({ x: side * (width / 2 + 0.11), y, z: offset, sx: 0.045, sy: windowHeight, sz: 0.055 });
        mullions.push({ x: side * (width / 2 + 0.11), y: y + 0.12, z: offset, sx: 0.045, sy: 0.055, sz: windowWidth });
        sills.push({ x: side * (width / 2 + 0.14), y: y - windowHeight / 2 - 0.08, z: offset, sx: 0.3, sy: 0.1, sz: windowWidth + 0.3 });
      }
    }
  }
  instances(parent, materials.frame, frames, 'window frames');
  instances(parent, materials.steel, mullions, 'window mullions');
  instances(parent, materials.stone, sills, 'window sills');
  instances(parent, materials.glass, panes[0], 'shaded windows');
  instances(parent, materials.glassAlt, panes[1], 'reflective windows');
  instances(parent, materials.lit, panes[2], 'occupied windows');
  return sills;
}

function floorBands(parent, width, depth, bottom, floors, floorHeight, material = materials.steel) {
  const bands = [];
  for (let floor = 1; floor < floors; floor += 1) {
    const y = bottom + floor * floorHeight;
    for (const side of [-1, 1]) {
      bands.push({ x: 0, y, z: side * (depth / 2 + 0.03), sx: width, sy: 0.12, sz: 0.07 });
      bands.push({ x: side * (width / 2 + 0.03), y, z: 0, sx: 0.07, sy: 0.12, sz: depth });
    }
  }
  instances(parent, material, bands, 'floor bands');
}

function entrance(parent, face, width = 4.6, canopy = true) {
  box(parent, materials.frame, [width + 0.28, 3.25, 0.14], [0, 1.93, face + 0.07], 'entrance surround');
  for (const side of [-1, 1]) {
    box(parent, materials.glassAlt, [width / 2 - 0.15, 2.8, 0.05], [side * width / 4, 1.77, face + 0.17], 'entrance doors');
    box(parent, materials.steel, [0.05, 0.55, 0.08], [side * 0.16, 1.53, face + 0.21], 'door handle');
  }
  box(parent, materials.goldLight, [width - 0.3, 0.06, 0.04], [0, 3.23, face + 0.2], 'entry light');
  if (canopy) {
    box(parent, materials.steel, [width + 2, 0.16, 1.05], [0, 3.62, face + 0.53], 'entry canopy');
    box(parent, materials.goldLight, [width + 1.8, 0.04, 0.85], [0, 3.51, face + 0.53], 'canopy light');
  }
}

function rearService(parent, face, positions) {
  for (const x of positions) {
    box(parent, materials.frame, [1.6, 2.65, 0.12], [x, 1.62, -face - 0.06], 'service door frame');
    box(parent, materials.steel, [1.36, 2.42, 0.06], [x, 1.59, -face - 0.15], 'service door');
    box(parent, materials.goldLight, [0.7, 0.09, 0.08], [x, 3.1, -face - 0.13], 'service light');
  }
}

function rooftop(parent, width, depth, y) {
  box(parent, materials.roof, [width, 0.25, depth], [0, y + 0.125, 0], 'roof parapet');
  box(parent, materials.concrete, [width * 0.26, 1.1, depth * 0.23], [-width * 0.2, y + 0.8, -depth * 0.17], 'roof equipment enclosure');
  box(parent, materials.steel, [width * 0.22, 0.7, depth * 0.2], [width * 0.2, y + 0.6, -depth * 0.12], 'roof ventilation');
  const slats = [];
  for (let i = 0; i < 5; i += 1) slats.push({ x: width * 0.1 + i * width * 0.045, y: y + 0.97, z: -depth * 0.12, sx: 0.08, sy: 0.05, sz: depth * 0.19 });
  instances(parent, materials.frame, slats, 'ventilation slats');
}

function residential(style = 'court', coastal = false) {
  const group = new THREE.Group();
  const width = 22, depth = 22, tower = 18, bottom = 4.5, floors = 12, floorHeight = 3.05;
  const lobby = createApartmentLobby(style, { box, sign, materials });
  group.add(lobby.group);
  if (coastal) lobby.colliders.push(addCoastalResidence(group, { box, sign, materials }));
  shell(group, tower, tower, bottom, floors * floorHeight, { court: materials.concrete, garden: materials.brick, river: materials.plaster }[style]);
  windows(group, tower, tower, bottom, floors, floorHeight, 6, 6, 3);
  floorBands(group, tower, tower, bottom, floors, floorHeight, materials.lightConcrete);
  const slabs = [], rails = [], posts = [];
  for (let floor = 0; floor < floors; floor += 1) {
    const y = bottom + floor * floorHeight + 0.25;
    for (const side of [-1, 1]) for (const offset of [-5.8, 0, 5.8]) {
      slabs.push({ x: offset, y, z: side * 9.52, sx: 3.4, sy: 0.16, sz: 1.05 });
      slabs.push({ x: side * 9.52, y, z: offset, sx: 1.05, sy: 0.16, sz: 3.4 });
      rails.push({ x: offset, y: y + 1.08, z: side * 9.98, sx: 3.35, sy: 0.07, sz: 0.07 });
      rails.push({ x: side * 9.98, y: y + 1.08, z: offset, sx: 0.07, sy: 0.07, sz: 3.35 });
      for (const shift of [-1.5, 0, 1.5]) {
        posts.push({ x: offset + shift, y: y + 0.61, z: side * 9.98, sx: 0.055, sy: 0.95, sz: 0.055 });
        posts.push({ x: side * 9.98, y: y + 0.61, z: offset + shift, sx: 0.055, sy: 0.95, sz: 0.055 });
      }
    }
  }
  instances(group, materials.lightConcrete, slabs, 'apartment balconies');
  instances(group, materials.steel, rails, 'balcony rails');
  instances(group, materials.steel, posts, 'balcony uprights');
  const roofY = bottom + floors * floorHeight;
  rooftop(group, 18.4, 18.4, roofY);
  const upperDetail = ({ x, y, z, sx, sy, sz }) => ({ minX: x - sx / 2, maxX: x + sx / 2, minZ: z - sz / 2, maxZ: z + sz / 2,
    minY: y - sy / 2, maxY: y + sy / 2, cameraMinY: y - sy / 2, cameraMaxY: y + sy / 2, flightMaxY: y + sy / 2, kind: 'building' });
  const roofDetails = [
    { x: 0, y: bottom + floors * floorHeight / 2, z: 0, sx: tower, sy: floors * floorHeight, sz: tower },
    { x: 0, y: roofY + 0.125, z: 0, sx: 18.4, sy: 0.25, sz: 18.4 },
    { x: -3.68, y: roofY + 0.8, z: -3.128, sx: 4.784, sy: 1.1, sz: 4.232 },
    { x: 3.68, y: roofY + 0.6, z: -2.208, sx: 4.048, sy: 0.7, sz: 3.68 },
    ...Array.from({ length: 5 }, (_, i) => ({ x: 18.4 * (0.1 + i * 0.045), y: roofY + 0.97, z: -2.208, sx: 0.08, sy: 0.05, sz: 3.496 })),
  ];
  // Balcony and window-sill details do not yet have separate collision layers.
  return { group, width, depth, height: 42.55, colliders: lobby.colliders,
    layerColliders: [...lobby.layerColliders, ...roofDetails.map(upperDetail)] };
}

function hotel(style = 'city', coastal = false) {
  const group = new THREE.Group();
  const width = 22, depth = 22, bottom = 4.8, floors = 12, floorHeight = 3.15;
  const lobby = createHotelLobby(style, { box, sign, materials, instances });
  group.add(lobby.group);
  if (coastal) lobby.colliders.push(...addCoastalHotel(group, { box, sign, materials }));
  const walls = { city: materials.stone, harbor: materials.lightConcrete, park: materials.plaster };
  const accents = { city: materials.bronze, harbor: materials.blue, park: materials.darkGreen };
  shell(group, 18.2, 16.2, bottom, floors * floorHeight, walls[style]);
  const sills = windows(group, 18.2, 16.2, bottom, floors, floorHeight, style === 'harbor' ? 6 : 7, 6, style === 'city' ? 17 : style === 'harbor' ? 8 : 24);
  floorBands(group, 18.2, 16.2, bottom, floors, floorHeight, accents[style]);
  const fins = [], upperDetails = [];
  const upperDetail = ({ x, y, z, sx, sy, sz }) => upperDetails.push({
    minX: x - sx / 2, maxX: x + sx / 2, minZ: z - sz / 2, maxZ: z + sz / 2,
    minY: y - sy / 2, maxY: y + sy / 2, cameraMinY: y - sy / 2, cameraMaxY: y + sy / 2,
    flightMaxY: y + sy / 2, kind: 'building',
  });
  for (const sill of sills) upperDetail(sill);
  for (const side of [-1, 1]) {
    for (const x of style === 'city' ? [-7.8, -5.2, -2.6, 0, 2.6, 5.2, 7.8] : [-7.8, 0, 7.8]) fins.push({ x, y: bottom + floors * floorHeight / 2, z: side * 8.23, sx: 0.16, sy: floors * floorHeight, sz: 0.28 });
    for (const z of style === 'city' ? [-6.4, -3.2, 0, 3.2, 6.4] : [-6.4, 0, 6.4]) fins.push({ x: side * 9.23, y: bottom + floors * floorHeight / 2, z, sx: 0.28, sy: floors * floorHeight, sz: 0.16 });
  }
  instances(group, accents[style], fins, 'hotel vertical fins');
  for (const fin of fins) upperDetail(fin);
  if (style === 'harbor') {
    const balconies = [], rails = [], uprights = [];
    for (let floor = 0; floor < floors; floor += 1) for (const side of [-1, 1]) for (const x of [-5.5, 5.5]) {
      const y = bottom + floor * floorHeight + 0.22;
      balconies.push({ x, y, z: side * 8.65, sx: 4.2, sy: 0.14, sz: 1.2 });
      rails.push({ x, y: y + 1.08, z: side * 9.2, sx: 4.0, sy: 0.06, sz: 0.07 });
      for (const dx of [-1.8, 0, 1.8]) uprights.push({ x: x + dx, y: y + 0.6, z: side * 9.2, sx: 0.05, sy: 0.95, sz: 0.05 });
    }
    instances(group, materials.lightConcrete, balconies, 'harbor hotel balconies');
    instances(group, materials.blue, rails, 'harbor hotel balcony rails');
    instances(group, materials.steel, uprights, 'harbor hotel balcony uprights');
    for (const detail of [...balconies, ...rails, ...uprights]) upperDetail(detail);
  } else if (style === 'park') {
    const ledges = [], greenery = [];
    for (let floor = 1; floor < floors; floor += 3) for (const side of [-1, 1]) {
      const y = bottom + floor * floorHeight;
      ledges.push({ x: 0, y, z: side * 8.42, sx: 17.8, sy: 0.2, sz: 0.75 });
      for (let x = -7.2; x <= 7.2; x += 2.4) greenery.push({ x, y: y + 0.28, z: side * 8.42, sx: 1.35, sy: 0.42, sz: 0.56 });
    }
    instances(group, materials.darkGreen, ledges, 'park hotel planted ledges');
    instances(group, materials.green, greenery, 'park hotel facade planting');
    for (const detail of [...ledges, ...greenery]) upperDetail(detail);
  }
  const roofY = bottom + floors * floorHeight;
  const roofWidth = 18.6, roofDepth = 16.6;
  rooftop(group, roofWidth, roofDepth, roofY);
  upperDetail({ x: 0, y: roofY + 0.125, z: 0, sx: roofWidth, sy: 0.25, sz: roofDepth });
  upperDetail({ x: -roofWidth * 0.2, y: roofY + 0.8, z: -roofDepth * 0.17, sx: roofWidth * 0.26, sy: 1.1, sz: roofDepth * 0.23 });
  upperDetail({ x: roofWidth * 0.2, y: roofY + 0.6, z: -roofDepth * 0.12, sx: roofWidth * 0.22, sy: 0.7, sz: roofDepth * 0.2 });
  for (let i = 0; i < 5; i += 1) upperDetail({ x: roofWidth * 0.1 + i * roofWidth * 0.045, y: roofY + 0.97, z: -roofDepth * 0.12,
    sx: 0.08, sy: 0.05, sz: roofDepth * 0.19 });
  box(group, materials.frame, [9.6, 1.3, 0.25], [0, roofY + 1.0, 8.2], 'rooftop hotel sign');
  upperDetail({ x: 0, y: roofY + 1.0, z: 8.2, sx: 9.6, sy: 1.3, sz: 0.25 });
  for (let i = 0; i < 5; i += 1) {
    const light = { x: -3.4 + i * 1.7, y: roofY + 1.02, z: 8.36, sx: 1.2, sy: 0.1, sz: 0.08 };
    box(group, materials.goldLight, [light.sx, light.sy, light.sz], [light.x, light.y, light.z]);
    upperDetail(light);
  }
  return { group, width, depth, height: 44.25, colliders: lobby.colliders, layerColliders: [...lobby.layerColliders, ...upperDetails], routes: lobby.routes,
    shelters: [...lobby.shelters, { x: 0, y: roofY + 0.125, z: 0, w: 18.6, h: 0.25, d: 16.6 }],
    entrances: [{ axis: 'z', side: 1, offset: 9.5, width: 3.8 }] };
}

let hospitalFlightShapes;
function hospital() {
  const group = new THREE.Group();
  const width = 28, depth = 24, bottom = 4.7, floors = 5, floorHeight = 3.15;
  foundation(group, width, depth);
  shell(group, 26, 21, 0.3, 4.4, materials.lightConcrete);
  entrance(group, 10.5, 5.2);
  sign(group, 'NOVA MEDICAL', 0, 4.25, 10.73, 6.1, 0.65);
  rearService(group, 10.5, [-8, 0, 8]);
  shell(group, 24, 18, bottom, floors * floorHeight, materials.white);
  windows(group, 24, 18, bottom, floors, floorHeight, 8, 6, 22);
  floorBands(group, 24, 18, bottom, floors, floorHeight, materials.blue);
  for (const side of [-1, 1]) {
    box(group, materials.glassAlt, [6.8, 2.9, 0.06], [side * 8, 2.0, 10.54], 'hospital entrance glazing');
    box(group, materials.red, [1.9, 0.55, 0.08], [side * 9.7, 4.04, 10.58], 'emergency marker');
    box(group, materials.red, [0.55, 1.9, 0.08], [side * 9.7, 4.04, 10.59]);
  }
  for (const side of [-1, 1]) {
    box(group, materials.red, [2.3, 0.58, 0.09], [0, 18.6, side * 9.06], 'hospital facade cross');
    box(group, materials.red, [0.58, 2.3, 0.09], [0, 18.6, side * 9.07]);
    box(group, materials.red, [0.09, 0.58, 2.3], [side * 12.06, 18.6, 0]);
    box(group, materials.red, [0.09, 2.3, 0.58], [side * 12.07, 18.6, 0]);
  }
  const roofY = bottom + floors * floorHeight;
  rooftop(group, 24.4, 18.4, roofY);
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, 0.1, 40), materials.darkGreen);
  deck.position.set(3.2, roofY + 0.32, 2.5);
  group.add(deck);
  for (const x of [1.9, 4.5]) box(group, materials.white, [0.34, 0.035, 3.2], [x, roofY + 0.39, 2.5], 'helipad marking');
  box(group, materials.white, [2.9, 0.035, 0.34], [3.2, roofY + 0.39, 2.5]);
  if (!hospitalFlightShapes) hospitalFlightShapes = createOfficeFlightShapes(group);
  return { group, width, depth, height: 21.8, flightLayers: hospitalFlightShapes };
}

let mallFlightShapes;
function mall() {
  const group = new THREE.Group();
  const width = 28, depth = 22;
  foundation(group, width, depth);
  shell(group, 26.4, 19.1, 0.3, 4.4, materials.stone);
  shell(group, 25.4, 18.6, 4.7, 5.4, materials.lightConcrete);
  windows(group, 25.4, 18.6, 4.7, 2, 2.7, 8, 6, 6);
  floorBands(group, 25.4, 18.6, 4.7, 2, 2.7);
  entrance(group, 9.55, 5.5);
  rearService(group, 9.55, [-8, 0, 8]);
  for (const x of [-10, 10]) {
    box(group, materials.frame, [4.8, 3.6, 0.12], [x, 2.05, -9.63], 'loading bay');
    box(group, materials.steel, [4.55, 3.35, 0.06], [x, 2.05, -9.73], 'loading shutter');
  }
  const colors = [materials.darkRed, materials.blue, materials.bronze, materials.green];
  for (const side of [-1, 1]) for (let i = 0; i < 2; i += 1) {
    const x = side * (5.4 + i * 4.8);
    box(group, materials.frame, [4.0, 3.15, 0.12], [x, 2.15, 9.61], 'shopfront');
    box(group, materials.glassAlt, [3.8, 2.75, 0.05], [x, 2.1, 9.7], 'shop display window');
    box(group, colors[(side + 1) + i], [4.05, 0.48, 0.34], [x, 3.95, 9.77], 'individual shop sign');
    sign(group, ['CAFE', 'MARKET', 'STUDIO', 'PHARMACY'][(side + 1) + i], x, 4, 9.97, 3.6, 0.32);
  }
  for (const x of [-8, 8]) {
    box(group, materials.blue, [2.4, 3.6, 0.1], [x, 7.4, 9.36], 'mall facade panel');
    sign(group, x < 0 ? 'CAFE' : 'STUDIO', x, 7.45, 9.43, 2.0, 0.45);
  }
  rooftop(group, 25.8, 19, 10.1);
  box(group, materials.steel, [10, 0.2, 6], [0, 10.5, 0], 'atrium skylight frame');
  box(group, materials.glassAlt, [9.6, 0.1, 5.6], [0, 10.65, 0], 'atrium skylight');
  const skylightBars = [];
  for (let x = -4; x <= 4; x += 2) skylightBars.push({ x, y: 10.74, z: 0, sx: 0.09, sy: 0.09, sz: 5.6 });
  instances(group, materials.frame, skylightBars, 'skylight mullions');
  if (!mallFlightShapes) mallFlightShapes = createOfficeFlightShapes(group);
  return { group, width, depth, height: 11.75, flightLayers: mallFlightShapes };
}

function roofGable(parent, width, depth, y, material) {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(0, 2.2);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  const roof = new THREE.Mesh(geometry, material);
  roof.position.set(0, y, -depth / 2);
  roof.name = 'pitched roof';
  roof.castShadow = true;
  parent.add(roof);
}

function shopSolid(parent, colliders, material, size, position, name) {
  box(parent, material, size, position, name);
  const [x, , z] = position, [width, , depth] = size;
  colliders.push({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2, kind: 'prop' });
}

function shopCylinder(parent, material, size, position, name) {
  const mesh = new THREE.Mesh(SHOP_CYLINDER, material);
  mesh.scale.set(...size);
  mesh.position.set(...position);
  mesh.name = name;
  parent.add(mesh);
  return mesh;
}

function cafeCup(parent, x, y, z, size) {
  shopCylinder(parent, materials.white, [size, size * 0.8, size], [x, y, z], 'cafe cup');
  shopCylinder(parent, materials.brickDark, [size * 0.75, 0.008, size * 0.75], [x, y + size * 0.405, z], 'coffee surface');
  const handle = new THREE.Mesh(CAFE_HANDLE, materials.white);
  handle.position.set(x + size * 0.55, y, z);
  handle.scale.setScalar(size * 0.55);
  handle.name = 'cup handle';
  parent.add(handle);
}

function cafePendant(parent, z) {
  shopCylinder(parent, materials.frame, [0.025, 0.48, 0.025], [-1.4, 3.37, z], 'pendant cable');
  const shade = new THREE.Mesh(CAFE_SHADE, materials.frame);
  shade.position.set(-1.4, 3.03, z);
  shade.scale.setScalar(0.62);
  shade.name = 'pendant shade';
  parent.add(shade);
  shopCylinder(parent, materials.goldLight, [0.4, 0.04, 0.4], [-1.4, 2.89, z], 'pendant diffuser');
}

function shopInterior(building, colliders, variant) {
  if (variant === 'market') {
    shopSolid(building, colliders, materials.frame, [0.8, 1.9, 6.8], [-2.65, 1.0, -3.9], 'market wall shelves');
    colliders[colliders.length - 1].maxX = -2.03;
    const products = [[], [], []];
    for (const y of [0.45, 0.95, 1.45]) for (let i = 0; i < 8; i += 1) {
      products[(i + Math.round(y * 10)) % 3].push({ x: -2.17, y: y + 0.14, z: -6.9 + i * 0.8, sx: 0.28, sy: 0.28, sz: 0.48 });
    }
    for (let i = 0; i < products.length; i += 1) instances(building, [materials.red, materials.green, materials.blue][i], products[i], 'market products');
    for (const y of [0.38, 0.88, 1.38, 1.88]) box(building, materials.steel, [0.06, 0.06, 6.8], [-2.22, y, -3.9], 'market shelf edge');
    box(building, materials.stone, [2.2, 0.9, 1.2], [-0.4, 0.48, 2.5], 'market counter');
    shopSolid(building, colliders, materials.lightConcrete, [2.25, 0.08, 1.25], [-0.4, 0.97, 2.5], 'market counter top');
    box(building, materials.frame, [0.5, 0.36, 0.34], [-0.85, 1.18, 2.4], 'market register');
    box(building, materials.goldLight, [0.36, 0.18, 0.02], [-0.85, 1.23, 2.58], 'register display');
    sign(building, 'FRESH', 0, 2.65, -8.54, 4, 0.65);
  } else if (variant === 'cafe') {
    shopSolid(building, colliders, materials.darkRed, [0.8, 0.55, 6.8], [-2.65, 0.3, -3.9], 'cafe banquette');
    box(building, materials.darkRed, [0.25, 1.0, 6.8], [-2.92, 0.95, -3.9], 'cafe upholstered back');
    for (const z of [-6.75, -5.35, -3.95, -2.55, -1.15]) box(building, materials.brickDark, [0.02, 0.75, 0.03], [-2.785, 0.96, z], 'banquette stitching');
    for (const z of [-5.8, -2.3]) {
      shopSolid(building, colliders, materials.bronze, [1.05, 0.1, 1.15], [-1.4, 0.76, z], 'cafe table');
      shopCylinder(building, materials.frame, [0.15, 0.7, 0.15], [-1.4, 0.37, z], 'cafe table pedestal');
      shopCylinder(building, materials.frame, [0.52, 0.04, 0.52], [-1.4, 0.04, z], 'cafe table foot');
      cafeCup(building, -1.4, 0.9, z, 0.23);
      shopSolid(building, colliders, materials.darkGreen, [0.62, 0.08, 0.62], [0.15, 0.48, z], 'cafe chair seat');
      box(building, materials.darkGreen, [0.08, 0.7, 0.62], [0.42, 0.87, z], 'cafe chair back');
      for (const dx of [-0.23, 0.23]) for (const dz of [-0.23, 0.23]) box(building, materials.frame, [0.07, 0.44, 0.07], [0.15 + dx, 0.23, z + dz], 'cafe chair leg');
      cafePendant(building, z);
    }
    for (const x of [-3.174, 3.174]) {
      box(building, materials.brickDark, [0.02, 0.92, 17.15], [x, 0.48, 0], 'cafe wall wainscot');
      box(building, materials.bronze, [0.03, 0.055, 17.15], [x, 0.96, 0], 'cafe wall trim');
    }
    box(building, materials.brickDark, [2.2, 0.9, 1.2], [-0.4, 0.48, 2.5], 'cafe bar');
    shopSolid(building, colliders, materials.bronze, [2.25, 0.08, 1.25], [-0.4, 0.97, 2.5], 'cafe bar top');
    for (const x of [-1.3, -0.85, -0.4, 0.05, 0.5]) box(building, materials.bronze, [0.045, 0.78, 0.02], [x, 0.49, 3.11], 'cafe bar panel trim');
    sign(building, 'CAFE', -0.4, 0.53, 3.125, 1.05, 0.28);
    box(building, materials.steel, [1.02, 0.56, 0.55], [-0.78, 1.32, 2.38], 'espresso machine');
    box(building, materials.frame, [0.94, 0.2, 0.035], [-0.78, 1.46, 2.665], 'espresso control panel');
    box(building, materials.frame, [0.94, 0.025, 0.4], [-0.78, 1.615, 2.38], 'espresso cup warmer');
    for (const x of [-1.12, -0.96, -0.8, -0.64, -0.48]) shopCylinder(building, materials.goldLight, [0.065, 0.025, 0.065], [x, 1.46, 2.69], 'espresso control button').rotation.x = Math.PI / 2;
    for (const x of [-1.02, -0.53]) {
      shopCylinder(building, materials.frame, [0.23, 0.09, 0.23], [x, 1.17, 2.68], 'espresso group head');
      cafeCup(building, x, 1.105, 2.78, 0.18);
    }
    shopCylinder(building, materials.steel, [0.035, 0.28, 0.035], [-0.32, 1.15, 2.65], 'espresso steam wand');
    box(building, materials.white, [0.6, 0.035, 0.4], [0.32, 1.035, 2.27], 'pastry tray');
    for (const x of [0.15, 0.35, 0.52]) shopCylinder(building, materials.goldLight, [0.15, 0.12, 0.15], [x, 1.11, 2.27], 'cafe pastry');
    cafeCup(building, 0.25, 1.105, 2.83, 0.18);
    box(building, materials.frame, [4.6, 1.25, 0.06], [0, 2.5, -8.54], 'cafe menu board');
    sign(building, 'COFFEE', 0, 2.75, -8.49, 3.6, 0.46);
    for (const y of [2.15, 2.35]) box(building, materials.white, [3.1, 0.04, 0.03], [0, y, -8.48], 'menu lettering');
    for (const [z, color] of [[-6, materials.blue], [-3, materials.green], [0, materials.red]]) {
      box(building, materials.bronze, [0.06, 0.8, 1.15], [-3.14, 2.4, z], 'cafe wall picture');
      box(building, color, [0.025, 0.62, 0.97], [-3.097, 2.4, z], 'cafe wall artwork');
      box(building, materials.white, [0.012, 0.07, 0.65], [-3.078, 2.4, z], 'cafe artwork detail');
    }
  } else if (variant === 'studio') {
    shopSolid(building, colliders, materials.stone, [0.8, 1.4, 6.8], [-2.65, 0.75, -3.9], 'studio storage');
    colliders[colliders.length - 1].maxX = -2.2;
    for (let i = 0; i < 7; i += 1) {
      box(building, [materials.red, materials.blue, materials.green, materials.goldLight][i % 4], [0.05, 0.8, 0.68], [-2.225, 1.05, -6.75 + i * 0.95], 'studio material sample');
    }
    for (const x of [-1.35, 0.55]) for (const z of [2.0, 3.0]) box(building, materials.frame, [0.12, 0.9, 0.12], [x, 0.48, z], 'studio worktable leg');
    shopSolid(building, colliders, materials.bronze, [2.25, 0.08, 1.25], [-0.4, 0.97, 2.5], 'studio worktable');
    box(building, materials.white, [0.9, 0.03, 0.65], [-0.9, 1.03, 2.48], 'studio drawing paper');
    box(building, materials.blue, [0.44, 0.08, 0.32], [0.2, 1.08, 2.4], 'studio tool case');
    shopSolid(building, colliders, materials.plaster, [1.1, 0.75, 1.1], [-1.1, 0.4, -4.7], 'studio display plinth');
    shopCylinder(building, materials.blue, [0.42, 0.85, 0.42], [-1.1, 1.2, -4.7], 'studio display sculpture');
    for (const [x, color] of [[-1.6, materials.blue], [0, materials.red], [1.6, materials.green]]) {
      box(building, materials.frame, [1.25, 1.5, 0.08], [x, 2.3, -8.53], 'studio framed canvas');
      box(building, color, [1.05, 1.3, 0.04], [x, 2.3, -8.47], 'studio artwork');
      box(building, materials.white, [0.75, 0.12, 0.025], [x, 2.4, -8.44], 'studio artwork detail');
    }
  }
}

const rowhouseFlightShapes = new Map();
function rowhouse(variant, coastal = false) {
  const group = new THREE.Group();
  const width = 22, depth = 20;
  box(group, materials.frame, [width, 0.04, depth], [0, -0.025, 0], 'shop foundation');
  const facades = [materials.brick, materials.plaster, materials.brickDark];
  const awnings = { market: [materials.green, materials.blue, materials.darkRed], cafe: [materials.blue, materials.darkRed, materials.green], studio: [materials.bronze, materials.green, materials.blue] }[variant];
  const displayGlass = [];
  const colliders = [
    { minX: -10.525, maxX: -3.675, minZ: -8.7, maxZ: 8.7, kind: 'building' },
    { minX: 3.675, maxX: 10.525, minZ: -8.7, maxZ: 8.7, kind: 'building' },
    { minX: -3.425, maxX: -3.185, minZ: -8.7, maxZ: 8.7, kind: 'building' },
    { minX: 3.185, maxX: 3.425, minZ: -8.7, maxZ: 8.7, kind: 'building' },
    { minX: -3.425, maxX: 3.425, minZ: -8.82, maxZ: -8.58, kind: 'building' },
    { minX: -3.425, maxX: 1.2, minZ: 8.58, maxZ: 8.82, kind: 'building' },
    { minX: 3.0, maxX: 3.425, minZ: 8.58, maxZ: 8.82, kind: 'building' },
  ];
  if (variant === 'cafe') {
    colliders[2].maxX = -3.159;
    colliders[3].minX = 3.159;
  }
  for (let unit = 0; unit < 3; unit += 1) {
    const building = new THREE.Group();
    building.position.x = (unit - 1) * 7.1;
    const h = 10.9 + (unit === 1 ? 0.8 : 0);
    if (unit === 1) {
      shell(building, 6.85, 17.4, 3.75, h - 3.45, facades[unit]);
      for (const x of [-3.305, 3.305]) box(building, variant === 'cafe' ? cafeWall : materials.plaster, [0.24, 3.75, 17.4], [x, 1.875, 0], 'market side wall');
      box(building, variant === 'cafe' ? cafeWall : materials.plaster, [6.85, 3.75, 0.24], [0, 1.875, -8.7], 'market rear wall');
      box(building, variant === 'cafe' ? cafeFloor : materials.stone, [6.85, 0.02, 17.2], [0, 0.005, 0], 'market floor');
      box(building, materials.plaster, [6.85, 0.12, 17.4], [0, 3.69, 0], 'market ceiling');
      box(building, materials.frame, [4.625, 0.28, 0.24], [-1.1125, 0.14, 8.7], 'market window sill');
      box(building, materials.frame, [4.625, 0.3, 0.24], [-1.1125, 3.6, 8.7], 'market window header');
      box(building, materials.shopGlass, [4.35, 3.0, 0.04], [-1.1125, 1.9, 8.82], 'market glazing');
      for (const x of [-3.28, -1.1, 1.2, 3.0]) box(building, materials.frame, [0.12, 3.3, 0.14], [x, 1.8, 8.76], 'market storefront post');
      box(building, materials.frame, [0.425, 3.75, 0.24], [3.2125, 1.875, 8.7], 'market entrance pier');
      box(building, materials.frame, [1.8, 0.34, 0.24], [2.1, 3.58, 8.7], 'market entrance header');
      shopInterior(building, colliders, variant);
      for (const z of [-5, 1, 6]) box(building, materials.goldLight, [2.8, 0.035, 0.12], [0, 3.61, z], 'market ceiling lights');
    } else {
      shell(building, 6.85, 17.4, 3.75, h - 3.45, facades[unit]);
      shell(building, 6.85, 16.5, -0.005, 3.755, facades[unit]).position.z = -0.45;
      for (const x of [-3.25, 3.25]) box(building, surfaces.get(facades[unit]), [0.35, 3.75, 0.9], [x, 1.875, 8.25], 'storefront side return');
      addDisplayShop(building, displayShops[variant][unit === 0 ? 0 : 1], { box, materials, sign });
      displayGlass.push({ x: (unit - 1) * 7.1 - 0.91, y: 1.92, z: 8.75, sx: 4.08, sy: 2.84, sz: 0.025 });
    }
    windows(building, 6.85, 17.4, 4.2, 2, 3.1, 2, 5, unit * 5);
    floorBands(building, 6.85, 17.4, 4.2, 2, 3.1, materials.stone);
    rearService(building, 8.7, [0]);
    const canopy = box(building, awnings[unit], [6.1, 0.12, 1.25], [0, 3.72, 9.35], 'shop awning');
    canopy.rotation.x = 0.16;
    box(building, awnings[unit], [6.1, 0.28, 0.08], [0, 3.5, 9.94], 'awning valance');
    for (let stripe = -2.5; stripe < 3; stripe += 1) {
      box(building, materials.white, [0.27, 0.29, 0.035], [stripe, 3.5, 9.97], 'awning stripe');
    }
    if (unit === 1 && coastal) box(building, materials.frame, [5.2, 0.62, 0.17], [0, 4.16, 8.78], 'tideline sign backing');
    sign(building, unit === 1 ? (coastal ? 'TIDELINE' : variant.toUpperCase()) : displayShops[variant][unit === 0 ? 0 : 1], 0, 4.16, 8.87, 5.1, 0.58);
    for (const x of [-3.2, 3.2]) box(building, materials.stone, [0.14, 7.1, 0.18], [x, 7.25, 8.8], 'facade pier');
    box(building, materials.stone, [6.95, 0.28, 17.6], [0, h + 0.42, 0], 'roof cornice');
    roofGable(building, 6.6, 17.1, h + 0.55, materials.roof);
    box(building, materials.brickDark, [0.7, 1.15, 0.7], [1.6, h + 2.0, -4], 'chimney');
    group.add(building);
  }
  instances(group, materials.shopGlass, displayGlass, 'shop display glazing');
  if (coastal) addCoastalMarket(group, colliders, { box, materials });
  const flightKey = coastal ? 'coastalMarket' : variant;
  if (!rowhouseFlightShapes.has(flightKey)) rowhouseFlightShapes.set(flightKey, createRowhouseFlightShapes(group));
  const layerColliders = coastal ? [{ minX: -2.6, maxX: 2.6, minY: 3.85, maxY: 4.47, minZ: 8.695, maxZ: 8.865, cameraMinY: 3.85, cameraMaxY: 4.47, flightMaxY: 4.47, kind: 'building', flightSweep: true }] : [];
  return { group, width, depth, height: 14.45, colliders, flightLayers: rowhouseFlightShapes.get(flightKey), layerColliders };
}

let garageFlightShapes;
function garage() {
  const group = new THREE.Group();
  const width = 22, depth = 22, levels = 5, story = 3.05;
  foundation(group, width, depth);
  const slabs = [], columns = [], rails = [], posts = [];
  for (let floor = 0; floor <= levels; floor += 1) slabs.push({ x: 0, y: 0.3 + floor * story, z: 0, sx: 21, sy: 0.25, sz: 20 });
  for (const x of [-9.9, -3.3, 3.3, 9.9]) for (const z of [-9.4, 0, 9.4]) {
    columns.push({ x, y: levels * story / 2 + 0.4, z, sx: 0.55, sy: levels * story, sz: 0.55 });
  }
  for (let floor = 1; floor < levels; floor += 1) {
    const y = 0.42 + floor * story;
    for (const side of [-1, 1]) {
      rails.push({ x: 0, y: y + 1.1, z: side * 9.85, sx: 19.6, sy: 0.12, sz: 0.13 });
      rails.push({ x: side * 10.35, y: y + 1.1, z: 0, sx: 0.13, sy: 0.12, sz: 18.6 });
      for (let p = -8.8; p <= 8.8; p += 2.2) {
        posts.push({ x: p, y: y + 0.58, z: side * 9.85, sx: 0.09, sy: 1.04, sz: 0.09 });
        posts.push({ x: side * 10.35, y: y + 0.58, z: p, sx: 0.09, sy: 1.04, sz: 0.09 });
      }
    }
  }
  instances(group, materials.concrete, slabs, 'parking decks').castShadow = true;
  instances(group, materials.lightConcrete, columns, 'parking columns').castShadow = true;
  instances(group, materials.steel, rails, 'parking safety rails');
  instances(group, materials.steel, posts, 'parking rail posts');
  box(group, materials.frame, [20.0, 1.1, 0.2], [0, 2.95, 9.95], 'parking entrance header');
  sign(group, 'PARKING', 0, 3.1, 10.1, 5, 0.55);
  const ramps = [];
  for (let floor = 0; floor < levels; floor += 1) {
    ramps.push({ x: 7.7, y: 0.425 + floor * story + story / 2, z: 0, sx: 2.8, sy: 0.15, sz: Math.hypot(10, story), rx: (floor % 2 ? 1 : -1) * Math.atan(story / 10) });
  }
  instances(group, materials.concrete, ramps, 'parking ramps').castShadow = true;
  const cars = [], carWindows = [];
  for (let floor = 1; floor < levels; floor += 1) for (const x of [-6.6, -1.8, 3.0]) {
    const y = 0.975 + floor * story;
    cars.push({ x, y, z: 5, sx: 2.0, sy: 0.7, sz: 3.5 });
    carWindows.push({ x, y: y + 0.54, z: 5, sx: 1.8, sy: 0.45, sz: 1.7 });
  }
  instances(group, materials.blue, cars, 'parked cars');
  instances(group, materials.glass, carWindows, 'parked car cabins');
  const wheels = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.28, 0.28, 0.22, 12), materials.frame, cars.length * 4);
  let wheelIndex = 0;
  for (const car of cars) for (const dx of [-0.9, 0.9]) for (const dz of [-1.05, 1.05]) {
    matrixObject.position.set(car.x + dx, car.y - 0.27, car.z + dz);
    matrixObject.rotation.set(0, 0, Math.PI / 2);
    matrixObject.scale.set(1, 1, 1);
    matrixObject.updateMatrix();
    wheels.setMatrixAt(wheelIndex++, matrixObject.matrix);
  }
  wheels.name = 'parked car wheels';
  wheels.instanceMatrix.needsUpdate = true;
  group.add(wheels);
  if (!garageFlightShapes) garageFlightShapes = createGarageFlightShapes(group);
  return { group, width, depth, height: 15.75, flightLayers: garageFlightShapes };
}

let industrialFlightLayers;
function industrial() {
  const group = new THREE.Group();
  const width = 28, depth = 22;
  foundation(group, width, depth);
  shell(group, 26.2, 19.6, 0.3, 8, materials.brickDark);
  windows(group, 26.2, 19.6, 4.1, 1, 3, 9, 6, 12);
  box(group, materials.steel, [26.5, 0.25, 19.9], [0, 8.45, 0], 'factory roof');
  for (let x = -10; x <= 10; x += 5) {
    const raised = box(group, materials.steel, [4, 1.35, 8], [x, 9.2, -1], 'roof monitor');
    raised.rotation.z = 0.08;
    box(group, materials.glassAlt, [3.5, 0.7, 0.06], [x, 9.4, 3.03], 'clerestory');
  }
  entrance(group, 9.8, 3.4, false);
  sign(group, 'CITY WORKS', 0, 7.55, 9.86, 6.5, 0.7);
  rearService(group, 9.8, [-9, 0, 9]);
  for (const x of [-8.7, 8.7]) {
    box(group, materials.frame, [6.1, 4.5, 0.18], [x, 2.55, 9.9], 'loading bay');
    box(group, materials.steel, [5.75, 4.2, 0.08], [x, 2.55, 10.01], 'roller shutter');
    for (let y = 0.8; y < 4.5; y += 0.45) box(group, materials.frame, [5.7, 0.035, 0.035], [x, y, 10.07]);
  }
  for (const [x, z, height] of [[-10, -6, 16], [9, -6, 13.5]]) {
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.75, height, 16), materials.brick);
    chimney.position.set(x, height / 2 + 7.9, z);
    chimney.name = 'factory stack';
    group.add(chimney);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.25, 16), materials.frame);
    cap.position.set(x, height + 8, z);
    group.add(cap);
  }
  if (!industrialFlightLayers) industrialFlightLayers = createIndustrialFlightLayers(group);
  return { group, width, depth, height: 24.2, flightLayers: industrialFlightLayers };
}

export const detailedBuildingFactories = {
  residential, hotel, hospital, mall,
  hotelHarbor: () => hotel('harbor'),
  hotelPark: () => hotel('park'),
  hotelParkCoastal: () => hotel('park', true),
  residentialGarden: () => residential('garden'),
  residentialRiver: () => residential('river'),
  residentialRiverCoastal: () => residential('river', true),
  rowhouse: () => rowhouse('market'),
  rowhouseCoastalMarket: () => rowhouse('market', true),
  rowhouseCafe: () => rowhouse('cafe'),
  rowhouseStudio: () => rowhouse('studio'),
  garage, industrial,
};
