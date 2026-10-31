import * as THREE from 'three';
import { WORLD_LIMIT, COAST_X, BLOCK_SIZE, roadWidth, riverCenter, bridgeAt, insideReserved, isArterial, RIVER_HALF_WIDTH } from './districts.js';
import { createRiverMaterial } from './river-material.js';

const BRIDGE_HALF_LENGTH = RIVER_HALF_WIDTH + 4.5;
const BRIDGE_RAMP_LENGTH = 6;
const BRIDGE_ROAD_HEIGHT = 0.2175;
const RAMP_END_HEIGHT = 0.007;

export function bridgeGroundHeight(x, z) {
  const center = Math.round(x / 135) * 135;
  if (center < -WORLD_LIMIT || center >= COAST_X || Math.abs(x - center) > roadWidth(center) / 2 - 0.4) return null;
  const distance = Math.abs(z - riverCenter(center));
  if (distance <= BRIDGE_HALF_LENGTH) return BRIDGE_ROAD_HEIGHT;
  if (distance >= BRIDGE_HALF_LENGTH + BRIDGE_RAMP_LENGTH) return null;
  const remaining = 1 - (distance - BRIDGE_HALF_LENGTH) / BRIDGE_RAMP_LENGTH;
  return RAMP_END_HEIGHT + (BRIDGE_ROAD_HEIGHT - RAMP_END_HEIGHT) * remaining;
}

function riverGeometry(outer, inner = -outer) {
  const vertices = [], indices = [];
  const start = -WORLD_LIMIT, end = COAST_X, steps = Math.ceil((end - start) / 8);
  for (let i = 0; i <= steps; i += 1) {
    const x = start + (end - start) * i / steps;
    const center = riverCenter(x);
    vertices.push(x, 0.12, center + inner, x, 0.12, center + outer);
    if (i < steps) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function pavingTexture() {
  const size = 128, pixels = new Uint8Array(size * size * 4);
  let grain = 71;
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    grain = (Math.imul(grain, 1664525) + 1013904223) >>> 0;
    const seam = y % 32 < 2 || (x + (Math.floor(y / 32) % 2) * 32) % 64 < 2;
    const shade = seam ? 174 : 224 + grain % 22;
    const index = (y * size + x) * 4;
    pixels[index] = pixels[index + 1] = pixels[index + 2] = shade;
    pixels[index + 3] = 255;
  }
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function clearOfRoad(x, z) {
  const roadX = Math.round(x / BLOCK_SIZE) * BLOCK_SIZE;
  const roadZ = Math.round(z / BLOCK_SIZE) * BLOCK_SIZE;
  return x < COAST_X && !insideReserved(x, z) && !isArterial(x, z, 0.6) &&
    Math.abs(x - roadX) > roadWidth(roadX) / 2 + 0.8 &&
    Math.abs(z - roadZ) > roadWidth(roadZ) / 2 + 0.8;
}

function bridgeOpening(x0, x1) {
  const center = Math.round((x0 + x1) / 270) * 135;
  const clearance = roadWidth(center) / 2 + 1.5;
  return center >= -WORLD_LIMIT && center < COAST_X && x0 < center + clearance && x1 > center - clearance;
}

function addRiverfront(scene) {
  const vertices = [], uvs = [], indices = [];
  const walls = [], caps = [], rails = [], posts = [];
  for (let x0 = -WORLD_LIMIT; x0 < COAST_X; x0 += 2) {
    const x1 = Math.min(x0 + 2, COAST_X);
    if (bridgeOpening(x0, x1)) continue;
    for (const side of [-1, 1]) {
      const z0 = riverCenter(x0), z1 = riverCenter(x1);
      const inner0 = z0 + side * (RIVER_HALF_WIDTH + 0.7), outer0 = z0 + side * (RIVER_HALF_WIDTH + 4.7);
      const inner1 = z1 + side * (RIVER_HALF_WIDTH + 0.7), outer1 = z1 + side * (RIVER_HALF_WIDTH + 4.7);
      if (![ [x0, inner0], [x0, outer0], [x1, inner1], [x1, outer1] ].every(([x, z]) => clearOfRoad(x, z))) continue;
      const base = vertices.length / 3;
      vertices.push(x0, 0.075, inner0, x0, 0.075, outer0, x1, 0.075, inner1, x1, 0.075, outer1);
      uvs.push((x0 + WORLD_LIMIT) / 4, 0, (x0 + WORLD_LIMIT) / 4, 1, (x1 + WORLD_LIMIT) / 4, 0, (x1 + WORLD_LIMIT) / 4, 1);
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }
  for (let x0 = -WORLD_LIMIT; x0 < COAST_X; x0 += 6) {
    const x1 = Math.min(x0 + 6, COAST_X);
    if (bridgeOpening(x0, x1)) continue;
    for (const side of [-1, 1]) {
      const z0 = riverCenter(x0) + side * (RIVER_HALF_WIDTH - 0.45);
      const z1 = riverCenter(x1) + side * (RIVER_HALF_WIDTH - 0.45);
      const x = (x0 + x1) / 2, z = (z0 + z1) / 2;
      const length = Math.hypot(x1 - x0, z1 - z0) + 0.03;
      const angle = -Math.atan2(z1 - z0, x1 - x0);
      walls.push([x, 0.13, z, length, 0.42, 0.28, angle]);
      caps.push([x, 0.37, z, length, 0.08, 0.36, angle]);
      rails.push([x, 1.08, z, length, 0.08, 0.08, angle]);
      posts.push([x0, 0.73, z0, 0.09, 0.7, 0.09, 0]);
      if (x1 === COAST_X || bridgeOpening(x1, Math.min(x1 + 6, COAST_X))) posts.push([x1, 0.73, z1, 0.09, 0.7, 0.09, 0]);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const walkway = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0xa6b2a8, map: pavingTexture(), roughness: 0.92, side: THREE.DoubleSide }));
  walkway.name = 'riverfront-walkway';
  walkway.receiveShadow = true;
  scene.add(walkway);

  const box = new THREE.BoxGeometry(1, 1, 1), dummy = new THREE.Object3D();
  const masonry = new THREE.MeshStandardMaterial({ color: 0x758985, roughness: 0.88 });
  const capStone = new THREE.MeshStandardMaterial({ color: 0xa8b5a9, roughness: 0.76 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x536d70, roughness: 0.45, metalness: 0.65 });
  for (const [name, material, items] of [['riverfront-wall', masonry, walls], ['riverfront-cap', capStone, caps], ['riverfront-rail', metal, rails], ['riverfront-post', metal, posts]]) {
    const mesh = new THREE.InstancedMesh(box, material, items.length);
    mesh.name = name;
    items.forEach(([x, y, z, width, height, depth, angle], index) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, angle, 0);
      dummy.scale.set(width, height, depth);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    });
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
}

function rampGeometry() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -0.5, 1, 0, -0.5, 0, 1, 0.5, 1, 0, 0.5, 1, 0, -0.5, 0, 1, 0.5, 0, 1,
    -0.5, 1, 0, -0.5, 0, 0, -0.5, 0, 1,
    0.5, 1, 0, 0.5, 0, 1, 0.5, 0, 0,
  ], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([
    0, 0, 0, 1, 1, 0, 1, 0, 0, 1, 1, 1,
    0, 1, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0,
  ], 2));
  geometry.computeVertexNormals();
  return geometry;
}

function addBridges(scene, obstacles, asphalt) {
  const concrete = new THREE.MeshStandardMaterial({ color: 0x879b99, roughness: 0.8 });
  const railMaterial = new THREE.MeshStandardMaterial({ color: 0xa6bab5, roughness: 0.44, metalness: 0.4 });
  const deck = [], lanes = [], rails = [], posts = [], roadRamps = [], shoulderRamps = [];
  const edgeMarks = [], centerMarks = [];
  for (let x = -Math.floor(WORLD_LIMIT / 135) * 135; x < COAST_X; x += 135) {
    const z = riverCenter(x);
    const width = roadWidth(x);
    const length = BRIDGE_HALF_LENGTH * 2;
    deck.push([x, 0.08, z, width + 1.6, 0.22, length]);
    lanes.push([x, 0.205, z, width - 0.8, 0.025, length + 0.02]);
    const limits = [-BRIDGE_HALF_LENGTH - BRIDGE_RAMP_LENGTH, -BRIDGE_HALF_LENGTH, BRIDGE_HALF_LENGTH, BRIDGE_HALF_LENGTH + BRIDGE_RAMP_LENGTH].map((offset) => z + offset);
    const mark = (vertices, markX, a, b, markWidth) => {
      const y0 = (bridgeGroundHeight(x, a) ?? RAMP_END_HEIGHT) + 0.004;
      const y1 = (bridgeGroundHeight(x, b) ?? RAMP_END_HEIGHT) + 0.004;
      vertices.push(markX - markWidth / 2, y0, a, markX - markWidth / 2, y1, b, markX + markWidth / 2, y0, a,
        markX + markWidth / 2, y0, a, markX - markWidth / 2, y1, b, markX + markWidth / 2, y1, b);
    };
    for (const side of [-1, 1]) {
      const rx = x + side * (width / 2 + 0.35);
      rails.push([rx, 1.1, z, 0.12, 0.1, length]);
      for (let dz = -length / 2 + 1; dz < length / 2; dz += 4) posts.push([rx, 0.65, z + dz, 0.14, 1, 0.14]);
      obstacles.push({ minX: rx - 0.15, maxX: rx + 0.15, minZ: z - length / 2, maxZ: z + length / 2, kind: 'bridge' });
      roadRamps.push([x, RAMP_END_HEIGHT, z + side * BRIDGE_HALF_LENGTH, width - 0.8, BRIDGE_ROAD_HEIGHT - RAMP_END_HEIGHT, side]);
      shoulderRamps.push([x, 0.005, z + side * BRIDGE_HALF_LENGTH, width + 1.6, 0.185, side]);
      for (let i = 0; i < limits.length - 1; i += 1) mark(edgeMarks, x + side * (width / 2 - 0.45), limits[i], limits[i + 1], 0.09);
    }
    for (let dash = Math.floor(limits[0] / 8) * 8; dash < limits[3]; dash += 8) {
      for (let i = 0; i < limits.length - 1; i += 1) {
        const a = Math.max(dash, limits[i]), b = Math.min(dash + 3.2, limits[i + 1]);
        if (a < b) mark(centerMarks, x, a, b, 0.14);
      }
    }
  }
  for (const [name, color, positions] of [['bridge-edge-marks', 0xd3ded9, edgeMarks], ['bridge-center-marks', 0xd0ad6f, centerMarks]]) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -2 }));
    mesh.name = name;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  const dummy = new THREE.Object3D();
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  for (const [material, items] of [[concrete, deck], [asphalt, lanes], [railMaterial, rails], [railMaterial, posts]]) {
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    items.forEach(([x, y, z, width, height, depth], i) => {
      dummy.position.set(x, y, z);
      dummy.scale.set(width, height, depth);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  const ramp = rampGeometry();
  for (const [name, material, items] of [['bridge-road-ramp', asphalt, roadRamps], ['bridge-shoulder-ramp', concrete, shoulderRamps]]) {
    const mesh = new THREE.InstancedMesh(ramp, material, items.length);
    mesh.name = name;
    items.forEach(([x, y, z, width, height, side], i) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, side < 0 ? Math.PI : 0, 0);
      dummy.scale.set(width, height, BRIDGE_RAMP_LENGTH);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
}

export function addRiver(scene, obstacles, time, skyUniforms, roadMaterial) {
  const river = new THREE.Mesh(riverGeometry(RIVER_HALF_WIDTH), createRiverMaterial(skyUniforms, time));
  river.name = 'river-water';
  scene.add(river);
  addRiverfront(scene);
  for (let x = -WORLD_LIMIT; x < COAST_X; x += 3) {
    if (bridgeAt(x + 1.5)) continue;
    const z = riverCenter(x + 1.5);
    obstacles.push({ minX: x, maxX: Math.min(x + 3, COAST_X), minZ: z - RIVER_HALF_WIDTH, maxZ: z + RIVER_HALF_WIDTH, kind: 'water' });
  }
  addBridges(scene, obstacles, roadMaterial);
}
