import * as THREE from 'three';
import { PLAYER_EYE_HEIGHT } from './flight-train-collision.js';

export const CIRCUIT_WORKSHOP = { x: 292.5, z: 832.5, entranceX: 292.5, entranceZ: 822.75 };
export const CIRCUIT_NAVIGATION_AREAS = [
  { minX: 291, maxX: 339, minZ: 814, maxZ: 824 },
  { minX: 308.2, maxX: 310.8, minZ: 821, maxZ: 862 },
  { minX: 291, maxX: 311, minZ: 859, maxZ: 869 },
];
export const CIRCUIT_NAVIGATION_ROUTES = [
  [{ x: 292.5, z: 822.75, height: 0 }, { x: 292.5, z: 818.5, height: 0 },
    { x: 337.5, z: 818.5, height: 0 }, { x: 337.5, z: 822.25, height: 0 }],
  [{ x: 292.5, z: 822.75, height: 0 }, { x: 309.5, z: 822.75, height: 0 },
    { x: 309.5, z: 849.5, height: 0 }, { x: 309.5, z: 860.5, height: 0 },
    { x: 292.5, z: 860.5, height: 0 }, { x: 292.5, z: 867.25, height: 0 }],
];

const ceiling = { x: 0, z: 0, w: 18.6, d: 18.6, minY: 4.55, maxY: 4.8 };
const upper = { x: 0, z: 0, w: 18.7, d: 18.7, minY: 4.8, maxY: 10.15 };
const roof = { x: 0, z: 0, w: 19, d: 19, minY: 10.15, maxY: 10.39 };
const canopy = { x: 0, z: 9.65, w: 7, d: 1.7, minY: 3.52, maxY: 3.78 };
const hvac = { x: -4.9, z: -4.3, w: 3.0, d: 2.0, minY: 10.39, maxY: 11.4 };
const panels = [-2.0, 1.0, 4.0, 7.0].map((x) => ({ x, z: -3.0, w: 2.65, d: 5.0, minY: 10.39, maxY: 10.68 }));
const toWorld = ({ x, z, w, d, minY, maxY }) => ({
  minX: CIRCUIT_WORKSHOP.x - x - w / 2, maxX: CIRCUIT_WORKSHOP.x - x + w / 2,
  minZ: CIRCUIT_WORKSHOP.z - z - d / 2, maxZ: CIRCUIT_WORKSHOP.z - z + d / 2, minY, maxY,
});
export const CIRCUIT_ROOFS = [ceiling, canopy, roof].map(toWorld);
export const CIRCUIT_UPPER = [upper, hvac, ...panels].map(toWorld);

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
const BALL = new THREE.SphereGeometry(0.5, 16, 12);
const PIPE = CYLINDER.clone().rotateX(Math.PI / 2);
const M = {
  floor: new THREE.MeshStandardMaterial({ color: 0xc6c9c2, roughness: 0.82 }),
  seam: new THREE.MeshStandardMaterial({ color: 0x8d9c99, roughness: 0.8 }),
  wall: new THREE.MeshStandardMaterial({ color: 0xe4e3d8, roughness: 0.84 }),
  charcoal: new THREE.MeshStandardMaterial({ color: 0x263d45, metalness: 0.46, roughness: 0.48 }),
  upper: new THREE.MeshStandardMaterial({ color: 0x435960, metalness: 0.42, roughness: 0.47 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x243a40, metalness: 0.5, roughness: 0.4 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xb3c2c0, metalness: 0.72, roughness: 0.29 }),
  amber: new THREE.MeshStandardMaterial({ color: 0xd39154, metalness: 0.4, roughness: 0.42 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x96704e, roughness: 0.78 }),
  woodLight: new THREE.MeshStandardMaterial({ color: 0xbfa27d, roughness: 0.72 }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x343e3d, roughness: 0.75 }),
  green: new THREE.MeshStandardMaterial({ color: 0x266a58, roughness: 0.53 }),
  chip: new THREE.MeshStandardMaterial({ color: 0x1f292b, roughness: 0.6 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xb6dcd7, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false, roughness: 0.2 }),
  window: new THREE.MeshStandardMaterial({ color: 0x769fa4, metalness: 0.5, roughness: 0.28 }),
  solar: new THREE.MeshStandardMaterial({ color: 0x315c68, metalness: 0.4, roughness: 0.35 }),
  screen: new THREE.MeshStandardMaterial({ color: 0x162c33, emissive: 0x082329, emissiveIntensity: 0.25, roughness: 0.4 }),
  trace: new THREE.MeshStandardMaterial({ color: 0x9bbf75, metalness: 0.4, roughness: 0.45 }),
  light: new THREE.MeshStandardMaterial({ color: 0xffe9c9, emissive: 0xffc583, emissiveIntensity: 0.5 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x678b70, roughness: 0.86 }),
};

function label(title, detail, width, height) {
  const canvas = document.createElement('canvas'); canvas.height = 160; canvas.width = Math.ceil(160 * width / height);
  const ctx = canvas.getContext('2d'); if (!ctx) throw new Error(`电子工作室无法创建标识：${title}`);
  ctx.fillStyle = '#274750'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center'; ctx.fillStyle = '#f4f2df'; ctx.font = 'bold 52px sans-serif'; ctx.fillText(title, canvas.width / 2, 72);
  ctx.fillStyle = '#e5ba88'; ctx.font = '22px sans-serif'; ctx.fillText(detail, canvas.width / 2, 124);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
}

export function createCircuitWorkshop() {
  const group = new THREE.Group(), colliders = [], layerColliders = [], batches = new Map(), anchor = new THREE.Object3D();
  group.name = 'CIRCUIT electronics workshop';
  const evening = M.light.clone();
  const windowEvening = M.window.clone(); windowEvening.emissive.setHex(0xa17d4c); windowEvening.emissiveIntensity = 0;
  function part(geometry, material, x, y, z, w, h, d, rz = 0, rx = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry); if (!materials.has(material)) materials.set(material, []);
    anchor.position.set(x, y, z); anchor.rotation.set(rx, 0, rz); anchor.scale.set(w, h, d); anchor.updateMatrix();
    materials.get(material).push(anchor.matrix.clone());
  }
  const box = (material, x, y, z, w, h, d, rz = 0, rx = 0) => part(BOX, material, x, y, z, w, h, d, rz, rx);
  function named(name, geometry, material, x, y, z, w, h, d, rz = 0, rx = 0) {
    const mesh = new THREE.Mesh(geometry, material); mesh.name = `CIRCUIT ${name}`;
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
  function sign(title, detail, x, y, z, w, h, angle = 0) {
    const face = label(title, detail, w, h); face.name = `CIRCUIT sign ${title}`;
    face.position.set(x, y, z); face.rotation.y = angle; group.add(face);
  }

  box(M.floor, 0, -0.025, 0, 19.2, 0.05, 19.2);
  for (const x of [-8, -4, 0, 4, 8]) box(M.seam, x, 0.008, 0, 0.018, 0.01, 18);
  for (const z of [-8, -4, 0, 4, 8]) box(M.seam, 0, 0.013, z, 18, 0.01, 0.018);
  for (const x of [-5.65, 5.65]) {
    box(M.wall, x, 0.34, 9.0, 7.1, 0.68, 0.24);
    box(M.glass, x, 2.2, 9.0, 7.0, 3.05, 0.1);
    for (const dx of [-3.5, 0, 3.5]) box(M.frame, x + dx, 2.3, 9.0, 0.12, 4.6, 0.18);
    box(M.metal, x, 0.7, 9.05, 7.0, 0.08, 0.18);
    solid(x, 9.0, 7.1, 0.3, 4.6);
  }
  for (const x of [-2.1, 2.1]) { box(M.amber, x, 1.8, 9.0, 0.12, 3.6, 0.22); layer({ x, z: 9, w: 0.12, d: 0.22, minY: 0, maxY: 3.6 }); }
  box(M.charcoal, 0, 4.12, 9.0, 18.4, 0.96, 0.24);
  sign('CIRCUIT / 电子维修', 'REPAIR  ·  TEST  ·  REUSE', 0, 4.12, 9.15, 13.2, 0.76);
  layer({ x: 0, z: 9.0, w: 18.4, d: 0.3, minY: 3.62, maxY: 4.6 });
  box(M.amber, 0, 3.66, 9.65, 7, 0.24, 1.7); box(evening, 0, 3.532, 9.65, 6.2, 0.018, 1.3);
  for (const side of [-1, 1]) {
    box(M.wall, side * 9, 0.42, 0, 0.24, 0.84, 18);
    box(M.glass, side * 9, 2.32, 0, 0.1, 2.96, 18);
    for (const z of [-8.9, -5.9, -3, 0, 3, 5.9, 8.9]) box(M.frame, side * 9, 2.3, z, 0.18, 4.6, 0.12);
    solid(side * 9, 0, 0.35, 18, 4.6);
  }
  box(M.wall, 0, 2.3, -9, 18, 4.6, 0.24); solid(0, -9, 18, 0.3, 4.6);
  box(M.wall, 0, 4.675, 0, 18.6, 0.25, 18.6);
  named('upper body', BOX, M.upper, 0, 7.475, 0, 18.2, 5.35, 18.2);
  box(M.charcoal, 0, 10.27, 0, 19, 0.24, 19);
  for (const x of [-6.7, -3.35, 0, 3.35, 6.7]) {
    box(M.frame, x, 7.55, 9.16, 2.9, 3.25, 0.12);
    box(x === -3.35 || x === 3.35 ? windowEvening : M.window, x, 7.55, 9.25, 2.7, 3.05, 0.04);
    box(M.metal, x, 7.55, 9.285, 2.7, 0.07, 0.03);
    for (const dx of [-1.5, 1.5]) box(M.amber, x + dx, 7.55, 9.27, 0.09, 3.5, 0.12);
  }
  for (const side of [-1, 1]) for (const z of [-6.3, -2.1, 2.1, 6.3]) {
    box(M.frame, side * 9.16, 7.55, z, 0.12, 3.25, 3.7);
    box(side * z > 0 && Math.abs(z) === 2.1 ? windowEvening : M.window, side * 9.25, 7.55, z, 0.04, 3.05, 3.5);
    box(M.metal, side * 9.285, 7.55, z, 0.03, 0.07, 3.5);
  }
  for (const slab of [ceiling, upper, roof, canopy, hvac, ...panels]) layer(slab);
  named('roof ventilation', BOX, M.metal, -4.9, 10.85, -4.3, 3, 0.92, 2);
  for (const x of [-5.8, -4.9, -4.0]) part(CYLINDER, M.frame, x, 11.33, -4.3, 0.6, 0.04, 0.6);
  for (const panel of panels) {
    for (const dx of [-0.9, 0.9]) for (const dz of [-1.8, 1.8]) box(M.metal, panel.x + dx, 10.46, panel.z + dz, 0.1, 0.14, 0.1);
    box(M.solar, panel.x, 10.56, panel.z, 2.65, 0.06, 5.0);
    for (const dz of [-1.6, 0, 1.6]) box(M.metal, panel.x, 10.595, panel.z + dz, 2.55, 0.012, 0.018);
  }

  // Back workbench with independently modeled board, components, instruments and tools.
  named('repair bench cabinet', BOX, M.charcoal, -4.75, 0.5, -7.2, 7.0, 1.0, 1.8);
  named('repair bench top', BOX, M.woodLight, -4.75, 1.04, -7.2, 7.1, 0.08, 1.9);
  for (const x of [-7.8, -6.8, -5.8, -4.8, -3.8, -2.8, -1.8]) box(M.metal, x, 0.56, -6.28, 0.55, 0.06, 0.04);
  named('repair board', BOX, M.green, -6.4, 1.095, -7.05, 0.72, 0.03, 0.46);
  named('repair chip', BOX, M.chip, -6.4, 1.125, -7.05, 0.20, 0.03, 0.16);
  for (const dx of [-0.125, 0.125]) for (const dz of [-0.06, -0.03, 0, 0.03, 0.06]) box(M.metal, -6.4 + dx, 1.12, -7.05 + dz, 0.06, 0.015, 0.012);
  for (const [dx, dz, w, d] of [[-0.24,-0.16,0.18,0.012],[0.23,0.15,0.18,0.012],[-0.22,0.1,0.012,0.18],[0.24,-0.08,0.012,0.18]])
    box(M.trace, -6.4 + dx, 1.112, -7.05 + dz, w, 0.004, d);
  for (const [dx,dz] of [[-0.27,0.05],[0.27,-0.04],[-0.17,-0.14],[0.16,0.14]]) part(CYLINDER, M.amber, -6.4 + dx, 1.14, -7.05 + dz, 0.06, 0.06, 0.06);
  named('repair connector', BOX, M.metal, -6.08, 1.14, -7.05, 0.08, 0.06, 0.18);
  named('scope housing', BOX, M.charcoal, -3.25, 1.355, -7.38, 0.9, 0.55, 0.42);
  named('scope screen', BOX, M.screen, -3.36, 1.36, -7.166, 0.55, 0.32, 0.012);
  for (const y of [1.24, 1.30, 1.36, 1.42, 1.48]) box(M.trace, -3.36, y, -7.158, 0.51, 0.005, 0.004);
  for (const x of [-3.56, -3.46, -3.36, -3.26, -3.16]) box(M.trace, x, 1.36, -7.157, 0.005, 0.29, 0.004);
  const scopeWave = new THREE.Line(new THREE.BufferGeometry().setFromPoints([
    [-3.60,1.34],[-3.54,1.35],[-3.49,1.34],[-3.45,1.46],[-3.41,1.23],[-3.36,1.39],
    [-3.30,1.34],[-3.24,1.35],[-3.18,1.34],[-3.12,1.35],
  ].map(([x,y])=>new THREE.Vector3(x,y,-7.151))), new THREE.LineBasicMaterial({ color: 0xb2efba }));
  scopeWave.name = 'CIRCUIT oscilloscope waveform'; group.add(scopeWave);
  for (const y of [1.22, 1.34, 1.46]) part(PIPE, M.metal, -2.91, y, -7.15, 0.06, 0.06, 0.04);
  named('solder station', BOX, M.charcoal, -5.35, 1.17, -7.5, 0.42, 0.18, 0.3);
  box(M.window, -5.42, 1.18, -7.344, 0.16, 0.08, 0.015);
  part(PIPE, M.metal, -5.24, 1.17, -7.335, 0.06, 0.06, 0.035);
  named('solder handle', BOX, M.amber, -5.25, 1.105, -6.88, 0.05, 0.05, 0.20);
  named('solder tip', BOX, M.metal, -5.25, 1.105, -7.035, 0.02, 0.02, 0.13);
  const cable = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    [-5.16,1.14,-7.35], [-4.98,1.09,-7.20], [-4.94,1.09,-6.91], [-5.08,1.09,-6.76], [-5.25,1.105,-6.78],
  ].map(([x,y,z])=>new THREE.Vector3(x,y,z))), 32, 0.01, 6, false);
  named('solder cable', cable, M.rubber, 0, 0, 0, 1, 1, 1);
  named('multimeter', BOX, M.rubber, -4.48, 1.115, -6.88, 0.26, 0.07, 0.38);
  box(M.window, -4.48, 1.154, -6.96, 0.18, 0.008, 0.12);
  part(CYLINDER, M.metal, -4.48, 1.154, -6.79, 0.07, 0.008, 0.07);
  solid(-4.75, -7.2, 7.1, 1.9, 1.09);
  layer({ x: -4.55, z: -7.15, w: 5.4, d: 1.15, minY: 1.08, maxY: 2.21 });
  box(M.charcoal, -4.75, 3.4, -8.83, 7.1, 0.92, 0.12);
  sign('REPAIR BENCH / 维修工位', 'TOOLS  ·  CIRCUITS  ·  DIAGNOSTICS', -4.75, 3.4, -8.74, 6.8, 0.7);
  layer({ x: -4.75, z: -8.82, w: 7.1, d: 0.18, minY: 2.94, maxY: 3.86 });

  // Component storage: back panel, shelves, bins and labeled modules.
  box(M.wood, -8.48, 1.72, -1.0, 0.8, 3.44, 5.4); solid(-8.48, -1.0, 0.9, 5.4, 3.5);
  for (const y of [0.65, 1.4, 2.15, 2.9]) {
    box(M.woodLight, -7.95, y, -1.0, 1.0, 0.08, 5.2);
    for (const z of [-2.8,-1.6,-0.4,0.8]) {
      box(M.charcoal, -7.9, y + 0.18, z, 0.65, 0.28, 0.75);
      box(M.metal, -7.55, y + 0.18, z, 0.035, 0.08, 0.35);
    }
  }
  layer({ x: -7.95, z: -1.0, w: 1.05, d: 5.4, minY: 0.65, maxY: 3.25 });
  for (const x of [6.0, 7.15]) {
    box(M.wood, x, 0.28, 5.6, 0.12, 0.56, 0.85);
    box(M.rubber, x, 0.62, 5.6, 1.05, 0.18, 0.95);
    box(M.rubber, x, 1.05, 5.16, 1.05, 0.75, 0.16);
  }
  solid(6.58, 5.55, 2.3, 1.1, 1.45);

  // Demonstration platform, instrument mast and a supported display device.
  named('diagnostic cabinet', BOX, M.charcoal, 4.75, 0.5, -5.0, 4.6, 1.0, 2.0);
  named('diagnostic tabletop', BOX, M.woodLight, 4.75, 1.04, -5.0, 4.7, 0.08, 2.1);
  for (const x of [3.0, 3.6, 4.2, 4.8, 5.4, 6.0, 6.6]) box(M.amber, x, 0.52, -3.98, 0.07, 0.9, 0.04);
  named('diagnostic device base', BOX, M.rubber, 4.75, 1.14, -4.7, 1.95, 0.12, 1.2);
  named('diagnostic test board', BOX, M.green, 4.75, 1.22, -4.7, 0.72, 0.05, 0.46);
  named('diagnostic chip', BOX, M.chip, 4.75, 1.26, -4.7, 0.20, 0.03, 0.16);
  for (const dx of [-0.125, 0.125]) for (const dz of [-0.06, -0.03, 0, 0.03, 0.06]) box(M.metal, 4.75 + dx, 1.255, -4.7 + dz, 0.06, 0.015, 0.012);
  for (const [dx,dz] of [[-0.27,-0.14],[0.27,0.13],[-0.23,0.14],[0.23,-0.14]]) part(CYLINDER, M.amber, 4.75 + dx, 1.275, -4.7 + dz, 0.06, 0.06, 0.06);
  named('diagnostic connector', BOX, M.metal, 5.07, 1.275, -4.7, 0.08, 0.06, 0.18);
  named('diagnostic support', BOX, M.metal, 6.2, 1.54, -5.72, 0.12, 0.92, 0.12);
  named('diagnostic screen housing', BOX, M.frame, 5.5, 2.06, -5.72, 1.55, 1.0, 0.16);
  named('diagnostic screen face', BOX, M.screen, 5.5, 2.06, -5.645, 1.38, 0.83, 0.025);
  box(M.metal, 5.5, 1.6, -5.72, 1.55, 0.08, 0.2);
  for (const x of [4.95,5.2,5.45,5.7,5.95]) part(PIPE, M.amber, x, 1.68, -5.61, 0.08, 0.08, 0.04);
  solid(4.75, -5.0, 4.7, 2.1, 1.08);
  layer({ x: 5.25, z: -5.0, w: 3.0, d: 2.1, minY: 1.08, maxY: 2.56 });
  sign('TEST BENCH / 模拟检测', 'PRESS E  ·  SIMULATED', 4.75, 3.75, -8.84, 5.0, 0.62);
  layer({ x: 4.75, z: -8.85, w: 5.0, d: 0.12, minY: 3.44, maxY: 4.06 });
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.43, 32).rotateX(-Math.PI / 2), M.light);
  marker.name = 'CIRCUIT diagnostic marker'; marker.position.set(4.75, 0.025, -2.5); group.add(marker);

  for (const x of [-8.1, 8.1]) {
    box(M.charcoal, x, 0.3, 8.4, 1.25, 0.6, 1.0);
    for (const dx of [-0.3, 0, 0.3]) part(BALL, M.leaf, x + dx, 0.87, 8.4, 0.55, 0.95, 0.55);
    solid(x, 8.4, 1.3, 1.05, 1.35);
  }
  for (const x of [-6,-2,2,6]) for (const z of [-5,0,5]) {
    box(evening, x, 4.532, z, 1.5, 0.04, 0.12);
    layer({ x, z, w: 1.5, d: 0.12, minY: 4.512, maxY: 4.552 });
  }
  for (const [geometry, materials] of batches) for (const [material, matrices] of materials) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length); mesh.name = 'CIRCUIT architectural detail';
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix)); mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  }
  const light = new THREE.PointLight(0xffddb3, 62, 22, 2); light.position.set(0, 4.3, 0); group.add(light);
  return { group, colliders, layerColliders, width: 19.2, depth: 21, height: 11.4,
    shelters: [ceiling, canopy, roof].map(({ x, z, w, d, minY, maxY }) => ({ x, z, w, d, y: (minY + maxY) / 2, h: maxY - minY })),
    entrances: [{ axis: 'z', side: 1, offset: 9, width: 4.2 }],
    setNight(night) { evening.emissiveIntensity = 0.5 + night; windowEvening.emissiveIntensity = night * 0.6; } };
}

export function nearCircuitConsole(position) {
  const x = CIRCUIT_WORKSHOP.x - position.x, z = CIRCUIT_WORKSHOP.z - position.z;
  return Math.abs(position.y - PLAYER_EYE_HEIGHT) < 0.7 && Math.hypot(x - 4.75, z + 2.5) < 1.3;
}

export function createCircuitActivity() {
  const group = new THREE.Group(); group.name = 'CIRCUIT simulated diagnostic';
  group.position.set(CIRCUIT_WORKSHOP.x, 0, CIRCUIT_WORKSHOP.z); group.rotation.y = Math.PI;
  const glow = new THREE.MeshBasicMaterial({ color: 0x8de7c4 });
  const trace = new THREE.Group(); trace.name = 'CIRCUIT diagnostic trace';
  for (let i = 0; i < 12; i += 1) {
    const bar = new THREE.Mesh(BOX, glow); bar.scale.set(0.065, 0.035 + (i % 4) * 0.045, 0.014);
    bar.position.set(5.0 + i * 0.09, 2.0 + (i % 4) * 0.025, -5.622); trace.add(bar);
  }
  group.add(trace);
  const scan = new THREE.Mesh(BOX, glow); scan.name = 'CIRCUIT scan indicator';
  scan.scale.set(0.025, 0.018, 0.42); scan.position.set(4.43, 1.255, -4.7); group.add(scan);
  let active = false, time = 0;
  function sync(detailed) { group.visible = detailed && active; }
  sync(false);
  return {
    group,
    hint(position) { return nearCircuitConsole(position) ? `检测台 · 按 E ${active ? '停止' : '启动'}模拟检测` : ''; },
    interact() { active = !active; sync(true); return { message: active ? '模拟检测已启动' : '模拟检测已停止' }; },
    update(delta, detailed) {
      if (active) { time += delta; scan.position.x = 4.43 + (Math.sin(time * 1.7) + 1) * 0.32; }
      sync(detailed);
    },
  };
}
