import * as THREE from 'three';
import { createTrafficVehicle } from './traffic-vehicles.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const ROUND = new THREE.CylinderGeometry(0.5, 0.5, 1, 24);
const TRIANGLE = new THREE.BufferGeometry();
TRIANGLE.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0], 3));
TRIANGLE.computeVertexNormals();
const HALF = 12.5, WALL = 10.5, FLOOR = 0.1, EAVE = 6.1, RISE = 1.9, BAY = 7;
const M = {
  paving: new THREE.MeshStandardMaterial({ color: 0xaab6b1, roughness: 0.94 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xd0d6ce, roughness: 0.76 }),
  seam: new THREE.MeshStandardMaterial({ color: 0x9aaba8, roughness: 0.9 }),
  concrete: new THREE.MeshStandardMaterial({ color: 0x869b99, roughness: 0.84 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x31494e, roughness: 0.48, metalness: 0.48 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xb0bfba, roughness: 0.42, metalness: 0.66 }),
  roof: new THREE.MeshStandardMaterial({ color: 0x577174, roughness: 0.58, metalness: 0.34 }),
  solar: new THREE.MeshStandardMaterial({ color: 0x2c5365, roughness: 0.37, metalness: 0.4 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xb2dbd3, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, roughness: 0.22 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x27383e, roughness: 0.65, metalness: 0.22 }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x202b2d, roughness: 0.96 }),
  white: new THREE.MeshStandardMaterial({ color: 0xe1e6dc, roughness: 0.78 }),
  teal: new THREE.MeshStandardMaterial({ color: 0x45908d, roughness: 0.56 }),
  orange: new THREE.MeshStandardMaterial({ color: 0xd08e56, roughness: 0.7 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x658369, roughness: 1 }),
  screen: new THREE.MeshStandardMaterial({ color: 0x8cd9cf, emissive: 0x51beb1, emissiveIntensity: 0.3, roughness: 0.4 }),
  light: new THREE.MeshStandardMaterial({ color: 0xd9f5e9, emissive: 0x9ddfcd, emissiveIntensity: 0.2, roughness: 0.44 }),
};
let signMaterial;

export function setMobilityCenterLighting(night) {
  M.screen.emissiveIntensity = 0.3 + night * 0.9;
  M.light.emissiveIntensity = 0.2 + night * 1.0;
  if (signMaterial) signMaterial.emissiveIntensity = 0.12 + night * 0.75;
}

function builder(group) {
  const batches = new Map(), colliders = [], object = new THREE.Object3D();
  function part(geometry, material, x, y, z, w, h, d, rz = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const materials = batches.get(geometry);
    if (!materials.has(material)) materials.set(material, []);
    object.position.set(x, y, z);
    object.rotation.set(0, 0, rz);
    object.scale.set(w, h, d);
    object.updateMatrix();
    materials.get(material).push(object.matrix.clone());
  }
  const box = (m, x, y, z, w, h, d, rz = 0) => part(BOX, m, x, y, z, w, h, d, rz);
  const round = (m, x, y, z, w, h, d) => part(ROUND, m, x, y, z, w, h, d);
  const triangle = (m, x, y, z, w, h) => part(TRIANGLE, m, x, y, z, w, h, 1);
  const solid = (x, z, w, d, top) => colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, kind: 'building', cameraMaxY: top, flightMaxY: top });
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
  return { box, round, triangle, solid, finish };
}

function addSigns(group) {
  if (!signMaterial) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024; canvas.height = 192;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('出行体验中心无法创建标识：Canvas 2D 不可用');
    ctx.fillStyle = '#213e43'; ctx.fillRect(0, 0, 1024, 192);
    ctx.fillStyle = '#8de0ce'; ctx.fillRect(25, 25, 8, 142);
    ctx.font = 'bold 67px sans-serif'; ctx.fillText('MOTION LAB', 59, 91);
    ctx.fillStyle = '#dbe8dd'; ctx.font = '26px sans-serif';
    ctx.fillText('ELECTRIC MOBILITY  /  DESIGN  /  SERVICE', 62, 145);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    signMaterial = new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.12, roughness: 0.68 });
  }
  const geometry = new THREE.PlaneGeometry(7.2, 1.35);
  for (const side of [-1, 1]) {
    const sign = new THREE.Mesh(geometry, signMaterial);
    sign.name = 'mobility center sign';
    sign.position.set(0, 5.2, side * 10.62);
    sign.rotation.y = side < 0 ? Math.PI : 0;
    group.add(sign);
  }
}

function building(b) {
  b.box(M.paving, 0, 0.025, 0, 25, 0.05, 25);
  b.box(M.floor, 0, 0.07, 0, 21, 0.06, 21);
  for (const x of [-8.4, -4.2, 0, 4.2, 8.4]) b.box(M.seam, x, 0.103, 0, 0.025, 0.006, 20.8);
  for (const z of [-8.4, -4.2, 0, 4.2, 8.4]) b.box(M.seam, 0, 0.103, z, 20.8, 0.006, 0.025);
  for (const side of [-1, 1]) {
    b.box(M.glass, side * WALL, 3.1, 0, 0.1, 6, 21);
    b.box(M.concrete, side * WALL, 0.26, 0, 0.25, 0.5, 21);
    b.solid(side * WALL, 0, 0.25, 21, 6.2);
    for (const z of [-10.5, -7, -3.5, 0, 3.5, 7, 10.5]) b.box(M.frame, side * WALL, 3.1, z, 0.2, 6.1, 0.14);
    b.box(M.frame, side * WALL, 6.1, 0, 0.24, 0.22, 21.2);
    for (const x of [-6.5, 6.5]) {
      b.box(M.glass, x, 3.1, side * WALL, 8, 6, 0.1);
      b.box(M.concrete, x, 0.26, side * WALL, 8, 0.5, 0.24);
      b.solid(x, side * WALL, 8, 0.24, 8);
      for (const offset of [-4, -2, 0, 2, 4]) b.box(M.frame, x + offset, 3.1, side * WALL, 0.14, 6.1, 0.2);
    }
    b.box(M.frame, 0, 4.42, side * WALL, 5, 0.2, 0.24);
    b.box(M.glass, 0, 5.25, side * WALL, 5, 1.5, 0.1);
    b.box(M.frame, 0, 6.1, side * WALL, 21.2, 0.22, 0.24);
    b.box(M.roof, 0, 4.28, side * 11.5, 6.2, 0.18, 2.0);
    b.box(M.light, 0, 4.15, side * 12.3, 5.6, 0.07, 0.08);
  }
  const slope = Math.atan2(RISE, BAY), slopeLength = Math.hypot(BAY, RISE);
  for (let bay = 0; bay < 3; bay += 1) {
    const left = -WALL + bay * BAY, center = left + BAY / 2, middleY = EAVE + RISE / 2;
    b.box(M.roof, center, middleY, 0, slopeLength, 0.12, 21, -slope);
    b.box(M.glass, left, middleY, 0, 0.08, RISE, 21);
    b.box(M.frame, left, middleY, 0, 0.12, RISE, 0.12);
    for (const z of [-10.5, -5.25, 0, 5.25, 10.5]) {
      b.box(M.frame, center, middleY + 0.05, z, slopeLength, 0.16, 0.16, -slope);
      b.box(M.frame, left, middleY, z, 0.14, RISE, 0.12);
    }
    for (const z of [-10.51, 10.51]) b.triangle(M.glass, center, middleY, z, BAY, RISE);
    for (const z of [-7, -3.5, 0, 3.5, 7]) {
      b.box(M.solar, center, middleY + 0.12, z, slopeLength - 0.8, 0.06, 2.9, -slope);
      b.box(M.light, center, EAVE + 0.22, z, 5.6, 0.05, 0.12);
    }
  }
}

function furnishings(b, group) {
  for (const side of [-1, 1]) {
    const x = side * 6;
    b.box(M.dark, x, 0.13, -1.7, 3.4, 0.06, 5.1);
    b.box(M.metal, x, 0.17, -1.7, 3.05, 0.04, 4.75);
    b.solid(x, -1.7, 3.4, 5.1, 1.9);
    const model = createTrafficVehicle(side < 0 ? 'sedan' : 'hatchback');
    const car = new THREE.Group();
    const paint = new THREE.MeshStandardMaterial({ color: side < 0 ? 0x4b9c9a : 0xb97855, metalness: 0.62, roughness: 0.3 });
    model.body.traverse((object) => { if (object.isMesh && object.userData.vehiclePaint) object.material = paint; });
    car.add(model.body, ...model.wheels.map((wheel) => wheel.group));
    car.name = side < 0 ? 'electric sedan exhibit' : 'electric hatchback exhibit';
    car.position.set(x, 0.2, -1.7);
    group.add(car);
    b.box(M.frame, side * 3.25, 0.63, 0.6, 0.45, 1.05, 0.5);
    b.box(M.screen, side * 3.25, 1.22, 0.6, 0.65, 0.12, 0.65, side * 0.12);
    b.solid(side * 3.25, 0.6, 0.65, 0.65, 1.3);
  }
  // The reception desk and workshop are separate from the central through aisle.
  b.box(M.frame, -6.3, 0.72, 7.2, 5.3, 1.25, 1.25);
  b.box(M.white, -6.3, 1.38, 7.2, 5.45, 0.1, 1.4);
  b.box(M.screen, -6.5, 1.65, 7.15, 0.8, 0.45, 0.1);
  b.box(M.light, -6.3, 0.93, 6.53, 3.4, 0.08, 0.04);
  b.solid(-6.3, 7.2, 5.45, 1.4, 1.43);
  b.box(M.dark, 6.0, 0.68, -8.75, 6.3, 1.2, 1.2);
  b.box(M.metal, 6.0, 1.31, -8.75, 6.5, 0.1, 1.35);
  b.box(M.frame, 6.0, 2.55, -10.32, 6.5, 1.8, 0.12);
  for (const [x, y, w, h] of [[3.5, 2.6, 0.15, 1.2], [4.1, 2.6, 0.15, 1.2], [5, 2.7, 0.6, 0.12], [6, 2.7, 0.6, 0.12], [7, 2.7, 0.6, 0.12], [8.1, 2.6, 0.18, 1.2]]) {
    b.box(M.metal, x, y, -10.22, w, h, 0.08);
  }
  b.box(M.orange, 7.8, 1.62, -8.75, 0.9, 0.55, 0.55);
  b.box(M.dark, 7.8, 1.92, -8.75, 0.55, 0.08, 0.2);
  b.solid(6.0, -8.75, 6.5, 1.35, 1.36);
  for (const x of [3.9, 5.3, 6.7]) {
    b.round(M.rubber, x, 0.72, -7.75, 1.15, 0.24, 1.15);
    b.round(M.metal, x, 0.85, -7.75, 0.66, 0.03, 0.66);
    b.solid(x, -7.75, 1.15, 1.15, 0.88);
  }
  // Battery cross-section and charging post show what the center works on.
  b.box(M.dark, -6.5, 1.15, -8.9, 5.2, 2, 1.2);
  b.box(M.screen, -6.5, 1.65, -8.24, 4.8, 0.7, 0.08);
  for (let i = 0; i < 8; i += 1) b.box(i % 2 ? M.teal : M.white, -8.4 + i * 0.54, 0.82, -8.23, 0.42, 0.68, 0.08);
  b.solid(-6.5, -8.9, 5.2, 1.2, 2.15);
  b.box(M.white, 7.5, 0.9, 7.3, 0.8, 1.6, 0.7);
  b.box(M.screen, 7.5, 1.25, 6.92, 0.52, 0.55, 0.08);
  b.box(M.dark, 8.0, 0.9, 7.3, 0.12, 1.1, 0.15);
  b.solid(7.5, 7.3, 1.1, 0.75, 1.7);
  for (const x of [-9.2, 9.2]) for (const z of [-9.3, 9.3]) {
    b.round(M.white, x, 0.5, z, 1.0, 0.8, 1.0);
    b.round(M.leaf, x, 1.15, z, 1.05, 0.8, 1.05);
    b.solid(x, z, 1.05, 1.05, 1.55);
  }
}

export function mobilityCenterGround(x, z) {
  if (Math.abs(x) > HALF || Math.abs(z) > HALF) return null;
  return Math.abs(x) <= WALL && Math.abs(z) <= WALL ? FLOOR : 0.05;
}

function shelters() {
  const parts = [];
  for (let bay = 0; bay < 3; bay += 1) for (let step = 0; step < 14; step += 1) {
    const left = -WALL + bay * BAY + step * BAY / 14;
    const top = EAVE + RISE * (1 - step / 14) + 0.06;
    parts.push({ x: left + BAY / 28, y: top / 2, z: 0, w: BAY / 14, h: top, d: 21 });
  }
  for (const side of [-1, 1]) parts.push({ x: 0, y: 2.185, z: side * 11.5, w: 6.2, h: 4.37, d: 2 });
  return parts;
}

export function createMobilityCenter() {
  const group = new THREE.Group();
  group.name = 'Motion Lab Mobility Center';
  const b = builder(group);
  building(b);
  furnishings(b, group);
  addSigns(group);
  const light = new THREE.PointLight(0xc9f4e4, 65, 27, 2);
  light.name = 'mobility center light';
  light.position.set(0, 5.6, 0);
  group.add(light);
  const routes = [
    [{ x: 0, z: 15.5 }, { x: 0, z: 5.5 }, { x: -3, z: 5.5 }, { x: -3, z: 2 }],
    [{ x: 0, z: -15.5 }, { x: 0, z: -6 }, { x: 3, z: -6 }, { x: 3, z: -2 }],
  ].map((points) => ({ points, capacity: 1, pauseEnd: 7 }));
  const entrances = [-1, 1].map((side) => ({ axis: 'z', side, offset: WALL, width: 4.8 }));
  return { group, colliders: b.finish(), routes, entrances, shelters: shelters(), width: 25, depth: 25, height: 8.2 };
}

export function createMobilityRoofProxyGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.5, -0.5); shape.lineTo(0.5, -0.5); shape.lineTo(-0.5, 0.5); shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
  geometry.translate(0, 0, -0.5);
  return geometry;
}

export function createMobilityCenterProxy() {
  const part = (shape, palette, x, y, z, w, h, d) => ({ shape, palette, x, y, z, w, h, d });
  return [
    part('box', 'forecourt', 0, 0.025, 0, 25, 0.05, 25),
    part('box', 'glass', 0, 3.05, 0, 21, 6.1, 21),
    ...[0, 1, 2].map((bay) => part('sawtooth', 'roof', -WALL + bay * BAY + BAY / 2, EAVE + RISE / 2, 0, BAY, RISE, 21)),
    ...[-1, 1].map((side) => part('box', 'innovationAccent', 0, 4.2, side * 11.5, 6.2, 0.15, 2)),
  ];
}
