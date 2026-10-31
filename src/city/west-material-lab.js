import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const WEST_MATERIAL_LAB = { x: -517.5, z: 652.5, scaleY: 1.05, entranceX: -517.5, entranceZ: 642.9 };
export const WEST_MATERIAL_NAVIGATION_AREA = { minX: -520.5, maxX: -514.5, minZ: 637.9, maxZ: 643.7 };
export const WEST_MATERIAL_NAVIGATION_ROUTES = [[{ x: WEST_MATERIAL_LAB.x, z: 638.1, height: 0 },
  { x: WEST_MATERIAL_LAB.entranceX, z: WEST_MATERIAL_LAB.entranceZ, height: 0 }]];
export const WEST_MATERIAL_ROOFS = [
  { minX: -527.1, maxX: -507.9, minZ: 644.7, maxZ: 660.3, minY: 4.42 * 1.05, maxY: 4.75 * 1.05 },
  { minX: -520.4, maxX: -514.6, minZ: 643.63, maxZ: 644.73, minY: 3.6 * 1.05, maxY: 3.76 * 1.05 },
];

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 24);

function graphic(title, subtitle, draw) {
  const canvas = document.createElement('canvas'), slim = !draw;
  canvas.width = 1024; canvas.height = slim ? 96 : 384;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(`西港材料研究中心无法创建标识：${title} 缺少 Canvas 2D`);
  ctx.fillStyle = '#152d36'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#6ad9c6'; ctx.fillRect(28, slim ? 14 : 28, 10, slim ? 68 : 328);
  ctx.fillStyle = '#eef7f1'; ctx.font = slim ? 'bold 42px sans-serif' : 'bold 62px sans-serif';
  ctx.fillText(title, 60, slim ? 62 : 98);
  ctx.fillStyle = '#a9d4cf'; ctx.font = slim ? '22px sans-serif' : '28px sans-serif';
  ctx.fillText(subtitle, slim ? 600 : 62, slim ? 62 : 149);
  draw?.(ctx);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: texture });
}

export function createWestMaterialLobby(materials) {
  const group = new THREE.Group(), colliders = [];
  group.name = 'Lattice precision materials research';
  const { dark, frame, lobbyWall: wall, lobbyWood: wood, stone, lobbyGlass: glass, cool, warm } = materials;
  const amber = new THREE.MeshStandardMaterial({ color: 0xd7a861, roughness: 0.65, metalness: 0.16 });
  const teal = new THREE.MeshStandardMaterial({ color: 0x4f9a92, roughness: 0.48, metalness: 0.25 });
  const chalk = new THREE.MeshStandardMaterial({ color: 0xdce2d7, roughness: 0.78 });
  function box(material, name, x, y, z, w, h, d) {
    const mesh = new THREE.Mesh(BOX, material); mesh.name = name;
    mesh.position.set(x, y, z); mesh.scale.set(w, h, d); mesh.receiveShadow = true; group.add(mesh); return mesh;
  }
  function cylinder(material, name, x, y, z, diameter, height) {
    const mesh = new THREE.Mesh(CYLINDER, material); mesh.name = name;
    mesh.position.set(x, y, z); mesh.scale.set(diameter, height, diameter); mesh.receiveShadow = true; group.add(mesh); return mesh;
  }
  function solid(x, z, w, d, height) {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      kind: 'building', cameraMaxY: height, flightMaxY: height });
  }
  box(stone, 'Lattice floor', 0, -0.035, 0, 19.2, 0.07, 15.6);
  for (const x of [-8, -4, 0, 4, 8]) box(frame, 'Lattice floor seam', x, 0.005, 0, 0.014, 0.008, 15.4);
  for (const z of [-6, -3, 0, 3, 6]) box(frame, 'Lattice floor joint', 0, 0.01, z, 19, 0.008, 0.015);
  box(teal, 'Lattice entry runner', 0, 0.014, 4.3, 2.2, 0.012, 6.8);
  box(wall, 'Lattice ceiling', 0, 4.56, 0, 19.2, 0.28, 15.6);
  box(wall, 'Lattice rear wall', 0, 2.2, -7.7, 19.2, 4.4, 0.2); solid(0, -7.7, 19.2, 0.2, 4.42);
  for (const side of [-1, 1]) {
    box(wall, 'Lattice side wall', side * 9.5, 2.2, 0, 0.2, 4.4, 15.6); solid(side * 9.5, 0, 0.2, 15.6, 4.42);
    for (const z of [-6, -3, 0, 3, 6]) {
      box(materials.blueGlass, 'Lattice exterior wall panel', side * 9.62, 2.1, z, 0.04, 3.2, 2.6);
      box(frame, 'Lattice exterior wall rail', side * 9.65, 2.7, z, 0.04, 0.07, 2.6);
    }
    box(glass, 'Lattice facade glazing', side * 5.8, 1.95, 7.76, 7.5, 3.55, 0.06);
    box(frame, 'Lattice facade sill', side * 5.8, 0.15, 7.78, 7.5, 0.3, 0.2); solid(side * 5.8, 7.78, 7.5, 0.2, 4.42);
    for (const x of [2.1, 4, 5.9, 7.8, 9.6]) box(frame, 'Lattice glazing mullion', side * x, 1.97, 7.8, 0.08, 3.75, 0.12);
    box(glass, 'Lattice open door', side * 2.05, 1.65, 7.88, 0.3, 3, 0.06);
    box(frame, 'Lattice door edge', side * 1.9, 1.65, 7.92, 0.06, 3, 0.08);
    box(cool, 'Lattice entry light', side * 1.84, 1.8, 7.94, 0.035, 2.6, 0.03);
  }
  box(frame, 'Lattice entry header', 0, 3.77, 7.8, 3.7, 0.18, 0.22);
  box(dark, 'Lattice entrance fascia', 0, 4.12, 7.8, 19.2, 0.58, 0.22);
  box(frame, 'Lattice entrance canopy', 0, 3.68, 8.32, 5.8, 0.16, 1.1);
  box(cool, 'Lattice canopy light', 0, 3.57, 8.32, 5.4, 0.04, 0.9);
  const entrance = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 0.52), graphic('LATTICE  /  MATERIALS', 'RESEARCH  ·  OPEN STUDIO'));
  entrance.name = 'Lattice entrance sign'; entrance.position.set(0, 4.13, 7.925); group.add(entrance);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(12.8, 2.0), graphic('MATERIALS  /  FUTURE', 'WESTPORT RESEARCH  ·  SIMULATED EXHIBITION', (ctx) => {
    for (const [i, [name, color]] of [['ALLOY', '#78d4cf'], ['CERAMIC', '#d8bf81'], ['REUSE', '#91cf9c']].entries()) {
      const x = 70 + i * 300; ctx.fillStyle = color; ctx.fillRect(x, 208, 222, 7);
      ctx.fillStyle = '#e3f2ea'; ctx.font = 'bold 33px sans-serif'; ctx.fillText(`0${i + 1}  /  ${name}`, x, 262);
      ctx.fillStyle = '#8ab8b4'; ctx.font = '21px sans-serif'; ctx.fillText('SAMPLE STUDY', x, 306);
    }
  }));
  board.name = 'Lattice materials research wall'; board.position.set(0, 2.75, -7.58); group.add(board);
  for (const x of [-6.5, 6.5]) box(frame, 'Lattice wall screen frame', x, 2.75, -7.55, 0.1, 2.1, 0.08);
  box(dark, 'Lattice wall cabinet', 0, 0.55, -7, 13.2, 1.1, 0.75); solid(0, -7, 13.2, 0.75, 1.15);
  for (const x of [-4.8, 0, 4.8]) box(cool, 'Lattice cabinet accent', x, 0.24, -6.6, 3.2, 0.04, 0.025);

  box(dark, 'Lattice sample library base', -5.0, 0.53, -1.55, 5.2, 1.06, 3.0); solid(-5, -1.55, 5.2, 3.0, 1.25);
  box(wood, 'Lattice sample library top', -5, 1.08, -1.55, 5.3, 0.08, 3.1);
  const sampleColors = [frame, chalk, teal, amber];
  for (const [i, color] of sampleColors.entries()) {
    const x = -6.8 + i * 1.2;
    box(dark, 'Lattice sample tray', x, 1.16, -1.55, 1.02, 0.08, 2.0);
    for (let j = 0; j < 3; j += 1) {
      box(color, 'Lattice material coupon', x, 1.27 + j * 0.09, -2.05 + j * 0.43, 0.68, 0.10, 0.32);
      box(frame, 'Lattice coupon edge', x, 1.33 + j * 0.09, -2.05 + j * 0.43, 0.62, 0.015, 0.34);
    }
    box(cool, 'Lattice sample status', x, 1.15, -0.49, 0.62, 0.035, 0.04);
  }
  box(frame, 'Lattice sample table rail', -5, 1.22, -3.03, 5.0, 0.18, 0.1);

  box(dark, 'Lattice scanner base', 4.5, 0.55, -2.3, 4.2, 1.1, 3.2); solid(4.5, -2.3, 4.2, 3.2, 1.25);
  box(frame, 'Lattice scanner table', 4.5, 1.13, -2.3, 4.35, 0.08, 3.3);
  box(dark, 'Lattice scanner isolation mat', 4.5, 1.19, -2.3, 2.4, 0.04, 2.4);
  for (const x of [2.85, 6.15]) {
    box(frame, 'Lattice scanner upright', x, 2.1, -3.4, 0.16, 1.9, 0.16);
    box(teal, 'Lattice scanner upright light', x, 2.05, -3.3, 0.06, 1.5, 0.025);
  }
  box(frame, 'Lattice scanner bridge', 4.5, 3.1, -3.4, 3.5, 0.16, 0.18);
  box(dark, 'Lattice imaging head', 4.5, 2.85, -3.35, 0.72, 0.38, 0.62);
  cylinder(frame, 'Lattice optical barrel', 4.5, 2.53, -3.35, 0.32, 0.42);
  cylinder(cool, 'Lattice optical aperture', 4.5, 2.30, -3.35, 0.21, 0.06);
  box(glass, 'Lattice scanner rear glass', 4.5, 2.0, -3.84, 3.4, 1.7, 0.05);
  for (const x of [3.1, 5.9]) box(frame, 'Lattice scanner glass bracket', x, 2, -3.78, 0.07, 1.8, 0.08);

  box(dark, 'Lattice console pedestal', 7.5, 0.62, -0.4, 1.5, 1.24, 1.2); solid(7.5, -0.4, 1.5, 1.2, 1.7);
  box(stone, 'Lattice console top', 7.5, 1.27, -0.4, 1.55, 0.08, 1.25);
  box(frame, 'Lattice screen support', 7.5, 1.45, -0.82, 0.12, 0.35, 0.1);
  box(dark, 'Lattice monitor', 7.5, 1.7, -0.84, 1.18, 0.55, 0.1);
  box(cool, 'Lattice monitor surround', 7.5, 1.7, -0.78, 1.07, 0.44, 0.02);
  for (let i = -2; i <= 2; i += 1) box(dark, 'Lattice console keys', 7.5 + i * 0.15, 1.32, -0.18, 0.09, 0.02, 0.2);
  cylinder(amber, 'Lattice console selector', 8.02, 1.34, -0.12, 0.13, 0.04);
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.38, 0.44, 32).rotateX(-Math.PI / 2), cool);
  marker.name = 'Lattice interaction marker'; marker.position.set(7.5, 0.03, 1.15); group.add(marker);

  box(wood, 'Lattice bench seat', -5.8, 0.47, 4.5, 3.3, 0.16, 0.95);
  box(teal, 'Lattice bench back', -5.8, 0.88, 4.93, 3.3, 0.72, 0.12); solid(-5.8, 4.5, 3.3, 1.05, 1.3);
  for (const x of [-7.15, -4.45]) box(frame, 'Lattice bench support', x, 0.22, 4.5, 0.12, 0.44, 0.8);
  for (const x of [-6, 0, 6]) for (const z of [-4.8, 0, 4.8]) box(warm, 'Lattice ceiling strip', x, 4.39, z, 1.8, 0.04, 0.16);
  const lamp = new THREE.PointLight(0xd5f8f0, 48, 24, 2); lamp.name = 'Lattice research lighting'; lamp.position.set(0, 3.7, 0); group.add(lamp);
  return { group, colliders };
}

export function nearWestMaterialConsole(position) {
  const x = WEST_MATERIAL_LAB.x - position.x, z = WEST_MATERIAL_LAB.z - position.z;
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.75 && x > 6.3 && x < 8.7 && z > 0.45 && z < 2.1;
}

export function createWestMaterialActivity() {
  const group = new THREE.Group(); group.name = 'Lattice rotating samples';
  group.position.set(WEST_MATERIAL_LAB.x, 0, WEST_MATERIAL_LAB.z); group.rotation.y = Math.PI; group.scale.y = WEST_MATERIAL_LAB.scaleY;
  const materials = [
    new THREE.MeshStandardMaterial({ color: 0xa4bec1, metalness: 0.72, roughness: 0.3 }),
    new THREE.MeshStandardMaterial({ color: 0xd8ded0, metalness: 0.06, roughness: 0.75 }),
    new THREE.MeshStandardMaterial({ color: 0x56a79a, metalness: 0.3, roughness: 0.5 }),
  ];
  const rotor = new THREE.Group(); rotor.name = 'Lattice sample carousel'; rotor.position.set(4.5, 1.23, -2.3); group.add(rotor);
  const platter = new THREE.Mesh(CYLINDER, materials[0]); platter.name = 'Lattice sample platter'; platter.scale.set(1.45, 0.12, 1.45); rotor.add(platter);
  const samples = materials.map((material, index) => {
    const sample = new THREE.Group(); sample.name = `Lattice material sample ${index + 1}`; sample.position.y = 0.06; rotor.add(sample); return sample;
  });
  for (let i = 0; i < 4; i += 1) {
    const disc = new THREE.Mesh(CYLINDER, materials[0]); disc.scale.set(0.86 - i * 0.1, 0.1, 0.86 - i * 0.1); disc.position.y = 0.05 + i * 0.1; samples[0].add(disc);
  }
  for (let i = -1; i <= 1; i += 1) for (let j = -1; j <= 1; j += 1) {
    const tile = new THREE.Mesh(BOX, materials[1]); tile.scale.set(0.2, 0.34 + (i + j + 2) * 0.05, 0.2);
    tile.position.set(i * 0.24, tile.scale.y / 2, j * 0.24); samples[1].add(tile);
  }
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 1), materials[2]); mesh.position.y = 0.55; samples[2].add(mesh);
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('西港材料研究中心无法创建控制屏：缺少 Canvas 2D');
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 0.4), new THREE.MeshBasicMaterial({ map: texture }));
  screen.name = 'Lattice sample screen'; screen.position.set(7.5, 1.7, -0.767); group.add(screen);
  const modes = [
    { title: '01 / ALLOY', detail: 'LIGHTWEIGHT METAL', label: '轻质合金' },
    { title: '02 / CERAMIC', detail: 'PRECISION CERAMIC', label: '精密陶瓷' },
    { title: '03 / REUSE', detail: 'RECYCLED COMPOSITE', label: '再生复合材料' },
  ];
  let selected = 0;
  function show() {
    samples.forEach((sample, index) => { sample.visible = index === selected; });
    ctx.fillStyle = '#102b34'; ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#99d2c9'; ctx.font = 'bold 24px sans-serif'; ctx.fillText('LATTICE / SAMPLE STUDY', 22, 39);
    ctx.fillStyle = '#e5f7ed'; ctx.font = 'bold 42px sans-serif'; ctx.fillText(modes[selected].title, 22, 101);
    ctx.fillStyle = '#80d2bb'; ctx.font = '26px sans-serif'; ctx.fillText(modes[selected].detail, 24, 151);
    ctx.fillStyle = '#a7cbc5'; ctx.font = '21px sans-serif'; ctx.fillText('SIMULATION  ·  E TO CHANGE', 24, 216);
    texture.needsUpdate = true;
  }
  show(); group.visible = false;
  return {
    group,
    hint(position) { return nearWestMaterialConsole(position) ? '材料样品台 · 按 E 切换三种样品' : ''; },
    interact() { selected = (selected + 1) % modes.length; show(); return { message: `材料样品：${modes[selected].label}（模拟）` }; },
    update(delta, visible) { group.visible = visible; if (visible) rotor.rotation.y += delta * 0.45; },
  };
}
