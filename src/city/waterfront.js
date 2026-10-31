import * as THREE from 'three';
import { createBench, createKiosk, createPalm, createPlanter, createStreetLamp, STREET_LAMP_HEIGHT } from './street.js';
import { createCoastLabExhibit } from './coast-lab-exhibit.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
const SPHERE = new THREE.SphereGeometry(0.5, 16, 12);
const RING = new THREE.TorusGeometry(1, 0.045, 8, 48);

const materials = {
  paving: new THREE.MeshStandardMaterial({ color: 0xb6c1b9, roughness: 0.92 }),
  stone: new THREE.MeshStandardMaterial({ color: 0xa0b2b0, roughness: 0.82 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x263e46, roughness: 0.55, metalness: 0.32 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xa0b8b6, roughness: 0.38, metalness: 0.72 }),
  timber: new THREE.MeshStandardMaterial({ color: 0x9d7a5e, roughness: 0.86 }),
  wall: new THREE.MeshStandardMaterial({ color: 0xd1d4c9, roughness: 0.83 }),
  green: new THREE.MeshStandardMaterial({ color: 0x587a62, roughness: 0.95 }),
  greenLight: new THREE.MeshStandardMaterial({ color: 0x769778, roughness: 0.95 }),
  soil: new THREE.MeshStandardMaterial({ color: 0x514d42, roughness: 1 }),
  cycle: new THREE.MeshStandardMaterial({ color: 0x526e73, roughness: 0.94 }),
  line: new THREE.MeshStandardMaterial({ color: 0xe1e5d8, roughness: 0.75 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x86aeb0, roughness: 0.22, metalness: 0.15, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }),
  solar: new THREE.MeshStandardMaterial({ color: 0x2c5867, roughness: 0.3, metalness: 0.45 }),
  screen: new THREE.MeshStandardMaterial({ color: 0x386d77, emissive: 0x123944, emissiveIntensity: 1.2, roughness: 0.45 }),
  glow: new THREE.MeshBasicMaterial({ color: 0xc4fff1 }),
  warm: new THREE.MeshBasicMaterial({ color: 0xffe1ad }),
};

const GLYPHS = {
  A:[14,17,17,31,17,17,17], B:[30,17,17,30,17,17,30], C:[14,17,16,16,16,17,14],
  D:[30,17,17,17,17,17,30], E:[31,16,16,30,16,16,31], I:[31,4,4,4,4,4,31],
  L:[16,16,16,16,16,16,31], O:[14,17,17,17,17,17,14], S:[15,16,16,14,1,1,30],
  T:[31,4,4,4,4,4,4],
};

function builder(group) {
  const batches = new Map(), colliders = [], dummy = new THREE.Object3D();
  function item(geometry, material, name, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
    let byMaterial = batches.get(geometry);
    if (!byMaterial) { byMaterial = new Map(); batches.set(geometry, byMaterial); }
    if (!byMaterial.has(material)) byMaterial.set(material, { name, matrices: [] });
    dummy.position.set(x, y, z);
    dummy.rotation.set(rx, ry, rz);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    byMaterial.get(material).matrices.push(dummy.matrix.clone());
  }
  const box = (material, name, x, y, z, w, h, d, ry = 0) => item(BOX, material, name, x, y, z, w, h, d, 0, ry);
  const cylinder = (material, name, x, y, z, diameter, h, rx = 0, rz = 0) => item(CYLINDER, material, name, x, y, z, diameter, h, diameter, rx, 0, rz);
  const sphere = (material, name, x, y, z, w, h, d) => item(SPHERE, material, name, x, y, z, w, h, d);
  const ring = (material, name, x, y, z, scale, rx = 0, ry = 0, rz = 0) => item(RING, material, name, x, y, z, scale, scale, scale, rx, ry, rz);
  const solid = (x, z, w, d, kind = 'landmark', cameraMaxY) => colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, kind, ...(cameraMaxY === undefined ? {} : { cameraMaxY }) });
  function finish() {
    for (const [geometry, byMaterial] of batches) for (const [material, batch] of byMaterial) {
      const mesh = new THREE.InstancedMesh(geometry, material, batch.matrices.length);
      mesh.name = batch.name;
      batch.matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = !material.transparent && material !== materials.glow && material !== materials.warm;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return colliders;
  }
  return { box, cylinder, sphere, ring, solid, finish };
}

function boardsTexture() {
  const size = 128, pixels = new Uint8Array(size * size * 4);
  let seed = 93919;
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const seam = y % 16 === 0 || (x + (Math.floor(y / 16) % 2) * 64) % 128 === 0;
    const variation = seam ? -22 : (seed % 11) - 5;
    const index = (y * size + x) * 4;
    pixels[index] = 185 + variation;
    pixels[index + 1] = 155 + variation;
    pixels[index + 2] = 124 + variation;
    pixels[index + 3] = 255;
  }
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 30);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function surface(group, material, name, x, z, width, depth, y) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material);
  mesh.name = name;
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  group.add(mesh);
}

function textOnEastWall(b, text, x, y, z, size) {
  const start = z + text.length * 3 * size;
  for (let i = 0; i < text.length; i += 1) {
    const rows = GLYPHS[text[i]];
    if (!rows) continue;
    for (let row = 0; row < 7; row += 1) for (let col = 0; col < 5; col += 1) {
      if (rows[row] & (1 << (4 - col))) b.box(materials.glow, 'coast centre lettering', x, y + (3 - row) * size, start - (i * 6 + col) * size, 0.035, size * 0.82, size * 0.82);
    }
  }
}

function coastalCentre(b, group) {
  const x0 = -13, x1 = 0.5, z0 = -30, z1 = -6, midZ = -18;
  b.box(materials.wall, 'coast centre floor', (x0 + x1) / 2, 0.085, midZ, x1 - x0, 0.01, z1 - z0);
  b.box(materials.wall, 'coast centre rear wall', x0, 2.25, midZ, 0.25, 4.4, z1 - z0);
  b.solid(x0, midZ, 0.3, z1 - z0);
  for (const z of [z0, z1]) {
    b.box(materials.wall, 'coast centre end wall', (x0 + x1) / 2, 2.25, z, x1 - x0, 4.4, 0.25);
    b.solid((x0 + x1) / 2, z, x1 - x0, 0.3);
  }
  for (const z of [-25, -11]) {
    b.box(materials.dark, 'coast centre storefront plinth', x1, 0.23, z, 0.25, 0.3, 9.9);
    b.box(materials.dark, 'coast centre storefront header', x1, 3.91, z, 0.25, 0.55, 9.9);
    b.box(materials.glass, 'coast centre glazing', x1 + 0.08, 2.05, z, 0.05, 3.3, 9.7);
    for (const dz of [-4.8, -2.4, 0, 2.4, 4.8]) b.box(materials.steel, 'coast centre mullions', x1 + 0.11, 2.06, z + dz, 0.12, 3.3, 0.1);
    b.solid(x1, z, 0.35, 10);
  }
  b.box(materials.dark, 'coast centre entrance header', x1, 3.91, midZ, 0.3, 0.55, 4.15);
  for (const z of [-20, -16]) b.box(materials.steel, 'coast centre entrance frame', x1 + 0.06, 1.99, z, 0.13, 3.4, 0.12);
  b.box(materials.dark, 'coast centre canopy', 1.72, 3.62, midZ, 2.9, 0.16, 6.8);
  b.box(materials.warm, 'coast centre canopy light', 1.6, 3.525, midZ, 2.15, 0.025, 0.08);
  b.box(materials.dark, 'coast centre roof', -6.25, 4.55, midZ, 14.5, 0.3, 25.0);
  b.box(materials.steel, 'coast centre roof trim', -6.25, 4.73, midZ, 14.55, 0.08, 25.05);
  b.box(materials.dark, 'coast centre sign board', 0.71, 4.06, midZ, 0.09, 0.72, 11.3);
  textOnEastWall(b, 'COAST LAB', 0.77, 4.06, midZ, 0.09);
  for (const dx of [-10.5, -7.5, -4.5]) for (const dz of [-26, -22, -18, -14, -10]) {
    b.box(materials.solar, 'coast centre solar panel', dx, 4.80, dz, 2.5, 0.06, 3.5);
    b.box(materials.steel, 'solar panel grid', dx, 4.84, dz, 0.025, 0.015, 3.4);
  }
  for (const z of [-27, -23, -19, -15, -11, -7.8]) {
    b.box(materials.glass, 'coast centre back windows', -13.14, 2.36, z, 0.035, 1.75, 2.9);
    b.box(materials.steel, 'back window sill', -13.19, 1.46, z, 0.12, 0.09, 3.1);
  }
  b.box(materials.timber, 'visitor centre information desk', -8.6, 0.63, -24.5, 4.6, 1.1, 1.6);
  b.box(materials.wall, 'visitor centre desk top', -8.6, 1.21, -24.5, 4.75, 0.08, 1.75);
  b.solid(-8.6, -24.5, 4.75, 1.75);
  b.box(materials.dark, 'visitor centre exhibit plinth', -9.8, 0.5, -12.1, 3.5, 0.85, 3.4);
  b.solid(-9.8, -12.1, 3.55, 3.4, 'landmark', 2.24);
  const exhibit = createCoastLabExhibit(); group.add(exhibit.group);
  for (const z of [-26, -20, -14, -8]) b.box(materials.warm, 'visitor centre ceiling strips', -6.5, 4.36, z, 4.0, 0.03, 0.12);
  const light = new THREE.PointLight(0xffddab, 100, 24, 2);
  light.name = 'coast centre interior light';
  light.position.set(-6, 2.75, midZ);
  group.add(light);
  return exhibit;
}

function plazaAndShelter(b) {
  b.cylinder(materials.stone, 'wave sculpture base', -6.5, 0.3, -54, 4.5, 0.45);
  b.cylinder(materials.dark, 'wave sculpture pedestal', -6.5, 0.7, -54, 1.3, 0.5);
  b.ring(materials.steel, 'wave sculpture outer arc', -6.5, 2.9, -54, 1.7, 0, Math.PI / 2, 0.34);
  b.ring(materials.glow, 'wave sculpture inner arc', -6.5, 2.9, -54, 1.15, 0, Math.PI / 2, -0.44);
  b.sphere(materials.screen, 'wave sculpture core', -6.5, 2.9, -54, 0.7, 0.7, 0.7);
  b.solid(-6.5, -54, 4.5, 4.5);
  for (const x of [-11, -1]) for (const z of [53, 68]) {
    b.box(materials.steel, 'waterfront shelter columns', x, 1.72, z, 0.18, 3.3, 0.18);
    b.box(materials.dark, 'waterfront shelter column base', x, 0.2, z, 0.45, 0.25, 0.45);
    b.solid(x, z, 0.48, 0.48);
  }
  b.box(materials.dark, 'waterfront shelter canopy', -6, 3.48, 60.5, 11.4, 0.2, 16.3);
  for (let z = 54; z <= 67; z += 1.1) b.box(materials.timber, 'waterfront shelter roof slats', -6, 3.61, z, 10.8, 0.07, 0.42);
  for (const z of [55.5, 65.5]) {
    b.box(materials.timber, 'waterfront shelter seat', -6.1, 0.53, z, 5, 0.14, 0.9);
    for (const x of [-8.0, -4.2]) b.box(materials.steel, 'waterfront shelter seat supports', x, 0.31, z, 0.12, 0.45, 0.75);
    b.solid(-6.1, z, 5.0, 0.9);
  }
  b.box(materials.timber, 'waterfront picnic table', -7, 0.82, 23, 2.8, 0.12, 1.5);
  for (const x of [-8, -6]) for (const z of [22.45, 23.55]) b.box(materials.steel, 'waterfront picnic table legs', x, 0.44, z, 0.1, 0.7, 0.1);
  for (const z of [21.6, 24.4]) b.box(materials.timber, 'waterfront picnic seat', -7, 0.5, z, 2.8, 0.14, 0.6);
  b.solid(-7, 23, 2.8, 3.5);
}

function bicycle(b, x, z, frame) {
  const link = (a, c, diameter, material, name) => {
    const dy = c[0] - a[0], dz = c[1] - a[1];
    b.cylinder(material, name, x, (a[0] + c[0]) / 2, z + (a[1] + c[1]) / 2, diameter, Math.hypot(dy, dz), Math.atan2(dz, dy));
  };
  for (const dz of [-0.66, 0.66]) {
    b.ring(materials.dark, 'bicycle tyre', x, 0.43, z + dz, 0.34, 0, Math.PI / 2);
    b.ring(materials.steel, 'bicycle rim', x + 0.012, 0.43, z + dz, 0.3, 0, Math.PI / 2);
    b.box(materials.steel, 'bicycle spokes', x, 0.43, z + dz, 0.018, 0.58, 0.018);
    b.box(materials.steel, 'bicycle spokes', x, 0.43, z + dz, 0.018, 0.018, 0.58);
  }
  for (const [a, c] of [[[0.43,-0.66],[0.55,0]], [[0.55,0],[1.03,-0.22]], [[1.03,-0.22],[0.43,-0.66]], [[1.03,-0.22],[1.02,0.48]], [[1.02,0.48],[0.55,0]], [[1.02,0.48],[0.43,0.66]]]) {
    link(a, c, 0.045, frame, 'bicycle frame');
  }
  link([1.02,0.48], [1.17,0.43], 0.04, materials.steel, 'bicycle handlebar stem');
  b.box(materials.dark, 'bicycle handlebar', x, 1.19, z + 0.43, 0.48, 0.045, 0.04);
  b.box(materials.dark, 'bicycle saddle', x, 1.09, z - 0.24, 0.18, 0.06, 0.35);
  b.cylinder(materials.steel, 'bicycle crank', x, 0.55, z, 0.15, 0.09, 0, Math.PI / 2);
}

function props(group, b) {
  for (const z of [-78, -42, 2, 49, 79]) {
    const lamp = createStreetLamp();
    lamp.position.set(15, 0.08, z);
    group.add(lamp);
    b.solid(15, z, 0.56, 0.56, 'streetlight', lamp.position.y + STREET_LAMP_HEIGHT);
  }
  for (const z of [-70, -47, -23, 1, 24, 47, 70]) {
    const bench = createBench();
    bench.position.set(18.2, 0.08, z);
    bench.rotation.y = Math.PI / 2;
    group.add(bench);
    b.solid(18.2, z, 0.75, 2.0);
  }
  for (const z of [-75, -43, 5, 42, 78]) {
    b.box(materials.stone, 'coastal garden planter', -8.5, 0.16, z, 6.4, 0.18, 6.4);
    b.box(materials.soil, 'coastal garden soil', -8.5, 0.26, z, 6.1, 0.035, 6.1);
    for (const dx of [-2.4, 2.4]) for (const dz of [-2.4, -1.2, 0, 1.2, 2.4]) {
      b.sphere((dz === 0 || Math.abs(dz) === 2.4) ? materials.green : materials.greenLight, 'coastal garden shrubs', -8.5 + dx, 0.57, z + dz, 0.9, 0.64, 0.9);
    }
    const palm = createPalm();
    palm.position.set(-8.5, 0.27, z);
    palm.scale.setScalar(0.82);
    group.add(palm);
    b.solid(-8.5, z, 6.4, 6.4, 'landmark', palm.position.y + palm.userData.cameraHeight * palm.scale.y);
  }
  for (const z of [-74, -38, 4, 40, 77]) {
    const planter = createPlanter();
    planter.position.set(-3, 0.08, z);
    group.add(planter);
    b.solid(-3, z, 1.7, 0.92);
  }
  const kiosk = createKiosk();
  kiosk.position.set(-1.2, 0.08, 46);
  kiosk.rotation.y = Math.PI / 2;
  group.add(kiosk);
  b.solid(-1.2, 46, 0.8, 1.2);
  for (const [index, z] of [-80, 12, 76].entries()) {
    for (const offset of [-1.0, 1.0]) {
      b.box(materials.steel, 'bicycle rack uprights', 7.9, 0.5, z + offset, 0.08, 0.85, 0.08);
    }
    b.box(materials.steel, 'bicycle rack rail', 7.9, 0.91, z, 0.08, 0.08, 2.1);
    bicycle(b, 7.8, z, index === 1 ? materials.timber : materials.screen);
    b.solid(7.8, z, 0.75, 2.1);
  }
}

export function createWaterfront() {
  const group = new THREE.Group();
  group.name = 'waterfront promenade';
  const b = builder(group);
  surface(group, materials.paving, 'coast inland paving', -5.85, 0, 16.7, 180, 0.075);
  surface(group, materials.stone, 'continuous sea edge deck', 12.5, 0, 20, 180, 0.075);
  surface(group, materials.cycle, 'waterfront cycle lane', 4.5, 0, 4, 180, 0.081);
  const boards = new THREE.MeshStandardMaterial({ map: boardsTexture(), roughness: 0.88 });
  surface(group, boards, 'waterfront boardwalk', 18.5, 0, 8, 180, 0.081);
  for (const z of [-65, 36]) {
    surface(group, materials.wall, 'accessible cross promenade', -0.9, z, 26.2, 4.0, 0.085);
  }
  for (let z = -84; z <= 84; z += 8) b.box(materials.line, 'cycle lane centre marking', 4.5, 0.088, z, 0.08, 0.01, 2.6);
  for (let z = -88; z <= 88; z += 4) {
    b.cylinder(materials.steel, 'waterfront guardrail post', 21.85, 0.71, z, 0.12, 1.26);
    b.cylinder(materials.dark, 'waterfront guardrail foot', 21.85, 0.14, z, 0.26, 0.12);
  }
  for (const y of [0.72, 1.27]) b.box(materials.steel, 'waterfront guardrail', 21.85, y, 0, 0.09, 0.09, 180);
  b.solid(21.85, 0, 0.25, 180, 'fence');
  const coastLab = coastalCentre(b, group);
  plazaAndShelter(b);
  props(group, b);
  const colliders = b.finish();
  const routes = [
    [{x:10,z:-87},{x:10,z:-65},{x:10,z:-39},{x:10,z:-18},{x:10,z:10},{x:10,z:36},{x:10,z:60},{x:10,z:87}],
    [{x:-14,z:-65},{x:-7,z:-65},{x:0,z:-65},{x:10,z:-65}],
    [{x:10,z:-18},{x:5,z:-18},{x:0,z:-18},{x:-4,z:-18}],
    [{x:-14,z:36},{x:-7,z:36},{x:0,z:36},{x:10,z:36}],
  ];
  return { group, colliders, routes, hint: coastLab.hint, interact: coastLab.interact };
}
