import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const RINSE_LAUNDRY = { x: 382.5, z: 562.5, entranceX: 382.5, entranceZ: 552.25 };
export const RINSE_NAVIGATION_AREAS = [
  { minX: 381.5, maxX: 397.5, minZ: 548.5, maxZ: 553.5 },
  { minX: 393.5, maxX: 397.5, minZ: 500.5, maxZ: 549.5 },
];
export const RINSE_NAVIGATION_ROUTES = [
  [{ x: 382.5, z: 549.5, height: 0 }, { x: RINSE_LAUNDRY.entranceX, z: RINSE_LAUNDRY.entranceZ, height: 0 }],
  [{ x: 382.5, z: 549.5, height: 0 }, { x: 394.5, z: 549.5, height: 0 }, { x: 396.5, z: 549.5, height: 0 },
    { x: 396.5, z: 540, height: 0 }, { x: 396.5, z: 525.5, height: 0 }, { x: 394.5, z: 525.5, height: 0 },
    { x: 394.5, z: 501.5, height: 0 }, { x: 382.5, z: 501.5, height: 0 }],
];

const ROOF_WIDTH = 18.8, ROOF_DEPTH = 18.8, ROOF_LOW = 5.4, ROOF_HIGH = 6.65, ROOF_THICKNESS = 0.22;
const slope = (ROOF_HIGH - ROOF_LOW) / ROOF_WIDTH;
const roofY = (x) => ROOF_LOW + (x + ROOF_WIDTH / 2) * slope;
const CLERESTORY_HALF_WIDTH = 9.2, CLERESTORY_BOTTOM = 5.35;
const clerestoryTop = (x) => CLERESTORY_BOTTOM + (roofY(CLERESTORY_HALF_WIDTH) - 0.1 - CLERESTORY_BOTTOM) * (x + CLERESTORY_HALF_WIDTH) / (CLERESTORY_HALF_WIDTH * 2);
const frontClerestory = Array.from({ length: 24 }, (_, index) => {
  const w = CLERESTORY_HALF_WIDTH * 2 / 24, left = -CLERESTORY_HALF_WIDTH + index * w, right = left + w;
  return { x: left + w / 2, z: 9.2, w, d: 0.14, minY: CLERESTORY_BOTTOM, maxY: Math.max(clerestoryTop(right), roofY(right) - 0.08) };
});
const roofParts = Array.from({ length: 12 }, (_, index) => {
  const w = ROOF_WIDTH / 12, left = -ROOF_WIDTH / 2 + index * w;
  return { x: left + w / 2, z: 0, w, d: ROOF_DEPTH, minY: roofY(left) - 0.12, maxY: roofY(left + w) + 0.2 };
});
roofParts.push({ x: 0, z: 9.65, w: 7.4, d: 1.3, minY: 3.55, maxY: 3.77 });
const roofPlanters = [4, 7].map((x) => ({ x, z: -5.2, w: 2.2, d: 1.3, minY: roofY(x - 1.1) + 0.1, maxY: roofY(x + 1.1) + 0.9 }));
const toWorld = ({ x, z, w, d, minY, maxY }) => ({ minX: RINSE_LAUNDRY.x - x - w / 2, maxX: RINSE_LAUNDRY.x - x + w / 2,
  minZ: RINSE_LAUNDRY.z - z - d / 2, maxZ: RINSE_LAUNDRY.z - z + d / 2, minY, maxY });
export const RINSE_ROOFS = roofParts.map(toWorld);
export const RINSE_ROOF_PLANTERS = roofPlanters.map(toWorld);

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CIRCLE = new THREE.CircleGeometry(0.5, 32);
const RING = new THREE.TorusGeometry(0.57, 0.055, 8, 40);
const ROUND = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
const BALL = new THREE.SphereGeometry(0.5, 12, 8);
const shirt = new THREE.Shape();
shirt.moveTo(-0.08, -0.11); shirt.lineTo(-0.08, 0.045); shirt.lineTo(-0.14, 0.02); shirt.lineTo(-0.18, 0.10);
shirt.lineTo(-0.09, 0.16); shirt.lineTo(-0.035, 0.17); shirt.lineTo(0, 0.12); shirt.lineTo(0.035, 0.17);
shirt.lineTo(0.09, 0.16); shirt.lineTo(0.18, 0.10); shirt.lineTo(0.14, 0.02); shirt.lineTo(0.08, 0.045); shirt.lineTo(0.08, -0.11); shirt.closePath();
const SHIRT = new THREE.ShapeGeometry(shirt);
const roofAngle = Math.atan(slope);
const roofLength = (ROOF_WIDTH - ROOF_THICKNESS * Math.sin(roofAngle)) / Math.cos(roofAngle);
export function createRinseRoofGeometry() {
  return new THREE.BoxGeometry(roofLength, ROOF_THICKNESS, ROOF_DEPTH).rotateZ(roofAngle).translate(0, (ROOF_LOW + ROOF_HIGH) / 2, 0);
}
const M = {
  wall: new THREE.MeshStandardMaterial({ color: 0xe0dcd1, roughness: 0.84 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xc1c7bd, roughness: 0.9 }),
  tile: new THREE.MeshStandardMaterial({ color: 0xa5b5aa, roughness: 0.8 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x283e3e, metalness: 0.35, roughness: 0.52 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xbacbc6, metalness: 0.62, roughness: 0.32 }),
  enamel: new THREE.MeshStandardMaterial({ color: 0xf0efe6, metalness: 0.12, roughness: 0.44 }),
  teal: new THREE.MeshStandardMaterial({ color: 0x398b83, metalness: 0.24, roughness: 0.47 }),
  peach: new THREE.MeshStandardMaterial({ color: 0xd89e79, roughness: 0.78 }),
  fabric: new THREE.MeshStandardMaterial({ color: 0x95bcb3, roughness: 0.95 }),
  wood: new THREE.MeshStandardMaterial({ color: 0xb68965, roughness: 0.78 }),
  plant: new THREE.MeshStandardMaterial({ color: 0x5a8565, roughness: 1 }),
  solar: new THREE.MeshStandardMaterial({ color: 0x28546a, metalness: 0.42, roughness: 0.3 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xc4e6dd, transparent: true, opacity: 0.23, depthWrite: false, side: THREE.DoubleSide, roughness: 0.18 }),
  drumGlass: new THREE.MeshStandardMaterial({ color: 0xa5d9da, transparent: true, opacity: 0.33, depthWrite: false, side: THREE.DoubleSide, roughness: 0.18 }),
  light: new THREE.MeshStandardMaterial({ color: 0xe6fff0, emissive: 0x81dbc5, emissiveIntensity: 0.65 }),
};

function sign(title, detail, width, height) {
  const canvas = document.createElement('canvas'); canvas.height = 160; canvas.width = Math.ceil(160 * width / height);
  const context = canvas.getContext('2d'); if (!context) throw new Error(`共享洗衣坊无法创建标识：${title}`);
  context.fillStyle = '#294a48'; context.fillRect(0, 0, canvas.width, canvas.height);
  context.textAlign = 'center'; context.fillStyle = '#f6f6e9'; context.font = 'bold 60px sans-serif'; context.fillText(title, canvas.width / 2, 76);
  context.fillStyle = '#a7ded1'; context.font = '24px sans-serif'; context.fillText(detail, canvas.width / 2, 124);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
}

export function createRinseLaundry() {
  const group = new THREE.Group(), colliders = [], layerColliders = [], batches = new Map(), anchor = new THREE.Object3D();
  group.name = 'RINSE coastal shared laundry';
  const facadeLight = M.light.clone(); facadeLight.emissiveIntensity = 0.06;
  function part(geometry, material, x, y, z, w, h, d, turn = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry); if (!materials.has(material)) materials.set(material, []);
    anchor.position.set(x, y, z); anchor.rotation.set(0, 0, turn); anchor.scale.set(w, h, d); anchor.updateMatrix();
    materials.get(material).push(anchor.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d, turn = 0) => part(BOX, material, x, y, z, w, h, d, turn);
  const round = (material, x, y, z, w, h) => part(ROUND, material, x, y, z, w, h, w);
  function solid(x, z, w, d, top) {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      kind: 'building', cameraMaxY: top, flightMaxY: top, walkMaxY: top });
  }
  function layer({ x, z, w, d, minY, maxY }) {
    layerColliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind: 'building' });
  }
  function label(title, detail, x, y, z, w, h, turn = 0) {
    const face = sign(title, detail, w, h); face.position.set(x, y, z); face.rotation.y = turn; group.add(face);
  }

  box(M.floor, 0, -0.025, 0, 20, 0.05, 20);
  for (const x of [-8, -4, 0, 4, 8]) box(M.tile, x, 0.008, 0, 0.018, 0.015, 18.4);
  for (const z of [-8, -4, 0, 4, 8]) box(M.tile, 0, 0.008, z, 18.4, 0.015, 0.018);
  for (const x of [-5.7, 5.7]) {
    box(M.wall, x, 0.28, 9.2, 7, 0.56, 0.2); box(M.glass, x, 2.06, 9.2, 6.85, 2.98, 0.08);
    box(M.dark, x, 3.67, 9.2, 7, 0.22, 0.2); solid(x, 9.2, 7, 0.22, 5.35);
    for (const dx of [-3.35, 0, 3.35]) box(M.dark, x + dx, 2.1, 9.27, 0.1, 3.2, 0.1);
  }
  for (const x of [-2.2, 2.2]) box(M.dark, x, 1.75, 9.24, 0.12, 3.5, 0.15);
  box(M.dark, 0, 3.65, 9.2, 4.4, 0.2, 0.2); layer({ x: 0, z: 9.2, w: 4.4, d: 0.2, minY: 3.55, maxY: 5.35 });
  box(M.teal, 0, 4.55, 9.2, 18.4, 1.45, 0.23);
  label('RINSE / 滨海共享洗衣坊', 'WASH  ·  FOLD  ·  REST', 0, 4.56, 9.33, 17.6, 0.9);
  box(M.dark, 0, 3.66, 9.65, 7.4, 0.22, 1.3); box(M.light, 0, 3.53, 9.65, 6.8, 0.035, 1);
  for (const side of [-1, 1]) {
    box(M.wall, side * 9.2, 0.35, 0, 0.2, 0.7, 18.4);
    box(M.glass, side * 9.2, 2.15, 1.6, 0.08, 2.9, 15.2);
    box(M.wall, side * 9.2, 2.15, -7.6, 0.2, 2.9, 3.2);
    box(M.wall, side * 9.2, 4.48, 0, 0.2, 1.74, 18.4); solid(side * 9.2, 0, 0.2, 18.4, side < 0 ? 5.4 : 6.65);
    for (const z of [-5.9, -2.2, 1.5, 5.2, 9.1]) box(M.dark, side * 9.12, 2.18, z, 0.1, 3.0, 0.1);
    box(facadeLight, side * 9.3, 5.15, 0, 0.035, 0.08, 18.2);
  }
  box(M.wall, 0, 2.7, -9.2, 18.4, 5.4, 0.2); solid(0, -9.2, 18.4, 0.2, 6.65);
  const clerestoryGeometry = new THREE.BufferGeometry();
  clerestoryGeometry.setAttribute('position', new THREE.Float32BufferAttribute([-CLERESTORY_HALF_WIDTH, CLERESTORY_BOTTOM, 0, CLERESTORY_HALF_WIDTH, CLERESTORY_BOTTOM, 0, CLERESTORY_HALF_WIDTH, clerestoryTop(CLERESTORY_HALF_WIDTH), 0], 3));
  clerestoryGeometry.computeVertexNormals();
  for (const z of [-9.2, 9.2]) {
    const clerestory = new THREE.Mesh(clerestoryGeometry, M.glass); clerestory.position.z = z; group.add(clerestory);
    box(M.dark, 0, (roofY(-9.2) + roofY(9.2)) / 2 - 0.12, z, 18.4, 0.07, 0.14, roofAngle);
  }
  box(M.glass, 9.2, 5.99, 0, 0.08, 1.28, 18.4);
  const roof = new THREE.Mesh(createRinseRoofGeometry(), M.dark); roof.name = 'RINSE sloped roof'; roof.castShadow = true; roof.receiveShadow = true; group.add(roof);
  for (const part of roofParts) layer(part);
  for (const part of frontClerestory) layer(part);
  for (const part of roofPlanters) layer(part);
  for (const x of [-6.2, -2.8, 0.6, 4.0]) for (const z of [-4.7, 0, 4.7]) {
    if (x === 4 && z === -4.7) continue;
    box(M.solar, x, roofY(x) + 0.14, z, 2.6, 0.055, 3.9, roofAngle);
    box(M.steel, x, roofY(x) + 0.18, z, 0.025, 0.018, 3.75, roofAngle);
  }
  for (const x of [4, 7]) {
    box(M.dark, x, roofY(x) + 0.32, -5.2, 2.2, 0.36, 1.3, roofAngle);
    for (const dx of [-0.6, 0, 0.6]) part(BALL, M.plant, x + dx, roofY(x + dx) + 0.58, -5.2, 0.7, 0.5, 0.8);
  }
  for (const x of [-7.75, -6.8, -5.85, 5.85, 6.8, 7.75]) {
    box(M.wood, x, 2.2, 9.38, 0.1, 2.8, 0.22); solid(x, 9.38, 0.1, 0.22, 3.6);
  }
  for (const x of [-6, 0, 6]) box(M.light, x, 5.1, 0, 1.35, 0.035, 15.5);
  label('EXIT / 出口', 'COASTAL WALK', 0, 3.25, 9.04, 2.0, 0.42, Math.PI);

  // Each machine has a separate door, controls and drum; machine 01 is the interactive demonstration.
  for (const [index, x] of [-6.2, -4.5, -2.8, -1.1].entries()) {
    box(M.enamel, x, 0.9, -7.8, 1.45, 1.8, 1.5); solid(x, -7.715, 1.45, 1.67, 1.8);
    box(M.steel, x, 0.91, -7.03, 1.34, 1.62, 0.06);
    part(CIRCLE, M.dark, x, 0.78, -6.99, 1.02, 1.02, 1);
    part(RING, M.enamel, x, 0.78, -6.95, 0.75, 0.75, 1);
    if (index !== 0) {
      for (let hole = 0; hole < 12; hole += 1) {
        const angle = hole * Math.PI / 6;
        part(CIRCLE, M.steel, x + Math.cos(angle) * 0.29, 0.78 + Math.sin(angle) * 0.29, -6.975, 0.035, 0.035, 1);
      }
      part(SHIRT, index === 2 ? M.peach : M.fabric, x - 0.12, 0.86, -6.935, 0.65, 0.65, 1, -0.35);
      part(SHIRT, M.enamel, x + 0.12, 0.69, -6.935, 0.58, 0.58, 1, 0.4);
      part(CIRCLE, M.drumGlass, x, 0.78, -6.91, 0.765, 0.765, 1);
    }
    box(M.dark, x - 0.22, 1.51, -6.97, 0.6, 0.2, 0.05);
    box(M.light, x - 0.22, 1.51, -6.93, 0.43, 0.08, 0.03);
    part(CIRCLE, M.teal, x + 0.38, 1.52, -6.94, 0.13, 0.13, 1);
    for (const dx of [-0.58, 0.58]) for (const y of [0.25, 1.68]) part(CIRCLE, M.dark, x + dx, y, -6.99, 0.04, 0.04, 1);
    box(M.dark, x + 0.45, 0.78, -6.9, 0.07, 0.19, 0.04);
    label(`0${index + 1}`, index === 0 ? 'DEMO' : 'WASH', x, 1.96, -7.02, 0.95, 0.24);
  }
  box(M.steel, -3.65, 2.45, -9.03, 6.6, 0.07, 0.09);
  for (const x of [-6.2, -4.5, -2.8, -1.1]) box(M.steel, x, 2.1, -9.03, 0.07, 0.7, 0.09);
  label('洗衣区', 'WASHING  ·  01 SIMULATION', -3.05, 3.35, -9.04, 9.3, 0.56);

  // The folding table and shelves frame a clear route from the entrance to machine 01.
  box(M.wood, 3.25, 0.95, -1.55, 4.4, 0.14, 2.1); solid(3.25, -1.55, 4.4, 2.1, 1.42);
  for (const x of [1.35, 5.15]) for (const z of [-2.35, -0.75]) box(M.dark, x, 0.46, z, 0.11, 0.92, 0.11);
  for (const [x, material, z] of [[2.05, M.fabric, -1.3], [3.25, M.enamel, -1.8], [4.45, M.peach, -1.3]]) {
    box(material, x, 1.08, z, 0.86, 0.12, 0.58); box(material, x, 1.2, z, 0.72, 0.12, 0.5);
  }
  solid(8.2, -2, 1.3, 5.8, 2.7);
  box(M.dark, 8.8, 1.35, -2, 0.1, 2.7, 5.8);
  for (const z of [-4.86, 0.86]) box(M.dark, 8.2, 1.35, z, 1.3, 2.7, 0.08);
  for (const y of [0.2, 0.75, 1.3, 1.85, 2.4]) box(M.wood, 8.2, y, -2, 1.2, 0.08, 5.6);
  for (const [level, y] of [0.2, 0.75, 1.3].entries()) for (const [index, z] of [-4.1, -3.25, -2.4, -1.55, -0.7].entries()) {
    const fabric = (index + level) % 3 === 0 ? M.peach : index % 2 ? M.enamel : M.fabric;
    box(fabric, 8.1, y + 0.11, z, 0.72, 0.14, 0.65);
    box(fabric, 8.1, y + 0.22, z, 0.65, 0.08, 0.6);
    box(M.enamel, 7.733, y + 0.15, z, 0.018, 0.06, 0.15);
  }
  for (const [index, z] of [-4.1, -3.25, -2.4, -1.55, -0.7].entries()) {
    const bottle = index % 2 ? M.enamel : M.teal;
    box(bottle, 8.15, 2.06, z, 0.34, 0.34, 0.3);
    box(M.dark, 8.15, 2.27, z, 0.16, 0.08, 0.16);
    box(index % 2 ? M.teal : M.enamel, 7.973, 2.07, z, 0.014, 0.14, 0.18);
  }
  for (const z of [-3.7, -2, -0.3]) {
    box(M.dark, 8.18, 2.47, z, 1.06, 0.06, 1.15);
    for (const x of [7.68, 8.68]) box(M.wood, x, 2.57, z, 0.06, 0.18, 1.15);
    for (const dz of [-0.54, 0.54]) box(M.wood, 8.18, 2.57, z + dz, 0.94, 0.18, 0.06);
    for (const dz of [-0.3, 0, 0.3]) part(BALL, M.fabric, 8.18, 2.63, z + dz, 0.65, 0.14, 0.24);
  }
  label('折叠与收纳', 'FOLDING  ·  LINEN', 8.99, 3.2, -2, 5.4, 0.5, -Math.PI / 2);
  box(M.wood, -5.1, 0.51, 5.0, 4.4, 0.16, 0.95); solid(-5.1, 5, 4.4, 1.0, 1.08);
  for (const x of [-6.95, -3.25]) {
    box(M.dark, x, 0.25, 5, 0.12, 0.5, 0.82); box(M.dark, x, 0.85, 5.42, 0.12, 0.7, 0.12);
  }
  box(M.wood, -5.1, 1.0, 5.42, 4.4, 0.12, 0.12);
  box(M.enamel, 5.8, 0.55, 4.9, 1.2, 1.1, 1.1); solid(5.8, 4.9, 1.2, 1.1, 1.85);
  for (const y of [0.25, 0.5, 0.75, 1.0]) box(M.teal, 5.8, y, 5.47, 1.0, 0.04, 0.035);
  round(M.dark, 5.8, 1.18, 4.9, 1.05, 0.1);
  for (const dx of [-0.22, 0, 0.22]) part(BALL, M.plant, 5.8 + dx, 1.5, 4.9, 0.35, 0.65, 0.4);
  label('等候区', 'WAITING', -5.1, 2.7, 9.04, 3.7, 0.5, Math.PI);
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.43, 32).rotateX(-Math.PI / 2), M.light);
  marker.name = 'RINSE machine demo marker'; marker.position.set(-6.2, 0.025, -5.3); group.add(marker);

  for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length); mesh.name = 'RINSE architectural detail';
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix)); mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  }
  const light = new THREE.PointLight(0xe9ffe8, 75, 22, 2); light.position.set(0, 4.8, 0); group.add(light);
  return { group, colliders, layerColliders, width: 20, depth: 21, height: 7.55,
    shelters: roofParts.map(({ x, z, w, d, minY, maxY }) => ({ x, z, w, d, y: (minY + maxY) / 2, h: maxY - minY })),
    entrances: [{ axis: 'z', side: 1, offset: 9.2, width: 4.4 }],
    setNight(night) { facadeLight.emissiveIntensity = 0.06 + night * 1.1; } };
}

export function nearRinseMachine(position) {
  const x = RINSE_LAUNDRY.x - position.x, z = RINSE_LAUNDRY.z - position.z;
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.7 && Math.hypot(x + 6.2, z + 5.3) < 1.25;
}

export function createRinseActivity() {
  const group = new THREE.Group(); group.name = 'RINSE laundry simulation';
  group.position.set(RINSE_LAUNDRY.x, 0, RINSE_LAUNDRY.z); group.rotation.y = Math.PI;
  const drum = new THREE.Group(); drum.name = 'RINSE demonstration drum'; drum.position.set(-6.2, 0.78, -6.92); group.add(drum);
  const circle = new THREE.Mesh(CIRCLE, M.teal); circle.scale.set(0.765, 0.765, 1); drum.add(circle);
  for (const [angle, material] of [[0, M.enamel], [2.1, M.peach], [4.2, M.fabric]]) {
    const pivot = new THREE.Group(); pivot.rotation.z = angle; drum.add(pivot);
    const cloth = new THREE.Mesh(SHIRT, material); cloth.position.set(0, 0.21, 0.012); cloth.scale.setScalar(0.7); pivot.add(cloth);
  }
  const glass = new THREE.Mesh(CIRCLE, M.drumGlass); glass.position.set(-6.2, 0.78, -6.86); glass.scale.set(0.765, 0.765, 1); group.add(glass);
  const statusMaterial = M.light.clone(), status = new THREE.Mesh(BOX, statusMaterial);
  status.position.set(-6.42, 1.51, -6.89); status.scale.set(0.43, 0.08, 0.03); group.add(status);
  let running = false; statusMaterial.color.setHex(0x56716b); statusMaterial.emissiveIntensity = 0.08; group.visible = false;
  return {
    group,
    hint(position) { return nearRinseMachine(position) ? '洗衣机 01 · 按 E 启停演示（模拟）' : ''; },
    interact() { running = !running; statusMaterial.color.setHex(running ? 0xc9fff0 : 0x56716b); statusMaterial.emissiveIntensity = running ? 1.2 : 0.08; return { message: `洗衣机 01：演示${running ? '运行' : '暂停'}（模拟）` }; },
    update(delta, visible) { group.visible = visible; if (visible && running) drum.rotation.z += delta * 1.8; },
  };
}
