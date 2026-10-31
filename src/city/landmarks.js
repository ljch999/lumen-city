import * as THREE from 'three';
import { createBench, createStreetLamp, createTree } from './street.js';
import { createPierElectricBoat } from './pier-electric-boat.js';
import { createPierEntrance } from './pier-entrance.js';

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const UNIT_CYLINDER = new THREE.CylinderGeometry(1, 1, 1, 16);
const FLOWER_SPHERE = new THREE.SphereGeometry(0.35, 10, 8);
const MAT = {
  lawn: new THREE.MeshStandardMaterial({ color: 0x688769, roughness: 1 }),
  lawnLight: new THREE.MeshStandardMaterial({ color: 0x789572, roughness: 1 }),
  path: new THREE.MeshStandardMaterial({ color: 0xa9b1a7, roughness: 0.9 }),
  pathEdge: new THREE.MeshStandardMaterial({ color: 0xd0d4c7, roughness: 0.82 }),
  stone: new THREE.MeshStandardMaterial({ color: 0x9ba9a4, roughness: 0.78 }),
  lakeBed: new THREE.MeshStandardMaterial({ color: 0x526d6b, roughness: 0.92 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x283b3e, metalness: 0.45, roughness: 0.56 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xa1b6b2, metalness: 0.7, roughness: 0.32 }),
  paleMetal: new THREE.MeshStandardMaterial({ color: 0xd2ddcf, metalness: 0.4, roughness: 0.4 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x8e6749, roughness: 0.86 }),
  woodEdge: new THREE.MeshStandardMaterial({ color: 0x554639, roughness: 0.82 }),
  foliage: new THREE.MeshStandardMaterial({ color: 0x4a7253, roughness: 1 }),
  foliageLight: new THREE.MeshStandardMaterial({ color: 0x89a376, roughness: 1 }),
  bloom: new THREE.MeshStandardMaterial({ color: 0xc59483, roughness: 0.95 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x8dbfbb, metalness: 0.25, roughness: 0.3, transparent: true, opacity: 0.64, depthWrite: false }),
  solar: new THREE.MeshStandardMaterial({ color: 0x305b6c, metalness: 0.35, roughness: 0.32 }),
  light: new THREE.MeshBasicMaterial({ color: 0xffedc5 }),
  aqua: new THREE.MeshBasicMaterial({ color: 0x95ece2 }),
  safety: new THREE.MeshStandardMaterial({ color: 0xdc6958, roughness: 0.64 }),
};

function box(parent, material, x, y, z, width, height, depth) {
  const mesh = new THREE.Mesh(UNIT_BOX, material);
  mesh.position.set(x, y, z);
  mesh.scale.set(width, height, depth);
  parent.add(mesh);
  return mesh;
}

function cylinder(parent, material, x, y, z, radius, height) {
  const mesh = new THREE.Mesh(UNIT_CYLINDER, material);
  mesh.position.set(x, y, z);
  mesh.scale.set(radius, height, radius);
  parent.add(mesh);
  return mesh;
}

function block(colliders, x, z, width, depth, cameraMaxY) {
  const collider = { minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2 };
  if (cameraMaxY !== undefined) collider.cameraMaxY = cameraMaxY;
  colliders.push(collider);
}

function addProp(parent, factory, colliders, x, z, rotation, width, depth, scale = 1, elevation = 0) {
  const object = factory();
  object.position.set(x, elevation, z);
  object.rotation.y = rotation;
  object.scale.setScalar(scale);
  parent.add(object);
  const c = Math.abs(Math.cos(rotation));
  const s = Math.abs(Math.sin(rotation));
  const cameraMaxY = object.userData.cameraHeight === undefined ? undefined : elevation + object.userData.cameraHeight * scale;
  block(colliders, x, z, (width * c + depth * s) * scale, (width * s + depth * c) * scale, cameraMaxY);
}

function parkPaths(group) {
  box(group, MAT.lawn, 0, 0.015, 0, 124, 0.03, 124);
  for (const center of [-48, 48]) {
    box(group, MAT.pathEdge, center, 0.032, 0, 5.6, 0.035, 101.6);
    box(group, MAT.path, center, 0.052, 0, 5.0, 0.024, 101.0);
    box(group, MAT.pathEdge, 0, 0.032, center, 90.4, 0.035, 5.6);
    box(group, MAT.path, 0, 0.052, center, 91, 0.024, 5.0);
  }
  for (const side of [-1, 1]) {
    box(group, MAT.pathEdge, 0, 0.033, side * 27.5, 5.6, 0.035, 35.4);
    box(group, MAT.path, 0, 0.053, side * 27.65, 5, 0.024, 35.7);
    box(group, MAT.pathEdge, side * 27.5, 0.033, 0, 35.4, 0.035, 5.6);
    box(group, MAT.path, side * 27.65, 0.053, 0, 35.7, 0.024, 5);
  }
  cylinder(group, MAT.pathEdge, 0, 0.07, 0, 10.1, 0.05);
  cylinder(group, MAT.path, 0, 0.10, 0, 9.7, 0.025);
  for (let i = -4; i <= 4; i += 1) {
    box(group, MAT.pathEdge, i * 2, 0.116, 0, 0.035, 0.01, Math.sqrt(Math.max(0, 9.6 ** 2 - (i * 2) ** 2)) * 2);
  }
}

function parkCurvedPaths(group) {
  for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 45, 0, 14),
      new THREE.Vector3(side * 38, 0, 23),
      new THREE.Vector3(side * 31, 0, 28),
      new THREE.Vector3(side * 25, 0, 37),
      new THREE.Vector3(side * 20, 0, 46),
    ]);
    const vertices = [], indices = [];
    const samples = 48;
    for (let i = 0; i <= samples; i += 1) {
      const t = i / samples;
      const point = curve.getPoint(t);
      const tangent = curve.getTangent(t);
      const dx = -tangent.z * 1.15, dz = tangent.x * 1.15;
      vertices.push(point.x + dx, 0.048, point.z + dz, point.x - dx, 0.048, point.z - dz);
      if (i < samples) {
        const n = i * 2;
        indices.push(n, n + 2, n + 1, n + 1, n + 2, n + 3);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    group.add(new THREE.Mesh(geometry, MAT.path));
  }
}

function parkPavilion(group, colliders) {
  const x = 25, z = -24;
  box(group, MAT.stone, x, 0.11, z, 17, 0.16, 13);
  for (const dx of [-7.3, 7.3]) for (const dz of [-5.3, 5.3]) {
    box(group, MAT.dark, x + dx, 1.85, z + dz, 0.4, 3.5, 0.4);
    box(group, MAT.paleMetal, x + dx, 0.26, z + dz, 0.55, 0.25, 0.55);
    block(colliders, x + dx, z + dz, 0.55, 0.55);
  }
  box(group, MAT.dark, x, 3.67, z, 17.3, 0.24, 13.3);
  box(group, MAT.glass, x, 3.82, z, 16.9, 0.08, 12.9);
  for (let dx = -7; dx <= 7; dx += 2) box(group, MAT.metal, x + dx, 3.9, z, 0.08, 0.12, 12.9);
  for (const dz of [-5.5, 5.5]) box(group, MAT.aqua, x, 3.52, z + dz, 15.0, 0.045, 0.045);
  for (const dx of [-4.8, 4.8]) {
    box(group, MAT.stone, x + dx, 0.38, z - 3.9, 3.0, 0.52, 0.9);
    box(group, MAT.foliage, x + dx, 0.76, z - 3.9, 2.7, 0.32, 0.75);
    block(colliders, x + dx, z - 3.9, 3.0, 0.9);
  }
  box(group, MAT.dark, x, 2.85, z + 5.35, 5.5, 0.4, 0.12);
  for (let i = 0; i < 4; i += 1) box(group, MAT.aqua, x - 1.7 + i * 1.1, 2.86, z + 5.43, 0.65, 0.04, 0.02);
  addProp(group, createBench, colliders, x - 3.2, z + 2.6, Math.PI, 1.95, 0.65, 1, 0.19);
  addProp(group, createBench, colliders, x + 3.2, z + 2.6, Math.PI, 1.95, 0.65, 1, 0.19);
}

function parkLake(group, colliders) {
  const x = -26, z = -24, width = 28, depth = 20;
  box(group, MAT.lakeBed, x, 0.055, z, width, 0.05, depth);
  for (const side of [-1, 1]) {
    box(group, MAT.stone, x, 0.16, z + side * depth / 2, width + 0.8, 0.28, 0.8);
    box(group, MAT.stone, x + side * width / 2, 0.16, z, 0.8, 0.28, depth);
    box(group, MAT.paleMetal, x, 0.32, z + side * depth / 2, width, 0.035, 0.1);
  }
  box(group, MAT.woodEdge, -9.6, 0.08, z, 4.0, 0.12, 22.0);
  const planks = new THREE.InstancedMesh(UNIT_BOX, MAT.wood, 37);
  const temp = new THREE.Object3D();
  for (let i = 0; i < 37; i += 1) {
    temp.position.set(-9.6, 0.16, z - 10.8 + i * 0.6);
    temp.scale.set(3.9, 0.055, 0.56);
    temp.updateMatrix();
    planks.setMatrixAt(i, temp.matrix);
  }
  group.add(planks);
  block(colliders, x, z, width + 0.8, depth + 0.8);
  group.userData.waterFeatures = [{ x, z, width: width - 0.8, depth: depth - 0.8, y: 0.18 }];
}

function parkSculpture(group, colliders) {
  cylinder(group, MAT.stone, 0, 0.28, 0, 1.25, 0.48);
  cylinder(group, MAT.dark, 0, 2.5, 0, 0.22, 4.0);
  for (let i = 0; i < 3; i += 1) {
    const angle = i * Math.PI * 2 / 3;
    const arm = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0, 3.1, 0),
      new THREE.Vector3(Math.sin(angle) * 1.3, 4.7, Math.cos(angle) * 1.3),
      new THREE.Vector3(Math.sin(angle) * 2.6, 4.8, Math.cos(angle) * 2.6),
    ), 12, 0.075, 6), MAT.metal);
    group.add(arm);
    const panel = box(group, MAT.solar, Math.sin(angle) * 2.0, 4.87, Math.cos(angle) * 2.0, 2.0, 0.09, 1.15);
    panel.rotation.y = angle;
    const trim = box(group, MAT.aqua, Math.sin(angle) * 2.0, 4.93, Math.cos(angle) * 2.0, 1.7, 0.025, 0.035);
    trim.rotation.y = angle;
  }
  block(colliders, 0, 0, 2.5, 2.5);
}

function parkVegetation(group, colliders) {
  const coordinates = [-56, -36, -18, 18, 36, 56];
  for (const x of coordinates) for (const z of coordinates) {
    if (x > -43 && x < -8 && z > -38 && z < -10) continue;
    if (x > 12 && x < 38 && z > -34 && z < -14) continue;
    const scale = 0.8 + ((Math.abs(x * 3 + z) % 5) * 0.07);
    addProp(group, createTree, colliders, x, z, (x + z) * 0.08, 1.94, 1.94, scale);
  }
  const pathTrees = [
    [-8, 14], [-8, 28], [-8, 39], [8, 14], [8, 28], [8, 39],
    [8, -14], [8, -30], [8, -39], [-8, -40],
    [-15, -7], [-30, -7], [-40, -7], [15, -7], [30, -7], [40, -7],
    [-15, 7], [-30, 7], [-40, 7], [15, 7], [30, 7], [40, 7],
  ];
  for (const [x, z] of pathTrees) addProp(group, createTree, colliders, x, z, (x - z) * 0.09, 1.94, 1.94, 0.78 + Math.abs(x + z) % 4 * 0.045);
  const shrubs = [[-28, 17], [-39, 34], [-14, 30], [28, 17], [39, 34], [14, 30],
    [-50, -28], [-50, 28], [50, -28], [50, 28], [-32, -42], [32, -42]];
  for (const [x, z] of shrubs) for (let i = 0; i < 3; i += 1) {
    const shrub = new THREE.Mesh(FLOWER_SPHERE, i === 1 ? MAT.foliageLight : MAT.foliage);
    shrub.position.set(x + (i - 1) * 0.7, 0.32, z + (i % 2) * 0.6);
    shrub.scale.set(2.0, 1.35 + i * 0.15, 1.6);
    group.add(shrub);
  }
  const beds = [[-24, 22], [-20, 27], [24, 18], [20, 27], [32, 14], [-32, 14]];
  for (const [x, z] of beds) {
    box(group, MAT.lawnLight, x, 0.04, z, 8.5, 0.035, 3.8);
    for (let i = 0; i < 7; i += 1) {
      const plant = new THREE.Mesh(FLOWER_SPHERE, i % 3 === 0 ? MAT.bloom : MAT.foliage);
      plant.position.set(x - 3.3 + i * 1.1, 0.25, z + (i % 2 ? 0.7 : -0.7));
      plant.scale.set(1.1, 0.65, 0.8);
      group.add(plant);
    }
  }
}

function parkFurniture(group, colliders) {
  const benches = [[-12, -6, Math.PI / 2], [12, -6, -Math.PI / 2], [-12, 6, Math.PI / 2], [12, 6, -Math.PI / 2],
    [-54, 5, Math.PI / 2], [54, 5, -Math.PI / 2], [5, -54, 0], [5, 54, Math.PI]];
  for (const [x, z, rot] of benches) addProp(group, createBench, colliders, x, z, rot, 1.95, 0.65);
  for (const [x, z, rot] of [[-43, -42, 0], [43, -42, Math.PI], [-43, 42, 0], [43, 42, Math.PI], [-7, -8, 0], [7, 8, Math.PI]]) {
    addProp(group, createStreetLamp, colliders, x, z, rot, 0.56, 0.56);
  }
}

function park() {
  const group = new THREE.Group();
  const colliders = [];
  group.name = 'urban park';
  group.userData.bounds = { minX: -62, maxX: 62, minZ: -62, maxZ: 62 };
  parkPaths(group);
  parkCurvedPaths(group);
  parkLake(group, colliders);
  parkPavilion(group, colliders);
  parkSculpture(group, colliders);
  parkVegetation(group, colliders);
  parkFurniture(group, colliders);
  return { group, colliders };
}

function pierDeck(group) {
  box(group, MAT.woodEdge, -7.5, 0.04, 0, 75, 0.08, 12);
  box(group, MAT.woodEdge, 37.5, 0.04, 0, 15, 0.08, 36);
  const planks = new THREE.InstancedMesh(UNIT_BOX, MAT.wood, 160);
  const temp = new THREE.Object3D();
  const color = new THREE.Color();
  for (let i = 0; i < 160; i += 1) {
    const x = -44.7 + i * 0.56;
    const depth = x < 30 ? 11.95 : 35.95;
    temp.position.set(x, 0.12, 0);
    temp.scale.set(0.53, 0.08, depth);
    temp.updateMatrix();
    planks.setMatrixAt(i, temp.matrix);
    color.setHSL(0.075, 0.28, 0.36 + (i % 5) * 0.014);
    planks.setColorAt(i, color);
  }
  group.add(planks);
  for (const z of [-5.75, 5.75]) box(group, MAT.paleMetal, -7.5, 0.18, z, 75, 0.035, 0.06);
  for (const z of [-17.75, 17.75]) box(group, MAT.paleMetal, 37.5, 0.18, z, 15, 0.035, 0.06);
}

function rail(group, colliders, x1, z1, x2, z2) {
  const length = Math.hypot(x2 - x1, z2 - z1);
  const dx = (x2 - x1) / length, dz = (z2 - z1) / length;
  const horizontal = Math.abs(dx) > Math.abs(dz);
  const midpointX = (x1 + x2) / 2, midpointZ = (z1 + z2) / 2;
  for (const y of [0.55, 1.1]) {
    box(group, MAT.metal, midpointX, y, midpointZ, horizontal ? length : 0.09, 0.07, horizontal ? 0.09 : length);
  }
  const posts = Math.ceil(length / 3);
  for (let i = 0; i <= posts; i += 1) {
    const along = length * i / posts;
    box(group, MAT.dark, x1 + dx * along, 0.65, z1 + dz * along, 0.12, 1.1, 0.12);
  }
  block(colliders, midpointX, midpointZ, horizontal ? length : 0.3, horizontal ? 0.3 : length, 1.2);
}

function pierRails(group, colliders) {
  rail(group, colliders, -40, -6, 30, -6);
  rail(group, colliders, -40, 6, 30, 6);
  rail(group, colliders, 30, -18, 45, -18);
  rail(group, colliders, 30, 18, 45, 18);
  rail(group, colliders, 45, -18, 45, 18);
  rail(group, colliders, 30, -18, 30, -6);
  rail(group, colliders, 30, 6, 30, 18);
}

function pierLighting(group, colliders) {
  for (const x of [-34, -15, 5, 24]) for (const side of [-1, 1]) {
    const z = side * 5.45;
    cylinder(group, MAT.dark, x, 0.18, z, 0.18, 0.3);
    cylinder(group, MAT.metal, x, 1.75, z, 0.065, 2.95);
    cylinder(group, MAT.dark, x, 3.28, z, 0.28, 0.2);
    cylinder(group, MAT.light, x, 3.15, z, 0.23, 0.09);
    block(colliders, x, z, 0.36, 0.36);
  }
  for (const x of [-22, 16]) for (const side of [-1, 1]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.105, 8, 32), MAT.safety);
    ring.position.set(x, 1.28, side * 5.93);
    group.add(ring);
    for (const t of [-1, 1]) box(group, MAT.paleMetal, x + t * 0.43, 1.28, side * 5.95, 0.12, 0.23, 0.17);
  }
}

function pierShelter(group, colliders) {
  const x = 36, z = -11;
  for (const dx of [-2.5, 2.5]) for (const dz of [-1.8, 1.8]) {
    box(group, MAT.dark, x + dx, 1.57, z + dz, 0.16, 2.85, 0.16);
    block(colliders, x + dx, z + dz, 0.3, 0.3);
  }
  box(group, MAT.dark, x, 3.05, z, 5.6, 0.18, 4.2);
  box(group, MAT.glass, x, 3.16, z, 5.35, 0.045, 3.95);
  box(group, MAT.dark, x, 2.25, z - 1.77, 3.0, 0.75, 0.12);
  box(group, MAT.aqua, x, 2.25, z - 1.69, 2.72, 0.5, 0.025);
  box(group, MAT.dark, x, 2.26, z - 1.66, 1.9, 0.05, 0.025);
  addProp(group, createBench, colliders, x, z + 0.5, 0, 1.95, 0.65, 1, 0.16);
  for (const dx of [-2.0, 2.0]) box(group, MAT.light, x + dx, 2.93, z, 0.7, 0.025, 0.08);
}

function pierLookouts(group, colliders) {
  for (const z of [-13, 13]) {
    cylinder(group, MAT.dark, 41, 0.68, z, 0.18, 1.05);
    const scope = cylinder(group, MAT.metal, 41, 1.25, z, 0.23, 0.85);
    scope.rotation.z = Math.PI / 2;
    box(group, MAT.dark, 41.43, 1.25, z, 0.07, 0.42, 0.42);
    box(group, MAT.dark, 40.58, 1.25, z, 0.07, 0.42, 0.42);
    block(colliders, 41, z, 0.75, 0.75);
  }
  for (const z of [-16, 16]) {
    box(group, MAT.stone, 33, 0.42, z, 2.8, 0.55, 1.0);
    box(group, MAT.foliage, 33, 0.78, z, 2.6, 0.3, 0.8);
    block(colliders, 33, z, 2.8, 1.0);
  }
}

function pier() {
  const group = new THREE.Group();
  const colliders = [];
  group.name = 'coastal pier';
  group.userData.bounds = { minX: -45, maxX: 45.1, minZ: -23.9, maxZ: 18.1 };
  pierDeck(group);
  pierRails(group, colliders);
  pierLighting(group, colliders);
  pierShelter(group, colliders);
  pierLookouts(group, colliders);
  addProp(group, createBench, colliders, 37, 11.5, Math.PI, 1.95, 0.65, 1, 0.16);
  const entrance = createPierEntrance(); group.add(entrance.group); colliders.push(...entrance.colliders);
  const boat = createPierElectricBoat(); group.add(boat.group); colliders.push(...boat.colliders);
  return { group, colliders };
}

export function createLandmark(type) {
  if (type === 'park') return park();
  if (type === 'pier') return pier();
  throw new Error(`Unknown city landmark type: ${type}`);
}
