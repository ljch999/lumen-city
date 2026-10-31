import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BLOCK_SIZE, CITY_GARDEN, COAST_X, NORTH_EDGE_ROAD_WIDTH, NORTH_EDGE_ROAD_Z, WORLD_LIMIT, insideReserved, roadWidth } from '../src/city/districts.js';
import { NORTH_COAST_LOOP } from '../src/city/traffic-networks.js';

const noop = () => {};
const context = new Proxy({
  createLinearGradient: () => ({ addColorStop: noop }),
  createRadialGradient: () => ({ addColorStop: noop }),
  measureText: (text) => ({ width: text.length * 9 }),
}, { get: (target, key) => key in target ? target[key] : noop, set: (target, key, value) => (target[key] = value, true) });
globalThis.document = { baseURI: new URL('../', import.meta.url).href, createElement: () => ({ getContext: () => context }) };
globalThis.window = {};
THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
GLTFLoader.prototype.loadAsync = async function (url) {
  const bytes = fs.readFileSync(fileURLToPath(url).replace('/city-assets/', '/public/city-assets/'));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
};
const { loadTreeModels } = await import('../src/city/realistic-trees.js');
const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
const { createCity } = await import('../src/city/world.js');
await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
const scene = new THREE.Scene();
const city = createCity(scene);
scene.updateMatrixWorld(true);
const roads = [];
scene.traverse((object) => {
  if (object.isInstancedMesh && object.userData.spatialChunk && object.geometry.type === 'PlaneGeometry' && object.parent.visible) roads.push(object);
});

test('ordinary road markings sit close enough to their drivable surface for bicycle wheels', () => {
  const ray = new THREE.Raycaster();
  for (const [x, z] of [[0.8, 9.992], [9.992, 0.8], [0, 16.25], [8.68, 22.5]]) {
    ray.set(new THREE.Vector3(x, 1, z), new THREE.Vector3(0, -1, 0));
    const hits = ray.intersectObjects(roads, false);
    assert.ok(hits.length >= 2, `missing marking or asphalt at ${x},${z}`);
    assert.notEqual(hits[0].object.material, hits.at(-1).object.material, `marking is hidden at ${x},${z}`);
    assert.ok(hits[0].point.y - city.groundHeight(x, z) < 0.012, `marking is too high at ${x},${z}: ${hits[0].point.y}`);
  }
});

test('garden boundary crossings follow the roads that remain at T junctions', () => {
  const matrix = new THREE.Matrix4(), marks = [];
  for (const mesh of roads.filter((object) => object.material.color.getHex() === 0xd3ded9)) {
    for (let i = 0; i < mesh.count; i += 1) {
      mesh.getMatrixAt(i, matrix);
      const e = matrix.elements;
      marks.push({ x: e[12], z: e[14], width: e[0], depth: e[10] });
    }
  }
  for (const [x, inward] of [[CITY_GARDEN.minX, 1], [CITY_GARDEN.maxX, -1]]) {
    for (const z of [270, 315]) for (const side of [-1, 1]) {
      const position = x + side * (roadWidth(x) / 2 + 0.5);
      const count = marks.filter((mark) => Math.abs(mark.x - position) < 0.01 && Math.abs(mark.z - z) < 5 && Math.abs(mark.width - 2.2) < 0.01 && Math.abs(mark.depth - 0.8) < 0.01).length;
      assert.equal(count > 0, side !== inward, `incorrect crossing at ${x},${z}, side ${side}`);
    }
  }
  for (const [z, inward] of [[CITY_GARDEN.minZ, 1], [CITY_GARDEN.maxZ, -1]]) {
    for (const x of [180, 225]) for (const side of [-1, 1]) {
      const position = z + side * (roadWidth(z) / 2 + 0.5);
      const count = marks.filter((mark) => Math.abs(mark.z - position) < 0.01 && Math.abs(mark.x - x) < 5 && Math.abs(mark.width - 0.8) < 0.01 && Math.abs(mark.depth - 2.2) < 0.01).length;
      assert.equal(count > 0, side !== inward, `incorrect crossing at ${x},${z}, side ${side}`);
    }
  }
});

test('zebra crossings and stop lines do not overlap at busy intersections', () => {
  const matrix = new THREE.Matrix4(), stripes = [], lines = [];
  for (const mesh of roads.filter((object) => object.material.color.getHex() === 0xd3ded9)) {
    for (let i = 0; i < mesh.count; i += 1) {
      mesh.getMatrixAt(i, matrix);
      const e = matrix.elements, width = Math.abs(e[0]), depth = Math.abs(e[10]);
      if (Math.abs(width - 0.8) > 0.01 && Math.abs(depth - 0.8) > 0.01) continue;
      stripes.push({ x: e[12], z: e[14], width, depth });
    }
  }
  const stopLines = scene.getObjectByName('signal stop lines');
  stopLines.geometry.computeBoundingBox();
  for (let i = 0; i < stopLines.count; i += 1) {
    stopLines.getMatrixAt(i, matrix);
    const bounds = stopLines.geometry.boundingBox.clone().applyMatrix4(matrix);
    lines.push({ x: (bounds.min.x + bounds.max.x) / 2, z: (bounds.min.z + bounds.max.z) / 2, width: bounds.max.x - bounds.min.x, depth: bounds.max.z - bounds.min.z });
  }
  const overlaps = (a, b) => Math.abs(a.x - b.x) < (a.width + b.width) / 2 - 0.001 && Math.abs(a.z - b.z) < (a.depth + b.depth) / 2 - 0.001;
  for (const [x, z] of [[0, 0], [45, 45], [135, 0]]) {
    const nearby = stripes.filter((item) => Math.abs(item.x - x) < 13 && Math.abs(item.z - z) < 13);
    const acrossX = nearby.filter((item) => item.depth > item.width), acrossZ = nearby.filter((item) => item.width > item.depth);
    assert.ok(acrossX.length > 5 && acrossZ.length > 5, `missing crossings at ${x},${z}`);
    assert.ok(!acrossX.some((a) => acrossZ.some((b) => overlaps(a, b))), `crossing stripes overlap at ${x},${z}`);
    assert.ok(!nearby.some((a) => lines.some((b) => overlaps(a, b))), `stop line overlaps a crossing at ${x},${z}`);
  }
});

test('ordinary roads meet without overlaps or gaps, including at reserved district edges', () => {
  const asphalt = roads.filter((object) => object.material.map);
  const cells = new Map(), matrix = new THREE.Matrix4();
  const key = (x, z) => `${Math.floor(x / BLOCK_SIZE)},${Math.floor(z / BLOCK_SIZE)}`;
  for (const mesh of asphalt) for (let i = 0; i < mesh.count; i += 1) {
    mesh.getMatrixAt(i, matrix);
    const e = matrix.elements;
    const rect = { minX: e[12] - e[0] / 2, maxX: e[12] + e[0] / 2, minZ: e[14] - e[10] / 2, maxZ: e[14] + e[10] / 2 };
    for (let x = Math.floor(rect.minX / BLOCK_SIZE); x <= Math.floor(rect.maxX / BLOCK_SIZE); x += 1) {
      for (let z = Math.floor(rect.minZ / BLOCK_SIZE); z <= Math.floor(rect.maxZ / BLOCK_SIZE); z += 1) {
        const cell = `${x},${z}`;
        if (!cells.has(cell)) cells.set(cell, []);
        cells.get(cell).push(rect);
      }
    }
  }
  let checked = 0;
  for (let x = -WORLD_LIMIT; x <= COAST_X; x += BLOCK_SIZE) for (let z = -WORLD_LIMIT; z <= WORLD_LIMIT; z += BLOCK_SIZE) {
    const wx = roadWidth(x), north = z === -WORLD_LIMIT;
    const centerZ = north ? NORTH_EDGE_ROAD_Z : z, wz = north ? NORTH_EDGE_ROAD_WIDTH : roadWidth(z);
    for (const dx of [-wx / 2 - 1, -wx / 4, wx / 4, wx / 2 + 1]) for (const dz of [-wz / 2 - 1, -wz / 4, wz / 4, wz / 2 + 1]) {
      const px = x + dx, pz = centerZ + dz;
      const verticalStart = pz < z ? z - BLOCK_SIZE : z;
      const horizontalStart = dx < 0 ? x - BLOCK_SIZE : x;
      const vertical = Math.abs(dx) < wx / 2 && x < COAST_X && verticalStart >= -WORLD_LIMIT && verticalStart < WORLD_LIMIT &&
        (!north || pz >= NORTH_EDGE_ROAD_Z - NORTH_EDGE_ROAD_WIDTH / 2) && !insideReserved(x, verticalStart + BLOCK_SIZE / 2);
      const coastEnd = north ? COAST_X - 20 : z === NORTH_COAST_LOOP.north || z === NORTH_COAST_LOOP.south ? COAST_X - 10 : COAST_X;
      const horizontal = Math.abs(dz) < wz / 2 && horizontalStart >= -WORLD_LIMIT && horizontalStart < COAST_X && px < coastEnd && !insideReserved(horizontalStart + BLOCK_SIZE / 2, z);
      const expected = vertical || horizontal;
      const actual = (cells.get(key(px, pz)) || []).filter((rect) => px > rect.minX && px < rect.maxX && pz > rect.minZ && pz < rect.maxZ).length;
      assert.equal(actual, expected ? 1 : 0, `road coverage at ${px},${pz}`);
      checked += 1;
    }
  }
  assert.ok(checked > 25000);
});

test('coastal corner stop lines appear only on connected approaches', () => {
  const stops = scene.getObjectByName('signal stop lines');
  const arrows = scene.getObjectByName('road direction arrows');
  const matrix = new THREE.Matrix4();
  const contains = (mesh, x, z) => {
    for (let i = 0; i < mesh.count; i += 1) {
      mesh.getMatrixAt(i, matrix);
      if (Math.abs(matrix.elements[12] - x) < 0.01 && Math.abs(matrix.elements[14] - z) < 0.01) return true;
    }
    return false;
  };
  for (const z of [-1035, -990]) {
    const inside = z === -1035 ? 1 : -1;
    assert.ok(contains(stops, 424.1, z - 2.525), 'west approach has no stop line');
    assert.ok(contains(stops, 435 + inside * 2.525, z + inside * 10.9), 'return approach has no stop line');
    assert.ok(!contains(stops, 445.9, z + 2.525), 'stop line extends into the promenade');
    assert.ok(!contains(stops, 435 - inside * 2.525, z - inside * 10.9), 'stop line extends beyond the road end');
    assert.ok(!contains(arrows, 454, z + 3.4), 'arrow extends into the promenade');
    assert.ok(!contains(arrows, 435 - inside * 3.4, z - inside * 19), 'arrow extends beyond the road end');
  }
});

test('the accessible northern boundary road is continuous and has no asphalt overlap', () => {
  const rectangles = [], matrix = new THREE.Matrix4();
  for (const mesh of roads.filter((object) => object.material.map)) {
    for (let i = 0; i < mesh.count; i += 1) {
      mesh.getMatrixAt(i, matrix);
      const e = matrix.elements;
      if (Math.abs(e[14] + 1074.5) > 55) continue;
      rectangles.push({ minX:e[12]-e[0]/2, maxX:e[12]+e[0]/2, minZ:e[14]-e[10]/2, maxZ:e[14]+e[10]/2 });
    }
  }
  let checked = 0;
  for (let x = -1080; x < 450; x += BLOCK_SIZE) {
    const end = x === 405 ? 430 : x + BLOCK_SIZE;
    if (insideReserved((x + end) / 2, -1080)) continue;
    for (const ratio of [0.25, 0.5, 0.75]) for (const z of [-1077, -1074.5, -1072]) {
      const pointX = x + (end - x) * ratio;
      const actual = rectangles.filter((rect) => pointX > rect.minX && pointX < rect.maxX && z > rect.minZ && z < rect.maxZ).length;
      assert.equal(actual, 1, `northern road coverage at ${pointX},${z}`);
      checked += 1;
    }
  }
  assert.ok(checked >= 250);
});
