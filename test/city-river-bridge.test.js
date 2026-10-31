import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { riverCenter, roadWidth } from '../src/city/districts.js';
import { isWalkable } from '../src/city/navigation.js';
import { bridgeGroundHeight } from '../src/city/waterways.js';

const noop = () => {};
const context = new Proxy({
  createLinearGradient: () => ({ addColorStop: noop }),
  createRadialGradient: () => ({ addColorStop: noop }),
  measureText: (text) => ({ width: text.length * 9 }),
}, {
  get: (target, key) => key in target ? target[key] : noop,
  set: (target, key, value) => (target[key] = value, true),
});
globalThis.document = { baseURI: new URL('../', import.meta.url).href, createElement: (type) => type === 'canvas' ? { getContext: () => context } : {} };
globalThis.window = {};
THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
GLTFLoader.prototype.loadAsync = async function (url) {
  const bytes = fs.readFileSync(fileURLToPath(url).replace('/city-assets/', '/public/city-assets/'));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
};

test('the central bridge remains crossable for pedestrians and traffic, with night lights near the player', async () => {
  const { loadTreeModels } = await import('../src/city/realistic-trees.js');
  const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
  const { createCity } = await import('../src/city/world.js');
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const scene = new THREE.Scene(), city = createCity(scene), center = riverCenter(0);
  for (const x of [-7.3, -3.4, 0, 3.4, 7.3]) for (let z = center - 25; z <= center + 25; z += 0.1) {
    const obstacles = city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle');
    assert.ok(isWalkable(x, z, obstacles, city.limit), `bridge crossing blocked at (${x}, ${z.toFixed(2)})`);
    assert.notEqual(city.groundHeight(x, z), null);
  }
  const riverfront = scene.getObjectByName('riverfront-walkway');
  assert.ok(riverfront, 'riverfront walkway missing from the city');
  const positions = riverfront.geometry.getAttribute('position');
  let checked = 0;
  for (let i = 0; i < positions.count; i += 4) {
    for (const along of [0.2, 0.5, 0.8]) for (const across of [0.2, 0.5, 0.8]) {
      const x = THREE.MathUtils.lerp(positions.getX(i), positions.getX(i + 2), along);
      const near = THREE.MathUtils.lerp(positions.getZ(i), positions.getZ(i + 2), along);
      const far = THREE.MathUtils.lerp(positions.getZ(i + 1), positions.getZ(i + 3), along);
      const z = THREE.MathUtils.lerp(near, far, across);
      const obstacles = city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle');
      assert.ok(isWalkable(x, z, obstacles, city.limit), `riverfront is blocked at (${x.toFixed(2)}, ${z.toFixed(2)})`);
      assert.notEqual(city.groundHeight(x, z), null);
      checked += 1;
    }
  }
  assert.ok(checked > 5000, 'too few riverfront paths were checked');
  const bridge = scene.getObjectByName('Lumen river bridge');
  assert.ok(bridge, 'central bridge missing from the city');
  const lights = bridge.children.filter((child) => child.isPointLight);
  assert.equal(lights.length, 2);
  const position = new THREE.Vector3(0, 1.92, center);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.copy(position);
  city.advanceTime();
  city.update(0, 0.05, position, camera.position, camera);
  assert.ok(lights.some((light) => light.visible && light.intensity > 0), 'bridge lights stayed dark at night');
  position.set(200, 1.7, center);
  city.update(1, 0.05, position, camera.position, camera);
  assert.ok(lights.every((light) => !light.visible), 'bridge lights stayed active far from the player');
});

test('bridge lane markings remain visible above both the deck and its ramps', async () => {
  const { loadTreeModels } = await import('../src/city/realistic-trees.js');
  const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
  const { createCity } = await import('../src/city/world.js');
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const scene = new THREE.Scene();
  createCity(scene);
  scene.updateMatrixWorld(true);
  const edges = scene.getObjectByName('bridge-edge-marks'), centers = scene.getObjectByName('bridge-center-marks');
  assert.ok(edges && centers, 'bridge markings were not added');
  const aboveRoad = (mesh, x, z) => {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, 5, z), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObject(mesh)[0];
    assert.ok(hit, `bridge marking is missing at ${x}, ${z}`);
    const ground = bridgeGroundHeight(x, z);
    assert.ok(ground !== null && hit.point.y > ground && hit.point.y - ground < 0.012, 'bridge marking is hidden beneath or floating above the road');
  };
  for (const x of [-945, -675, -135, 0, 135, 405]) {
    const z = riverCenter(x);
    for (const offset of [-27, 0, 27]) for (const side of [-1, 1]) aboveRoad(edges, x + side * (roadWidth(x) / 2 - 0.45), z + offset);
    for (const [from, to] of [[z - 29, z - 24], [z - 20, z + 20], [z + 24, z + 29]]) {
      let sample;
      for (let start = Math.floor(from / 8) * 8; start < to; start += 8) {
        const a = Math.max(from, start), b = Math.min(to, start + 3.2);
        if (b - a > 0.2) { sample = (a + b) / 2; break; }
      }
      assert.notEqual(sample, undefined, 'a bridge section has no center marking');
      aboveRoad(centers, x, sample);
    }
  }
});
