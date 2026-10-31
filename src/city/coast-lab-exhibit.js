import * as THREE from 'three';
import { WATERFRONT } from './districts.js';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

const CENTER_X = (WATERFRONT.minX + WATERFRONT.maxX) / 2;
const CENTER_Z = (WATERFRONT.minZ + WATERFRONT.maxZ) / 2;
const X = -9.8, Z = -12.1;
const BOX = new THREE.BoxGeometry(1, 1, 1);
const FISH_BODY = new THREE.SphereGeometry(1, 10, 8);
const FISH_TAIL = new THREE.ConeGeometry(0.07, 0.1, 4);
const PANEL_BACK = new THREE.MeshStandardMaterial({ color: 0x243f44, metalness: 0.35, roughness: 0.55 });

export function nearCoastLabConsole(position) {
  const x = position.x - CENTER_X, z = position.z - CENTER_Z;
  return x >= -7.72 && x <= -5.7 && Math.abs(z - Z) <= 1.45 && Math.abs(position.y - 0.08 - PLAYER_EYE_HEIGHT) < 0.7;
}

function createCanvas(width, height, purpose) {
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error(`海岸生态展无法绘制${purpose}：Canvas 2D 不可用`);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return { context, texture };
}

function wallPanel(title, english, lines, z, diagram) {
  const { context: c, texture } = createCanvas(1024, 512, title);
  c.fillStyle = '#163f43'; c.fillRect(0, 0, 1024, 512);
  c.fillStyle = '#81d9c6'; c.fillRect(28, 28, 10, 456);
  c.fillStyle = '#ecf5e9'; c.font = 'bold 62px sans-serif'; c.fillText(title, 64, 103);
  c.fillStyle = '#9ed2c4'; c.font = 'bold 28px sans-serif'; c.fillText(english, 67, 153);
  c.fillStyle = '#719f96'; c.fillRect(66, 182, 526, 3);
  c.fillStyle = '#d6eae0'; c.font = '36px sans-serif';
  lines.forEach((line, i) => c.fillText(line, 68, 252 + i * 63));
  c.fillStyle = '#9fc7ba'; c.font = '26px sans-serif'; c.fillText('COAST LAB  /  模拟科普展示', 68, 441);
  c.fillStyle = '#285d5b'; c.fillRect(640, 52, 328, 372);
  c.fillStyle = '#4b8179'; c.fillRect(666, 322, 276, 63);
  if (diagram === 'grass') {
    for (let i = 0; i < 8; i += 1) { c.fillStyle = i % 2 ? '#a7d7a0' : '#7fcba2'; c.fillRect(688 + i * 28, 170 + (i % 3) * 26, 11, 160 - (i % 3) * 26); }
    c.fillStyle = '#d9f3df'; c.beginPath(); c.ellipse(830, 225, 35, 17, 0, 0, Math.PI * 2); c.fill();
  } else if (diagram === 'roots') {
    c.fillStyle = '#a1d8ab'; for (let i = 0; i < 5; i += 1) c.fillRect(704 + i * 48, 140, 12, 186);
    c.strokeStyle = '#ddcf9d'; c.lineWidth = 5;
    for (let i = 0; i < 5; i += 1) { c.beginPath(); c.moveTo(710 + i * 48, 326); c.lineTo(692 + i * 48, 368); c.lineTo(724 + i * 48, 382); c.stroke(); }
  } else if (diagram === 'light') {
    c.fillStyle = '#f0d699'; for (let i = 0; i < 4; i += 1) c.fillRect(694 + i * 62, 103, 12, 120 + i * 24);
    c.fillStyle = '#abd7bb'; for (let i = 0; i < 5; i += 1) c.fillRect(701 + i * 48, 240 + i * 8, 10, 85 - i * 8);
  } else {
    c.fillStyle = '#cedfd7'; c.fillRect(777, 108, 53, 200); c.fillRect(744, 109, 120, 35);
    for (let i = 0; i < 4; i += 1) { c.fillStyle = i === 1 ? '#e1d294' : '#8ed9c4'; c.fillRect(853, 168 + i * 43, 44, 13); }
  }
  texture.needsUpdate = true;
  const group = new THREE.Group();
  const backing = new THREE.Mesh(BOX, PANEL_BACK);
  backing.position.set(-12.79, 2.18, z); backing.scale.set(0.08, 1.65, 3.25); group.add(backing);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.42), new THREE.MeshBasicMaterial({ map: texture }));
  face.position.set(-12.742, 2.18, z); face.rotation.y = Math.PI / 2; group.add(face);
  return group;
}

export function createCoastLabExhibit() {
  const group = new THREE.Group(); group.name = 'Coast Lab seagrass exhibit';
  const model = new THREE.Group(); model.name = 'Coast Lab seagrass model'; group.add(model);
  const materials = {
    frame: new THREE.MeshStandardMaterial({ color: 0x526f69, metalness: 0.6, roughness: 0.4 }),
    sand: new THREE.MeshStandardMaterial({ color: 0xc6b894, roughness: 0.98 }),
    sediment: new THREE.MeshStandardMaterial({ color: 0x8c8168, roughness: 1 }),
    grass: new THREE.MeshStandardMaterial({ color: 0x548f69, roughness: 0.88, side: THREE.DoubleSide }),
    lightGrass: new THREE.MeshStandardMaterial({ color: 0x91b883, roughness: 0.88, side: THREE.DoubleSide }),
    fish: new THREE.MeshStandardMaterial({ color: 0xd9e1c4, roughness: 0.65, metalness: 0.1 }),
    probe: new THREE.MeshStandardMaterial({ color: 0x27464a, roughness: 0.48, metalness: 0.45 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xa6d6cd, roughness: 0.18, metalness: 0.1, transparent: true, opacity: 0.15, depthWrite: false }),
  };
  function box(material, x, y, z, width, height, depth, name) {
    const mesh = new THREE.Mesh(BOX, material); mesh.position.set(x, y, z); mesh.scale.set(width, height, depth);
    mesh.name = name || ''; mesh.castShadow = !material.transparent; mesh.receiveShadow = true; model.add(mesh); return mesh;
  }
  box(materials.frame, X, 0.99, Z, 3.12, 0.12, 2.95);
  box(materials.sediment, X, 1.09, Z, 3.0, 0.08, 2.83);
  box(materials.sand, X, 1.165, Z, 3.0, 0.07, 2.83);
  for (const side of [-1, 1]) {
    for (const y of [1.04, 2.02]) {
      box(materials.frame, X + side * 1.55, y, Z, 0.055, 0.055, 2.95);
      box(materials.frame, X, y, Z + side * 1.45, 3.12, 0.055, 0.055);
    }
    for (const end of [-1, 1]) box(materials.frame, X + side * 1.55, 1.53, Z + end * 1.45, 0.055, 1.0, 0.055);
    box(materials.glass, X + side * 1.51, 1.53, Z, 0.025, 0.94, 2.84);
    box(materials.glass, X, 1.53, Z + side * 1.40, 3.0, 0.94, 0.025);
  }

  const blade = new THREE.Shape();
  blade.moveTo(-0.035, 0); blade.bezierCurveTo(-0.05, 0.20, -0.10, 0.46, -0.13, 0.66);
  blade.bezierCurveTo(-0.02, 0.51, 0.04, 0.25, 0.035, 0); blade.closePath();
  const bladeGeometry = new THREE.ShapeGeometry(blade, 5), transform = new THREE.Object3D();
  for (const [material, offset] of [[materials.grass, 0], [materials.lightGrass, 1]]) {
    const blades = new THREE.InstancedMesh(bladeGeometry, material, 36); let index = 0;
    for (let row = 0; row < 3; row += 1) for (let col = 0; col < 4; col += 1) for (let i = 0; i < 3; i += 1) {
      transform.position.set(X - 1.05 + col * 0.7 + (i - 1) * 0.07, 1.20, Z - 0.86 + row * 0.82 + (offset - 0.5) * 0.12);
      transform.rotation.set(0, (i * 1.1 + col * 0.6 + offset), (i - 1) * 0.13);
      transform.scale.set(1, 0.72 + ((row + col + i + offset) % 4) * 0.08, 1); transform.updateMatrix();
      blades.setMatrixAt(index++, transform.matrix);
    }
    blades.name = offset ? 'Coast Lab light seagrass' : 'Coast Lab seagrass'; blades.instanceMatrix.needsUpdate = true; model.add(blades);
  }
  const water = box(new THREE.MeshStandardMaterial({ color: 0x80c9c5, roughness: 0.25, metalness: 0.05, transparent: true, opacity: 0.15, depthWrite: false }), X, 1.54, Z, 2.98, 0.68, 2.78, 'Coast Lab simulated water');
  const beamMaterial = new THREE.MeshBasicMaterial({ color: 0xf3e9b6, transparent: true, opacity: 0.33, depthWrite: false });
  for (const [dx, dz] of [[-0.85, -0.7], [0.1, 0.3], [0.8, -0.5]]) box(beamMaterial, X + dx, 1.63, Z + dz, 0.035, 0.48, 0.035, 'Coast Lab simulated light');
  for (const [dx, dz, y] of [[-0.65, -0.35, 1.49], [0.45, 0.70, 1.62], [0.88, -0.55, 1.4]]) {
    const body = new THREE.Mesh(FISH_BODY, materials.fish); body.position.set(X + dx, y, Z + dz); body.scale.set(0.11, 0.055, 0.045); model.add(body);
    const tail = new THREE.Mesh(FISH_TAIL, materials.fish); tail.position.set(X + dx - 0.12, y, Z + dz); tail.rotation.z = -Math.PI / 2; model.add(tail);
  }
  box(materials.probe, X + 1.2, 1.67, Z - 1.12, 0.09, 0.95, 0.09);
  box(materials.probe, X + 1.2, 2.16, Z - 1.12, 0.28, 0.10, 0.24);
  box(materials.lightGrass, X + 1.2, 2.22, Z - 1.12, 0.18, 0.025, 0.14);

  group.add(
    wallPanel('海草床生境', 'SEAGRASS HABITAT', ['浅海植物与小型生物', '共同组成海岸生境'], -27.5, 'grass'),
    wallPanel('底质与根茎', 'SEDIMENT / ROOTS', ['根茎生长在沙泥底质中', '展台呈现土层剖面'], -22.5, 'roots'),
    wallPanel('水体与光照', 'LIGHT / TURBIDITY', ['水中颗粒增多时', '穿透水体的光线减弱'], -13.5, 'light'),
    wallPanel('海岸水质监测', 'WATER MONITORING', ['透明度、温度和溶解氧', '可用于观察水体变化'], -8.5, 'sensor'),
  );

  const { context: c, texture } = createCanvas(768, 256, '互动屏');
  const display = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.54), new THREE.MeshBasicMaterial({ map: texture }));
  display.name = 'Coast Lab water condition display'; display.position.set(-8.035, 0.63, Z); display.rotation.y = Math.PI / 2; group.add(display);
  const modes = [
    { title: '清澈水体', subtitle: 'CLEAR WATER  /  STRONGER LIGHT', color: 0x80c9c5, opacity: 0.15, light: 0.33, bars: 4 },
    { title: '浑浊水体', subtitle: 'TURBID WATER  /  WEAKER LIGHT', color: 0x9b9e78, opacity: 0.52, light: 0.05, bars: 1 },
  ];
  let selected = 0;
  function show() {
    const mode = modes[selected];
    c.fillStyle = '#153d42'; c.fillRect(0, 0, 768, 256);
    c.fillStyle = '#8ed9c5'; c.font = 'bold 31px sans-serif'; c.fillText('COAST LAB  /  模拟水质', 28, 51);
    c.fillStyle = '#f1f6e9'; c.font = 'bold 66px sans-serif'; c.fillText(mode.title, 28, 132);
    c.fillStyle = '#bbdcd0'; c.font = '26px sans-serif'; c.fillText(mode.subtitle, 30, 187);
    for (let i = 0; i < 4; i += 1) { c.fillStyle = i < mode.bars ? '#9de0be' : '#486c67'; c.fillRect(535 + i * 45, 75, 30, 86); }
    c.fillStyle = '#bbdcd0'; c.font = '22px sans-serif'; c.fillText('光照示意', 542, 197);
    texture.needsUpdate = true; water.material.color.setHex(mode.color); water.material.opacity = mode.opacity; beamMaterial.opacity = mode.light;
  }
  show();
  return {
    group,
    hint(position) { return nearCoastLabConsole(position) ? '海草床水质模拟 · 按 E 或点击互动切换' : ''; },
    interact() { selected = (selected + 1) % modes.length; show(); return { message: `海草床水质模拟：${modes[selected].title}` }; },
  };
}
