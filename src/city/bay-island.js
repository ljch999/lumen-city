import * as THREE from 'three';
import { BAY_COAST, BAY_ISLAND, COAST_X, PIER, WORLD_LIMIT, isBayBridge, isBayIsland } from './districts.js';
import { createRealisticTree } from './realistic-trees.js';

const CENTER_X = 820, CENTER_Z = -450;
const BOX = new THREE.BoxGeometry(1, 1, 1);
const materials = {
  land: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 1 }),
  meadow: new THREE.MeshStandardMaterial({ color: 0x9aab83, roughness: 1 }),
  garden: new THREE.MeshStandardMaterial({ color: 0x718e70, roughness: 1 }),
  shore: new THREE.MeshStandardMaterial({ color: 0x8c9e86, roughness: 1, side: THREE.DoubleSide }),
  road: new THREE.MeshStandardMaterial({ color: 0x34494d, roughness: 0.96 }),
  walk: new THREE.MeshStandardMaterial({ color: 0xb6c7bd, roughness: 0.9 }),
  stripe: new THREE.MeshStandardMaterial({ color: 0xd9dfcf, roughness: 0.9 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x263f46, roughness: 0.68, metalness: 0.2 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x5a7776, roughness: 0.5, metalness: 0.45 }),
  white: new THREE.MeshStandardMaterial({ color: 0xe0e9dc, roughness: 0.78 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x94765c, roughness: 0.88 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x7dc4c5, roughness: 0.2, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide }),
  light: new THREE.MeshStandardMaterial({ color: 0xaff8e8, emissive: 0x5ac4b2, emissiveIntensity: 0.45, roughness: 0.55 }),
  solar: new THREE.MeshStandardMaterial({ color: 0x274e5b, metalness: 0.45, roughness: 0.4 }),
  sample: new THREE.MeshStandardMaterial({ color: 0x429c9f, transparent: true, opacity: 0.7, roughness: 0.35 }),
};

function islandHeight(x, z) {
  const u = (x - BAY_ISLAND.minX) / (BAY_ISLAND.maxX - BAY_ISLAND.minX);
  const v = (z - BAY_ISLAND.minZ) / (BAY_ISLAND.maxZ - BAY_ISLAND.minZ);
  const natural = 2 + 3 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
  const centerU = (CENTER_X - BAY_ISLAND.minX) / (BAY_ISLAND.maxX - BAY_ISLAND.minX);
  const centerV = (CENTER_Z - BAY_ISLAND.minZ) / (BAY_ISLAND.maxZ - BAY_ISLAND.minZ);
  const plateau = 2 + 3 * Math.sin(Math.PI * centerU) * Math.sin(Math.PI * centerV);
  const distance = Math.max(Math.abs(x - CENTER_X) / 24, Math.abs(z - CENTER_Z) / 18);
  return THREE.MathUtils.lerp(plateau, natural, THREE.MathUtils.smoothstep(distance, 1, 1.45));
}

export function bayGroundHeight(x, z) {
  if (isBayBridge(x, z)) {
    if (x <= BAY_ISLAND.minX) return (x - COAST_X) * 2 / (BAY_ISLAND.minX - COAST_X);
    const blend = THREE.MathUtils.smoothstep(x, BAY_ISLAND.minX, BAY_ISLAND.minX + BAY_ISLAND.bridgeOverlap);
    return THREE.MathUtils.lerp(2, islandHeight(x, z), blend);
  }
  return isBayIsland(x, z) ? islandHeight(x, z) : null;
}

export function bayWaterObstacles() {
  const limit = WORLD_LIMIT + 2;
  const cuts = [-limit, BAY_ISLAND.minZ, -462, -438, BAY_ISLAND.maxZ, PIER.minZ, PIER.maxZ, limit];
  const boxes = [];
  for (let i = 1; i < cuts.length; i += 1) {
    const minZ = cuts[i - 1], maxZ = cuts[i], middle = (minZ + maxZ) / 2;
    let left = COAST_X, right = COAST_X;
    if (middle > BAY_ISLAND.minZ && middle < BAY_ISLAND.maxZ) {
      left = Math.abs(middle - BAY_ISLAND.bridgeZ) < BAY_ISLAND.bridgeHalfWidth ? COAST_X : BAY_ISLAND.minX;
      right = BAY_ISLAND.maxX;
    } else if (middle > PIER.minZ && middle < PIER.maxZ) right = PIER.maxX;
    if (left > COAST_X) boxes.push({ minX: COAST_X, maxX: left, minZ, maxZ, kind: 'water' });
    if (right < limit) boxes.push({ minX: right, maxX: limit, minZ, maxZ, kind: 'water' });
  }
  return boxes;
}

function surface(path, width, heightAt, material, name, elevation = 0.035) {
  const points = [], indices = [];
  for (let i = 0; i < path.length; i += 1) {
    const before = path[Math.max(0, i - 1)], after = path[Math.min(path.length - 1, i + 1)];
    const dx = after.x - before.x, dz = after.z - before.z, length = Math.hypot(dx, dz);
    const nx = -dz / length, nz = dx / length;
    for (const side of [-1, 1]) {
      const x = path[i].x + side * nx * width / 2, z = path[i].z + side * nz * width / 2;
      points.push(x, heightAt(x, z) + elevation, z);
    }
    if (i) { const a = (i - 1) * 2, b = i * 2; indices.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material); mesh.name = name; mesh.receiveShadow = true;
  return mesh;
}

function subdivide(path, interval) {
  const result = [path[0]];
  for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1], b = path[i], count = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / interval);
    for (let j = 1; j <= count; j += 1) result.push({ x: THREE.MathUtils.lerp(a.x, b.x, j / count), z: THREE.MathUtils.lerp(a.z, b.z, j / count) });
  }
  return result;
}

function groundPatch(cx, cz, radiusX, radiusZ, material) {
  const positions = [], indices = [], rings = 5, segments = 32;
  for (let ring = 0; ring <= rings; ring += 1) for (let i = 0; i <= segments; i += 1) {
    const angle = i * Math.PI * 2 / segments, radius = ring / rings * (1 + 0.08 * Math.sin(angle * 3));
    const x = cx + Math.cos(angle) * radiusX * radius, z = cz + Math.sin(angle) * radiusZ * radius;
    positions.push(x, bayGroundHeight(x, z) + 0.018, z);
    if (ring && i) {
      const a = (ring - 1) * (segments + 1) + i - 1, b = ring * (segments + 1) + i - 1;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material); mesh.receiveShadow = true;
  return mesh;
}

export function createBayIsland() {
  const group = new THREE.Group(), colliders = [], meshes = new Map(), matrix = new THREE.Object3D(), rotors = [];
  group.name = 'Bay Island coastal district';
  function box(material, x, y, z, width, height, depth, rotationY = 0, rotationX = 0) {
    if (!meshes.has(material)) meshes.set(material, []);
    matrix.position.set(x, y, z); matrix.rotation.set(rotationX, rotationY, 0); matrix.scale.set(width, height, depth); matrix.updateMatrix();
    meshes.get(material).push(matrix.matrix.clone());
  }
  function solid(x, z, width, depth, top, kind = 'building') {
    colliders.push({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2, kind, cameraMaxY: top, flightMaxY: top });
  }
  const coastCenter = { x: (BAY_ISLAND.minX + BAY_ISLAND.maxX) / 2, z: (BAY_ISLAND.minZ + BAY_ISLAND.maxZ) / 2 };
  const positions = [], colors = [], indices = [], rings = 32, count = BAY_COAST.length;
  const grass = new THREE.Color(0x789476), meadow = new THREE.Color(0x9daa83), sand = new THREE.Color(0xb5ac8c), tint = new THREE.Color();
  function terrainVertex(x, z, ratio, angle) {
    // Sample just inside the polygon at its edge to avoid floating-point ambiguity.
    const sample = ratio === 1 ? 1 - 1e-8 : 1;
    const y = bayGroundHeight(coastCenter.x + (x - coastCenter.x) * sample, coastCenter.z + (z - coastCenter.z) * sample);
    if (y === null) throw new Error(`海屿地形顶点缺少地面：${x}, ${z}`);
    positions.push(x, y, z);
    const variation = 0.2 + 0.12 * Math.sin(x * 0.038) * Math.cos(z * 0.047);
    const shoreStart = 0.90 + 0.014 * Math.sin(angle * 5 + 0.7);
    tint.copy(grass).lerp(meadow, variation).lerp(sand, 0.68 * THREE.MathUtils.smoothstep(ratio, shoreStart, 1));
    colors.push(tint.r, tint.g, tint.b);
  }
  terrainVertex(coastCenter.x, coastCenter.z, 0, 0);
  for (let ring = 1; ring <= rings; ring += 1) {
    const ratio = ring / rings;
    for (let i = 0; i < count; i += 1) {
      const point = BAY_COAST[i], angle = i * Math.PI * 2 / count;
      terrainVertex(THREE.MathUtils.lerp(coastCenter.x, point.x, ratio), THREE.MathUtils.lerp(coastCenter.z, point.z, ratio), ratio, angle);
      const next = (i + 1) % count, outer = 1 + (ring - 1) * count;
      if (ring === 1) indices.push(0, outer + next, outer + i);
      else {
        const inner = outer - count;
        indices.push(inner + i, inner + next, outer + i, inner + next, outer + next, outer + i);
      }
    }
  }
  const terrainGeometry = new THREE.BufferGeometry();
  terrainGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  terrainGeometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  terrainGeometry.setIndex(indices); terrainGeometry.computeVertexNormals();
  const terrain = new THREE.Mesh(terrainGeometry, materials.land); terrain.name = 'Bay Island walkable terrain'; terrain.receiveShadow = true; group.add(terrain);
  group.add(groundPatch(820, -410, 31, 23, materials.garden));
  group.add(groundPatch(766, -496, 28, 18, materials.meadow));
  group.add(groundPatch(820, -275, 45, 22, materials.meadow));
  const coastPositions = [], coastIndices = [];
  for (const [i, { x, z }] of BAY_COAST.entries()) {
    const y = positions[(1 + (rings - 1) * count + i) * 3 + 1];
    coastPositions.push(x, y, z, x, -1.2, z);
  }
  for (let i = 0; i < count; i += 1) { const a = i * 2, b = ((i + 1) % count) * 2; coastIndices.push(a, a + 1, b, a + 1, b + 1, b); }
  const coastGeometry = new THREE.BufferGeometry(); coastGeometry.setAttribute('position', new THREE.Float32BufferAttribute(coastPositions, 3));
  coastGeometry.setIndex(coastIndices); coastGeometry.computeVertexNormals(); group.add(new THREE.Mesh(coastGeometry, materials.shore));

  const loop = Array.from({ length: 49 }, (_, i) => ({ x: CENTER_X - 140 * Math.cos(i * Math.PI / 24), z: CENTER_Z - 110 * Math.sin(i * Math.PI / 24) }));
  const bridge = [{ x: 405, z: CENTER_Z }, { x: COAST_X, z: CENTER_Z }, { x: BAY_ISLAND.minX, z: CENTER_Z }, loop[0]];
  const bridgeHeight = (x) => x <= COAST_X ? 0 : x <= BAY_ISLAND.minX ? (x - COAST_X) * 2 / (BAY_ISLAND.minX - COAST_X) : bayGroundHeight(x, CENTER_Z);
  group.add(surface(subdivide(bridge, 5), 24, bridgeHeight, materials.walk, 'Bay Island bridge deck'));
  group.add(surface(subdivide(bridge, 5), 15, bridgeHeight, materials.road, 'Bay Island bridge road', 0.06));
  group.add(surface(loop, 18, bayGroundHeight, materials.walk, 'Bay Island loop sidewalks'));
  group.add(surface(loop, 13, bayGroundHeight, materials.road, 'Bay Island loop road', 0.06));
  const path = [{ x: CENTER_X, z: CENTER_Z + 110 }, { x: CENTER_X, z: CENTER_Z + 17 }];
  const southPath = [{ x: CENTER_X, z: CENTER_Z + 110 }, { x: CENTER_X, z: -265 }];
  const eastPath = [{ x: CENTER_X + 140, z: CENTER_Z }, { x: 990, z: CENTER_Z }];
  group.add(surface(subdivide(path, 5), 4, bayGroundHeight, materials.walk, 'Bay Island research center path'));
  group.add(surface(subdivide(southPath, 5), 4, bayGroundHeight, materials.walk, 'Bay Island south shore path'));
  group.add(surface(subdivide(eastPath, 5), 4, bayGroundHeight, materials.walk, 'Bay Island east lookout path'));
  group.add(surface(subdivide([{ x: 785, z: -265 }, { x: 855, z: -265 }], 5), 12, bayGroundHeight, materials.wood, 'Bay Island shore boardwalk'));
  group.add(surface(subdivide([{ x: 985, z: -450 }, { x: 999, z: -450 }], 5), 20, bayGroundHeight, materials.wood, 'Bay Island east lookout'));
  for (let x = 450; x < 630; x += 10) {
    const y = bridgeHeight(x);
    box(materials.stripe, x, y + 0.055, CENTER_Z, 5, 0.025, 0.16);
    for (const side of [-1, 1]) {
      box(materials.frame, x, y + 0.65, CENTER_Z + side * 11.7, 0.16, 1.3, 0.16);
      box(materials.frame, x + 5, y + 1.22, CENTER_Z + side * 11.7, 10.1, 0.11, 0.11);
      box(materials.dark, x, y - 1.28, CENTER_Z + side * 10.3, 1.2, 2.5, 1.2);
    }
  }
  for (const side of [-1, 1]) solid((COAST_X + BAY_ISLAND.minX) / 2, CENTER_Z + side * 11.7,
    BAY_ISLAND.minX - COAST_X, 0.3, 3.4);
  for (let x = 785; x <= 855; x += 5) {
    const y = bayGroundHeight(x, -259);
    box(materials.frame, x, y + 0.65, -259, 0.15, 1.3, 0.15);
    if (x < 855) box(materials.frame, x + 2.5, y + 1.15, -259, 5.1, 0.12, 0.12);
  }
  solid(820, -259, 70, 0.3, bayGroundHeight(820, -259) + 1.4);
  for (let z = -460; z <= -440; z += 5) {
    const y = bayGroundHeight(999, z);
    box(materials.frame, 999, y + 0.65, z, 0.15, 1.3, 0.15);
    if (z < -440) box(materials.frame, 999, y + 1.15, z + 2.5, 0.12, 0.12, 5.1);
  }
  solid(999, -450, 0.3, 20, bayGroundHeight(999, -450) + 1.4);
  for (let i = 0; i < loop.length - 1; i += 2) {
    const a = loop[i], b = loop[i + 1], x = (a.x + b.x) / 2, z = (a.z + b.z) / 2;
    const length = Math.hypot(b.x - a.x, b.z - a.z) * 0.65;
    box(materials.stripe, x, bayGroundHeight(x, z) + 0.07, z, length, 0.025, 0.14, -Math.atan2(b.z - a.z, b.x - a.x));
  }

  const floor = bayGroundHeight(CENTER_X, CENTER_Z), front = CENTER_Z + 11, back = CENTER_Z - 11;
  box(materials.white, CENTER_X, floor + 0.05, CENTER_Z, 40, 0.1, 22);
  box(materials.dark, CENTER_X, floor + 5.9, CENTER_Z, 40.4, 0.25, 22.4);
  for (const side of [-1, 1]) {
    box(materials.glass, CENTER_X + side * 19.9, floor + 3, CENTER_Z, 0.12, 5.4, 22);
    box(materials.frame, CENTER_X + side * 19.9, floor + 0.4, CENTER_Z, 0.2, 0.8, 22);
    solid(CENTER_X + side * 19.9, CENTER_Z, 0.2, 22, floor + 6);
    const x = CENTER_X + side * 10.5;
    box(materials.glass, x, floor + 3, front, 17, 5.4, 0.1);
    box(materials.frame, x, floor + 0.4, front, 17, 0.8, 0.2);
    solid(x, front, 17, 0.2, floor + 6);
    for (const dx of [-7.8, -3.9, 0, 3.9, 7.8]) box(materials.frame, x + dx, floor + 3, front, 0.1, 5.5, 0.12);
  }
  box(materials.dark, CENTER_X, floor + 3, back, 40, 6, 0.2);
  solid(CENTER_X, back, 40, 0.2, floor + 6);
  for (const x of [CENTER_X - 2, CENTER_X + 2]) box(materials.frame, x, floor + 2, front, 0.1, 4, 0.15);
  box(materials.frame, CENTER_X, floor + 4.9, front, 4, 2.2, 0.2);
  box(materials.dark, CENTER_X, floor + 5.2, front + 0.12, 15, 0.9, 0.18);
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 128;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('海屿研究中心无法创建标识：Canvas 2D 不可用');
  context.fillStyle = '#143c42'; context.fillRect(0, 0, 1024, 128); context.fillStyle = '#b9f5dc';
  context.font = 'bold 72px sans-serif'; context.fillText('BAY ISLAND  /  ECO LAB', 28, 91);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(14.4, 0.78), new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.25 }));
  sign.position.set(CENTER_X, floor + 5.2, front + 0.23); group.add(sign);
  for (const x of [CENTER_X - 12, CENTER_X, CENTER_X + 12]) box(materials.light, x, floor + 5.7, CENTER_Z, 7, 0.07, 0.12);
  box(materials.wood, CENTER_X - 12, floor + 0.65, CENTER_Z - 5, 7, 1.3, 2);
  box(materials.white, CENTER_X - 12, floor + 1.35, CENTER_Z - 5, 7.2, 0.08, 2.2);
  solid(CENTER_X - 12, CENTER_Z - 5, 7.2, 2.2, floor + 1.4, 'prop');
  // Reception desk: a raised display, keyboard and printed visitor guide.
  box(materials.frame, CENTER_X - 12.8, floor + 1.49, CENTER_Z - 5, 0.65, 0.24, 0.36);
  box(materials.dark, CENTER_X - 12.8, floor + 1.95, CENTER_Z - 5.05, 1.2, 0.8, 0.1);
  box(materials.light, CENTER_X - 12.8, floor + 1.95, CENTER_Z - 4.985, 1.04, 0.64, 0.025);
  box(materials.dark, CENTER_X - 12.8, floor + 1.41, CENTER_Z - 4.48, 1.05, 0.05, 0.35);
  for (let i = -4; i <= 4; i += 1) box(materials.frame, CENTER_X - 12.8 + i * 0.1, floor + 1.44, CENTER_Z - 4.48, 0.06, 0.01, 0.25);
  box(materials.white, CENTER_X - 10.2, floor + 1.42, CENTER_Z - 4.55, 0.9, 0.06, 0.55, 0.18);
  box(materials.light, CENTER_X - 10.2, floor + 1.455, CENTER_Z - 4.55, 0.65, 0.01, 0.05, 0.18);
  box(materials.dark, CENTER_X + 9, floor + 0.7, CENTER_Z - 5, 7, 1.4, 4);
  box(materials.solar, CENTER_X + 9, floor + 1.44, CENTER_Z - 5, 7.2, 0.08, 4.2);
  solid(CENTER_X + 9, CENTER_Z - 5, 7.2, 4.2, floor + 1.5, 'prop');
  // A small coastal city model and a glass water-sampling tank share the exhibit table.
  for (const [x, z, h] of [[-2.5, -5.9, 0.8], [-1.65, -5.25, 1.35], [-0.8, -5.9, 0.95], [-1.9, -4.3, 0.6]]) {
    box(materials.frame, CENTER_X + 9 + x, floor + 1.5 + h / 2, CENTER_Z + z, 0.65, h, 0.65);
    box(materials.light, CENTER_X + 9 + x, floor + 1.5 + h, CENTER_Z + z, 0.67, 0.05, 0.67);
  }
  const tankX = CENTER_X + 10.5, tankZ = CENTER_Z - 5.15;
  box(materials.dark, tankX, floor + 1.56, tankZ, 2.2, 0.12, 2);
  box(materials.sample, tankX, floor + 2.05, tankZ, 2, 0.85, 1.8);
  box(materials.glass, tankX, floor + 2.3, tankZ - 0.98, 2.2, 1.45, 0.06);
  box(materials.glass, tankX, floor + 2.3, tankZ + 0.98, 2.2, 1.45, 0.06);
  for (const side of [-1, 1]) {
    box(materials.glass, tankX + side * 1.07, floor + 2.3, tankZ, 0.06, 1.45, 2);
    box(materials.frame, tankX + side * 1.08, floor + 2.3, tankZ + 0.98, 0.06, 1.45, 0.06);
  }
  box(materials.frame, tankX, floor + 3.04, tankZ, 2.2, 0.08, 2);
  for (const x of [CENTER_X - 12, CENTER_X + 12]) {
    box(materials.dark, x, floor + 0.48, CENTER_Z + 2, 2.4, 0.96, 1.7);
    box(materials.frame, x, floor + 1.02, CENTER_Z + 2, 2.5, 0.12, 1.8);
    box(materials.solar, x, floor + 1.1, CENTER_Z + 2, 2.1, 0.06, 1.35);
    for (const dx of [-0.65, 0, 0.65]) box(materials.light, x + dx, floor + 1.14, CENTER_Z + 2, 0.35, 0.03, 0.65);
    solid(x, CENTER_Z + 2, 2.5, 1.8, floor + 1.2, 'prop');
  }
  const displays = [
    ['01  COASTAL HABITATS', 'SHORELINE / BIODIVERSITY'],
    ['02  WATER MONITORING', 'TIDE / TEMPERATURE / QUALITY'],
    ['03  CLEAN ENERGY', 'WIND / SOLAR / STORAGE'],
    ['04  CITY AND OCEAN', 'RESEARCH / COMMUNITY'],
  ];
  for (const [index, x] of [-15, -5, 5, 15].entries()) {
    box(materials.dark, CENTER_X + x, floor + 3.3, back + 0.15, 8, 2.4, 0.12);
    const board = document.createElement('canvas'); board.width = 768; board.height = 224;
    const ctx = board.getContext('2d');
    if (!ctx) throw new Error('海屿研究展板无法创建：Canvas 2D 不可用');
    ctx.fillStyle = '#153b42'; ctx.fillRect(0, 0, 768, 224);
    ctx.fillStyle = '#c9f8e7'; ctx.font = 'bold 34px sans-serif'; ctx.fillText(displays[index][0], 24, 52);
    ctx.fillStyle = '#97c9c2'; ctx.font = '22px sans-serif'; ctx.fillText(displays[index][1], 24, 88);
    ctx.strokeStyle = '#5c9c98'; ctx.lineWidth = 2;
    for (const y of [125, 155, 185]) { ctx.beginPath(); ctx.moveTo(24, y); ctx.lineTo(744, y); ctx.stroke(); }
    ctx.strokeStyle = '#a6efda'; ctx.lineWidth = 5; ctx.beginPath();
    for (let i = 0; i <= 12; i += 1) {
      const px = 25 + i * 59, py = 158 - 24 * Math.sin(i * 0.65 + index) - index * 3;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.fillStyle = '#97c9c2'; ctx.font = '16px sans-serif'; ctx.fillText('ILLUSTRATIVE DATA', 580, 211);
    const map = new THREE.CanvasTexture(board); map.colorSpace = THREE.SRGBColorSpace;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 2.15), new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.32 }));
    screen.position.set(CENTER_X + x, floor + 3.3, back + 0.23); group.add(screen);
  }

  for (const [x, z] of [[728, -515], [894, -545]]) {
    const y = bayGroundHeight(x, z), turbine = new THREE.Group(); turbine.position.set(x, y + 32, z);
    box(materials.white, x, y + 16, z, 1.6, 32, 1.6);
    solid(x, z, 1.8, 1.8, y + 34, 'prop');
    const hub = new THREE.Mesh(new THREE.SphereGeometry(1.5, 16, 10), materials.frame); turbine.add(hub);
    for (let blade = 0; blade < 3; blade += 1) {
      const arm = new THREE.Group(); arm.rotation.z = blade * Math.PI * 2 / 3;
      const vane = new THREE.Mesh(new THREE.BoxGeometry(1, 12, 0.3), materials.white); vane.position.y = 6.8; arm.add(vane); turbine.add(arm);
    }
    group.add(turbine); rotors.push(turbine);
  }
  for (const x of [750, 758, 766, 774, 782]) for (const z of [-500, -492]) {
    const y = bayGroundHeight(x, z);
    box(materials.dark, x, y + 1.1, z, 0.16, 2.2, 0.16);
    box(materials.solar, x, y + 2.25, z, 6.5, 0.12, 5, 0, -0.22);
    solid(x, z, 6.5, 5, y + 2.8, 'prop');
  }
  const trees = [[670,-530],[695,-570],[745,-575],[790,-578],[860,-575],[900,-582],[936,-566],
    [984,-515],[988,-485],[988,-425],[985,-375],[950,-300],[900,-280],[750,-270],[700,-260],
    [675,-315],[650,-350],[650,-390],[650,-430],[650,-470],[810,-425],[830,-425],
    [810,-400],[830,-400],[810,-375],[830,-375],[810,-352],[830,-352], [715,-585],[765,-585],
    [815,-584],[835,-585],[880,-585],[920,-583],[955,-570],[995,-530],[995,-500],
    [995,-395],[980,-345],[960,-315],[930,-270],[875,-260],[770,-260],[720,-260],
    [660,-330],[640,-370],[640,-410],[640,-490],[655,-550]];
  const treeModel = createRealisticTree('broadleaf');
  treeModel.updateMatrixWorld(true);
  const treeTransform = new THREE.Matrix4();
  treeModel.children[0].traverse((part) => {
    if (!part.isMesh) return;
    const instances = new THREE.InstancedMesh(part.geometry, part.material, trees.length);
    instances.name = 'Bay Island broadleaf trees';
    trees.forEach(([x, z], index) => {
      const height = 7 + (index % 4);
      matrix.position.set(x, bayGroundHeight(x, z), z);
      matrix.rotation.set(0, index * 1.37, 0);
      matrix.scale.setScalar(height / 5.8);
      matrix.updateMatrix();
      treeTransform.multiplyMatrices(matrix.matrix, part.matrixWorld);
      instances.setMatrixAt(index, treeTransform);
    });
    instances.instanceMatrix.needsUpdate = true;
    instances.receiveShadow = true;
    group.add(instances);
  });
  for (const [index, [x, z]] of trees.entries()) {
    const y = bayGroundHeight(x, z);
    solid(x, z, 0.8, 0.8, y + 7 + (index % 4), 'prop');
  }
  for (const [x, z] of [[795,-415],[845,-415],[795,-390],[845,-390], [792,-267],[805,-267],[835,-267],[848,-267], [990,-456],[990,-444]]) {
    const y = bayGroundHeight(x, z);
    box(materials.dark, x, y + 0.36, z, 4, 0.5, 1);
    box(materials.wood, x, y + 0.65, z, 4.2, 0.16, 1.2);
    solid(x, z, 4.2, 1.2, y + 0.8, 'prop');
  }
  for (const [x, z] of [[814,-432],[826,-432],[814,-390],[826,-390],[814,-350],[826,-350], [814,-285],[826,-285], [978,-443],[978,-457]]) {
    const y = bayGroundHeight(x, z);
    box(materials.frame, x, y + 2.1, z, 0.16, 4.2, 0.16);
    box(materials.light, x, y + 4.2, z, 0.65, 0.16, 0.65);
    solid(x, z, 0.25, 0.25, y + 4.4, 'prop');
  }
  for (const [x, z, title, detail, rotation] of [
    [813, -412, 'BAY ISLAND', 'ECOLOGY RESEARCH', 0],
    [789, -483, 'CLEAN ENERGY', 'SOLAR + WIND', 0],
    [812, -268, 'COASTAL ECOLOGY', 'TIDAL HABITATS', Math.PI],
  ]) {
    const y = bayGroundHeight(x, z);
    box(materials.frame, x, y + 0.9, z, 0.18, 1.8, 0.18);
    box(materials.dark, x, y + 2, z, 3.4, 1.5, 0.16);
    solid(x, z, 3.4, 0.3, y + 2.75, 'prop');
    const board = document.createElement('canvas'); board.width = 512; board.height = 256;
    const ctx = board.getContext('2d');
    if (!ctx) throw new Error('海屿科普牌无法创建：Canvas 2D 不可用');
    ctx.fillStyle = '#173c3b'; ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#baf3df'; ctx.font = 'bold 42px sans-serif'; ctx.fillText(title, 22, 86);
    ctx.fillStyle = '#d9e5cc'; ctx.font = '28px sans-serif'; ctx.fillText(detail, 22, 152);
    ctx.fillStyle = '#8ac4aa'; ctx.fillRect(22, 183, 290, 6);
    const map = new THREE.CanvasTexture(board); map.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.3), new THREE.MeshStandardMaterial({ map, roughness: 0.8 }));
    face.position.set(x, y + 2, z + (rotation ? -0.09 : 0.09)); face.rotation.y = rotation; group.add(face);
  }
  for (const [material, matrices] of meshes) {
    const mesh = new THREE.InstancedMesh(BOX, material, matrices.length);
    matrices.forEach((value, index) => mesh.setMatrixAt(index, value)); mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
  }
  const light = new THREE.PointLight(0xc1f4dc, 65, 36, 2); light.position.set(CENTER_X, floor + 5, CENTER_Z); group.add(light);
  const roof = { minX: CENTER_X - 20.2, maxX: CENTER_X + 20.2, minZ: back - 0.2, maxZ: front + 0.2, minY: floor + 5.78, maxY: floor + 6.05 };
  return { group, colliders, roof, roads: [bridge, loop], paths: [path, southPath, eastPath], coast: BAY_COAST,
    entry: { x: CENTER_X, z: CENTER_Z + 17 }, plaza: { x: CENTER_X, z: CENTER_Z + 40 }, southShore: southPath.at(-1), eastLookout: eastPath.at(-1),
    update(time, position, night) {
      for (const rotor of rotors) rotor.rotation.z = time * 0.65;
      light.visible = Math.hypot(position.x - CENTER_X, position.z - CENTER_Z) < 55;
      light.intensity = 65 + 25 * night;
    },
  };
}
