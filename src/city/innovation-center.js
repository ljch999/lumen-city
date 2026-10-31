import * as THREE from 'three';
import { PLAYER_RADIUS } from './navigation.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
const M = {
  paving: new THREE.MeshStandardMaterial({ color: 0xa9b9b5, roughness: 0.94 }),
  stone: new THREE.MeshStandardMaterial({ color: 0xd4dcd4, roughness: 0.82 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x344f58, metalness: 0.55, roughness: 0.48 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xa9c5c0, metalness: 0.62, roughness: 0.36 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x3d6672, metalness: 0.5, roughness: 0.3 }),
  window: new THREE.MeshStandardMaterial({ color: 0x709da2, metalness: 0.35, roughness: 0.35 }),
  lit: new THREE.MeshStandardMaterial({ color: 0x9dbfb8, emissive: 0x77beb4, emissiveIntensity: 0, metalness: 0.25, roughness: 0.42 }),
  clear: new THREE.MeshStandardMaterial({ color: 0xa2d1c9, transparent: true, opacity: 0.25, depthWrite: false, roughness: 0.2, side: THREE.DoubleSide }),
  glow: new THREE.MeshStandardMaterial({ color: 0x8bddd0, emissive: 0x49d4c7, emissiveIntensity: 0.18, roughness: 0.4 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x927764, roughness: 0.82 }),
  foliage: new THREE.MeshStandardMaterial({ color: 0x65836b, roughness: 1 }),
  screen: new THREE.MeshStandardMaterial({ color: 0x396777, emissive: 0x174b53, emissiveIntensity: 0.35, roughness: 0.42 }),
  liquid: new THREE.MeshStandardMaterial({ color: 0x75c7c6, metalness: 0.2, roughness: 0.26 }),
  amber: new THREE.MeshStandardMaterial({ color: 0xe4b97a, emissive: 0xd18a40, emissiveIntensity: 0.18, roughness: 0.52 }),
};

export function setInnovationLighting(night) {
  M.lit.emissiveIntensity = night * 0.38;
  M.glow.emissiveIntensity = 0.18 + night * 1.1;
}

function builder(group) {
  const batches = new Map(), colliders = [], object = new THREE.Object3D();
  function part(geometry, material, x, y, z, w, h, d, rotation = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry);
    if (!materials.has(material)) materials.set(material, []);
    object.position.set(x, y, z);
    object.rotation.set(0, 0, rotation);
    object.scale.set(w, h, d);
    object.updateMatrix();
    materials.get(material).push(object.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d, rotation = 0) => part(BOX, material, x, y, z, w, h, d, rotation);
  const cylinder = (material, x, y, z, diameter, height) => part(CYLINDER, material, x, y, z, diameter, height, diameter);
  const solid = (x, z, w, d, top) => colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
    kind: 'building', cameraMaxY: top, flightMaxY: top });
  function finish() {
    for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
      const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
      matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = !material.transparent;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return colliders;
  }
  return { box, cylinder, solid, finish };
}

function sign() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('创新中心标识无法创建：Canvas 2D 不可用');
  ctx.fillStyle = '#24444d';
  ctx.fillRect(0, 0, 1024, 128);
  ctx.fillStyle = '#77ddcf';
  ctx.fillRect(24, 25, 8, 78);
  ctx.fillStyle = '#edf7ee';
  ctx.font = 'bold 61px sans-serif';
  ctx.fillText('NEXUS INNOVATION', 60, 85);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: texture });
}

function informationScreen() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('创新中心信息屏无法创建：Canvas 2D 不可用');
  ctx.fillStyle = '#193b49';
  ctx.fillRect(0, 0, 1024, 384);
  ctx.fillStyle = '#79ded0';
  ctx.fillRect(35, 30, 7, 48);
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('NEXUS / CITY LAB', 58, 64);
  ctx.fillStyle = '#bddbd3';
  ctx.font = '20px sans-serif';
  ctx.fillText('PUBLIC INNOVATION HUB', 58, 97);
  ctx.fillText('ENERGY', 59, 158);
  ctx.fillText('MOBILITY', 59, 225);
  ctx.fillText('OPEN RESEARCH', 59, 292);
  for (const [y, width] of [[170, 275], [237, 200], [304, 320]]) {
    ctx.fillStyle = '#345e68';
    ctx.fillRect(59, y, 330, 9);
    ctx.fillStyle = '#76ddcf';
    ctx.fillRect(59, y, width, 9);
  }
  ctx.strokeStyle = '#70d5c8';
  ctx.lineWidth = 3;
  for (const radius of [74, 115]) {
    ctx.beginPath();
    ctx.arc(690, 210, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#d8f1e6';
  ctx.font = 'bold 42px sans-serif';
  ctx.fillText('LUMEN', 616, 204);
  ctx.font = '19px sans-serif';
  ctx.fillText('IDEAS FOR THE CITY', 595, 239);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: texture });
}

function exhibitLabel(title, subtitle) {
  const canvas = document.createElement('canvas');
  canvas.width = 768; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('创新中心展品标识无法创建：Canvas 2D 不可用');
  ctx.fillStyle = '#1b3b43'; ctx.fillRect(0, 0, 768, 256);
  ctx.fillStyle = '#78dccf'; ctx.fillRect(26, 26, 10, 204);
  ctx.fillStyle = '#e9f5ed'; ctx.font = 'bold 53px sans-serif'; ctx.fillText(title, 58, 105);
  ctx.fillStyle = '#a5d8ce'; ctx.font = '27px sans-serif'; ctx.fillText(subtitle, 60, 163);
  ctx.fillStyle = '#5ca69f'; ctx.fillRect(60, 200, 638, 4);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.2, roughness: 0.65 });
}

function lobby(b) {
  b.box(M.paving, 0, 0.025, 0, 23, 0.05, 23);
  b.box(M.stone, 0, 0.055, -0.7, 20.8, 0.06, 18.8);
  for (const x of [-8, -4, 0, 4, 8]) b.box(M.metal, x, 0.088, -0.7, 0.025, 0.012, 18.4);
  for (const z of [-8, -4, 0, 4, 8]) b.box(M.metal, 0, 0.089, z, 20.4, 0.012, 0.025);
  for (const x of [-1.8, 1.8]) b.box(M.glow, x, 0.096, 5.2, 0.035, 0.012, 6.8);
  for (const side of [-1, 1]) {
    b.box(M.clear, side * 10.3, 3.05, -0.7, 0.12, 5.8, 18.8);
    b.box(M.frame, side * 10.3, 3.05, -0.7, 0.22, 6, 0.22);
    b.solid(side * 10.3, -0.7, 0.24, 19, 6.1);
    const x = side * 6.45;
    b.box(M.clear, x, 3, 8.8, 7.7, 5.8, 0.1);
    b.box(M.frame, x, 0.23, 8.8, 7.7, 0.35, 0.22);
    b.box(M.frame, x, 5.9, 8.8, 7.7, 0.24, 0.22);
    for (const dx of [-3.8, 0, 3.8]) b.box(M.metal, x + dx, 3, 8.84, 0.10, 5.8, 0.13);
    b.solid(x, 8.8, 7.7, 0.2, 6.0);
    b.box(M.metal, side * 2.6, 2.6, 8.88, 0.12, 5.2, 0.2);
    b.box(M.clear, side * 2.8, 1.7, 8.88, 0.36, 3.2, 0.06);
    b.box(M.metal, side * 2.62, 1.65, 8.94, 0.05, 3.2, 0.07);
    b.box(M.frame, side * 4.5, 2.1, 10.5, 0.18, 4.1, 0.18);
    b.solid(side * 4.5, 10.5, 0.25, 0.25, 4.15);
    b.box(M.stone, side * 8.9, 0.34, 10.35, 2.1, 0.65, 1.0);
    b.box(M.foliage, side * 8.9, 0.78, 10.35, 1.9, 0.45, 0.8);
    b.solid(side * 8.9, 10.35, 2.1, 1.0, 1.0);
  }
  b.box(M.stone, 0, 3.05, -10.1, 20.8, 6, 0.2);
  b.solid(0, -10.1, 20.8, 0.2, 6.1);
  b.box(M.frame, 0, 6.1, -0.7, 21.3, 0.28, 19.4);
  b.box(M.metal, 0, 4.35, 9.95, 9.4, 0.16, 2.7);
  b.box(M.glow, 0, 4.25, 10.0, 8.8, 0.05, 0.08);
  for (const z of [-7, -2, 3]) b.box(M.glow, 0, 5.91, z, 12.5, 0.06, 0.24);

  b.box(M.wood, -6.3, 0.78, -3.8, 4.5, 1.45, 1.6);
  b.box(M.stone, -6.3, 1.54, -3.8, 4.7, 0.12, 1.8);
  b.box(M.frame, -6.4, 1.65, -3.8, 1.0, 0.08, 0.65);
  b.box(M.glow, -6.4, 1.70, -3.8, 0.86, 0.025, 0.52);
  b.box(M.glow, -6.3, 1.08, -2.93, 2.7, 0.07, 0.04);
  b.solid(-6.3, -3.8, 4.7, 1.8, 1.72);
  for (const z of [2, 4]) {
    b.box(M.wood, 6.5, 0.55, z, 4.2, 0.18, 1.1);
    b.box(M.frame, 6.5, 0.29, z, 3.8, 0.5, 0.8);
    b.solid(6.5, z, 4.2, 1.1, 0.7);
  }
  b.cylinder(M.frame, 5.8, 0.45, -5.5, 2.2, 0.8);
  b.cylinder(M.glow, 5.8, 1.25, -5.5, 1.3, 0.9);
  b.solid(5.8, -5.5, 2.2, 2.2, 2.9);
  b.box(M.frame, -0.8, 2.7, -9.93, 7.0, 3.0, 0.12);
  b.box(M.glow, -0.8, 2.7, -9.84, 6.5, 2.5, 0.08);
  for (const x of [-3.2, -1.6, 0, 1.6]) b.box(M.frame, x, 2.7, -9.76, 0.08, 2.3, 0.08);
  for (const side of [-1, 1]) {
    b.cylinder(M.stone, side * 9.1, 0.55, -8.2, 1.5, 1.0);
    b.cylinder(M.foliage, side * 9.1, 1.4, -8.2, 1.15, 1.0);
    b.solid(side * 9.1, -8.2, 1.5, 1.5, 1.9);
  }
}

function scienceExhibits(b, group) {
  // Water-monitoring bench with sample columns and a compact analysis display.
  b.box(M.frame, -6.3, 0.54, 1.8, 4.5, 1.08, 1.7);
  b.box(M.wood, -6.3, 1.12, 1.8, 4.7, 0.12, 1.9);
  b.box(M.metal, -6.3, 0.22, 2.68, 4.2, 0.06, 0.04);
  for (const x of [-8, -4.6]) b.box(M.metal, x, 2.18, 0.9, 0.08, 2.1, 0.08);
  b.box(M.frame, -6.3, 3.35, 0.9, 3.95, 1.4, 0.12);
  b.solid(-6.3, 0.9, 3.95, 0.12, 4.05);
  for (const x of [-7.6, -7.0, -6.4]) {
    b.cylinder(M.frame, x, 1.21, 1.65, 0.42, 0.10);
    b.cylinder(M.liquid, x, 1.48, 1.65, 0.30, 0.44);
    b.cylinder(M.clear, x, 1.57, 1.65, 0.38, 0.64);
    b.cylinder(M.metal, x, 1.91, 1.65, 0.4, 0.06);
  }
  b.box(M.frame, -5.3, 1.51, 1.55, 1.1, 0.68, 0.12);
  b.box(M.screen, -5.3, 1.52, 1.63, 0.96, 0.53, 0.03);
  for (const [x, h] of [[-5.62, 0.2], [-5.4, 0.31], [-5.18, 0.15], [-4.96, 0.38]])
    b.box(M.glow, x, 1.28 + h / 2, 1.65, 0.09, h, 0.02);
  b.solid(-6.3, 1.8, 4.7, 1.9, 1.97);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 1.28), exhibitLabel('WATER LAB', 'SENSORS  /  DEMONSTRATION'));
  water.name = 'water lab exhibit label'; water.position.set(-6.3, 3.35, 0.97); group.add(water);

  // Distributed-energy model, kept inside the existing round exhibit footprint.
  b.cylinder(M.metal, 5.8, 1.74, -5.5, 2.05, 0.08);
  for (const x of [5.04, 5.46]) b.cylinder(M.frame, x, 1.84, -5.25, 0.045, 0.18);
  const panel = new THREE.Group(); panel.position.set(5.25, 1.97, -5.25); panel.rotation.x = 0.45; group.add(panel);
  function panelPart(material, x, z, width, depth, y, height) {
    const mesh = new THREE.Mesh(BOX, material);
    mesh.position.set(x, y, z); mesh.scale.set(width, height, depth); panel.add(mesh);
  }
  panelPart(M.screen, 0, 0, 0.68, 0.7, 0, 0.07);
  for (const x of [-0.21, 0, 0.21]) panelPart(M.metal, x, 0, 0.02, 0.66, 0.042, 0.012);
  for (const z of [-0.22, 0, 0.22]) panelPart(M.metal, 0, z, 0.64, 0.02, 0.042, 0.012);
  b.box(M.frame, 6.37, 1.93, -5.65, 0.47, 0.43, 0.52);
  b.box(M.screen, 6.37, 1.96, -5.37, 0.35, 0.24, 0.02);
  b.box(M.amber, 6.37, 1.76, -5.36, 0.27, 0.035, 0.02);
  b.cylinder(M.metal, 5.8, 2.02, -5.78, 0.12, 0.58);
  b.box(M.glow, 5.8, 2.35, -5.78, 0.48, 0.08, 0.12);
  const energy = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.15), exhibitLabel('CITY ENERGY', 'SOLAR  /  STORAGE'));
  energy.name = 'city energy exhibit label'; energy.position.set(6.3, 3.0, -9.88); group.add(energy);
}

function tower(b) {
  const tiers = [
    { x: -0.6, z: -1.4, w: 18.4, d: 15.6, low: 6.3, high: 30.3 },
    { x: 0.7, z: -1.9, w: 15.4, d: 13.8, low: 30.3, high: 51.3 },
    { x: 1.8, z: -2.4, w: 12.2, d: 11.0, low: 51.3, high: 69.3 },
  ];
  for (const [level, tier] of tiers.entries()) {
    const { x, z, w, d, low, high } = tier, height = high - low;
    b.box(M.glass, x, (low + high) / 2, z, w, height, d);
    b.box(M.frame, x, high, z, w + 0.3, 0.3, d + 0.3);
    for (const side of [-1, 1]) {
      for (let y = low + 2.0; y < high - 1; y += 3.2) {
        for (let dx = -w / 2 + 1.3; dx < w / 2 - 0.5; dx += 2.8) {
          const material = (Math.round(dx * 10 + y * 3 + level) % 5 === 0) ? M.lit : M.window;
          b.box(material, x + dx, y, z + side * (d / 2 + 0.04), 2.25, 2.6, 0.08);
        }
        for (let dz = -d / 2 + 1.3; dz < d / 2 - 0.5; dz += 2.8) b.box(M.window, x + side * (w / 2 + 0.04), y, z + dz, 0.08, 2.6, 2.25);
      }
      b.box(M.metal, x + side * (w / 2 - 0.2), (low + high) / 2, z + d / 2 + 0.1, 0.25, height, 0.18);
      b.box(M.glow, x + side * (w / 2 + 0.14), (low + high) / 2, z + d / 2 - 1.1, 0.08, height * 0.9, 0.18);
    }
    b.box(M.glow, x, (low + high) / 2, z + d / 2 + 0.16, 0.22, height * 0.76, 0.16, 0.46);
    for (const side of [-1, 1]) b.box(M.foliage, x + side * (w / 2 - 0.9), high + 0.3, z + d / 2 - 0.75, 1.3, 0.45, 1.1);
  }
  b.box(M.frame, 1.8, 69.6, -2.4, 12.6, 0.4, 11.4);
  for (const x of [-1.5, 5.1]) b.box(M.metal, x, 73.4, -2.4, 0.25, 7.2, 0.25);
  b.box(M.glow, 1.8, 77.0, -2.4, 7.0, 0.18, 0.2);
}

export function innovationLayeredArea(x, z) {
  const roof = Math.abs(x) <= 10.65 + PLAYER_RADIUS && z >= -10.4 - PLAYER_RADIUS && z <= 9 + PLAYER_RADIUS;
  const canopy = Math.abs(x) <= 4.7 + PLAYER_RADIUS && z >= 8.6 - PLAYER_RADIUS && z <= 11.3 + PLAYER_RADIUS;
  return roof || canopy;
}

export function innovationWalkSurface(x, z, feet) {
  const roof = Math.abs(x) <= 10.65 + PLAYER_RADIUS && z >= -10.4 - PLAYER_RADIUS && z <= 9 + PLAYER_RADIUS && feet + 0.2 >= 6.24;
  const canopy = Math.abs(x) <= 4.7 + PLAYER_RADIUS && z >= 8.6 - PLAYER_RADIUS && z <= 11.3 + PLAYER_RADIUS && feet + 0.2 >= 4.43;
  return roof || canopy ? null : 0;
}

export function createInnovationCenter() {
  const group = new THREE.Group();
  group.name = 'Nexus Innovation Center';
  const b = builder(group);
  lobby(b);
  scienceExhibits(b, group);
  tower(b);
  const label = new THREE.Mesh(new THREE.PlaneGeometry(8.7, 1.1), sign());
  label.position.set(0, 5.4, 8.95);
  group.add(label);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 2.5), informationScreen());
  screen.position.set(-0.8, 2.7, -9.71);
  group.add(screen);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.16, 8, 36), M.glow);
  halo.position.set(1.8, 73.4, -2.25);
  group.add(halo);
  const crossHalo = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.12, 8, 36), M.metal);
  crossHalo.position.copy(halo.position);
  crossHalo.rotation.y = Math.PI / 3;
  group.add(crossHalo);
  const exhibit = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.08, 8, 28), M.glow);
  exhibit.position.set(5.8, 2.1, -5.5);
  exhibit.rotation.set(0.55, 0.3, 0);
  group.add(exhibit);
  const light = new THREE.PointLight(0xc5fff0, 50, 20, 2);
  light.name = 'innovation center interior light';
  light.position.set(0, 4.8, -2);
  group.add(light);
  const layer = (x, z, w, d, minY, maxY) => ({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
    minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind: 'building' });
  return { group, colliders: b.finish(), width: 23, depth: 23, height: 77.2,
    layerColliders: [layer(0, -0.7, 21.3, 19.4, 5.96, 6.24), layer(0, 9.95, 9.4, 2.7, 4.27, 4.43), layer(0, 8.95, 8.7, 0.1, 4.85, 5.95),
      layer(-0.6, -1.4, 18.4, 15.6, 6.3, 30.3), layer(0.7, -1.9, 15.4, 13.8, 30.3, 51.3),
      layer(1.8, -2.4, 12.2, 11.0, 51.3, 69.3), layer(-0.6, -1.4, 18.7, 15.9, 30.15, 30.45),
      layer(0.7, -1.9, 15.7, 14.1, 51.15, 51.45), layer(1.8, -2.4, 12.6, 11.4, 69.4, 69.8)],
    shelters: [{ x: 0, y: 6.1, z: -0.7, w: 21.3, h: 0.28, d: 19.4 }, { x: 0, y: 4.35, z: 9.95, w: 9.4, h: 0.16, d: 2.7 },
      { x: -0.6, y: 30.3, z: -1.4, w: 18.7, h: 0.3, d: 15.9 }, { x: 0.7, y: 51.3, z: -1.9, w: 15.7, h: 0.3, d: 14.1 },
      { x: 1.8, y: 69.6, z: -2.4, w: 12.6, h: 0.4, d: 11.4 }],
    entrances: [{ axis: 'z', side: 1, offset: 8.8, width: 5.0 }],
    routes: [],
  };
}
