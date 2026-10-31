import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const COASTAL_REFILL = { x: 445.5, z: 232.5, approachX: 444.1 };

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
const M = {
  frame: new THREE.MeshStandardMaterial({ color: 0x355451, roughness: 0.48, metalness: 0.48 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x223a3b, roughness: 0.58, metalness: 0.25 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xaebdb2, roughness: 0.36, metalness: 0.72 }),
  wood: new THREE.MeshStandardMaterial({ color: 0xa47753, roughness: 0.81 }),
  teal: new THREE.MeshStandardMaterial({ color: 0x4c8c81, roughness: 0.65, metalness: 0.15 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xcba96c, roughness: 0.7 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xbce7dc, roughness: 0.22, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false }),
  water: new THREE.MeshStandardMaterial({ color: 0x61c9cc, roughness: 0.28, transparent: true, opacity: 0.82, depthWrite: false }),
  solar: new THREE.MeshStandardMaterial({ color: 0x284e5d, roughness: 0.35, metalness: 0.4 }),
};

function box(parent, material, x, y, z, width, height, depth) {
  const mesh = new THREE.Mesh(BOX, material);
  mesh.position.set(x, y, z); mesh.scale.set(width, height, depth);
  mesh.castShadow = !material.transparent; mesh.receiveShadow = true; parent.add(mesh);
  return mesh;
}
function cylinder(parent, material, x, y, z, diameter, height, rotation = 0) {
  const mesh = new THREE.Mesh(CYLINDER, material);
  mesh.position.set(x, y, z); mesh.scale.set(diameter, height, diameter); mesh.rotation.z = rotation;
  mesh.castShadow = !material.transparent; mesh.receiveShadow = true; parent.add(mesh);
  return mesh;
}
function label(parent, text, detail, x, y, z, width, height) {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 128;
  const context = canvas.getContext('2d');
  if (!context) throw new Error(`海岸休憩点无法绘制标识：${text}`);
  context.fillStyle = '#244744'; context.fillRect(0, 0, 512, 128);
  context.fillStyle = '#88dbc8'; context.fillRect(18, 17, 7, 94);
  context.fillStyle = '#edf4e7'; context.font = 'bold 40px sans-serif'; context.fillText(text, 39, 55);
  context.fillStyle = '#c2ded2'; context.font = '24px sans-serif'; context.fillText(detail, 40, 95);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
  mesh.position.set(x, y, z); mesh.rotation.y = -Math.PI / 2; parent.add(mesh);
}

export function nearCoastalRefill(position) {
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.7 && Math.hypot(position.x - COASTAL_REFILL.approachX, position.z - COASTAL_REFILL.z) < 1.0;
}

export function createCoastalRest() {
  const group = new THREE.Group(); group.name = 'Coastal rest point'; group.position.set(COASTAL_REFILL.x, 0, COASTAL_REFILL.z);
  const refill = new THREE.Group(); refill.name = 'Coastal bottle refill'; group.add(refill);
  box(refill, M.dark, 0.06, 0.35, 0, 0.78, 0.70, 1.12);
  box(refill, M.frame, 0.06, 1.46, 0, 0.78, 0.32, 1.12);
  for (const z of [-0.5, 0.5]) box(refill, M.frame, 0.06, 1.03, z, 0.78, 0.62, 0.12);
  box(refill, M.dark, 0.40, 1.03, 0, 0.10, 0.60, 0.90);
  box(refill, M.steel, -0.09, 0.71, 0, 0.72, 0.06, 0.90);
  box(refill, M.steel, 0, 1.71, 0, 0.94, 0.12, 1.30);
  box(refill, M.solar, 0, 1.785, 0, 0.80, 0.03, 1.18);
  for (const z of [-0.38, 0, 0.38]) box(refill, M.steel, 0, 1.804, z, 0.75, 0.008, 0.018);
  cylinder(refill, M.steel, 0.035, 1.36, 0, 0.07, 0.23, Math.PI / 2);
  cylinder(refill, M.steel, -0.08, 1.34, 0, 0.07, 0.12);
  // A small recessed control sits on the side pillar, away from the bottle bay.
  box(refill, M.dark, -0.338, 1.04, 0.5, 0.018, 0.46, 0.18).name = 'Refill control bezel';
  box(refill, M.teal, -0.349, 1.16, 0.5, 0.004, 0.12, 0.13).name = 'Refill status display';
  for (const [y, material] of [[1.02, M.steel], [0.94, M.gold], [0.86, M.teal]]) {
    const button = cylinder(refill, material, -0.353, y, 0.5, 0.045, 0.012, Math.PI / 2);
    button.name = 'Refill control button';
  }
  for (const x of [-0.27, 0.09]) for (const z of [-0.34, -0.25, 0.25, 0.34]) {
    box(refill, M.dark, x, 0.742, z, 0.16, 0.004, 0.018).name = 'Refill tray drain';
  }
  for (const z of [-0.36, 0.36]) {
    const screw = cylinder(refill, M.steel, -0.338, 0.36, z, 0.045, 0.018, Math.PI / 2);
    screw.name = 'Refill service fastener';
  }

  const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.46, 20, 1, true), M.glass);
  bottle.position.set(-0.08, 0.96, 0); refill.add(bottle);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.012, 8, 20), M.steel);
  rim.position.set(-0.08, 1.19, 0); rim.rotation.x = Math.PI / 2; refill.add(rim);
  const water = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.105, 1, 20), M.water);
  water.name = 'Coastal refill water level'; refill.add(water);
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.09, 12), M.water);
  stream.name = 'Coastal refill water stream'; stream.position.set(-0.08, 1.235, 0); stream.visible = false; refill.add(stream);
  label(refill, '补水示意 / REFILL', '按 E 体验  ·  SIMULATION', -0.341, 1.45, 0, 1.02, 0.27);
  for (const z of [-0.3, 0.3]) box(refill, M.teal, -0.35, 0.33, z, 0.04, 0.35, 0.32);
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.36, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x7ad9c7 }));
  marker.name = 'Coastal refill interaction marker'; marker.position.set(COASTAL_REFILL.approachX - COASTAL_REFILL.x, 0.072, 0); group.add(marker);

  const recycle = new THREE.Group(); recycle.name = 'Coastal recycling bins'; group.add(recycle);
  for (const [z, material, text, detail] of [[2.55, M.teal, '纸类', 'PAPER'], [3.65, M.gold, '瓶罐', 'BOTTLES']]) {
    box(recycle, M.frame, 0, 0.57, z, 0.90, 1.14, 0.95);
    box(recycle, material, -0.455, 0.57, z, 0.035, 0.83, 0.79);
    box(recycle, M.dark, 0, 1.19, z, 1.00, 0.10, 1.00);
    box(recycle, M.steel, -0.12, 1.248, z, 0.36, 0.016, 0.45);
    box(recycle, M.dark, -0.12, 1.259, z, 0.25, 0.012, 0.22);
    label(recycle, text, detail, -0.48, 0.64, z, 0.66, 0.36);
    for (const dz of [-0.19, 0, 0.19]) {
      box(recycle, M.steel, -0.481, 0.26, z + dz, 0.016, 0.035, 0.09).name = 'Recycling bin grip';
    }

  }

  const bench = new THREE.Group(); bench.name = 'Coastal sea-facing bench'; group.add(bench);
  const benchZ = 6.7;
  for (const z of [-1.2, 1.2]) {
    box(bench, M.frame, 0, 0.24, benchZ + z, 0.82, 0.48, 0.14);
    box(bench, M.frame, -0.36, 0.75, benchZ + z, 0.12, 0.90, 0.14);
  }
  for (const x of [-0.3, -0.1, 0.1, 0.3]) box(bench, M.wood, x, 0.49, benchZ, 0.17, 0.10, 2.95);
  for (const y of [0.72, 0.94]) box(bench, M.wood, -0.38, y, benchZ, 0.12, 0.16, 2.95);
  for (const z of [-1.35, 1.35]) {
    box(bench, M.steel, 0, 0.72, benchZ + z, 0.70, 0.08, 0.10);
    box(bench, M.steel, 0.28, 0.61, benchZ + z, 0.08, 0.25, 0.10);
  }

  const glowMaterial = new THREE.MeshStandardMaterial({ color: 0xd6f5dd, emissive: 0x70d6b6, emissiveIntensity: 0.05, roughness: 0.6 });
  const bollard = new THREE.Group(); bollard.name = 'Coastal low light'; group.add(bollard);
  cylinder(bollard, M.dark, 2.1, 0.45, 3.05, 0.26, 0.90);
  cylinder(bollard, glowMaterial, 2.1, 0.94, 3.05, 0.20, 0.12);
  cylinder(bollard, M.frame, 2.1, 1.02, 3.05, 0.27, 0.08);
  const light = new THREE.PointLight(0xa6ffe3, 0, 7, 2); light.name = 'Coastal low light source'; light.position.set(2.1, 1.1, 3.05); bollard.add(light);

  const colliders = [
    { minX: 445.0, maxX: 446.0, minZ: 231.82, maxZ: 233.18, cameraMaxY: 1.81, flightMaxY: 1.81, walkMaxY: 1.81 },
    { minX: 445.0, maxX: 446.0, minZ: 234.55, maxZ: 235.55, cameraMaxY: 1.27, flightMaxY: 1.27, walkMaxY: 1.27 },
    { minX: 445.0, maxX: 446.0, minZ: 235.65, maxZ: 236.65, cameraMaxY: 1.27, flightMaxY: 1.27, walkMaxY: 1.27 },
    { minX: 445.0, maxX: 446.0, minZ: 237.70, maxZ: 240.70, cameraMaxY: 1.20, flightMaxY: 1.20, walkMaxY: 1.20 },
    { minX: 447.45, maxX: 447.75, minZ: 235.4, maxZ: 235.7, cameraMaxY: 1.06, flightMaxY: 1.06, walkMaxY: 1.06 },
  ].map((collider) => ({ ...collider, kind: 'prop' }));
  let elapsed = 0, filling = false;
  function setLevel(level) { water.scale.set(1, Math.max(0.001, level * 0.38), 1); water.position.set(-0.08, 0.73 + level * 0.19, 0); }
  setLevel(0);
  return {
    group, colliders,
    hint(position) { return nearCoastalRefill(position) ? '海岸补水示意 · 按 E 或点击互动' : ''; },
    interact() {
      if (filling) return { message: '补水示意进行中' };
      filling = true; elapsed = 0; setLevel(0); stream.visible = true;
      return { message: '补水示意开始（不实际供水）' };
    },
    update(delta, night) {
      glowMaterial.emissiveIntensity = 0.05 + night * 0.85; light.intensity = night * 9;
      if (!filling) return;
      elapsed = Math.min(elapsed + delta, 3); setLevel(elapsed / 3);
      if (elapsed === 3) { filling = false; stream.visible = false; }
    },
  };
}
