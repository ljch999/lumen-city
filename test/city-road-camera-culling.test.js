import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop,
  set: (target, key, value) => (target[key] = value, true),
});
globalThis.document = { baseURI: new URL('../', import.meta.url).href, createElement: () => ({ getContext: () => context }) };
globalThis.window = {};
THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
GLTFLoader.prototype.loadAsync = async function (url) {
  const bytes = fs.readFileSync(fileURLToPath(url).replace('/city-assets/', '/public/city-assets/'));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
};
const [{ loadTreeModels }, { loadUrbanLandmarks }, { createCity }, { WORLD_LIMIT, CHUNK_SIZE }] = await Promise.all([
  import('../src/city/realistic-trees.js'), import('../src/city/urban-landmarks.js'),
  import('../src/city/world.js'), import('../src/city/districts.js'),
]);
await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);

function fixture() {
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 16 / 9, 0.1, 3000);
  const player = new THREE.Vector3(0.2, 1.7, 0.2);
  return { scene, city, camera, player };
}
function roadGroups(scene) {
  return scene.children.filter((group) => group.userData.center && group.children[0]?.isInstancedMesh && group.children[0].userData.spatialChunk);
}
function isNear(group) {
  return Number.isInteger((group.userData.center.x + WORLD_LIMIT) / CHUNK_SIZE - 0.5);
}

test('a distant following camera keeps its nearby roads loaded before the player crosses a chunk', () => {
  const { scene, city, camera, player } = fixture();
  camera.position.set(299.8, 16.3, 0.2);
  camera.lookAt(player);
  city.update(0, 0, player, camera.position, camera);
  player.x = 89.8;
  camera.position.x = 389.1;
  camera.lookAt(player);
  city.update(1, 0, player, camera.position, camera);
  const groups = roadGroups(scene);
  for (const z of [-45, 45]) {
    const road = groups.find((group) => isNear(group) && group.userData.center.x === 405 && group.userData.center.z === z);
    assert.ok(road?.visible, `road next to the camera disappeared at z=${z}`);
  }
  assert.ok(groups.some((group) => isNear(group) && !group.visible), 'distant road culling was lost');
  assert.ok(groups.filter((group) => !isNear(group)).every((group) => !group.visible), 'far road layer was also visible');
});

test('switching altitude keeps the same nearby road instances without drawing both layers', () => {
  const { scene, city, camera, player } = fixture();
  player.y = 319.9;
  camera.position.set(300, 335, 0.2);
  camera.lookAt(player);
  function sample(height) {
    player.y = height;
    city.update(height, 0, player, camera.position, camera);
    scene.updateMatrixWorld(true);
    const active = roadGroups(scene).filter((group) => group.visible);
    const near = active.filter(isNear), far = active.filter((group) => !isNear(group));
    const matrix = new THREE.Matrix4(), world = new THREE.Matrix4(), point = new THREE.Vector3(), instances = [];
    for (const group of active) for (const mesh of group.children) for (let i = 0; i < mesh.count; i += 1) {
      mesh.getMatrixAt(i, matrix);
      world.multiplyMatrices(mesh.matrixWorld, matrix);
      point.setFromMatrixPosition(world);
      if (Math.hypot(point.x - camera.position.x, point.z - camera.position.z) < 200) instances.push(`${mesh.material.uuid},${world.elements.join(',')}`);
    }
    assert.equal(new Set(instances).size, instances.length, 'roads were drawn more than once');
    return { near: near.length, far: far.length, instances: instances.sort() };
  }
  const low = sample(319.9), high = sample(320.1), returned = sample(319.9);
  assert.ok(low.near > 0 && low.far === 0 && high.near === 0 && high.far > 0 && returned.near > 0 && returned.far === 0);
  assert.ok(low.instances.length > 0);
  assert.deepEqual(high.instances, low.instances, 'road geometry changed across the altitude boundary');
  assert.deepEqual(returned.instances, low.instances, 'road geometry changed after returning below the boundary');
});
