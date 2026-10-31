import * as THREE from 'three';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const ROUND = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const LEAF = new THREE.SphereGeometry(0.5, 10, 7);
const GABLE = new THREE.BufferGeometry();
GABLE.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0, 0.5, 0], 3));
GABLE.computeVertexNormals();
const PAVING_HALF = 12.5, FLOOR_HALF = 10.8;
const PAVING_TOP = 0.05, FLOOR_TOP = 0.105;
const M = {
  paving: new THREE.MeshStandardMaterial({ color: 0xaab7ad, roughness: 0.95 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xd6d6c6, roughness: 0.88 }),
  grout: new THREE.MeshStandardMaterial({ color: 0xaeb9ae, roughness: 0.9 }),
  stone: new THREE.MeshStandardMaterial({ color: 0xbac5bb, roughness: 0.83 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x334d4a, roughness: 0.48, metalness: 0.46 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xa2b6ae, roughness: 0.38, metalness: 0.68 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xb5ded2, transparent: true, opacity: 0.17, depthWrite: false, side: THREE.DoubleSide, roughness: 0.2 }),
  roofGlass: new THREE.MeshStandardMaterial({ color: 0xc3e3d9, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, roughness: 0.18 }),
  soil: new THREE.MeshStandardMaterial({ color: 0x584b38, roughness: 1 }),
  sand: new THREE.MeshStandardMaterial({ color: 0xc5b08a, roughness: 1 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x8a6d50, roughness: 0.88 }),
  bark: new THREE.MeshStandardMaterial({ color: 0x76614a, roughness: 1 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x47775c, roughness: 0.96 }),
  leafLight: new THREE.MeshStandardMaterial({ color: 0x719b6b, roughness: 0.96 }),
  cactus: new THREE.MeshStandardMaterial({ color: 0x5d8b6c, roughness: 0.97 }),
  flower: new THREE.MeshStandardMaterial({ color: 0xd79382, roughness: 0.9 }),
  flowerLight: new THREE.MeshStandardMaterial({ color: 0xe9d3a7, roughness: 0.9 }),
  water: new THREE.MeshStandardMaterial({ color: 0x5da5a0, roughness: 0.23, metalness: 0.36 }),
  panel: new THREE.MeshStandardMaterial({ color: 0x3b8b82, emissive: 0x40aaa2, emissiveIntensity: 0.28, roughness: 0.55 }),
  lamp: new THREE.MeshStandardMaterial({ color: 0xf0ecd5, emissive: 0xe6e2b9, emissiveIntensity: 0.2, roughness: 0.5 }),
};
let signMaterial;

export function setEcoPavilionLighting(night) {
  M.panel.emissiveIntensity = 0.28 + night * 0.9;
  M.lamp.emissiveIntensity = 0.2 + night * 1.1;
  if (signMaterial) signMaterial.emissiveIntensity = 0.12 + night * 0.65;
}

function builder(group) {
  const batches = new Map(), colliders = [], object = new THREE.Object3D();
  function part(geometry, material, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry);
    if (!materials.has(material)) materials.set(material, []);
    object.position.set(x, y, z);
    object.rotation.set(rx, ry, rz);
    object.scale.set(w, h, d);
    object.updateMatrix();
    materials.get(material).push(object.matrix.clone());
  }
  const box = (m, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) => part(BOX, m, x, y, z, w, h, d, rx, ry, rz);
  const round = (m, x, y, z, w, h, d) => part(ROUND, m, x, y, z, w, h, d);
  const leaf = (m, x, y, z, w, h, d, rz = 0) => part(LEAF, m, x, y, z, w, h, d, 0, 0, rz);
  const gable = (m, x, y, z, w, h) => part(GABLE, m, x, y, z, w, h, 1);
  const solid = (x, z, w, d, top) => colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, kind: 'building', cameraMaxY: top, flightMaxY: top });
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
  return { box, round, leaf, gable, solid, finish };
}

function signs(group) {
  if (!signMaterial) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 192;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('生态展览馆标识无法创建：Canvas 2D 不可用');
    ctx.fillStyle = '#29483f';
    ctx.fillRect(0, 0, 1024, 192);
    ctx.fillStyle = '#b5dbaf';
    ctx.fillRect(26, 28, 8, 136);
    ctx.font = 'bold 70px sans-serif';
    ctx.fillText('ECO PAVILION', 65, 94);
    ctx.fillStyle = '#dae7d5';
    ctx.font = '27px sans-serif';
    ctx.fillText('NATURE  /  TECHNOLOGY  /  CITY', 68, 149);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    signMaterial = new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.12, roughness: 0.75 });
  }
  const geometry = new THREE.PlaneGeometry(7.2, 1.35);
  for (const z of [-10.95, 10.95]) {
    const sign = new THREE.Mesh(geometry, signMaterial);
    sign.name = 'eco pavilion sign';
    sign.position.set(0, 5.52, z);
    sign.rotation.y = z < 0 ? Math.PI : 0;
    group.add(sign);
  }
}

function architecture(b) {
  b.box(M.paving, 0, PAVING_TOP / 2, 0, PAVING_HALF * 2, PAVING_TOP, PAVING_HALF * 2);
  b.box(M.floor, 0, FLOOR_TOP - 0.04, 0, FLOOR_HALF * 2, 0.08, FLOOR_HALF * 2);
  for (const i of [-9, -6, -3, 0, 3, 6, 9]) {
    b.box(M.grout, i, 0.111, 0, 0.025, 0.008, 21.4);
    b.box(M.grout, 0, 0.111, i, 21.4, 0.008, 0.025);
  }
  for (const side of [-1, 1]) {
    const x = side * 10.8;
    b.box(M.glass, x, 3.35, 0, 0.1, 6.45, 21.6);
    b.box(M.stone, x, 0.35, 0, 0.3, 0.7, 21.6);
    b.solid(x, 0, 0.3, 21.6, 6.65);
    for (const z of [-10.8, -8.1, -5.4, -2.7, 0, 2.7, 5.4, 8.1, 10.8]) b.box(M.frame, x, 3.35, z, 0.22, 6.6, 0.18);
    b.box(M.frame, x, 6.65, 0, 0.28, 0.25, 21.9);
    b.box(M.metal, x, 3.0, 0, 0.2, 0.1, 21.5);
  }
  for (const side of [-1, 1]) {
    const z = side * 10.8;
    for (const x of [-6.6, 6.6]) {
      b.box(M.glass, x, 3.35, z, 8.4, 6.45, 0.1);
      b.box(M.stone, x, 0.35, z, 8.4, 0.7, 0.3);
      b.solid(x, z, 8.4, 0.3, 10.55);
      for (const dx of [-4.2, -1.4, 1.4, 4.2]) b.box(M.frame, x + dx, 3.35, z, 0.18, 6.6, 0.22);
    }
    b.box(M.frame, 0, 4.4, z, 4.8, 0.22, 0.22);
    b.box(M.glass, 0, 5.5, z, 4.8, 2.0, 0.1);
    b.box(M.frame, 0, 6.65, z, 21.9, 0.25, 0.28);
    b.gable(M.glass, 0, 9.15, z, 21.6, 5);
    b.box(M.frame, 0, 9.15, z, 0.15, 5, 0.18);
    for (const x of [-5.4, 5.4]) b.box(M.frame, x, 7.9, z, 0.15, 2.5, 0.18);
    b.box(M.metal, 0, 4.5, side * 11.55, 5.5, 0.15, 1.8);
    b.box(M.lamp, 0, 4.38, side * 11.65, 4.7, 0.04, 0.08);
  }
  const angle = Math.atan2(5, 10.8), length = Math.hypot(10.8, 5);
  for (const side of [-1, 1]) {
    const x = side * 5.4, y = 9.15, tilt = -side * angle;
    b.box(M.roofGlass, x, y, 0, length, 0.09, 21.6, 0, 0, tilt);
    for (const z of [-10.8, -8.1, -5.4, -2.7, 0, 2.7, 5.4, 8.1, 10.8]) b.box(M.frame, x, y + 0.07, z, length, 0.14, 0.18, 0, 0, tilt);
    for (const fraction of [0.25, 0.5, 0.75]) {
      const px = side * (10.8 * fraction), py = 11.65 - 5 * fraction;
      b.box(M.metal, px, py + 0.05, 0, 0.12, 0.12, 21.6);
    }
  }
  b.box(M.frame, 0, 11.65, 0, 0.3, 0.3, 22);
  for (const z of [-7.8, -2.6, 2.6, 7.8]) b.box(M.lamp, 0, 10.9, z, 3.8, 0.07, 0.14);
  // A roof-mounted climate sensor and solar-powered ventilation housing.
  b.box(M.frame, 0, 11.95, 0, 2.6, 0.5, 2.6);
  b.box(M.panel, 0, 12.23, 0, 2.3, 0.08, 2.3);
  b.round(M.metal, 0, 12.65, 0, 0.1, 0.8, 0.1);
  b.round(M.lamp, 0, 13.08, 0, 0.28, 0.16, 0.28);
}

function exhibits(b) {
  for (const x of [-6.25, 6.25]) for (const z of [-5.2, 5.2]) {
    b.box(M.stone, x, 0.38, z, 4.6, 0.75, 4.2);
    b.box(x < 0 && z < 0 ? M.sand : M.soil, x, 0.78, z, 4.25, 0.08, 3.85);
    b.solid(x, z, 4.6, 4.2, x > 0 && z < 0 ? 0.87 : 0.82);
    const displayX = Math.sign(x) * 3.62;
    b.box(M.frame, displayX, 0.8, z, 0.45, 1.55, 0.55);
    b.box(M.panel, displayX, 1.62, z, 0.72, 0.13, 0.85, 0, 0, Math.sign(x) * 0.15);
    b.solid(displayX, z, 0.72, 0.85, 1.74);
  }
  // Tropical bed: a small branching tree and broad understorey leaves.
  b.round(M.bark, -6.25, 2.1, 5.15, 0.32, 2.65, 0.32);
  for (const [dx, dy, dz] of [[0, 0, 0], [-0.8, -0.3, 0.3], [0.8, -0.4, -0.25], [0.1, -0.25, 0.8], [-0.2, -0.5, -0.8]]) {
    b.leaf(M.leaf, -6.25 + dx, 3.9 + dy, 5.15 + dz, 2.2, 1.3, 1.7, dx * 0.3);
  }
  for (const x of [-7.75, -4.75]) for (const z of [4, 6.4]) {
    b.round(M.leaf, x, 1.16, z, 0.08, 0.65, 0.08);
    for (const side of [-1, 1]) b.leaf(M.leafLight, x + side * 0.25, 1.42, z, 0.7, 0.22, 0.3, side * 0.55);
  }
  // Seasonal flowers in the second display bed.
  for (const x of [4.8, 5.75, 6.7, 7.65]) for (const z of [4, 5.2, 6.4]) {
    b.round(M.leaf, x, 1.08, z, 0.07, 0.55, 0.07);
    b.leaf((Math.round(x * 10 + z * 10) % 2) ? M.flower : M.flowerLight, x, 1.42, z, 0.46, 0.3, 0.46);
    b.leaf(M.leafLight, x + 0.18, 1.0, z, 0.42, 0.16, 0.22, 0.4);
  }
  // A dry-climate bed with distinct columnar and barrel cacti.
  for (const [x, z, height] of [[-7.4, -5.9, 2.0], [-6.4, -4.5, 1.25], [-5.2, -5.6, 1.7]]) {
    b.round(M.cactus, x, 0.8 + height / 2, z, 0.55, height, 0.55);
    b.leaf(M.cactus, x, 0.8 + height, z, 0.55, 0.5, 0.55);
    for (const side of [-1, 1]) {
      b.box(M.cactus, x + side * 0.38, 1.35, z, 0.55, 0.22, 0.22);
      b.round(M.cactus, x + side * 0.58, 1.62, z, 0.25, 0.7, 0.25);
    }
  }
  for (const x of [-7.8, -5.65]) b.leaf(M.cactus, x, 1.05, -4, 0.8, 0.55, 0.8);
  // Recirculating hydroponic display: troughs, plants, pipe and a water basin.
  b.box(M.water, 6.25, 0.84, -5.2, 3.95, 0.06, 3.55);
  for (const x of [5, 7.5]) for (const z of [-6.5, -3.9]) b.box(M.metal, x, 1.8, z, 0.12, 2.0, 0.12);
  for (const y of [1.35, 2.3]) for (const z of [-6.15, -4.25]) {
    b.box(M.stone, 6.25, y, z, 3.2, 0.18, 0.55);
    for (const x of [4.95, 5.6, 6.25, 6.9, 7.55]) {
      b.leaf(M.leafLight, x, y + 0.23, z, 0.48, 0.4, 0.46);
      b.leaf(M.leaf, x, y + 0.32, z, 0.24, 0.35, 0.25);
    }
  }
  b.box(M.metal, 8.1, 1.1, -5.2, 0.12, 0.12, 3.3);
  for (const side of [-1, 1]) {
    const x = side * 9.55;
    b.box(M.wood, x, 0.48, 0, 1.0, 0.16, 3);
    b.box(M.frame, x, 0.26, -1.1, 0.7, 0.45, 0.12);
    b.box(M.frame, x, 0.26, 1.1, 0.7, 0.45, 0.12);
    b.solid(x, 0, 1.0, 3, 0.56);
  }
}

export function ecoPavilionGround(x, z) {
  if (Math.abs(x) > PAVING_HALF || Math.abs(z) > PAVING_HALF) return null;
  return Math.abs(x) <= FLOOR_HALF && Math.abs(z) <= FLOOR_HALF ? FLOOR_TOP : PAVING_TOP;
}

function roofShelters() {
  const shelters = [];
  for (const side of [-1, 1]) for (let i = 0; i < 16; i += 1) {
    const near = i * FLOOR_HALF / 16, far = (i + 1) * FLOOR_HALF / 16;
    const top = 11.65 - 5 * near / FLOOR_HALF + 0.05;
    shelters.push({ x: side * (near + far) / 2, y: top / 2, z: 0, w: far - near, h: top, d: 21.6 });
  }
  for (const side of [-1, 1]) shelters.push({ x: 0, y: 4.575 / 2, z: side * 11.55, w: 5.5, h: 4.575, d: 1.8 });
  return shelters;
}

export function createEcoPavilion() {
  const group = new THREE.Group();
  group.name = 'Eco Pavilion';
  const b = builder(group);
  architecture(b);
  exhibits(b);
  signs(group);
  const light = new THREE.PointLight(0xe3f1d4, 65, 28, 2);
  light.name = 'eco pavilion light';
  light.position.set(0, 7.3, 0);
  group.add(light);
  const routes = [
    [{ x: 0, z: 15.8 }, { x: 0, z: 5.2 }, { x: -2.55, z: 5.2 }],
    [{ x: 0, z: -15.8 }, { x: 0, z: -5.2 }, { x: 2.55, z: -5.2 }],
  ].map((points) => ({ points, capacity: 1, pauseEnd: 8 }));
  const entrances = [-1, 1].map((side) => ({ axis: 'z', side, offset: 10.8, width: 4.6 }));
  return { group, colliders: b.finish(), routes, entrances, shelters: roofShelters(), width: 25, depth: 25, height: 13.2 };
}

export function createEcoPavilionProxy() {
  const part = (shape, palette, x, y, z, w, h, d) => ({ shape, palette, x, y, z, w, h, d });
  return [
    part('box', 'forecourt', 0, 0.03, 0, 25, 0.06, 25),
    part('box', 'glass', 0, 3.35, 0, 21.6, 6.7, 21.6),
    part('gable', 'glass', 0, 9.15, 0, 21.6, 5, 21.6),
    part('box', 'roof', 0, 11.65, 0, 0.3, 0.3, 22),
    part('box', 'roof', 0, 11.95, 0, 2.6, 0.5, 2.6),
    part('box', 'innovationAccent', 0, 12.23, 0, 2.3, 0.08, 2.3),
  ];
}
