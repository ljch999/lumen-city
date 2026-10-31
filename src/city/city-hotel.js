import * as THREE from 'three';
import { HOTEL_SKY_HEIGHT } from './hotel-sky-lift.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const ROUND = new THREE.CylinderGeometry(0.5, 0.5, 1, 40);
const TOWER_SHELL = [
  new THREE.CylinderGeometry(0.5, 0.5, 1, 20, 1, true, 0, 2.7),
  new THREE.CylinderGeometry(0.5, 0.5, 1, 20, 1, true, 3.1, Math.PI * 2 - 3.1),
];
const M = {
  paving: new THREE.MeshStandardMaterial({ color: 0xa5b0a9, roughness: 0.94 }),
  stone: new THREE.MeshStandardMaterial({ color: 0xd6c9b6, roughness: 0.72 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xe4ddd0, roughness: 0.68 }),
  grout: new THREE.MeshStandardMaterial({ color: 0xa59f93, roughness: 0.88 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x293c40, roughness: 0.62, metalness: 0.3 }),
  bronze: new THREE.MeshStandardMaterial({ color: 0x9a8060, roughness: 0.45, metalness: 0.7 }),
  tower: new THREE.MeshStandardMaterial({ color: 0x36555c, roughness: 0.35, metalness: 0.38, side: THREE.DoubleSide }),
  window: new THREE.MeshStandardMaterial({ color: 0x658a89, roughness: 0.3, metalness: 0.48 }),
  litWindow: new THREE.MeshStandardMaterial({ color: 0xc4b297, emissive: 0xd5a96b, emissiveIntensity: 0, roughness: 0.4, metalness: 0.28 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xa3d2c9, transparent: true, opacity: 0.24, depthWrite: false, roughness: 0.22, side: THREE.DoubleSide }),
  wood: new THREE.MeshStandardMaterial({ color: 0x745948, roughness: 0.82 }),
  upholstery: new THREE.MeshStandardMaterial({ color: 0x6e817a, roughness: 0.95 }),
  rug: new THREE.MeshStandardMaterial({ color: 0x81948a, roughness: 1 }),
  artwork: new THREE.MeshStandardMaterial({ color: 0x416c6b, roughness: 0.7 }),
  foliage: new THREE.MeshStandardMaterial({ color: 0x617e60, roughness: 1 }),
  light: new THREE.MeshStandardMaterial({ color: 0xffe9c0, emissive: 0xffc980, emissiveIntensity: 0.25, roughness: 0.45 }),
};

export function setHotelLighting(night) {
  M.litWindow.emissiveIntensity = night * 0.48;
  M.light.emissiveIntensity = 0.25 + night * 0.9;
}

function builder(group) {
  const batches = new Map(), colliders = [], object = new THREE.Object3D();
  function part(geometry, material, x, y, z, w, h, d, yaw = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry);
    if (!materials.has(material)) materials.set(material, []);
    object.position.set(x, y, z);
    object.rotation.set(0, yaw, 0);
    object.scale.set(w, h, d);
    object.updateMatrix();
    materials.get(material).push(object.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d, yaw = 0) => part(BOX, material, x, y, z, w, h, d, yaw);
  const round = (material, x, y, z, w, h, d) => part(ROUND, material, x, y, z, w, h, d);
  const shell = (material, x, y, z, w, h, d) => TOWER_SHELL.forEach((geometry) => part(geometry, material, x, y, z, w, h, d));
  const solid = (x, z, w, d, height) => colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, kind: 'building', cameraMaxY: height, flightMaxY: height });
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
  return { box, round, shell, solid, finish };
}

function signs(group) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('酒店标识无法创建：Canvas 2D 不可用');
  ctx.fillStyle = '#304446';
  ctx.fillRect(0, 0, 1024, 256);
  ctx.fillStyle = '#d7b781';
  ctx.fillRect(31, 28, 8, 200);
  ctx.font = 'bold 95px sans-serif';
  ctx.fillText('AURORA HOTEL', 75, 130);
  ctx.fillStyle = '#e2d7c3';
  ctx.font = '30px sans-serif';
  ctx.fillText('LUMEN CITY  /  STAY & DISCOVER', 79, 194);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({ map: texture });
  const geometry = new THREE.PlaneGeometry(7.4, 1.55);
  for (const [x, z, angle] of [[0, 9.49, 0], [0, -9.49, Math.PI], [10.46, 0, Math.PI / 2], [-10.46, 0, -Math.PI / 2]]) {
    const sign = new THREE.Mesh(geometry, material);
    sign.position.set(x, 4.87, z);
    sign.rotation.y = angle;
    group.add(sign);
  }
}

function lobby(b) {
  b.box(M.paving, 0, 0.025, 0, 23, 0.05, 23);
  b.box(M.floor, 0, 0.06, 0, 20.6, 0.06, 18.7);
  for (const x of [-7.5, -2.5, 2.5, 7.5]) b.box(M.grout, x, 0.095, 0, 0.035, 0.012, 18.5);
  for (const z of [-7.5, -2.5, 2.5, 7.5]) b.box(M.grout, 0, 0.095, z, 20.4, 0.012, 0.035);
  b.box(M.stone, -4.85, 6.1, 0, 11.3, 0.28, 19.2);
  b.box(M.stone, 6.85, 6.1, 0, 7.3, 0.28, 19.2);
  b.box(M.stone, 2, 6.1, 1.4, 2.4, 0.28, 16.4);
  b.box(M.stone, 2, 6.1, -9.3, 2.4, 0.28, 0.6);
  for (const side of [-1, 1]) {
    for (const x of [-6.45, 6.45]) {
      b.box(M.glass, x, 2.8, side * 9.35, 7.7, 5.5, 0.1);
      b.solid(x, side * 9.35, 7.7, 0.2, 5.6);
      for (const dx of [-3.8, 0, 3.8]) b.box(M.dark, x + dx, 2.8, side * 9.38, 0.12, 5.6, 0.16);
    }
    for (const z of [-6.1, 6.1]) {
      b.box(M.glass, side * 10.3, 2.8, z, 0.1, 5.5, 6.5);
      b.solid(side * 10.3, z, 0.2, 6.5, 5.6);
      for (const dz of [-3.2, 0, 3.2]) b.box(M.dark, side * 10.33, 2.8, z + dz, 0.16, 5.6, 0.12);
    }
    b.box(M.dark, 0, 5.7, side * 9.35, 20.8, 0.45, 0.25);
    b.box(M.dark, side * 10.3, 5.7, 0, 0.25, 0.45, 18.8);
    b.box(M.stone, 0, 3.8, side * 10.28, 8.6, 0.2, 2.2);
    b.box(M.light, 0, 3.67, side * 10.3, 8.1, 0.06, 0.12);
    b.box(M.stone, side * 10.85, 3.8, 0, 1.25, 0.2, 8.5);
    b.box(M.light, side * 11.22, 3.67, 0, 0.06, 0.06, 8.0);
    for (const x of [-2.55, 2.55]) b.box(M.bronze, x, 2.35, side * 9.4, 0.13, 4.7, 0.18);
    for (const z of [-2.8, 2.8]) b.box(M.bronze, side * 10.36, 2.35, z, 0.18, 4.7, 0.13);
  }

  b.box(M.wood, -6.2, 0.72, -5.9, 5.2, 1.42, 1.4);
  b.box(M.stone, -6.2, 1.47, -5.9, 5.4, 0.12, 1.6);
  b.box(M.light, -6.2, 0.95, -5.16, 3.4, 0.07, 0.06);
  b.box(M.dark, -6.8, 1.75, -5.9, 0.8, 0.45, 0.1);
  b.solid(-6.2, -5.9, 5.4, 1.6, 2.0);
  for (const x of [-7, 7]) {
    b.box(M.stone, x, 2.5, -9.26, 3.45, 5, 0.12);
    b.box(M.dark, x, 1.55, -9.19, 2.8, 3.1, 0.12);
    b.box(M.bronze, x, 3.15, -9.07, 2.9, 0.1, 0.12);
    b.box(M.bronze, x, 1.55, -9.06, 0.08, 3, 0.08);
    b.box(M.light, x + 1.2, 1.35, -9.04, 0.12, 0.18, 0.05);
  }
  for (const z of [-5.8, 5.8]) {
    b.box(M.rug, 6.2, 0.1, z - Math.sign(z) * 0.8, 5.3, 0.012, 3.5);
    b.box(M.upholstery, 6.2, 0.52, z, 4.1, 0.35, 1.15);
    b.box(M.upholstery, 6.2, 1.05, z - Math.sign(z) * 0.46, 4.1, 0.86, 0.24);
    b.box(M.dark, 6.2, 0.26, z, 3.5, 0.45, 0.8);
    b.solid(6.2, z, 4.1, 1.25, 1.5);
    b.round(M.wood, 6.2, 0.54, z - Math.sign(z) * 1.65, 1.6, 0.1, 1.1);
    b.round(M.dark, 6.2, 0.27, z - Math.sign(z) * 1.65, 0.12, 0.5, 0.12);
    b.solid(6.2, z - Math.sign(z) * 1.65, 1.6, 1.1, 0.6);
  }
  b.box(M.wood, -6.4, 0.6, 6.0, 4.0, 0.15, 1.2);
  b.box(M.dark, -6.4, 0.29, 6.0, 3.5, 0.5, 0.8);
  b.solid(-6.4, 6.0, 4.0, 1.2, 0.7);
  for (const z of [-6.1, 6.1]) {
    b.box(M.bronze, -10.18, 3.6, z, 0.09, 2, 3.3);
    b.box(M.artwork, -10.10, 3.6, z, 0.07, 1.75, 3.05);
    b.box(M.light, -10.05, 3.65, z, 0.06, 0.12, 2.6);
    b.box(M.stone, -10.02, 3.6, z - 0.45, 0.05, 1.4, 0.12);
  }
  for (const [x, z] of [[-9.1, -7.9], [9.1, -7.9], [-9.1, 7.9], [9.1, 7.9]]) {
    b.round(M.stone, x, 0.45, z, 1.2, 0.9, 1.2);
    b.round(M.foliage, x, 1.3, z, 1.4, 1, 1.4);
    b.solid(x, z, 1.4, 1.4, 1.8);
  }
  for (const x of [-7.4, 7.4]) for (const z of [-6.8, 6.8]) {
    b.box(M.light, x, 5.9, z, 1.5, 0.05, 0.24);
  }
}

function tower(b) {
  const centerZ = -0.7, rx = 8.7, rz = 7.5;
  const inLiftOpening = (x, z) => x > -0.9 && x < 4.2 && z < -6.8;
  function band(material, y, radiusX, radiusZ, height, depth) {
    const segments = 32, width = Math.PI * (radiusX + radiusZ) / segments + 0.2;
    for (let i = 0; i < segments; i += 1) {
      const angle = i * Math.PI * 2 / segments;
      const x = Math.sin(angle) * radiusX, z = centerZ + Math.cos(angle) * radiusZ;
      if (inLiftOpening(x, z)) continue;
      const yaw = Math.atan2(Math.sin(angle) / radiusX, Math.cos(angle) / radiusZ);
      b.box(material, x, y, z, width, height, depth, yaw);
    }
  }
  b.shell(M.tower, 0, 26.2, centerZ, rx * 2, 40, rz * 2);
  band(M.bronze, 6.2, 8.75, 7.55, 0.25, 0.18);
  for (let floor = 0; floor < 12; floor += 1) {
    const y = 7.9 + floor * 3.2;
    for (let pane = 0; pane < 36; pane += 1) {
      const angle = pane * Math.PI * 2 / 36;
      const x = Math.sin(angle) * (rx + 0.035), z = centerZ + Math.cos(angle) * (rz + 0.035);
      if (inLiftOpening(x, z)) continue;
      const yaw = Math.atan2(Math.sin(angle) / rx, Math.cos(angle) / rz);
      const material = (pane * 17 + floor * 13 + pane * floor) % 19 < 3 ? M.litWindow : M.window;
      b.box(material, x, y, z, 1.24, 2.75, 0.06, yaw);
    }
    band(M.bronze, 6.35 + floor * 3.2, 8.76, 7.56, 0.12, 0.13);
  }
  for (let i = 0; i < 12; i += 1) {
    const angle = i * Math.PI / 6;
    const x = Math.sin(angle) * (rx + 0.1), z = centerZ + Math.cos(angle) * (rz + 0.1);
    const yaw = Math.atan2(Math.sin(angle) / rx, Math.cos(angle) / rz);
    b.box(M.bronze, x, 26.1, z, 0.15, 39.4, 0.3, yaw);
  }
  band(M.stone, 32.4, 9.25, 8.1, 0.2, 0.9);
  band(M.bronze, 33.5, 9.55, 8.35, 0.08, 0.08);
  for (let i = 0; i < 12; i += 1) {
    const angle = i * Math.PI / 6;
    const x = Math.sin(angle) * 9.15, z = centerZ + Math.cos(angle) * 7.95;
    b.round(M.stone, x, 32.74, z, 0.8, 0.5, 0.8);
    b.round(M.foliage, x, 33.15, z, 0.85, 0.6, 0.85);
    b.box(M.bronze, Math.sin(angle) * 9.55, 33.0, centerZ + Math.cos(angle) * 8.35, 0.08, 1.05, 0.08);
  }
  band(M.dark, 46.36, 8.75, 7.55, 0.25, 0.2);
  b.shell(M.glass, 0, 48.6, centerZ, 14.4, 4.3, 12.4);
  b.round(M.bronze, 0, 50.8, centerZ, 14.8, 0.18, 12.8);
  b.round(M.dark, 0, 51.05, centerZ, 13.8, 0.4, 11.8);
  b.box(M.dark, 0, 51.7, centerZ - 2.0, 5.4, 0.9, 3.4);
  for (const x of [-1.6, 0, 1.6]) b.box(M.bronze, x, 52.18, centerZ - 2, 0.1, 0.07, 3.1);
  for (const x of [-5.5, 5.5]) for (const z of [-4.5, 4.5]) {
    b.box(M.bronze, x, 53.1, centerZ + z, 0.18, 4, 0.18);
    b.box(M.light, x, 53.1, centerZ + z, 0.08, 2.5, 0.08);
  }
  b.round(M.dark, 0, 55.16, centerZ, 15.1, 0.22, 13.1);
}

export function createCityHotel() {
  const group = new THREE.Group();
  group.name = 'Aurora Hotel';
  const b = builder(group);
  lobby(b);
  tower(b);
  signs(group);
  const crown = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.012, 8, 48), M.light);
  crown.position.set(0, 55.28, -0.7);
  crown.rotation.x = Math.PI / 2;
  crown.scale.set(14.8, 12.8, 14.8);
  group.add(crown);
  const chandelier = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.065, 8, 32), M.light);
  chandelier.position.set(0, 4.8, 0);
  chandelier.rotation.x = Math.PI / 2;
  group.add(chandelier);
  for (const x of [-1.35, 1.35]) b.box(M.bronze, x, 5.4, 0, 0.04, 1.15, 0.04);
  const light = new THREE.PointLight(0xffdfb4, 55, 20, 2);
  light.name = 'hotel lobby light';
  light.position.set(0, 4.9, 0);
  group.add(light);
  const entrances = [-1, 1].flatMap((side) => [
    { axis: 'x', side, offset: 10.3, width: 5.5 },
    { axis: 'z', side, offset: 9.35, width: 5 },
  ]);
  const shelters = [
    ...[-1, 1].flatMap((side) => [
      { x: 0, y: 3.8, z: side * 10.28, w: 8.6, h: 0.2, d: 2.2 },
      { x: side * 10.85, y: 3.8, z: 0, w: 1.25, h: 0.2, d: 8.5 },
    ]),
    { x: -4.85, y: 6.1, z: 0, w: 11.3, h: 0.28, d: 19.2 },
    { x: 6.85, y: 6.1, z: 0, w: 7.3, h: 0.28, d: 19.2 },
    { x: 2, y: 6.1, z: 1.4, w: 2.4, h: 0.28, d: 16.4 },
    { x: 2, y: 6.1, z: -9.3, w: 2.4, h: 0.28, d: 0.6 },
    { x: 0, y: 51.05, z: -0.5, w: 8.8, h: 0.4, d: 8.4 },
    { x: 2, y: HOTEL_SKY_HEIGHT + 3.35, z: -7.9, w: 2.4, h: 0.16, d: 2.2 },
    { x: 2, y: HOTEL_SKY_HEIGHT + 4.2, z: -5.75, w: 2.4, h: 0.16, d: 2.1 },
  ];
  return { group, colliders: b.finish(), entrances, shelters, width: 23, depth: 23, height: 56.5 };
}

export function createCityHotelProxy() {
  const volume = (shape, palette, x, y, z, w, h, d) => ({ shape, palette, x, y, z, w, h, d });
  return [
    volume('box', 'neutral', 0, 3.1, 0, 20.6, 6.2, 18.7),
    volume('cylinder', 'glass', 0, 26.2, -0.7, 17.4, 40, 15),
    volume('cylinder', 'roof', 0, 32.4, -0.7, 19.4, 0.2, 17),
    ...[-1, 1].map((side) => volume('cylinder', 'foliage', side * 9.15, 33.15, -0.7, 0.85, 0.6, 0.85)),
    volume('cylinder', 'roof', 0, 46.36, -0.7, 17.6, 0.25, 15.2),
    volume('cylinder', 'glass', 0, 48.6, -0.7, 14.4, 4.3, 12.4),
    volume('cylinder', 'roof', 0, 51.05, -0.7, 13.8, 0.4, 11.8),
    volume('box', 'roof', 0, 51.7, -2.7, 5.4, 0.9, 3.4),
    ...[-5.5, 5.5].flatMap((x) => [-4.5, 4.5].map((z) => volume('box', 'roof', x, 53.1, z - 0.7, 0.18, 4, 0.18))),
    volume('cylinder', 'roof', 0, 55.16, -0.7, 15.1, 0.22, 13.1),
    ...[-1, 1].map((side) => volume('box', 'innovationAccent', 0, 3.67, side * 10.3, 8.1, 0.1, 0.12)),
  ];
}
