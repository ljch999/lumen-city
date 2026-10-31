import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createWestportFreight } from '../src/city/westport-freight.js';
import { createPedestrians } from '../src/city/pedestrians.js';
import { isWalkable } from '../src/city/navigation.js';
import { roadWidth, WESTPORT_FREIGHT } from '../src/city/districts.js';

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

test('freight models fit their plots and have walkable yards and warehouse interiors', () => {
  for (const type of ['westFreightWarehouse', 'westColdWarehouse', 'westContainerYard', 'westDispatch']) {
    const model = createWestportFreight(type);
    model.group.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model.group);
    assert.ok(bounds.min.x >= -model.width / 2 && bounds.max.x <= model.width / 2, `${type} crosses its side boundary`);
    assert.ok(bounds.min.z >= -model.depth / 2 && bounds.max.z <= model.depth / 2, `${type} crosses its end boundary`);
    assert.ok(bounds.max.y <= model.height, `${type} exceeds its declared height`);
    const paths = type === 'westDispatch' ? [[-5.7, -10], [5.5, -10]] : type === 'westContainerYard' ? [[0, -12]] : [[-6.2, -10], [6.2, -10]];
    for (const [x, end] of paths) for (let z = 15; z >= end; z -= 0.05) {
      assert.ok(isWalkable(x, z, model.colliders, 100), `${type} route blocked at (${x}, ${z.toFixed(2)})`);
    }
    if (type === 'westDispatch') {
      for (let x = -5.7; x <= 5.5; x += 0.05) assert.ok(isWalkable(x, -5, model.colliders, 100), 'office and workshop are disconnected');
      assert.equal(isWalkable(-8.7, -7.3, model.colliders, 100), false, 'dispatch desk is not solid');
    } else if (type === 'westContainerYard') {
      assert.equal(isWalkable(-8.3, -8.3, model.colliders, 100), false, 'container is not solid');
    } else {
      for (let x = -6.2; x <= 6.2; x += 0.05) assert.ok(isWalkable(x, -3, model.colliders, 100), `${type} internal aisle is blocked`);
      assert.equal(isWalkable(0, -7, model.colliders, 100), false, `${type} cargo equipment is not solid`);
      assert.equal(isWalkable(0, 0, model.colliders, 100), false, `${type} front wall is not solid`);
      assert.equal(isWalkable(0, -12.3, model.colliders, 100), false, `${type} back wall is not solid`);
    }
  }
});

test('warehouse floors and loading pads match the standing height from the interior to the street', async () => {
  const { loadTreeModels } = await import('../src/city/realistic-trees.js');
  const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
  const { createCity } = await import('../src/city/world.js');
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const city = createCity(new THREE.Scene());
  const records = city.buildings.filter((item) => item.type === 'westFreightWarehouse' || item.type === 'westColdWarehouse');
  assert.equal(records.length, 2);
  const ray = new THREE.Raycaster();
  ray.ray.direction.set(0, -1, 0);
  for (const record of records) {
    const { group } = createWestportFreight(record.type);
    group.position.set(record.x, 0, record.z);
    group.rotation.y = record.rotation;
    group.scale.set(record.scaleX, record.scaleY, record.scaleZ);
    group.updateMatrixWorld(true);
    let sampled = 0;
    for (const localX of [-12.6, -10.9, -8.1, -5.1, -2.6, 0, 2.6, 5.1, 8.1, 10.9, 12.6]) {
      for (const localZ of [-12.6, -11.5, -9.5, -7.5, -5.5, -3.5, -1.5, -0.05, 0.55, 1.55, 2.55, 3.05, 7, 10.5, 12.5]) {
        const point = group.localToWorld(new THREE.Vector3(localX, 2, localZ));
        const obstacles = city.nearbyObstacles(point.x, point.z).filter((box) => box.kind !== 'vehicle');
        if (!isWalkable(point.x, point.z, obstacles, city.limit)) continue;
        ray.ray.origin.copy(point);
        const hit = ray.intersectObject(group, true)[0];
        assert.ok(hit, `${record.type} has no visible floor at ${localX}, ${localZ}`);
        assert.ok(Math.abs(hit.point.y - city.groundHeight(point.x, point.z)) < 0.005, `${record.type} standing height misses the visible surface at ${localX}, ${localZ}`);
        sampled += 1;
      }
    }
    assert.ok(sampled > 100, `${record.type} surface sampling was incomplete`);
    for (const localX of [-6.2, 6.2]) {
      for (const [from, to] of [[-10, -0.2], [-0.05, 0.1], [0.25, 2.65], [2.85, 12.85]]) {
        for (let localZ = from; localZ <= to; localZ += 0.2) {
          const point = group.localToWorld(new THREE.Vector3(localX, 2, localZ));
          ray.ray.origin.copy(point);
          const hit = ray.intersectObject(group, true)[0];
          assert.ok(hit, `${record.type} has no visible floor at ${localX}, ${localZ}`);
          const ground = city.groundHeight(point.x, point.z);
          assert.ok(Math.abs(hit.point.y - ground) < 0.005, `${record.type} feet differ from the visible floor at ${localX}, ${localZ}: ${ground} versus ${hit.point.y}`);
          assert.ok(isWalkable(point.x, point.z, city.nearbyObstacles(point.x, point.z).filter((box) => box.kind !== 'vehicle'), city.limit), `${record.type} entrance is blocked at ${localX}, ${localZ}`);
        }
      }
      for (const localZ of [13.2, 22.5]) {
        const point = group.localToWorld(new THREE.Vector3(localX, 0, localZ));
        assert.equal(city.groundHeight(point.x, point.z), 0, 'yard height must not extend into the sidewalk or road');
      }
    }
  }
  for (const type of ['westContainerYard', 'westDispatch']) {
    const record = city.buildings.find((item) => item.type === type);
    assert.equal(city.groundHeight(record.x, record.z), 0, `${type} ground must remain unchanged`);
  }
});

test('each freight worker route admits one worker while remaining active', () => {
  for (const type of ['westFreightWarehouse', 'westColdWarehouse']) for (const route of createWestportFreight(type).routes) {
    const scene = new THREE.Scene();
    const pedestrians = createPedestrians(scene, { limit: 1000, coastX: 1000, obstaclesAt: () => [], trafficAspect: () => 'green',
      canSpawn: () => false, groundHeight: () => 0, routes: [route] });
    const player = new THREE.Vector3(0, 1.7, 35), ranges = new Map();
    for (let tick = 0; tick < 1200; tick += 1) {
      pedestrians.update(tick * 0.05, 0.05, player, player);
      assert.ok(pedestrians.obstacles.length <= 1, `${type} worker route exceeded its capacity`);
      for (const person of pedestrians.obstacles) {
        const z = (person.minZ + person.maxZ) / 2, range = ranges.get(person) || { min: z, max: z };
        range.min = Math.min(range.min, z); range.max = Math.max(range.max, z); ranges.set(person, range);
      }
    }
    assert.ok([...ranges.values()].some((range) => range.max - range.min > 12), `${type} worker route did not remain active`);
  }
});

test('freight district connects to city roads and keeps pedestrians, vehicles and far views working', async () => {
  const { loadTreeModels } = await import('../src/city/realistic-trees.js');
  const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
  const { createCity } = await import('../src/city/world.js');
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const scene = new THREE.Scene(), city = createCity(scene);
  const records = city.buildings.filter((item) => item.type?.startsWith('west'));
  assert.equal(records.length, 4);
  assert.equal(new Set(records.map((item) => item.type)).size, 4);
  for (const record of records) {
    assert.equal(city.districtAt(record.x, record.z), '西港货运中心');
    assert.ok(record.x > WESTPORT_FREIGHT.minX && record.x < WESTPORT_FREIGHT.maxX);
    assert.ok(record.z > WESTPORT_FREIGHT.minZ && record.z < WESTPORT_FREIGHT.maxZ);
    assert.equal(record.rotation, Math.PI);
    const model = createWestportFreight(record.type), plot = record.obstacle;
    const own = model.colliders.map((box) => ({ minX: record.x - box.maxX, maxX: record.x - box.minX, minZ: record.z - box.maxZ, maxZ: record.z - box.minZ }));
    for (const box of city.nearbyObstacles(record.x, record.z).filter((item) => item.kind !== 'vehicle')) {
      const same = own.some((item) => ['minX', 'maxX', 'minZ', 'maxZ'].every((key) => Math.abs(item[key] - box[key]) < 1e-8));
      const openYardSignal = box.kind === 'traffic-signal' && !own.some((item) => overlap(item, box));
      assert.ok(!overlap(plot, box) || same || openYardSignal, `${record.type} plot overlaps ${box.kind}`);
    }
    const localXs = record.type === 'westDispatch' ? [-5.7, 5.5] : record.type === 'westContainerYard' ? [0] : [-6.2, 6.2];
    for (const localX of localXs) for (let localZ = 20; localZ >= (record.type === 'westContainerYard' ? -11 : -9); localZ -= 0.05) {
      const x = record.x - localX, z = record.z - localZ;
      const obstacles = city.nearbyObstacles(x, z).filter((item) => item.kind !== 'vehicle');
      assert.ok(isWalkable(x, z, obstacles, city.limit), `${record.type} street connection blocked at (${x.toFixed(2)}, ${z.toFixed(2)})`);
      assert.notEqual(city.groundHeight(x, z), null);
    }
    const left = record.x < -585 ? -630 : -585, top = record.z < 675 ? 630 : 675;
    assert.ok(plot.minX >= left + roadWidth(left) / 2 && plot.maxX <= left + 45 - roadWidth(left + 45) / 2);
    assert.ok(plot.minZ >= top + roadWidth(top) / 2 && plot.maxZ <= top + 45 - roadWidth(top + 45) / 2);
  }
  const dispatch = records.find((record) => record.type === 'westDispatch');
  const lanes = records.filter((record) => record.type === 'westFreightWarehouse' || record.type === 'westColdWarehouse')
    .flatMap((record) => [-6.2, 6.2].map((localX) => ({ x: record.x - localX, minZ: record.z - 13, maxZ: record.z + 10, people: new Map() })));
  for (const lane of lanes) {
    const road = Math.round(lane.minZ / 45) * 45;
    assert.ok(lane.minZ - 0.25 > road + roadWidth(road) / 2, 'warehouse worker route enters the road');
  }
  const player = new THREE.Vector3(-585, 1.7, 685), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), matrix = new THREE.Matrix4();
  camera.position.copy(player);
  camera.lookAt(player.x, player.y, player.z - 10);
  const previous = new Map(), carsSeen = new Map();
  let walked = false, drove = false;
  for (let tick = 0; tick < 1200; tick += 1) {
    city.update(tick * 0.05, 0.05, player, camera.position, camera);
    for (const lane of lanes) {
      const workers = city.pedestrianObstacles.filter((box) => {
        const x = (box.minX + box.maxX) / 2, z = (box.minZ + box.maxZ) / 2;
        return Math.abs(x - lane.x) < 0.01 && z >= lane.minZ - 0.01 && z <= lane.maxZ + 0.01;
      });
      for (let i = 0; i < workers.length; i += 1) for (let j = i + 1; j < workers.length; j += 1) {
        const a = workers[i], b = workers[j];
        const dx = (a.minX + a.maxX - b.minX - b.maxX) / 2, dz = (a.minZ + a.maxZ - b.minZ - b.maxZ) / 2;
        assert.ok(Math.hypot(dx, dz) >= 0.5, 'people overlap in a warehouse entrance');
      }
      for (const worker of workers) {
        const z = (worker.minZ + worker.maxZ) / 2;
        const range = lane.people.get(worker) || { min: z, max: z };
        range.min = Math.min(range.min, z); range.max = Math.max(range.max, z);
        lane.people.set(worker, range);
      }
    }
    for (const pedestrian of city.pedestrianObstacles) {
      const x = (pedestrian.minX + pedestrian.maxX) / 2, z = (pedestrian.minZ + pedestrian.maxZ) / 2;
      const before = previous.get(pedestrian);
      if (before && Math.hypot(x - before.x, z - before.z) > 10 && Math.hypot(x - before.x, z - before.z) < 100) walked = true;
      if (!before) previous.set(pedestrian, { x, z });
      for (const box of city.nearbyObstacles(x, z)) {
        const nx = Math.max(box.minX, Math.min(x, box.maxX)), nz = Math.max(box.minZ, Math.min(z, box.maxZ));
        assert.ok(Math.hypot(x - nx, z - nz) >= 0.25 - 1e-8, `pedestrian entered ${box.kind} near freight district`);
      }
    }
    for (const car of city.traffic.vehicles) {
      const box = car.obstacle, x = (box.minX + box.maxX) / 2, z = (box.minZ + box.maxZ) / 2;
      if (!(Math.abs(x + 540) < 10 && z > 620 && z < 730 || Math.abs(z - 675) < 10 && x > -640 && x < -530)) continue;
      const before = carsSeen.get(car);
      if (before && Math.hypot(x - before.x, z - before.z) > 5) drove = true;
      if (!before) carsSeen.set(car, { x, z });
      for (const obstacle of city.nearbyObstacles(x, z).filter((item) => item.kind !== 'vehicle')) {
        assert.ok(!overlap(box, obstacle), `vehicle entered ${obstacle.kind} near freight district`);
      }
    }
  }
  assert.ok(walked, 'pedestrians did not walk near freight district');
  assert.ok(drove, 'traffic did not pass freight district');
  for (const lane of lanes) {
    assert.ok([...lane.people.values()].some((range) => range.max - range.min > 12), 'workers did not move between the warehouses and loading yards');
  }
  assert.ok(scene.getObjectByName('westport dispatch interior light'));
  assert.ok(scene.getObjectByName('westport sorting interior light'));
  assert.ok(scene.getObjectByName('westport cold storage interior light'));
  const proxy = dispatch.proxyParts.find((part) => part.y > 2 && part.h > 4);
  proxy.proxy.getMatrixAt(proxy.index, matrix);
  assert.ok(matrix.elements[13] < -900, 'far proxy overlaps detailed dispatch');
  camera.position.set(500, 2, 500);
  camera.updateMatrixWorld();
  city.update(61, 0.05, camera.position, camera.position, camera);
  assert.equal(scene.getObjectByName('westport dispatch interior light'), undefined);
  assert.equal(scene.getObjectByName('westport sorting interior light'), undefined);
  assert.equal(scene.getObjectByName('westport cold storage interior light'), undefined);
  proxy.proxy.getMatrixAt(proxy.index, matrix);
  assert.ok(matrix.elements[13] > 0, 'dispatch far proxy disappeared');
});
