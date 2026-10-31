import * as THREE from 'three';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const ROUND = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
const LEAF = new THREE.SphereGeometry(0.5, 10, 8);
const M = {
  paving: new THREE.MeshStandardMaterial({ color: 0xa8b1a7, roughness: 0.95 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xc3ad95, roughness: 0.86 }),
  grout: new THREE.MeshStandardMaterial({ color: 0x8c7967, roughness: 0.9 }),
  wall: new THREE.MeshStandardMaterial({ color: 0xd7d0bf, roughness: 0.85, emissive: 0xa99172, emissiveIntensity: 0.02 }),
  stone: new THREE.MeshStandardMaterial({ color: 0xddd5c4, roughness: 0.76 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x263e3e, roughness: 0.49, metalness: 0.4 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x98a6a0, roughness: 0.38, metalness: 0.65 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x946b4d, roughness: 0.8 }),
  upholstery: new THREE.MeshStandardMaterial({ color: 0x54776d, roughness: 0.95 }),
  coffee: new THREE.MeshStandardMaterial({ color: 0x5b4338, roughness: 0.9 }),
  cream: new THREE.MeshStandardMaterial({ color: 0xe8dcc8, roughness: 0.78 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x56836a, roughness: 0.94 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xb8e1d5, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, roughness: 0.2 }),
  glow: new THREE.MeshStandardMaterial({ color: 0xffdfaa, emissive: 0xffbb70, emissiveIntensity: 0.38, roughness: 0.4 }),
  screen: new THREE.MeshStandardMaterial({ color: 0x83c9c0, emissive: 0x45978d, emissiveIntensity: 0.3, roughness: 0.5 }),
};
let signMaterial, menuMaterial;

export function setAuraCafeLighting(night) {
  M.wall.emissiveIntensity = 0.02 + night * 0.13;
  M.glow.emissiveIntensity = 0.38 + night * 1.1;
  M.screen.emissiveIntensity = 0.3 + night * 0.75;
  if (signMaterial) signMaterial.emissiveIntensity = 0.12 + night * 0.7;
}

function builder(group) {
  const buckets = new Map(), colliders = [], object = new THREE.Object3D();
  function part(geometry, material, x, y, z, width, height, depth) {
    if (!buckets.has(geometry)) buckets.set(geometry, new Map());
    const materials = buckets.get(geometry);
    if (!materials.has(material)) materials.set(material, []);
    object.position.set(x, y, z);
    object.rotation.set(0, 0, 0);
    object.scale.set(width, height, depth);
    object.updateMatrix();
    materials.get(material).push(object.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d) => part(BOX, material, x, y, z, w, h, d);
  const round = (material, x, y, z, w, h, d) => part(ROUND, material, x, y, z, w, h, d);
  const leaf = (material, x, y, z, w, h, d) => part(LEAF, material, x, y, z, w, h, d);
  const solid = (x, z, w, d, top) => colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, kind: 'building', cameraMaxY: top, flightMaxY: top });
  function finish() {
    for (const [geometry, materials] of buckets) for (const [material, matrices] of materials) {
      const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
      matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = !material.transparent;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return colliders;
  }
  return { box, round, leaf, solid, finish };
}

function addSign(group) {
  if (!signMaterial) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024; canvas.height = 192;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('咖啡馆标识无法创建：Canvas 2D 不可用');
    ctx.fillStyle = '#294a42'; ctx.fillRect(0, 0, 1024, 192);
    ctx.fillStyle = '#efcc91'; ctx.fillRect(24, 23, 8, 145);
    ctx.font = 'bold 76px sans-serif'; ctx.fillText('AURA  /  CAFE', 60, 96);
    ctx.fillStyle = '#e6eee0'; ctx.font = '26px sans-serif'; ctx.fillText('COFFEE   ·   BAKES   ·   GATHER', 64, 150);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    signMaterial = new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.12, roughness: 0.7 });
  }
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 1.25), signMaterial);
  sign.name = 'Aura cafe sign'; sign.position.set(0, 4.73, 5.25); group.add(sign);
  if (!menuMaterial) {
    const canvas = document.createElement('canvas');
    canvas.width = 640; canvas.height = 400;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('咖啡馆菜单无法创建：Canvas 2D 不可用');
    ctx.fillStyle = '#29423b'; ctx.fillRect(0, 0, 640, 400);
    ctx.fillStyle = '#e9c993'; ctx.font = 'bold 46px sans-serif'; ctx.fillText('AURA  /  MENU', 40, 72);
    ctx.fillStyle = '#e8eee3'; ctx.font = '28px sans-serif';
    ctx.fillText('ESPRESSO   /   POUR OVER', 40, 150);
    ctx.fillText('MATCHA LATTE   /   COLD BREW', 40, 220);
    ctx.fillText('CROISSANT   /   DAILY BAKES', 40, 290);
    ctx.fillStyle = '#b5c9ac'; ctx.font = '22px sans-serif'; ctx.fillText('ROASTED WITH CARE', 40, 355);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    menuMaterial = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.9 });
  }
  const menu = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.9), menuMaterial);
  menu.name = 'Aura cafe menu'; menu.position.set(4.0, 2.35, -9.21); group.add(menu);
}

function architecture(b) {
  b.box(M.paving, 0, -0.02, 0, 24, 0.04, 24);
  b.box(M.floor, 0, 0.005, -2.1, 19.8, 0.01, 14.3);
  for (const z of [-8, -6, -4, -2, 0, 2, 4]) b.box(M.grout, 0, 0.012, z, 19.7, 0.004, 0.018);
  for (const x of [-8, -6, -4, -2, 0, 2, 4, 6, 8]) b.box(M.grout, x, 0.012, -2.1, 0.018, 0.004, 14.2);
  b.box(M.wall, 0, 2.14, -9.35, 20, 4.28, 0.22); b.solid(0, -9.35, 20, 0.22, 4.3);
  for (const side of [-1, 1]) {
    b.box(M.wall, side * 9.95, 2.14, -2.1, 0.22, 4.28, 14.5);
    b.solid(side * 9.95, -2.1, 0.22, 14.5, 4.3);
    for (const z of [-7.2, -3.1, 1.0]) {
      b.box(M.dark, side * 10.08, 2.2, z, 0.05, 2.7, 3.35);
      b.box(M.glass, side * 10.12, 2.2, z, 0.035, 2.5, 3.15);
      b.box(M.metal, side * 10.16, 2.2, z, 0.04, 2.7, 0.06);
    }
    b.box(M.glass, side * 5.95, 1.83, 5.1, 7.9, 3.66, 0.06);
    b.solid(side * 5.95, 5.1, 7.9, 0.18, 4.2);
    b.box(M.dark, side * 5.95, 0.12, 5.1, 7.9, 0.24, 0.2);
    for (const x of [2, 4, 6, 8, 9.9]) b.box(M.dark, side * x, 1.85, 5.13, 0.09, 3.7, 0.14);
    b.box(M.glass, side * 2.05, 1.75, 5.16, 0.28, 3.35, 0.06);
    b.box(M.metal, side * 1.91, 1.75, 5.2, 0.055, 3.35, 0.08);
  }
  b.box(M.dark, 0, 4.05, 5.1, 20.2, 0.55, 0.25);
  b.box(M.stone, 0, 4.39, -2.1, 20.5, 0.22, 14.7);
  b.box(M.dark, 0, 4.55, -2.1, 20.7, 0.12, 14.9);
  b.box(M.wood, 0, 3.86, 7.2, 20.3, 0.16, 4.2);
  for (let x = -9; x <= 9; x += 1.5) b.box(M.dark, x, 3.76, 7.2, 0.07, 0.09, 4.1);
  b.box(M.glow, 0, 3.7, 6.9, 18.8, 0.045, 0.08);
  for (const x of [-9.5, 9.5]) {
    b.box(M.dark, x, 1.9, 8.9, 0.12, 3.8, 0.12);
    b.solid(x, 8.9, 0.12, 0.12, 3.8);
  }
  for (const x of [-7, 0, 7]) for (const z of [-6.5, -1.5, 3]) b.box(M.glow, x, 4.23, z, 1.3, 0.04, 0.16);
  b.box(M.stone, -5.5, 4.81, -7, 4.0, 0.43, 1.0);
  for (const x of [-6.8, -5.8, -4.8, -3.8]) b.leaf(M.leaf, x, 5.12, -7, 0.9, 0.7, 0.8);
}

function chair(b, x, z, backSide = 1, axis = 'z') {
  b.box(M.upholstery, x, 0.48, z, 0.82, 0.12, 0.82);
  b.box(M.upholstery, x + (axis === 'x' ? backSide * 0.37 : 0), 0.75, z + (axis === 'z' ? backSide * 0.37 : 0), axis === 'x' ? 0.1 : 0.82, 0.48, axis === 'x' ? 0.82 : 0.1);
  for (const dx of [-0.3, 0.3]) for (const dz of [-0.3, 0.3]) b.box(M.dark, x + dx, 0.23, z + dz, 0.055, 0.46, 0.055);
  b.solid(x, z, 0.82, 0.82, 1.0);
}

function table(b, x, z, outdoor = false) {
  b.round(outdoor ? M.stone : M.wood, x, 0.76, z, 1.35, 0.12, 1.35);
  b.round(M.dark, x, 0.38, z, 0.12, 0.75, 0.12);
  b.round(M.dark, x, 0.04, z, 0.68, 0.08, 0.68);
  b.solid(x, z, 1.35, 1.35, 0.82);
  b.round(M.cream, x + 0.25, 0.84, z - 0.15, 0.18, 0.13, 0.18);
}

function plant(b, x, z) {
  b.round(M.dark, x, 0.28, z, 0.72, 0.56, 0.72);
  b.box(M.wood, x, 0.95, z, 0.08, 0.8, 0.08);
  for (const [dx, dy, dz] of [[-0.25, 1.4, 0], [0.25, 1.5, 0.1], [0, 1.75, 0], [0.05, 1.4, -0.25]]) b.leaf(M.leaf, x + dx, dy, z + dz, 0.75, 0.62, 0.7);
  b.solid(x, z, 0.75, 0.75, 2.1);
}

function furnishings(b) {
  b.box(M.wood, -5.1, 0.53, -5.9, 5.5, 1.06, 1.4);
  b.box(M.stone, -5.1, 1.09, -5.9, 5.7, 0.1, 1.5);
  b.box(M.glow, -5.1, 0.35, -5.16, 4.5, 0.045, 0.03);
  b.solid(-5.1, -5.9, 5.7, 1.5, 1.15);
  b.box(M.dark, -6.9, 1.34, -5.9, 0.56, 0.45, 0.15);
  b.box(M.screen, -6.9, 1.34, -5.81, 0.46, 0.34, 0.025);
  b.box(M.wood, -5.1, 2.1, -9.18, 6.3, 3.4, 0.12);
  for (const z of [-8.95]) for (const y of [1.6, 2.4, 3.2]) {
    b.box(M.metal, -5.1, y, z, 5.8, 0.06, 0.35);
    for (let i = 0; i < 5; i += 1) b.round(i % 2 ? M.cream : M.coffee, -7.2 + i * 1.05, y + 0.17, z, 0.22, 0.28, 0.22);
  }
  b.box(M.wood, -8.9, 0.25, -1, 1, 0.5, 4.0);
  b.box(M.upholstery, -8.9, 0.55, -1, 1, 0.12, 4.0);
  b.box(M.upholstery, -9.35, 0.91, -1, 0.1, 0.65, 4.0);
  b.solid(-8.9, -1, 1, 4.0, 1.24);
  table(b, 5.5, 0); chair(b, 5.5, 2.0); chair(b, 5.5, -2.0, -1);
  table(b, 7.6, -6.1); chair(b, 7.6, -4.3);
  for (const x of [-6.3, 6.3]) {
    table(b, x, 8, true);
    chair(b, x - 1.35, 8, -1, 'x'); chair(b, x + 1.35, 8, 1, 'x');
  }
  plant(b, -8.9, 3.7); plant(b, 8.9, 3.7); plant(b, -8.8, -7.9);
}

export function createAuraCafe() {
  const group = new THREE.Group(); group.name = 'Aura Cafe';
  const b = builder(group);
  architecture(b); furnishings(b); addSign(group);
  const light = new THREE.PointLight(0xffd8a8, 52, 20, 2);
  light.name = 'Aura cafe interior light'; light.position.set(0, 3.5, -2); group.add(light);
  const routes = [
    { points: [{ x: 0, z: 13.8 }, { x: 0, z: 4 }, { x: 0, z: -4 }, { x: -3.0, z: -4.1 }], capacity: 1, pauseEnd: 6 },
    { points: [{ x: 0, z: 13.8 }, { x: 0, z: 3.7 }, { x: 5.5, z: 3.7 }, { x: 5.5, z: 2.76 }], capacity: 1, pauseEnd: 14, seat: true },
  ];
  const shelters = [
    { x: 0, y: 4.39, z: -2.1, w: 20.5, h: 0.22, d: 14.7 },
    { x: 0, y: 3.86, z: 7.2, w: 20.3, h: 0.16, d: 4.2 },
  ];
  return { group, colliders: b.finish(), routes, shelters, entrances: [{ axis: 'z', side: 1, offset: 5.1, width: 3.8 }], width: 24, depth: 24, height: 5.5 };
}

export function createAuraCafeProxy() {
  const volume = (palette, x, y, z, w, h, d) => ({ shape: 'box', palette, x, y, z, w, h, d });
  return [
    volume('forecourt', 0, -0.02, 0, 24, 0.04, 24),
    volume('neutral', 0, 2.15, -2.1, 20, 4.3, 14.5),
    volume('roof', 0, 4.48, -2.1, 20.7, 0.24, 14.9),
    volume('roof', 0, 3.86, 7.2, 20.3, 0.16, 4.2),
    volume('foliage', -5.5, 4.95, -7, 4, 0.5, 1),
  ];
}
