import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const SHELL_STATION = { x: 382.5, z: 472.5, entranceX: 382.5, entranceZ: 462.25 };
export const SHELL_NAVIGATION_AREAS = [
  { minX: 381.5, maxX: 397.5, minZ: 455.5, maxZ: 463.5 },
  { minX: 393.5, maxX: 397.5, minZ: 395.5, maxZ: 456.5 },
  { minX: 393.5, maxX: 397.5, minZ: 364.5, maxZ: 396.5 },
  { minX: 381.5, maxX: 395.5, minZ: 413.5, maxZ: 418 },
];
export const SHELL_NAVIGATION_ROUTES = [
  [{ x: 382.5, z: 456.5, height: 0 }, { x: SHELL_STATION.entranceX, z: SHELL_STATION.entranceZ, height: 0 }],
  [{ x: 382.5, z: 456.5, height: 0 }, { x: 396.5, z: 456.5, height: 0 },
    { x: 396.5, z: 450, height: 0 }, { x: 396.5, z: 443.5, height: 0 }, { x: 394.5, z: 443.5, height: 0 },
    { x: 394.5, z: 414.5, height: 0 }, { x: 396.5, z: 414.5, height: 0 },
    { x: 396.5, z: 405, height: 0 }, { x: 396.5, z: 395.5, height: 0 }, { x: 394.5, z: 395.5, height: 0 },
    { x: 394.5, z: 365.5, height: 0 }, { x: 382.5, z: 365.5, height: 0 }],
  [{ x: 394.5, z: 414.5, height: 0 }, { x: 382.5, z: 414.5, height: 0 }, { x: 382.5, z: 417, height: 0 }],
];

const pitch = 0.2, angle = Math.atan(pitch), roofY = (x) => 5.5 + Math.abs(x) * pitch;
const roofSlices = Array.from({ length: 75 }, (_, index) => {
  const min = -9.3 + index * 0.25, max = Math.min(9.3, min + 0.25);
  const near = min <= 0 && max >= 0 ? 0 : Math.min(Math.abs(min), Math.abs(max));
  const far = Math.max(Math.abs(min), Math.abs(max));
  return { x: (min + max) / 2, z: 0, w: max - min, d: 18.6, minY: roofY(near) - 0.16, maxY: roofY(far) + 0.13 };
});
const roofParts = [...roofSlices, { x: 0, z: 9.65, w: 7.2, d: 1.3, minY: 3.34, maxY: 3.54 }];
export const SHELL_ROOFS = roofParts.map(({ x, z, w, d, minY, maxY }) => ({
  minX: SHELL_STATION.x - x - w / 2, maxX: SHELL_STATION.x - x + w / 2,
  minZ: SHELL_STATION.z - z - d / 2, maxZ: SHELL_STATION.z - z + d / 2, minY, maxY,
}));

const BOX = new THREE.BoxGeometry(1, 1, 1);
const ROUND = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
const M = {
  wall: new THREE.MeshStandardMaterial({ color: 0xd8ddd3, roughness: 0.84 }),
  wallFace: new THREE.MeshStandardMaterial({ color: 0xd8ddd3, roughness: 0.84, side: THREE.DoubleSide }),
  floor: new THREE.MeshStandardMaterial({ color: 0xb9c9c3, roughness: 0.9 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x203e49, roughness: 0.55, metalness: 0.35 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x9db8bc, roughness: 0.38, metalness: 0.7 }),
  wood: new THREE.MeshStandardMaterial({ color: 0xb98d65, roughness: 0.85 }),
  teal: new THREE.MeshStandardMaterial({ color: 0x4e9995, roughness: 0.55, metalness: 0.2 }),
  solar: new THREE.MeshStandardMaterial({ color: 0x24516b, roughness: 0.32, metalness: 0.35 }),
  roof: new THREE.MeshStandardMaterial({ color: 0x203e49, roughness: 0.55, metalness: 0.35, side: THREE.DoubleSide }),
  glass: new THREE.MeshStandardMaterial({ color: 0xb9ded8, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide, roughness: 0.2 }),
  light: new THREE.MeshStandardMaterial({ color: 0xe4fff0, emissive: 0x7ae6ce, emissiveIntensity: 0.7 }),
};

export function createShellRoofGeometry() {
  const vertices = [], y0 = 5.5, y1 = roofY(9.3), z0 = -9.3, z1 = 9.3, thickness = 0.16;
  const quad = (a, b, c, d) => vertices.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (const side of [-1, 1]) {
    const a = [0, y0, z0], b = [side * 9.3, y1, z0], c = [side * 9.3, y1, z1], d = [0, y0, z1];
    const low = (p) => [p[0], p[1] - thickness, p[2]];
    if (side < 0) { quad(a, b, c, d); quad(low(d), low(c), low(b), low(a)); }
    else { quad(a, d, c, b); quad(low(a), low(b), low(c), low(d)); }
    quad(a, low(a), low(b), b); quad(d, c, low(c), low(d));
    quad(b, low(b), low(c), c);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3)); geometry.computeVertexNormals();
  return geometry;
}
const ROOF = createShellRoofGeometry();

function sign(title, detail, width, height) {
  const canvas = document.createElement('canvas'); canvas.height = 160; canvas.width = Math.ceil(160 * width / height);
  const context = canvas.getContext('2d'); if (!context) throw new Error(`储物更衣站无法创建标识：${title}`);
  context.fillStyle = '#203e49'; context.fillRect(0, 0, canvas.width, canvas.height);
  context.textAlign = 'center'; context.fillStyle = '#f5f7ec'; context.font = 'bold 62px sans-serif'; context.fillText(title, canvas.width / 2, 78);
  context.fillStyle = '#a9e4d4'; context.font = '24px sans-serif'; context.fillText(detail, canvas.width / 2, 125);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
}

export function createShellStation() {
  const group = new THREE.Group(), colliders = [], layerColliders = [], batches = new Map(), anchor = new THREE.Object3D();
  group.name = 'SHELL coastal lockers and changing';
  function part(geometry, material, x, y, z, w, h, d, turn = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry); if (!materials.has(material)) materials.set(material, []);
    anchor.position.set(x, y, z); anchor.rotation.set(0, 0, turn); anchor.scale.set(w, h, d); anchor.updateMatrix();
    materials.get(material).push(anchor.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d, turn = 0) => part(BOX, material, x, y, z, w, h, d, turn);
  const round = (material, x, y, z, width, height) => part(ROUND, material, x, y, z, width, height, width);
  function solid(x, z, w, d, top) {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      kind: 'building', cameraMaxY: top, flightMaxY: top, walkMaxY: top });
  }
  function layer({ x, z, w, d, minY, maxY }) {
    layerColliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind: 'building' });
  }
  function detailBox(material, x, y, z, w, h, d) {
    box(material, x, y, z, w, h, d);
    layer({ x, z, w, d, minY: y - h / 2, maxY: y + h / 2 });
  }
  function label(title, detail, x, y, z, w, h, turn = 0) {
    const face = sign(title, detail, w, h); face.position.set(x, y, z); face.rotation.y = turn; group.add(face);
  }

  box(M.floor, 0, -0.025, 0, 20, 0.05, 20);
  for (const x of [-8, -4, 0, 4, 8]) box(M.metal, x, 0.006, 0, 0.018, 0.012, 18.4);
  for (const z of [-8, -4, 0, 4, 8]) box(M.metal, 0, 0.007, z, 18.4, 0.012, 0.018);
  for (const x of [-5.7, 5.7]) {
    box(M.wall, x, 0.3, 9.2, 7, 0.6, 0.2); box(M.glass, x, 1.9, 9.2, 6.8, 2.6, 0.08);
    box(M.wall, x, 3.48, 9.2, 7, 0.56, 0.2);
    solid(x, 9.2, 6.8, 0.08, 3.2); solid(x, 9.2, 7, 0.2, 0.6);
    layer({ x, z: 9.2, w: 7, d: 0.2, minY: 3.2, maxY: 3.76 });
    for (const dx of [-3.35, 0, 3.35]) detailBox(M.dark, x + dx, 1.9, 9.28, 0.1, 2.65, 0.1);
  }
  for (const x of [-2.2, 2.2]) detailBox(M.dark, x, 1.7, 9.25, 0.12, 3.4, 0.15);
  box(M.dark, 0, 3.5, 9.2, 4.4, 0.28, 0.2); layer({ x: 0, z: 9.2, w: 4.4, d: 0.22, minY: 3.36, maxY: 4.8 });
  box(M.teal, 0, 4.25, 9.2, 18.4, 1.1, 0.22);
  layer({ x: 0, z: 9.2, w: 18.4, d: 0.22, minY: 3.7, maxY: 4.8 });
  label('SHELL / 滨海储物与更衣站', 'LOCKERS  ·  CHANGING  ·  COAST', 0, 4.25, 9.34, 17.6, 0.82);
  box(M.dark, 0, 3.44, 9.65, 7.2, 0.2, 1.3); detailBox(M.light, 0, 3.32, 9.65, 6.4, 0.03, 0.95);
  for (const side of [-1, 1]) {
    box(M.wall, side * 9.2, 3.63, -5.4, 0.2, 7.26, 7.6);
    box(M.wall, side * 9.2, 0.35, 3.8, 0.2, 0.7, 10.8);
    box(M.glass, side * 9.2, 2.25, 3.8, 0.08, 3.1, 10.8);
    box(M.wall, side * 9.2, 5.42, 3.8, 0.2, 3.64, 10.8);
    for (const z of [-1.5, 2.2, 5.8, 9.1]) detailBox(M.dark, side * 9.12, 2.1, z, 0.1, 3.4, 0.1);
    solid(side * 9.2, 0, 0.2, 18.4, 7.35);
  }
  box(M.wall, 0, 2.4, -9.2, 18.4, 4.8, 0.2); solid(0, -9.2, 18.4, 0.2, 4.8);
  const gable = new THREE.Shape(); gable.moveTo(-9.2, 4.8); gable.lineTo(-9.2, roofY(9.2) - 0.15);
  gable.lineTo(0, 5.34); gable.lineTo(9.2, roofY(9.2) - 0.15); gable.lineTo(9.2, 4.8); gable.closePath();
  const clerestory = new THREE.Mesh(new THREE.ShapeGeometry(gable), M.glass); clerestory.position.z = 9.18; group.add(clerestory);
  const backGable = new THREE.Mesh(new THREE.ShapeGeometry(gable), M.wallFace); backGable.position.z = -9.2; group.add(backGable);
  for (let i = -9; i <= 9; i += 1) {
    const edge = Math.abs(i) === 9, x = edge ? Math.sign(i) * 8.85 : i, w = edge ? 0.7 : 1;
    for (const z of [-9.2, 9.18]) layer({ x, z, w, d: 0.2, minY: 4.8, maxY: roofY(Math.abs(x) + w / 2) - 0.15 });
  }
  part(ROOF, M.roof, 0, 0, 0, 1, 1, 1);
  for (const side of [-1, 1]) for (const x of [1.3, 3.1, 4.9, 6.7, 8.5]) for (const z of [-6, 0, 6]) {
    const cx = side * x; box(M.solar, cx, roofY(cx) + 0.07, z, 1.5, 0.05, 4.9, side * angle);
    box(M.metal, cx, roofY(cx) + 0.105, z, 0.025, 0.012, 4.8, side * angle);
  }
  for (const roof of roofParts) layer(roof);
  for (const x of [-6, 0, 6]) for (const z of [-6, 0, 6]) detailBox(M.light, x, 4.95, z, 2.2, 0.035, 0.12);
  label('EXIT / 出口', 'WALKWAY', 0, 3.12, 9.04, 2.0, 0.45, Math.PI);

  // Cabinet shells and individual doors occupy a shared physical collision.
  box(M.dark, -4, 1.35, -8.3, 7.6, 2.7, 0.16);
  for (const x of [-7.55, -6.35, -5.15, -3.95, -2.75, -1.55, -0.45]) box(M.metal, x, 1.35, -7.6, 0.08, 2.7, 1.4);
  for (const y of [0.05, 2.65]) box(M.metal, -4, y, -7.6, 7.2, 0.1, 1.4);
  for (const x of [-7, -5.8, -4.6, -3.4, -1]) {
    box(M.teal, x, 1.35, -6.88, 1.0, 2.42, 0.09);
    detailBox(M.dark, x + 0.34, 1.42, -6.82, 0.08, 0.24, 0.05);
    detailBox(M.light, x + 0.34, 1.6, -6.815, 0.055, 0.045, 0.03);
  }
  solid(-4, -7.6075, 7.6, 1.545, 2.75);
  // The demo door opens outward; reserve only its swing envelope.
  solid(-2.2, -6.53, 1.1, 0.88, 2.75);
  label('智能储物 / 演示柜', 'PRESS E  ·  NO REAL STORAGE', -3.6, 3.05, -8.99, 7.0, 0.62);
  box(M.dark, 0.8, 1.25, -8.2, 1.4, 2.5, 1.4); solid(0.8, -8.2, 1.4, 1.4, 2.5);
  detailBox(M.light, 0.8, 1.65, -7.48, 1.05, 0.65, 0.06);
  detailBox(M.teal, 0.8, 0.98, -7.47, 0.8, 0.18, 0.06);
  for (const x of [0.5, 0.8, 1.1]) detailBox(M.metal, x, 0.75, -7.46, 0.16, 0.12, 0.06);
  label('模拟操作', 'NO STORAGE', 0.8, 2.15, -7.43, 1.25, 0.38);

  // Shoe bench with visible supports and a small storage rack beneath it.
  box(M.wood, 4.4, 0.53, 3.3, 4.2, 0.16, 0.85); solid(4.4, 3.3, 4.2, 0.95, 0.75);
  for (const x of [2.55, 6.25]) for (const z of [3.0, 3.6]) box(M.dark, x, 0.23, z, 0.09, 0.46, 0.09);
  box(M.metal, 4.4, 0.22, 3.3, 3.7, 0.06, 0.64);
  for (const x of [3.1, 3.7, 4.7, 5.3]) box(M.dark, x, 0.31, 3.25, 0.24, 0.13, 0.48);
  label('换鞋休息区', 'BENCH  ·  SHOE RACK', 5.8, 2.55, 9.04, 4.2, 0.55, Math.PI);

  // Two screened cubicles have separate openings and remain walkable inside.
  for (const x of [2.1, 5.3, 8.5]) { box(M.wall, x, 1.25, -5.8, 0.12, 2.5, 6.4); solid(x, -5.8, 0.16, 6.4, 2.5); }
  for (const x of [2.8, 6.0]) { box(M.wall, x, 1.25, -2.65, 1.3, 2.5, 0.12); solid(x, -2.65, 1.3, 0.16, 2.5); }
  // A screen and the cubicle fronts form a turn-in passage, screening both bays from the public aisle.
  const screen = new THREE.Mesh(BOX, M.wall); screen.name = 'SHELL changing screen';
  screen.position.set(5.3, 1.2, -1); screen.scale.set(6.4, 2.4, 0.14); screen.castShadow = true; screen.receiveShadow = true; group.add(screen);
  solid(5.3, -1, 6.4, 0.18, 2.4);
  for (const x of [2.1, 5.3, 8.5]) detailBox(M.dark, x, 1.2, -0.91, 0.06, 2.4, 0.04);
  detailBox(M.metal, 5.3, 2.42, -1, 6.4, 0.04, 0.16);
  label('更衣区入口  ←', 'CHANGING AREA', 5.3, 2.02, -0.86, 4.2, 0.55);
  for (const x of [3.6, 6.8]) {
    box(M.wood, x, 0.53, -8.25, 1.5, 0.12, 0.55); solid(x, -8.25, 1.5, 0.6, 0.65);
    detailBox(M.metal, x, 1.85, -9.03, 0.8, 0.08, 0.1);
    for (const dx of [-0.25, 0, 0.25]) detailBox(M.dark, x + dx, 1.72, -8.95, 0.06, 0.22, 0.12);
  }
  label('更衣间', 'CHANGING', 5.3, 3.05, -9.04, 4.2, 0.55);

  // Basin and tap are static fixtures; the station does not simulate water.
  box(M.dark, 8.1, 0.52, 1.5, 1.5, 1.04, 1.6); solid(8.1, 1.5, 1.5, 1.6, 1.7);
  round(M.wall, 8.1, 1.11, 1.5, 1.0, 0.14); round(M.metal, 8.1, 1.18, 1.5, 0.68, 0.06);
  round(M.metal, 8.55, 1.38, 1.05, 0.09, 0.5); box(M.metal, 8.35, 1.6, 1.05, 0.42, 0.09, 0.09);
  label('洗手台', 'STATIC FIXTURE', 8.99, 2.35, 1.5, 2.5, 0.5, -Math.PI / 2);
  // Signs are thin surfaces mounted on the surrounding walls and screens.
  layer({ x: 0, z: 9.34, w: 17.6, d: 0.002, minY: 3.84, maxY: 4.66 });
  layer({ x: 0, z: 9.04, w: 2, d: 0.002, minY: 2.895, maxY: 3.345 });
  layer({ x: -3.6, z: -8.99, w: 7, d: 0.002, minY: 2.74, maxY: 3.36 });
  layer({ x: 0.8, z: -7.43, w: 1.25, d: 0.002, minY: 1.96, maxY: 2.34 });
  layer({ x: 5.8, z: 9.04, w: 4.2, d: 0.002, minY: 2.275, maxY: 2.825 });
  layer({ x: 5.3, z: -0.86, w: 4.2, d: 0.002, minY: 1.745, maxY: 2.295 });
  layer({ x: 5.3, z: -9.04, w: 4.2, d: 0.002, minY: 2.775, maxY: 3.325 });
  layer({ x: 8.99, z: 1.5, w: 0.002, d: 2.5, minY: 2.1, maxY: 2.6 });
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.43, 32).rotateX(-Math.PI / 2), M.light);
  marker.name = 'SHELL locker demo marker'; marker.position.set(-2.2, 0.025, -4.5); group.add(marker);

  for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length); mesh.name = 'SHELL architectural detail';
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix)); mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  }
  const light = new THREE.PointLight(0xe9ffed, 75, 22, 2); light.position.set(0, 4.4, -1); group.add(light);
  return { group, colliders, layerColliders, width: 20, depth: 21, height: 7.5,
    shelters: roofParts.map(({ x, z, w, d, minY, maxY }) => ({ x, z, w, d, y: (minY + maxY) / 2, h: maxY - minY })),
    entrances: [{ axis: 'z', side: 1, offset: 9.2, width: 4.4 }] };
}

export function nearShellLocker(position) {
  const x = SHELL_STATION.x - position.x, z = SHELL_STATION.z - position.z;
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.7 && Math.hypot(x + 2.2, z + 4.5) < 1.35;
}

export function createShellActivity() {
  const group = new THREE.Group(); group.name = 'SHELL simulated locker';
  group.position.set(SHELL_STATION.x, 0, SHELL_STATION.z); group.rotation.y = Math.PI;
  const pivot = new THREE.Group(); pivot.name = 'SHELL demo locker door'; pivot.position.set(-2.7, 0, -6.88); group.add(pivot);
  const door = new THREE.Mesh(BOX, M.teal); door.position.set(0.5, 1.35, 0); door.scale.set(1, 2.42, 0.09); pivot.add(door);
  const handle = new THREE.Mesh(BOX, M.dark); handle.position.set(0.84, 1.42, 0.07); handle.scale.set(0.08, 0.24, 0.05); pivot.add(handle);
  const status = new THREE.Mesh(BOX, M.light); status.position.set(0.84, 1.6, 0.075); status.scale.set(0.055, 0.045, 0.03); pivot.add(status);
  let open = false; group.visible = false;
  return {
    group,
    hint(position) { return nearShellLocker(position) ? '储物柜演示 · 按 E 开关（模拟，不存放物品）' : ''; },
    interact() { open = !open; pivot.rotation.y = open ? -Math.PI / 4 : 0; return { message: `储物柜演示：${open ? '打开' : '关闭'}（模拟）` }; },
    update(visible) { group.visible = visible; },
  };
}
