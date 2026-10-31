import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const AQUA_HOUSE = { x: -616.5, z: -877.5, entranceX: -616.5, entranceZ: -874.5 };
export const AQUA_NAVIGATION_AREA = { minX: AQUA_HOUSE.x - 2.5, maxX: AQUA_HOUSE.x + 2.5, minZ: AQUA_HOUSE.z + 1.5, maxZ: AQUA_HOUSE.z + 18 };
export const AQUA_NAVIGATION_ROUTES = [[{ x: AQUA_HOUSE.x, z: AQUA_HOUSE.z + 17, height: 0 },
  { x: AQUA_HOUSE.entranceX, z: AQUA_HOUSE.entranceZ, height: 0 }]];
export const AQUA_ROOFS = [
  { minX: AQUA_HOUSE.x - 4, maxX: AQUA_HOUSE.x + 4, minZ: AQUA_HOUSE.z - 12, maxZ: AQUA_HOUSE.z, minY: 3.8, maxY: 7.6 },
  { minX: AQUA_HOUSE.x - 3.5, maxX: AQUA_HOUSE.x + 3.5, minZ: AQUA_HOUSE.z, maxZ: AQUA_HOUSE.z + 1.4, minY: 3.23, maxY: 3.39 },
  { minX: AQUA_HOUSE.x - 3.6, maxX: AQUA_HOUSE.x + 3.6, minZ: AQUA_HOUSE.z + 1.39, maxZ: AQUA_HOUSE.z + 1.52, minY: 3.4, maxY: 4.12 },
];

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 24);
const LEAF = new THREE.SphereGeometry(0.5, 12, 8);
const TANK_BAND = new THREE.TorusGeometry(0.75, 0.025, 8, 32).rotateX(Math.PI / 2);
const M = {
  stone: new THREE.MeshStandardMaterial({ color: 0xd7dfd5, roughness: 0.86 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x263f45, roughness: 0.55, metalness: 0.32 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xc8d6cd, roughness: 0.9 }),
  wood: new THREE.MeshStandardMaterial({ color: 0xa1856a, roughness: 0.82 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xaec4bc, roughness: 0.38, metalness: 0.65 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xb9e4dc, transparent: true, opacity: 0.24, roughness: 0.24, depthWrite: false, side: THREE.DoubleSide }),
  screen: new THREE.MeshStandardMaterial({ color: 0x8ce4d3, emissive: 0x398f83, emissiveIntensity: 0.5, roughness: 0.45 }),
  solar: new THREE.MeshStandardMaterial({ color: 0x255b68, roughness: 0.4, metalness: 0.35 }),
  plant: new THREE.MeshStandardMaterial({ color: 0x548b65, roughness: 0.9 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x78ad76, roughness: 0.86 }),
  soil: new THREE.MeshStandardMaterial({ color: 0x4b5143, roughness: 1 }),
};

function label(title, subtitle, width, height) {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(`雨水循环站无法创建标识：${title} 缺少 Canvas 2D`);
  ctx.fillStyle = '#203d41'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#84d9c5'; ctx.fillRect(25, 24, 10, 144);
  ctx.fillStyle = '#f2f6ea'; ctx.font = 'bold 64px sans-serif'; ctx.fillText(title, 60, 90);
  ctx.fillStyle = '#b5ddd0'; ctx.font = '29px sans-serif'; ctx.fillText(subtitle, 62, 145);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
}

export function createAquaHouse() {
  const group = new THREE.Group(), colliders = [];
  group.name = 'AQUA HOUSE rainwater station';
  function box(material, name, x, y, z, width, height, depth) {
    const mesh = new THREE.Mesh(BOX, material); mesh.name = name;
    mesh.position.set(x, y, z); mesh.scale.set(width, height, depth); mesh.receiveShadow = true; group.add(mesh); return mesh;
  }
  function cylinder(material, name, x, y, z, diameter, height) {
    const mesh = new THREE.Mesh(CYLINDER, material); mesh.name = name;
    mesh.position.set(x, y, z); mesh.scale.set(diameter, height, diameter); mesh.receiveShadow = true; group.add(mesh); return mesh;
  }
  function solid(x, z, width, depth) {
    colliders.push({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2, kind: 'building' });
  }

  box(M.floor, 'Aqua floor', 0, 0, -6, 8, 0.08, 12);
  for (const x of [-2.8, -1.4, 0, 1.4, 2.8]) box(M.metal, 'Aqua floor seam', x, 0.046, -6, 0.012, 0.01, 11.8);
  for (const z of [-2.5, -5, -7.5, -10]) box(M.metal, 'Aqua floor joint', 0, 0.053, z, 7.8, 0.01, 0.012);
  box(M.stone, 'Aqua rear wall', 0, 1.9, -11.9, 8, 3.8, 0.2); solid(0, -11.9, 8, 0.2);
  for (const side of [-1, 1]) {
    box(M.stone, 'Aqua side wall', side * 3.9, 1.9, -6, 0.2, 3.8, 12); solid(side * 3.9, -6, 0.2, 12);
    box(M.glass, 'Aqua front glass', side * 2.65, 1.75, 0, 2.7, 3.35, 0.08);
    box(M.dark, 'Aqua front sill', side * 2.65, 0.2, 0, 2.7, 0.35, 0.18); solid(side * 2.65, 0, 2.7, 0.18);
    for (const x of [1.3, 2.65, 4]) box(M.metal, 'Aqua glazing mullion', side * x, 1.8, 0, 0.1, 3.6, 0.16);
    box(M.metal, 'Aqua wall service rail', side * 3.77, 2.86, -6, 0.06, 0.06, 11.1);
    box(M.screen, 'Aqua entry light', side * 1.24, 1.8, 0.1, 0.035, 2.75, 0.03);
  }
  box(M.dark, 'Aqua entrance threshold', 0, 0.045, 0.06, 2.42, 0.03, 0.22);
  box(M.dark, 'Aqua entrance header', 0, 3.65, 0, 8, 0.3, 0.24);
  box(M.dark, 'Aqua canopy', 0, 3.31, 0.7, 7, 0.16, 1.4);
  box(M.screen, 'Aqua canopy light', 0, 3.21, 0.7, 6.3, 0.035, 1.1);
  box(M.dark, 'Aqua sign fascia', 0, 3.76, 1.43, 7.2, 0.72, 0.08);
  const entrance = label('AQUA / HOUSE', 'RAINWATER  ·  FILTER  ·  GROW', 7, 0.62);
  entrance.name = 'Aqua entrance sign'; entrance.position.set(0, 3.76, 1.48); group.add(entrance);

  box(M.dark, 'Aqua ceiling', 0, 3.9, -6, 8, 0.2, 12);
  box(M.stone, 'Aqua upper service enclosure', 0, 5.6, -6, 8, 3.2, 12);
  box(M.dark, 'Aqua roof parapet', 0, 7.24, -6, 8.2, 0.18, 12.2);
  for (const x of [-2.8, -1.4, 0, 1.4, 2.8]) {
    box(M.dark, 'Aqua facade fin', x, 5.65, 0.08, 0.12, 2.7, 0.18);
    box(M.solar, 'Aqua solar roof panel', x, 7.37, -5.7, 1.15, 0.1, 7.2);
    for (const z of [-8.1, -6.9, -5.7, -4.5, -3.3]) box(M.metal, 'Aqua solar cell joint', x, 7.425, z, 1.1, 0.01, 0.025);
  }
  box(M.glass, 'Aqua upper window', 0, 5.7, 0.12, 6.7, 1.9, 0.06);
  box(M.metal, 'Aqua rain collector', 0, 7.45, -10.8, 7.4, 0.18, 0.55);
  cylinder(M.metal, 'Aqua downpipe', -3.65, 5.35, 0.2, 0.18, 4.2);

  const tankLabels = [['01  RAIN', 'CAPTURE'], ['02  FILTER', 'CLEAN'], ['03  GROW', 'REUSE']];
  for (const [index, x] of [-2.3, 0, 2.3].entries()) {
    cylinder(M.dark, 'Aqua tank plinth', x, 0.22, -10.15, 1.65, 0.44);
    cylinder(M.glass, 'Aqua transparent tank', x, 1.45, -10.15, 1.45, 2.0);
    cylinder(M.metal, 'Aqua tank lid', x, 2.48, -10.15, 1.58, 0.14);
    for (const y of [0.64, 2.22]) {
      const band = new THREE.Mesh(TANK_BAND, M.metal); band.name = 'Aqua tank retaining band'; band.position.set(x, y, -10.15); group.add(band);
    }
    cylinder(M.metal, 'Aqua tank inlet', x, 2.67, -10.15, 0.13, 0.27);
    const gauge = cylinder(M.dark, 'Aqua tank gauge', x + 0.43, 1.83, -9.43, 0.29, 0.055); gauge.rotation.x = Math.PI / 2;
    const face = cylinder(M.screen, 'Aqua tank gauge face', x + 0.43, 1.83, -9.395, 0.22, 0.02); face.rotation.x = Math.PI / 2;
    box(M.dark, 'Aqua tank gauge needle', x + 0.43, 1.86, -9.38, 0.025, 0.09, 0.012);
    const tankLabel = label(...tankLabels[index], 1.4, 0.3);
    tankLabel.name = 'Aqua tank identification'; tankLabel.position.set(x, 0.25, -9.315); group.add(tankLabel);
    solid(x, -10.15, 1.7, 1.7);
  }
  const manifold = cylinder(M.metal, 'Aqua filtration manifold', 0, 2.78, -10.15, 0.15, 5.2); manifold.rotation.z = Math.PI / 2;
  for (const x of [-1.15, 1.15]) {
    const valve = new THREE.Mesh(TANK_BAND, M.dark); valve.name = 'Aqua manifold valve';
    valve.scale.setScalar(0.23); valve.rotation.x = Math.PI / 2; valve.position.set(x, 2.82, -9.99); group.add(valve);
  }
  const explanation = label('FROM RAIN TO GARDEN', 'COLLECT  /  FILTER  /  IRRIGATE', 5.2, 0.975);
  explanation.name = 'Aqua process diagram'; explanation.position.set(0, 3.25, -9.1); group.add(explanation);
  for (const x of [-2.45, 2.45]) box(M.metal, 'Aqua sign hanger', x, 3.73, -9.1, 0.05, 0.14, 0.05);
  box(M.wood, 'Aqua growing bench', -3.25, 0.48, -5.5, 1.2, 0.9, 4.1); solid(-3.25, -5.5, 1.2, 4.1);
  for (const z of [-6.8, -5.5, -4.2]) {
    box(M.stone, 'Aqua planting tray', -3.25, 0.98, z, 1.0, 0.14, 1.0);
    box(M.soil, 'Aqua tray soil', -3.25, 1.055, z, 0.88, 0.02, 0.88);
    for (const dx of [-0.28, 0.28]) {
      const x = -3.25 + dx;
      cylinder(M.plant, 'Aqua seedling stem', x, 1.22, z, 0.045, 0.3);
      for (const side of [-1, 1]) {
        const leaf = new THREE.Mesh(LEAF, M.leaf); leaf.name = 'Aqua seedling leaf';
        leaf.position.set(x + side * 0.09, 1.26 + (side + 1) * 0.035, z); leaf.scale.set(0.23, 0.06, 0.12); leaf.rotation.z = side * 0.35; group.add(leaf);
      }
    }
  }
  const irrigation = cylinder(M.metal, 'Aqua irrigation line', -2.75, 1.17, -5.5, 0.055, 3.8); irrigation.rotation.x = Math.PI / 2;
  for (const z of [-6.8, -5.5, -4.2]) box(M.screen, 'Aqua irrigation outlet', -2.84, 1.17, z, 0.18, 0.045, 0.045);
  box(M.dark, 'Aqua control pedestal', 3.05, 0.67, -5.1, 1.4, 1.34, 2.1); solid(3.05, -5.1, 1.4, 2.1);
  box(M.metal, 'Aqua control surface', 3.05, 1.38, -5.1, 1.5, 0.08, 2.2);
  box(M.screen, 'Aqua console screen', 2.75, 1.63, -5.25, 0.08, 0.42, 1.35);
  box(M.metal, 'Aqua console dial', 2.65, 1.45, -4.5, 0.3, 0.08, 0.3);
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.46, 32).rotateX(-Math.PI / 2), M.screen);
  marker.name = 'Aqua interaction marker'; marker.position.set(1.25, 0.055, -4.3); group.add(marker);
  for (const x of [-2.4, 0, 2.4]) box(M.screen, 'Aqua ceiling light', x, 3.76, -6, 1.4, 0.035, 0.2);
  const lamp = new THREE.PointLight(0xc3f7e0, 42, 13, 2); lamp.position.set(0, 3, -6); group.add(lamp);
  return { group, colliders };
}

export function nearAquaConsole(position) {
  const x = position.x - AQUA_HOUSE.x, z = position.z - AQUA_HOUSE.z;
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.7 && x > 0.5 && x < 2.35 && z > -5.4 && z < -3.1;
}

export function createAquaActivity() {
  const group = new THREE.Group(); group.name = 'Aqua water cycle'; group.position.set(AQUA_HOUSE.x, 0, AQUA_HOUSE.z);
  const water = new THREE.MeshStandardMaterial({ color: 0x52cbbd, emissive: 0x1a766d, emissiveIntensity: 0.3, transparent: true, opacity: 0.78 });
  const fills = [-2.3, 0, 2.3].map((x) => {
    const mesh = new THREE.Mesh(CYLINDER, water); mesh.name = 'Aqua water level'; mesh.position.set(x, 0.7, -10.15); group.add(mesh); return mesh;
  });
  const canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('雨水循环站无法创建控制台显示：缺少 Canvas 2D');
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const display = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 0.34), new THREE.MeshBasicMaterial({ map: texture }));
  display.name = 'Aqua cycle display'; display.position.set(2.69, 1.64, -5.25); display.rotation.y = -Math.PI / 2; group.add(display);
  const phases = [
    { label: '集水模式：雨水进入储罐', title: '01 / COLLECT', levels: [1.55, 0.72, 0.45], color: '#63d5d1' },
    { label: '过滤模式：水通过净化装置', title: '02 / FILTER', levels: [0.95, 1.55, 0.45], color: '#8fe4b6' },
    { label: '灌溉模式：净水供应邻里花园', title: '03 / IRRIGATE', levels: [0.55, 0.9, 1.55], color: '#e7c878' },
  ];
  let phase = 0;
  function show() {
    const current = phases[phase];
    ctx.fillStyle = '#102f34'; ctx.fillRect(0, 0, 768, 256);
    ctx.fillStyle = '#a6d9cc'; ctx.font = 'bold 30px sans-serif'; ctx.fillText('AQUA HOUSE  /  WATER CYCLE', 30, 48);
    ctx.fillStyle = current.color; ctx.font = 'bold 68px sans-serif'; ctx.fillText(current.title, 30, 135);
    ctx.fillStyle = '#bad9cf'; ctx.font = '27px sans-serif'; ctx.fillText('SIMULATION   •   RAIN TO GARDEN', 32, 188);
    for (let i = 0; i < 3; i += 1) { ctx.fillStyle = i === phase ? current.color : '#45665f'; ctx.fillRect(32 + i * 112, 216, 92, 8); }
    texture.needsUpdate = true;
    fills.forEach((mesh, index) => { const height = current.levels[index]; mesh.scale.set(1.18, height, 1.18); mesh.position.y = 0.42 + height / 2; });
  }
  show(); group.visible = false;
  return {
    group,
    hint(position) { return nearAquaConsole(position) ? '雨水循环控制台 · 按 E 切换集水 / 过滤 / 灌溉' : ''; },
    interact() { phase = (phase + 1) % phases.length; show(); return { message: phases[phase].label }; },
    update(_delta, visible) { group.visible = visible; },
  };
}
