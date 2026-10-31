import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadTreeModels } from '../src/city/realistic-trees.js';
import { createReserve, reserveHeight } from '../src/city/reserve.js';
import { isWalkable } from '../src/city/navigation.js';
import { setTreeCameraFocus } from '../src/city/tree-camera-occlusion.js';

test('forest retains foliage and collisions as the camera changes detail', async () => {
  const noop = () => {};
  const context = new Proxy({}, { get: () => noop, set: () => true });
  globalThis.document = { baseURI: new URL('../', import.meta.url).href, createElement: () => ({ getContext: () => context }) };
  THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
  GLTFLoader.prototype.loadAsync = async function (url) {
    const bytes = fs.readFileSync(fileURLToPath(url).replace('/city-assets/', '/public/city-assets/'));
    const loader = new GLTFLoader();
    loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
    return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  };
  await loadTreeModels();
  const reserve = createReserve(), scene = new THREE.Scene();
  reserve.group.position.set(-810, 0, -180);
  scene.add(reserve.group);
  reserve.group.updateWorldMatrix(true, false);
  const foliage = reserve.group.children.filter((object) => object.isInstancedMesh && object.instanceColor && object.geometry.type === 'SphereGeometry');
  assert.ok(foliage.length > 1);
  const pines = reserve.group.children.filter((object) => object.isInstancedMesh && object.geometry.type === 'ConeGeometry');
  const trunks = reserve.group.children.filter((object) => object.isInstancedMesh && object.geometry.type === 'CylinderGeometry');
  assert.ok(pines.length && trunks.length, 'the reserve should contain procedural pine and trunk batches');
  const shaders = [];
  for (const material of new Set([...foliage, ...pines, ...trunks].map((batch) => batch.material))) {
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    material.onBeforeCompile(shader, { getContext: () => ({ SAMPLES: 1, getParameter: () => 4 }) });
    assert.ok(shader.uniforms.cityTreeCameraEnabled && shader.uniforms.cityTreeFocus, 'a procedural tree material does not follow the camera');
    shaders.push(shader);
  }
  setTreeCameraFocus(new THREE.Vector3(2, 1, 3), new THREE.Vector3(2, 5, 8), 1.05);
  assert.ok(shaders.every((shader) => shader.uniforms.cityTreeCameraEnabled.value === 1));
  setTreeCameraFocus(null);
  assert.ok(shaders.every((shader) => shader.uniforms.cityTreeCameraEnabled.value === 0), 'trees did not restore for the first-person view');
  const baseline = foliage.map((batch) => ({ batch, geometry: batch.geometry, count: batch.count, matrix: batch.instanceMatrix.array.slice(), color: batch.instanceColor.array.slice() }));
  const colliders = structuredClone(reserve.colliders);
  reserve.update(new THREE.Vector3(10000, 2000, 10000), 0);
  for (const entry of baseline) {
    assert.ok(entry.batch.geometry.index.count < entry.geometry.index.count);
    assert.equal(entry.batch.count, entry.count);
    assert.deepEqual(entry.batch.instanceMatrix.array, entry.matrix);
    assert.deepEqual(entry.batch.instanceColor.array, entry.color);
  }
  assert.deepEqual(reserve.colliders, colliders);
  const entry = baseline[0];
  const center = reserve.group.localToWorld(entry.batch.boundingSphere.center.clone());
  const distant = entry.batch.geometry;
  reserve.update(center.clone().add(new THREE.Vector3(125, 0, 0)), 0);
  assert.equal(entry.batch.geometry, distant, 'distant foliage changed within the transition band');
  reserve.update(center.clone().add(new THREE.Vector3(100, 0, 0)), 0);
  assert.equal(entry.batch.geometry, entry.geometry, 'nearby foliage did not restore its detail');
  reserve.update(center.clone().add(new THREE.Vector3(125, 0, 0)), 0);
  assert.equal(entry.batch.geometry, entry.geometry, 'nearby foliage changed within the transition band');

  const pathX = (z) => 16 * Math.sin(z / 42) + 9 * Math.sin(z / 21);
  for (let z = -170; z <= 170; z += 0.2) assert.ok(isWalkable(pathX(z), z, reserve.colliders, 175), `main trail blocked at ${z.toFixed(1)}`);
  for (let x = pathX(5); x <= 16.5; x += 0.1) assert.ok(isWalkable(x, 5, reserve.colliders, 175), `rest stop approach blocked at ${x.toFixed(1)}`);
  assert.equal(isWalkable(17.3, 5, reserve.colliders, 175), false, 'route board should be solid');
  assert.equal(isWalkable(13.3, 2.8, reserve.colliders, 175), false, 'bench should be solid');

  const deck = reserve.group.getObjectByName('reserve ranger deck');
  reserve.group.updateWorldMatrix(true, true);
  for (const x of [10.25, 12.25, 14.25, 17.25]) for (const z of [2.2, 4.2, 6.2, 7.8]) {
    const ray = new THREE.Raycaster(reserve.group.localToWorld(new THREE.Vector3(x, 50, z)), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObject(deck)[0];
    assert.ok(hit, `missing deck surface at (${x}, ${z})`);
    assert.ok(Math.abs(hit.point.y - reserveHeight(x, z) - 0.07) < 0.04, `deck does not follow ground at (${x}, ${z})`);
  }
  const light = reserve.group.getObjectByName('reserve ranger night light');
  const visitor = reserve.group.localToWorld(new THREE.Vector3(14, 12, 5));
  reserve.update(visitor, 1);
  assert.ok(light.visible && light.intensity > 0, 'night shelter light did not turn on');
  reserve.update(visitor, 0);
  assert.equal(light.visible, false, 'shelter light stayed on in daylight');
  reserve.update(visitor.clone().add(new THREE.Vector3(150, 0, 0)), 1);
  assert.equal(light.visible, false, 'distant shelter light stayed active');
});
