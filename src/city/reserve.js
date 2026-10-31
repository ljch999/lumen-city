import * as THREE from 'three';
import { createBench } from './street.js';
import { createRealisticTree } from './realistic-trees.js';
import { prepareTreeCameraMaterial } from './tree-camera-occlusion.js';

const HALF = 175;
const CELLS = 140;
const STEP = HALF * 2 / CELLS;
const STRIDE = CELLS + 1;
const heights = new Float32Array(STRIDE * STRIDE);

function smoothstep(a, b, value) {
  const t = Math.max(0, Math.min(1, (value - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function hill(x, z, cx, cz, height, rx, rz) {
  return height * Math.exp(-(((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2));
}

function terrainShape(x, z) {
  const edge = smoothstep(0, 40, Math.min(HALF - Math.abs(x), HALF - Math.abs(z)));
  const hills = hill(x, z, -58, -42, 22, 66, 54) + hill(x, z, 70, 62, 17, 56, 55) + hill(x, z, -105, 95, 9, 54, 45);
  const folds = 2.8 + 1.4 * Math.sin(x / 30) * Math.cos(z / 38) + 0.65 * Math.sin((x + z) / 14);
  const natural = edge * Math.max(0, hills + folds);
  const lookout = 1 - smoothstep(6, 15, Math.hypot(x - 70, z - 60));
  return natural * (1 - lookout) + 20 * lookout;
}

for (let j = 0; j <= CELLS; j += 1) for (let i = 0; i <= CELLS; i += 1) {
  heights[j * STRIDE + i] = terrainShape(-HALF + i * STEP, -HALF + j * STEP);
}

export function reserveHeight(x, z) {
  if (x < -HALF || x > HALF || z < -HALF || z > HALF) return null;
  const gx = (x + HALF) / STEP, gz = (z + HALF) / STEP;
  const i = Math.min(CELLS - 1, Math.floor(gx)), j = Math.min(CELLS - 1, Math.floor(gz));
  const u = gx - i, v = gz - j;
  const a = heights[j * STRIDE + i], b = heights[j * STRIDE + i + 1];
  const c = heights[(j + 1) * STRIDE + i], d = heights[(j + 1) * STRIDE + i + 1];
  return u + v <= 1 ? a * (1 - u - v) + b * u + c * v : b * (1 - v) + c * (1 - u) + d * (u + v - 1);
}

function surfaceTexture(seed, repetitions) {
  let state = seed;
  const size = 128, pixels = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i += 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const noise = state / 4294967296;
    const value = Math.round(218 + noise * 36);
    pixels[i * 4] = pixels[i * 4 + 1] = pixels[i * 4 + 2] = value;
    pixels[i * 4 + 3] = 255;
  }
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(...repetitions);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function makeTerrain() {
  const positions = [], colors = [], uv = [], indices = [];
  const low = new THREE.Color(0x546b45), high = new THREE.Color(0x7e8a65), shaded = new THREE.Color(0x425d43);
  const color = new THREE.Color();
  for (let j = 0; j <= CELLS; j += 1) for (let i = 0; i <= CELLS; i += 1) {
    const x = -HALF + i * STEP, z = -HALF + j * STEP, y = heights[j * STRIDE + i];
    positions.push(x, y, z);
    uv.push(i / CELLS, j / CELLS);
    const variation = 0.5 + 0.25 * Math.sin(x / 21) * Math.cos(z / 29) + 0.15 * Math.sin((x + z) / 9);
    color.copy(low).lerp(high, Math.min(0.62, y / 55 + variation * 0.15)).lerp(shaded, Math.max(0, 0.2 - variation * 0.18));
    colors.push(color.r, color.g, color.b);
    if (i < CELLS && j < CELLS) {
      const a = j * STRIDE + i, b = a + 1, c = a + STRIDE, d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const terrain = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, map: surfaceTexture(42, [60, 60]), roughness: 1 }));
  terrain.name = 'reserve-terrain';
  terrain.receiveShadow = true;
  return terrain;
}

function pathX(z) {
  return 16 * Math.sin(z / 42) + 9 * Math.sin(z / 21);
}

function branchPoint(t) {
  return { x: pathX(36) + (66 - pathX(36)) * t, z: 36 + 24 * t + 5 * Math.sin(Math.PI * t) };
}

const REST_STOP = { x: 14, z: 5 };
const restTrail = [{ x: pathX(REST_STOP.z), z: REST_STOP.z }, { x: REST_STOP.x - 4, z: REST_STOP.z }];

function distanceToSegment(x, z, a, b) {
  const vx = b.x - a.x, vz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / (vx * vx + vz * vz)));
  return Math.hypot(x - a.x - vx * t, z - a.z - vz * t);
}

function nearPath(x, z, extra = 0) {
  if (Math.abs(x - pathX(z)) < 6 + extra) return true;
  let previous = branchPoint(0);
  for (let i = 1; i <= 15; i += 1) {
    const next = branchPoint(i / 15);
    if (distanceToSegment(x, z, previous, next) < 4 + extra) return true;
    previous = next;
  }
  return false;
}

function nearRestStop(x, z, extra = 0) {
  return Math.abs(x - REST_STOP.x) < 4 + extra && Math.abs(z - REST_STOP.z) < 3.2 + extra
    || distanceToSegment(x, z, restTrail[0], restTrail[1]) < 1.8 + extra;
}

function makePath(points, width, lift = 0.025) {
  const positions = [], uv = [], indices = [], across = 4;
  for (let i = 0; i < points.length; i += 1) {
    const before = points[Math.max(0, i - 1)], after = points[Math.min(points.length - 1, i + 1)];
    const dx = after.x - before.x, dz = after.z - before.z;
    const length = Math.hypot(dx, dz), nx = -dz / length, nz = dx / length;
    for (let j = 0; j <= across; j += 1) {
      const offset = (j / across - 0.5) * width;
      const x = Math.max(-HALF, Math.min(HALF, points[i].x + nx * offset));
      const z = Math.max(-HALF, Math.min(HALF, points[i].z + nz * offset));
      positions.push(x, reserveHeight(x, z) + lift, z);
      uv.push(j / across, i / (points.length - 1));
      if (i && j < across) {
        const a = (i - 1) * (across + 1) + j, b = a + 1, c = a + across + 1, d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0xa99c80, map: surfaceTexture(113, [2, Math.max(4, points.length / 18)]), roughness: 0.96, side: THREE.DoubleSide }));
  mesh.name = 'reserve-trail';
  mesh.receiveShadow = true;
  return mesh;
}

function randomGenerator() {
  let state = 7919;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function createInstances(geometry, material, count) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}

function addInstance(mesh, index, x, y, z, sx, sy, sz, rotation = 0) {
  const dummy = new THREE.Object3D();
  dummy.position.set(x, y, z);
  dummy.rotation.y = rotation;
  dummy.scale.set(sx, sy, sz);
  dummy.updateMatrix();
  mesh.setMatrixAt(index, dummy.matrix);
}

function addCollider(colliders, x, z, width, depth, kind, cameraMaxY) {
  colliders.push({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2, kind, ...(cameraMaxY === undefined ? {} : { cameraMaxY }) });
}

function canopyGeometry(widthSegments = 16, heightSegments = 12) {
  const geometry = new THREE.SphereGeometry(1, widthSegments, heightSegments);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i += 1) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
    const factor = 1 + 0.11 * Math.sin(x * 8 + y * 3) * Math.cos(z * 7 - y * 2) + 0.05 * Math.sin(y * 11 + z * 4);
    positions.setXYZ(i, x * factor, y * factor, z * factor);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function pineGeometry() {
  const geometry = new THREE.ConeGeometry(1, 1, 18, 4);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i += 1) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
    const angle = Math.atan2(z, x);
    const factor = 1 + 0.09 * Math.sin(angle * 5 + y * 4) + 0.07 * Math.cos(angle * 9 - y * 5);
    positions.setXYZ(i, x * factor, y, z * factor);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function addDetailedBroadleaf(group, trees) {
  if (!trees.length) return;
  const model = createRealisticTree('broadleaf');
  model.updateMatrixWorld(true);
  const dummy = new THREE.Object3D();
  const transform = new THREE.Matrix4();
  model.children[0].traverse((part) => {
    if (!part.isMesh) return;
    const mesh = createInstances(part.geometry, part.material, trees.length);
    trees.forEach((tree, index) => {
      dummy.position.set(tree.x, tree.y, tree.z);
      dummy.rotation.y = tree.rotation;
      dummy.scale.setScalar(tree.height / 5.8);
      dummy.updateMatrix();
      transform.multiplyMatrices(dummy.matrix, part.matrixWorld);
      mesh.setMatrixAt(index, transform);
    });
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  });
}

function plantForest(group, colliders, random) {
  const trees = [];
  for (let attempts = 0; trees.length < 560 && attempts < 30000; attempts += 1) {
    const x = (random() * 2 - 1) * 163, z = (random() * 2 - 1) * 163;
    if (nearPath(x, z, 3) || Math.hypot(x - 70, z - 60) < 13) continue;
    if (trees.some((tree) => Math.hypot(x - tree.x, z - tree.z) < 5)) continue;
    const isPine = random() > 0.53;
    const height = isPine ? 9 + random() * 9 : 6.8 + random() * 7;
    trees.push({ x, z, y: reserveHeight(x, z), height, isPine, tint: random(), rotation: random() * Math.PI * 2 });
  }
  if (trees.length < 500) throw new Error('自然保护区无法布置足够的树木');
  const remaining = trees.filter((tree) => !nearRestStop(tree.x, tree.z, 3.5));
  for (const tree of remaining) {
    const trunk = tree.isPine ? 0.62 : 0.8;
    addCollider(colliders, tree.x, tree.z, trunk, trunk, 'tree', tree.y + tree.height * 1.05);
  }
  const broad = remaining.filter((tree) => !tree.isPine), pine = remaining.filter((tree) => tree.isPine);
  const detailed = broad.filter((tree) => nearPath(tree.x, tree.z, 18)).slice(0, 64);
  const detailedSet = new Set(detailed);
  const simpleBroad = broad.filter((tree) => !detailedSet.has(tree));
  addDetailedBroadleaf(group, detailed);
  const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x584b39, roughness: 1 });
  prepareTreeCameraMaterial(trunkMaterial);
  const trunkGeometry = new THREE.CylinderGeometry(0.7, 1, 1, 9);
  const broadTrunks = createInstances(trunkGeometry, trunkMaterial, simpleBroad.length);
  const pineTrunks = createInstances(trunkGeometry, trunkMaterial, pine.length);
  const leafMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
  prepareTreeCameraMaterial(leafMaterial);
  const leafGeometry = canopyGeometry();
  const leaves = createInstances(leafGeometry, leafMaterial, simpleBroad.length * 9);
  const conifers = createInstances(pineGeometry(), leafMaterial, pine.length * 5);
  const branches = createInstances(trunkGeometry, trunkMaterial, simpleBroad.length * 4);
  const branchObject = new THREE.Object3D(), branchAxis = new THREE.Vector3(0, 1, 0), branchDirection = new THREE.Vector3();
  const leafColor = new THREE.Color();
  const leafOffsets = [[0,0.06,0],[-0.18,-0.12,0.03],[0.18,-0.11,0.05],[0.02,-0.08,-0.2],[0.01,-0.09,0.2],[-0.13,0.02,-0.12],[0.14,0.03,0.12],[0.14,0.01,-0.13],[-0.12,-0.02,0.14]];
  simpleBroad.forEach((tree, i) => {
    const h = tree.height, trunkHeight = h * 0.62;
    addInstance(broadTrunks, i, tree.x, tree.y + trunkHeight / 2, tree.z, h * 0.035, trunkHeight, h * 0.035, tree.rotation);
    leafOffsets.forEach(([ox, oy, oz], leaf) => {
      const size = leaf === 0 ? 0.19 : 0.155 + leaf % 3 * 0.012;
      const index = i * 9 + leaf;
      addInstance(leaves, index, tree.x + ox * h, tree.y + h * (0.77 + oy), tree.z + oz * h, h * size, h * size * 0.82, h * size, tree.rotation + leaf * 0.5);
      leafColor.setHSL(0.275 + tree.tint * 0.025, 0.27 + tree.tint * 0.1, 0.24 + leaf * 0.012 + tree.tint * 0.055);
      leaves.setColorAt(index, leafColor);
    });
    for (let branch = 0; branch < 4; branch += 1) {
      const angle = tree.rotation + branch * Math.PI / 2;
      const dx = Math.cos(angle) * h * 0.19, dz = Math.sin(angle) * h * 0.19, dy = h * 0.19;
      branchDirection.set(dx, dy, dz);
      branchObject.position.set(tree.x + dx / 2, tree.y + h * 0.47 + dy / 2, tree.z + dz / 2);
      branchObject.quaternion.setFromUnitVectors(branchAxis, branchDirection.clone().normalize());
      branchObject.scale.set(h * 0.015, branchDirection.length(), h * 0.015);
      branchObject.updateMatrix();
      branches.setMatrixAt(i * 4 + branch, branchObject.matrix);
    }
  });
  pine.forEach((tree, i) => {
    const h = tree.height;
    addInstance(pineTrunks, i, tree.x, tree.y + h * 0.37, tree.z, h * 0.025, h * 0.74, h * 0.025, tree.rotation);
    for (let layer = 0; layer < 5; layer += 1) {
      const index = i * 5 + layer, radius = h * (0.205 - layer * 0.025);
      addInstance(conifers, index, tree.x, tree.y + h * (0.39 + layer * 0.125), tree.z, radius, h * 0.29, radius, tree.rotation + layer * 0.19);
      leafColor.setHSL(0.32 + tree.tint * 0.02, 0.32, 0.20 + layer * 0.025 + tree.tint * 0.035);
      conifers.setColorAt(index, leafColor);
    }
  });
  for (const mesh of [broadTrunks, pineTrunks, branches, leaves, conifers]) {
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
  }
  return leafGeometry;
}

function addRocksAndGrass(group, colliders, random) {
  const rocks = [], tufts = [], shrubs = [];
  for (let attempts = 0; rocks.length < 125 && attempts < 10000; attempts += 1) {
    const x = (random() * 2 - 1) * 166, z = (random() * 2 - 1) * 166;
    if (nearPath(x, z, 2.5) || Math.hypot(x - 70, z - 60) < 10) continue;
    const radius = 0.35 + random() ** 2 * 1.6;
    rocks.push({ x, z, y: reserveHeight(x, z), radius, turn: random() * Math.PI * 2 });
  }
  for (let attempts = 0; tufts.length < 2400 && attempts < 12000; attempts += 1) {
    const x = (random() * 2 - 1) * 168, z = (random() * 2 - 1) * 168;
    if (nearPath(x, z, 1) || Math.hypot(x - 70, z - 60) < 7) continue;
    tufts.push({ x, z, y: reserveHeight(x, z), height: 0.3 + random() * 0.7, turn: random() * Math.PI * 2 });
  }
  for (let attempts = 0; shrubs.length < 380 && attempts < 5000; attempts += 1) {
    const x = (random() * 2 - 1) * 166, z = (random() * 2 - 1) * 166;
    if (nearPath(x, z, 1.5) || Math.hypot(x - 70, z - 60) < 9) continue;
    shrubs.push({ x, z, y: reserveHeight(x, z), size: 0.7 + random() * 1.4, turn: random() * Math.PI * 2 });
  }
  const clearRocks = rocks.filter((item) => !nearRestStop(item.x, item.z, item.radius + 0.4));
  const clearTufts = tufts.filter((item) => !nearRestStop(item.x, item.z, 0.2));
  const clearShrubs = shrubs.filter((item) => !nearRestStop(item.x, item.z, item.size));
  for (const item of clearRocks) if (item.radius > 0.9) addCollider(colliders, item.x, item.z, item.radius * 1.25, item.radius * 1.1, 'rock');
  const rockGeometry = new THREE.IcosahedronGeometry(1, 1);
  const rock = createInstances(rockGeometry, new THREE.MeshStandardMaterial({ color: 0x85877b, roughness: 1 }), clearRocks.length);
  clearRocks.forEach((item, index) => addInstance(rock, index, item.x, item.y + item.radius * 0.3, item.z, item.radius, item.radius * 0.55, item.radius * 0.8, item.turn));
  const grassGeometry = new THREE.BufferGeometry();
  grassGeometry.setAttribute('position', new THREE.Float32BufferAttribute([-1,0,0, 0,1,0, 1,0,0, 0,0,-1, 0,1,0, 0,0,1], 3));
  grassGeometry.computeVertexNormals();
  const grass = createInstances(grassGeometry, new THREE.MeshStandardMaterial({ color: 0x728a52, roughness: 1, side: THREE.DoubleSide }), clearTufts.length);
  clearTufts.forEach((item, index) => addInstance(grass, index, item.x, item.y + item.height / 2, item.z, item.height * 0.22, item.height, item.height * 0.22, item.turn));
  rock.instanceMatrix.needsUpdate = true;
  grass.instanceMatrix.needsUpdate = true;
  const bushes = createInstances(canopyGeometry(), new THREE.MeshStandardMaterial({ color: 0x536f44, roughness: 1 }), clearShrubs.length);
  clearShrubs.forEach((item, index) => addInstance(bushes, index, item.x, item.y + item.size * 0.35, item.z, item.size, item.size * 0.55, item.size * 0.82, item.turn));
  bushes.instanceMatrix.needsUpdate = true;
  group.add(rock, grass, bushes);
}

function box(parent, material, width, height, depth, x, y, z) {
  const item = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  item.position.set(x, y, z);
  parent.add(item);
  return item;
}

function addTrailFurniture(group, colliders) {
  for (const [index, z] of [-125, -75, -15, 75, 125].entries()) {
    const side = index % 2 ? -1 : 1;
    const x = pathX(z) + side * 5.5;
    const bench = createBench();
    bench.position.set(x, reserveHeight(x, z), z);
    bench.rotation.y = side * Math.PI / 2;
    group.add(bench);
    addCollider(colliders, x, z, 0.85, 2.0, 'bench');
  }
  const postMaterial = new THREE.MeshStandardMaterial({ color: 0x4c5851, roughness: 0.82 });
  const capMaterial = new THREE.MeshStandardMaterial({ color: 0xb9c3a1, roughness: 0.68 });
  for (let z = -150; z <= 150; z += 25) {
    const side = Math.floor((z + 150) / 25) % 2 ? -1 : 1;
    const x = pathX(z) + side * 3.45, y = reserveHeight(x, z);
    box(group, postMaterial, 0.12, 0.75, 0.12, x, y + 0.375, z);
    box(group, capMaterial, 0.16, 0.1, 0.16, x, y + 0.8, z);
    addCollider(colliders, x, z, 0.16, 0.16, 'trail-post');
  }
}

function addLookout(group, colliders) {
  const x = 70, z = 60;
  const lookout = new THREE.Group();
  lookout.position.set(x, 0, z);
  const wood = new THREE.MeshStandardMaterial({ color: 0x80624a, roughness: 0.86 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3e4b45, roughness: 0.65, metalness: 0.28 });
  const roof = new THREE.MeshStandardMaterial({ color: 0x55766a, roughness: 0.75, metalness: 0.25 });
  const ground = Math.max(...[[-4,-3],[-4,3],[4,-3],[4,3],[0,0]].map(([dx, dz]) => reserveHeight(x + dx, z + dz)));
  const deck = ground + 0.01;
  box(lookout, wood, 8.4, 0.1, 6.4, 0, deck, 0);
  for (let i = -3; i <= 3; i += 1) box(lookout, dark, 0.025, 0.02, 6.2, i, deck + 0.10, 0);
  for (const px of [-3.8, 3.8]) for (const pz of [-2.8, 2.8]) {
    const base = reserveHeight(x + px, z + pz);
    box(lookout, dark, 0.15, deck + 3.3 - base, 0.15, px, (deck + 3.3 + base) / 2, pz);
    addCollider(colliders, x + px, z + pz, 0.22, 0.22, 'lookout');
  }
  for (const pz of [-2.8, 2.8]) {
    box(lookout, wood, 7.6, 0.12, 0.12, 0, deck + 1.05, pz);
    box(lookout, wood, 7.6, 0.08, 0.08, 0, deck + 0.56, pz);
  }
  box(lookout, wood, 0.12, 0.12, 5.6, 3.8, deck + 1.05, 0);
  box(lookout, wood, 0.08, 0.08, 5.6, 3.8, deck + 0.56, 0);
  box(lookout, roof, 9.1, 0.2, 7.0, 0, deck + 3.3, 0);
  for (const bx of [-1.9, 1.9]) {
    const bench = createBench();
    bench.position.set(bx, deck + 0.05, 1.8);
    bench.rotation.y = Math.PI;
    lookout.add(bench);
  }
  group.add(lookout);
}

function addRestStop(group, colliders) {
  const { x, z } = REST_STOP;
  const shelter = new THREE.Group();
  shelter.name = 'reserve ranger rest stop';
  const wood = new THREE.MeshStandardMaterial({ color: 0x9b7957, roughness: 0.9 });
  const frame = new THREE.MeshStandardMaterial({ color: 0x5c4936, roughness: 0.84 });
  const roof = new THREE.MeshStandardMaterial({ color: 0x526c5a, roughness: 0.8, metalness: 0.12 });
  const lamp = new THREE.MeshStandardMaterial({ color: 0xffe1a4, emissive: 0xffca79, emissiveIntensity: 0.1 });

  const positions = [], indices = [];
  for (let plank = 0; plank < 16; plank += 1) {
    const left = x - 4 + plank * 0.5 + 0.012, right = left + 0.476;
    const first = positions.length / 3;
    for (let row = 0; row <= 16; row += 1) {
      const pz = z - 3.2 + row * 0.4;
      for (const px of [left, right]) positions.push(px, reserveHeight(px, pz) + 0.07, pz);
      if (row) {
        const a = first + (row - 1) * 2, b = a + 1, c = a + 2, d = a + 3;
        indices.push(a, c, b, b, c, d);
      }
    }
  }
  const deckGeometry = new THREE.BufferGeometry();
  deckGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  deckGeometry.setIndex(indices);
  deckGeometry.computeVertexNormals();
  const deck = new THREE.Mesh(deckGeometry, wood);
  deck.name = 'reserve ranger deck';
  deck.receiveShadow = true;
  shelter.add(deck);

  const roofHeight = Math.max(...[[-3.4, -2.7], [-3.4, 2.7], [3.4, -2.7], [3.4, 2.7]].map(([dx, dz]) => reserveHeight(x + dx, z + dz))) + 3.3;
  for (const dx of [-3.4, 3.4]) for (const dz of [-2.7, 2.7]) {
    const px = x + dx, pz = z + dz, base = reserveHeight(px, pz), top = roofHeight - dx * 0.05;
    box(shelter, frame, 0.18, top - base, 0.18, px, (base + top) / 2, pz);
    addCollider(colliders, px, pz, 0.24, 0.24, 'ranger-post');
  }
  const canopy = box(shelter, roof, 8.6, 0.2, 7, x, roofHeight, z);
  canopy.rotation.z = -0.05;
  for (const dz of [-2.5, 2.5]) box(shelter, frame, 7.2, 0.16, 0.16, x, roofHeight - 0.22, z + dz);
  const solar = box(shelter, new THREE.MeshStandardMaterial({ color: 0x354c54, roughness: 0.45, metalness: 0.35 }), 2.3, 0.06, 1.6, x + 1.4, roofHeight + 0.14, z);
  solar.rotation.z = -0.05;
  for (const dx of [-1.9, 1.9]) box(shelter, lamp, 0.6, 0.08, 0.22, x + dx, roofHeight - 0.25, z);

  for (const side of [-1, 1]) {
    const px = x - 0.7, pz = z + side * 2.2;
    const bench = createBench();
    bench.position.set(px, reserveHeight(px, pz) + 0.08, pz);
    bench.rotation.y = side > 0 ? Math.PI : 0;
    shelter.add(bench);
    addCollider(colliders, px, pz, 2.0, 0.8, 'ranger-bench');
  }

  const boardX = x + 3.3, boardY = reserveHeight(boardX, z) + 1.75;
  box(shelter, frame, 0.18, 2.05, 3.35, boardX, boardY, z);
  for (const dz of [-1.45, 1.45]) {
    const base = reserveHeight(boardX, z + dz);
    box(shelter, frame, 0.12, boardY - base, 0.12, boardX, (base + boardY) / 2, z + dz);
  }
  addCollider(colliders, boardX, z, 0.25, 3.35, 'ranger-map');
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 640;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('森林路线牌无法创建：缺少 Canvas 2D');
  ctx.fillStyle = '#e8e5ce'; ctx.fillRect(0, 0, 1024, 640);
  ctx.fillStyle = '#344b3d'; ctx.fillRect(0, 0, 1024, 100);
  ctx.fillStyle = '#f4f1d8'; ctx.font = 'bold 48px sans-serif'; ctx.fillText('WEST HILL / RANGER STOP', 32, 65);
  ctx.fillStyle = '#c4d0ac'; ctx.fillRect(32, 130, 450, 470);
  const mapX = (value) => 122 + (value + 25) * 3.4, mapZ = (value) => 160 + (value + 150) * 1.35;
  ctx.strokeStyle = '#f6eed2'; ctx.lineWidth = 22; ctx.lineCap = 'round';
  ctx.beginPath();
  for (let pz = -150; pz <= 150; pz += 3) {
    if (pz === -150) ctx.moveTo(mapX(pathX(pz)), mapZ(pz));
    else ctx.lineTo(mapX(pathX(pz)), mapZ(pz));
  }
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i <= 30; i += 1) {
    const point = branchPoint(i / 30);
    if (!i) ctx.moveTo(mapX(point.x), mapZ(point.z));
    else ctx.lineTo(mapX(point.x), mapZ(point.z));
  }
  ctx.stroke();
  ctx.beginPath(); ctx.moveTo(mapX(restTrail[0].x), mapZ(z)); ctx.lineTo(mapX(x), mapZ(z)); ctx.stroke();
  ctx.fillStyle = '#dd9a4d'; ctx.beginPath(); ctx.arc(mapX(x), mapZ(z), 14, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#496e55'; ctx.beginPath(); ctx.arc(mapX(66), mapZ(60), 14, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#344b3d'; ctx.font = 'bold 26px sans-serif'; ctx.fillText('N', 56, 170);
  ctx.fillStyle = '#344b3d'; ctx.font = 'bold 39px sans-serif'; ctx.fillText('TRAIL GUIDE', 525, 195);
  ctx.font = '30px sans-serif'; ctx.fillText('MAIN TRAIL  /  N - S', 525, 270);
  ctx.fillText('LOOKOUT  /  EAST BRANCH', 525, 335);
  ctx.fillText('YOU ARE HERE', 525, 425);
  ctx.font = '24px sans-serif'; ctx.fillText('Please stay on the marked paths', 525, 500);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const map = new THREE.Mesh(new THREE.PlaneGeometry(3.15, 1.86), new THREE.MeshBasicMaterial({ map: texture }));
  map.position.set(boardX - 0.1, boardY, z);
  map.rotation.y = -Math.PI / 2;
  shelter.add(map);

  const light = new THREE.PointLight(0xffd79a, 0, 18, 2);
  light.name = 'reserve ranger night light';
  light.position.set(x, roofHeight - 0.6, z);
  light.visible = false;
  shelter.add(light);
  group.add(shelter);
  return { lamp, light };
}

function partitionForestInstances(group, leafGeometry) {
  const matrix = new THREE.Matrix4(), local = new THREE.Matrix4(), color = new THREE.Color();
  const distantLeaves = canopyGeometry(10, 8), levels = [];
  for (const source of group.children.filter((object) => object.isInstancedMesh)) {
    const geometry = source.geometry;
    const triangles = (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3;
    if (triangles * source.count < 100000) continue;
    source.updateMatrix();
    const cells = new Map();
    for (let i = 0; i < source.count; i += 1) {
      source.getMatrixAt(i, matrix);
      local.multiplyMatrices(source.matrix, matrix);
      const e = local.elements;
      const key = `${Math.floor(e[12] / 90)},${Math.floor(e[14] / 90)}`;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push({ matrix: local.clone(), index: i });
    }
    for (const entries of cells.values()) {
      const batch = new THREE.InstancedMesh(geometry, source.material, entries.length);
      batch.castShadow = source.castShadow;
      batch.receiveShadow = source.receiveShadow;
      batch.name = source.name;
      entries.forEach(({ matrix: transform, index }, i) => {
        batch.setMatrixAt(i, transform);
        if (source.instanceColor) {
          source.getColorAt(index, color);
          batch.setColorAt(i, color);
        }
      });
      batch.instanceMatrix.needsUpdate = true;
      if (batch.instanceColor) batch.instanceColor.needsUpdate = true;
      if (geometry === leafGeometry) {
        batch.computeBoundingSphere();
        // The two tessellations sample the lumpy canopy at different points.
        batch.boundingSphere.radius += 1;
        levels.push({ batch, center: batch.boundingSphere.center.clone() });
      }
      group.add(batch);
    }
    group.remove(source);
    source.dispose();
  }
  const position = new THREE.Vector3();
  return (cameraPosition) => {
    group.worldToLocal(position.copy(cameraPosition));
    for (const { batch, center } of levels) {
      const distance = position.distanceTo(center);
      // Separate thresholds keep the camera from flickering between levels.
      if (batch.geometry === leafGeometry && distance > 135) batch.geometry = distantLeaves;
      else if (batch.geometry === distantLeaves && distance < 115) batch.geometry = leafGeometry;
    }
  };
}

export function createReserve() {
  const group = new THREE.Group();
  group.name = 'forest nature reserve';
  const colliders = [];
  const random = randomGenerator();
  group.add(makeTerrain());
  const main = [];
  for (let z = -HALF; z <= HALF; z += 0.625) main.push({ x: pathX(z), z });
  group.add(makePath(main, 4.6));
  const branch = [];
  for (let i = 0; i <= 120; i += 1) branch.push(branchPoint(i / 120));
  group.add(makePath(branch, 3.2, 0.045));
  const connector = [];
  for (let i = 0; i <= 24; i += 1) connector.push({ x: THREE.MathUtils.lerp(restTrail[0].x, restTrail[1].x, i / 24), z: REST_STOP.z });
  group.add(makePath(connector, 3, 0.045));
  const mainRoute = main.filter((point, index) => index % 8 === 0 || index === main.length - 1);
  mainRoute.push(branchPoint(0));
  mainRoute.sort((a, b) => a.z - b.z);
  const trails = [mainRoute, branch.filter((point, index) => index % 10 === 0 || index === branch.length - 1), restTrail];
  const leaves = plantForest(group, colliders, random);
  addRocksAndGrass(group, colliders, random);
  addTrailFurniture(group, colliders);
  addLookout(group, colliders);
  const { lamp, light } = addRestStop(group, colliders);
  const updateForest = partitionForestInstances(group, leaves), position = new THREE.Vector3();
  function update(cameraPosition, night) {
    updateForest(cameraPosition);
    lamp.emissiveIntensity = 0.1 + night;
    light.intensity = 55 * night;
    group.worldToLocal(position.copy(cameraPosition));
    light.visible = night > 0.02 && Math.hypot(position.x - REST_STOP.x, position.y - light.position.y, position.z - REST_STOP.z) < 80;
  }
  return { group, colliders, trails, update };
}
