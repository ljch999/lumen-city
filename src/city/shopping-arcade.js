import * as THREE from 'three';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
const SPHERE = new THREE.SphereGeometry(0.5, 12, 8);
const M = {
  paving: new THREE.MeshStandardMaterial({ color: 0xa9b3ae, roughness: 0.92 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xe2ded3, roughness: 0.7 }),
  techFloor: new THREE.MeshStandardMaterial({ color: 0xc1d1cc, roughness: 0.8 }),
  bookFloor: new THREE.MeshStandardMaterial({ color: 0xc3a88b, roughness: 0.86 }),
  cafeFloor: new THREE.MeshStandardMaterial({ color: 0xa88b72, roughness: 0.86 }),
  flowerFloor: new THREE.MeshStandardMaterial({ color: 0xb9c8b2, roughness: 0.88 }),
  tile: new THREE.MeshStandardMaterial({ color: 0x9faaa4, roughness: 0.9 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x263b42, roughness: 0.48, metalness: 0.55 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xb5beb5, roughness: 0.42, metalness: 0.62 }),
  stone: new THREE.MeshStandardMaterial({ color: 0xc2b9a8, roughness: 0.83 }),
  wall: new THREE.MeshStandardMaterial({ color: 0x718c8a, roughness: 0.56, metalness: 0.18 }),
  window: new THREE.MeshStandardMaterial({ color: 0x51777c, roughness: 0.27, metalness: 0.42 }),
  glazing: new THREE.MeshStandardMaterial({ color: 0xbce4dd, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, roughness: 0.2 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x957154, roughness: 0.82 }),
  coffee: new THREE.MeshStandardMaterial({ color: 0x624e41, roughness: 0.8 }),
  paper: new THREE.MeshStandardMaterial({ color: 0xe7dbc6, roughness: 0.9 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x597e62, roughness: 1 }),
  flower: new THREE.MeshStandardMaterial({ color: 0xd99989, roughness: 0.92 }),
  flowerLight: new THREE.MeshStandardMaterial({ color: 0xe7caac, roughness: 0.92 }),
  blue: new THREE.MeshStandardMaterial({ color: 0x438b90, roughness: 0.58 }),
  bookRed: new THREE.MeshStandardMaterial({ color: 0xa86656, roughness: 0.85 }),
  bookBlue: new THREE.MeshStandardMaterial({ color: 0x557783, roughness: 0.85 }),
  bookGold: new THREE.MeshStandardMaterial({ color: 0xc8ad76, roughness: 0.85 }),
  glow: new THREE.MeshStandardMaterial({ color: 0xf4dfb7, emissive: 0xffc57f, emissiveIntensity: 0.22, roughness: 0.45 }),
  screen: new THREE.MeshStandardMaterial({ color: 0x76c7c3, emissive: 0x52aea9, emissiveIntensity: 0.35, roughness: 0.4 }),
};
let signMaterial;

export function setShoppingArcadeLighting(night) {
  M.glow.emissiveIntensity = 0.22 + night * 1.15;
  M.screen.emissiveIntensity = 0.35 + night * 0.9;
  if (signMaterial) signMaterial.emissiveIntensity = 0.15 + night * 0.7;
}

function builder(group) {
  const batches = new Map(), colliders = [], dummy = new THREE.Object3D();
  function part(geometry, material, x, y, z, w, h, d) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry);
    if (!materials.has(material)) materials.set(material, []);
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    materials.get(material).push(dummy.matrix.clone());
  }
  const box = (m, x, y, z, w, h, d) => part(BOX, m, x, y, z, w, h, d);
  const cylinder = (m, x, y, z, w, h, d) => part(CYLINDER, m, x, y, z, w, h, d);
  const sphere = (m, x, y, z, w, h, d) => part(SPHERE, m, x, y, z, w, h, d);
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
  return { box, cylinder, sphere, solid, finish };
}

function signAtlas() {
  if (signMaterial) return signMaterial;
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('商业廊街标识无法创建：Canvas 2D 不可用');
  const labels = ['NOVA TECH', 'PAPER ROOM', 'COFFEE LAB', 'FLORA STUDIO', 'STARLIGHT ARCADE'];
  const details = ['DEVICES / DESIGN', 'BOOKS / IDEAS', 'COFFEE / BAKES', 'FLOWERS / PLANTS', 'LUMEN CITY / OPEN DAILY'];
  for (let i = 0; i < labels.length; i += 1) {
    const x = i * 256;
    ctx.fillStyle = i === 2 ? '#514238' : i === 3 ? '#38564c' : '#253d43';
    ctx.fillRect(x, 0, 256, 128);
    ctx.fillStyle = '#edddbd';
    ctx.fillRect(x + 13, 18, 4, 90);
    ctx.font = 'bold 25px sans-serif';
    ctx.fillText(labels[i], x + 26, 58, 220);
    ctx.font = '13px sans-serif';
    ctx.fillText(details[i], x + 26, 89, 220);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  signMaterial = new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.15, roughness: 0.7 });
  return signMaterial;
}

function addSigns(group) {
  const material = signAtlas();
  function label(index, x, y, z, width, height, yaw) {
    const geometry = new THREE.PlaneGeometry(width, height);
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i += 1) uv.setX(i, (uv.getX(i) + index) / 5);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `arcade sign ${index}`;
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    group.add(mesh);
  }
  for (const [index, x, z] of [[0, -3.08, -6.3], [1, 3.08, -6.3], [2, -3.08, 6.3], [3, 3.08, 6.3]]) {
    label(index, x, 4.55, z, 4.2, 0.8, x < 0 ? Math.PI / 2 : -Math.PI / 2);
  }
  label(4, 0, 5.15, 11.48, 6.2, 0.75, 0);
  label(4, 0, 5.15, -11.48, 6.2, 0.75, Math.PI);
}

function architecture(b) {
  b.box(M.paving, 0, 0.025, 0, 25, 0.05, 25);
  b.box(M.floor, 0, 0.06, 0, 22.9, 0.06, 22.9);
  for (const value of [-9, -6, -3, 0, 3, 6, 9]) {
    b.box(M.tile, value, 0.096, 0, 0.035, 0.012, 22.4);
    b.box(M.tile, 0, 0.096, value, 22.4, 0.012, 0.035);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * 7.2, z = sz * 7.2;
    const shopFloor = sx < 0 ? (sz < 0 ? M.techFloor : M.cafeFloor) : (sz < 0 ? M.bookFloor : M.flowerFloor);
    b.box(shopFloor, x, 0.105, z, 7.9, 0.01, 7.9);
    if (sz > 0 && sx < 0 || sz < 0 && sx > 0) {
      for (const offset of [-3, -2, -1, 0, 1, 2, 3]) b.box(M.wood, x, 0.112, z + offset, 7.8, 0.006, 0.025);
    }
    b.box(M.stone, x, 6.05, z, 8.5, 0.24, 8.5);
    b.box(M.wall, x, 10.5, z, 8.2, 8.7, 8.2);
    for (let floor = 0; floor < 2; floor += 1) {
      const y = 8.15 + floor * 3.1;
      for (const offset of [-2.8, 0, 2.8]) {
        b.box(M.window, x + offset, y, sz * 11.34, 2.45, 2.5, 0.06);
        b.box(M.window, sx * 11.34, y, z + offset, 0.06, 2.5, 2.45);
      }
      b.box(M.metal, x, y - 1.37, sz * 11.39, 8.2, 0.08, 0.12);
      b.box(M.metal, sx * 11.39, y - 1.37, z, 0.12, 0.08, 8.2);
    }
    b.box(M.frame, x, 15.05, z, 8.4, 0.25, 8.4);
    b.box(M.wood, x, 15.22, z, 7.8, 0.12, 7.8);
    if (sx < 0 && sz < 0) {
      for (const offset of [-2.4, 0, 2.4]) b.box(M.window, x + offset, 15.32, z, 1.9, 0.1, 6.4);
    } else if (sx > 0 && sz < 0) {
      for (const offset of [-1.8, 1.8]) {
        b.box(M.metal, x + offset, 15.83, z, 2.5, 1.0, 2.8);
        b.box(M.frame, x + offset, 16.36, z, 2.2, 0.08, 2.5);
        for (const vent of [-0.7, 0, 0.7]) b.box(M.metal, x + offset, 16.43, z + vent, 1.8, 0.06, 0.08);
      }
    } else {
      b.box(M.leaf, x, 15.32, z, 7.2, 0.1, 7.2);
      for (const offset of [-2.6, 0, 2.6]) {
        b.box(M.stone, x + offset, 15.55, z - sz * 2.7, 1.7, 0.45, 0.8);
        b.sphere(M.leaf, x + offset, 16.02, z - sz * 2.7, 1.35, 0.75, 0.65);
      }
      b.box(M.frame, x, 15.72, z + sz * 3.6, 7.6, 0.08, 0.08);
      for (const offset of [-3.5, 0, 3.5]) b.box(M.frame, x + offset, 15.5, z + sz * 3.6, 0.08, 0.5, 0.08);
    }
    // External glass walls frame a six-metre opening on each side.
    b.box(M.glazing, x, 2.7, sz * 11.3, 8.3, 5.3, 0.1);
    b.solid(x, sz * 11.3, 8.3, 0.18);
    b.box(M.glazing, sx * 11.3, 2.7, z, 0.1, 5.3, 8.3);
    b.solid(sx * 11.3, z, 0.18, 8.3);
    for (const offset of [-4.05, -2.0, 0, 2.0, 4.05]) {
      b.box(M.frame, x + offset, 2.72, sz * 11.35, 0.09, 5.35, 0.15);
      b.box(M.frame, sx * 11.35, 2.72, z + offset, 0.15, 5.35, 0.09);
    }
    // Storefronts have passages on both sides of the central cross.
    for (const [near, span] of [[3.8, 1.5], [9.4, 3.6]]) {
      b.box(M.glazing, sx * 3.0, 2.5, sz * near, 0.1, 5, span);
      b.solid(sx * 3.0, sz * near, 0.18, span);
      b.box(M.glazing, sx * near, 2.5, sz * 3.0, span, 5, 0.1);
      b.solid(sx * near, sz * 3.0, span, 0.18);
    }
    for (const edge of [3.08, 4.55, 7.6, 11.2]) {
      b.box(M.frame, sx * 3.0, 2.5, sz * edge, 0.16, 5, 0.11);
      b.box(M.frame, sx * edge, 2.5, sz * 3.0, 0.11, 5, 0.16);
    }
    b.box(M.frame, sx * 3.0, 5.03, z, 0.2, 0.2, 8.4);
    b.box(M.frame, x, 5.03, sz * 3.0, 8.4, 0.2, 0.2);
  }
  for (const side of [-1, 1]) {
    b.box(M.frame, 0, 5.6, side * 11.35, 22.8, 0.55, 0.2);
    b.box(M.frame, side * 11.35, 5.6, 0, 0.2, 0.55, 22.8);
    b.box(M.stone, 0, 3.95, side * 11.7, 6.2, 0.16, 1.6);
    b.box(M.stone, side * 11.7, 3.95, 0, 1.6, 0.16, 6.2);
    b.box(M.glow, 0, 3.84, side * 12.36, 5.8, 0.06, 0.08);
    b.box(M.glow, side * 12.36, 3.84, 0, 0.08, 0.06, 5.8);
    b.box(M.frame, 0, 6.15, side * 3, 22.6, 0.15, 0.15);
    b.box(M.frame, side * 3, 6.15, 0, 0.15, 0.15, 22.6);
  }
  b.box(M.glazing, 0, 6.21, 0, 5.8, 0.08, 22.6);
  b.box(M.glazing, 0, 6.22, 0, 22.6, 0.08, 5.8);
  for (const t of [-9, -6, 0, 6, 9]) {
    b.box(M.metal, t, 6.26, 0, 0.1, 0.1, 5.8);
    b.box(M.metal, 0, 6.26, t, 5.8, 0.1, 0.1);
  }
  b.box(M.glow, 0, 5.8, 0, 4.5, 0.08, 0.12);
  b.box(M.glow, 0, 5.8, 0, 0.12, 0.08, 4.5);
}

function furnishings(b) {
  for (const [sx, sz, top] of [[-1, -1, M.blue], [1, -1, M.wood], [-1, 1, M.coffee], [1, 1, M.leaf]]) {
    const x = sx * 9.55, z = sz * 6.3;
    b.box(top, x, 0.62, z, 1.2, 1.2, 3.4);
    b.box(M.stone, x, 1.25, z, 1.35, 0.1, 3.55);
    b.solid(x, z, 1.35, 3.55);
    b.box(M.wood, sx * 7.2, 0.9, sz * 10.6, 5.4, 1.7, 0.7);
    b.solid(sx * 7.2, sz * 10.6, 5.4, 0.7);
  }
  // Electronics: screens on the back wall and devices on the counter.
  for (const x of [-8.9, -7.2, -5.5]) {
    b.box(M.frame, x, 2.35, -11.0, 1.3, 0.9, 0.1);
    b.box(M.screen, x, 2.35, -10.93, 1.15, 0.72, 0.03);
  }
  for (const z of [-7.4, -6.4, -5.4]) {
    b.box(M.frame, -9.45, 1.42, z, 0.18, 0.35, 0.48);
    b.box(M.screen, -9.34, 1.42, z, 0.025, 0.28, 0.4);
  }
  // Bookshop: shelves of individually coloured spines.
  for (let i = 0; i < 15; i += 1) for (let level = 0; level < 3; level += 1) {
    const colors = [M.bookRed, M.bookBlue, M.bookGold, M.paper];
    b.box(colors[(i + level) % colors.length], 5 + i * 0.31, 1.0 + level * 0.38, -10.15, 0.24, 0.29 + i % 3 * 0.025, 0.18);
  }
  for (const x of [5.6, 7.1, 8.6]) b.box(M.wood, x, 0.87, -10.12, 1.4, 0.07, 0.24);
  // Café: espresso machine, cups, and a small table for waiting customers.
  b.box(M.frame, -9.45, 1.58, 6.3, 0.65, 0.58, 1.0);
  b.box(M.metal, -9.1, 1.55, 6.3, 0.08, 0.36, 0.82);
  for (const z of [5.2, 5.8, 7.2, 7.7]) b.cylinder(M.paper, -9.45, 1.39, z, 0.2, 0.22, 0.2);
  b.cylinder(M.wood, -6.25, 0.75, 9.0, 1.35, 0.1, 1.35);
  b.cylinder(M.frame, -6.25, 0.37, 9.0, 0.12, 0.74, 0.12);
  b.solid(-6.25, 9.0, 1.35, 1.35);
  for (const x of [-7.45, -5.05]) {
    b.box(M.coffee, x, 0.46, 9.0, 0.65, 0.1, 0.65);
    b.box(M.frame, x, 0.23, 9.0, 0.5, 0.44, 0.5);
    b.solid(x, 9.0, 0.65, 0.65);
  }
  // Florist: pots, stems, leaves and blooms instead of flat pictures.
  for (const x of [5.3, 6.2, 7.1, 8.0, 8.9]) {
    const bloom = Math.round(x * 10) % 2 ? M.flower : M.flowerLight;
    b.cylinder(M.stone, x, 1.95, 10.13, 0.42, 0.42, 0.42);
    b.cylinder(M.leaf, x, 2.3, 10.13, 0.08, 0.45, 0.08);
    b.sphere(M.leaf, x - 0.13, 2.32, 10.13, 0.25, 0.17, 0.2);
    b.sphere(bloom, x, 2.57, 10.13, 0.42, 0.3, 0.42);
  }
  for (const [x, z] of [[-10.55, -10.1], [10.55, -10.1], [-10.55, 10.1], [10.55, 10.1]]) {
    b.cylinder(M.stone, x, 0.45, z, 0.82, 0.9, 0.82);
    b.sphere(M.leaf, x, 1.25, z, 1.0, 1.0, 1.0);
    b.solid(x, z, 1.0, 1.0);
  }
}

export function createShoppingArcade() {
  const group = new THREE.Group();
  group.name = 'Starlight Arcade';
  const b = builder(group);
  architecture(b);
  furnishings(b);
  addSigns(group);
  const light = new THREE.PointLight(0xffdfb5, 72, 27, 2);
  light.name = 'shopping arcade light';
  light.position.set(0, 5.2, 0);
  group.add(light);
  const routes = [
    [{ x: -13, z: 0 }, { x: -6.3, z: 0 }, { x: -6.3, z: -6.3 }, { x: -7.8, z: -6.3 }],
    [{ x: 0, z: -16 }, { x: 0, z: -6.3 }, { x: 7.8, z: -6.3 }],
    [{ x: 0, z: 16 }, { x: 0, z: 6.3 }, { x: -7.8, z: 6.3 }],
    [{ x: 16, z: 0 }, { x: 6.3, z: 0 }, { x: 6.3, z: 6.3 }, { x: 7.8, z: 6.3 }],
  ].map((points) => ({ points, capacity: 1, pauseEnd: 7 }));
  const entrances = [-1, 1].flatMap((side) => [
    { axis: 'x', side, offset: 11.3, width: 6 },
    { axis: 'z', side, offset: 11.3, width: 6 },
  ]);
  return { group, colliders: b.finish(), routes, entrances, width: 25, depth: 25, height: 16.5 };
}

export function createShoppingArcadeProxy() {
  const volume = (palette, x, y, z, w, h, d) => ({ shape: 'box', palette, x, y, z, w, h, d });
  return [
    volume('neutral', 0, 2.9, 0, 22.7, 5.8, 22.7),
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => volume('glass', sx * 7.2, 10.5, sz * 7.2, 8.2, 8.7, 8.2))),
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => volume('roof', sx * 7.2, 15.05, sz * 7.2, 8.4, 0.25, 8.4))),
    volume('roof', 7.2, 15.83, -7.2, 6.1, 1, 2.8),
    ...[-1, 1].map((sx) => volume('foliage', sx * 7.2, 15.8, 4.5, 6.2, 1, 1.4)),
    volume('innovationAccent', 0, 5.6, 11.35, 22.8, 0.2, 0.12),
    volume('innovationAccent', 0, 5.6, -11.35, 22.8, 0.2, 0.12),
  ];
}
