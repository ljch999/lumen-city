import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const SWITCH_PAVILION = { x: 67.5, z: 832.5, entranceX: 67.5, entranceZ: 822.25 };
export const SWITCH_NAVIGATION_AREAS = [{ minX: 66, maxX: 114, minZ: 817, maxZ: 824 }];
export const SWITCH_NAVIGATION_ROUTES = [[
  { x: 67.5, z: 822.25, height: 0 }, { x: 67.5, z: 818.5, height: 0 },
  { x: 112.5, z: 818.5, height: 0 }, { x: 112.5, z: 822.25, height: 0 },
]];

const PROFILE = [[-9.2, 4.8], [-5.5, 8], [-1.7, 6.4], [2.2, 10.2], [9.2, 5.2]];
const sliceRoof = (count) => PROFILE.slice(0, -1).flatMap(([x1, y1], segment) => {
  const [x2, y2] = PROFILE[segment + 1];
  return Array.from({ length: count }, (_, index) => {
    const a = index / count, b = (index + 1) / count;
    const left = THREE.MathUtils.lerp(x1, x2, a), right = THREE.MathUtils.lerp(x1, x2, b);
    const low = THREE.MathUtils.lerp(y1, y2, a), high = THREE.MathUtils.lerp(y1, y2, b);
    return { x: (left + right) / 2, z: 0, w: right - left, d: 18.4,
      minY: Math.min(low, high) - 0.26, maxY: Math.max(low, high) };
  });
});
const roofSlices = sliceRoof(16), rainSlices = sliceRoof(4);
const beamZ = [-8.9, -4.45, 0, 4.45, 8.9];
// Bound short sections of each rotated roof beam while leaving the spaces between beams open.
const beamSlices = beamZ.flatMap((z) => PROFILE.slice(0, -1).flatMap(([x1, y1], segment) => {
  const [x2, y2] = PROFILE[segment + 1], angle = Math.atan2(y2 - y1, x2 - x1);
  const length = Math.hypot(x2 - x1, y2 - y1) / 16;
  const halfX = (Math.abs(Math.cos(angle)) * length + Math.abs(Math.sin(angle)) * 0.14) / 2;
  const halfY = (Math.abs(Math.sin(angle)) * length + Math.abs(Math.cos(angle)) * 0.14) / 2;
  return Array.from({ length: 16 }, (_, index) => {
    const t = (index + 0.5) / 16;
    const x = THREE.MathUtils.lerp(x1, x2, t), y = THREE.MathUtils.lerp(y1, y2, t) - 0.26 - 0.07 / Math.cos(angle);
    return { x, z, w: 2 * halfX, d: 0.18, minY: y - halfY, maxY: y + halfY };
  });
}));
const lamps = [-6, -2, 2, 6].flatMap((x) => [-6, 0, 6].map((z) => ({ x, z })));
const lampSupports = lamps.flatMap(({ x, z }) => [-0.45, 0.45].map((offset) => {
  const sx = x + offset, segment = PROFILE.findIndex(([x1], index) => index < PROFILE.length - 1 && sx >= x1 && sx <= PROFILE[index + 1][0]);
  if (segment < 0) throw new Error(`轨道体验馆吊杆超出屋顶：${sx}`);
  const [x1, y1] = PROFILE[segment], [x2, y2] = PROFILE[segment + 1];
  const top = THREE.MathUtils.lerp(y1, y2, (sx - x1) / (x2 - x1)) - 0.26 + 0.02;
  return { x: sx, z, w: 0.04, d: 0.04, minY: 4.45, maxY: top };
}));
const canopy = { x: -0.7, z: 9.75, w: 7.2, d: 1.7, minY: 3.43, maxY: 3.68 };
const gables = roofSlices.flatMap(({ x, w, maxY }) => [-9.2, 9.2].map((z) => ({ x, z, w, d: 0.15, minY: 4.78, maxY })));
const signVolume = { x: 0, z: 9.27, w: 8.2, d: 0.08, minY: 5.1, maxY: 5.9 };
const worldBox = ({ x, z, w, d, minY, maxY }) => ({
  minX: SWITCH_PAVILION.x - x - w / 2, maxX: SWITCH_PAVILION.x - x + w / 2,
  minZ: SWITCH_PAVILION.z - z - d / 2, maxZ: SWITCH_PAVILION.z - z + d / 2, minY, maxY,
});
export const SWITCH_ROOFS = [...rainSlices, canopy].map(worldBox);
export const SWITCH_VOLUMES = [...roofSlices, ...beamSlices, ...lampSupports, canopy, ...gables, signVolume].map(worldBox);

export function createSwitchRoofGeometry() {
  const shape = new THREE.Shape();
  PROFILE.forEach(([x, y], index) => index ? shape.lineTo(x, y) : shape.moveTo(x, y));
  for (const [x, y] of [...PROFILE].reverse()) shape.lineTo(x, y - 0.26);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 18.4, bevelEnabled: false });
  geometry.translate(0, 0, -9.2);
  return geometry;
}
export function createSwitchGableGeometry() {
  const shape = new THREE.Shape(); shape.moveTo(PROFILE[0][0], 4.8);
  for (const [x, y] of PROFILE) shape.lineTo(x, y);
  shape.lineTo(PROFILE.at(-1)[0], 4.8); shape.closePath();
  return new THREE.ShapeGeometry(shape);
}

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
const WHEEL = new THREE.CylinderGeometry(0.5, 0.5, 1, 32).rotateX(Math.PI / 2);
const HEADLIGHT = CYLINDER.clone().rotateZ(Math.PI / 2);
const LAMP = CYLINDER.clone().rotateX(Math.PI / 2);
const ROOF = createSwitchRoofGeometry(), GABLE = createSwitchGableGeometry();
const M = {
  floor: new THREE.MeshStandardMaterial({ color: 0xc3d1cb, roughness: 0.86 }),
  seam: new THREE.MeshStandardMaterial({ color: 0x91a5a2, roughness: 0.86 }),
  stone: new THREE.MeshStandardMaterial({ color: 0xdce1d8, roughness: 0.76 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x253f4c, metalness: 0.7, roughness: 0.34 }),
  roof: new THREE.MeshStandardMaterial({ color: 0x5a7880, metalness: 0.56, roughness: 0.38, side: THREE.DoubleSide }),
  glass: new THREE.MeshStandardMaterial({ color: 0xa5d6d4, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false, roughness: 0.24 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x1b3038, metalness: 0.48, roughness: 0.42 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xb9ccca, metalness: 0.8, roughness: 0.28 }),
  track: new THREE.MeshStandardMaterial({ color: 0x7e918f, metalness: 0.72, roughness: 0.38 }),
  orange: new THREE.MeshStandardMaterial({ color: 0xda9a58, metalness: 0.35, roughness: 0.44 }),
  train: new THREE.MeshStandardMaterial({ color: 0xd7e5de, metalness: 0.48, roughness: 0.33 }),
  window: new THREE.MeshStandardMaterial({ color: 0x2f6671, metalness: 0.42, roughness: 0.25 }),
  black: new THREE.MeshStandardMaterial({ color: 0x101f26, metalness: 0.35, roughness: 0.42 }),
  light: new THREE.MeshStandardMaterial({ color: 0xc5fff2, emissive: 0x69d6cb, emissiveIntensity: 0.38 }),
};

function label(title, subtitle, width, height) {
  const canvas = document.createElement('canvas'); canvas.height = 160; canvas.width = Math.ceil(160 * width / height);
  const ctx = canvas.getContext('2d'); if (!ctx) throw new Error(`轨道体验馆无法创建标识：${title}`);
  ctx.fillStyle = '#1c3e4b'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center'; ctx.fillStyle = '#f0f8f2'; ctx.font = 'bold 52px sans-serif'; ctx.fillText(title, canvas.width / 2, 70);
  ctx.fillStyle = '#addad5'; ctx.font = '22px sans-serif'; ctx.fillText(subtitle, canvas.width / 2, 124);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
}

export function createSwitchPavilion() {
  const group = new THREE.Group(), colliders = [], layerColliders = [], batches = new Map(), anchor = new THREE.Object3D();
  group.name = 'SWITCH rail operations pavilion';
  const evening = M.light.clone();
  function part(geometry, material, x, y, z, w, h, d, rz = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry); if (!materials.has(material)) materials.set(material, []);
    anchor.position.set(x, y, z); anchor.rotation.set(0, 0, rz); anchor.scale.set(w, h, d); anchor.updateMatrix();
    materials.get(material).push(anchor.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d, rz = 0) => part(BOX, material, x, y, z, w, h, d, rz);
  function named(name, geometry, material, x, y, z, w, h, d) {
    const mesh = new THREE.Mesh(geometry, material); mesh.name = `SWITCH ${name}`;
    mesh.position.set(x, y, z); mesh.scale.set(w, h, d); mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh); return mesh;
  }
  function solid(x, z, w, d, top) {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      kind: 'building', cameraMaxY: top, flightMaxY: top, walkMaxY: top });
  }
  function layer({ x, z, w, d, minY, maxY }) {
    layerColliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind: 'building' });
  }
  function sign(title, subtitle, x, y, z, w, h) {
    const face = label(title, subtitle, w, h); face.name = `SWITCH sign ${title}`;
    face.position.set(x, y, z); group.add(face);
  }

  box(M.floor, 0, -0.025, 0, 18.4, 0.05, 18.4);
  for (const x of [-8, -4, 0, 4, 8]) box(M.seam, x, 0.008, 0, 0.018, 0.01, 18);
  for (const z of [-8, -4, 0, 4, 8]) box(M.seam, 0, 0.012, z, 18, 0.01, 0.018);
  named('folded roof', ROOF, M.roof, 0, 0, 0, 1, 1, 1);
  for (const z of [-9.2, 9.2]) named(`gable ${z}`, GABLE, M.glass, 0, 0, z, 1, 1, 1);
  for (const z of beamZ) for (let i = 0; i < PROFILE.length - 1; i += 1) {
    const [x1, y1] = PROFILE[i], [x2, y2] = PROFILE[i + 1], angle = Math.atan2(y2 - y1, x2 - x1);
    box(M.frame, (x1 + x2) / 2, (y1 + y2) / 2 - 0.26 - 0.07 / Math.cos(angle), z,
      Math.hypot(x2 - x1, y2 - y1), 0.14, 0.18, angle);
  }
  for (const side of [-1, 1]) {
    box(M.stone, side * 9.1, 0.35, 0, 0.2, 0.7, 18.4);
    box(M.glass, side * 9.1, 2.65, 0, 0.08, 3.9, 18.4);
    for (const z of [-9, -6, -3, 0, 3, 6, 9]) box(M.frame, side * 9.1, 2.45, z, 0.22, 4.9, 0.12);
    solid(side * 9.1, 0, 0.28, 18.4, 4.9);
  }
  box(M.stone, 0, 2.4, -9.1, 18.2, 4.8, 0.2); solid(0, -9.1, 18.2, 0.28, 4.8);
  for (const x of [-5.75, 5.75]) {
    box(M.stone, x, 0.35, 9.1, 6.9, 0.7, 0.2);
    box(M.glass, x, 2.65, 9.1, 6.8, 3.9, 0.08);
    for (const dx of [-3.4, -1.7, 0, 1.7, 3.4]) box(M.frame, x + dx, 2.45, 9.12, 0.11, 4.9, 0.14);
    solid(x, 9.1, 6.9, 0.28, 4.9);
  }
  for (const x of [-2.3, 2.3]) {
    box(M.steel, x, 1.8, 9.14, 0.12, 3.6, 0.18);
    layer({ x, z: 9.14, w: 0.14, d: 0.2, minY: 0, maxY: 3.6 });
  }
  box(M.frame, 0, 4.2, 9.12, 4.6, 1.4, 0.24);
  layer({ x: 0, z: 9.12, w: 4.6, d: 0.24, minY: 3.5, maxY: 4.9 });
  named('entry canopy', BOX, M.frame, -0.7, 3.57, 9.75, 7.2, 0.22, 1.7);
  box(evening, -0.7, 3.445, 9.75, 6.5, 0.03, 1.45);
  sign('SWITCH / 城市轨道体验馆', 'RAIL  ·  SIGNAL  ·  SIMULATION', 0, 5.5, 9.28, 8.2, 0.8);
  for (const volume of [...roofSlices, ...beamSlices, canopy, ...gables, signVolume]) layer(volume);

  named('demonstration plinth', BOX, M.frame, 0, 0.5, -1.3, 6.4, 1, 3);
  named('demonstration top', BOX, M.stone, 0, 1.04, -1.3, 6.8, 0.08, 3.4);
  for (const z of [-1.93, -1.47]) named(`rail ${z}`, BOX, M.steel, 0, 1.16, z, 5.8, 0.04, 0.05);
  for (let i = -6; i <= 6; i += 1) box(M.track, i * 0.43, 1.11, -1.7, 0.13, 0.06, 0.7);
  box(M.orange, 0, 1.088, -0.2, 5.8, 0.016, 0.06);
  solid(0, -1.3, 6.9, 3.5, 1.08);
  // Reserve the miniature train's full range along the track, whether running or paused.
  layer({ x: 0, z: -1.7, w: 5.8, d: 0.7, minY: 1.08, maxY: 1.86 });
  layer({ x: 0, z: -0.2, w: 5.8, d: 0.06, minY: 1.08, maxY: 1.096 });
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.43, 32).rotateX(-Math.PI / 2), M.light);
  marker.name = 'SWITCH rail simulation marker'; marker.position.set(0, 0.025, 2.25); group.add(marker);
  sign('行车演示 / 模拟', 'E  ·  RUN / STOP', 0, 3.1, -8.98, 6.4, 0.58);

  named('signal pedestal', BOX, M.frame, -6, 0.5, -4.2, 2.2, 1, 1.65);
  named('signal top', BOX, M.stone, -6, 1.04, -4.2, 2.3, 0.08, 1.75);
  named('signal foot', BOX, M.steel, -6, 1.13, -4.2, 0.65, 0.1, 0.55);
  named('signal post', CYLINDER, M.frame, -6, 1.84, -4.2, 0.16, 1.32, 0.16);
  named('signal housing', BOX, M.dark, -6, 2.5, -4.2, 0.62, 0.8, 0.24);
  solid(-6, -4.2, 2.3, 1.75, 1.08);
  layer({ x: -6, z: -4.2, w: 0.65, d: 0.55, minY: 1.08, maxY: 1.18 });
  layer({ x: -6, z: -4.2, w: 0.16, d: 0.16, minY: 1.18, maxY: 2.5 });
  layer({ x: -6, z: -4.2, w: 0.62, d: 0.24, minY: 2.1, maxY: 2.9 });
  for (const y of [2.32, 2.66]) layer({ x: -6, z: -4.06, w: 0.24, d: 0.04, minY: y - 0.12, maxY: y + 0.12 });
  sign('信号设备', 'SIGNAL  ·  DEMONSTRATION', -6, 3.5, -8.98, 4.6, 0.55);

  named('rail section pedestal', BOX, M.frame, 6, 0.5, -4.2, 2.5, 1, 1.8);
  named('rail section top', BOX, M.stone, 6, 1.04, -4.2, 2.6, 0.08, 1.9);
  for (const z of [-4.55, -3.85]) named(`rail section ${z}`, BOX, M.steel, 6, 1.16, z, 2.2, 0.04, 0.06);
  for (const x of [5.1, 5.55, 6, 6.45, 6.9]) box(M.track, x, 1.11, -4.2, 0.13, 0.06, 1.0);
  solid(6, -4.2, 2.6, 1.9, 1.2);
  sign('轨道结构', 'RAIL  ·  SLEEPER  ·  BASE', 6, 3.5, -8.98, 4.6, 0.55);

  for (const { x, z } of lamps) {
    box(evening, x, 4.45, z, 1.2, 0.04, 0.1);
    layer({ x, z, w: 1.2, d: 0.1, minY: 4.43, maxY: 4.47 });
  }
  for (const support of lampSupports) {
    box(M.frame, support.x, (support.minY + support.maxY) / 2, support.z, support.w, support.maxY - support.minY, support.d);
    layer(support);
  }
  for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length); mesh.name = 'SWITCH architectural detail';
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix)); mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  }
  const light = new THREE.PointLight(0xc4fff4, 54, 23, 2); light.position.set(0, 4.3, 0); group.add(light);
  return { group, colliders, layerColliders, width: 18.8, depth: 21.2, height: 10.2,
    shelters: [...rainSlices, canopy].map(({ x, z, w, d, minY, maxY }) => ({ x, z, w, d, y: (minY + maxY) / 2, h: maxY - minY })),
    entrances: [{ axis: 'z', side: 1, offset: 9.1, width: 4.6 }],
    setNight(night) { evening.emissiveIntensity = 0.38 + night * 0.95; } };
}

export function nearSwitchControl(position) {
  const x = SWITCH_PAVILION.x - position.x, z = SWITCH_PAVILION.z - position.z;
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.7 && Math.hypot(x, z - 2.25) < 1.25;
}

export function createSwitchActivity() {
  const group = new THREE.Group(); group.name = 'SWITCH simulated rail movement';
  group.position.set(SWITCH_PAVILION.x, 0, SWITCH_PAVILION.z); group.rotation.y = Math.PI;
  const train = new THREE.Group(); train.name = 'SWITCH miniature train'; train.position.set(0, 0, -1.7); group.add(train);
  function trainPart(name, geometry, material, x, y, z, w, h, d) {
    const mesh = new THREE.Mesh(geometry, material); mesh.name = `SWITCH ${name}`; mesh.position.set(x, y, z); mesh.scale.set(w, h, d); train.add(mesh); return mesh;
  }
  trainPart('train body', BOX, M.train, 0, 1.52, 0, 1.7, 0.54, 0.64);
  trainPart('train roof', BOX, M.frame, 0, 1.825, 0, 1.64, 0.07, 0.6);
  for (const z of [-0.326, 0.326]) for (const x of [-0.55, -0.275, 0, 0.275, 0.55]) {
    trainPart('train window', BOX, M.window, x, 1.55, z, 0.21, 0.2, 0.015);
  }
  const wheels = [];
  for (const x of [-0.55, 0.55]) for (const z of [-0.23, 0.23]) {
    const wheel = trainPart('train wheel', WHEEL, M.black, x, 1.24, z, 0.12, 0.12, 0.12);
    const spoke = new THREE.Mesh(BOX, M.steel); spoke.name = 'SWITCH train wheel marker';
    spoke.position.set(0.2, 0, Math.sign(z) * 0.52); spoke.scale.set(0.32, 0.08, 0.03); wheel.add(spoke); wheels.push(wheel);
  }
  for (const x of [-0.86, 0.86]) for (const z of [-0.2, 0.2]) trainPart('train light', HEADLIGHT, M.light, x, 1.52, z, 0.04, 0.1, 0.1);
  const signals = [0xe35c53, 0x72f0bb].map((color, index) => {
    const mesh = new THREE.Mesh(LAMP, new THREE.MeshBasicMaterial({ color })); mesh.name = `SWITCH signal lamp ${index + 1}`;
    mesh.position.set(-6, index ? 2.32 : 2.66, -4.06); mesh.scale.set(0.24, 0.24, 0.04); group.add(mesh); return mesh;
  });
  let running = true, time = 0;
  function sync(detailed) { group.visible = detailed; signals[0].material.color.setHex(running ? 0x522b2b : 0xe35c53); signals[1].material.color.setHex(running ? 0x72f0bb : 0x245343); }
  sync(false);
  return {
    group,
    hint(position) { return nearSwitchControl(position) ? `轨道演示 · 按 E ${running ? '暂停' : '运行'}模拟列车` : ''; },
    interact() { running = !running; sync(true); return { message: `模拟列车：${running ? '运行' : '暂停'}` }; },
    update(delta, detailed) {
      if (running) time += delta;
      train.position.x = Math.sin(time * 0.4) * 1.85;
      for (const wheel of wheels) wheel.rotation.z = -train.position.x / 0.06;
      sync(detailed);
    },
  };
}
