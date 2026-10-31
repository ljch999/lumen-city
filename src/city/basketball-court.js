import * as THREE from 'three';

export const COURT_WIDTH = 25.2;
export const COURT_DEPTH = 23;
export const COURT_FLOOR = 0.12;
export const HOOP_X = 0;
export const HOOP_Z = -7.35;
export const HOOP_HEIGHT = 3.05;

const BOX = new THREE.BoxGeometry(1, 1, 1);
const COLUMN = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const LEAF = new THREE.SphereGeometry(1, 10, 8);
const MATERIAL = {
  paving: new THREE.MeshStandardMaterial({ color: 0x98a8a3, roughness: 0.94 }),
  floor: new THREE.MeshStandardMaterial({ color: 0x477e83, roughness: 0.9 }),
  paint: new THREE.MeshStandardMaterial({ color: 0x315f6b, roughness: 0.9 }),
  line: new THREE.MeshStandardMaterial({ color: 0xe0e9db, roughness: 0.85 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x253b42, roughness: 0.58, metalness: 0.35 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xa9bdba, roughness: 0.38, metalness: 0.62 }),
  wood: new THREE.MeshStandardMaterial({ color: 0xa38361, roughness: 0.86 }),
  accent: new THREE.MeshStandardMaterial({ color: 0xdb8552, roughness: 0.62 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xc5e8df, transparent: true, opacity: 0.27, depthWrite: false, side: THREE.DoubleSide, roughness: 0.25 }),
  foliage: new THREE.MeshStandardMaterial({ color: 0x588870, roughness: 0.95 }),
  light: new THREE.MeshStandardMaterial({ color: 0xe4f5dd, emissive: 0xb0e6cd, emissiveIntensity: 0.25, roughness: 0.55 }),
};
let signMaterial;

export function basketballCourtGround(x, z) {
  if (Math.abs(x) > COURT_WIDTH / 2 || Math.abs(z) > COURT_DEPTH / 2) return null;
  return Math.abs(x) <= 8.5 && Math.abs(z) <= 8.5 ? COURT_FLOOR : 0.08;
}

export function setBasketballCourtLighting(night) {
  MATERIAL.light.emissiveIntensity = 0.25 + night * 1.25;
  if (signMaterial) signMaterial.emissiveIntensity = 0.12 + night * 0.72;
}

function createSign() {
  if (!signMaterial) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024; canvas.height = 192;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('城市篮球广场无法创建标识：Canvas 2D 不可用');
    ctx.fillStyle = '#1d3c43'; ctx.fillRect(0, 0, 1024, 192);
    ctx.fillStyle = '#e3a06c'; ctx.fillRect(25, 26, 10, 140);
    ctx.fillStyle = '#edf5e8'; ctx.font = 'bold 74px sans-serif'; ctx.fillText('ARC  /  CITY COURT', 62, 105);
    ctx.fillStyle = '#a6d5ca'; ctx.font = '27px sans-serif'; ctx.fillText('PICK UP  /  AIM  /  SHOOT', 65, 152);
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    signMaterial = new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.12, roughness: 0.7 });
  }
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(7.1, 1.33), signMaterial);
  sign.name = 'basketball court entrance sign';
  sign.position.set(0, 3.54, 10.99);
  return sign;
}

export function createBasketballCourt() {
  const group = new THREE.Group(), colliders = [], batches = new Map(), dummy = new THREE.Object3D();
  group.name = 'Arc city basketball court';
  function part(geometry, material, x, y, z, w, h, d, angle = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry);
    if (!materials.has(material)) materials.set(material, []);
    dummy.position.set(x, y, z); dummy.rotation.set(0, angle, 0); dummy.scale.set(w, h, d); dummy.updateMatrix();
    materials.get(material).push(dummy.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d, angle = 0) => part(BOX, material, x, y, z, w, h, d, angle);
  const column = (material, x, y, z, w, h, d) => part(COLUMN, material, x, y, z, w, h, d);
  function solid(x, z, w, d, top = 3.25) {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, kind: 'landmark', cameraMaxY: top, flightMaxY: top });
  }
  function line(x, z, w, d) { box(MATERIAL.line, x, COURT_FLOOR + 0.008, z, w, 0.016, d); }
  function arc(x, z, radius, start, end) {
    const segments = Math.ceil((end - start) * radius * 3.5);
    for (let i = 0; i < segments; i += 1) {
      const a = start + (end - start) * i / segments, b = start + (end - start) * (i + 1) / segments;
      const x1 = x + Math.cos(a) * radius, z1 = z + Math.sin(a) * radius;
      const x2 = x + Math.cos(b) * radius, z2 = z + Math.sin(b) * radius;
      box(MATERIAL.line, (x1 + x2) / 2, COURT_FLOOR + 0.008, (z1 + z2) / 2, Math.hypot(x2 - x1, z2 - z1), 0.016, 0.055, -Math.atan2(z2 - z1, x2 - x1));
    }
  }
  function bench(x, z) {
    box(MATERIAL.wood, x, 0.49, z, 1.05, 0.14, 2.3);
    box(MATERIAL.wood, x - 0.45, 0.9, z, 0.14, 0.72, 2.3);
    for (const dz of [-0.85, 0.85]) box(MATERIAL.dark, x, 0.24, z + dz, 0.75, 0.48, 0.12);
    solid(x, z, 1.05, 2.3, 1.3);
  }

  box(MATERIAL.paving, 0, 0.04, 0, COURT_WIDTH, 0.08, COURT_DEPTH);
  box(MATERIAL.floor, 0, 0.10, 0, 17, 0.04, 17);
  box(MATERIAL.paint, 0, COURT_FLOOR + 0.001, -4.50, 4.9, 0.006, 7.5);
  for (const x of [-8.35, 8.35]) line(x, 0, 0.055, 16.7);
  for (const z of [-8.35, 8.35]) line(0, z, 16.7, 0.055);
  for (const x of [-2.45, 2.45]) line(x, -4.5, 0.055, 7.5);
  line(0, -0.75, 4.9, 0.055);
  arc(0, -0.75, 1.8, 0, Math.PI);
  arc(HOOP_X, HOOP_Z, 6.75, 0.20, Math.PI - 0.20);
  line(-6.62, -7.9, 0.055, 0.9); line(6.62, -7.9, 0.055, 0.9);

  // Low transparent screens define the public court while leaving a wide street entrance.
  for (const x of [-12.25, 12.25]) {
    box(MATERIAL.glass, x, 1.23, 0, 0.08, 2.2, 22.0);
    box(MATERIAL.metal, x, 2.36, 0, 0.10, 0.09, 22.0);
    solid(x, 0, 0.16, 22.0, 2.4);
    for (let z = -10.5; z <= 10.5; z += 3) column(MATERIAL.dark, x, 1.25, z, 0.10, 2.5, 0.10);
  }
  box(MATERIAL.glass, 0, 1.23, -11.0, 24.5, 2.2, 0.08);
  box(MATERIAL.metal, 0, 2.36, -11.0, 24.5, 0.09, 0.10);
  solid(0, -11.0, 24.5, 0.16, 2.4);
  for (const side of [-1, 1]) {
    box(MATERIAL.glass, side * 7.2, 1.23, 11.0, 10.1, 2.2, 0.08);
    box(MATERIAL.metal, side * 7.2, 2.36, 11.0, 10.1, 0.09, 0.10);
    solid(side * 7.2, 11.0, 10.1, 0.16, 2.4);
    for (const x of [2.15, 5.45, 8.75, 12.05]) column(MATERIAL.dark, side * x, 1.25, 11.0, 0.10, 2.5, 0.10);
  }
  for (const x of [-3.4, 3.4]) box(MATERIAL.dark, x, 1.8, 10.9, 0.16, 3.6, 0.2);
  box(MATERIAL.dark, 0, 3.36, 10.9, 7.15, 0.16, 0.25);
  group.add(createSign());

  // A real backboard and a visually open rim and net, backed by a collision-safe support.
  box(MATERIAL.dark, 0, 2.12, -9.35, 0.27, 4.24, 0.27);
  box(MATERIAL.metal, 0, 3.62, -8.82, 0.22, 0.22, 1.05);
  box(MATERIAL.dark, 0, 3.30, -8.02, 1.88, 1.12, 0.12);
  box(MATERIAL.glass, 0, 3.30, -7.94, 1.76, 1.00, 0.045);
  for (const x of [-0.30, 0.30]) box(MATERIAL.line, x, 3.25, -7.908, 0.025, 0.42, 0.012);
  for (const y of [3.04, 3.46]) box(MATERIAL.line, 0, y, -7.908, 0.60, 0.025, 0.012);
  box(MATERIAL.metal, 0, HOOP_HEIGHT, -7.68, 0.12, 0.12, 0.50);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.018, 8, 32), MATERIAL.accent);
  rim.name = 'basketball hoop rim'; rim.rotation.x = Math.PI / 2; rim.position.set(HOOP_X, HOOP_HEIGHT, HOOP_Z); group.add(rim);
  const net = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.13, 0.46, 12, 4, true), new THREE.MeshBasicMaterial({ color: 0xdbe5dd, wireframe: true }));
  net.name = 'basketball hoop net'; net.position.set(HOOP_X, HOOP_HEIGHT - 0.24, HOOP_Z); group.add(net);
  solid(0, -9.35, 0.65, 0.65, 4.3);

  // A shaded spectator edge, drinking fountain and lamps keep the space usable outside games.
  box(MATERIAL.dark, -10.35, 3.25, 0.9, 3.1, 0.17, 11.0);
  box(MATERIAL.light, -10.35, 3.14, 0.9, 2.6, 0.04, 0.13);
  for (const z of [-4, 5.8]) {
    column(MATERIAL.dark, -11.7, 1.63, z, 0.16, 3.26, 0.16);
    column(MATERIAL.dark, -9.05, 1.63, z, 0.16, 3.26, 0.16);
    solid(-11.7, z, 0.25, 0.25, 3.3); solid(-9.05, z, 0.25, 0.25, 3.3);
  }
  bench(-10.45, -1.6); bench(-10.45, 3.4);
  box(MATERIAL.metal, 10.25, 0.65, 7.8, 0.65, 1.3, 0.65);
  box(MATERIAL.dark, 10.25, 1.34, 7.8, 0.75, 0.1, 0.75);
  box(MATERIAL.light, 10.25, 1.42, 7.8, 0.14, 0.06, 0.14);
  solid(10.25, 7.8, 0.75, 0.75, 1.5);
  for (const [x, z] of [[-11.15, -8.8], [11.15, -8.8], [11.15, 7.8]]) {
    column(MATERIAL.dark, x, 3.15, z, 0.17, 6.3, 0.17);
    box(MATERIAL.dark, x + (x < 0 ? 0.5 : -0.5), 6.15, z, 1.1, 0.15, 0.15);
    box(MATERIAL.light, x + (x < 0 ? 0.95 : -0.95), 6.08, z, 0.44, 0.08, 0.28);
    solid(x, z, 0.32, 0.32, 6.3);
  }
  for (const [x, z] of [[-11.15, 9.2], [10.8, -5.4]]) {
    box(MATERIAL.paving, x, 0.32, z, 0.9, 0.64, 0.9);
    column(MATERIAL.wood, x, 1.0, z, 0.10, 0.8, 0.10);
    for (const [dx, dy, dz] of [[-0.23, 1.45, 0], [0.23, 1.5, 0], [0, 1.72, 0]]) part(LEAF, MATERIAL.foliage, x + dx, dy, z + dz, 0.35, 0.32, 0.35);
    solid(x, z, 0.9, 0.9, 1.8);
  }
  for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.receiveShadow = true; mesh.castShadow = !material.transparent;
    group.add(mesh);
  }
  return {
    group, colliders, width: COURT_WIDTH, depth: COURT_DEPTH, height: 6.3,
    shelters: [{ x: -10.35, y: 3.25, z: 0.9, w: 3.1, h: 0.17, d: 11.0 }],
    entrances: [{ axis: 'z', side: 1, offset: 11.0, width: 4.2 }],
    routes: [
      { points: [{ x: -0.9, z: 16.1 }, { x: -0.9, z: 10 }, { x: -7.7, z: 9.3 }, { x: -8.4, z: 5.5 }], capacity: 1, pauseEnd: 9 },
      { points: [{ x: 0.9, z: 16.1 }, { x: 0.9, z: 10 }, { x: 8.0, z: 9.1 }, { x: 8.5, z: 6 }], capacity: 1, pauseEnd: 8 },
    ],
  };
}

export function createBasketballCourtProxy() {
  return [
    { shape: 'box', palette: 'forecourt', x: 0, y: 0.04, z: 0, w: COURT_WIDTH, h: 0.08, d: COURT_DEPTH },
    { shape: 'box', palette: 'policeTrim', x: 0, y: 0.10, z: 0, w: 17, h: 0.04, d: 17 },
    { shape: 'box', palette: 'roof', x: -10.35, y: 3.25, z: 0.9, w: 3.1, h: 0.17, d: 11 },
    { shape: 'box', palette: 'roof', x: 0, y: 3.3, z: -8.02, w: 1.88, h: 1.12, d: 0.12 },
  ];
}
