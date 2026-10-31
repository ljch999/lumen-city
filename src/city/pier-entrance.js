import * as THREE from 'three';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const MATERIALS = {
  frame: new THREE.MeshStandardMaterial({ color: 0x264b4d, metalness: 0.5, roughness: 0.5 }),
  trim: new THREE.MeshStandardMaterial({ color: 0xa8beb7, metalness: 0.65, roughness: 0.38 }),
  base: new THREE.MeshStandardMaterial({ color: 0x788d86, roughness: 0.8 }),
  solar: new THREE.MeshStandardMaterial({ color: 0x315d68, metalness: 0.35, roughness: 0.38 }),
  light: new THREE.MeshBasicMaterial({ color: 0xffe8b0 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xb2ded7, metalness: 0.1, roughness: 0.22, transparent: true, opacity: 0.22, depthWrite: false }),
  ring: new THREE.MeshStandardMaterial({ color: 0xe77050, roughness: 0.68 }),
  rope: new THREE.MeshStandardMaterial({ color: 0xe3d8b1, roughness: 0.9 }),
};

function box(group, material, x, y, z, width, height, depth) {
  const mesh = new THREE.Mesh(BOX, material);
  mesh.position.set(x, y, z); mesh.scale.set(width, height, depth);
  mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  return mesh;
}

function panelTexture(rescue = false) {
  const canvas = document.createElement('canvas'); canvas.width = 640; canvas.height = rescue ? 160 : 704;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('观景码头入口无法绘制标识：Canvas 2D 不可用');
  context.fillStyle = '#173f43'; context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#83ddca'; context.fillRect(26, 24, 8, canvas.height - 48);
  context.fillStyle = '#eef5e9'; context.font = 'bold 58px sans-serif';
  context.fillText(rescue ? '救生设备' : '观景码头', 58, rescue ? 76 : 93);
  context.fillStyle = '#b9ddd2'; context.font = '32px sans-serif';
  context.fillText(rescue ? 'RESCUE EQUIPMENT' : 'OBSERVATION PIER', 60, rescue ? 125 : 145);
  if (!rescue) {
    context.fillStyle = '#699b95'; context.fillRect(60, 183, 520, 3);
    context.fillStyle = '#e8f3e8'; context.font = 'bold 32px sans-serif'; context.fillText('步行观海  /  COASTAL WALK', 60, 245);
    context.fillStyle = '#4c7470'; context.fillRect(60, 296, 520, 205);
    context.fillStyle = '#9bcdbe'; context.fillRect(99, 391, 248, 22); context.fillRect(347, 346, 120, 112);
    context.fillStyle = '#e8f3e8'; context.fillRect(94, 381, 14, 42);
    context.font = '27px sans-serif'; context.fillText('岸边', 76, 474); context.fillText('栈道', 218, 474); context.fillText('观景平台', 375, 498);
    context.fillStyle = '#b9ddd2'; context.font = '30px sans-serif'; context.fillText('沿栈道前行  /  WALK TO THE VIEW', 60, 582);
    context.font = '25px sans-serif'; context.fillText('停泊船只仅供观赏', 60, 641);
  }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; return texture;
}

function face(group, texture, x, y, z, width, height) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
  mesh.position.set(x, y, z); mesh.rotation.y = -Math.PI / 2; group.add(mesh);
}

function post(group, z) {
  const x = -42;
  box(group, MATERIALS.base, x, 0.22, z, 0.78, 0.12, 0.78);
  box(group, MATERIALS.frame, x, 1.55, z, 0.28, 2.56, 0.3);
  for (const dx of [-0.27, 0.27]) for (const dz of [-0.27, 0.27]) {
    box(group, MATERIALS.trim, x + dx, 0.29, z + dz, 0.08, 0.035, 0.08);
  }
  box(group, MATERIALS.frame, x, 2.99, z, 0.98, 0.12, 1.52);
  box(group, MATERIALS.solar, x, 3.065, z, 0.86, 0.035, 1.38);
  for (const dz of [-0.45, 0, 0.45]) box(group, MATERIALS.trim, x, 3.086, z + dz, 0.8, 0.008, 0.012);
  box(group, MATERIALS.light, x - 0.44, 2.905, z, 0.06, 0.025, 1.18);
}

function information(group) {
  const x = -42, z = -4.75;
  post(group, z);
  box(group, MATERIALS.trim, x - 0.22, 1.97, z, 0.16, 1.66, 1.50);
  box(group, MATERIALS.frame, x - 0.32, 1.97, z, 0.04, 1.57, 1.42);
  face(group, panelTexture(), x - 0.345, 1.97, z, 1.37, 1.51);
}

function rescue(group) {
  const x = -42, z = 4.75;
  post(group, z);
  box(group, MATERIALS.frame, x + 0.17, 1.74, z, 0.08, 1.30, 1.42);
  for (const dz of [-0.68, 0.68]) box(group, MATERIALS.trim, x - 0.02, 1.74, z + dz, 0.44, 1.3, 0.06);
  for (const y of [1.12, 2.36]) box(group, MATERIALS.trim, x - 0.02, y, z, 0.44, 0.06, 1.42);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.075, 10, 32), MATERIALS.ring);
  ring.position.set(x - 0.10, 1.79, z); ring.rotation.y = -Math.PI / 2; group.add(ring);
  for (const [dy, dz] of [[0.31, 0], [-0.31, 0], [0, -0.31], [0, 0.31]]) {
    box(group, MATERIALS.rope, x - 0.18, 1.79 + dy, z + dz, 0.06, dy ? 0.10 : 0.15, dz ? 0.10 : 0.15);
  }
  const coil = new THREE.Mesh(new THREE.TorusGeometry(0.10, 0.026, 8, 20), MATERIALS.rope);
  coil.position.set(x - 0.11, 1.35, z + 0.45); coil.rotation.y = -Math.PI / 2; group.add(coil);
  box(group, MATERIALS.glass, x - 0.245, 1.74, z, 0.035, 1.18, 1.29);
  box(group, MATERIALS.frame, x - 0.01, 2.55, z, 0.42, 0.32, 1.42);
  face(group, panelTexture(true), x - 0.226, 2.55, z, 1.32, 0.27);
  box(group, MATERIALS.frame, x - 0.27, 1.70, z - 0.54, 0.07, 0.22, 0.05);
}

export function createPierEntrance() {
  const group = new THREE.Group(); group.name = 'Pier entrance information and rescue';
  const informationGroup = new THREE.Group(), rescueGroup = new THREE.Group();
  informationGroup.name = 'Pier information post'; rescueGroup.name = 'Pier rescue cabinet';
  information(informationGroup); rescue(rescueGroup); group.add(informationGroup, rescueGroup);
  const colliders = [-4.75, 4.75].map((z) => ({ minX: -42.5, maxX: -41.5, minZ: z - 0.76, maxZ: z + 0.76,
    cameraMaxY: 3.09, flightMaxY: 3.09, walkMaxY: 3.09 }));
  return { group, colliders };
}
