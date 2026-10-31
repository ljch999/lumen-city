import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const VEIL_PAVILION = { x: 382.5, z: 337.5, entranceX: 382.5, entranceZ: 327.25 };
export const VEIL_NAVIGATION_AREAS = [
  { minX: 381, maxX: 384, minZ: 319.5, maxZ: 328.5 },
  { minX: 353.5, maxX: 383.5, minZ: 319.5, maxZ: 322.5 },
];
export const VEIL_NAVIGATION_ROUTES = [
  [{ x: 382.5, z: 320.5, height: 0 }, { x: 382.5, z: 327.25, height: 0 }],
  [{ x: 382.5, z: 320.5, height: 0 }, { x: 365.5, z: 320.5, height: 0 },
    { x: 354.5, z: 320.5, height: 0 }, { x: 354.5, z: 321.5, height: 0 }],
];

const ARCH_HALF = 9.2;
const archTop = (x) => 9.8 - 5.8 * (x / ARCH_HALF) ** 2;
const archSlices = Array.from({ length: 36 }, (_, i) => {
  const left = -ARCH_HALF + 2 * ARCH_HALF * i / 36, right = -ARCH_HALF + 2 * ARCH_HALF * (i + 1) / 36;
  const top = Math.max(archTop(left), archTop(right));
  return { x: (left + right) / 2, w: right - left, minY: Math.min(archTop(left), archTop(right)) - 0.26, maxY: top };
});
const roofVolumes = archSlices.map(({ x, w, minY, maxY }) => ({ x, z: 0, w, d: 18.4, minY, maxY }));
roofVolumes.push({ x: 0, z: 9.5, w: 6.6, d: 1, minY: 3.42, maxY: 3.6 });
const gableVolumes = archSlices.flatMap(({ x, w, maxY }) => [-9.18, 9.18].map((z) => ({ x, z, w, d: 0.3, minY: 4, maxY })));
const lintel = { x: 0, z: 9.2, w: 3.8, d: 0.2, minY: 3.345, maxY: 3.995 };
function worldVolume({ x, z, w, d, minY, maxY }) {
  return { minX: VEIL_PAVILION.x - x - w / 2, maxX: VEIL_PAVILION.x - x + w / 2,
    minZ: VEIL_PAVILION.z - z - d / 2, maxZ: VEIL_PAVILION.z - z + d / 2, minY, maxY };
}
export const VEIL_ROOFS = roofVolumes.map(worldVolume);
export const VEIL_VOLUMES = [...roofVolumes, ...gableVolumes, lintel].map(worldVolume);

export function createVeilRoofGeometry() {
  const shape = new THREE.Shape();
  for (let i = 0; i <= 36; i += 1) {
    const x = -ARCH_HALF + 2 * ARCH_HALF * i / 36;
    if (i === 0) shape.moveTo(x, archTop(x)); else shape.lineTo(x, archTop(x));
  }
  for (let i = 36; i >= 0; i -= 1) {
    const x = -ARCH_HALF + 2 * ARCH_HALF * i / 36;
    shape.lineTo(x, archTop(x) - 0.26);
  }
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 18.4, bevelEnabled: false });
  geometry.translate(0, 0, -9.2);
  return geometry;
}

export function createVeilGableGeometry() {
  const shape = new THREE.Shape(); shape.moveTo(-ARCH_HALF, 4);
  for (let i = 0; i <= 36; i += 1) {
    const x = -ARCH_HALF + 2 * ARCH_HALF * i / 36; shape.lineTo(x, archTop(x));
  }
  shape.lineTo(ARCH_HALF, 4); shape.closePath();
  return new THREE.ShapeGeometry(shape);
}

const BOX = new THREE.BoxGeometry(1, 1, 1);
const ROOF = createVeilRoofGeometry();
const GABLE = createVeilGableGeometry();
const M = {
  wall: new THREE.MeshStandardMaterial({ color: 0xd5e3df, roughness: 0.84 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xc8d6d0, roughness: 0.88 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x254856, roughness: 0.43, metalness: 0.44 }),
  silver: new THREE.MeshStandardMaterial({ color: 0xa5c4c5, roughness: 0.4, metalness: 0.48 }),
  roof: new THREE.MeshStandardMaterial({ color: 0x3d6976, roughness: 0.47, metalness: 0.34, side: THREE.DoubleSide }),
  glass: new THREE.MeshStandardMaterial({ color: 0x92ced1, roughness: 0.18, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }),
  cyan: new THREE.MeshStandardMaterial({ color: 0x77d3cb, emissive: 0x389f9a, emissiveIntensity: 0.35 }),
  amber: new THREE.MeshStandardMaterial({ color: 0xe7aa65, roughness: 0.72 }),
  sample: new THREE.MeshStandardMaterial({ color: 0x82c6c3, roughness: 0.25, metalness: 0.1 }),
};

function label(title, detail, w, h) {
  const canvas = document.createElement('canvas'); canvas.width = Math.round(180 * w / h); canvas.height = 180;
  const context = canvas.getContext('2d');
  if (!context) throw new Error(`光控材料馆无法创建标识：${title}`);
  context.fillStyle = '#214855'; context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#f3f6e8'; context.textAlign = 'center'; context.font = 'bold 68px sans-serif'; context.fillText(title, canvas.width / 2, 83);
  context.fillStyle = '#aee1d8'; context.font = '27px sans-serif'; context.fillText(detail, canvas.width / 2, 139);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texture }));
}

function sampleLabel(title) {
  const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 80;
  const context = canvas.getContext('2d');
  if (!context) throw new Error(`光控材料馆无法创建样品标识：${title}`);
  context.fillStyle = '#214855'; context.fillRect(0, 0, 256, 80);
  context.fillStyle = '#f3f6e8'; context.textAlign = 'center'; context.font = 'bold 42px sans-serif'; context.fillText(title, 128, 57);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.2), new THREE.MeshBasicMaterial({ map: texture }));
}

export function createVeilPavilion() {
  const group = new THREE.Group(), colliders = [], layerColliders = [], batches = new Map(), anchor = new THREE.Object3D();
  group.name = 'VEIL light control materials pavilion';
  function box(material, x, y, z, w, h, d, rotation = 0) {
    if (!batches.has(material)) batches.set(material, []);
    anchor.position.set(x, y, z); anchor.rotation.set(0, 0, rotation); anchor.scale.set(w, h, d); anchor.updateMatrix();
    batches.get(material).push(anchor.matrix.clone());
  }
  function solid(x, z, w, d, height) {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      kind: 'building', cameraMaxY: height, flightMaxY: height, walkMaxY: height });
  }
  function layer({ x, z, w, d, minY, maxY }) {
    layerColliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind: 'building' });
  }
  function detailBox(material, x, y, z, w, h, d) {
    box(material, x, y, z, w, h, d);
    layer({ x, z, w, d, minY: y - h / 2, maxY: y + h / 2 });
  }
  function addLabel(title, detail, x, y, z, w, h) {
    const face = label(title, detail, w, h); face.position.set(x, y, z); group.add(face);
  }

  box(M.floor, 0, -0.025, 0, 20, 0.05, 20);
  for (const x of [-8, -4, 0, 4, 8]) box(M.silver, x, 0.006, 0, 0.025, 0.012, 18.2);
  for (const z of [-8, -4, 0, 4, 8]) box(M.silver, 0, 0.008, z, 18.2, 0.012, 0.025);
  const roof = new THREE.Mesh(ROOF, M.roof); roof.name = 'VEIL vaulted roof'; roof.castShadow = true; roof.receiveShadow = true; group.add(roof);
  for (const z of [-9.18, 9.18]) {
    const gable = new THREE.Mesh(GABLE, M.glass); gable.position.z = z; group.add(gable);
  }
  for (const z of [-7.5, -2.5, 2.5, 7.5]) {
    const points = Array.from({ length: 19 }, (_, i) => {
      const x = -ARCH_HALF + 2 * ARCH_HALF * i / 18; return new THREE.Vector3(x, archTop(x) - 0.34, z);
    });
    const rib = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 36, 0.075, 6, false), M.silver);
    group.add(rib);
    const position = rib.geometry.getAttribute('position'), point = new THREE.Vector3();
    for (let segment = 0; segment < 36; segment += 1) {
      const bounds = new THREE.Box3();
      for (let ring = segment; ring <= segment + 1; ring += 1) for (let vertex = 0; vertex <= 6; vertex += 1) {
        point.fromBufferAttribute(position, ring * 7 + vertex); bounds.expandByPoint(point);
      }
      layer({ x: (bounds.min.x + bounds.max.x) / 2, z: (bounds.min.z + bounds.max.z) / 2,
        w: bounds.max.x - bounds.min.x, d: bounds.max.z - bounds.min.z, minY: bounds.min.y, maxY: bounds.max.y });
    }
  }
  for (const x of [-6, -3, 0, 3, 6]) detailBox(M.cyan, x, archTop(x) - 0.34, 0, 0.09, 0.06, 16.5);
  for (const x of [-9.2, 9.2]) {
    box(M.wall, x, 0.4, 0, 0.2, 0.8, 18.4); box(M.wall, x, 3.6, 0, 0.2, 0.8, 18.4);
    for (const z of [-8, -4, 0, 4, 8]) box(M.frame, x, 2, z, 0.24, 2.4, 0.25);
    for (const z of [-6, -2, 2, 6]) box(M.glass, x, 2, z, 0.08, 2.4, 3.7);
    solid(x, 0, 0.24, 18.4, 4);
  }
  box(M.wall, 0, 2, -9.2, 18.4, 4, 0.2); solid(0, -9.2, 18.4, 0.2, 4);
  for (const x of [-5.55, 5.55]) {
    box(M.wall, x, 0.35, 9.2, 7.3, 0.7, 0.2); box(M.wall, x, 3.65, 9.2, 7.3, 0.7, 0.2);
    box(M.glass, x, 2, 9.2, 6.8, 2.6, 0.08); solid(x < 0 ? -5.54 : 5.54, 9.21, 7.32, 0.24, 4);
    for (const dx of [-3.4, 0, 3.4]) box(M.frame, x + dx, 2, 9.27, 0.1, 2.65, 0.12);
  }
  box(M.frame, 0, 3.67, 9.2, 3.8, 0.65, 0.2);
  for (const x of [-1.94, 1.94]) box(M.frame, x, 1.7, 9.26, 0.12, 3.4, 0.12);
  box(M.frame, 0, 3.51, 9.5, 6.6, 0.18, 1); detailBox(M.cyan, 0, 3.4, 9.5, 5.8, 0.025, 0.8);
  addLabel('VEIL / 光控材料馆', 'SMART GLAZING  ·  SIMULATED DISPLAY', 0, 4.65, 9.3, 10.5, 0.85);
  [...roofVolumes, ...gableVolumes, lintel].forEach(layer);

  // A central optical sample has clear sight lines from the floor marker.
  box(M.frame, 0, 0.32, -5.2, 5.4, 0.64, 1.2); solid(0, -5.2, 5.6, 1.4, 4.45);
  for (const x of [-2.45, 2.45]) box(M.frame, x, 2.18, -5.2, 0.18, 3.1, 0.22);
  box(M.frame, 0, 3.8, -5.2, 5.05, 0.15, 0.22);
  addLabel('光控玻璃 / 模拟', 'CLEAR  ·  SHADE  ·  PRIVACY', 0, 4.25, -5.02, 5.4, 0.55);
  for (const x of [-6, 6]) {
    box(M.frame, x, 0.81, -1.9, 3.2, 0.14, 1.5); solid(x, -1.9, 3.2, 1.5, 1.75);
    for (const dx of [-1.3, 1.3]) for (const z of [-2.45, -1.35]) box(M.frame, x + dx, 0.4, z, 0.1, 0.8, 0.1);
    const samples = x < 0 ? [['玻璃', M.glass], ['薄膜', M.amber], ['镀层', M.silver]] : [['透光', M.glass], ['遮阳', M.sample], ['隐私', M.frame]];
    for (const [index, [title, material]] of samples.entries()) {
      const sx = x + index - 1;
      box(M.silver, sx, 0.93, -1.9, 0.9, 0.08, 0.3);
      box(material, sx, 1.32, -1.9, 0.68, 0.66, 0.08);
      for (const dx of [-0.38, 0.38]) box(M.frame, sx + dx, 1.31, -1.9, 0.05, 0.75, 0.11);
      box(M.frame, sx, 1.69, -1.9, 0.8, 0.05, 0.11);
      const tag = sampleLabel(title); tag.position.set(sx, 1.08, -1.83); group.add(tag);
    }
    addLabel(x < 0 ? '夹层结构' : '光线与遮阳', x < 0 ? 'GLASS  ·  FILM  ·  COATING' : 'LIGHT  ·  SHADE  ·  PRIVACY', x, 2.8, -9.08, 4.8, 0.8);
  }
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.45, 32).rotateX(-Math.PI / 2), M.cyan);
  marker.name = 'VEIL interaction marker'; marker.position.set(0, 0.025, -0.5); group.add(marker);
  for (const [material, matrices] of batches) {
    const mesh = new THREE.InstancedMesh(BOX, material, matrices.length); mesh.name = 'VEIL architectural detail';
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix)); mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  }
  return { group, colliders, layerColliders, width: 20, depth: 20, height: 9.8,
    shelters: roofVolumes.map(({ x, z, w, d, minY, maxY }) => ({ x, z, w, d, y: (minY + maxY) / 2, h: maxY - minY })),
    entrances: [{ axis: 'z', side: 1, offset: 9.2, width: 3.76 }] };
}

export function nearVeilControl(position) {
  const x = VEIL_PAVILION.x - position.x, z = VEIL_PAVILION.z - position.z;
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.7 && Math.hypot(x, z + 0.5) < 1.4;
}

function miniatureCity() {
  const group = new THREE.Group(), batches = new Map(), anchor = new THREE.Object3D();
  group.name = 'VEIL miniature city';
  const materials = {
    background: new THREE.MeshBasicMaterial({ color: 0xdce8dd }),
    pavement: new THREE.MeshStandardMaterial({ color: 0xc9d2c8, roughness: 0.95 }),
    road: new THREE.MeshStandardMaterial({ color: 0x4a6266, roughness: 0.95 }),
    stripe: new THREE.MeshStandardMaterial({ color: 0xf1ebd3, roughness: 0.9 }),
    tower: new THREE.MeshStandardMaterial({ color: 0x4d7d83, roughness: 0.55, metalness: 0.2 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x325561, roughness: 0.57, metalness: 0.2 }),
    light: new THREE.MeshStandardMaterial({ color: 0x9dbab1, roughness: 0.78 }),
    warm: new THREE.MeshStandardMaterial({ color: 0xc7956c, roughness: 0.82 }),
    window: new THREE.MeshStandardMaterial({ color: 0xc7eeeb, emissive: 0x426c6c, emissiveIntensity: 0.24, roughness: 0.3, metalness: 0.18 }),
    foliage: new THREE.MeshStandardMaterial({ color: 0x53866e, roughness: 0.92 }),
  };
  function box(material, x, y, z, w, h, d, tilt = 0, parent = null) {
    if (!batches.has(material)) batches.set(material, []);
    anchor.position.set(x, y, z); anchor.rotation.set(tilt, 0, 0); anchor.scale.set(w, h, d); anchor.updateMatrix();
    batches.get(material).push(parent ? parent.clone().multiply(anchor.matrix) : anchor.matrix.clone());
  }
  box(materials.background, 0, 2.07, -5.88, 4.44, 2.22, 0.02);
  const slope = 0.42;
  box(materials.pavement, 0, 1.12, -5.53, 4.32, 0.06, 0.62, slope);
  box(materials.road, 0, 1.09, -5.37, 4.26, 0.012, 0.23, slope);
  for (const x of [-1.72, -0.85, 0.85, 1.72]) box(materials.stripe, x, 1.10, -5.37, 0.28, 0.004, 0.018, slope);
  for (const x of [-0.24, -0.12, 0, 0.12, 0.24]) box(materials.stripe, x, 1.10, -5.37, 0.065, 0.005, 0.19, slope);
  const buildings = [
    { x: -1.73, width: 0.62, height: 1.00, depth: 0.28, material: materials.warm, columns: 2, turn: 0.30 },
    { x: -0.95, width: 0.70, height: 1.60, depth: 0.25, material: materials.tower, columns: 3, turn: -0.30 },
    { x: -0.12, width: 0.65, height: 1.20, depth: 0.30, material: materials.light, columns: 2, turn: 0.30 },
    { x: 0.75, width: 0.74, height: 1.70, depth: 0.27, material: materials.dark, columns: 3, turn: -0.30 },
    { x: 1.67, width: 0.72, height: 0.94, depth: 0.31, material: materials.tower, columns: 2, turn: 0.30 },
  ];
  const buildingRoot = new THREE.Object3D();
  for (const [index, building] of buildings.entries()) {
    const { x, width, height, depth, material, columns, turn } = building;
    const base = 1.20, front = depth / 2;
    buildingRoot.position.set(x, 0, -5.62 + [0, 0.02, -0.01, 0.02, 0][index]);
    buildingRoot.rotation.set(0, turn, 0); buildingRoot.updateMatrix();
    const matrix = buildingRoot.matrix;
    box(material, 0, base + height / 2, 0, width, height, depth, 0, matrix);
    box(materials.dark, 0, base + height + 0.025, 0, width + 0.025, 0.05, depth + 0.02, 0, matrix);
    box(materials.light, 0, base + 0.095, front + 0.008, width * 0.75, 0.19, 0.016, 0, matrix);
    const rows = Math.floor((height - 0.28) / 0.24);
    for (let row = 0; row < rows; row += 1) for (let column = 0; column < columns; column += 1) {
      const wx = (column - (columns - 1) / 2) * (width * 0.28);
      box(materials.window, wx, base + 0.34 + row * 0.24, front + 0.012, width * 0.15, 0.12, 0.018, 0, matrix);
    }
    for (let row = 0; row < rows; row += 1) for (const side of [-1, 1]) {
      box(materials.window, side * (width / 2 + 0.009), base + 0.34 + row * 0.24, 0, 0.018, 0.12, depth * 0.38, 0, matrix);
    }
    if (index === 1 || index === 3) {
      box(materials.light, width * 0.38, base + height / 2, front + 0.014, 0.025, height - 0.08, 0.02, 0, matrix);
      box(materials.light, 0, base + height + 0.10, 0, width * 0.38, 0.13, depth * 0.58, 0, matrix);
    }
  }
  for (const x of [-1.36, 0.31, 1.22]) {
    box(materials.dark, x, 1.28, -5.50, 0.025, 0.22, 0.025);
    box(materials.foliage, x, 1.43, -5.50, 0.13, 0.16, 0.08);
  }
  box(materials.dark, 1.14, 1.26, -5.28, 0.025, 0.44, 0.025);
  box(materials.stripe, 1.10, 1.48, -5.28, 0.11, 0.025, 0.045);
  for (const [material, matrices] of batches) {
    const mesh = new THREE.InstancedMesh(BOX, material, matrices.length);
    mesh.name = 'VEIL miniature city detail';
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix)); mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = material !== materials.background; mesh.receiveShadow = true; group.add(mesh);
  }
  return group;
}

export function createVeilActivity() {
  const group = new THREE.Group(); group.name = 'VEIL simulated glass exhibit';
  group.position.set(VEIL_PAVILION.x, 0, VEIL_PAVILION.z); group.rotation.y = Math.PI;
  group.add(miniatureCity());
  const material = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide });
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(4.45, 2.22), material);
  pane.name = 'VEIL simulated glazing'; pane.position.set(0, 2.07, -5.12); pane.renderOrder = 2; group.add(pane);
  const canvas = document.createElement('canvas'); canvas.width = 700; canvas.height = 150;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('光控材料馆无法创建模式提示');
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const modeLabel = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 0.7), new THREE.MeshBasicMaterial({ map: texture }));
  modeLabel.position.set(0, 3.63, -5.05); group.add(modeLabel);
  const modes = [{ name: '透光', color: 0xffffff, opacity: 0.12 }, { name: '遮阳', color: 0x375c6d, opacity: 0.62 }, { name: '隐私', color: 0x193d4b, opacity: 0.84 }];
  let current = 0;
  function apply() {
    const mode = modes[current]; material.color.setHex(mode.color); material.opacity = mode.opacity;
    context.fillStyle = '#214855'; context.fillRect(0, 0, 700, 150);
    context.fillStyle = '#f3f6e8'; context.font = 'bold 62px sans-serif'; context.fillText(mode.name, 30, 95);
    context.fillStyle = '#aee1d8'; context.font = '28px sans-serif'; context.fillText('模拟玻璃 · 按 E 切换', 200, 90); texture.needsUpdate = true;
  }
  apply(); group.visible = false;
  return {
    group,
    hint(position) { return nearVeilControl(position) ? '模拟玻璃 · 按 E 或点击互动切换' : ''; },
    interact() { current = (current + 1) % modes.length; apply(); return { message: `光控玻璃模拟：${modes[current].name}` }; },
    update(visible) { group.visible = visible; },
  };
}
