import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT, PLAYER_WALK_HEAD_ABOVE_EYE } from './flight-train-collision.js';

export const FORM_STUDIO = { x: 247.5, z: 832.5, entranceX: 247.5, entranceZ: 822.25 };
export const FORM_NAVIGATION_AREAS = [{ minX: 246, maxX: 294, minZ: 817, maxZ: 824 }];
export const FORM_NAVIGATION_ROUTES = [[
  { x: 247.5, z: 822.25, height: 0 }, { x: 247.5, z: 818.5, height: 0 },
  { x: 292.5, z: 818.5, height: 0 }, { x: 292.5, z: 822.75, height: 0 },
]];

const UPPER = 3.2, ROOF_HEIGHT = 7.6, RISE = 0.16, TREAD = 0.55;
const mezzanine = [
  { x: 0, z: -6.5, w: 18, d: 5, minY: 3.02, maxY: UPPER },
  { x: 6.15, z: 2, w: 5.7, d: 12, minY: 3.02, maxY: UPPER },
];
const roof = { x: 0, z: 0, w: 19.2, d: 18.8, minY: ROOF_HEIGHT, maxY: 7.86 };
const canopy = { x: -0.1, z: 9.7, w: 7.4, d: 1.6, minY: 3.72, maxY: 4.0 };
const roofStudio = { x: 5.1, z: -3.7, w: 5.7, d: 5.4, minY: 7.86, maxY: 9.13 };
const toWorld = ({ x, z, w, d, minY, maxY }) => ({
  minX: FORM_STUDIO.x - x - w / 2, maxX: FORM_STUDIO.x - x + w / 2,
  minZ: FORM_STUDIO.z - z - d / 2, maxZ: FORM_STUDIO.z - z + d / 2, minY, maxY,
});
export const FORM_ROOFS = [roof, canopy].map(toWorld);
export const FORM_SLABS = [...mezzanine, roof, canopy, roofStudio].map(toWorld);
export const FORM_PRINTER_EXCLUSION = toWorld({ x: 0, z: -1.2, w: 4.8, d: 4.8, minY: 0, maxY: 4.75 });

export function formSurface(x, z, referenceFeet) {
  if (Math.abs(x) > 9.1 || Math.abs(z) > 9.1) return 0;
  if (referenceFeet + PLAYER_EYE_HEIGHT + PLAYER_WALK_HEAD_ABOVE_EYE >= ROOF_HEIGHT) return null;
  const heights = [0];
  if (x >= -8.65 && x <= -6.15 && z >= -4 && z <= 7) {
    heights.push(Math.min(20, Math.floor((7 - z) / TREAD) + 1) * RISE);
  }
  if (mezzanine.some((slab) => Math.abs(x - slab.x) <= slab.w / 2 && Math.abs(z - slab.z) <= slab.d / 2)) heights.push(UPPER);
  const reachable = heights.filter((height) => height <= referenceFeet + 0.2 + 1e-6);
  return reachable.length ? Math.max(...reachable) : null;
}

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
const BALL = new THREE.SphereGeometry(0.5, 16, 12);
const PIPE = CYLINDER.clone().rotateX(Math.PI / 2);
const SPOOL = new THREE.CylinderGeometry(0.5, 0.5, 1, 12).rotateZ(Math.PI / 2);
const CABLE_SEGMENT = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const THREAD_RING = new THREE.TorusGeometry(0.043, 0.009, 4, 8).rotateX(Math.PI / 2);
const M = {
  floor: new THREE.MeshStandardMaterial({ color: 0xb7c4c2, roughness: 0.85 }),
  seam: new THREE.MeshStandardMaterial({ color: 0x839694, roughness: 0.85 }),
  stone: new THREE.MeshStandardMaterial({ color: 0xe0ddd1, roughness: 0.8 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x233d43, metalness: 0.55, roughness: 0.4 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x253d44, metalness: 0.7, roughness: 0.33 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xb8c9c4, metalness: 0.8, roughness: 0.27 }),
  copper: new THREE.MeshStandardMaterial({ color: 0xbc8052, metalness: 0.6, roughness: 0.4 }),
  oak: new THREE.MeshStandardMaterial({ color: 0xa57a56, roughness: 0.72 }),
  pale: new THREE.MeshStandardMaterial({ color: 0xd3ba92, roughness: 0.75 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xb9e0dd, transparent: true, opacity: 0.23, side: THREE.DoubleSide, depthWrite: false, roughness: 0.18 }),
  upperGlass: new THREE.MeshStandardMaterial({ color: 0x759da1, metalness: 0.45, roughness: 0.35 }),
  mint: new THREE.MeshStandardMaterial({ color: 0x83cfc0, roughness: 0.45 }),
  ink: new THREE.MeshStandardMaterial({ color: 0x27383b, roughness: 0.7 }),
  display: new THREE.MeshStandardMaterial({ color: 0x38535a, emissive: 0x0d2b30, emissiveIntensity: 0.25, roughness: 0.35 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf0eadb, roughness: 0.35 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x6b977a, roughness: 0.85 }),
  light: new THREE.MeshStandardMaterial({ color: 0xffefd6, emissive: 0xffc58d, emissiveIntensity: 0.5 }),
};

function label(title, subtitle, width, height) {
  const canvas = document.createElement('canvas'); canvas.height = 160; canvas.width = Math.ceil(160 * width / height);
  const ctx = canvas.getContext('2d'); if (!ctx) throw new Error(`制造工作室无法创建标识：${title}`);
  ctx.fillStyle = '#294950'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center'; ctx.fillStyle = '#f5f0df'; ctx.font = 'bold 52px sans-serif'; ctx.fillText(title, canvas.width / 2, 70);
  ctx.fillStyle = '#e3bb8e'; ctx.font = '22px sans-serif'; ctx.fillText(subtitle, canvas.width / 2, 124);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
}

export function createFormStudio() {
  const group = new THREE.Group(), colliders = [], layerColliders = [], batches = new Map(), anchor = new THREE.Object3D();
  group.name = 'FORM additive manufacturing studio';
  const evening = M.light.clone(), windowEvening = M.upperGlass.clone();
  windowEvening.emissive.setHex(0x9b7953); windowEvening.emissiveIntensity = 0;
  function part(geometry, material, x, y, z, w, h, d, rz = 0, rx = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry); if (!materials.has(material)) materials.set(material, []);
    anchor.position.set(x, y, z); anchor.rotation.set(rx, 0, rz); anchor.scale.set(w, h, d); anchor.updateMatrix();
    materials.get(material).push(anchor.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d, rz = 0, rx = 0) => part(BOX, material, x, y, z, w, h, d, rz, rx);
  function named(name, geometry, material, x, y, z, w, h, d) {
    const mesh = new THREE.Mesh(geometry, material); mesh.name = `FORM ${name}`;
    mesh.position.set(x, y, z); mesh.scale.set(w, h, d); mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh); return mesh;
  }
  function solid(x, z, w, d, top) {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      kind: 'building', cameraMaxY: top, flightMaxY: top, walkMaxY: top });
  }
  function layer({ x, z, w, d, minY, maxY }, kind = 'building') {
    layerColliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      minY, maxY, cameraMinY: minY, cameraMaxY: maxY, flightMaxY: maxY, kind });
  }
  function sign(title, subtitle, x, y, z, w, h, angle = 0) {
    const face = label(title, subtitle, w, h); face.name = `FORM sign ${title}`;
    face.position.set(x, y, z); face.rotation.y = angle; group.add(face);
  }

  // A double-height transparent atelier with an offset rooftop studio and cantilever canopy.
  box(M.floor, 0, -0.025, 0, 19, 0.05, 19);
  for (const x of [-8, -4, 0, 4, 8]) box(M.seam, x, 0.008, 0, 0.018, 0.01, 18);
  for (const z of [-8, -4, 0, 4, 8]) box(M.seam, 0, 0.013, z, 18, 0.01, 0.018);
  for (const x of [-5.7, 5.7]) {
    box(M.stone, x, 0.32, 9, 7.0, 0.64, 0.24);
    box(M.glass, x, 3.82, 9, 6.9, 6.35, 0.08);
    for (const dx of [-3.5, 0, 3.5]) box(M.frame, x + dx, 3.8, 9, 0.12, 7.6, 0.18);
    box(M.copper, x, 4.35, 9.08, 6.95, 0.1, 0.12);
    solid(x, 9, 7.0, 0.3, 7.6);
  }
  for (const x of [-2.2, 2.2]) {
    box(M.copper, x, 1.95, 9.02, 0.13, 3.9, 0.22);
    layer({ x, z: 9.02, w: 0.14, d: 0.25, minY: 0, maxY: 3.9 });
  }
  box(M.frame, 0, 5.75, 9, 4.4, 3.7, 0.2); box(M.upperGlass, 0, 5.7, 9.12, 4.1, 3.3, 0.04);
  layer({ x: 0, z: 9, w: 4.4, d: 0.25, minY: 3.9, maxY: 7.6 });
  box(M.dark, -1.8, 6.8, 9.16, 10.6, 0.95, 0.22);
  sign('FORM / 增材制造', 'PRINT  ·  MAKE  ·  SHARE', -1.8, 6.8, 9.3, 10, 0.72);
  layer({ x: -1.8, z: 9.16, w: 10.6, d: 0.28, minY: 6.3, maxY: 7.3 });
  box(M.copper, -0.1, 3.86, 9.7, 7.4, 0.28, 1.6);
  box(evening, -0.1, 3.704, 9.7, 6.5, 0.032, 1.1);
  for (const side of [-1, 1]) {
    box(M.stone, side * 9, 0.35, 0, 0.22, 0.7, 18);
    box(M.glass, side * 9, 3.8, 0, 0.09, 6.2, 18);
    box(M.dark, side * 9, 7.25, 0, 0.22, 0.7, 18);
    for (const z of [-8.9, -5.9, -2.9, 0.1, 3.1, 6.1, 8.9]) box(M.frame, side * 9, 3.8, z, 0.16, 7.6, 0.12);
    solid(side * 9, 0, 0.32, 18, 7.6);
  }
  box(M.stone, 0, 3.8, -9, 18, 7.6, 0.24); solid(0, -9, 18, 0.32, 7.6);
  box(M.dark, 0, 7.73, 0, 19.2, 0.26, 18.8);
  // Offset opaque rooftop volume gives the atelier a stepped, asymmetrical silhouette.
  named('rooftop studio', BOX, M.dark, 5.1, 8.455, -3.7, 5.5, 1.19, 5.2);
  for (const z of [-5.5, -3.7, -1.9]) box(windowEvening, 7.87, 8.45, z, 0.04, 0.75, 1.55);
  box(M.copper, 5.1, 9.08, -3.7, 5.7, 0.1, 5.4);
  for (const slab of [...mezzanine, roof, canopy, roofStudio]) layer(slab);
  for (const slab of mezzanine) box(M.stone, slab.x, (slab.minY + slab.maxY) / 2, slab.z, slab.w, slab.maxY - slab.minY, slab.d);
  // Gallery supports remain visible and meet the slab underside.
  for (const [x, z] of [[-4.2, -8.4], [3.7, -3.65], [3.7, 3.2], [8.4, 7.4]]) {
    named(`gallery column ${x} ${z}`, BOX, M.frame, x, 1.51, z, 0.22, 3.02, 0.22);
    solid(x, z, 0.26, 0.26, 3.02);
  }
  // One straight stair rises to the rear gallery; each tread has a matching surface and collision layer.
  for (let i = 0; i < 20; i += 1) {
    const top = (i + 1) * RISE, z = 7 - (i + 0.5) * TREAD;
    named(`stair tread ${i + 1}`, BOX, M.oak, -7.4, top / 2, z, 2.5, top, TREAD);
    box(M.steel, -7.4, top + 0.008, z + 0.23, 2.35, 0.016, 0.035);
    layer({ x: -7.4, z, w: 2.5, d: TREAD, minY: 0, maxY: top }, 'stair-step');
    if (i < 19) layer({ x: -6.05, z: z - TREAD / 2, w: 0.12, d: TREAD, minY: top + 0.88, maxY: top + 1.2 });
    if (i % 4 === 0 || i === 19) {
      named(`stair post ${i + 1}`, BOX, M.frame, -6.05, top + 0.48, z, 0.1, 0.96, 0.1);
      layer({ x: -6.05, z, w: 0.12, d: 0.12, minY: top, maxY: top + 0.96 });
    }
  }
  const handrail = named('stair handrail', BOX, M.frame, -6.05, 2.64, 1.5, 0.1, 0.1, Math.hypot(10.45, 3.04));
  handrail.rotation.x = Math.atan2(3.04, 10.45);
  for (const [x, z, w, d] of [[-1.35, -4.02, 9.7, 0.12], [3.3, 2, 0.12, 12], [6.15, 8, 5.7, 0.12]]) {
    box(M.glass, x, 3.78, z, w, 1.16, d); box(M.frame, x, 4.38, z, w, 0.08, d);
    layer({ x, z, w, d, minY: 3.2, maxY: 4.42 });
  }
  sign('UP / 制作展廊', 'MATERIALS  ·  PROTOTYPES', -7.4, 5.9, -8.86, 3.4, 0.55);
  layer({ x: -7.4, z: -8.86, w: 3.4, d: 0.08, minY: 5.62, maxY: 6.18 });

  // Full-scale gantry printer: solid base, build bed, upright rails and a moving print carriage.
  named('printer pedestal', BOX, M.dark, 0, 0.46, -1.2, 4.6, 0.92, 4.4);
  named('print bed', BOX, M.steel, 0, 1.02, -1.2, 3.7, 0.12, 3.55);
  for (const x of [-1.9, 1.9]) for (const z of [-2.9, 0.5]) {
    named(`printer upright ${x} ${z}`, BOX, M.frame, x, 2.51, z, 0.18, 3.18, 0.18);
    box(M.copper, x, 4.13, z, 0.26, 0.1, 0.26);
  }
  for (const z of [-2.9, 0.5]) box(M.frame, 0, 4.15, z, 3.9, 0.16, 0.18);
  for (const x of [-1.9, 1.9]) {
    named(`printer top rail ${x}`, BOX, M.frame, x, 4.15, -1.2, 0.18, 0.16, 3.4);
    named(`printer vertical guide ${x}`, BOX, M.steel, x, 2.54, -1.2, 0.08, 3.24, 0.08);
    const screwX = x < 0 ? -1.99 : 1.99;
    named(`printer lift motor ${x}`, BOX, M.dark, screwX, 1.04, -1.2, 0.25, 0.24, 0.25);
    named(`printer lift screw ${x}`, CYLINDER, M.steel, screwX, 2.64, -1.2, 0.08, 2.96, 0.08);
    for (let y = 1.24; y < 4.1; y += 0.24) part(THREAD_RING, M.frame, screwX, y, -1.2, 1, 1, 1);
  }
  solid(0, -1.2, 4.65, 4.45, 1.1);
  layer({ x: 0, z: -1.2, w: 4.65, d: 4.45, minY: 1.1, maxY: 4.3 });
  sign('ADDITIVE / 逐层成型', 'PRESS E AT CONSOLE  ·  SIMULATED', 0, 6.1, -8.86, 6.6, 0.58);
  layer({ x: 0, z: -8.86, w: 6.6, d: 0.08, minY: 5.81, maxY: 6.39 });

  // Standing console, small tools and sample materials remain clear of the entrance and stair approach.
  named('console base', BOX, M.dark, 4.6, 0.52, 4.5, 2.6, 1.04, 1.2);
  named('console top', BOX, M.pale, 4.6, 1.08, 4.5, 2.7, 0.08, 1.3);
  named('console screen support', BOX, M.steel, 4.6, 1.38, 4.32, 0.12, 0.55, 0.12);
  named('console screen', BOX, M.display, 4.6, 1.78, 4.32, 1.45, 0.75, 0.14);
  box(M.mint, 4.45, 2.04, 4.397, 0.95, 0.025, 0.01);
  box(M.copper, 4.6, 1.99, 4.397, 0.65, 0.02, 0.01);
  for (const x of [4.1, 4.35, 4.6, 4.85, 5.1]) part(PIPE, M.copper, x, 1.5, 4.41, 0.09, 0.09, 0.04);
  solid(4.6, 4.5, 2.7, 1.3, 1.12);
  layer({ x: 4.6, z: 4.4, w: 1.55, d: 0.35, minY: 1.12, maxY: 2.2 });
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.43, 32).rotateX(-Math.PI / 2), M.light);
  marker.name = 'FORM printer demonstration marker'; marker.position.set(2.55, 0.025, 4.5); group.add(marker);

  // Rear samples and material rolls are individually supported by shelves.
  named('sample cabinet', BOX, M.oak, 2.1, 0.48, -7.85, 4.4, 0.96, 1.0);
  named('sample shelf top', BOX, M.pale, 2.1, 0.99, -7.85, 4.5, 0.08, 1.1);
  for (const x of [0.7, 2.1, 3.5]) {
    part(CYLINDER, M.white, x, 1.16, -7.85, 0.7, 0.25, 0.7);
    part(CYLINDER, M.mint, x, 1.39, -7.85, 0.45, 0.21, 0.45);
    part(BALL, M.copper, x, 1.55, -7.85, 0.28, 0.18, 0.28);
  }
  solid(2.1, -7.85, 4.5, 1.1, 1.57);
  for (const [column, z] of [-1.6, 0, 1.6].entries()) {
    named(`material spool stand ${z}`, BOX, M.oak, 8.15, 1.1, z, 1.2, 2.2, 1.35);
    for (const [row, y] of [0.55, 1.25, 1.95].entries()) {
      named(`material spool ${z} ${y}`, SPOOL, [M.mint, M.pale, M.white][(column + row) % 3], 7.41, y, z, 0.25, 0.4, 0.4);
      for (const x of [7.28, 7.54]) part(SPOOL, M.steel, x, y, z, 0.03, 0.52, 0.52);
      named(`material spindle ${z} ${y}`, SPOOL, M.copper, 7.4, y, z, 0.3, 0.1, 0.1);
    }
    solid(8.01, z, 1.58, 1.4, 2.22);
  }
  // Upper display rail and long work table, all resting directly on the gallery slab.
  box(M.oak, 0.5, 3.64, -7.9, 5.4, 0.88, 1.25);
  box(M.pale, 0.5, 4.12, -7.9, 5.5, 0.08, 1.35);
  layer({ x: 0.5, z: -7.9, w: 5.5, d: 1.35, minY: 3.2, maxY: 4.18 });
  for (const x of [-1.5, 0, 1.5, 3]) {
    part(CYLINDER, M.white, x, 4.27, -7.9, 0.65, 0.22, 0.65);
    box(M.mint, x, 4.48, -7.9, 0.42, 0.2, 0.42);
  }
  layer({ x: 0.75, z: -7.9, w: 5.3, d: 0.75, minY: 4.16, maxY: 4.6 });
  for (const x of [-5, -2, 1, 4, 7]) for (const z of [-6.6, 0, 6.6]) {
    box(evening, x, 7.53, z, 1.4, 0.04, 0.11);
    layer({ x, z, w: 1.4, d: 0.11, minY: 7.51, maxY: 7.55 });
  }
  for (const x of [-8, 8]) {
    box(M.dark, x, 0.28, 8.4, 1.15, 0.56, 0.95);
    for (const dx of [-0.26, 0, 0.26]) part(BALL, M.leaf, x + dx, 0.82, 8.4, 0.5, 0.86, 0.5);
    solid(x, 8.4, 1.2, 1.0, 1.25);
  }
  for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length); mesh.name = 'FORM architectural detail';
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix)); mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  }
  const light = new THREE.PointLight(0xffe4be, 68, 22, 2); light.position.set(0, 6.9, 0); group.add(light);
  return { group, colliders, layerColliders, width: 19.2, depth: 21, height: 9.13,
    shelters: [roof, canopy].map(({ x, z, w, d, minY, maxY }) => ({ x, z, w, d, y: (minY + maxY) / 2, h: maxY - minY })),
    entrances: [{ axis: 'z', side: 1, offset: 9, width: 4.4 }],
    setNight(night) { evening.emissiveIntensity = 0.5 + night; windowEvening.emissiveIntensity = night * 0.5; } };
}

export function nearFormConsole(position) {
  const x = FORM_STUDIO.x - position.x, z = FORM_STUDIO.z - position.z;
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.7 && Math.hypot(x - 2.55, z - 4.5) < 1.3;
}

export function createFormActivity() {
  const group = new THREE.Group(); group.name = 'FORM simulated additive printer';
  group.position.set(FORM_STUDIO.x, 0, FORM_STUDIO.z); group.rotation.y = Math.PI;
  const product = new THREE.Mesh(new THREE.LatheGeometry([
    [0.0, 0], [0.55, 0], [0.58, 0.1], [0.46, 0.3], [0.4, 0.55], [0.55, 0.8], [0.42, 1.05], [0.5, 1.3], [0, 1.3],
  ].map(([x, y]) => new THREE.Vector2(x, y)), 32), M.mint);
  product.name = 'FORM simulated printed object'; product.position.set(0, 1.08, -1.2); group.add(product);
  const gantry = new THREE.Group(); gantry.name = 'FORM moving gantry'; gantry.position.set(0, 2.99, -1.2); group.add(gantry);
  const beam = new THREE.Mesh(BOX, M.steel); beam.name = 'FORM gantry beam'; beam.scale.set(3.8, 0.14, 0.14); gantry.add(beam);
  for (const x of [-1.9, 1.9]) {
    const bearing = new THREE.Mesh(BOX, M.frame); bearing.name = `FORM gantry bearing ${x}`;
    bearing.position.x = x; bearing.scale.set(0.28, 0.28, 0.3); gantry.add(bearing);
  }
  const head = new THREE.Group(); head.name = 'FORM print carriage'; gantry.add(head);
  const housing = new THREE.Mesh(BOX, M.dark); housing.name = 'FORM print head housing'; housing.position.y = -0.18; housing.scale.set(0.5, 0.36, 0.45); head.add(housing);
  const nozzle = new THREE.Mesh(CYLINDER, M.copper); nozzle.name = 'FORM print nozzle'; nozzle.position.y = -0.46; nozzle.scale.set(0.18, 0.22, 0.18); head.add(nozzle);
  const cable = new THREE.InstancedMesh(CABLE_SEGMENT, M.ink, 8); cable.name = 'FORM carriage cable';
  cable.instanceMatrix.setUsage(THREE.DynamicDrawUsage); cable.frustumCulled = false; gantry.add(cable);
  const anchor = new THREE.Object3D(), start = new THREE.Vector3(), end = new THREE.Vector3(), direction = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let cableHeadX;
  function cablePoint(t, point) {
    return point.set(THREE.MathUtils.lerp(-1.9, head.position.x, t), THREE.MathUtils.lerp(0.05, -0.05, t) + Math.sin(t * Math.PI) * 0.22, 0.23 * t);
  }
  function updateCable() {
    cablePoint(0, start);
    for (let i = 0; i < cable.count; i += 1) {
      cablePoint((i + 1) / cable.count, end);
      direction.copy(end).sub(start);
      const length = direction.length();
      anchor.position.copy(start).add(end).multiplyScalar(0.5);
      anchor.quaternion.setFromUnitVectors(up, direction.multiplyScalar(1 / length));
      anchor.scale.set(0.035, length + 0.006, 0.035); anchor.updateMatrix();
      cable.setMatrixAt(i, anchor.matrix); start.copy(end);
    }
    cable.instanceMatrix.needsUpdate = true;
    cableHeadX = head.position.x;
  }
  updateCable();
  const indicator = new THREE.Mesh(BOX, new THREE.MeshBasicMaterial({ color: 0x91efc5 }));
  indicator.name = 'FORM status light'; indicator.position.set(4.6, 1.8, 4.405); indicator.scale.set(0.95, 0.3, 0.02); group.add(indicator);
  let active = false, progress = 1;
  function sync(detailed) { group.visible = detailed; indicator.visible = active; }
  sync(false);
  return {
    group,
    hint(position) { return nearFormConsole(position) ? `打印台 · 按 E ${active ? '停止' : '启动'}模拟打印` : ''; },
    interact() { active = !active; if (active) progress = 0.05; sync(true); return { message: active ? '模拟打印已启动' : '模拟打印已停止' }; },
    update(delta, detailed) {
      if (active) progress = Math.min(1, progress + delta / 14);
      product.scale.y = progress; gantry.position.y = 1.69 + 1.3 * progress;
      head.position.x = active && progress < 1 ? Math.sin(progress * Math.PI * 16) * 1.2 : 0;
      if (detailed && head.position.x !== cableHeadX) updateCable();
      sync(detailed);
    },
  };
}
