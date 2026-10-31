import * as THREE from 'three';

export const displayShops = {
  market: ['FLOWERS', 'BAKERY'],
  cafe: ['BOOKS', 'CYCLE'],
  studio: ['MUSIC', 'REPAIR'],
};

const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const SPHERE = new THREE.SphereGeometry(0.5, 12, 8);
const RIM = new THREE.TorusGeometry(0.5, 0.022, 6, 20);
const bread = new THREE.MeshStandardMaterial({ color: 0xc99451, roughness: 0.95 });
const leaves = new THREE.MeshStandardMaterial({ color: 0x537b4b, roughness: 0.95 });
const leavesLight = new THREE.MeshStandardMaterial({ color: 0x89a66a, roughness: 0.95 });
const displayBack = new THREE.MeshStandardMaterial({ color: 0xd9c8ae, roughness: 0.9, emissive: 0x735336, emissiveIntensity: 0.1 });

export function setDisplayLighting(night) {
  displayBack.emissiveIntensity = 0.1 + night * 0.9;
}

function shape(group, geometry, material, size, position, name) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.scale.set(...size);
  mesh.position.set(...position);
  mesh.name = name;
  group.add(mesh);
  return mesh;
}

function bar(group, box, material, from, to, width, name) {
  const dx = to[0] - from[0], dy = to[1] - from[1];
  const mesh = box(group, material, [Math.hypot(dx, dy), width, 0.055], [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, 8.46], name);
  mesh.rotation.z = Math.atan2(dy, dx);
}

function shelf(group, box, material, y) {
  box(group, material, [4.0, 0.09, 0.65], [-0.9, y, 8.2], 'display shelf');
}

function flowers(group, box, materials) {
  for (const y of [0.72, 1.85]) {
    shelf(group, box, materials.bronze, y);
    for (let i = 0; i < 4; i += 1) {
      const x = -2.45 + i * 0.97;
      shape(group, CYLINDER, i % 2 ? materials.white : materials.bronze, [0.32, 0.28, 0.32], [x, y + 0.19, 8.24], 'flower pot');
      box(group, leaves, [0.035, 0.46, 0.035], [x, y + 0.54, 8.24], 'flower stem');
      for (const [dx, dy] of [[-0.15, 0.42], [0.13, 0.55]]) shape(group, SPHERE, i % 2 ? leaves : leavesLight, [0.36, 0.28, 0.24], [x + dx, y + dy, 8.24], 'plant foliage');
      shape(group, SPHERE, i % 2 ? materials.red : materials.white, [0.18, 0.18, 0.18], [x, y + 0.78, 8.24], 'flower');
    }
  }
}

function bakery(group, box, materials) {
  for (const y of [0.72, 1.85]) {
    shelf(group, box, materials.bronze, y);
    for (let i = 0; i < 5; i += 1) {
      const x = -2.4 + i * 0.74;
      shape(group, SPHERE, bread, [i % 2 ? 0.5 : 0.36, 0.25, 0.28], [x, y + 0.19, 8.25], 'bakery loaf');
      box(group, materials.white, [0.16, 0.025, 0.04], [x, y + 0.31, 8.38], 'bread scoring');
    }
  }
  box(group, materials.frame, [1.25, 0.45, 0.08], [-0.9, 2.85, 7.96], 'bakery menu');
  for (const y of [2.76, 2.88, 3.0]) box(group, materials.white, [0.9, 0.025, 0.03], [-0.9, y, 8.02], 'menu lettering');
}

function books(group, box, materials) {
  const colors = [materials.red, materials.blue, materials.green, materials.bronze, materials.white];
  for (const y of [0.72, 1.85]) {
    shelf(group, box, materials.bronze, y);
    for (let i = 0; i < 15; i += 1) {
      const height = 0.48 + (i % 3) * 0.07;
      box(group, colors[i % colors.length], [0.2, height, 0.3], [-2.65 + i * 0.23, y + 0.045 + height / 2, 8.24], 'book spine');
    }
  }
}

function cycle(group, box, materials) {
  const points = [[-2.15, 1.08], [-0.58, 1.08], [-1.43, 1.14], [-1.77, 1.78], [-0.92, 1.78]];
  for (const point of points.slice(0, 2)) {
    shape(group, RIM, materials.frame, [0.88, 0.88, 0.88], [point[0], point[1], 8.45], 'bicycle wheel display');
    for (const angle of [0, Math.PI / 3, -Math.PI / 3]) {
      const spoke = box(group, materials.steel, [0.82, 0.014, 0.025], [point[0], point[1], 8.47], 'bicycle display spoke');
      spoke.rotation.z = angle;
    }
  }
  for (const [a, b] of [[0, 2], [0, 3], [2, 3], [2, 4], [3, 4], [1, 4]]) bar(group, box, materials.red, points[a], points[b], 0.055, 'bicycle display frame');
  bar(group, box, materials.frame, points[4], [-0.81, 2.02], 0.055, 'bicycle handlebar stem');
  box(group, materials.frame, [0.36, 0.045, 0.05], [-0.76, 2.04, 8.46], 'bicycle handlebar');
  box(group, materials.frame, [0.35, 0.07, 0.1], [-1.79, 1.84, 8.46], 'bicycle saddle');
  shelf(group, box, materials.bronze, 2.4);
  for (const x of [-2.4, -1.4, -0.4, 0.55]) shape(group, SPHERE, materials.blue, [0.46, 0.33, 0.3], [x, 2.61, 8.21], 'cycling helmet');
}

function music(group, box, materials) {
  shelf(group, box, materials.bronze, 0.72);
  const colors = [materials.red, materials.blue, materials.green, materials.bronze, materials.white];
  for (let i = 0; i < 7; i += 1) {
    const x = -2.58 + i * 0.42;
    box(group, colors[i % colors.length], [0.34, 0.44, 0.08], [x, 1.02, 8.24], 'record sleeve');
    shape(group, CYLINDER, materials.frame, [0.23, 0.025, 0.23], [x, 1.02, 8.3], 'record sleeve artwork').rotation.x = Math.PI / 2;
  }
  for (const x of [-1.9, -0.65]) {
    shape(group, SPHERE, materials.bronze, [0.64, 0.8, 0.18], [x, 2.0, 8.22], 'display guitar body');
    box(group, materials.frame, [0.11, 0.82, 0.08], [x, 2.59, 8.23], 'display guitar neck');
    shape(group, CYLINDER, materials.frame, [0.16, 0.03, 0.16], [x, 2.03, 8.33], 'guitar sound hole').rotation.x = Math.PI / 2;
    for (const dx of [-0.025, 0, 0.025]) box(group, materials.steel, [0.008, 1.07, 0.02], [x + dx, 2.3, 8.34], 'guitar strings');
  }
}

function repair(group, box, materials) {
  for (const y of [0.72, 1.85]) {
    shelf(group, box, materials.steel, y);
    for (let i = 0; i < 4; i += 1) {
      const x = -2.4 + i * 0.95;
      box(group, materials.frame, [0.62, 0.46, 0.08], [x, y + 0.31, 8.19], 'device display frame');
      box(group, i % 2 ? materials.blue : materials.glassAlt, [0.5, 0.34, 0.02], [x, y + 0.31, 8.245], 'device display screen');
      box(group, materials.steel, [0.7, 0.035, 0.28], [x, y + 0.07, 8.27], 'device display keyboard');
    }
  }
}

export function addDisplayShop(group, kind, { box, materials, sign }) {
  box(group, displayBack, [4.12, 2.9, 0.08], [-0.91, 1.92, 7.88], 'recessed display back');
  box(group, materials.stone, [4.12, 0.16, 0.92], [-0.91, 0.42, 8.25], 'display plinth');
  box(group, materials.goldLight, [3.8, 0.055, 0.15], [-0.91, 3.32, 8.25], 'display light');
  const setup = { FLOWERS: flowers, BAKERY: bakery, BOOKS: books, CYCLE: cycle, MUSIC: music, REPAIR: repair };
  setup[kind](group, box, materials);
  for (const x of [-3.03, 1.22, 3.03]) box(group, materials.frame, [0.14, 3.1, 0.16], [x, 1.95, 8.72], 'shopfront post');
  for (const y of [0.42, 3.48]) box(group, materials.frame, [6.2, 0.14, 0.16], [0, y, 8.72], 'shopfront rail');
  box(group, materials.glass, [1.55, 2.88, 0.08], [2.12, 1.94, 8.72], 'locked shop door');
  box(group, materials.steel, [0.06, 0.55, 0.06], [1.48, 1.65, 8.79], 'shop door handle');
  sign(group, 'CLOSED', 2.12, 2.0, 8.79, 0.95, 0.25);
}
