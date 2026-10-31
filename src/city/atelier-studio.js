import * as THREE from 'three';
import { PLAYER_RADIUS } from './navigation.js';
import { PLAYER_EYE_HEIGHT, PLAYER_WALK_HEAD_ABOVE_EYE } from './flight-train-collision.js';

export const ATELIER_STUDIO = { x: -67.5, z: -157.5, entranceX: -67.5, entranceZ: -145.8, level: 4.2 };
export const ATELIER_NAVIGATION_AREA = { minX: ATELIER_STUDIO.x - 3, maxX: ATELIER_STUDIO.x + 3,
  minZ: ATELIER_STUDIO.z + 10.9, maxZ: ATELIER_STUDIO.z + 15.5 };
export const ATELIER_NAVIGATION_ROUTES = [[{ x: ATELIER_STUDIO.x, z: ATELIER_STUDIO.z + 15, height: 0 },
  { x: ATELIER_STUDIO.entranceX, z: ATELIER_STUDIO.entranceZ, height: 0 }]];
export const ATELIER_VISITOR_ROUTES = [{
  points: [
    { x: ATELIER_STUDIO.x - 9, z: ATELIER_STUDIO.z + 14 },
    { x: ATELIER_STUDIO.x, z: ATELIER_STUDIO.z + 14 },
    { x: ATELIER_STUDIO.x, z: ATELIER_STUDIO.z + 2 },
    { x: ATELIER_STUDIO.x + 4.4, z: ATELIER_STUDIO.z + 2 },
    { x: ATELIER_STUDIO.x + 4.4, z: ATELIER_STUDIO.z + 1.15 },
  ],
  capacity: 1, pauseEnd: 7,
  detourBounds: { minX: ATELIER_STUDIO.x - 10.5, maxX: ATELIER_STUDIO.x + 5.5,
    minZ: ATELIER_STUDIO.z + 0.75, maxZ: ATELIER_STUDIO.z + 14.25 },
}];

const LEFT = -7, DIVIDER = -4.2, RIGHT = -1.4, FRONT = 5.5, BACK = -7, STEP = 0.15;
const RUN = (FRONT - BACK) / 14;
const EDGE = 10.4, UPPER_RADIUS = 8.1, ROOF = 8.55;
const FLOOR_PANELS = [[-EDGE, LEFT, -EDGE, EDGE], [RIGHT, EDGE, -EDGE, EDGE], [LEFT, RIGHT, FRONT, EDGE]];
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
const MAT = {
  floor: new THREE.MeshStandardMaterial({ color: 0xb6c2bc, roughness: 0.78 }),
  lightFloor: new THREE.MeshStandardMaterial({ color: 0xd4d9ce, roughness: 0.84 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x263a40, roughness: 0.5, metalness: 0.3 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x98735b, roughness: 0.8 }),
  fabric: new THREE.MeshStandardMaterial({ color: 0x668a83, roughness: 0.9 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xc1a377, metalness: 0.62, roughness: 0.38 }),
  white: new THREE.MeshStandardMaterial({ color: 0xe7eadf, roughness: 0.8 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xc2e7e3, roughness: 0.2, metalness: 0.18, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }),
  glow: new THREE.MeshStandardMaterial({ color: 0xb5f2e3, emissive: 0x77dfce, emissiveIntensity: 0.8 }),
};

function graphic(title, subtitle, colors) {
  const canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 384;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('ATELIER 影像工坊无法创建画面：Canvas 2D 不可用');
  ctx.fillStyle = colors[0]; ctx.fillRect(0, 0, 768, 384);
  ctx.fillStyle = colors[1]; ctx.fillRect(30, 30, 7, 76);
  ctx.fillStyle = '#eef6eb'; ctx.font = 'bold 42px sans-serif'; ctx.fillText(title, 58, 72);
  ctx.fillStyle = '#b4d7cc'; ctx.font = '22px sans-serif'; ctx.fillText(subtitle, 60, 113);
  ctx.fillStyle = colors[1]; ctx.fillRect(60, 173, 648, 3);
  for (let i = 0; i < 6; i += 1) {
    ctx.fillStyle = i % 2 ? colors[1] : '#4c7c7d';
    ctx.fillRect(64 + i * 101, 310 - (i % 3) * 22, 72, 50 + (i % 3) * 22);
  }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.12 });
}

function entrySign() {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('ATELIER 影像工坊无法创建入口标识：Canvas 2D 不可用');
  ctx.fillStyle = '#1b3a3d'; ctx.fillRect(0, 0, 1024, 96);
  ctx.fillStyle = '#b7dcc5'; ctx.fillRect(20, 17, 9, 62);
  ctx.fillStyle = '#edf6ec'; ctx.font = 'bold 43px sans-serif'; ctx.fillText('ATELIER  /  IMAGE STUDIO', 48, 65);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: texture });
}

export function atelierArea(x, z) {
  return Math.abs(x) <= EDGE + PLAYER_RADIUS && Math.abs(z) <= 11.55 + PLAYER_RADIUS;
}

export function atelierSurface(x, z, referenceFeet) {
  if (Math.abs(x) > EDGE || Math.abs(z) > EDGE) return referenceFeet + 0.2 < ATELIER_STUDIO.level ? 0 : null;
  const stairwell = x >= LEFT && x <= RIGHT && z < FRONT;
  const head = referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE;
  if ((stairwell && head >= 7.16) || (Math.hypot(x, z) <= UPPER_RADIUS && head >= ROOF - 0.18)) return null;
  if (!stairwell && Math.hypot(x, z) > UPPER_RADIUS && referenceFeet + 0.2 >= ATELIER_STUDIO.level) return null;
  const heights = [0];
  if (!stairwell && Math.hypot(x, z) <= UPPER_RADIUS) heights.push(ATELIER_STUDIO.level);
  if (x >= LEFT && x <= RIGHT && z >= -EDGE && z <= FRONT) {
    if (z <= BACK) heights.push(2.1);
    else if (x < DIVIDER) heights.push(Math.min(14, Math.floor((FRONT - z) / RUN) + 1) * STEP);
    else heights.push(2.1 + Math.min(14, Math.floor((z - BACK) / RUN) + 1) * STEP);
  }
  const reachable = heights.filter((height) => height <= referenceFeet + 0.2 + 1e-6);
  return reachable.length ? Math.max(...reachable) : null;
}

export function atelierCameraSlabs(centerX, centerZ) {
  return [
    ...FLOOR_PANELS.map(([x1, x2, z1, z2]) => ({ minX: centerX + x1, maxX: centerX + x2, minZ: centerZ + z1, maxZ: centerZ + z2, minY: 4.02, maxY: 4.2 })),
    { minX: centerX - 8.1, maxX: centerX + 8.1, minZ: centerZ - 8.1, maxZ: centerZ + 8.1, minY: ROOF - 0.18, maxY: ROOF },
    { minX: centerX + LEFT, maxX: centerX + RIGHT, minZ: centerZ - EDGE, maxZ: centerZ + FRONT, minY: 7.16, maxY: 7.3 },
  ];
}

export function createAtelierLobby(shared) {
  const group = new THREE.Group(), colliders = [], layerColliders = [];
  group.name = 'Atelier photography studio';
  const box = (material, name, x, y, z, width, height, depth) => {
    const mesh = new THREE.Mesh(BOX, material); mesh.name = name;
    mesh.position.set(x, y, z); mesh.scale.set(width, height, depth); mesh.receiveShadow = true; group.add(mesh); return mesh;
  };
  const cylinder = (material, name, x, y, z, width, height) => {
    const mesh = new THREE.Mesh(CYLINDER, material); mesh.name = name;
    mesh.position.set(x, y, z); mesh.scale.set(width, height, width); mesh.receiveShadow = true; group.add(mesh); return mesh;
  };
  const ground = (x, z, width, depth, height, kind = 'building') => colliders.push({ minX: x - width / 2, maxX: x + width / 2,
    minZ: z - depth / 2, maxZ: z + depth / 2, kind, cameraMaxY: height, flightMaxY: height, walkMaxY: height });
  const layer = (x1, x2, z1, z2, minY, maxY, kind = 'building') => layerColliders.push({ minX: x1, maxX: x2, minZ: z1, maxZ: z2,
    minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind });
  box(MAT.floor, 'Atelier ground floor', 0, -0.04, 0, 20.8, 0.08, 20.8);
  for (const x of [-8, -4, 0, 4, 8]) box(MAT.dark, 'Atelier floor joint', x, 0.006, 0, 0.014, 0.01, 20.5);
  box(MAT.fabric, 'Atelier entry runner', 0, 0.018, 7, 3, 0.02, 6.4);

  for (const [x1, x2, z1, z2] of FLOOR_PANELS) {
    const x = (x1 + x2) / 2, z = (z1 + z2) / 2, width = x2 - x1, depth = z2 - z1;
    box(MAT.lightFloor, 'Atelier mezzanine floor', x, 4.11, z, width, 0.18, depth);
    layer(x1, x2, z1, z2, 4.02, 4.2);
  }
  box(MAT.dark, 'Atelier rear wall', 0, 2.05, -10.3, 20.8, 4.1, 0.2); ground(0, -10.3, 20.8, 0.2, 4.2);
  for (const side of [-1, 1]) {
    box(shared.lobbyGlass, 'Atelier side glazing', side * 10.3, 2.0, 0, 0.08, 3.8, 20.4);
    box(shared.frame, 'Atelier side sill', side * 10.3, 0.18, 0, 0.18, 0.36, 20.4); ground(side * 10.3, 0, 0.2, 20.4, 4.2);
    for (const z of [-10, -7.5, -5, -2.5, 0, 2.5, 5, 7.5, 10]) box(shared.frame, 'Atelier side mullion', side * 10.3, 2.0, z, 0.18, 4.0, 0.08);
    box(shared.lobbyGlass, 'Atelier front glazing', side * 6.2, 2.0, 10.3, 8.2, 3.8, 0.08);
    box(shared.frame, 'Atelier front sill', side * 6.2, 0.18, 10.3, 8.2, 0.36, 0.18); ground(side * 6.2, 10.3, 8.2, 0.2, 4.2);
    for (const x of [2, 4, 6, 8, 10]) box(shared.frame, 'Atelier front mullion', side * x, 2.0, 10.3, 0.08, 4, 0.18);
    box(shared.lobbyGlass, 'Atelier open door', side * 2.05, 1.6, 10.37, 0.15, 3.2, 0.07);
    box(MAT.brass, 'Atelier door handle', side * 1.95, 1.15, 10.42, 0.06, 0.45, 0.06);
  }
  box(MAT.dark, 'Atelier entrance fascia', 0, 3.96, 10.3, 20.8, 0.5, 0.2);
  box(MAT.brass, 'Atelier entrance canopy', 0, 3.58, 10.8, 7, 0.16, 1.5);
  box(shared.warm, 'Atelier canopy light', 0, 3.48, 10.8, 6.5, 0.03, 1.25);
  box(MAT.dark, 'Atelier sign fascia', 0, 4.06, 11.56, 7.95, 0.8, 0.06);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 0.73), entrySign());
  sign.name = 'Atelier entrance sign'; sign.position.set(0, 4.06, 11.6); group.add(sign);

  for (let i = 0; i < 14; i += 1) {
    const first = (i + 1) * STEP, firstZ = FRONT - (i + 0.5) * RUN;
    const second = 2.1 + (i + 1) * STEP, secondZ = BACK + (i + 0.5) * RUN;
    for (const [x, y, z] of [[-5.6, first, firstZ], [-2.8, second, secondZ]]) {
      box(MAT.lightFloor, 'Atelier stair tread', x, y / 2, z, 2.8, y, RUN);
      box(MAT.brass, 'Atelier stair nosing', x, y + 0.008, z + (x < DIVIDER ? -RUN / 2 + 0.04 : RUN / 2 - 0.04), 2.65, 0.016, 0.035);
      layer(x - 1.4, x + 1.4, z - RUN / 2, z + RUN / 2, 0, y, 'stair-step');
      for (const side of [-1, 1]) {
        const railX = x + side * 1.4;
        box(MAT.glass, 'Atelier stair balustrade', railX, y + 0.55, z, 0.06, 1.1, RUN);
        box(MAT.brass, 'Atelier stair handrail', railX, y + 1.12, z, 0.09, 0.06, RUN);
        layer(railX - 0.05, railX + 0.05, z - RUN / 2, z + RUN / 2, y, y + 1.16);
      }
    }
  }
  box(MAT.lightFloor, 'Atelier stair landing', -4.2, 2.01, (BACK - EDGE) / 2, 5.6, 0.18, BACK + EDGE);
  layer(LEFT, RIGHT, -10.4, BACK, 1.92, 2.1);
  box(MAT.glass, 'Atelier upper stair guard', RIGHT, 4.76, (FRONT - EDGE) / 2, 0.08, 1.12, FRONT + EDGE);
  box(MAT.brass, 'Atelier upper stair rail', RIGHT, 5.34, (FRONT - EDGE) / 2, 0.1, 0.06, FRONT + EDGE);
  layer(RIGHT - 0.06, RIGHT + 0.06, -EDGE, FRONT, 4.2, 5.38);
  box(MAT.glass, 'Atelier upper west guard', LEFT, 4.76, 0, 0.08, 1.12, 8);
  box(MAT.brass, 'Atelier upper west rail', LEFT, 5.34, 0, 0.1, 0.06, 8);
  layer(LEFT - 0.06, LEFT + 0.06, -4, 4, 4.2, 5.38);
  box(MAT.glass, 'Atelier upper flight guard', -5.6, 4.76, FRONT, 2.8, 1.12, 0.08);
  box(MAT.brass, 'Atelier upper flight rail', -5.6, 5.34, FRONT, 2.8, 0.06, 0.1);
  layer(LEFT, DIVIDER, FRONT - 0.06, FRONT + 0.06, 4.2, 5.38);
  box(MAT.glass, 'Atelier stairwell skylight', -4.2, 7.23, -2.45, 5.6, 0.14, 15.9);
  layer(LEFT, RIGHT, -EDGE, FRONT, 7.16, 7.3);

  const ring = new THREE.Mesh(new THREE.CylinderGeometry(8.08, 8.08, ROOF - 4.2, 32, 1, true), MAT.glass);
  ring.name = 'Atelier mezzanine perimeter glass'; ring.position.y = (ROOF + 4.2) / 2; group.add(ring);
  for (let i = 0; i < 16; i += 1) {
    const angle = i * Math.PI / 8;
    box(shared.frame, 'Atelier gallery window mullion', Math.cos(angle) * 8.08, (ROOF + 4.2) / 2, Math.sin(angle) * 8.08, 0.12, ROOF - 4.2, 0.12);
  }
  const ceiling = new THREE.Mesh(new THREE.CylinderGeometry(8.05, 8.05, 0.18, 32), MAT.dark);
  ceiling.name = 'Atelier upper gallery ceiling'; ceiling.position.y = ROOF - 0.09; group.add(ceiling);
  layer(-8.35, 8.35, -8.35, 8.35, ROOF - 0.18, 27.72);
  for (let i = 0; i < 32; i += 1) {
    const a = i * Math.PI * 2 / 32, b = (i + 1) * Math.PI * 2 / 32;
    const x1 = 8.1 * Math.cos(a), x2 = 8.1 * Math.cos(b), z1 = 8.1 * Math.sin(a), z2 = 8.1 * Math.sin(b);
    layer(Math.min(x1, x2) - 0.14, Math.max(x1, x2) + 0.14, Math.min(z1, z2) - 0.14, Math.max(z1, z2) + 0.14, 4.2, ROOF);
  }

  box(MAT.wood, 'Atelier reception desk', 7.3, 0.55, 6.5, 3.3, 1.1, 1.3);
  box(MAT.white, 'Atelier reception counter', 7.3, 1.13, 6.5, 3.4, 0.08, 1.4);
  box(MAT.dark, 'Atelier reception monitor', 7.3, 1.44, 6.35, 0.65, 0.48, 0.08);
  ground(7.3, 6.5, 3.4, 1.4, 1.7, 'landmark');
  box(MAT.dark, 'Atelier shooting stage', 4.4, 0.5, -3.0, 4.2, 1, 2.8);
  box(MAT.wood, 'Atelier stage rim', 4.4, 1.03, -3, 4.3, 0.08, 2.9);
  ground(4.4, -3, 4.3, 2.9, 1.15, 'landmark');
  box(MAT.dark, 'Atelier studio camera body', 4.4, 1.58, -0.45, 0.7, 0.5, 0.38);
  const lens = cylinder(MAT.brass, 'Atelier camera lens', 4.4, 1.58, -0.7, 0.35, 0.25); lens.rotation.x = Math.PI / 2;
  for (const [x, z] of [[4.15, -0.2], [4.65, -0.2], [4.4, -0.8]]) {
    const leg = box(MAT.dark, 'Atelier camera tripod', x, 0.65, z, 0.07, 1.3, 0.07); leg.rotation.z = (4.4 - x) * 0.2;
  }
  ground(4.4, -0.45, 0.8, 0.9, 1.9, 'landmark');
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 2.5), graphic('CITY IN FRAME', 'LIGHT  /  PEOPLE  /  PLACE', ['#213f48', '#9cddd0']));
  wall.name = 'Atelier photography display'; wall.position.set(4.5, 2.45, -10.17); group.add(wall);
  for (const x of [-8.5, 8.5]) {
    box(MAT.wood, 'Atelier lobby bench', x, 0.38, 1.5, 1.2, 0.58, 4.4);
    box(MAT.fabric, 'Atelier lobby bench cushion', x, 0.71, 1.5, 1.1, 0.14, 4.2);
    ground(x, 1.5, 1.2, 4.4, 0.85, 'landmark');
  }
  for (const [x, z] of [[1, -4], [5, -2]]) {
    box(MAT.dark, 'Atelier gallery plinth', x, 4.76, z, 1.2, 1.12, 1.0);
    box(MAT.white, 'Atelier gallery object', x, 5.43, z, 0.65, 0.22, 0.58);
    layer(x - 0.6, x + 0.6, z - 0.5, z + 0.5, 4.2, 5.6, 'landmark');
  }
  const print = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 1.8), graphic('LUMEN  /  SERIES 01', 'A CITY SEEN AT HUMAN HEIGHT', ['#1b3a42', '#efc995']));
  print.name = 'Atelier upper gallery print'; print.position.set(0.6, 6.25, -7.55); group.add(print);
  for (const x of [-3, 0, 3, 6]) box(shared.warm, 'Atelier gallery ceiling light', x, 8.42, 1, 1.4, 0.03, 0.12);
  const shelters = [
    ...FLOOR_PANELS.map(([x1, x2, z1, z2]) => ({ x: (x1 + x2) / 2, y: 4.11, z: (z1 + z2) / 2, w: x2 - x1, h: 0.18, d: z2 - z1 })),
    { x: -4.2, y: 7.23, z: -2.45, w: 5.6, h: 0.14, d: 15.9 },
    { x: 0, y: 16.0, z: 0, w: 16.4, h: 23.44, d: 16.4 },
    { x: 0, y: 3.58, z: 10.8, w: 7, h: 0.16, d: 1.5 },
  ];
  return { group, colliders, layerColliders, shelters };
}

export function nearAtelierConsole(position) {
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.8 &&
    Math.hypot(position.x - (ATELIER_STUDIO.x + 4.4), position.z - (ATELIER_STUDIO.z + 0.6)) < 1.7;
}

export function createAtelierActivity() {
  const group = new THREE.Group(); group.name = 'Atelier turntable activity';
  group.position.set(ATELIER_STUDIO.x + 4.4, 1.1, ATELIER_STUDIO.z - 3);
  const metal = new THREE.MeshStandardMaterial({ color: 0x96b7b0, roughness: 0.35, metalness: 0.65 });
  const accent = new THREE.MeshStandardMaterial({ color: 0xa7ead9, emissive: 0x71d9c1, emissiveIntensity: 0.7 });
  const turntable = new THREE.Group(); turntable.name = 'Atelier rotating still life'; group.add(turntable);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.1, 24), metal); disc.position.y = 0.05; turntable.add(disc);
  const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.34, 0.6, 20), accent); vase.position.set(-0.23, 0.4, 0); turntable.add(vase);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 12), MAT.brass); orb.position.set(0.32, 0.32, 0.06); turntable.add(orb);
  const lamp = new THREE.PointLight(0xffdfba, 36, 18, 2); lamp.position.set(0, 2.7, 1.5); lamp.name = 'Atelier studio light'; group.add(lamp);
  const galleryLight = new THREE.PointLight(0xd5f5e8, 30, 18, 2); galleryLight.position.set(-3.4, 6, 2); galleryLight.name = 'Atelier gallery light'; group.add(galleryLight);
  let running = true;
  group.visible = false;
  return {
    group,
    hint(position) { return nearAtelierConsole(position) ? '摄影转台 · 按 E 或点击互动暂停 / 运行' : ''; },
    interact() { running = !running; return { message: running ? '摄影转台继续转动' : '摄影转台已暂停' }; },
    update(delta, visible) { group.visible = visible; if (visible && running) turntable.rotation.y += delta * 0.65; },
  };
}
