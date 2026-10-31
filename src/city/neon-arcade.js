import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';
import { PLAYER_RADIUS } from './navigation.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const COLUMN = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const SPHERE = new THREE.SphereGeometry(0.5, 12, 8);
const M = {
  paving: new THREE.MeshStandardMaterial({ color: 0x8a9995, roughness: 0.95 }),
  floor: new THREE.MeshStandardMaterial({ color: 0x344151, roughness: 0.76 }),
  wall: new THREE.MeshStandardMaterial({ color: 0x293746, roughness: 0.83 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x172938, roughness: 0.48, metalness: 0.48 }),
  panel: new THREE.MeshStandardMaterial({ color: 0x4a6272, roughness: 0.6, metalness: 0.2 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xa8c4c9, roughness: 0.35, metalness: 0.68 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xa6d5d3, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, roughness: 0.16 }),
  screen: new THREE.MeshStandardMaterial({ color: 0x293d54, emissive: 0x1b4255, emissiveIntensity: 0.5, roughness: 0.35 }),
  cyan: new THREE.MeshStandardMaterial({ color: 0x81e8d9, emissive: 0x3bd4be, emissiveIntensity: 0.6, roughness: 0.4 }),
  pink: new THREE.MeshStandardMaterial({ color: 0xe59dd7, emissive: 0xc34aaf, emissiveIntensity: 0.5, roughness: 0.42 }),
  amber: new THREE.MeshStandardMaterial({ color: 0xecc58a, emissive: 0xd78740, emissiveIntensity: 0.45, roughness: 0.5 }),
  light: new THREE.MeshStandardMaterial({ color: 0xe8eee4, emissive: 0x88d8cf, emissiveIntensity: 0.35, roughness: 0.55 }),
  seat: new THREE.MeshStandardMaterial({ color: 0x596283, roughness: 0.83 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x577c68, roughness: 0.95 }),
};
let entranceSign, wallSign;

export function setArcadeLighting(night) {
  M.cyan.emissiveIntensity = 0.6 + night * 1.1;
  M.pink.emissiveIntensity = 0.5 + night * 1.0;
  M.amber.emissiveIntensity = 0.45 + night * 0.8;
  M.light.emissiveIntensity = 0.35 + night * 0.6;
  if (entranceSign) entranceSign.emissiveIntensity = 0.3 + night;
  if (wallSign) wallSign.emissiveIntensity = 0.25 + night * 0.6;
}

function builder(group) {
  const batches = new Map(), colliders = [], item = new THREE.Object3D();
  function part(geometry, material, x, y, z, w, h, d) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry);
    if (!materials.has(material)) materials.set(material, []);
    item.position.set(x, y, z); item.scale.set(w, h, d); item.updateMatrix();
    materials.get(material).push(item.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d) => part(BOX, material, x, y, z, w, h, d);
  const column = (material, x, y, z, w, h) => part(COLUMN, material, x, y, z, w, h, w);
  const sphere = (material, x, y, z, w, h, d) => part(SPHERE, material, x, y, z, w, h, d);
  const solid = (x, z, w, d, top) => colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
    kind: 'building', cameraMaxY: top, flightMaxY: top });
  function finish() {
    for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
      const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
      matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = !material.transparent; mesh.receiveShadow = true;
      group.add(mesh);
    }
    return colliders;
  }
  return { box, column, sphere, solid, finish };
}

function sign(draw, label) {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(`霓虹街机馆无法创建${label}：Canvas 2D 不可用`);
  draw(ctx);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.6 });
}

function signs(group) {
  if (!entranceSign) entranceSign = sign((ctx) => {
    ctx.fillStyle = '#172d3c'; ctx.fillRect(0, 0, 1024, 256);
    ctx.fillStyle = '#8ef6e4'; ctx.fillRect(34, 30, 16, 192);
    ctx.fillStyle = '#f5e7f8'; ctx.font = 'bold 88px sans-serif'; ctx.fillText('NEON  /  ARCADE', 78, 116);
    ctx.fillStyle = '#7ee4d7'; ctx.font = '32px sans-serif'; ctx.fillText('PLAY  ·  MUSIC  ·  CITY LIGHTS', 82, 186);
  }, '门头标识');
  if (!wallSign) wallSign = sign((ctx) => {
    ctx.fillStyle = '#21384a'; ctx.fillRect(0, 0, 1024, 256);
    ctx.fillStyle = '#a7f0e1'; ctx.font = 'bold 67px sans-serif'; ctx.fillText('RHYTHM  /  ONE', 48, 98);
    ctx.fillStyle = '#e4c5df'; ctx.font = '36px sans-serif'; ctx.fillText('STOP THE LIGHT IN THE ZONE', 50, 169);
  }, '互动说明');
  const front = new THREE.Mesh(new THREE.PlaneGeometry(9.1, 1.15), entranceSign);
  front.position.set(-2.5, 5.38, 11.69); front.name = 'neon arcade entrance sign'; group.add(front);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 1.35), wallSign);
  wall.position.set(0, 3.85, -9.23); wall.name = 'neon arcade instructions'; group.add(wall);
}

function shell(b) {
  b.box(M.paving, 0, -0.02, 0, 25, 0.04, 25);
  b.box(M.floor, 0, 0.015, -0.1, 20.9, 0.03, 19);
  for (let x = -9; x <= 9; x += 3) b.box(M.panel, x, 0.035, -0.1, 0.025, 0.012, 18.8);
  for (let z = -9; z <= 9; z += 3) b.box(M.panel, 0, 0.036, z, 20.7, 0.012, 0.025);
  b.box(M.wall, 0, 2.75, -9.5, 21, 5.5, 0.2); b.solid(0, -9.5, 21, 0.2, 5.5);
  for (const side of [-1, 1]) {
    b.box(M.wall, side * 10.4, 2.75, -5.7, 0.2, 5.5, 7.6);
    b.box(M.glass, side * 10.4, 2.75, 3.8, 0.08, 5.2, 11.2);
    b.solid(side * 10.4, -0.05, 0.2, 18.9, 5.5);
    for (const z of [-1.7, 1.1, 3.9, 6.7, 9.1]) b.box(M.metal, side * 10.4, 2.65, z, 0.16, 5.3, 0.11);
    b.box(M.frame, side * 10.4, 0.2, 3.8, 0.24, 0.4, 11.2);
    b.box(M.glass, side * 6.2, 2.35, 9.4, 8.2, 4.5, 0.08);
    b.solid(side * 6.2, 9.4, 8.2, 0.18, 5.5);
    for (const dx of [-4, -2, 0, 2, 4]) b.box(M.metal, side * 6.2 + dx, 2.35, 9.44, 0.1, 4.5, 0.16);
    b.box(M.frame, side * 6.2, 0.2, 9.44, 8.2, 0.4, 0.18);
    b.box(M.glass, side * 2.95, 1.8, 9.55, 1.7, 3.3, 0.06);
    b.box(M.metal, side * 2.1, 1.8, 9.6, 0.06, 3.3, 0.08);
    b.box(M.metal, side * 2.28, 1.55, 9.62, 0.06, 0.55, 0.1);
  }
  b.box(M.frame, 0, 3.95, 9.43, 4.1, 0.18, 0.2);
  b.box(M.wall, 0, 5.12, 9.43, 21, 0.76, 0.24);
  b.box(M.frame, 0, 5.62, -0.05, 21.2, 0.24, 19.2);
  b.box(M.panel, 0, 5.76, -0.05, 21.3, 0.08, 19.3);
  b.box(M.frame, 0, 4.65, 10.5, 12.5, 0.2, 2.3);
  b.box(M.cyan, 0, 4.54, 11.6, 12.2, 0.045, 0.07);
  for (const x of [-6, 6]) { b.column(M.metal, x, 2.25, 11.15, 0.18, 4.5); b.solid(x, 11.15, 0.22, 0.22, 4.5); }
  b.box(M.panel, 3.6, 7.65, -6.2, 13, 3.8, 6.3);
  for (const x of [-1.4, 1.1, 3.6, 6.1, 8.6]) {
    b.box(M.screen, x, 7.6, -3.02, 1.8, 2.6, 0.06);
    b.box(M.cyan, x, 6.23, -2.99, 1.85, 0.07, 0.06);
  }
  b.box(M.frame, 3.6, 9.61, -6.2, 13.2, 0.16, 6.5);
  b.box(M.pink, 3.6, 9.71, -2.95, 13, 0.055, 0.08);
  b.box(M.frame, 9.2, 7.2, 9.43, 2, 4.2, 0.3);
  b.box(M.cyan, 9.2, 7.2, 9.62, 1.7, 3.9, 0.06);
  for (const y of [5.6, 6.4, 7.2, 8, 8.8]) b.box(M.pink, 9.2, y, 9.67, 1.25, 0.11, 0.05);
  for (const x of [-6, 0, 6]) for (const z of [-6, -1.5, 3, 7.5]) b.box(M.light, x, 5.43, z, 2.1, 0.045, 0.14);
}

function furnishings(b) {
  const accents = [M.cyan, M.pink, M.amber, M.pink, M.cyan];
  for (const [index, x] of [-7, -3.5, 0, 3.5, 7].entries()) {
    const accent = accents[index];
    b.box(M.frame, x, 1.23, -6.5, 1.8, 2.46, 1.6);
    b.box(M.panel, x, 1.0, -5.58, 1.7, 0.2, 0.55);
    b.box(accent, x, 0.18, -5.67, 1.65, 0.07, 0.07);
    b.box(accent, x, 2.33, -5.66, 1.58, 0.18, 0.06);
    b.box(M.screen, x, 1.78, -5.68, 1.48, 0.92, 0.06);
    for (const dx of [-0.62, 0.62]) b.box(accent, x + dx, 1.78, -5.63, 0.055, 0.86, 0.06);
    for (const dx of [-0.45, 0.35, 0.55]) b.column(dx < 0 ? M.metal : accent, x + dx, 1.15, -5.44, 0.12, 0.1);
    if (index !== 2) {
      for (const dx of [-0.42, -0.14, 0.14, 0.42]) b.box(accent, x + dx, 1.76, -5.63, 0.12, 0.55 - Math.abs(dx) * 0.55, 0.04);
    }
    b.solid(x, -6.15, 1.85, 2.3, 2.5);
  }
  for (const side of [-1, 1]) {
    b.box(M.seat, side * 8.15, 0.45, 4.2, 3.2, 0.3, 1.25);
    b.box(M.seat, side * 9.6, 0.95, 4.2, 0.25, 1.0, 1.25);
    b.box(M.frame, side * 8.15, 0.18, 4.2, 3, 0.35, 1.1);
    b.solid(side * 8.15, 4.2, 3.25, 1.3, 1.45);
    b.column(M.frame, side * 8.7, 0.35, 7.8, 0.7, 0.7);
    b.column(M.metal, side * 8.7, 0.95, 7.8, 0.08, 0.8);
    b.sphere(M.leaf, side * 8.7, 1.55, 7.8, 0.9, 1.1, 0.9);
    b.solid(side * 8.7, 7.8, 0.75, 0.75, 2.1);
  }
  b.box(M.frame, 7.6, 0.55, -1.6, 3.7, 1.1, 1.1);
  b.box(M.panel, 7.6, 1.13, -1.6, 3.9, 0.08, 1.2);
  b.box(M.pink, 7.6, 0.36, -1.01, 3.3, 0.05, 0.04);
  b.solid(7.6, -1.6, 3.9, 1.2, 1.4);
}

export function arcadeLayeredArea(x, z) {
  return Math.abs(x) <= 10.65 + PLAYER_RADIUS && z >= -9.65 - PLAYER_RADIUS && z <= 11.65 + PLAYER_RADIUS;
}

export function arcadeWalkSurface(x, z, feet) {
  const roof = Math.abs(x) <= 10.65 + PLAYER_RADIUS && z >= -9.7 - PLAYER_RADIUS && z <= 9.6 + PLAYER_RADIUS && feet + 0.2 >= 5.8;
  const canopy = Math.abs(x) <= 6.25 + PLAYER_RADIUS && z >= 9.35 - PLAYER_RADIUS && z <= 11.65 + PLAYER_RADIUS && feet + 0.2 >= 4.75;
  return roof || canopy ? null : 0;
}

export function createNeonArcade() {
  const group = new THREE.Group(); group.name = 'Neon Arcade';
  const b = builder(group); shell(b); furnishings(b); signs(group);
  const light = new THREE.PointLight(0xc2e9eb, 82, 25, 2);
  light.name = 'neon arcade interior light'; light.position.set(0, 5, 0); group.add(light);
  const layer = (x, z, w, d, minY, maxY) => ({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
    minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind: 'building' });
  return {
    group, colliders: b.finish(), width: 25, depth: 25, height: 9.8,
    layerColliders: [layer(0, -0.05, 21.3, 19.3, 5.5, 5.8), layer(0, 10.5, 12.5, 2.3, 4.55, 4.75),
      layer(3.6, -6.2, 13.2, 6.5, 5.8, 9.72), layer(9.2, 9.43, 2, 0.3, 5.1, 9.3)],
    shelters: [{ x: 0, y: 5.65, z: -0.05, w: 21.3, h: 0.3, d: 19.3 }, { x: 0, y: 4.65, z: 10.5, w: 12.5, h: 0.2, d: 2.3 },
      { x: 3.6, y: 9.61, z: -6.2, w: 13.2, h: 0.16, d: 6.5 }],
    entrances: [{ axis: 'z', side: 1, offset: 9.4, width: 4.1 }],
    routes: [-3.5, 3.5].map((x, index) => ({ points: [{ x: index ? 0.8 : -0.8, z: 13.15 }, { x: index ? 0.8 : -0.8, z: 4.5 },
      { x, z: 4.5 }, { x, z: -4.6 }], capacity: 1, cycleGroup: 'neon-arcade', pauseEnd: 10 })),
  };
}

export function createNeonArcadeProxy() {
  const box = (palette, x, y, z, w, h, d) => ({ shape: 'box', palette, x, y, z, w, h, d });
  return [box('forecourt', 0, -0.02, 0, 25, 0.04, 25), box('glass', 0, 2.75, -0.05, 20.8, 5.5, 19),
    box('roof', 0, 5.62, -0.05, 21.2, 0.24, 19.2), box('glass', 3.6, 7.65, -6.2, 13, 3.8, 6.3),
    box('roof', 3.6, 9.61, -6.2, 13.2, 0.16, 6.5), box('innovationAccent', 3.6, 9.71, -2.95, 13, 0.055, 0.08),
    box('roof', 0, 4.65, 10.5, 12.5, 0.2, 2.3), box('innovationAccent', 9.2, 7.2, 9.43, 2, 4.2, 0.3)];
}

export function createArcadeActivity(centerX, centerZ) {
  const group = new THREE.Group(); group.name = 'Rhythm arcade activity'; group.position.set(centerX, 0, centerZ);
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('霓虹街机馆无法创建游戏屏幕：Canvas 2D 不可用');
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.7), new THREE.MeshBasicMaterial({ map: texture }));
  screen.name = 'rhythm arcade screen'; screen.position.set(0, 1.78, -5.61); group.add(screen);
  const cursor = new THREE.Mesh(new THREE.PlaneGeometry(0.045, 0.17), new THREE.MeshBasicMaterial({ color: 0xffd188 }));
  cursor.name = 'rhythm arcade cursor'; cursor.position.set(0, 1.65, -5.59); group.add(cursor);
  let running = false, phase = 0, hits = 0, attempts = 0, result = '';
  function draw() {
    ctx.fillStyle = '#102d3d'; ctx.fillRect(0, 0, 512, 256);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#a8f5e5'; ctx.font = 'bold 36px sans-serif'; ctx.fillText('RHYTHM / ONE', 256, 40);
    ctx.fillStyle = '#edf3e9'; ctx.font = 'bold 33px sans-serif'; ctx.fillText(`${hits} / ${attempts}`, 256, 91);
    ctx.fillStyle = '#4a6372'; ctx.fillRect(52, 159, 408, 44);
    ctx.fillStyle = '#6be5cc'; ctx.fillRect(208, 159, 96, 44);
    ctx.fillStyle = '#e5e7e4'; ctx.font = '22px sans-serif'; ctx.fillText(result || (running ? 'STOP IN THE LIGHT' : 'E  /  START'), 256, 230);
    texture.needsUpdate = true;
  }
  const reachable = (position) => Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.8 &&
    Math.abs(position.x - centerX) < 1.25 && position.z - centerZ > -5 && position.z - centerZ < -3.7;
  function interact(position) {
    if (!reachable(position)) return null;
    if (!running) {
      running = true; phase = -Math.PI / 2; result = ''; cursor.position.x = -0.52; draw();
      return { message: '节奏机已开始 · 光标进入青色区域时按 E / 互动' };
    }
    running = false; attempts += 1;
    const hit = Math.abs(cursor.position.x) <= 0.12;
    if (hit) hits += 1;
    result = hit ? 'HIT' : 'MISS'; draw();
    return { message: `节奏机${hit ? '命中' : '未中'} · ${hits}/${attempts} · 按 E 再玩一次` };
  }
  function update(delta, player, visualPosition, cameraPosition) {
    if (running && !reachable(player)) { running = false; result = ''; draw(); }
    if (running) { phase += delta * 2.1; cursor.position.x = Math.sin(phase) * 0.52; }
    group.visible = Math.hypot(visualPosition.x - centerX, visualPosition.z - centerZ) < 150 ||
      Math.hypot(cameraPosition.x - centerX, cameraPosition.z - centerZ) < 150;
  }
  draw();
  return { group, interact, update, hint(position) { return reachable(position) ? (running ? '节奏机：光标进入青色区域时按 E / 互动' : '节奏机：按 E / 互动开始') : ''; } };
}
