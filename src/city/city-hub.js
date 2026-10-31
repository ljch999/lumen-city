import * as THREE from 'three';
import { PLAYER_RADIUS } from './navigation.js';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const CITY_HUB = { x: 67.5, z: 67.5, ceiling: 4.42 };
export const HUB_GUIDES = [
  { x: -5, z: -0.6, label: '城市地标', destination: 'LUMEN TOWER·入口', title: 'CITY LANDMARKS', detail: 'LUMEN TOWER', color: '#80e6d7' },
  { x: 0, z: -0.6, label: '文化空间', destination: '霓光图书馆·入口', title: 'ARTS & CULTURE', detail: 'LUMEN LIBRARY', color: '#edbb79' },
  { x: 5, z: -0.6, label: '海岸探索', destination: '海屿生态湾·研究中心入口', title: 'COAST & NATURE', detail: 'ECOLOGY BAY', color: '#8fc7ed' },
];
const BOX = new THREE.BoxGeometry(1, 1, 1);
const POT = new THREE.CylinderGeometry(0.38, 0.3, 0.64, 12);
const LEAF = new THREE.SphereGeometry(1, 10, 7);

export function cityHubArea(x, z) {
  return Math.abs(x) <= 10.85 + PLAYER_RADIUS && Math.abs(z) <= 10.85 + PLAYER_RADIUS;
}

export function cityHubSurface(x, z, feet) {
  const roof = Math.abs(x) <= 10.6 + PLAYER_RADIUS && Math.abs(z) <= 9.8 + PLAYER_RADIUS && feet + 0.2 >= CITY_HUB.ceiling;
  const canopy = Math.abs(x) <= 2.9 + PLAYER_RADIUS && z >= 9.65 - PLAYER_RADIUS && z <= 10.85 + PLAYER_RADIUS && feet + 0.2 >= 3.58;
  return roof || canopy ? null : 0;
}

export function cityHubGuideAt(position) {
  if (Math.abs(position.y - PLAYER_EYE_HEIGHT) >= 0.8) return null;
  const x = CITY_HUB.x - position.x, z = CITY_HUB.z - position.z;
  return HUB_GUIDES.find((guide) => Math.hypot(x - guide.x, z - guide.z) < 1.65) || null;
}

function displayMaterial(title, subtitle, accent) {
  const canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('THE HUB 无法创建城市导览：Canvas 2D 不可用');
  ctx.fillStyle = '#18363d'; ctx.fillRect(0, 0, 768, 512);
  ctx.fillStyle = accent; ctx.fillRect(35, 34, 8, 435);
  ctx.fillStyle = '#eef8f3'; ctx.font = 'bold 43px sans-serif'; ctx.fillText(title, 70, 90);
  ctx.fillStyle = '#a9d4cf'; ctx.font = '25px sans-serif'; ctx.fillText(subtitle, 72, 132);
  ctx.strokeStyle = '#47848a'; ctx.lineWidth = 2;
  for (let x = 100; x <= 630; x += 85) { ctx.beginPath(); ctx.moveTo(x, 190); ctx.lineTo(x, 390); ctx.stroke(); }
  for (let y = 190; y <= 390; y += 50) { ctx.beginPath(); ctx.moveTo(100, y); ctx.lineTo(630, y); ctx.stroke(); }
  ctx.strokeStyle = accent; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(120, 348); ctx.lineTo(215, 348); ctx.lineTo(215, 268); ctx.lineTo(385, 268); ctx.lineTo(385, 215); ctx.lineTo(575, 215); ctx.stroke();
  for (const [x, y] of [[120, 348], [215, 268], [385, 215], [575, 215]]) { ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.stroke(); }
  ctx.fillStyle = '#d7f5eb'; ctx.font = '24px sans-serif'; ctx.fillText('EXPLORE LUMEN CITY', 72, 454);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.25, roughness: 0.58 });
}

export function createCityHub(shared) {
  const group = new THREE.Group(), colliders = [];
  group.name = 'THE HUB city information center';
  const { dark, frame, stone, lobbyGlass: glass, lobbyWall: wall, lobbyWood: wood, cool, warm, blueAlt, foliageLight } = shared;
  const teal = new THREE.MeshStandardMaterial({ color: 0x22716d, roughness: 0.55, metalness: 0.2 });
  const pale = new THREE.MeshStandardMaterial({ color: 0xe4e8df, roughness: 0.8 });
  function box(material, name, x, y, z, width, height, depth) {
    const mesh = new THREE.Mesh(BOX, material); mesh.name = name;
    mesh.position.set(x, y, z); mesh.scale.set(width, height, depth); mesh.receiveShadow = true; group.add(mesh);
    return mesh;
  }
  function solid(x, z, width, depth, top = CITY_HUB.ceiling, kind = 'building') {
    colliders.push({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2, kind, cameraMaxY: top });
  }
  function screen(name, x, y, z, width, height, title, subtitle, accent) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), displayMaterial(title, subtitle, accent));
    mesh.name = name; mesh.position.set(x, y, z); group.add(mesh);
  }

  box(pale, 'city hub floor', 0, -0.04, 0, 21, 0.08, 19.4);
  box(wall, 'city hub ceiling', 0, 4.56, 0, 21.2, 0.28, 19.6);
  for (const x of [-9, -6, -3, 0, 3, 6, 9]) box(frame, 'hub floor seam', x, 0.004, 0, 0.018, 0.008, 19.2);
  for (const z of [-8, -4, 0, 4, 8]) box(frame, 'hub floor seam', 0, 0.005, z, 20.8, 0.008, 0.018);
  box(teal, 'hub entry inlay', 0, 0.012, 5.5, 3.5, 0.015, 8.1);
  for (const x of [-1.5, 1.5]) box(cool, 'hub entrance guidance line', x, 0.023, 5.5, 0.035, 0.014, 7.5);
  box(dark, 'hub rear wall', 0, 2.2, -9.66, 21, 4.4, 0.16); solid(0, -9.66, 21, 0.16);
  for (const side of [-1, 1]) {
    box(glass, 'hub side glazing', side * 10.48, 2.08, 0, 0.07, 3.8, 19.3);
    box(frame, 'hub side sill', side * 10.5, 0.17, 0, 0.18, 0.34, 19.4); solid(side * 10.5, 0, 0.18, 19.4);
    for (const z of [-9.5, -6.3, -3.15, 0, 3.15, 6.3, 9.5]) box(frame, 'hub side glazing frame', side * 10.52, 2.12, z, 0.15, 4.1, 0.08);
    box(glass, 'hub entrance glazing', side * 6.3, 2.08, 9.68, 8.3, 3.8, 0.07);
    box(frame, 'hub entrance sill', side * 6.3, 0.17, 9.7, 8.3, 0.34, 0.18); solid(side * 6.3, 9.7, 8.3, 0.18);
    for (const dx of [-4.1, -2.05, 0, 2.05, 4.1]) box(frame, 'hub entrance glazing frame', side * 6.3 + dx, 2.08, 9.71, 0.09, 4.05, 0.15);
    box(glass, 'open hub door', side * 2.2, 1.68, 9.77, 0.25, 3.05, 0.07);
    box(frame, 'hub door edge', side * 2.07, 1.68, 9.81, 0.06, 3.05, 0.08);
    box(cool, 'hub door handle', side * 1.99, 1.18, 9.85, 0.06, 0.5, 0.07);
  }
  box(dark, 'hub front fascia', 0, 4.15, 9.72, 21, 0.55, 0.22);
  box(frame, 'hub entrance canopy', 0, 3.7, 10.22, 5.8, 0.2, 1.05);
  box(warm, 'hub canopy lighting', 0, 3.59, 10.22, 5.45, 0.04, 0.88);
  for (const x of [-6.6, -5.7, -4.8, -3.9, -3, -2.1]) box(wood, 'hub wall timber slat', x, 2.17, -9.52, 0.42, 3.5, 0.08);
  box(teal, 'hub welcome counter', -5.8, 0.57, -6.55, 5.0, 1.14, 1.25);
  box(pale, 'hub welcome counter top', -5.8, 1.16, -6.55, 5.2, 0.07, 1.4);
  box(cool, 'hub counter accent', -5.8, 0.28, -5.91, 4.2, 0.045, 0.025);
  box(dark, 'hub counter monitor', -6.1, 1.43, -6.68, 0.8, 0.48, 0.09);
  box(cool, 'hub counter monitor display', -6.1, 1.43, -6.62, 0.68, 0.35, 0.025);
  box(pale, 'hub visitor brochure', -4.4, 1.22, -6.35, 0.48, 0.06, 0.34);
  solid(-5.8, -6.55, 5.2, 1.4, 1.5, 'landmark');
  box(dark, 'hub wall information frame', 2.9, 2.35, -9.53, 9.8, 3.2, 0.12);
  screen('hub city information wall', 2.9, 2.35, -9.45, 9.4, 2.85, 'THE HUB  /  CITY INFORMATION', 'PLACES  ·  CULTURE  ·  COAST', '#87dfd3');
  for (const guide of HUB_GUIDES) {
    const x = guide.x, z = guide.z;
    box(dark, 'hub guide kiosk base', x, 0.1, z, 1.9, 0.2, 1.25);
    box(frame, 'hub guide kiosk support', x, 0.65, z, 0.48, 1.0, 0.45);
    box(dark, 'hub guide kiosk housing', x, 1.45, z, 2.0, 1.3, 0.34);
    box(cool, 'hub guide kiosk indicator', x, 0.75, z + 0.24, 0.27, 0.05, 0.04);
    screen(`hub guide ${guide.label}`, x, 1.45, z + 0.18, 1.8, 1.12, guide.title, guide.detail, guide.color);
    box(teal, 'hub guide floor mark', x, 0.018, z + 1.4, 1.55, 0.016, 0.55);
    for (const dx of [-0.5, 0, 0.5]) box(cool, 'hub guide floor arrow', x + dx, 0.028, z + 1.4, 0.12, 0.015, 0.22);
    solid(x, z, 2.0, 1.25, 2.1, 'landmark');
  }
  for (const z of [2.8, 5.6]) {
    box(dark, 'hub lounge bench frame', 7.3, 0.3, z, 3.8, 0.4, 1.18);
    box(blueAlt, 'hub lounge bench cushion', 7.3, 0.56, z, 3.7, 0.16, 1.1);
    box(blueAlt, 'hub lounge bench back', 7.3, 0.96, z - 0.48, 3.7, 0.68, 0.16);
    for (const dx of [-1.5, 1.5]) box(frame, 'hub bench foot', 7.3 + dx, 0.13, z, 0.12, 0.26, 1.0);
    solid(7.3, z, 3.8, 1.2, 1.3, 'landmark');
  }
  for (const [x, z] of [[-8.8, 7.1], [8.9, 7.7], [-8.8, -7.9], [8.7, -7.8]]) {
    const pot = new THREE.Mesh(POT, frame); pot.name = 'hub planter'; pot.position.set(x, 0.32, z); group.add(pot);
    box(wood, 'hub plant stem', x, 0.95, z, 0.08, 0.75, 0.08);
    for (const [dx, y, dz] of [[-0.2, 1.35, 0], [0.2, 1.45, 0], [0, 1.62, -0.1]]) {
      const leaf = new THREE.Mesh(LEAF, foliageLight); leaf.name = 'hub plant foliage'; leaf.position.set(x + dx, y, z + dz); leaf.scale.set(0.34, 0.32, 0.34); group.add(leaf);
    }
    solid(x, z, 0.8, 0.8, 1.9, 'landmark');
  }
  for (const x of [-6.5, 0, 6.5]) for (const z of [-6, 0, 6]) {
    box(frame, 'hub ceiling track', x, 4.36, z, 2.2, 0.09, 0.24);
    box(warm, 'hub ceiling light', x, 4.3, z, 1.9, 0.04, 0.14);
  }
  const light = new THREE.PointLight(0xe2f8ef, 48, 26, 2); light.name = 'hub interior light';
  light.position.set(0, 3.6, 0); light.visible = false; group.add(light);
  const approach = [{ x: -8.5, z: 14 }, { x: 0, z: 14 }, { x: 0, z: 9.6 }, { x: 0, z: 5.2 }];
  const visitPaths = [
    [...approach, { x: 0, z: 1.35 }],
    [...approach, { x: -5, z: 3 }, { x: -5, z: 1.35 }],
  ];
  return {
    group, colliders, visitPaths,
    update(position, night) {
      light.visible = position.y < 10 && Math.hypot(position.x, position.z) < 35;
      light.intensity = 48 + night * 15;
    },
  };
}
