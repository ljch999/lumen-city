import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const LUME_SALON = { x: 292.5, z: 877.5, entranceX: 292.5, entranceZ: 867.25 };
export const LUME_NAVIGATION_AREAS = [{ minX: 291, maxX: 339, minZ: 859, maxZ: 869 }];
export const LUME_NAVIGATION_ROUTES = [
  [{ x: 292.5, z: 867.25, height: 0 }, { x: 292.5, z: 860.5, height: 0 },
    { x: 337.5, z: 860.5, height: 0 }, { x: 337.5, z: 867.25, height: 0 }],
];

const ceiling = { x: 0, z: 0, w: 18.8, d: 18.8, minY: 4.55, maxY: 4.8 };
const canopy = { x: 0, z: 9.75, w: 7.2, d: 1.5, minY: 3.54, maxY: 3.82 };
const upper = { x: 0, z: 0, w: 19, d: 19, minY: 4.8, maxY: 10.2 };
const planter = { x: -5.3, z: -4.7, w: 3, d: 2.2, minY: 10.1, maxY: 11.3 };
const plant = { x: 5.1, z: -4.6, w: 2.8, d: 2, minY: 10.1, maxY: 11.35 };
const toWorld = ({ x, z, w, d, minY, maxY }) => ({ minX: LUME_SALON.x - x - w / 2, maxX: LUME_SALON.x - x + w / 2,
  minZ: LUME_SALON.z - z - d / 2, maxZ: LUME_SALON.z - z + d / 2, minY, maxY });
export const LUME_ROOFS = [ceiling, canopy, { ...upper, minY: 9.95 }].map(toWorld);
export const LUME_UPPER = [upper, planter, plant].map(toWorld);

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
const BALL = new THREE.SphereGeometry(0.5, 16, 12);
const RING = new THREE.TorusGeometry(0.5, 0.045, 8, 32).rotateX(Math.PI / 2);
const PIPE = CYLINDER.clone().rotateX(Math.PI / 2);
const BASIN = new THREE.LatheGeometry([[0, 0], [0.32, 0.04], [0.55, 0.22], [0.65, 0.34], [0.60, 0.36], [0.49, 0.25], [0.30, 0.10], [0, 0.07]].map(([x, y]) => new THREE.Vector2(x, y)), 32);
const M = {
  floor: new THREE.MeshStandardMaterial({ color: 0xd9d0c4, roughness: 0.9 }),
  tile: new THREE.MeshStandardMaterial({ color: 0xaca79d, roughness: 0.9 }),
  plaster: new THREE.MeshStandardMaterial({ color: 0xe8ded0, roughness: 0.82 }),
  upper: new THREE.MeshStandardMaterial({ color: 0xc9b5a2, roughness: 0.79 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x29474a, metalness: 0.4, roughness: 0.45 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x293639, metalness: 0.35, roughness: 0.48 }),
  copper: new THREE.MeshStandardMaterial({ color: 0xaa6951, metalness: 0.22, roughness: 0.58 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x9d6e50, roughness: 0.78 }),
  woodLight: new THREE.MeshStandardMaterial({ color: 0xd1aa7c, roughness: 0.72 }),
  leather: new THREE.MeshStandardMaterial({ color: 0x654840, roughness: 0.65 }),
  cushion: new THREE.MeshStandardMaterial({ color: 0xb3806f, roughness: 0.82 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xb7c6c2, metalness: 0.75, roughness: 0.27 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xb6d9d3, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false, roughness: 0.2 }),
  mirror: new THREE.MeshStandardMaterial({ color: 0xa8c6bf, metalness: 0.76, roughness: 0.18 }),
  ceramic: new THREE.MeshStandardMaterial({ color: 0xf3f1e9, roughness: 0.24, side: THREE.DoubleSide }),
  bottle: new THREE.MeshStandardMaterial({ color: 0x6e9b86, roughness: 0.45 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x5e8c6c, roughness: 0.85 }),
  roof: new THREE.MeshStandardMaterial({ color: 0x485c58, metalness: 0.23, roughness: 0.7 }),
  bulb: new THREE.MeshStandardMaterial({ color: 0xffeed5, emissive: 0xffbb78, emissiveIntensity: 0.45 }),
};

function sign(title, subtitle, width, height) {
  const canvas = document.createElement('canvas'); canvas.height = 180; canvas.width = Math.ceil(180 * width / height);
  const ctx = canvas.getContext('2d'); if (!ctx) throw new Error(`理发工作室无法创建标识：${title}`);
  ctx.fillStyle = '#38534d'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center'; ctx.fillStyle = '#f8e9d3'; ctx.font = 'bold 57px sans-serif'; ctx.fillText(title, canvas.width / 2, 76);
  ctx.fillStyle = '#e8c3a2'; ctx.font = '25px sans-serif'; ctx.fillText(subtitle, canvas.width / 2, 132);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
}

export function createLumeSalon() {
  const group = new THREE.Group(), colliders = [], layerColliders = [], batches = new Map(), anchor = new THREE.Object3D();
  group.name = 'LUME neighborhood salon';
  const evening = M.bulb.clone();
  function part(geometry, material, x, y, z, w, h, d, rz = 0, rx = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry); if (!materials.has(material)) materials.set(material, []);
    anchor.position.set(x, y, z); anchor.rotation.set(rx, 0, rz); anchor.scale.set(w, h, d); anchor.updateMatrix();
    materials.get(material).push(anchor.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d, rz = 0, rx = 0) => part(BOX, material, x, y, z, w, h, d, rz, rx);
  function named(name, geometry, material, x, y, z, w, h, d, rz = 0, rx = 0) {
    const mesh = new THREE.Mesh(geometry, material); mesh.name = `LUME ${name}`;
    mesh.position.set(x, y, z); mesh.rotation.set(rx, 0, rz); mesh.scale.set(w, h, d);
    mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh); return mesh;
  }
  function solid(x, z, w, d, top) {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      kind: 'building', cameraMaxY: top, flightMaxY: top, walkMaxY: top });
  }
  function layer({ x, z, w, d, minY, maxY }) {
    layerColliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind: 'building' });
  }
  function label(title, subtitle, x, y, z, w, h, angle = 0) {
    const face = sign(title, subtitle, w, h); face.name = `LUME sign ${title}`;
    face.position.set(x, y, z); face.rotation.y = angle; group.add(face);
  }

  box(M.floor, 0, -0.025, 0, 20, 0.05, 20);
  for (const x of [-8, -4, 0, 4, 8]) box(M.tile, x, 0.008, 0, 0.018, 0.01, 18.2);
  for (const z of [-8, -4, 0, 4, 8]) box(M.tile, 0, 0.013, z, 18.2, 0.01, 0.018);
  for (const x of [-5.65, 5.65]) {
    box(M.plaster, x, 0.29, 9.2, 7.1, 0.58, 0.24); box(M.glass, x, 2.14, 9.2, 7, 3.12, 0.1);
    for (const dx of [-3.5, 0, 3.5]) box(M.frame, x + dx, 2.3, 9.2, 0.12, 4.6, 0.18);
    solid(x, 9.2, 7.1, 0.3, 4.6);
  }
  for (const x of [-2.1, 2.1]) { box(M.frame, x, 1.8, 9.2, 0.12, 3.6, 0.22); layer({ x, z: 9.2, w: 0.12, d: 0.22, minY: 0, maxY: 3.6 }); }
  box(M.frame, 0, 4.12, 9.2, 18.4, 0.96, 0.24); layer({ x: 0, z: 9.2, w: 18.4, d: 0.3, minY: 3.62, maxY: 4.6 });
  label('LUME / 理发工作室', 'CUT  ·  CARE  ·  COMMUNITY', 0, 4.12, 9.34, 14, 0.78);
  box(M.wood, 0, 3.7, 9.75, 7.2, 0.24, 1.5); box(evening, 0, 3.5675, 9.75, 6.4, 0.025, 1.1);
  layer(canopy);
  for (const side of [-1, 1]) {
    box(M.plaster, side * 9.2, 0.38, 0, 0.24, 0.76, 18.4);
    box(M.glass, side * 9.2, 2.44, 0, 0.1, 3.36, 18.4);
    for (const z of [-9, -6, -3, 0, 3, 6, 9]) box(M.frame, side * 9.2, 2.3, z, 0.18, 4.6, 0.12);
    solid(side * 9.2, 0, 0.35, 18.4, 4.6);
  }
  box(M.plaster, 0, 2.3, -9.2, 18.4, 4.6, 0.24); solid(0, -9.2, 18.4, 0.3, 4.6);
  box(M.plaster, 0, 4.675, 0, 18.8, 0.25, 18.8);
  named('upper storey', BOX, M.upper, 0, 7.36, 0, 18.4, 5.12, 18.4);
  box(M.roof, 0, 10.06, 0, 19, 0.22, 19);
  for (const x of [-6, -2, 2, 6]) {
    box(M.frame, x, 7.4, 9.26, 3.1, 2.9, 0.12); box(M.mirror, x, 7.4, 9.34, 2.9, 2.7, 0.04);
    box(M.copper, x, 5.56, 9.35, 2.9, 0.12, 0.12);
    for (const dx of [-1.55, 1.55]) box(M.wood, x + dx, 7.4, 9.36, 0.12, 3.1, 0.16);
  }
  for (const side of [-1, 1]) for (const z of [-6, -2, 2, 6]) {
    box(M.frame, side * 9.26, 7.4, z, 0.12, 2.9, 3.0); box(M.mirror, side * 9.34, 7.4, z, 0.04, 2.7, 2.8);
  }
  for (const x of [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5]) box(M.copper, x, 7.4, -9.32, 0.12, 4.5, 0.15);
  for (const slab of [ceiling, upper, planter, plant]) layer(slab);
  box(M.wood, -5.3, 10.28, -4.7, 3, 0.36, 2.2);
  for (const x of [-6.1, -5.3, -4.5]) for (const z of [-5.2, -4.4]) part(BALL, M.leaf, x, 10.7, z, 0.65, 1, 0.65);
  box(M.metal, 5.1, 10.65, -4.6, 2.8, 1.1, 2);
  for (const x of [4.3, 5.1, 5.9]) part(RING, M.dark, x, 11.23, -4.6, 0.6, 0.6, 0.6);

  // Styling chairs face the mirrors at the back wall; the central approach stays open.
  for (const x of [-5, -1, 3]) {
    box(M.wood, x, 0.91, -8.4, 2.85, 0.16, 1.0); solid(x, -8.4, 2.85, 1.0, 1.0);
    box(M.frame, x, 2.35, -9.03, 2.35, 2.55, 0.12); box(M.mirror, x, 2.35, -8.95, 2.1, 2.3, 0.04);
    for (const dx of [-1.08, 1.08]) box(evening, x + dx, 2.35, -8.9175, 0.045, 2.25, 0.025);
    for (const dx of [-0.7, 0, 0.7]) {
      part(CYLINDER, M.bottle, x + dx, 1.15, -8.2, 0.16, 0.36, 0.16);
      part(CYLINDER, M.ceramic, x + dx, 1.36, -8.2, 0.1, 0.08, 0.1);
    }
    box(M.dark, x + 0.38, 1.025, -8.05, 0.45, 0.04, 0.10);
    for (const dx of [-0.16, -0.08, 0, 0.08, 0.16]) box(M.dark, x + 0.38 + dx, 1.03, -7.97, 0.025, 0.04, 0.12);
    box(M.metal, x - 0.4, 1.03, -8.05, 0.4, 0.035, 0.035, 0.28);
    box(M.metal, x - 0.4, 1.031, -8.05, 0.4, 0.035, 0.035, -0.28);
    layer({ x, z: -8.3, w: 2.85, d: 1.1, minY: 1, maxY: 1.42 });
    named(`styling base ${x}`, CYLINDER, M.metal, x, 0.08, -5.4, 1.25, 0.16, 1.25);
    named(`styling lift ${x}`, CYLINDER, M.metal, x, 0.4, -5.4, 0.18, 0.65, 0.18);
    named(`styling seat ${x}`, BOX, M.leather, x, 0.8, -5.4, 1.4, 0.3, 1.3);
    named(`styling back ${x}`, BOX, M.leather, x, 1.35, -4.8, 1.4, 1.0, 0.22, 0, 0.1);
    for (const dx of [-0.72, 0.72]) {
      box(M.metal, x + dx, 1.04, -5.4, 0.08, 0.4, 0.08);
      box(M.leather, x + dx, 1.23, -5.4, 0.2, 0.1, 1.1);
    }
    for (const dx of [-0.35, 0.35]) named(`styling rail ${x} ${dx}`, BOX, M.metal, x + dx, 0.12, -4.675, 0.08, 0.08, 0.6);
    named(`styling footrest ${x}`, BOX, M.metal, x, 0.12, -4.36, 1.0, 0.08, 0.08);
    solid(x, -5.35, 1.65, 2.1, 1.85);
  }
  layer({ x: -1, z: -8.99, w: 11.1, d: 0.2, minY: 1.05, maxY: 3.7 });

  // The reception and waiting bench leave a direct line from the entrance to the aisle.
  box(M.wood, -5.8, 0.57, 3.0, 3.4, 1.14, 1.3); box(M.woodLight, -5.8, 1.16, 3.0, 3.5, 0.08, 1.4);
  for (const x of [-7.1, -6.7, -6.3, -5.9, -5.5, -5.1, -4.7]) box(M.copper, x, 0.58, 3.68, 0.08, 1.05, 0.04);
  box(M.dark, -5.8, 1.5, 2.95, 1.1, 0.55, 0.08); box(M.mirror, -5.8, 1.5, 3.0, 0.98, 0.43, 0.02);
  part(CYLINDER, M.ceramic, -4.7, 1.31, 3.1, 0.25, 0.22, 0.25);
  solid(-5.8, 3.0, 3.5, 1.4, 1.2); layer({ x: -5.8, z: 3.0, w: 1.2, d: 0.3, minY: 1.2, maxY: 1.8 });
  layer({ x: -4.7, z: 3.1, w: 0.25, d: 0.25, minY: 1.2, maxY: 1.42 });
  for (const x of [-7.2, -6.1, -5]) {
    box(M.wood, x, 0.28, 6.1, 0.12, 0.56, 0.7);
    box(M.cushion, x, 0.62, 6.1, 1.05, 0.18, 0.9); box(M.cushion, x, 1.05, 5.7, 1.05, 0.75, 0.16);
  }
  solid(-6.1, 6.05, 3.4, 1.1, 1.45);
  part(CYLINDER, M.woodLight, -2.8, 0.61, 4.6, 1.25, 0.12, 1.25);
  part(CYLINDER, M.frame, -2.8, 0.3, 4.6, 0.1, 0.6, 0.1);
  part(CYLINDER, M.frame, -2.8, 0.04, 4.6, 0.8, 0.08, 0.8);
  box(M.copper, -2.95, 0.69, 4.6, 0.46, 0.035, 0.32, 0.08);
  box(M.ceramic, -2.66, 0.72, 4.6, 0.42, 0.025, 0.3, -0.06);
  solid(-2.8, 4.6, 1.25, 1.25, 0.68); layer({ x: -2.8, z: 4.6, w: 0.9, d: 0.5, minY: 0.68, maxY: 0.74 });
  box(M.wood, -8.7, 1.6, -1.3, 0.7, 3.2, 3.4); solid(-8.7, -1.3, 0.7, 3.4, 3.2);
  for (const y of [0.7, 1.45, 2.2, 2.95]) {
    box(M.woodLight, -8.25, y, -1.3, 0.9, 0.07, 3.3);
    for (const z of [-2.3, -1.3, -0.3]) part(CYLINDER, M.bottle, -8.15, y + 0.2, z, 0.22, 0.4, 0.22);
  }
  layer({ x: -8.25, z: -1.3, w: 0.9, d: 3.4, minY: 0.7, maxY: 3.4 });
  part(CYLINDER, M.ceramic, -7.8, 0.32, -6.7, 1.1, 0.64, 1.1);
  for (const [dx, dz] of [[-0.3, -0.2], [0, 0.2], [0.3, -0.2]]) part(BALL, M.leaf, -7.8 + dx, 1.2, -6.7 + dz, 0.75, 1.35, 0.75);
  solid(-7.8, -6.7, 1.4, 1.4, 1.88);

  // Wash basin, reclined chair, faucet and hand-held shower are separate physical parts.
  box(M.wood, 6, 0.55, -1.4, 2.4, 1.1, 2.0);
  named('wash countertop', BOX, M.woodLight, 6, 1.12, -1.4, 2.5, 0.08, 2.1);
  named('wash basin', BASIN, M.ceramic, 6, 1.14, -1.4, 1, 1, 1);
  part(RING, M.ceramic, 6, 1.49, -1.4, 1.3, 1.3, 1.3);
  named('faucet stem', CYLINDER, M.metal, 6, 1.59, -2.05, 0.1, 0.95, 0.1);
  named('faucet arm', PIPE, M.metal, 6, 2.04, -1.73, 0.1, 0.1, 0.72);
  named('faucet nozzle', CYLINDER, M.metal, 6, 1.99, -1.4, 0.17, 0.16, 0.17);
  box(M.dark, 6.8, 1.25, -1.9, 0.25, 0.12, 0.4);
  solid(6, -1.4, 2.5, 2.1, 1.52); layer({ x: 6, z: -1.4, w: 1.45, d: 1.45, minY: 1.52, maxY: 1.56 });
  layer({ x: 6, z: -1.7, w: 0.2, d: 0.82, minY: 1.52, maxY: 2.1 });
  named('wash base', CYLINDER, M.metal, 6, 0.08, 1.1, 1.3, 0.16, 1.3);
  named('wash lift', CYLINDER, M.metal, 6, 0.38, 1.1, 0.2, 0.6, 0.2);
  named('wash seat', BOX, M.leather, 6, 0.76, 1.1, 1.45, 0.26, 1.5);
  named('wash back', BOX, M.leather, 6, 1.2, 0.42, 1.45, 0.9, 0.22, 0, -0.3);
  named('wash headrest', BOX, M.leather, 6, 1.47, -0.05, 1.1, 0.2, 0.8);
  for (const x of [5.25, 6.75]) box(M.leather, x, 1.04, 1.1, 0.16, 0.1, 1.3);
  solid(6, 0.7, 1.65, 2.3, 1.68);
  label('洗发护理 / WASH', 'PRESS E  ·  WATER DEMO', 6, 4.02, -9.06, 4.2, 0.6);
  layer({ x: 6, z: -9.06, w: 4.2, d: 0.08, minY: 3.72, maxY: 4.32 });
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.43, 32).rotateX(-Math.PI / 2), M.bulb);
  marker.name = 'LUME wash marker'; marker.position.set(3.75, 0.025, -1.4); group.add(marker);

  // A small striped pole and planters give the entrance a street identity.
  part(CYLINDER, M.frame, 8.45, 1.55, 9.68, 0.27, 3.1, 0.27);
  part(CYLINDER, M.ceramic, 8.45, 2.2, 9.68, 0.42, 1.6, 0.42);
  for (const y of [1.55, 1.95, 2.35, 2.75]) part(CYLINDER, M.copper, 8.45, y, 9.68, 0.44, 0.15, 0.44);
  part(BALL, M.metal, 8.45, 3.08, 9.68, 0.4, 0.4, 0.4); solid(8.45, 9.68, 0.5, 0.5, 3.3);
  for (const x of [-8.1, 8.1]) {
    box(M.wood, x, 0.32, 8.5, 1.3, 0.64, 1.1);
    for (const dx of [-0.34, 0, 0.34]) part(BALL, M.leaf, x + dx, 0.9, 8.5, 0.55, 0.9, 0.55);
    solid(x, 8.5, 1.3, 1.1, 1.35);
  }
  for (const x of [-6, -2, 2, 6]) for (const z of [-5, 0, 5]) {
    box(evening, x, 4.53, z, 1.5, 0.04, 0.12);
    layer({ x, z, w: 1.5, d: 0.12, minY: 4.51, maxY: 4.55 });
  }
  for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length); mesh.name = 'LUME architectural detail';
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix)); mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  }
  const light = new THREE.PointLight(0xffdcb6, 65, 23, 2); light.position.set(0, 4.3, 0); group.add(light);
  return { group, colliders, layerColliders, width: 20, depth: 21, height: 11.35,
    shelters: [ceiling, canopy, { ...upper, minY: 9.95 }].map(({ x, z, w, d, minY, maxY }) => ({ x, z, w, d, y: (minY + maxY) / 2, h: maxY - minY })),
    entrances: [{ axis: 'z', side: 1, offset: 9.2, width: 4.2 }],
    setNight(night) { evening.emissiveIntensity = 0.45 + night * 1.0; } };
}

export function nearLumeWash(position) {
  const x = LUME_SALON.x - position.x, z = LUME_SALON.z - position.z;
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.7 && Math.hypot(x - 3.75, z + 1.4) < 1.35;
}

export function createLumeActivity() {
  const group = new THREE.Group(); group.name = 'LUME simulated wash water';
  group.position.set(LUME_SALON.x, 0, LUME_SALON.z); group.rotation.y = Math.PI;
  const water = new THREE.MeshStandardMaterial({ color: 0x74c8cc, transparent: true, opacity: 0.72, roughness: 0.16 });
  const stream = new THREE.Mesh(CYLINDER, water); stream.name = 'LUME water stream';
  stream.position.set(6, 1.66, -1.4); stream.scale.set(0.055, 0.66, 0.055); group.add(stream);
  const surface = new THREE.Mesh(CYLINDER, water); surface.name = 'LUME water surface';
  surface.position.set(6, 1.33, -1.4); surface.scale.set(0.78, 0.025, 0.78); group.add(surface);
  const ripple = new THREE.Mesh(RING, M.ceramic); ripple.name = 'LUME wash ripple'; ripple.position.set(6, 1.35, -1.4); group.add(ripple);
  let running = false, time = 0;
  group.visible = false;
  return {
    group,
    hint(position) { return nearLumeWash(position) ? `洗发台 · 按 E ${running ? '关闭' : '启动'}水流（模拟）` : ''; },
    interact() { running = !running; return { message: running ? '洗发水流已开启（模拟）' : '洗发水流已关闭（模拟）' }; },
    update(delta, detailed) {
      time += delta; group.visible = running && detailed;
      ripple.scale.setScalar(0.25 + (time % 1) * 0.38);
    },
  };
}
