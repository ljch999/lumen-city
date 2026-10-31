import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const PLAYER_CAR_WHEEL_RADIUS = 0.38;
export const PLAYER_CAR_AXLE_OFFSET = 1.36;

const M = {
  paint: new THREE.MeshStandardMaterial({ color: 0x39828a, metalness: 0.58, roughness: 0.28 }),
  accent: new THREE.MeshStandardMaterial({ color: 0x23515a, metalness: 0.42, roughness: 0.44 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x1b333b, metalness: 0.35, roughness: 0.2 }),
  windows: new THREE.MeshStandardMaterial({ color: 0x8db8bd, metalness: 0.12, roughness: 0.2, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }),
  trim: new THREE.MeshStandardMaterial({ color: 0x1c272d, metalness: 0.32, roughness: 0.43 }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x151a1c, roughness: 0.96 }),
  rubberEdge: new THREE.MeshStandardMaterial({ color: 0x252c2e, roughness: 0.82 }),
  rim: new THREE.MeshStandardMaterial({ color: 0xb9c5c4, metalness: 0.75, roughness: 0.3 }),
  rimDark: new THREE.MeshStandardMaterial({ color: 0x46575a, metalness: 0.7, roughness: 0.42 }),
  headlight: new THREE.MeshStandardMaterial({ color: 0xe6f9f5, emissive: 0xa1dfdb, emissiveIntensity: 0.8 }),
  taillight: new THREE.MeshStandardMaterial({ color: 0xe45b50, emissive: 0xbd211c, emissiveIntensity: 0.7 }),
  plate: new THREE.MeshStandardMaterial({ color: 0xe6e8df, roughness: 0.7 }),
};

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const ROUNDED = new RoundedBoxGeometry(1, 1, 1, 3, 0.12);
const TIRE = new THREE.CylinderGeometry(PLAYER_CAR_WHEEL_RADIUS, PLAYER_CAR_WHEEL_RADIUS, 0.25, 32);
const SIDEWALL = new THREE.TorusGeometry(0.325, 0.055, 10, 32);
const RIM = new THREE.CylinderGeometry(0.253, 0.253, 0.035, 32);
const RIM_EDGE = new THREE.TorusGeometry(0.238, 0.012, 8, 32);
const HUB = new THREE.CylinderGeometry(0.062, 0.062, 0.045, 20);
const spokeShape = new THREE.Shape();
spokeShape.moveTo(-0.016, 0.055);
spokeShape.lineTo(-0.030, 0.225);
spokeShape.lineTo(0.025, 0.225);
spokeShape.lineTo(0.016, 0.055);
spokeShape.closePath();
const SPOKE = new THREE.ExtrudeGeometry(spokeShape, { depth: 0.025, bevelEnabled: false });
SPOKE.translate(0, 0, -0.0125);
SPOKE.rotateY(Math.PI / 2);

function add(group, geometry, material, name, position, scale = [1, 1, 1], rotation = [0, 0, 0]) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  mesh.rotation.set(...rotation);
  group.add(mesh);
  return mesh;
}

function box(group, material, name, x, y, z, width, height, depth, rounded = false) {
  return add(group, rounded ? ROUNDED : UNIT_BOX, material, name, [x, y, z], [width, height, depth]);
}

function bar(group, material, name, from, to, diameter) {
  const start = new THREE.Vector3(...from), end = new THREE.Vector3(...to);
  const vector = end.clone().sub(start);
  const mesh = add(group, CYLINDER, material, name, start.clone().add(end).multiplyScalar(0.5).toArray(), [diameter, vector.length(), diameter]);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vector.normalize());
  return mesh;
}

function interpolate(z, points) {
  for (let i = 1; i < points.length; i += 1) {
    if (z <= points[i][0]) {
      const [z0, v0] = points[i - 1], [z1, v1] = points[i];
      const t = (z - z0) / (z1 - z0);
      const eased = t * t * (3 - 2 * t);
      return v0 + (v1 - v0) * eased;
    }
  }
  return points[points.length - 1][1];
}

const WIDTH = [[-2.18, 0.88], [-1.9, 0.91], [-1.36, 0.96], [-0.4, 0.94], [0.6, 0.95], [1.36, 0.97], [1.9, 0.91], [2.18, 0.88]];
const BELT = [[-2.18, 0.74], [-1.8, 0.88], [-1.1, 0.95], [0, 0.94], [1.2, 0.95], [1.8, 0.87], [2.18, 0.75]];

function wheelOpening(z) {
  for (const center of [-PLAYER_CAR_AXLE_OFFSET, PLAYER_CAR_AXLE_OFFSET]) {
    const distance = Math.abs(z - center);
    if (distance < 0.44) return Math.max(0.23, 0.38 + Math.sqrt(0.44 ** 2 - distance ** 2));
  }
  return 0.23;
}

function shellGeometry() {
  const vertices = [], indices = [], segments = 168, ring = 13;
  for (let i = 0; i <= segments; i += 1) {
    const z = -2.18 + 4.36 * i / segments;
    const width = interpolate(z, WIDTH), top = interpolate(z, BELT), bottom = wheelOpening(z);
    const points = [
      [-width, bottom], [-width, top - 0.12], [-width * 0.93, top - 0.035],
      [-width * 0.75, top], [0, top + 0.035], [width * 0.75, top],
      [width * 0.93, top - 0.035], [width, top - 0.12], [width, bottom],
      [0.72, bottom], [0.69, 0.19], [-0.69, 0.19], [-0.72, bottom],
    ];
    for (const [x, y] of points) vertices.push(x, y, z);
    if (i < segments) for (let j = 0; j < ring; j += 1) {
      const a = i * ring + j, b = (i + 1) * ring + j;
      const c = i * ring + (j + 1) % ring, d = (i + 1) * ring + (j + 1) % ring;
      indices.push(a, b, c, b, d, c);
    }
  }
  for (const [offset, reverse] of [[0, false], [segments * ring, true]]) {
    for (let j = 1; j < ring - 1; j += 1) indices.push(offset, offset + j + (reverse ? 1 : 0), offset + j + (reverse ? 0 : 1));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function cabinGeometry() {
  const sections = [
    [-1.10, 0.95, 0.84, 0.84], [-0.89, 1.09, 0.84, 0.80], [-0.53, 1.42, 0.84, 0.72],
    [-0.35, 1.46, 0.84, 0.72], [0.52, 1.46, 0.84, 0.72], [0.72, 1.40, 0.84, 0.74],
    [1.24, 0.98, 0.84, 0.82],
  ];
  const vertices = [], indices = [];
  for (const [z, y, lowerWidth, upperWidth] of sections) {
    vertices.push(-lowerWidth, 0.94, z, -upperWidth, y, z, upperWidth, y, z, lowerWidth, 0.94, z);
  }
  for (let i = 0; i < sections.length - 1; i += 1) for (let j = 0; j < 4; j += 1) {
    const a = i * 4 + j, b = (i + 1) * 4 + j, c = i * 4 + (j + 1) % 4, d = (i + 1) * 4 + (j + 1) % 4;
    indices.push(a, b, c, b, d, c);
  }
  indices.push(0, 1, 2, 0, 2, 3);
  const last = (sections.length - 1) * 4;
  indices.push(last, last + 2, last + 1, last, last + 3, last + 2);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const BODY = shellGeometry();
const CABIN = cabinGeometry();

function wheel(side, axle) {
  const group = new THREE.Group();
  group.name = `wheel-${axle < 0 ? 'front' : 'rear'}-${side < 0 ? 'left' : 'right'}`;
  group.position.set(side * 0.91, PLAYER_CAR_WHEEL_RADIUS, axle);
  group.rotation.order = 'YXZ';
  add(group, TIRE, M.rubber, 'tire', [0, 0, 0], [1, 1, 1], [0, 0, Math.PI / 2]);
  add(group, SIDEWALL, M.rubberEdge, 'rounded tire sidewall', [side * 0.105, 0, 0], [1, 1, 1], [0, Math.PI / 2, 0]);
  add(group, RIM, M.rimDark, 'alloy rim recess', [side * 0.15, 0, 0], [1, 1, 1], [0, 0, Math.PI / 2]);
  add(group, RIM_EDGE, M.rim, 'alloy rim edge', [side * 0.17, 0, 0], [1, 1, 1], [0, Math.PI / 2, 0]);
  add(group, HUB, M.rim, 'wheel hub', [side * 0.165, 0, 0], [1, 1, 1], [0, 0, Math.PI / 2]);
  const spokes = new THREE.InstancedMesh(SPOKE, M.rim, 5);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 5; i += 1) {
    const angle = i * Math.PI * 2 / 5;
    dummy.position.set(side * 0.173, 0, 0);
    dummy.rotation.set(angle, 0, 0);
    dummy.updateMatrix();
    spokes.setMatrixAt(i, dummy.matrix);
  }
  spokes.name = 'alloy spokes';
  spokes.instanceMatrix.needsUpdate = true;
  group.add(spokes);
  return group;
}

function bodyDetails(group) {
  add(group, BODY, M.paint, 'sculpted body shell', [0, 0, 0]);
  add(group, CABIN, M.windows, 'glazed cabin', [0, 0, 0]);
  box(group, M.paint, 'roof', 0, 1.463, 0.08, 1.43, 0.045, 1.14, true);
  box(group, M.glass, 'panoramic roof', 0, 1.489, 0.08, 1.14, 0.008, 0.73, true);
  box(group, M.trim, 'underbody', 0, 0.20, 0, 1.42, 0.16, 3.52, true);
  for (const x of [-0.4, 0.4]) {
    box(group, M.trim, 'front seat back', x, 1.11, 0.38, 0.38, 0.50, 0.14, true);
    box(group, M.trim, 'front headrest', x, 1.39, 0.38, 0.22, 0.15, 0.12, true);
  }
  for (const side of [-1, 1]) {
    for (const [start, end] of [
      [[side * 0.842, 0.97, -1.09], [side * 0.725, 1.43, -0.53]],
      [[side * 0.845, 0.96, 0.10], [side * 0.725, 1.45, 0.10]],
      [[side * 0.842, 0.97, 1.23], [side * 0.745, 1.40, 0.72]],
      [[side * 0.84, 0.95, -1.08], [side * 0.84, 0.95, 1.22]],
    ]) bar(group, M.trim, 'window frame', start, end, 0.035);
    for (const z of [-0.93, 0.08, 1.13]) {
      const x = side * (interpolate(z, WIDTH) + 0.008);
      bar(group, M.accent, 'door panel seam', [x, 0.28, z], [x, 0.88, z], 0.012);
    }
    for (const z of [-0.36, 0.72]) {
      const x = side * (interpolate(z, WIDTH) + 0.012);
      box(group, M.rim, 'flush door handle', x, 0.80, z, 0.025, 0.035, 0.19, true);
    }
    box(group, M.trim, 'lower rocker trim', side * 0.947, 0.28, 0, 0.055, 0.13, 1.75, true);
    box(group, M.trim, 'mirror mount', side * 0.89, 1.03, -0.84, 0.17, 0.07, 0.11, true);
    box(group, M.paint, 'aerodynamic side mirror', side * 1.005, 1.06, -0.84, 0.17, 0.11, 0.25, true);
    box(group, M.glass, 'mirror glass', side * 1.005, 1.065, -0.708, 0.14, 0.075, 0.014, true);
    bar(group, M.accent, 'hood crease', [side * 0.57, 0.90, -1.82], [side * 0.66, 0.96, -1.18], 0.012);
    bar(group, M.trim, 'windscreen wiper', [side * 0.08, 0.985, -1.045], [side * 0.66, 1.02, -1.00], 0.018);
  }
}

function lighting(group) {
  box(group, M.trim, 'front lower grille', 0, 0.39, -2.19, 1.28, 0.16, 0.055, true);
  box(group, M.rim, 'front badge', 0, 0.735, -2.22, 0.14, 0.035, 0.018, true);
  for (const side of [-1, 1]) {
    box(group, M.trim, 'headlamp surround', side * 0.52, 0.66, -2.184, 0.54, 0.12, 0.055, true);
    box(group, M.headlight, 'headlamp', side * 0.52, 0.675, -2.218, 0.49, 0.055, 0.025, true);
    box(group, M.headlight, 'headlamp inner signature', side * 0.27, 0.625, -2.218, 0.045, 0.10, 0.025, true);
    box(group, M.taillight, 'rear side lamp', side * 0.67, 0.69, 2.218, 0.32, 0.10, 0.025, true);
  }
  box(group, M.trim, 'rear diffuser', 0, 0.37, 2.19, 1.3, 0.15, 0.055, true);
  box(group, M.taillight, 'rear light bar', 0, 0.71, 2.218, 1.56, 0.055, 0.025, true);
  box(group, M.trim, 'rear plate recess', 0, 0.49, 2.22, 0.56, 0.17, 0.035, true);
  box(group, M.plate, 'rear number plate', 0, 0.49, 2.243, 0.46, 0.11, 0.015, true);
}

function batchBody(group) {
  const batches = new Map();
  for (const mesh of group.children) {
    let materials = batches.get(mesh.geometry);
    if (!materials) { materials = new Map(); batches.set(mesh.geometry, materials); }
    if (!materials.has(mesh.material)) materials.set(mesh.material, []);
    materials.get(mesh.material).push(mesh);
  }
  for (const [geometry, materials] of batches) for (const [material, objects] of materials) {
    if (objects.length < 2) continue;
    const combined = new THREE.InstancedMesh(geometry, material, objects.length);
    combined.name = `${objects[0].name} details`;
    objects.forEach((object, index) => {
      object.updateMatrix();
      combined.setMatrixAt(index, object.matrix);
      group.remove(object);
    });
    combined.instanceMatrix.needsUpdate = true;
    group.add(combined);
  }
}

export function createPlayerCarModel() {
  const group = new THREE.Group();
  group.name = 'electric player sedan';
  bodyDetails(group);
  lighting(group);
  batchBody(group);
  for (const side of [-1, 1]) for (const axle of [-PLAYER_CAR_AXLE_OFFSET, PLAYER_CAR_AXLE_OFFSET]) group.add(wheel(side, axle));
  return group;
}
