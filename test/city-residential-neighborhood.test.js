import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createNeighborhoodBuilding } from '../src/city/residential-neighborhood.js';
import { NEIGHBORHOOD, roadWidth } from '../src/city/districts.js';
import { isWalkable } from '../src/city/navigation.js';

const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop,
  set: (target, key, value) => (target[key] = value, true),
});
globalThis.document = { baseURI: new URL('../', import.meta.url).href, createElement: (tag) => tag === 'canvas' ? { getContext: () => context } : {} };
globalThis.window = {};
THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
GLTFLoader.prototype.loadAsync = async function (url) {
  const bytes = fs.readFileSync(fileURLToPath(url).replace('/city-assets/', '/public/city-assets/'));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
};

function overlap(a, b) {
  return a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
}

function route(model, x, endZ) {
  for (let z = 15; z >= endZ; z -= 0.05) {
    assert.ok(isWalkable(x, z, model.colliders, 100), `${model.group.name} blocked at (${x}, ${z.toFixed(2)})`);
  }
}

test('different neighborhood buildings contain their geometry and provide entrances to shared spaces', () => {
  const houses = createNeighborhoodBuilding('neighborhoodTownhouses');
  const apartments = createNeighborhoodBuilding('neighborhoodApartments');
  const shops = createNeighborhoodBuilding('neighborhoodShops');
  const center = createNeighborhoodBuilding('neighborhoodCenter');
  route(houses, 0, -6);
  route(houses, -9, -7);
  route(houses, 9, -6);
  route(apartments, 0, -11);
  route(shops, -7.7, -7);
  route(shops, 7.7, -7);
  route(center, 0, -12);
  assert.equal(isWalkable(12.9, -6, houses.colliders, 100), false, 'the new townhouse side wall does not block the player');
  assert.equal(isWalkable(0, -14, center.colliders, 100), false, 'community hall back wall does not block the player');
  assert.equal(isWalkable(-8, -8.6, center.colliders, 100), false, 'community furniture does not block the player');
  for (const model of [houses, apartments, shops, center]) {
    model.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model.group);
    assert.ok(box.min.x >= -model.width / 2 && box.max.x <= model.width / 2, `${model.group.name} crosses the side of its plot`);
    assert.ok(box.min.z >= -model.depth / 2 && box.max.z <= model.depth / 2, `${model.group.name} crosses the end of its plot`);
    assert.ok(box.max.y <= model.height, `${model.group.name} exceeds its declared height`);
  }
});

test('the complete neighborhood keeps roads, entrances, and neighboring airport clear', async () => {
  const { loadTreeModels } = await import('../src/city/realistic-trees.js');
  const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
  const { createCity } = await import('../src/city/world.js');
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const scene = new THREE.Scene(), city = createCity(scene);
  const records = city.buildings.filter((item) => item.type?.startsWith('neighborhood'));
  assert.equal(records.length, 4);
  assert.equal(new Set(records.map((item) => item.type)).size, 4);
  for (const record of records) {
    assert.equal(city.districtAt(record.x, record.z), '栖林生活社区');
    assert.ok(record.x > NEIGHBORHOOD.minX && record.x < NEIGHBORHOOD.maxX);
    assert.ok(record.z > NEIGHBORHOOD.minZ && record.z < NEIGHBORHOOD.maxZ);
    const model = createNeighborhoodBuilding(record.type);
    const own = model.colliders.map((box) => ({ minX: record.x + box.minX * record.scaleX, maxX: record.x + box.maxX * record.scaleX, minZ: record.z + box.minZ * record.scaleZ, maxZ: record.z + box.maxZ * record.scaleZ, kind: 'building' }));
    const plot = record.obstacle;
    for (const box of city.nearbyObstacles(record.x, record.z).filter((item) => item.kind !== 'vehicle')) {
      const same = own.some((item) => ['minX', 'maxX', 'minZ', 'maxZ'].every((key) => Math.abs(item[key] - box[key]) < 1e-8));
      assert.ok(!overlap(plot, box) || same, `${record.type} plot overlaps ${box.kind}`);
    }
    for (const localX of record.type === 'neighborhoodShops' ? [-7.7, 7.7] : [0]) {
      for (let z = record.z + 20; z >= record.z - 6 * record.scaleZ; z -= 0.05) {
        const x = record.x + localX * record.scaleX;
        const obstacles = city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle');
        assert.ok(isWalkable(x, z, obstacles, city.limit), `${record.type} entrance blocked at (${x.toFixed(2)}, ${z.toFixed(2)})`);
        assert.notEqual(city.groundHeight(x, z), null);
      }
    }
    const roadX = record.x < -585 ? -585 : -540;
    assert.ok(plot.maxX <= roadX - roadWidth(roadX) / 2, `${record.type} enters the north-south road`);
    const roadZ = record.z < -855 ? -855 : -810;
    assert.ok(plot.maxZ <= roadZ - roadWidth(roadZ) / 2, `${record.type} enters the east-west road`);
  }
  const player = new THREE.Vector3(-585, 1.7, -855), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.copy(player);
  camera.lookAt(player.x, player.y, player.z - 10);
  const previous = new Map(), carsSeen = new Map();
  let walked = false, drove = false;
  for (let tick = 0; tick < 1200; tick += 1) {
    city.update(tick * 0.05, 0.05, player, camera.position, camera);
    for (const pedestrian of city.pedestrianObstacles) {
      const x = (pedestrian.minX + pedestrian.maxX) / 2, z = (pedestrian.minZ + pedestrian.maxZ) / 2;
      const before = previous.get(pedestrian);
      if (before && Math.hypot(x - before.x, z - before.z) > 10 && Math.hypot(x - before.x, z - before.z) < 100) walked = true;
      if (!before) previous.set(pedestrian, { x, z });
      for (const box of city.nearbyObstacles(x, z)) {
        const nx = Math.max(box.minX, Math.min(x, box.maxX)), nz = Math.max(box.minZ, Math.min(z, box.maxZ));
        assert.ok(Math.hypot(x - nx, z - nz) >= 0.25 - 1e-8, `pedestrian entered ${box.kind} in the neighborhood`);
      }
    }
    for (const car of city.traffic.vehicles) {
      const box = car.obstacle, x = (box.minX + box.maxX) / 2, z = (box.minZ + box.maxZ) / 2;
      if (Math.abs(x + 540) > 10 || z < -905 || z > -805) continue;
      const before = carsSeen.get(car);
      if (before && Math.hypot(x - before.x, z - before.z) > 5) drove = true;
      if (!before) carsSeen.set(car, { x, z });
      for (const obstacle of city.nearbyObstacles(x, z).filter((item) => item.kind !== 'vehicle')) {
        assert.ok(!overlap(box, obstacle), `vehicle entered ${obstacle.kind} beside the neighborhood`);
      }
    }
  }
  assert.ok(walked, 'pedestrians did not walk through the neighborhood');
  assert.ok(drove, 'traffic did not pass the neighborhood on the main road');
});
