import * as THREE from 'three';
import { PLAYER_RADIUS } from './navigation.js';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const HELIO_ENERGY = { x: 112.5, z: -157.5, ceiling: 4.42, entranceX: 112.5, entranceZ: -145.8 };
export const HELIO_NAVIGATION_AREA = { minX: HELIO_ENERGY.x - 3, maxX: HELIO_ENERGY.x + 3,
  minZ: HELIO_ENERGY.z + 10.9, maxZ: HELIO_ENERGY.z + 15.5 };
export const HELIO_NAVIGATION_ROUTES = [[{ x: HELIO_ENERGY.x, z: HELIO_ENERGY.z + 15, height: 0 },
  { x: HELIO_ENERGY.entranceX, z: HELIO_ENERGY.entranceZ, height: 0 }]];

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
const SPHERE = new THREE.SphereGeometry(0.5, 12, 8);

function canvasMaterial(width, height, draw) {
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('HELIO 能源体验中心无法创建显示屏：Canvas 2D 不可用');
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const paint = (mode) => { draw(context, mode); texture.needsUpdate = true; };
  paint(0);
  return { material: new THREE.MeshBasicMaterial({ map: texture }), paint };
}

function entryMaterial() {
  return canvasMaterial(1024, 96, (c) => {
    c.fillStyle = '#153238'; c.fillRect(0, 0, 1024, 96);
    c.fillStyle = '#f5cd81'; c.fillRect(20, 17, 9, 62);
    c.fillStyle = '#eff9ef'; c.font = 'bold 43px sans-serif'; c.fillText('HELIO  /  ENERGY LAB', 48, 65);
    c.fillStyle = '#a4d5cb'; c.font = '19px sans-serif'; c.fillText('SOLAR   ·   STORAGE   ·   CITY GRID', 635, 59);
  }).material;
}

function wallMaterial() {
  return canvasMaterial(1024, 384, (c) => {
    c.fillStyle = '#153238'; c.fillRect(0, 0, 1024, 384);
    c.fillStyle = '#f4d48e'; c.font = 'bold 44px sans-serif'; c.fillText('HOW A CITY SHARES ENERGY', 32, 59);
    c.fillStyle = '#a5d5c9'; c.font = '22px sans-serif'; c.fillText('SOLAR GENERATION  /  BATTERY STORAGE  /  LOCAL GRID', 34, 99);
    const labels = [['01', 'SOLAR'], ['02', 'STORAGE'], ['03', 'GRID']];
    labels.forEach(([number, title], i) => {
      const x = 44 + i * 330;
      c.strokeStyle = i === 0 ? '#f5ce82' : '#83d8d0'; c.lineWidth = 4;
      c.strokeRect(x, 145, 250, 126);
      c.fillStyle = '#e8f7ec'; c.font = 'bold 25px sans-serif'; c.fillText(number + '  /  ' + title, x + 15, 190);
      c.fillStyle = '#a7c9be'; c.font = '17px sans-serif'; c.fillText(['COLLECT', 'STORE', 'DISTRIBUTE'][i], x + 15, 229);
    });
    c.fillStyle = '#c5ddd3'; c.font = 'bold 18px sans-serif'; c.fillText('EXHIBITION MODEL  /  SIMULATED, NOT LIVE DATA', 35, 345);
  }).material;
}

function exhibitMaterial(title, description) {
  return canvasMaterial(768, 128, (c) => {
    c.fillStyle = '#153238'; c.fillRect(0, 0, 768, 128);
    c.fillStyle = '#f5d08a'; c.font = 'bold 43px sans-serif'; c.fillText(title, 18, 52);
    c.fillStyle = '#c5e2d6'; c.font = '23px sans-serif'; c.fillText(description, 20, 94);
  }).material;
}

function consoleMaterial() {
  return canvasMaterial(768, 384, (c, mode) => {
    c.fillStyle = '#102b32'; c.fillRect(0, 0, 768, 384);
    c.fillStyle = '#cbe6dd'; c.font = 'bold 26px sans-serif'; c.fillText('HELIO  /  ENERGY ROUTING', 28, 46);
    c.fillStyle = mode ? '#80d9dc' : '#f3ce83'; c.font = 'bold 44px sans-serif';
    c.fillText(mode ? 'BATTERY  >  GRID' : 'SOLAR  >  GRID', 28, 115);
    c.fillStyle = '#a7c8bf'; c.font = '23px sans-serif'; c.fillText('ILLUSTRATIVE MODEL / NOT LIVE DATA', 30, 154);
    c.strokeStyle = mode ? '#80d9dc' : '#f3ce83'; c.lineWidth = 7;
    c.beginPath(); c.moveTo(78, 255); c.lineTo(330, 255); c.lineTo(390, 205); c.lineTo(625, 205); c.stroke();
    for (const x of [78, 330, 390, 625]) { c.beginPath(); c.arc(x, x < 390 ? 255 : 205, 10, 0, 2 * Math.PI); c.fillStyle = '#ecf8eb'; c.fill(); }
    c.fillStyle = '#d6eae0'; c.font = 'bold 24px sans-serif'; c.fillText('PRESS E  /  CHANGE SOURCE', 30, 346);
  });
}

export function createHelioLobby(materials) {
  const group = new THREE.Group(), colliders = [];
  group.name = 'Helio clean energy exhibition';
  const { dark, frame, stone, lobbyGlass: glass, blueAlt, blueGlass, cool, warm } = materials;
  const panel = new THREE.MeshStandardMaterial({ color: 0x1c4057, metalness: 0.55, roughness: 0.3 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd8ae6b, metalness: 0.55, roughness: 0.34 });
  const box = (material, name, x, y, z, w, h, d) => {
    const mesh = new THREE.Mesh(BOX, material); mesh.name = name; mesh.position.set(x, y, z); mesh.scale.set(w, h, d);
    mesh.receiveShadow = true; group.add(mesh); return mesh;
  };
  const cylinder = (material, name, x, y, z, w, h) => {
    const mesh = new THREE.Mesh(CYLINDER, material); mesh.name = name; mesh.position.set(x, y, z); mesh.scale.set(w, h, w); group.add(mesh); return mesh;
  };
  const solid = (x, z, w, d, height, kind = 'landmark') => colliders.push({ minX: x - w / 2, maxX: x + w / 2,
    minZ: z - d / 2, maxZ: z + d / 2, kind, cameraMaxY: height, flightMaxY: height });

  box(stone, 'Helio floor', 0, -0.04, 0, 20.8, 0.08, 20.8);
  box(blueAlt, 'Helio central pathway', 0, 0.012, 5.5, 3.2, 0.02, 9.2);
  for (const x of [-8, -4, 0, 4, 8]) box(frame, 'Helio floor joint', x, 0.006, 0, 0.015, 0.008, 20.5);
  for (const z of [-8, -4, 0, 4, 8]) box(frame, 'Helio floor joint', 0, 0.008, z, 20.5, 0.008, 0.015);
  box(stone, 'Helio ceiling', 0, 4.585, 0, 20.8, 0.33, 20.8);
  box(dark, 'Helio back wall', 0, 2.2, -10.3, 20.8, 4.4, 0.2); solid(0, -10.3, 20.8, 0.2, 4.42, 'building');
  const wallScreen = new THREE.Mesh(new THREE.PlaneGeometry(15.4, 3.2), wallMaterial());
  wallScreen.name = 'Helio energy diagram'; wallScreen.position.set(0, 2.45, -10.185); group.add(wallScreen);
  for (const side of [-1, 1]) {
    box(glass, 'Helio side glass', side * 10.3, 2.1, 0, 0.08, 3.8, 20.4);
    box(frame, 'Helio side sill', side * 10.3, 0.18, 0, 0.2, 0.36, 20.6); solid(side * 10.3, 0, 0.2, 20.6, 0.36, 'building');
    for (const z of [-10, -7.5, -5, -2.5, 0, 2.5, 5, 7.5, 10]) box(frame, 'Helio side mullion', side * 10.3, 2.1, z, 0.18, 4.2, 0.08);
    box(glass, 'Helio front glazing', side * 6.15, 2.1, 10.3, 8.3, 3.8, 0.08);
    box(frame, 'Helio front sill', side * 6.15, 0.18, 10.3, 8.3, 0.36, 0.2); solid(side * 6.15, 10.3, 8.3, 0.2, 0.36, 'building');
    for (const x of [2, 4.05, 6.1, 8.15, 10.2]) box(frame, 'Helio front mullion', side * x, 2.1, 10.3, 0.08, 4.2, 0.18);
    box(glass, 'Helio open glass door', side * 2.02, 1.7, 10.38, 0.2, 3.1, 0.08);
    box(gold, 'Helio door handle', side * 1.92, 1.12, 10.43, 0.05, 0.48, 0.08);
  }
  box(dark, 'Helio entrance fascia', 0, 4.12, 10.3, 20.8, 0.58, 0.22);
  box(frame, 'Helio canopy', 0, 3.62, 10.8, 7, 0.18, 1.5);
  box(warm, 'Helio canopy light', 0, 3.51, 10.8, 6.5, 0.03, 1.2);
  const entry = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 0.53), entryMaterial());
  entry.name = 'Helio entry sign'; entry.position.set(0, 4.12, 10.425); group.add(entry);

  // Two tactile exhibits leave the centre aisle open from the street to the control desk.
  for (const x of [-5.4, 5.4]) {
    box(dark, 'Helio exhibit plinth', x, 0.5, -1.8, 4.4, 1, 2.8);
    box(frame, 'Helio exhibit worktop', x, 1.03, -1.8, 4.5, 0.08, 2.9);
    box(cool, 'Helio exhibit edge light', x, 0.34, -0.36, 3.9, 0.04, 0.03);
    solid(x, -1.8, 4.5, 2.9, 2.23);
  }
  for (const [x, title, description] of [[-5.4, 'SOLAR ARRAY', 'LIGHT  /  ELECTRICITY'], [5.4, 'BATTERY STORAGE', 'STORE  /  RELEASE']]) {
    const label = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.42), exhibitMaterial(title, description));
    label.name = 'Helio exhibit label'; label.position.set(x, 0.7, -0.38); group.add(label);
  }
  const solar = box(panel, 'Helio solar panel', -5.4, 1.53, -2.05, 3.6, 0.12, 1.7); solar.rotation.x = -0.28;
  for (const x of [-6.7, -5.85, -5, -4.15]) {
    const line = box(gold, 'Helio solar cell separator', x, 1.6, -2.05, 0.025, 0.025, 1.7); line.rotation.x = -0.28;
  }
  for (const z of [-2.6, -2.1, -1.6]) {
    const line = box(gold, 'Helio solar cell crossbar', -5.4, 1.53 + (z + 2.05) * 0.28 + 0.07, z, 3.6, 0.025, 0.025); line.rotation.x = -0.28;
  }
  box(frame, 'Helio solar array stand', -5.4, 1.24, -2.05, 0.15, 0.45, 0.15);
  box(gold, 'Helio solar inverter', -7.2, 1.33, -1, 0.45, 0.52, 0.4);
  for (const x of [4.3, 5.4, 6.5]) {
    cylinder(blueGlass, 'Helio battery cell', x, 1.55, -1.8, 0.63, 0.95);
    cylinder(frame, 'Helio battery top', x, 2.04, -1.8, 0.7, 0.08);
    cylinder(gold, 'Helio battery terminal', x, 2.11, -1.8, 0.18, 0.09);
    box(cool, 'Helio battery status', x, 1.38, -1.46, 0.4, 0.035, 0.025);
  }
  box(gold, 'Helio battery busbar', 5.4, 2.18, -1.8, 2.4, 0.08, 0.1);
  box(dark, 'Helio control cabinet', 0, 0.55, -6.2, 2.5, 1.1, 1.3);
  box(frame, 'Helio control worktop', 0, 1.12, -6.2, 2.65, 0.08, 1.45);
  box(frame, 'Helio screen stand', 0, 1.37, -6.70, 0.12, 0.5, 0.16);
  box(dark, 'Helio screen casing', 0, 1.7, -6.58, 1.75, 0.84, 0.12);
  for (const x of [-0.55, 0, 0.55]) box(gold, 'Helio control key', x, 1.18, -5.87, 0.28, 0.045, 0.2);
  solid(0, -6.2, 2.65, 1.45, 2.15);
  for (const x of [-8, 8]) {
    box(frame, 'Helio gallery bench support', x, 0.28, 5.8, 2.7, 0.56, 0.7);
    box(stone, 'Helio gallery bench seat', x, 0.6, 5.8, 2.8, 0.12, 0.8);
    solid(x, 5.8, 2.8, 0.8, 0.7);
  }
  for (const x of [-7, 0, 7]) for (const z of [-6, 0, 6]) box(warm, 'Helio ceiling light', x, 4.4, z, 1.8, 0.04, 0.14);
  const light = new THREE.PointLight(0xd9f4e7, 48, 26, 2); light.position.set(0, 3.7, 0); light.name = 'Helio gallery light'; group.add(light);
  return { group, colliders };
}

export function helioLayeredArea(x, z) {
  return Math.abs(x) <= 10.4 + PLAYER_RADIUS && Math.abs(z) <= 10.4 + PLAYER_RADIUS ||
    Math.abs(x) <= 3.5 + PLAYER_RADIUS && z >= 10.05 - PLAYER_RADIUS && z <= 11.55 + PLAYER_RADIUS;
}

export function helioWalkSurface(x, z, feet) {
  const roof = Math.abs(x) <= 10.4 + PLAYER_RADIUS && Math.abs(z) <= 10.4 + PLAYER_RADIUS && feet + 0.2 >= HELIO_ENERGY.ceiling;
  const canopy = Math.abs(x) <= 3.5 + PLAYER_RADIUS && z >= 10.05 - PLAYER_RADIUS && z <= 11.55 + PLAYER_RADIUS && feet + 0.2 >= 3.5;
  return roof || canopy ? null : 0;
}

export function nearHelioConsole(position) {
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.8 &&
    Math.hypot(position.x - HELIO_ENERGY.x, position.z - (HELIO_ENERGY.z - 5.45)) < 1.5;
}

export function createHelioActivity() {
  const group = new THREE.Group(); group.name = 'Helio interactive energy demonstration';
  group.position.set(HELIO_ENERGY.x, 0, HELIO_ENERGY.z);
  const screen = consoleMaterial();
  const display = new THREE.Mesh(new THREE.PlaneGeometry(1.58, 0.7), screen.material);
  display.name = 'Helio interactive display'; display.position.set(0, 1.7, -6.505); group.add(display);
  const glow = new THREE.MeshBasicMaterial({ color: 0xffd58c });
  const pulses = [];
  for (let i = 0; i < 3; i += 1) {
    const pulse = new THREE.Mesh(SPHERE, glow); pulse.name = 'Helio energy pulse'; pulse.scale.setScalar(0.15); group.add(pulse); pulses.push(pulse);
  }
  let mode = 0, elapsed = 0;
  group.visible = false;
  return { group,
    hint(position) { return nearHelioConsole(position) ? '能源调度演示 · 按 E 或点击互动切换电源（模拟）' : ''; },
    advance() { mode = (mode + 1) % 2; screen.paint(mode); glow.color.setHex(mode ? 0x83e6e6 : 0xffd58c);
      return { message: mode ? 'HELIO 模拟：储能电池向城市电网供电' : 'HELIO 模拟：太阳能向城市电网供电' }; },
    update(delta, visible) {
      group.visible = visible;
      if (!visible) return;
      elapsed += delta;
      for (let i = 0; i < pulses.length; i += 1) {
        const t = (elapsed * 0.22 + i / pulses.length) % 1;
        pulses[i].position.set((mode ? 5.8 : -5.8) * (1 - t), 0.72, -10.08);
      }
    } };
}
