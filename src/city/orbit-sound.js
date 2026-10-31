import * as THREE from 'three';
import { PLAYER_RADIUS } from './navigation.js';

export const ORBIT_SOUND = { x: -67.5, z: 22.5, ceiling: 5.56, entranceX: -61.35, entranceZ: 11.75 };
export const ORBIT_TURNTABLE = { x: 7.1, z: 3.8, radius: 3.5 };

export function orbitSoundListening(position) {
  return position.y < 4 && Math.hypot(position.x - ORBIT_TURNTABLE.x, position.z - ORBIT_TURNTABLE.z) < ORBIT_TURNTABLE.radius;
}

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(1, 1, 1, 24);
const mats = {
  floor: new THREE.MeshStandardMaterial({ color: 0x656b68, roughness: 0.9 }),
  floorBand: new THREE.MeshStandardMaterial({ color: 0xa78864, roughness: 0.84 }),
  plaster: new THREE.MeshStandardMaterial({ color: 0xc8beb0, roughness: 0.92 }),
  walnut: new THREE.MeshStandardMaterial({ color: 0x705444, roughness: 0.77 }),
  ink: new THREE.MeshStandardMaterial({ color: 0x212d31, roughness: 0.58, metalness: 0.1 }),
  bronze: new THREE.MeshStandardMaterial({ color: 0xaf8b60, roughness: 0.42, metalness: 0.6 }),
  cream: new THREE.MeshStandardMaterial({ color: 0xe0d6bd, roughness: 0.88 }),
  teal: new THREE.MeshStandardMaterial({ color: 0x50887f, roughness: 0.84 }),
  upholstery: new THREE.MeshStandardMaterial({ color: 0x6c8276, roughness: 0.96 }),
};

export function orbitSoundArea(x, z) {
  return Math.abs(x) <= 10.85 + PLAYER_RADIUS && Math.abs(z) <= 11 + PLAYER_RADIUS;
}

export function orbitSoundSurface(x, z, feet) {
  const roof = Math.abs(x) <= 10.75 + PLAYER_RADIUS && Math.abs(z) <= 9.95 + PLAYER_RADIUS && feet + 0.2 >= ORBIT_SOUND.ceiling;
  const canopy = x >= -8.2 - PLAYER_RADIUS && x <= -4.05 + PLAYER_RADIUS && z >= 9.35 - PLAYER_RADIUS && z <= 10.75 + PLAYER_RADIUS && feet + 0.2 >= 4.03;
  return roof || canopy ? null : 0;
}

function wallGraphic() {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 320;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('ORBIT SOUND 无法创建店内标识：Canvas 2D 不可用');
  ctx.fillStyle = '#263c3b'; ctx.fillRect(0, 0, 1024, 320);
  ctx.strokeStyle = '#b89b70'; ctx.lineWidth = 8;
  for (const radius of [62, 92, 122]) { ctx.beginPath(); ctx.arc(165, 160, radius, 0, Math.PI * 2); ctx.stroke(); }
  ctx.fillStyle = '#e9e2cd'; ctx.font = 'bold 76px sans-serif'; ctx.fillText('ORBIT SOUND', 335, 134);
  ctx.fillStyle = '#b9d3c3'; ctx.font = '34px sans-serif'; ctx.fillText('RECORDS   /   AUDIO   /   LISTENING', 338, 204);
  ctx.fillStyle = '#d0ad77'; ctx.font = '27px sans-serif'; ctx.fillText('A SPACE FOR NEW DISCOVERIES', 338, 262);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.1, roughness: 0.75 });
}

function recordCover(index) {
  const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('ORBIT SOUND 无法创建唱片封面：Canvas 2D 不可用');
  const palette = [
    ['#214d50', '#e7c995', '#78c1ad'], ['#9c5a4d', '#f0d6a5', '#303c4b'],
    ['#263b59', '#d3a65f', '#92c9c4'], ['#d1b98a', '#35574d', '#bc715a'],
    ['#643e56', '#e1bea4', '#91c0b1'], ['#638d7d', '#eee2c9', '#d69362'],
  ][index];
  ctx.fillStyle = palette[0]; ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = palette[1]; ctx.fillStyle = palette[1]; ctx.lineWidth = 5;
  if (index === 0 || index === 4) {
    for (let i = 0; i < 5; i += 1) {
      ctx.beginPath(); ctx.moveTo(-10, 95 + i * 21);
      ctx.bezierCurveTo(70, 25 + i * 17, 150, 224 - i * 13, 270, 80 + i * 23); ctx.stroke();
    }
  } else if (index === 1 || index === 5) {
    for (let i = 0; i < 8; i += 1) {
      ctx.fillStyle = i % 2 ? palette[1] : palette[2];
      ctx.fillRect(i * 34 - 5, 180 - (i * 37 % 110), 23, 145);
    }
    ctx.fillStyle = palette[1]; ctx.beginPath(); ctx.arc(176, 72, 34, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = palette[2]; ctx.beginPath(); ctx.arc(128, 130, 84, 0, Math.PI * 2); ctx.fill();
    for (const radius of [23, 42, 60]) { ctx.beginPath(); ctx.arc(128, 130, radius, 0, Math.PI * 2); ctx.stroke(); }
    ctx.fillStyle = palette[0]; ctx.fillRect(22, 119, 212, 15);
  }
  ctx.fillStyle = palette[1]; ctx.font = 'bold 21px sans-serif';
  ctx.fillText(['TIDAL SIGNAL', 'AFTER HOURS', 'OPEN CIRCUIT', 'NEW HORIZON', 'SOFT MOTION', 'CITY LIGHTS'][index], 14, 30);
  ctx.font = '12px sans-serif'; ctx.fillText('ORBIT  /  LUMEN CITY', 14, 243);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, roughness: 0.88 });
}

export function createOrbitSound(materials) {
  const group = new THREE.Group(), colliders = [];
  const sleeveBatches = [];
  const covers = Array.from({ length: 6 }, (_, index) => recordCover(index));
  group.name = 'Orbit sound record shop';
  const { frame, lobbyGlass: glass, warm } = materials;
  function box(material, name, x, y, z, w, h, d) {
    const item = new THREE.Mesh(BOX, material);
    item.name = name; item.position.set(x, y, z); item.scale.set(w, h, d); item.receiveShadow = true; group.add(item);
    return item;
  }
  function cylinder(material, name, x, y, z, radius, height, axis = 'y') {
    const item = new THREE.Mesh(CYLINDER, material);
    item.name = name; item.position.set(x, y, z); item.scale.set(radius, height, radius);
    if (axis === 'z') item.rotation.x = Math.PI / 2;
    item.receiveShadow = true; group.add(item); return item;
  }
  function solid(x, z, w, d, top = ORBIT_SOUND.ceiling, kind = 'building') {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, kind, cameraMaxY: top });
  }
  function speaker(x, y, z, scale = 1) {
    box(mats.walnut, 'speaker cabinet', x, y, z, 0.9 * scale, 1.48 * scale, 0.55 * scale);
    box(mats.ink, 'speaker baffle', x, y, z + 0.282 * scale, 0.76 * scale, 1.32 * scale, 0.025 * scale);
    for (const [dy, radius] of [[-0.25, 0.25], [0.38, 0.13]]) {
      cylinder(mats.bronze, 'speaker driver rim', x, y + dy * scale, z + 0.305 * scale, radius * scale, 0.025 * scale, 'z');
      cylinder(mats.ink, 'speaker driver cone', x, y + dy * scale, z + 0.322 * scale, radius * 0.78 * scale, 0.018 * scale, 'z');
    }
  }
  function recordSleeve(x, y, z, index, scale = 1) {
    const material = covers[index % covers.length];
    let batch = sleeveBatches.find((item) => item.material === material);
    if (!batch) { batch = { material, parts: [] }; sleeveBatches.push(batch); }
    batch.parts.push([x, y, z, 0.72 * scale, 0.72 * scale, 0.045]);
  }

  box(mats.floor, 'sound shop floor', 0, -0.04, 0, 20.6, 0.08, 19);
  box(mats.floorBand, 'sound shop entrance path', -6.1, 0.004, 0, 3.2, 0.008, 18.8);
  for (const x of [-9, -5, -1, 3, 7]) box(mats.ink, 'floor joint', x, 0.01, 0, 0.012, 0.01, 18.8);
  for (const z of [-8, -4, 0, 4, 8]) box(mats.ink, 'floor joint', 0, 0.012, z, 20.4, 0.01, 0.012);
  box(mats.plaster, 'sound shop ceiling', 0, 5.64, 0, 21.2, 0.16, 19.6);
  box(mats.walnut, 'acoustic back wall', 0, 2.8, -9.4, 20.6, 5.6, 0.2); solid(0, -9.4, 20.6, 0.2);
  for (let x = -9.5; x <= 9.5; x += 0.4) box(mats.ink, 'acoustic wall groove', x, 2.75, -9.285, 0.04, 5.25, 0.025);
  box(mats.plaster, 'sound shop east wall', 10.3, 2.8, 0, 0.2, 5.6, 19); solid(10.3, 0, 0.2, 19);
  box(mats.plaster, 'sound shop west rear wall', -10.3, 2.8, -6.75, 0.2, 5.6, 5.5);
  box(glass, 'sound shop west glazing', -10.3, 2.75, 2.7, 0.08, 5.15, 13.4); solid(-10.3, 0, 0.2, 19);
  for (const z of [-3.9, -0.5, 2.9, 6.3, 9.3]) box(frame, 'sound shop side mullion', -10.31, 2.75, z, 0.18, 5.4, 0.1);
  box(mats.ink, 'sound shop side sill', -10.3, 0.2, 2.7, 0.2, 0.4, 13.3);

  box(mats.plaster, 'sound shop front left pier', -9.05, 2.8, 9.5, 2.5, 5.6, 0.2); solid(-9.05, 9.5, 2.5, 0.2);
  box(mats.plaster, 'sound shop front right pier', 7.65, 2.8, 9.5, 5.3, 5.6, 0.2); solid(7.65, 9.5, 5.3, 0.2);
  box(glass, 'sound shop front window', 0.35, 2.68, 9.5, 9.1, 5.05, 0.08);
  box(mats.ink, 'sound shop front window base', 0.35, 0.2, 9.5, 9.1, 0.4, 0.2); solid(0.35, 9.5, 9.1, 0.2);
  for (const x of [-4.2, -1.9, 0.4, 2.7, 4.9]) box(frame, 'sound shop front mullion', x, 2.7, 9.5, 0.09, 5.2, 0.16);
  for (const x of [-7.85, -4.4]) {
    box(frame, 'sound shop doorway frame', x, 1.8, 9.53, 0.1, 3.6, 0.2);
    box(glass, 'sound shop open door leaf', x + (x < -6 ? 0.14 : -0.14), 1.7, 9.58, 0.21, 3.2, 0.06);
    box(mats.bronze, 'sound shop door handle', x + (x < -6 ? 0.28 : -0.28), 1.35, 9.63, 0.06, 0.48, 0.08);
  }
  box(mats.ink, 'sound shop fascia', 0, 5.08, 9.5, 20.6, 0.9, 0.22);
  box(mats.bronze, 'sound shop entrance canopy', -6.12, 4.18, 10.05, 4.15, 0.22, 1.4);
  box(warm, 'sound shop canopy light', -6.12, 4.045, 10.05, 3.9, 0.045, 1.16);
  for (const x of [5.4, 6.4, 7.4, 8.4, 9.4]) box(mats.bronze, 'front masonry fin', x, 2.62, 9.64, 0.1, 4.7, 0.18);
  for (let z = -8; z <= 8; z += 1.6) box(mats.bronze, 'side masonry fin', 10.43, 2.75, z, 0.18, 4.9, 0.09);

  const sign = new THREE.Mesh(new THREE.PlaneGeometry(9.3, 2.9), wallGraphic());
  sign.name = 'Orbit sound wall graphic'; sign.position.set(-2.8, 3.55, -9.22); group.add(sign);
  box(mats.ink, 'front display plinth', 0.15, 0.58, 6.75, 8.1, 1.16, 1.1);
  box(mats.walnut, 'front display top', 0.15, 1.2, 6.75, 8.2, 0.08, 1.2); solid(0.15, 6.75, 8.2, 1.2, 1.9, 'landmark');
  for (let i = 0; i < 7; i += 1) recordSleeve(-2.65 + i * 0.9, 1.61, 6.86, i, 0.9);
  speaker(3.2, 1.68, 6.65, 0.56);

  for (const x of [-1.7, 2.1]) {
    box(mats.walnut, 'record browser cabinet', x, 0.48, -1.4, 2.45, 0.96, 4.4);
    box(mats.ink, 'record browser top edge', x, 1.0, -1.4, 2.55, 0.08, 4.5);
    for (const side of [-1, 1]) box(mats.bronze, 'record bin divider', x + side * 1.15, 1.16, -1.4, 0.08, 0.3, 4.3);
    for (let row = 0; row < 5; row += 1) for (let col = 0; col < 3; col += 1) {
      const z = -3.15 + row * 0.86, sx = x - 0.72 + col * 0.72;
      recordSleeve(sx, 1.35, z, row * 3 + col + (x > 0 ? 2 : 0), 0.76);
    }
    solid(x, -1.4, 2.55, 4.5, 1.85, 'landmark');
  }
  for (const x of [-8.7, -7.2, -5.7, -4.2, -2.7, -1.2, 0.3, 1.8, 3.3, 4.8, 6.3, 7.8]) {
    box(mats.ink, 'back wall record ledge', x, 0.94, -8.63, 1.35, 0.1, 1.05);
    recordSleeve(x, 1.38, -8.45, Math.round(x * 2 + 20), 1.05);
  }
  const transform = new THREE.Object3D();
  for (const { material, parts } of sleeveBatches) {
    const batch = new THREE.InstancedMesh(BOX, material, parts.length);
    batch.name = 'record sleeves'; batch.receiveShadow = true;
    parts.forEach(([x, y, z, sx, sy, sz], index) => {
      transform.position.set(x, y, z); transform.scale.set(sx, sy, sz); transform.updateMatrix();
      batch.setMatrixAt(index, transform.matrix);
    });
    batch.instanceMatrix.needsUpdate = true; group.add(batch);
  }
  solid(0, -8.65, 19.5, 1.05, 1.9, 'landmark');

  box(mats.walnut, 'listening counter', 7.1, 0.62, 3.8, 3.8, 1.24, 1.75);
  box(mats.cream, 'listening counter top', 7.1, 1.27, 3.8, 3.95, 0.08, 1.9); solid(7.1, 3.8, 3.95, 1.9, 1.8, 'landmark');
  box(mats.ink, 'turntable base', 7.15, 1.38, 3.65, 1.25, 0.17, 1.0);
  cylinder(mats.bronze, 'turntable platter', 7.05, 1.49, 3.65, 0.42, 0.04);
  const record = new THREE.Group(); record.name = 'Orbit listening record'; record.position.set(7.05, 1.52, 3.65); group.add(record);
  const disk = new THREE.Mesh(CYLINDER, mats.ink); disk.scale.set(0.39, 0.035, 0.39); disk.userData.spatialChunk = true; record.add(disk);
  const label = new THREE.Mesh(CYLINDER, mats.teal); label.position.y = 0.021; label.scale.set(0.13, 0.01, 0.13); label.userData.spatialChunk = true; record.add(label);
  const mark = new THREE.Mesh(BOX, mats.cream); mark.position.set(0.16, 0.024, 0); mark.scale.set(0.15, 0.008, 0.018); mark.userData.spatialChunk = true; record.add(mark);
  box(mats.bronze, 'turntable tonearm', 7.48, 1.53, 3.75, 0.05, 0.05, 0.65).rotation.y = 0.3;
  cylinder(mats.ink, 'turntable knob', 7.6, 1.49, 3.35, 0.045, 0.05);
  const headphone = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.035, 8, 24, Math.PI), mats.ink);
  headphone.name = 'listening headphones'; headphone.position.set(6.05, 1.59, 3.6); group.add(headphone);
  for (const dx of [-0.27, 0.27]) box(mats.ink, 'headphone ear cup', 6.05 + dx, 1.53, 3.6, 0.16, 0.24, 0.16);
  box(mats.ink, 'checkout terminal', 8.25, 1.57, 4.08, 0.68, 0.45, 0.1);
  box(materials.cool, 'checkout screen', 8.25, 1.57, 4.14, 0.56, 0.31, 0.02);

  box(mats.upholstery, 'listening bench cushion', 7.2, 0.48, -4.4, 3.8, 0.25, 1.2);
  box(mats.upholstery, 'listening bench back', 7.2, 0.96, -4.94, 3.8, 0.8, 0.16);
  for (const x of [5.7, 8.7]) box(mats.ink, 'listening bench leg', x, 0.22, -4.4, 0.12, 0.44, 1.0);
  solid(7.2, -4.4, 3.8, 1.2, 1.4, 'landmark');
  for (const x of [-8.1, 8.1]) {
    box(mats.ink, 'audio display pedestal', x, 0.62, -7.3, 1.25, 1.24, 1.0);
    speaker(x, 2.04, -7.3, 0.9); solid(x, -7.3, 1.25, 1.0, 2.8, 'landmark');
  }
  for (const x of [-7, 0, 7]) {
    box(mats.ink, 'ceiling track', x, 5.49, 0, 0.13, 0.1, 15.5);
    for (const z of [-6, 0, 6]) {
      cylinder(mats.ink, 'track spotlight housing', x, 5.34, z, 0.16, 0.3);
      cylinder(warm, 'track spotlight lens', x, 5.18, z, 0.13, 0.04);
    }
  }
  const light = new THREE.PointLight(0xffdfb4, 55, 26, 2); light.position.set(0, 4.8, 0); light.visible = false; group.add(light);
  return { group, colliders, update(visual, night, delta, player) {
    light.visible = visual.y < 12 && Math.hypot(visual.x, visual.z) < 35;
    light.intensity = 55 + night * 18;
    if (orbitSoundListening(player)) record.rotation.y += delta * 1.8;
  } };
}
