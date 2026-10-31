import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const IRIS_OPTICS = { x: 382.5, z: 877.5, entranceX: 382.5, entranceZ: 868.25 };
export const IRIS_NAVIGATION_AREAS = [{ minX: 336, maxX: 384, minZ: 859, maxZ: 870 }];
export const IRIS_NAVIGATION_ROUTES = [[
  { x: 337.5, z: 867.25, height: 0 }, { x: 337.5, z: 860.5, height: 0 },
  { x: 382.5, z: 860.5, height: 0 }, { x: 382.5, z: 868.25, height: 0 },
]];

const roof = { x: 0, z: 0, w: 16.8, d: 16.8, minY: 4.375, maxY: 4.75 };
const canopy = { x: 0, z: 8.75, w: 7.2, d: 1.9, minY: 3.43, maxY: 3.68 };
const roofUnit = { x: -4.8, z: -3.8, w: 2.3, d: 1.6, minY: 4.72, maxY: 5.7 };
const toWorld = ({ x, z, w, d, minY, maxY }) => ({ minX: IRIS_OPTICS.x - x - w / 2, maxX: IRIS_OPTICS.x - x + w / 2,
  minZ: IRIS_OPTICS.z - z - d / 2, maxZ: IRIS_OPTICS.z - z + d / 2, minY, maxY });
export const IRIS_ROOFS = [roof, canopy].map(toWorld);
export const IRIS_ROOF_DETAILS = [roofUnit].map(toWorld);

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
const BALL = new THREE.SphereGeometry(0.5, 16, 12);
const RIM = new THREE.TorusGeometry(0.22, 0.022, 8, 32);
const LENS = new THREE.CircleGeometry(0.205, 32);
const M = {
  floor: new THREE.MeshStandardMaterial({ color: 0xd1c9b8, roughness: 0.9 }),
  seam: new THREE.MeshStandardMaterial({ color: 0x9c9a8e, roughness: 0.9 }),
  wall: new THREE.MeshStandardMaterial({ color: 0xe8e1d2, roughness: 0.84 }),
  stone: new THREE.MeshStandardMaterial({ color: 0xa89c85, roughness: 0.82 }),
  ink: new THREE.MeshStandardMaterial({ color: 0x233f49, metalness: 0.35, roughness: 0.44 }),
  bronze: new THREE.MeshStandardMaterial({ color: 0xb97f56, metalness: 0.55, roughness: 0.36 }),
  oak: new THREE.MeshStandardMaterial({ color: 0xb68961, roughness: 0.75 }),
  oakLight: new THREE.MeshStandardMaterial({ color: 0xd8b995, roughness: 0.76 }),
  pale: new THREE.MeshStandardMaterial({ color: 0xece9dc, roughness: 0.48 }),
  fabric: new THREE.MeshStandardMaterial({ color: 0x8c9b89, roughness: 0.95 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x303638, metalness: 0.4, roughness: 0.35 }),
  silver: new THREE.MeshStandardMaterial({ color: 0xc7d0ca, metalness: 0.75, roughness: 0.28 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xb3dcd8, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, roughness: 0.18 }),
  lens: new THREE.MeshStandardMaterial({ color: 0xb2e2df, transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false, roughness: 0.2 }),
  mirror: new THREE.MeshStandardMaterial({ color: 0xa9c8c4, metalness: 0.18, roughness: 0.24 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x688b6b, roughness: 0.9 }),
  light: new THREE.MeshStandardMaterial({ color: 0xffe9cb, emissive: 0xffbc7c, emissiveIntensity: 0.5 }),
};

function sign(title, subtitle, width, height) {
  const canvas = document.createElement('canvas'); canvas.height = 180; canvas.width = Math.ceil(180 * width / height);
  const context = canvas.getContext('2d'); if (!context) throw new Error(`眼镜店无法创建标识：${title}`);
  context.fillStyle = '#294a50'; context.fillRect(0, 0, canvas.width, canvas.height);
  context.textAlign = 'center'; context.fillStyle = '#f8f0df'; context.font = 'bold 72px sans-serif'; context.fillText(title, canvas.width / 2, 83);
  context.fillStyle = '#e4bd92'; context.font = '25px sans-serif'; context.fillText(subtitle, canvas.width / 2, 139);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
}

// Each lens overlaps the inner rim, the bridge joins both rims, and both temples meet their outer hinges.
function glasses(material, shape = 'round', withLenses = true) {
  const group = new THREE.Group(); group.name = `IRIS ${shape} glasses`;
  const add = (name, geometry, mat, x, y, z, w, h, d) => {
    const mesh = new THREE.Mesh(geometry, mat); mesh.name = `IRIS ${shape} ${name}`;
    mesh.position.set(x, y, z); mesh.scale.set(w, h, d); group.add(mesh); return mesh;
  };
  const oval = shape === 'oval' ? 0.72 : 1;
  for (const side of [-1, 1]) {
    if (shape === 'square') {
      if (withLenses) add(`lens ${side}`, BOX, M.lens, side * 0.245, 0, 0, 0.39, 0.34, 0.018);
      for (const y of [-0.18, 0.18]) add(`rim horizontal ${side} ${y}`, BOX, material, side * 0.245, y, 0, 0.43, 0.04, 0.05);
      for (const x of [-0.205, 0.205]) add(`rim vertical ${side} ${x}`, BOX, material, side * 0.245 + x, 0, 0, 0.04, 0.38, 0.05);
    } else {
      if (withLenses) add(`lens ${side}`, LENS, M.lens, side * 0.245, 0, 0, 1, oval, 1);
      add(`rim ${side}`, RIM, material, side * 0.245, 0, 0, 1, oval, 1);
    }
    add(`hinge ${side}`, BALL, material, side * 0.47, 0, 0, 0.075, 0.075, 0.075);
    add(`temple ${side}`, BOX, material, side * 0.47, 0, -0.26, 0.045, 0.045, 0.56);
    add(`tip ${side}`, BOX, material, side * 0.47, -0.045, -0.52, 0.07, 0.12, 0.08);
  }
  add('bridge', BOX, material, 0, 0, 0, 0.10, 0.045, 0.055);
  return group;
}

export function createIrisOptics() {
  const group = new THREE.Group(), colliders = [], layerColliders = [], batches = new Map(), anchor = new THREE.Object3D();
  group.name = 'IRIS neighborhood optics';
  const evening = M.light.clone();
  function part(geometry, material, x, y, z, w, h, d, rz = 0, rx = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry); if (!materials.has(material)) materials.set(material, []);
    anchor.position.set(x, y, z); anchor.rotation.set(rx, 0, rz); anchor.scale.set(w, h, d); anchor.updateMatrix();
    materials.get(material).push(anchor.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d, rz = 0, rx = 0) => part(BOX, material, x, y, z, w, h, d, rz, rx);
  function named(name, geometry, material, x, y, z, w, h, d) {
    const mesh = new THREE.Mesh(geometry, material); mesh.name = `IRIS ${name}`;
    mesh.position.set(x, y, z); mesh.scale.set(w, h, d); mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh); return mesh;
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
    const face = sign(title, subtitle, w, h); face.name = `IRIS sign ${title}`;
    face.position.set(x, y, z); face.rotation.y = angle; group.add(face);
  }

  box(M.floor, 0, -0.025, 0, 17.5, 0.05, 17.5);
  for (const x of [-6, -3, 0, 3, 6]) box(M.seam, x, 0.008, 0, 0.015, 0.01, 16);
  for (const z of [-6, -3, 0, 3, 6]) box(M.seam, 0, 0.013, z, 16, 0.01, 0.015);
  box(M.fabric, 0, 0.024, 5.65, 3.8, 0.012, 2.1);
  for (const x of [-1.7, 1.7]) box(M.bronze, x, 0.032, 5.65, 0.025, 0.006, 1.9);

  // Two glazed shopfront bays flank an unobstructed entrance.
  for (const x of [-5, 5]) {
    box(M.stone, x, 0.32, 8.1, 6.2, 0.64, 0.24); box(M.glass, x, 2.12, 8.1, 6.1, 3.0, 0.08);
    for (const dx of [-3.1, 0, 3.1]) box(M.ink, x + dx, 2.08, 8.1, 0.12, 4.15, 0.18);
    box(M.ink, x, 0.66, 8.11, 6.1, 0.1, 0.18);
    solid(x, 8.1, 6.2, 0.3, 4.4);
  }
  for (const x of [-1.9, 1.9]) {
    box(M.bronze, x, 1.72, 8.11, 0.11, 3.44, 0.21);
    layer({ x, z: 8.11, w: 0.11, d: 0.21, minY: 0, maxY: 3.44 });
  }
  box(M.ink, 0, 4.02, 8.12, 16.4, 0.85, 0.26);
  label('IRIS / 眼镜选配', 'EYEWEAR  ·  FIT  ·  EVERYDAY', 0, 4.05, 8.27, 11.6, 0.67);
  for (const x of [-7.22, -6.72]) part(RIM, M.bronze, x, 4.04, 8.28, 1, 1, 1);
  box(M.bronze, -6.97, 4.04, 8.28, 0.10, 0.045, 0.045);
  box(evening, 6.95, 4.04, 8.27, 1.4, 0.055, 0.025);
  layer({ x: 0, z: 8.12, w: 16.4, d: 0.38, minY: 3.59, maxY: 4.45 });
  box(M.bronze, 0, 3.57, 8.75, 7.2, 0.22, 1.9); box(evening, 0, 3.447, 8.75, 6.4, 0.025, 1.35);
  for (const side of [-1, 1]) {
    box(M.wall, side * 8.1, 0.39, 0, 0.24, 0.78, 16.2);
    box(M.glass, side * 8.1, 2.22, 0, 0.09, 2.9, 16.2);
    for (const z of [-8, -5.3, -2.65, 0, 2.65, 5.3, 8]) box(M.ink, side * 8.1, 2.23, z, 0.18, 4.45, 0.11);
    box(M.wall, side * 8.1, 4.08, 0, 0.24, 0.74, 16.2); solid(side * 8.1, 0, 0.3, 16.2, 4.45);
  }
  box(M.wall, 0, 2.225, -8.1, 16.2, 4.45, 0.24); solid(0, -8.1, 16.2, 0.4, 4.45);
  for (const x of [-7, -5, -3, -1, 1, 3, 5, 7]) box(M.stone, x, 2.2, -8.24, 0.1, 3.8, 0.06);
  label('IRIS / 邻里眼镜店', 'LOCAL OPTICS  ·  OPEN DAILY', 0, 3.5, -8.27, 8.8, 0.64, Math.PI);
  box(M.ink, 0, 4.585, 0, 16.8, 0.27, 16.8);
  box(M.wall, 0, 4.4275, 0, 16.1, 0.045, 16.1);
  for (const x of [-6, -3, 0, 3, 6]) box(M.bronze, x, 4.73, 0, 0.06, 0.025, 16.5);
  named('roof equipment', BOX, M.silver, -4.8, 5.185, -3.8, 2.3, 0.93, 1.6);
  for (const x of [-5.45, -4.8, -4.15]) part(CYLINDER, M.dark, x, 5.67, -3.8, 0.4, 0.04, 0.4);
  [roof, canopy, roofUnit].forEach(layer);

  // A long dispensing counter has a register, frame cases and a fitted work lamp.
  box(M.oak, -5.2, 0.52, 2.35, 3.5, 1.04, 1.45); named('counter top', BOX, M.oakLight, -5.2, 1.08, 2.35, 3.6, 0.08, 1.55);
  for (const x of [-6.65, -6.15, -5.65, -5.15, -4.65, -4.15, -3.65]) box(M.bronze, x, 0.52, 3.09, 0.055, 0.9, 0.035);
  box(M.dark, -5.8, 1.37, 2.28, 0.9, 0.5, 0.09); box(M.mirror, -5.8, 1.37, 2.34, 0.76, 0.36, 0.025);
  box(M.dark, -4.55, 1.17, 2.36, 0.5, 0.12, 0.28); box(M.pale, -4.1, 1.15, 2.2, 0.3, 0.12, 0.24);
  solid(-5.2, 2.35, 3.6, 1.55, 1.12); layer({ x: -5.2, z: 2.3, w: 2.9, d: 0.5, minY: 1.12, maxY: 1.63 });
  for (const x of [-6.4, -5.35, -4.3]) {
    box(M.oak, x, 0.29, 5.65, 0.11, 0.58, 0.85);
    box(M.fabric, x, 0.66, 5.65, 1.0, 0.18, 0.92); box(M.fabric, x, 1.05, 5.22, 1.0, 0.7, 0.14);
  }
  solid(-5.35, 5.6, 3.2, 1.05, 1.4);
  box(M.oakLight, -7.55, 2.2, -1.1, 0.7, 3.6, 4.8); solid(-7.55, -1.1, 0.75, 4.8, 4.0);
  for (const z of [-2.5, -1.1, 0.3]) for (const y of [1.0, 1.7, 2.4, 3.1]) {
    box(M.oak, -7.02, y, z, 0.4, 0.08, 1.1); box(M.pale, -7.0, y + 0.12, z, 0.27, 0.15, 0.75);
  }
  layer({ x: -7.0, z: -1.1, w: 0.5, d: 4.4, minY: 1, maxY: 3.4 });

  // Glasses are held by narrow supports on the rear display shelves.
  box(M.ink, -4.5, 2.15, -7.9, 5.8, 3.55, 0.12);
  for (const y of [0.9, 1.7, 2.5, 3.3]) {
    box(M.oakLight, -4.5, y, -7.45, 5.7, 0.09, 0.95);
    for (const x of [-6.65, -5.2, -3.75, -2.3]) {
      part(CYLINDER, M.bronze, x, y + 0.16, -7.37, 0.07, 0.3, 0.07);
      const square = y === 1.7;
      const frame = glasses((x + y) % 2 > 0 ? M.bronze : M.dark, square ? 'square' : 'round', false);
      frame.position.set(x, y + 0.31, -7.37); frame.scale.setScalar(0.55); group.add(frame);
      for (const side of [-1, 1]) part(square ? BOX : LENS, M.lens, x + side * 0.245 * 0.55, y + 0.31, -7.37,
        square ? 0.39 * 0.55 : 0.55, square ? 0.34 * 0.55 : 0.55, square ? 0.018 * 0.55 : 1);
    }
  }
  solid(-4.5, -7.5, 5.9, 1.2, 3.7);
  label('FRAME WALL / 镜架', 'A SELECTION FOR EVERY DAY', -4.5, 3.98, -7.82, 5.6, 0.45);
  layer({ x: -4.5, z: -7.82, w: 5.6, d: 0.04, minY: 3.755, maxY: 4.205 });

  // A glazed island holds additional frames; clear aisles remain on both sides.
  box(M.oak, -2.5, 0.46, -1.8, 1.8, 0.92, 3.3);
  box(M.oakLight, -2.5, 0.96, -1.8, 1.9, 0.08, 3.4);
  for (const x of [-3.4, -1.6]) {
    box(M.glass, x, 1.37, -1.8, 0.045, 0.78, 3.3);
    box(M.bronze, x, 1.78, -1.8, 0.06, 0.06, 3.4);
  }
  for (const z of [-3.45, -0.15]) {
    box(M.glass, -2.5, 1.37, z, 1.8, 0.78, 0.045);
    box(M.bronze, -2.5, 1.78, z, 1.85, 0.06, 0.06);
  }
  box(M.glass, -2.5, 1.79, -1.8, 1.8, 0.04, 3.3);
  for (const x of [-2.9, -2.1]) for (const z of [-2.7, -1.5]) {
    part(CYLINDER, M.bronze, x, 1.15, z, 0.07, 0.3, 0.07);
    const frame = glasses(M.dark, 'round', false); frame.position.set(x, 1.3, z); frame.scale.setScalar(0.5); group.add(frame);
    for (const side of [-1, 1]) part(LENS, M.lens, x + side * 0.245 * 0.5, 1.3, z, 0.5, 0.5, 1);
  }
  solid(-2.5, -1.8, 1.9, 3.4, 1.0); layer({ x: -2.5, z: -1.8, w: 1.9, d: 3.4, minY: 1, maxY: 1.82 });

  // The window table faces the street with individual supported frames and cases.
  box(M.oak, 5.9, 0.42, 6.25, 3.0, 0.84, 1.15); box(M.oakLight, 5.9, 0.88, 6.25, 3.1, 0.08, 1.25);
  for (const x of [5.0, 5.9, 6.8]) {
    part(CYLINDER, M.bronze, x, 1.08, 6.25, 0.07, 0.32, 0.07);
    const frame = glasses(M.bronze, 'round', false); frame.position.set(x, 1.24, 6.25); frame.scale.setScalar(0.55); group.add(frame);
    for (const side of [-1, 1]) part(LENS, M.lens, x + side * 0.245 * 0.55, 1.24, 6.25, 0.55, 0.55, 1);
  }
  solid(5.9, 6.25, 3.1, 1.25, 0.92); layer({ x: 5.9, z: 6.1, w: 2.8, d: 0.75, minY: 0.92, maxY: 1.4 });

  // Fitting desk and mirror are deliberately separate from the choice table.
  box(M.oak, 5.05, 0.46, -6.85, 4.3, 0.92, 1.5); box(M.oakLight, 5.05, 0.96, -6.85, 4.4, 0.08, 1.6);
  box(M.ink, 5.05, 2.35, -8.0, 3.2, 2.3, 0.12); box(M.mirror, 5.05, 2.35, -7.91, 2.95, 2.04, 0.04);
  for (const x of [3.55, 6.55]) box(evening, x, 2.35, -7.865, 0.055, 1.95, 0.025);
  box(M.dark, 4.2, 1.07, -6.65, 0.65, 0.12, 0.4); box(M.pale, 5.3, 1.05, -6.65, 0.7, 0.05, 0.45);
  part(CYLINDER, M.bronze, 6.25, 1.25, -6.85, 0.12, 0.5, 0.12); box(M.bronze, 6.05, 1.53, -6.85, 0.5, 0.08, 0.12);
  solid(5.05, -6.85, 4.4, 1.6, 1.05); layer({ x: 5.05, z: -7.95, w: 3.25, d: 0.25, minY: 1.2, maxY: 3.6 });
  part(CYLINDER, M.ink, 5.1, 0.06, -4.9, 1.05, 0.12, 1.05); part(CYLINDER, M.silver, 5.1, 0.35, -4.9, 0.13, 0.58, 0.13);
  box(M.fabric, 5.1, 0.71, -4.9, 1.2, 0.2, 1.1); box(M.fabric, 5.1, 1.17, -4.38, 1.2, 0.8, 0.16);
  solid(5.1, -4.85, 1.3, 1.3, 1.58);
  label('FRAME FIT / 选配区', 'PERSONAL FITTING  ·  SIMULATED', 5.05, 3.98, -7.96, 4.8, 0.42);

  // Oversized demonstration glasses rest on the central post; the three alternatives are in the activity group.
  named('choice plinth', BOX, M.oak, 3.1, 0.47, -0.7, 2.7, 0.94, 1.8);
  named('choice top', BOX, M.oakLight, 3.1, 0.98, -0.7, 2.8, 0.08, 1.9);
  named('choice support', CYLINDER, M.bronze, 3.1, 1.4, -0.7, 0.12, 0.8, 0.12);
  box(M.ink, 3.1, 0.55, 0.215, 2.45, 0.5, 0.04);
  label('CHOOSE YOUR FRAME', 'ENLARGED MODEL  ·  PRESS E', 3.1, 0.55, 0.24, 2.25, 0.35);
  solid(3.1, -0.7, 2.8, 1.9, 1.02); layer({ x: 3.1, z: -0.7, w: 1.1, d: 0.7, minY: 1.02, maxY: 2.05 });
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.43, 32).rotateX(-Math.PI / 2), M.light);
  marker.name = 'IRIS choice marker'; marker.position.set(3.1, 0.025, 1.2); group.add(marker);

  // Small street-side planters and ceiling light strips are within the lot and clear of the doorway.
  for (const x of [-7.3, 7.3]) {
    box(M.stone, x, 0.28, 8.35, 1.1, 0.56, 0.85);
    for (const dx of [-0.28, 0, 0.28]) part(BALL, M.leaf, x + dx, 0.82, 8.35, 0.5, 0.85, 0.5);
    solid(x, 8.35, 1.1, 0.85, 1.3);
  }
  for (const x of [-5.4, -1.8, 1.8, 5.4]) for (const z of [-5, 0, 5]) {
    box(evening, x, 4.3925, z, 1.4, 0.025, 0.12);
    layer({ x, z, w: 1.4, d: 0.12, minY: 4.38, maxY: 4.405 });
  }
  for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length); mesh.name = 'IRIS architectural detail';
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix)); mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  }
  const light = new THREE.PointLight(0xffddba, 58, 20, 2); light.position.set(0, 4.15, 0); group.add(light);
  return { group, colliders, layerColliders, width: 17.5, depth: 19.4, height: 5.7,
    shelters: [roof, canopy].map(({ x, z, w, d, minY, maxY }) => ({ x, z, w, d, y: (minY + maxY) / 2, h: maxY - minY })),
    entrances: [{ axis: 'z', side: 1, offset: 8.1, width: 3.8 }],
    setNight(night) { evening.emissiveIntensity = 0.5 + night * 1.1; } };
}

export function nearIrisChoice(position) {
  const x = IRIS_OPTICS.x - position.x, z = IRIS_OPTICS.z - position.z;
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.7 && Math.hypot(x - 3.1, z - 1.2) < 1.2;
}

export function createIrisActivity() {
  const group = new THREE.Group(); group.name = 'IRIS frame choice';
  group.position.set(IRIS_OPTICS.x, 0, IRIS_OPTICS.z); group.rotation.y = Math.PI;
  const frames = [glasses(M.dark, 'round'), glasses(M.bronze, 'square'), glasses(M.silver, 'oval')];
  frames.forEach((frame) => { frame.position.set(3.1, 1.8, -0.7); group.add(frame); });
  const names = ['圆框', '方框', '椭圆框']; let selected = 0;
  const sync = (detailed) => { frames.forEach((frame, index) => { frame.visible = detailed && index === selected; }); };
  sync(false);
  return {
    group,
    hint(position) { return nearIrisChoice(position) ? `选架台 · 按 E 切换款式（当前${names[selected]}）` : ''; },
    interact() { selected = (selected + 1) % frames.length; sync(true); return { message: `已选择${names[selected]}（模拟）` }; },
    update(delta, detailed) { sync(detailed); },
  };
}
