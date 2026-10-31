import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createWaterfrontCyclists } from '../src/city/waterfront-cyclists.js';

function overlaps(a, b) {
  return a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
}
function center(box) { return { x: (box.minX + box.maxX) / 2, z: (box.minZ + box.maxZ) / 2 }; }
function setup() {
  const scene = new THREE.Scene(), objects = [], pedestrians = [];
  const riders = createWaterfrontCyclists(scene, {
    centerX: 0, minZ: 0, maxZ: 100,
    obstaclesAt: () => objects,
    pedestrians,
    groundHeight: () => 0,
    registerObstacle: (box) => objects.push(box),
  });
  return { scene, objects, pedestrians, riders };
}

test('cyclists ride continuously in separate lanes and reverse safely at both ends', () => {
  const { scene, riders } = setup(), range = riders.obstacles.map(() => [Infinity, -Infinity]);
  const player = { x: 200, y: 1.7, z: 200 };
  for (let i = 0; i < 4400; i += 1) {
    riders.update(0.05, player);
    if (i === 1) for (const group of scene.children) assert.ok(group.getObjectByName('cyclist wheel').rotation.x < 0, 'wheel rolls opposite to the rider');
    assert.equal(overlaps(riders.obstacles[0], riders.obstacles[1]), false, 'cyclists collided');
    riders.obstacles.forEach((box, index) => {
      const { z } = center(box);
      range[index][0] = Math.min(range[index][0], z);
      range[index][1] = Math.max(range[index][1], z);
      assert.ok(z >= 0 && z <= 100);
    });
  }
  for (const [min, max] of range) assert.ok(min < 1 && max > 99, `cyclist did not reach both ends: ${min}, ${max}`);
});

test('cyclists brake for pedestrians and the player, then resume or safely turn away', () => {
  const { riders, pedestrians } = setup(), walker = { minX: -1.4, maxX: -0.8, minZ: 32, maxZ: 32.6 };
  pedestrians.push(walker);
  const distantPlayer = { x: 200, y: 1.7, z: 200 };
  for (let i = 0; i < 100; i += 1) {
    riders.update(0.05, distantPlayer);
    assert.equal(overlaps(riders.obstacles[0], walker), false, 'cyclist entered a pedestrian');
  }
  const stopped = center(riders.obstacles[0]).z;
  assert.ok(stopped > 25 && stopped < 32);
  pedestrians.length = 0;
  for (let i = 0; i < 100; i += 1) riders.update(0.05, distantPlayer);
  assert.ok(center(riders.obstacles[0]).z > stopped + 2, 'cyclist did not resume after the pedestrian left');
  const player = { x: -1.1, y: 1.7, z: center(riders.obstacles[0]).z + 5 };
  for (let i = 0; i < 220; i += 1) {
    riders.update(0.05, player);
    const box = riders.obstacles[0];
    const x = Math.max(box.minX, Math.min(player.x, box.maxX));
    const z = Math.max(box.minZ, Math.min(player.z, box.maxZ));
    assert.ok(Math.hypot(player.x - x, player.z - z) >= 0.44, 'cyclist entered the player');
  }
  assert.ok(center(riders.obstacles[0]).z < player.z - 0.5);
});

test('a stationary vehicle blocks the lane without causing a permanent collision or deadlock', () => {
  const { riders, objects } = setup(), car = { minX: -1.55, maxX: -0.65, minZ: 32, maxZ: 34, kind: 'vehicle' };
  objects.push(car);
  const player = { x: 200, y: 1.7, z: 200 };
  let closest = Infinity;
  for (let i = 0; i < 500; i += 1) {
    riders.update(0.05, player);
    assert.equal(overlaps(riders.obstacles[0], car), false, 'cyclist entered a parked vehicle');
    closest = Math.min(closest, Math.abs(center(riders.obstacles[0]).z - car.minZ));
  }
  assert.ok(closest < 5, 'cyclist did not encounter the vehicle');
  assert.ok(center(riders.obstacles[0]).z < 20, 'cyclist could not leave the blocked lane');
});

test('rider geometry stays within its collision box during motion and turns', () => {
  const { scene, riders } = setup(), player = { x: 200, y: 1.7, z: 200 };
  const point = new THREE.Vector3(), instance = new THREE.Matrix4();
  for (let i = 0; i < 2400; i += 1) {
    riders.update(0.05, player);
    if (i % 20) continue;
    scene.updateMatrixWorld(true);
    const groups = scene.children.filter((item) => item.name === 'waterfront cyclist');
    groups.forEach((group, index) => group.traverse((mesh) => {
      if (!mesh.isMesh || mesh.name === 'cyclist shadow') return;
      const vertices = mesh.geometry.getAttribute('position'), box = riders.obstacles[index];
      const count = mesh.isInstancedMesh ? mesh.count : 1;
      for (let n = 0; n < count; n += 1) {
        if (mesh.isInstancedMesh) mesh.getMatrixAt(n, instance); else instance.identity();
        for (let v = 0; v < vertices.count; v += 1) {
          point.fromBufferAttribute(vertices, v).applyMatrix4(instance).applyMatrix4(mesh.matrixWorld);
          assert.ok(point.y > -0.001 && point.x >= box.minX - 0.001 && point.x <= box.maxX + 0.001 && point.z >= box.minZ - 0.001 && point.z <= box.maxZ + 0.001,
            `visible geometry left the collision box at ${point.toArray()}`);
        }
      }
    }));
  }
});

test('cyclists share the real waterfront safely with pedestrians, vehicles and static scenery', async () => {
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
  const { loadTreeModels } = await import('../src/city/realistic-trees.js');
  const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
  const { createCity } = await import('../src/city/world.js');
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const city = createCity(new THREE.Scene());
  const cyclists = city.obstacles.filter((box) => box.role === 'cyclist');
  assert.equal(cyclists.length, 2);
  const distance = [0, 0], last = cyclists.map(center), player = { x: 437.5, y: 1.7, z: 360 };
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.set(player.x, 3, player.z);
  camera.lookAt(432, 1, 360);
  let pedestrianChecks = 0;
  for (let i = 0; i < 3000; i += 1) {
    city.update(i * 0.05, 0.05, player, camera.position, camera);
    cyclists.forEach((box, index) => {
      const current = center(box);
      distance[index] += Math.hypot(current.x - last[index].x, current.z - last[index].z);
      last[index] = current;
      assert.ok(!city.nearbyObstacles(current.x, current.z).some((other) => other !== box && overlaps(box, other)), `cyclist hit another city obstacle at ${current.x},${current.z}`);
      for (const pedestrian of city.pedestrianObstacles) {
        assert.equal(overlaps(box, pedestrian), false, 'cyclist hit a pedestrian in the city');
        pedestrianChecks += 1;
      }
      assert.ok(current.x > 430 && current.x < 434 && current.z >= 278 && current.z <= 442);
    });
  }
  assert.ok(distance.every((value) => value > 100), `cyclists stopped permanently: ${distance}`);
  assert.ok(pedestrianChecks > 1000, 'no pedestrians were active during the integration test');
});
