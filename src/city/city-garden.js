import * as THREE from 'three';
import { createBench, createStreetLamp, createTree } from './street.js';
import { createRiverMaterial } from './river-material.js';

const POND_X = 17, POND_Z = 12, BRIDGE_END = 20, BRIDGE_HALF_WIDTH = 2;
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
function tuftGeometry() {
  const positions = [];
  for (let i = 0; i < 7; i += 1) {
    const angle = i * Math.PI * 2 / 7, x = Math.cos(angle), z = Math.sin(angle);
    const baseX = x * 0.12, baseZ = z * 0.12, width = 0.035, height = 0.25 + (i % 3) * 0.07;
    positions.push(baseX - z * width, 0, baseZ + x * width, baseX + z * width, 0, baseZ - x * width, baseX + x * 0.12, height, baseZ + z * 0.12);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}
const TUFT = tuftGeometry();
const material = {
  grass: new THREE.MeshStandardMaterial({ color: 0x668b70, roughness: 1 }),
  pathEdge: new THREE.MeshStandardMaterial({ color: 0xd0d3c4, roughness: 0.93 }),
  path: new THREE.MeshStandardMaterial({ color: 0xa7b2aa, roughness: 0.96 }),
  wood: new THREE.MeshStandardMaterial({ color: 0xa68868, roughness: 0.85 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x334b50, roughness: 0.7, metalness: 0.25 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x9eb6b2, roughness: 0.45, metalness: 0.55 }),
  roof: new THREE.MeshStandardMaterial({ color: 0x587c74, roughness: 0.75, metalness: 0.2 }),
  solar: new THREE.MeshStandardMaterial({ color: 0x365766, roughness: 0.4, metalness: 0.4 }),
  leaves: new THREE.MeshStandardMaterial({ color: 0x72966a, roughness: 1 }),
  grassBlade: new THREE.MeshStandardMaterial({ color: 0x769b6e, roughness: 1, side: THREE.DoubleSide }),
  flower: new THREE.MeshStandardMaterial({ color: 0xd6a28e, roughness: 0.9 }),
  glow: new THREE.MeshStandardMaterial({ color: 0xc6eee0, emissive: 0x70cdbb, emissiveIntensity: 0.2 }),
};

function grassTexture() {
  const size = 128, pixels = new Uint8Array(size * size * 4);
  let seed = 2873;
  for (let i = 0; i < size * size; i += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const shade = 218 + seed % 38, offset = i * 4;
    pixels[offset] = pixels[offset + 1] = pixels[offset + 2] = shade;
    pixels[offset + 3] = 255;
  }
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(26, 26);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
material.grass.map = grassTexture();

function bridgeHeight(x) {
  return 0.55 * Math.min(1, Math.max(0, (BRIDGE_END - Math.abs(x)) / 5));
}

export function cityGardenGround(x, z) {
  if (Math.abs(x) <= BRIDGE_END && Math.abs(z) <= BRIDGE_HALF_WIDTH) return bridgeHeight(x);
  return (x / POND_X) ** 2 + (z / POND_Z) ** 2 < 1 ? null : 0;
}

function builder(group) {
  const batches = new Map(), colliders = [], dummy = new THREE.Object3D();
  function part(geometry, mat, x, y, z, width, height, depth, rotation = 0) {
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const byMaterial = batches.get(geometry);
    if (!byMaterial.has(mat)) byMaterial.set(mat, []);
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, 0, rotation);
    dummy.scale.set(width, height, depth);
    dummy.updateMatrix();
    byMaterial.get(mat).push(dummy.matrix.clone());
  }
  const box = (mat, x, y, z, width, height, depth, rotation = 0) => part(BOX, mat, x, y, z, width, height, depth, rotation);
  const cylinder = (mat, x, y, z, diameter, height) => part(CYLINDER, mat, x, y, z, diameter, height, diameter);
  const tuft = (x, z, scale) => part(TUFT, material.grassBlade, x, 0.02, z, scale, scale, scale);
  const solid = (x, z, width, depth, kind = 'landmark', cameraMaxY) => colliders.push({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2, kind, ...(cameraMaxY === undefined ? {} : { cameraMaxY }) });
  function finish() {
    for (const [geometry, byMaterial] of batches) for (const [mat, matrices] of byMaterial) {
      const mesh = new THREE.InstancedMesh(geometry, mat, matrices.length);
      matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = mat !== material.glow && mat !== material.grassBlade;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return colliders;
  }
  return { box, cylinder, tuft, solid, finish };
}

function ribbon(group, points, width, mat, height, name) {
  const positions = [], indices = [];
  for (let i = 0; i < points.length; i += 1) {
    const before = points[Math.max(0, i - 1)], after = points[Math.min(points.length - 1, i + 1)];
    const dx = after.x - before.x, dz = after.z - before.z, length = Math.hypot(dx, dz);
    for (const side of [-1, 1]) positions.push(points[i].x - side * dz / length * width / 2, height, points[i].z + side * dx / length * width / 2);
    if (i < points.length - 1) {
      const n = i * 2;
      indices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.name = name;
  mesh.receiveShadow = true;
  group.add(mesh);
}

function path(group, points, name) {
  ribbon(group, points, 6.0, material.pathEdge, 0.018, `${name} border`);
  ribbon(group, points, 5.25, material.path, 0.022, name);
}

function bridge(group, b) {
  const points = [-20, -15, 0, 15, 20], vertices = [], indices = [];
  for (let i = 0; i < points.length; i += 1) {
    const x = points[i], y = bridgeHeight(x) + 0.025;
    vertices.push(x, y, -BRIDGE_HALF_WIDTH, x, y, BRIDGE_HALF_WIDTH);
    if (i < points.length - 1) {
      const n = i * 2;
      indices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const deck = new THREE.Mesh(geometry, material.wood);
  deck.name = 'garden pedestrian bridge deck';
  deck.receiveShadow = true;
  group.add(deck);
  for (let x = -19.5; x <= 19.5; x += 0.5) {
    const slope = Math.abs(x) > 15 ? (x < 0 ? 0.11 : -0.11) : 0;
    b.box(material.dark, x, bridgeHeight(x) + 0.032, 0, 0.025, 0.008, 3.9, Math.atan(slope));
  }
  for (const side of [-1, 1]) {
    const z = side * 2.12;
    for (let i = 0; i < points.length - 1; i += 1) {
      const a = points[i], c = points[i + 1], dy = bridgeHeight(c) - bridgeHeight(a);
      const length = Math.hypot(c - a, dy), angle = Math.atan2(dy, c - a);
      b.box(material.steel, (a + c) / 2, (bridgeHeight(a) + bridgeHeight(c)) / 2 + 1.02, z, length, 0.09, 0.09, angle);
      b.box(material.steel, (a + c) / 2, (bridgeHeight(a) + bridgeHeight(c)) / 2 + 0.48, z, length, 0.06, 0.06, angle);
    }
    for (const x of [-19.2, -15, -10, -5, 0, 5, 10, 15, 19.2]) b.box(material.dark, x, bridgeHeight(x) + 0.55, z, 0.09, 1.1, 0.09);
    b.solid(0, z, 39.2, 0.12);
  }
}

function sign(group) {
  const canvas = document.createElement('canvas');
  canvas.width = 768; canvas.height = 384;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('水景公园导览牌无法创建：缺少 Canvas 2D');
  ctx.fillStyle = '#e4e6d5'; ctx.fillRect(0, 0, 768, 384);
  ctx.fillStyle = '#355953'; ctx.fillRect(0, 0, 768, 80);
  ctx.fillStyle = '#f1f1dd'; ctx.font = 'bold 38px sans-serif'; ctx.fillText('SOUTH BANK GARDEN', 28, 54);
  ctx.fillStyle = '#7c9f82'; ctx.fillRect(32, 105, 285, 235);
  ctx.strokeStyle = '#dce6d2'; ctx.lineWidth = 16; ctx.beginPath(); ctx.ellipse(175, 220, 106, 82, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#5b9ca2'; ctx.beginPath(); ctx.ellipse(175, 220, 43, 30, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e7d0a7'; ctx.fillRect(125, 214, 100, 12);
  ctx.fillStyle = '#36534a'; ctx.font = 'bold 30px sans-serif'; ctx.fillText('GARDEN WALK', 365, 155);
  ctx.font = '24px sans-serif'; ctx.fillText('POND  /  FOOTBRIDGE', 365, 210);
  ctx.fillText('PAVILION  /  ART', 365, 260);
  ctx.font = '19px sans-serif'; ctx.fillText('Please enjoy the open space', 365, 315);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.1), new THREE.MeshBasicMaterial({ map: texture }));
  panel.position.set(-28, 2.15, 12.95);
  group.add(panel);
}

function parkFurniture(group, b) {
  for (const dx of [-6, 6]) for (const dz of [-5, 5]) {
    const x = -28 + dx, z = 18 + dz;
    b.box(material.dark, x, 1.9, z, 0.18, 3.8, 0.18);
    b.solid(x, z, 0.25, 0.25);
  }
  b.box(material.roof, -28, 3.9, 18, 13.2, 0.22, 11.2);
  for (const z of [14, 16, 18, 20, 22]) b.box(material.wood, -28, 4.03, z, 12.6, 0.07, 0.35);
  b.box(material.solar, -26, 4.1, 18, 3.3, 0.05, 2.4);
  b.box(material.dark, -28, 2.15, 12.85, 4.5, 2.3, 0.16);
  b.solid(-28, 12.85, 4.5, 0.2);
  sign(group);
  for (const x of [-32, -24]) {
    const bench = createBench();
    bench.position.set(x, 0, 20.5);
    group.add(bench);
    b.solid(x, 20.5, 2.0, 0.8);
  }
  b.cylinder(material.dark, 27, 0.35, -22, 4, 0.7);
  b.cylinder(material.steel, 27, 0.8, -22, 1.2, 0.35);
  const outer = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.12, 8, 48), material.steel);
  outer.position.set(27, 3.5, -22);
  outer.rotation.y = 0.5;
  group.add(outer);
  const inner = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.07, 8, 48), material.glow);
  inner.position.set(27, 3.5, -22);
  inner.rotation.set(0.5, -0.4, 0.3);
  group.add(inner);
  b.solid(27, -22, 4, 4);
  for (const [x, z, rotation] of [[-44,-28,0],[44,-28,0],[-44,28,Math.PI],[44,28,Math.PI],[-15,-51,0],[15,-51,0],[-15,51,Math.PI],[15,51,Math.PI]]) {
    const bench = createBench();
    bench.position.set(x, 0, z);
    bench.rotation.y = rotation;
    group.add(bench);
    b.solid(x, z, 2.0, 0.8);
  }
  for (const [x, z] of [[-51,-19],[-51,19],[51,-19],[51,19],[-18,-50],[18,-50],[-18,50],[18,50]]) {
    const lamp = createStreetLamp();
    lamp.position.set(x, 0, z);
    group.add(lamp);
    b.solid(x, z, 0.56, 0.56, 'streetlight');
  }
  for (const [x, z] of [[-53,-53],[-34,-53],[-18,-53],[18,-53],[34,-53],[53,-53],[-53,53],[-34,53],[-18,53],[18,53],[34,53],[53,53],[-54,-32],[-54,32],[54,-32],[54,32],[-26,-12],[26,12]]) {
    const tree = createTree();
    tree.position.set(x, 0, z);
    group.add(tree);
    b.solid(x, z, 1.94, 1.94, 'landmark', tree.position.y + tree.userData.cameraHeight * tree.scale.y);
  }
  for (const [x, z] of [[-35,-19],[-24,-28],[35,19],[24,28]]) {
    b.box(material.dark, x, 0.18, z, 4.5, 0.32, 2.1);
    b.box(material.leaves, x, 0.38, z, 4.3, 0.15, 1.9);
    for (const dx of [-1.5, -0.5, 0.5, 1.5]) b.cylinder(material.flower, x + dx, 0.62, z, 0.3, 0.45);
    b.solid(x, z, 4.5, 2.1);
  }
  const light = new THREE.PointLight(0xffdfae, 0, 20, 2);
  light.name = 'garden pavilion light';
  light.position.set(-28, 3.3, 18);
  light.visible = false;
  group.add(light);
  return light;
}

function groundCover(b) {
  let seed = 713;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 0x100000000; };
  for (let x = -55; x <= 55; x += 3.5) for (let z = -57; z <= 57; z += 3.5) {
    if (random() > 0.22) continue;
    const px = x + random() * 1.4 - 0.7, pz = z + random() * 1.4 - 0.7;
    const ring = Math.hypot(px / 46, pz / 44);
    if (Math.abs(ring - 1) < 0.10 || Math.abs(pz) < 4 || Math.abs(px) < 4 || (px / 21) ** 2 + (pz / 16) ** 2 < 1) continue;
    if (px > -38 && px < -18 && pz > 10 && pz < 26 || px > 20 && px < 35 && pz > -30 && pz < -14) continue;
    b.tuft(px, pz, 0.8 + random() * 0.5);
    if (random() < 0.27) b.cylinder(material.flower, px, 0.32, pz, 0.13, 0.15);
  }
}

export function createCityGarden(sky, time) {
  const group = new THREE.Group();
  group.name = 'south bank garden';
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(119, 125), material.grass);
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = 0.005;
  grass.receiveShadow = true;
  group.add(grass);
  const ring = Array.from({ length: 97 }, (_, i) => ({ x: 46 * Math.cos(i * Math.PI * 2 / 96), z: 44 * Math.sin(i * Math.PI * 2 / 96) }));
  const westEast = [{ x: -59.5, z: 0 }, { x: -20, z: 0 }, { x: 20, z: 0 }, { x: 59.5, z: 0 }];
  const north = [{ x: 0, z: -62.5 }, { x: 0, z: -44 }, { x: 0, z: -15 }];
  const south = [{ x: 0, z: 62.5 }, { x: 0, z: 44 }, { x: 0, z: 15 }];
  const trails = [ring.filter((point, index) => index % 4 === 0),
    [-59.5, -46, -20, 0, 20, 46, 59.5].map((x) => ({ x, z: 0 })), north, south];
  path(group, ring, 'garden circular walk');
  path(group, westEast, 'garden bridge approach');
  path(group, north, 'garden north approach');
  path(group, south, 'garden south approach');
  const border = new THREE.Mesh(new THREE.RingGeometry(0.87, 1, 64), material.pathEdge);
  border.rotation.x = -Math.PI / 2;
  border.scale.set(20, 15, 1);
  border.position.y = 0.028;
  group.add(border);
  const pond = new THREE.Mesh(new THREE.CircleGeometry(1, 64), createRiverMaterial(sky, time));
  pond.name = 'garden pond';
  pond.rotation.x = -Math.PI / 2;
  pond.scale.set(POND_X, POND_Z, 1);
  pond.position.y = 0.045;
  group.add(pond);
  const b = builder(group);
  for (const side of [-1, 1]) for (let z = BRIDGE_HALF_WIDTH; z < POND_Z;) {
    const end = Math.min(POND_Z, z + (z >= 10 ? 0.1 : 0.25));
    const x = POND_X * Math.sqrt(Math.max(0, 1 - (z / POND_Z) ** 2));
    b.solid(0, side * (z + end) / 2, x * 2, end - z, 'water');
    z = end;
  }
  bridge(group, b);
  const pavilionLight = parkFurniture(group, b);
  groundCover(b);
  const colliders = b.finish();
  return {
    group,
    colliders,
    trails,
    routes: [
      { points: ring, capacity: 6, workwear: false },
      { points: westEast, capacity: 1, workwear: false },
      { points: north, capacity: 1, workwear: false },
      { points: south, capacity: 1, workwear: false },
      { points: [{ x: -46, z: 0 }, { x: -45, z: 16 }, { x: -41, z: 23 }, { x: -37, z: 27 }, { x: -32, z: 26 }, { x: -32, z: 21.26 }], capacity: 1, pauseEnd: 12, seat: true },
      { points: [{ x: 0, z: 44 }, { x: -15, z: 42 }, { x: -20, z: 32 }, { x: -24, z: 27 }, { x: -24, z: 21.26 }], capacity: 1, pauseEnd: 12, seat: true },
    ],
    update(position, night) {
      material.glow.emissiveIntensity = 0.2 + night * 1.1;
      pavilionLight.visible = night > 0.02 && Math.hypot(position.x + 28, position.y - 3.3, position.z - 18) < 70;
      pavilionLight.intensity = 55 * night;
    },
  };
}
