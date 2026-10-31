import * as THREE from 'three';
import { PLAYER_RADIUS } from './navigation.js';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const PRISM_LAB = { x: -112.5, z: -157.5, scaleY: 1.05, ceiling: 4.42 };
export const PRISM_NAVIGATION_AREA = { minX: PRISM_LAB.x - 3, maxX: PRISM_LAB.x + 3,
  minZ: PRISM_LAB.z + 8.8, maxZ: PRISM_LAB.z + 15 };
export const PRISM_NAVIGATION_ROUTES = [[{ x: PRISM_LAB.x, z: PRISM_LAB.z + 14.4, height: 0 },
  { x: PRISM_LAB.x, z: PRISM_LAB.z + 9.6, height: 0 }]];
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const SPHERE = new THREE.SphereGeometry(0.5, 12, 8);
const TABLE_X = -3.8, TABLE_Z = -0.9;
const MODEL_TOWERS = [[-1.55, -0.7, 0.52], [-0.8, -0.65, 0.9], [-0.05, -0.64, 0.68], [0.68, -0.68, 1.1], [1.43, -0.67, 0.63]];
const CONSOLE_X = [4.5, 5.8, 7.1];

export function prismConsoleAt(position) {
  if (Math.abs(position.y - PLAYER_EYE_HEIGHT) >= 0.8) return null;
  const x = position.x - PRISM_LAB.x, z = position.z - PRISM_LAB.z;
  if (z < 0.55 || z > 2.1) return null;
  const index = Math.round((x - CONSOLE_X[0]) / 1.3);
  return index >= 0 && index < CONSOLE_X.length && Math.abs(x - CONSOLE_X[index]) < 0.65 ? index : null;
}

function graphic(title, subtitle, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('PRISM 城市科技中心无法创建展板：Canvas 2D 不可用');
  ctx.fillStyle = '#132d39'; ctx.fillRect(0, 0, 1024, 512);
  ctx.fillStyle = '#6de5d0'; ctx.fillRect(30, 28, 10, 456);
  ctx.fillStyle = '#e6f6ee'; ctx.font = 'bold 60px sans-serif'; ctx.fillText(title, 64, 97);
  ctx.fillStyle = '#91cabe'; ctx.font = '27px sans-serif'; ctx.fillText(subtitle, 68, 144);
  ctx.fillStyle = '#345965'; ctx.fillRect(64, 167, 900, 3);
  draw?.(ctx);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.32, roughness: 0.65 });
}

function displayBoard() {
  return graphic('PRISM  /  CITY SYSTEMS', 'PUBLIC EXHIBITION   ·   SIMULATED DATA', (ctx) => {
    const sections = [['01 / MOBILITY', 'MULTI-MODAL ROUTES'], ['02 / ENERGY', 'CLEAN POWER NETWORK'], ['03 / WATER', 'CIRCULAR INFRASTRUCTURE']];
    for (const [i, [title, subtitle]] of sections.entries()) {
      const x = 70 + i * 300;
      ctx.fillStyle = '#d8f1e8'; ctx.font = 'bold 25px sans-serif'; ctx.fillText(title, x, 224);
      ctx.fillStyle = '#83bdb5'; ctx.font = '17px sans-serif'; ctx.fillText(subtitle, x, 259);
      ctx.strokeStyle = ['#6bdad0', '#efd49a', '#7ebfe0'][i]; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(x, 413); ctx.lineTo(x + 44, 367); ctx.lineTo(x + 96, 388); ctx.lineTo(x + 147, 316); ctx.lineTo(x + 224, 343); ctx.stroke();
      ctx.fillStyle = '#79adab'; ctx.font = '16px sans-serif'; ctx.fillText('DESIGN MODEL / NOT LIVE', x, 459);
    }
  });
}

function entrySign() {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('PRISM 城市科技中心无法创建入口标识：Canvas 2D 不可用');
  ctx.fillStyle = '#132d39'; ctx.fillRect(0, 0, 1024, 96);
  ctx.fillStyle = '#6de5d0'; ctx.fillRect(18, 16, 8, 64);
  ctx.fillStyle = '#e6f6ee'; ctx.font = 'bold 49px sans-serif'; ctx.fillText('PRISM  /  CITY LAB', 46, 64);
  ctx.fillStyle = '#91cabe'; ctx.font = '22px sans-serif'; ctx.fillText('URBAN SYSTEMS  ·  PUBLIC EXHIBITION', 542, 59);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.32, roughness: 0.65 });
}

export function createPrismLobby(materials) {
  const group = new THREE.Group(), colliders = [], layerColliders = [];
  group.name = 'Prism city technology center';
  const { dark, frame, lobbyWall: wall, lobbyWood: wood, stone, lobbyGlass: glass, cool, warm, foliageLight } = materials;
  const box = (material, name, x, y, z, w, h, d) => {
    const mesh = new THREE.Mesh(BOX, material); mesh.name = name;
    mesh.position.set(x, y, z); mesh.scale.set(w, h, d); mesh.receiveShadow = true; group.add(mesh); return mesh;
  };
  const cylinder = (material, name, x, y, z, w, h) => {
    const mesh = new THREE.Mesh(CYLINDER, material); mesh.name = name;
    mesh.position.set(x, y, z); mesh.scale.set(w, h, w); mesh.receiveShadow = true; group.add(mesh); return mesh;
  };
  const solid = (x, z, w, d, top, kind = 'landmark') => colliders.push({ minX: x - w / 2, maxX: x + w / 2,
    minZ: z - d / 2, maxZ: z + d / 2, kind, cameraMaxY: top, flightMaxY: top });
  const layer = (x, z, w, d, minY, maxY) => layerColliders.push({ minX: x - w / 2, maxX: x + w / 2,
    minZ: z - d / 2, maxZ: z + d / 2, minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind: 'building' });

  box(stone, 'Prism floor', 0, -0.035, 0, 19.2, 0.07, 15.6);
  for (const x of [-8, -4, 0, 4, 8]) box(frame, 'Prism floor seam', x, 0.004, 0, 0.02, 0.008, 15.4);
  for (const z of [-6, -3, 0, 3, 6]) box(frame, 'Prism floor seam', 0, 0.005, z, 19, 0.008, 0.02);
  box(materials.blueAlt, 'Prism entrance walkway', 0, 0.012, 4.3, 2.3, 0.016, 6.8);
  box(wall, 'Prism ceiling', 0, 4.56, 0, 19.2, 0.28, 15.6);
  box(wall, 'Prism back wall', 0, 2.2, -7.7, 19.2, 4.4, 0.2); solid(0, -7.7, 19.2, 0.2, 4.42, 'building');
  for (const side of [-1, 1]) {
    box(wall, 'Prism side wall', side * 9.5, 2.2, 0, 0.2, 4.4, 15.6); solid(side * 9.5, 0, 0.2, 15.6, 4.42, 'building');
    for (const z of [-6, -3, 0, 3, 6]) {
      box(materials.blueGlass, 'Prism exterior side glazing', side * 9.62, 2.1, z, 0.04, 3.2, 2.6);
      box(frame, 'Prism side transom', side * 9.65, 2.7, z, 0.04, 0.07, 2.6);
      layer(side * 9.62, z, 0.04, 2.6, 0.5, 3.7);
      layer(side * 9.65, z, 0.04, 2.6, 2.665, 2.735);
    }
    box(glass, 'Prism entrance glazing', side * 5.8, 1.95, 7.76, 7.5, 3.55, 0.06);
    box(frame, 'Prism glazing base', side * 5.8, 0.15, 7.78, 7.5, 0.3, 0.2);
    solid(side * 5.8, 7.78, 7.5, 0.2, 0.3, 'building');
    layer(side * 5.8, 7.76, 7.5, 0.06, 0.175, 3.725);
    for (const x of [2.1, 4, 5.9, 7.8, 9.6]) { box(frame, 'Prism glazed facade mullion', side * x, 1.97, 7.8, 0.08, 3.75, 0.12); layer(side * x, 7.8, 0.08, 0.12, 0.095, 3.845); }
    box(glass, 'Prism open glass door', side * 2.05, 1.65, 7.88, 0.30, 3, 0.06);
    box(frame, 'Prism glass door edge', side * 1.90, 1.65, 7.92, 0.06, 3, 0.08);
    layer(side * 2.05, 7.88, 0.3, 0.06, 0.15, 3.15);
    layer(side * 1.90, 7.92, 0.06, 0.08, 0.15, 3.15);
  }
  box(frame, 'Prism entry header', 0, 3.77, 7.8, 3.7, 0.18, 0.22);
  box(dark, 'Prism entrance fascia', 0, 4.12, 7.8, 19.2, 0.58, 0.22);
  box(frame, 'Prism entrance canopy', 0, 3.68, 8.32, 5.8, 0.16, 1.1);
  box(cool, 'Prism canopy light', 0, 3.57, 8.32, 5.4, 0.04, 0.9);
  layer(0, 7.8, 3.7, 0.22, 3.68, 3.86);
  layer(0, 7.8, 19.2, 0.22, 3.83, 4.41);
  layer(0, 8.32, 5.4, 0.9, 3.55, 3.59);
  layer(0, 7.925, 7.6, 0.002, 3.875, 4.385);

  const sign = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 0.51), entrySign());
  sign.name = 'Prism entry sign'; sign.position.set(0, 4.13, 7.925); group.add(sign);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(14.0, 2.5), displayBoard());
  screen.name = 'Prism city systems display'; screen.position.set(0, 2.72, -7.585); group.add(screen);
  layer(0, -7.585, 14, 0.002, 1.47, 3.97);
  for (const x of [-7.1, 7.1]) { box(frame, 'Prism display edge', x, 2.72, -7.56, 0.12, 2.62, 0.08); layer(x, -7.56, 0.12, 0.08, 1.41, 4.03); }
  box(dark, 'Prism display plinth', 0, 0.62, -6.95, 14.2, 1.24, 0.72); solid(0, -6.95, 14.2, 0.72, 1.3);
  for (const x of [-5.5, 0, 5.5]) {
    box(cool, 'Prism plinth light', x, 0.28, -6.55, 3.9, 0.04, 0.03);
    box(frame, 'Prism data pedestal', x, 1.33, -6.82, 0.82, 0.10, 0.34);
    box(materials.blueAlt, 'Prism data tablet', x, 1.46, -6.80, 0.65, 0.26, 0.06);
    layer(x, -6.55, 3.9, 0.03, 0.26, 0.30);
    layer(x, -6.82, 0.82, 0.34, 1.28, 1.38);
    layer(x, -6.8, 0.65, 0.06, 1.33, 1.59);
  }

  const tableX = TABLE_X, tableZ = TABLE_Z;
  box(dark, 'Prism city model base', tableX, 0.52, tableZ, 4.8, 1.04, 3.1);
  box(wood, 'Prism city model tabletop', tableX, 1.055, tableZ, 4.9, 0.06, 3.2);
  box(cool, 'Prism city model light', tableX, 0.25, tableZ + 1.57, 4.5, 0.045, 0.035);
  solid(tableX, tableZ, 4.9, 3.2, 1.15);
  box(materials.blueAlt, 'Prism model ground', tableX, 1.10, tableZ, 4.55, 0.04, 2.8);
  for (const [dx, dz, height] of MODEL_TOWERS) {
    box(materials.blueGlass, 'Prism model tower', tableX + dx, 1.12 + height / 2, tableZ + dz, 0.44, height, 0.45);
    box(frame, 'Prism model roof rim', tableX + dx, 1.13 + height, tableZ + dz, 0.46, 0.025, 0.46);
    for (let y = 1.27; y < 1.08 + height; y += 0.18) box(frame, 'Prism model tower mullion', tableX + dx, y, tableZ + dz + 0.232, 0.4, 0.015, 0.018);
    layer(tableX + dx, tableZ + dz + 0.005, 0.46, 0.50, 1.12, 1.1775 + height);
  }
  box(stone, 'Prism model road', tableX, 1.13, tableZ + 0.3, 4.2, 0.02, 0.7);
  for (const z of [tableZ + 0.08, tableZ + 0.54]) box(frame, 'Prism model rail', tableX, 1.15, z, 4.2, 0.02, 0.02);
  for (const z of [tableZ + 0.08, tableZ + 0.54]) layer(tableX, z, 4.2, 0.02, 1.14, 1.16);
  layer(tableX, tableZ + 0.3, 4.025, 0.52, 1.135, 1.16);
  // shortcut: the moving tram reserves its whole track; use dynamic collision to reclaim the empty part.
  layer(tableX, tableZ + 0.3, 3.9, 0.50, 1.14, 1.45);
  for (let x = -2; x <= 2; x += 0.4) box(frame, 'Prism model sleeper', tableX + x, 1.145, tableZ + 0.3, 0.025, 0.02, 0.52);
  for (const dx of [-1.5, -0.8, 0, 0.8, 1.55]) {
    cylinder(wood, 'Prism model tree trunk', tableX + dx, 1.21, tableZ + 1.05, 0.05, 0.2);
    const tree = new THREE.Mesh(SPHERE, foliageLight); tree.name = 'Prism model tree';
    tree.position.set(tableX + dx, 1.37, tableZ + 1.05); tree.scale.set(0.28, 0.34, 0.28); group.add(tree);
    layer(tableX + dx, tableZ + 1.05, 0.28, 0.28, 1.12, 1.54);
  }
  const label = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.48), graphic('CITY DIGITAL TWIN', 'MODEL / SEE THE SYSTEMS'));
  label.name = 'Prism model label'; label.position.set(tableX, 1.65, tableZ - 1.15); group.add(label);
  layer(tableX, tableZ - 1.15, 2.4, 0.002, 1.41, 1.89);

  box(dark, 'Prism console cabinet', 5.8, 0.54, -0.6, 4.0, 1.08, 1.7);
  box(stone, 'Prism console top', 5.8, 1.10, -0.6, 4.2, 0.08, 1.9); solid(5.8, -0.6, 4.2, 1.9, 1.65);
  for (const x of CONSOLE_X) {
    box(frame, 'Prism console screen stem', x, 1.28, -0.9, 0.12, 0.32, 0.16);
    box(dark, 'Prism console monitor', x, 1.56, -0.9, 0.96, 0.5, 0.09);
    box(cool, 'Prism console screen', x, 1.56, -0.845, 0.82, 0.36, 0.02);
    layer(x, -0.889, 0.96, 0.112, 1.31, 1.81);
    box(frame, 'Prism console keypad', x, 1.16, -0.22, 0.82, 0.035, 0.36);
    for (let i = -2; i <= 2; i += 1) box(dark, 'Prism console keys', x + i * 0.13, 1.18, -0.22, 0.07, 0.014, 0.22);
    box(frame, 'Prism console button bezel', x + 0.53, 1.16, -0.22, 0.18, 0.035, 0.28);
    cylinder(cool, 'Prism console action button', x + 0.53, 1.19, -0.22, 0.11, 0.05);
  }
  box(wood, 'Prism bench seat', 6.4, 0.49, 4.1, 3.4, 0.18, 0.9);
  box(materials.blueAlt, 'Prism bench back', 6.4, 0.92, 4.5, 3.4, 0.74, 0.12);
  for (const x of [5.0, 7.8]) box(frame, 'Prism bench leg', x, 0.23, 4.1, 0.12, 0.46, 0.75);
  solid(6.4, 4.15, 3.4, 1.05, 1.3);
  for (const [x, z] of [[-8.3, 5.8], [8.3, 6.0]]) {
    cylinder(frame, 'Prism planter', x, 0.32, z, 0.76, 0.64);
    cylinder(wood, 'Prism plant stem', x, 1.02, z, 0.08, 0.78);
    const leaf = new THREE.Mesh(SPHERE, foliageLight); leaf.name = 'Prism foliage';
    leaf.position.set(x, 1.5, z); leaf.scale.set(0.85, 1.05, 0.85); group.add(leaf); solid(x, z, 0.85, 0.85, 2.025);
  }
  for (const x of [-6, 0, 6]) for (const z of [-4.8, 0, 4.8]) { box(warm, 'Prism ceiling strip', x, 4.39, z, 1.8, 0.04, 0.16); layer(x, z, 1.8, 0.16, 4.37, 4.41); }
  const light = new THREE.PointLight(0xd5f8f0, 48, 24, 2); light.name = 'Prism exhibition lighting';
  light.position.set(0, 3.7, 0); group.add(light);
  return { group, colliders, layerColliders };
}

export function prismLayeredArea(x, z) {
  return Math.abs(x) <= 9.7 + PLAYER_RADIUS && Math.abs(z) <= 7.9 + PLAYER_RADIUS ||
    Math.abs(x) <= 2.9 + PLAYER_RADIUS && z >= 7.7 - PLAYER_RADIUS && z <= 8.9 + PLAYER_RADIUS;
}

export function prismWalkSurface(x, z, feet) {
  const main = Math.abs(x) <= 9.7 + PLAYER_RADIUS && Math.abs(z) <= 7.9 + PLAYER_RADIUS && feet + 0.2 >= PRISM_LAB.ceiling * PRISM_LAB.scaleY;
  const canopy = Math.abs(x) <= 2.9 + PLAYER_RADIUS && z >= 7.7 - PLAYER_RADIUS && z <= 8.9 + PLAYER_RADIUS && feet + 0.2 >= 3.6 * PRISM_LAB.scaleY;
  return main || canopy ? null : 0;
}

export function createPrismActivity() {
  const group = new THREE.Group(); group.name = 'Prism animated tram model';
  group.position.set(PRISM_LAB.x, 0, PRISM_LAB.z); group.scale.y = PRISM_LAB.scaleY;
  const tram = new THREE.Group(); tram.name = 'Prism miniature electric tram'; group.add(tram);
  const materials = {
    cool: new THREE.MeshStandardMaterial({ color: 0x8acdd2, emissive: 0x226976, emissiveIntensity: 0.75 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x182c37, metalness: 0.48, roughness: 0.4 }),
    blueAlt: new THREE.MeshStandardMaterial({ color: 0x7393a0, metalness: 0.28, roughness: 0.28 }),
    warm: new THREE.MeshStandardMaterial({ color: 0xffe4b8, emissive: 0xa8703c, emissiveIntensity: 1 }),
  };
  const piece = (material, x, y, z, w, h, d) => {
    const mesh = new THREE.Mesh(BOX, material); mesh.position.set(x, y, z); mesh.scale.set(w, h, d); tram.add(mesh);
  };
  piece(materials.cool, 0, 0, 0, 0.8, 0.22, 0.32);
  piece(materials.dark, 0, 0.135, 0, 0.58, 0.05, 0.15);
  for (const side of [-1, 1]) {
    piece(materials.dark, 0, 0.045, side * 0.169, 0.63, 0.10, 0.02);
    for (const x of [-0.22, 0, 0.22]) piece(materials.blueAlt, x, 0.05, side * 0.181, 0.15, 0.06, 0.01);
    for (const x of [-0.11, 0.11]) piece(materials.dark, x, -0.035, side * 0.17, 0.014, 0.14, 0.014);
    for (const x of [-0.26, 0.26]) {
      const wheel = new THREE.Mesh(CYLINDER, materials.dark); wheel.name = 'Prism tram wheel';
      wheel.position.set(x, -0.085, side * 0.23); wheel.rotation.x = Math.PI / 2; wheel.scale.set(0.09, 0.035, 0.09); tram.add(wheel);
    }
    for (const x of [-0.34, 0.34]) piece(materials.warm, x, -0.04, side * 0.18, 0.045, 0.035, 0.012);
  }
  const lamps = new THREE.InstancedMesh(BOX, materials.warm, MODEL_TOWERS.length);
  lamps.name = 'Prism model illumination';
  const transform = new THREE.Object3D();
  MODEL_TOWERS.forEach(([dx, dz, height], index) => {
    transform.position.set(TABLE_X + dx, 1.16 + height, TABLE_Z + dz);
    transform.scale.set(0.4, 0.035, 0.4); transform.updateMatrix(); lamps.setMatrixAt(index, transform.matrix);
  });
  lamps.instanceMatrix.needsUpdate = true; group.add(lamps);
  const screens = CONSOLE_X.map((x) => {
    const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('PRISM 模型控制台无法创建屏幕：Canvas 2D 不可用');
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.36), new THREE.MeshBasicMaterial({ map: texture }));
    face.name = 'Prism model control screen'; face.position.set(x, 1.56, -0.833); group.add(face);
    return { ctx, texture };
  });
  let elapsed = 0, running = true, illuminated = true;
  function updateScreens() {
    const panels = [
      ['TRAM', running ? 'RUNNING' : 'PAUSED', running ? '#7fe5cb' : '#f1bc78'],
      ['CITY LIGHTS', illuminated ? 'ON' : 'OFF', illuminated ? '#f1d392' : '#89a3a0'],
      ['MODEL RESET', 'RESTORE', '#90d5e2'],
    ];
    screens.forEach(({ ctx, texture }, index) => {
      const [title, status, color] = panels[index];
      ctx.fillStyle = '#112e37'; ctx.fillRect(0, 0, 512, 256);
      ctx.fillStyle = '#a4cfcb'; ctx.font = 'bold 26px sans-serif'; ctx.fillText('PRISM  /  MODEL', 24, 38);
      ctx.fillStyle = '#edf8ed'; ctx.font = 'bold 40px sans-serif'; ctx.fillText(title, 24, 92);
      ctx.fillStyle = color; ctx.font = 'bold 48px sans-serif'; ctx.fillText(status, 24, 153);
      ctx.fillStyle = '#a4cfcb'; ctx.font = '21px sans-serif'; ctx.fillText('SIMULATION  ·  E TO CHANGE', 24, 218);
      texture.needsUpdate = true;
    });
  }
  tram.position.set(TABLE_X, 1.29, TABLE_Z + 0.3);
  updateScreens();
  group.visible = false;
  return {
    group,
    hint(position) {
      const index = prismConsoleAt(position);
      if (index === null) return '';
      return ['交通模型 · 按 E / 互动暂停或运行电车', '城市模型 · 按 E / 互动切换楼宇灯光', '城市模型 · 按 E / 互动复位演示'][index];
    },
    interact(index) {
      let message;
      if (index === 0) { running = !running; message = `模型电车${running ? '继续运行' : '已暂停'}`; }
      else if (index === 1) { illuminated = !illuminated; lamps.visible = illuminated; message = `模型楼宇灯光已${illuminated ? '开启' : '关闭'}`; }
      else { running = illuminated = true; lamps.visible = true; elapsed = 0; tram.position.set(TABLE_X, 1.29, TABLE_Z + 0.3); message = '城市模型已复位'; }
      updateScreens();
      return { message: `${message}（模拟展示）` };
    },
    update(delta, visible) {
      group.visible = visible;
      if (!visible) return;
      if (running) elapsed += delta;
      tram.position.set(TABLE_X + 1.55 * Math.sin(elapsed * 0.6), 1.29, TABLE_Z + 0.3);
    },
  };
}
