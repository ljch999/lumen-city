import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createCameraRig } from '../src/city/camera.js';
import { createRealisticTree, loadTreeModels } from '../src/city/realistic-trees.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
globalThis.document = { baseURI: new URL('../', import.meta.url).href };
THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
GLTFLoader.prototype.loadAsync = async function (url) {
  const bytes = fs.readFileSync(fileURLToPath(url).replace('/city-assets/', '/public/city-assets/'));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
};
await loadTreeModels();

test('real trees restore their appearance outside the player-following view', () => {
  const shaders = [];
  for (const kind of ['broadleaf', 'palm']) {
    const tree = createRealisticTree(kind);
    let material;
    tree.traverse((part) => { if (part.isMesh && part.userData.spatialBatch) material = part.material; });
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    const gl = { SAMPLES: 1, getParameter: () => 4 };
    material.onBeforeCompile(shader, { getContext: () => gl });
    assert.ok(shader.uniforms.cityTreeCameraEnabled && shader.uniforms.cityTreeFocus, `${kind} tree did not connect to the active camera`);
    shaders.push(shader);
  }

  const camera = new THREE.PerspectiveCamera();
  const vehicle = { group: new THREE.Group(), steeringAngle: 0 };
  const rig = createCameraRig(new THREE.Scene(), camera, () => [], 100, () => 0, vehicle);
  const position = new THREE.Vector3(2, 1.7, 4);
  const state = { view: 'third', mode: 'walk', yaw: 0, pitch: -0.15, bodyYaw: 0, followDistance: 6.5, observing: false };
  const update = () => rig.update(position, state, false, 0.05);
  const check = (active) => {
    for (const shader of shaders) assert.equal(shader.uniforms.cityTreeCameraEnabled.value, active);
  };

  update();
  check(1);
  assert.ok(shaders[0].uniforms.cityTreeFocus.value.distanceTo(new THREE.Vector3(2, 0.9, 4)) < 1e-6, 'the fade did not follow the player');
  position.set(5, 1.7, -3);
  update();
  assert.ok(shaders[0].uniforms.cityTreeFocus.value.distanceTo(new THREE.Vector3(5, 0.9, -3)) < 1e-6, 'the fade remained at the old player position');
  state.view = 'first'; update(); check(0);
  state.view = 'third'; state.observing = true; update(); check(0);
  state.observing = false; update(); check(1);
  state.mode = 'fly'; position.y = 12; update(); check(1);
  state.mode = 'bike'; position.y = 1.7;
  Object.assign(state, { bicyclePitch: 0, bicycleRoll: 0, bicycleLean: 0, bicyclePhase: 0 });
  update(); check(1);
  assert.ok(shaders[0].uniforms.cityTreeFocus.value.distanceTo(new THREE.Vector3(5, 1.3, -3)) < 1e-6, 'the bicycle fade did not follow the rider');
  assert.ok(shaders[0].uniforms.cityTreeFocusRadius.value > 1.5, 'the bicycle fade is too small for the rider and bicycle');
  state.mode = 'drive'; vehicle.group.position.set(5, 0, -3); position.y = 1.25;
  update(); check(1);
  assert.ok(shaders[0].uniforms.cityTreeFocus.value.distanceTo(new THREE.Vector3(5, 1.05, -3)) < 1e-6, 'the driving fade did not follow the car');
  assert.ok(shaders[0].uniforms.cityTreeFocusRadius.value > 2.7, 'the driving fade is too small for the car');
  state.view = 'first'; update(); check(0);
  state.view = 'third'; state.observing = true; update(); check(0);
  state.observing = false;
  for (const mode of ['bus', 'train', 'lift']) { state.mode = mode; update(); check(0); }
});
