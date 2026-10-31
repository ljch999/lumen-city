import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const paint = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.68, roughness: 0.29 });
paint.userData.vehiclePaint = true;
const glass = new THREE.MeshStandardMaterial({ color: 0x8db8bd, metalness: 0.12, roughness: 0.2, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
glass.userData.vehicleGlass = true;
const dark = new THREE.MeshStandardMaterial({ color: 0x192832, metalness: 0.48, roughness: 0.42 });
const silver = new THREE.MeshStandardMaterial({ color: 0xa5b7b8, metalness: 0.8, roughness: 0.3 });
const rubber = new THREE.MeshStandardMaterial({ color: 0x181f22, roughness: 0.95 });
const lights = new THREE.MeshStandardMaterial({ color: 0xf3e9ce, emissive: 0x564a2c, emissiveIntensity: 0.5, roughness: 0.25 });
const tail = new THREE.MeshStandardMaterial({ color: 0xd84435, emissive: 0xb40000, emissiveIntensity: 0.45, roughness: 0.3 });
const amber = new THREE.MeshStandardMaterial({ color: 0xe6a640, emissive: 0x6a3904, emissiveIntensity: 0.35, roughness: 0.36 });
lights.userData.trafficLamp = 'head';
tail.userData.trafficLamp = 'tail';
amber.userData.trafficLamp = 'indicator';
const stripe = new THREE.MeshStandardMaterial({ color: 0xf0ae37, roughness: 0.44, metalness: 0.22 });

const WHEEL_RADIUS = 0.34;
export const TRAFFIC_WHEEL_TRACK = 0.8;
export const TRAFFIC_WHEEL_AXLES = [[-1.25, 1.25], [-1.13, 1.17], [-1.22, 1.34], [-1.25, 1.25], [-1.25, 1.25]];
const AXLES = { sedan: TRAFFIC_WHEEL_AXLES[0], hatchback: TRAFFIC_WHEEL_AXLES[1], service: TRAFFIC_WHEEL_AXLES[2], suv: TRAFFIC_WHEEL_AXLES[3], taxi: TRAFFIC_WHEEL_AXLES[4] };
const bodies = new Map();
let wheelPrototype;

function add(group, geometry, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  group.add(mesh);
  return mesh;
}

function box(group, material, size, position, rotation = [0, 0, 0]) {
  return add(group, new THREE.BoxGeometry(...size), material, ...position, ...rotation);
}

function rounded(group, material, size, radius, position) {
  return add(group, new RoundedBoxGeometry(...size, 2, radius), material, ...position);
}

function profile(group, material, points, width, bevel = 0.025, axles = []) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (const [z, y] of points.slice(1)) shape.lineTo(z, y);
  for (const z of [...axles].reverse()) {
    shape.lineTo(z + 0.42, WHEEL_RADIUS);
    shape.absarc(z, WHEEL_RADIUS, 0.42, 0, Math.PI, false);
  }
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, steps: 1, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: axles.length ? 12 : 4 });
  geometry.translate(0, 0, -(width - bevel * 2) / 2);
  geometry.rotateY(-Math.PI / 2);
  return add(group, geometry, material);
}

function sideWindow(group, side, points, x) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (const [z, y] of points.slice(1)) shape.lineTo(z, y);
  shape.closePath();
  const geometry = new THREE.ShapeGeometry(shape);
  geometry.rotateY(-Math.PI / 2);
  add(group, geometry, glass, side * x);
}

function windshield(group, zBottom, yBottom, zTop, yTop, width) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -width / 2, yBottom, zBottom, width / 2, yBottom, zBottom, width / 2, yTop, zTop,
    -width / 2, yBottom, zBottom, width / 2, yTop, zTop, -width / 2, yTop, zTop,
  ], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
  geometry.computeVertexNormals();
  add(group, geometry, glass);
}

function wheelWells(group, axles) {
  const shape = new THREE.Shape();
  shape.moveTo(-0.42, WHEEL_RADIUS);
  shape.absarc(0, WHEEL_RADIUS, 0.42, Math.PI, 0, true);
  shape.closePath();
  for (const side of [-1, 1]) for (const z of axles) {
    const geometry = new THREE.ShapeGeometry(shape, 12);
    geometry.rotateY(side * Math.PI / 2);
    add(group, geometry, dark, side * 0.48, 0, z);
  }
}

function combine(group) {
  group.updateMatrixWorld(true);
  const pieces = new Map();
  group.traverse((part) => {
    if (!part.isMesh) return;
    const geometry = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
    geometry.applyMatrix4(part.matrixWorld);
    if (!pieces.has(part.material)) pieces.set(part.material, []);
    pieces.get(part.material).push(geometry);
    part.geometry.dispose();
  });
  const result = new THREE.Group();
  for (const [material, components] of pieces) {
    const geometry = mergeGeometries(components);
    if (!geometry) throw new Error('无法合并交通车辆模型');
    for (const component of components) component.dispose();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    if (material === paint) mesh.userData.vehiclePaint = true;
    result.add(mesh);
  }
  return result;
}

function lamps(group, front, rear, bodyWidth) {
  const width = bodyWidth / 2;
  for (const side of [-1, 1]) {
    rounded(group, lights, [0.47, 0.105, 0.035], 0.018, [side * (width - 0.3), 0.68, front - 0.025]);
    rounded(group, tail, [0.43, 0.1, 0.035], 0.018, [side * (width - 0.29), 0.66, rear + 0.025]);
    rounded(group, amber, [0.13, 0.1, 0.035], 0.015, [side * (width - 0.09), 0.68, front - 0.05]);
    rounded(group, amber, [0.13, 0.1, 0.035], 0.015, [side * (width - 0.09), 0.66, rear + 0.05]);
  }
  rounded(group, dark, [1.05, 0.18, 0.045], 0.025, [0, 0.46, front - 0.025]);
  box(group, silver, [0.46, 0.08, 0.025], [0, 0.43, rear + 0.045]);
  box(group, dark, [bodyWidth - 0.08, 0.08, 0.07], [0, 0.35, front - 0.02]);
  box(group, dark, [bodyWidth - 0.08, 0.08, 0.07], [0, 0.35, rear + 0.02]);
}

function frontSeats(group, height = 0, shift = 0) {
  for (const x of [-0.4, 0.4]) {
    rounded(group, dark, [0.38, 0.52, 0.14], 0.025, [x, 1.12 + height, 0.38 + shift]);
    rounded(group, dark, [0.22, 0.16, 0.12], 0.02, [x, 1.41 + height, 0.38 + shift]);
  }
}

function details(group, length, roof, hatch = false) {
  const rear = length / 2, front = -rear;
  lamps(group, front, rear, 1.78);
  for (const side of [-1, 1]) {
    for (const z of hatch ? [-0.4, 0.46] : [-0.52, 0.55]) {
      rounded(group, silver, [0.026, 0.03, 0.2], 0.012, [side * 0.907, 0.82, z]);
    }
    rounded(group, paint, [0.15, 0.1, 0.22], 0.025, [side * 0.94, 1.04, -0.84]);
    box(group, dark, [0.018, 0.32, 0.045], [side * 0.817, 1.2, 0.04]);
    box(group, silver, [0.018, 0.018, 2.05], [side * 0.907, 0.46, 0]);
  }
  rounded(group, paint, [hatch ? 1.42 : 1.62, 0.065, hatch ? 1.52 : 1.24], 0.02, [0, roof, hatch ? 0.18 : 0]);
  frontSeats(group);
}

function makeSedan() {
  const group = new THREE.Group();
  profile(group, paint, [[-2.1, 0.34], [-2.1, 0.57], [-2.02, 0.76], [-1.55, 0.86], [-0.95, 0.91], [1.36, 0.9], [1.94, 0.78], [2.1, 0.58], [2.1, 0.34]], 1.78, 0.035, AXLES.sedan);
  wheelWells(group, AXLES.sedan);
  profile(group, glass, [[-1.28, 0.9], [-0.68, 1.39], [-0.52, 1.47], [0.53, 1.47], [0.68, 1.4], [1.38, 0.9]], 1.6);
  details(group, 4.2, 1.49);
  for (const side of [-1, 1]) {
    box(group, dark, [0.055, 0.78, 0.055], [side * 0.81, 1.15, -0.98], [0.886, 0, 0]);
    box(group, dark, [0.055, 0.86, 0.055], [side * 0.81, 1.15, 1.03], [-0.95, 0, 0]);
    box(group, dark, [0.055, 0.54, 0.07], [side * 0.83, 1.19, 0.04]);
    box(group, silver, [0.025, 0.022, 2.50], [side * 0.81, 0.91, 0.05]);
    box(group, dark, [0.025, 0.045, 1.12], [side * 0.81, 1.46, 0]);
    for (const z of [-0.72, 0.05, 0.76]) box(group, dark, [0.016, 0.24, 0.012], [side * 0.895, 0.73, z]);
    box(group, dark, [0.016, 0.025, 1.36], [side * 0.895, 0.53, 0]);
    for (const z of AXLES.sedan) {
      const arch = add(group, new THREE.TorusGeometry(0.42, 0.019, 4, 12, Math.PI), dark, side * 0.898, 0.34, z);
      arch.rotation.y = Math.PI / 2;
    }
    box(group, dark, [0.010, 0.012, 0.91], [side * 0.53, 0.853, -1.52], [-0.13, 0, 0]);
    box(group, dark, [0.53, 0.018, 0.035], [side * 0.34, 0.927, -1.25]);
    box(group, dark, [0.48, 0.28, 0.12], [side * 0.4, 1.02, 0.80]);
    box(group, dark, [0.18, 0.10, 0.10], [side * 0.4, 1.20, 0.80]);
  }
  box(group, dark, [1.65, 0.23, 0.016], [0, 0.67, -2.13]);
  box(group, lights, [0.71, 0.035, 0.025], [0, 0.70, -2.132]);
  for (const y of [0.41, 0.46, 0.51]) box(group, silver, [0.86, 0.008, 0.012], [0, y, -2.152]);
  box(group, silver, [0.20, 0.04, 0.015], [0, 0.70, -2.145]);
  box(group, tail, [0.67, 0.035, 0.025], [0, 0.66, 2.126]);
  box(group, dark, [0.57, 0.14, 0.018], [0, 0.49, 2.137]);
  box(group, silver, [0.40, 0.07, 0.02], [0, 0.49, 2.149]);
  return combine(group);
}

function makeHatchback() {
  const group = new THREE.Group();
  profile(group, paint, [[-1.91, 0.34], [-1.91, 0.57], [-1.81, 0.76], [-1.44, 0.87], [-0.94, 0.94], [1.43, 0.92], [1.8, 0.81], [1.91, 0.58], [1.91, 0.34]], 1.76, 0.035, AXLES.hatchback);
  wheelWells(group, AXLES.hatchback);
  profile(group, glass, [[-1.17, 0.92], [-0.62, 1.47], [-0.47, 1.56], [0.83, 1.56], [1.25, 1.48], [1.63, 0.92]], 1.58);
  details(group, 3.82, 1.58, true);
  for (const side of [-1, 1]) box(group, dark, [0.025, 0.5, 0.12], [side * 0.795, 1.2, 1.18], [-0.16, 0, 0]);
  rounded(group, dark, [1.31, 0.055, 0.16], 0.02, [0, 1.59, 1.06]);
  return combine(group);
}

function makeCitySuv() {
  const group = new THREE.Group();
  const body = new THREE.Shape();
  body.moveTo(-2.12, 0.34);
  for (const [z, y] of [[-2.12, 0.67], [-2.02, 0.86], [-1.52, 1.00], [-1.04, 1.08], [1.72, 1.08], [2.04, 0.96], [2.12, 0.72], [2.12, 0.34]]) body.lineTo(z, y);
  for (const z of [...AXLES.suv].reverse()) {
    body.lineTo(z + 0.42, 0.34);
    body.absarc(z, 0.34, 0.42, 0, Math.PI, false);
  }
  body.closePath();
  const shell = new THREE.ExtrudeGeometry(body, { depth: 1.77, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.035, bevelSegments: 2, curveSegments: 12 });
  shell.translate(0, 0, -0.885);
  shell.rotateY(-Math.PI / 2);
  add(group, shell, paint);
  wheelWells(group, AXLES.suv);
  profile(group, glass, [[-1.34, 1.05], [-0.75, 1.56], [-0.58, 1.67], [0.88, 1.67], [1.35, 1.57], [1.72, 1.05]], 1.64);
  lamps(group, -2.12, 2.12, 1.84);
  rounded(group, paint, [1.48, 0.07, 1.72], 0.025, [0, 1.70, 0.13]);
  frontSeats(group);
  for (const side of [-1, 1]) {
    box(group, dark, [0.026, 0.51, 0.08], [side * 0.83, 1.35, 0.02]);
    box(group, dark, [0.026, 0.48, 0.075], [side * 0.83, 1.34, 1.20], [-0.13, 0, 0]);
    for (const z of [-0.55, 0.55]) rounded(group, silver, [0.03, 0.035, 0.22], 0.012, [side * 0.932, 0.88, z]);
    rounded(group, paint, [0.16, 0.11, 0.24], 0.025, [side * 0.96, 1.15, -0.88]);
    box(group, dark, [0.04, 0.09, 1.82], [side * 0.935, 0.47, 0]);
    box(group, silver, [0.055, 0.06, 1.52], [side * 0.53, 1.76, 0.18]);
    for (const z of AXLES.suv) {
      const arch = add(group, new THREE.TorusGeometry(0.42, 0.025, 6, 18, Math.PI), dark, side * 0.925, 0.34, z);
      arch.rotation.y = Math.PI / 2;
    }
  }
  rounded(group, dark, [1.55, 0.12, 0.13], 0.03, [0, 1.72, 1.26]);
  box(group, dark, [1.30, 0.06, 0.04], [0, 1.05, 2.15]);
  return combine(group);
}

function makeCityTaxi() {
  const group = new THREE.Group();
  profile(group, paint, [[-2.08, 0.34], [-2.08, 0.61], [-1.98, 0.81], [-1.48, 0.91], [-0.98, 0.96], [1.34, 0.96], [1.91, 0.83], [2.08, 0.61], [2.08, 0.34]], 1.8, 0.035, AXLES.taxi);
  wheelWells(group, AXLES.taxi);
  profile(group, glass, [[-1.3, 0.94], [-0.76, 1.45], [-0.58, 1.54], [0.72, 1.54], [1.08, 1.43], [1.45, 0.94]], 1.62);
  lamps(group, -2.08, 2.08, 1.8);
  rounded(group, paint, [1.44, 0.065, 1.48], 0.02, [0, 1.56, 0.05]);
  frontSeats(group);
  for (const side of [-1, 1]) {
    box(group, dark, [0.025, 0.48, 0.065], [side * 0.82, 1.24, 0.02]);
    for (const z of [-0.52, 0.55]) rounded(group, silver, [0.03, 0.035, 0.2], 0.012, [side * 0.915, 0.86, z]);
    rounded(group, paint, [0.16, 0.1, 0.22], 0.025, [side * 0.95, 1.08, -0.88]);
    box(group, dark, [0.03, 0.07, 1.94], [side * 0.915, 0.46, 0]);
    for (let column = 0; column < 8; column += 1) for (let row = 0; row < 2; row += 1) {
      if ((column + row) % 2 === 0) box(group, dark, [0.016, 0.075, 0.11], [side * 0.908, 0.67 + row * 0.075, (column - 3.5) * 0.11]);
    }
  }
  rounded(group, dark, [1.05, 0.06, 0.4], 0.02, [0, 1.63, 0]);
  rounded(group, lights, [1.0, 0.22, 0.34], 0.035, [0, 1.77, 0]);
  const letters = [
    [[0, 0, 0.018, 0.13, 0], [0, 0.056, 0.13, 0.018, 0]],
    [[-0.035, 0, 0.018, 0.13, -0.42], [0.035, 0, 0.018, 0.13, 0.42], [0, -0.012, 0.07, 0.018, 0]],
    [[0, 0, 0.018, 0.15, -0.68], [0, 0, 0.018, 0.15, 0.68]],
    [[0, 0, 0.018, 0.13, 0], [0, 0.056, 0.09, 0.018, 0], [0, -0.056, 0.09, 0.018, 0]],
  ];
  for (const face of [-1, 1]) for (const [index, glyph] of letters.entries()) for (const [x, y, width, height, angle] of glyph) {
    box(group, dark, [width, height, 0.012], [face * (index - 1.5) * 0.2 + x, 1.77 + y, face * 0.177], [0, 0, angle]);
  }
  return combine(group);
}

function makeServiceVan() {
  const group = new THREE.Group();
  profile(group, paint, [[-2.08, 0.34], [-2.08, 0.59], [-1.96, 0.8], [-1.45, 0.89], [-1.06, 0.92], [1.89, 0.92], [2.08, 0.85], [2.08, 0.34]], 1.84, 0.035, AXLES.service);
  profile(group, paint, [[-0.3, 0.9], [-0.3, 1.71], [1.89, 1.71], [2.08, 1.62], [2.08, 0.9]], 1.84, 0.035);
  profile(group, paint, [[-1.06, 1.54], [-0.91, 1.71], [-0.3, 1.71], [-0.3, 1.54]], 1.84, 0.035);
  frontSeats(group, 0.1, -0.6);
  wheelWells(group, AXLES.service);
  lamps(group, -2.08, 2.08, 1.84);
  windshield(group, -1.49, 0.95, -1.08, 1.58, 1.45);
  for (const side of [-1, 1]) {
    box(group, paint, [0.13, 0.77, 0.14], [side * 0.86, 1.25, -1.27], [0.53, 0, 0]);
    box(group, paint, [0.12, 0.66, 0.12], [side * 0.86, 1.24, -0.31]);
    sideWindow(group, side, [[-1.4, 0.96], [-1.05, 1.53], [-0.36, 1.53], [-0.36, 0.96]], 0.928);
    box(group, stripe, [0.028, 0.15, 2.17], [side * 0.943, 0.78, 0.72]);
    box(group, dark, [0.025, 0.56, 0.032], [side * 0.945, 1.26, -0.26]);
    box(group, dark, [0.026, 0.74, 0.032], [side * 0.945, 1.25, 0.98]);
    rounded(group, silver, [0.026, 0.03, 0.2], 0.012, [side * 0.945, 0.91, -0.48]);
    rounded(group, paint, [0.17, 0.13, 0.26], 0.025, [side * 0.955, 1.12, -1.02]);
    rounded(group, dark, [0.03, 0.11, 0.54], 0.015, [side * 0.945, 0.51, 0.55]);
  }
  box(group, dark, [0.035, 0.93, 0.026], [0, 1.18, 2.12]);
  box(group, dark, [1.35, 0.03, 0.027], [0, 1.55, 2.12]);
  rounded(group, amber, [0.34, 0.12, 0.24], 0.035, [0, 1.8, -0.33]);
  return combine(group);
}

function makeWheel() {
  const group = new THREE.Group();
  const tireProfile = [
    [0.215, -0.125], [0.3, -0.121], [WHEEL_RADIUS, -0.085],
    [WHEEL_RADIUS, -0.04], [0.334, -0.036], [WHEEL_RADIUS, -0.032],
    [WHEEL_RADIUS, 0.032], [0.334, 0.036], [WHEEL_RADIUS, 0.04],
    [WHEEL_RADIUS, 0.085], [0.3, 0.121], [0.215, 0.125],
  ].map(([radius, width]) => new THREE.Vector2(radius, width));
  add(group, new THREE.LatheGeometry(tireProfile, 20), rubber, 0, 0, 0, 0, 0, Math.PI / 2);
  add(group, new THREE.CylinderGeometry(0.215, 0.215, 0.27, 20), silver, 0, 0, 0, 0, 0, Math.PI / 2);
  add(group, new THREE.CylinderGeometry(0.16, 0.16, 0.28, 20), dark, 0, 0, 0, 0, 0, Math.PI / 2);
  add(group, new THREE.CylinderGeometry(0.045, 0.045, 0.31, 12), silver, 0, 0, 0, 0, 0, Math.PI / 2);
  for (const side of [-1, 1]) for (let i = 0; i < 5; i += 1) {
    const angle = i * Math.PI * 2 / 5;
    for (const offset of [-0.07, 0.07]) {
      const spoke = angle + offset;
      box(group, silver, [0.014, 0.018, 0.16], [side * 0.148, Math.sin(spoke) * 0.093, Math.cos(spoke) * 0.093], [-spoke, 0, 0]);
    }
    box(group, dark, [0.01, 0.012, 0.012], [side * 0.158, Math.sin(angle) * 0.03, Math.cos(angle) * 0.03], [-angle, 0, 0]);
  }
  return combine(group);
}

export function createTrafficVehicle(type) {
  if (!bodies.has(type)) {
    const build = { sedan: makeSedan, hatchback: makeHatchback, service: makeServiceVan, suv: makeCitySuv, taxi: makeCityTaxi }[type];
    if (!build) throw new Error(`未知交通车型：${type}`);
    bodies.set(type, build());
  }
  if (!wheelPrototype) wheelPrototype = makeWheel();
  const positions = AXLES[type];
  const wheels = [];
  for (const [index, z] of positions.entries()) for (const x of [-TRAFFIC_WHEEL_TRACK, TRAFFIC_WHEEL_TRACK]) {
    const steer = new THREE.Group();
    const spin = new THREE.Group();
    steer.position.set(x, WHEEL_RADIUS, z);
    steer.add(spin);
    spin.add(wheelPrototype.clone());
    wheels.push({ group: steer, steer, spin, x, z, front: index === 0, radius: WHEEL_RADIUS });
  }
  return { body: bodies.get(type).clone(), wheels };
}
