import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCameraRig } from '../src/city/camera.js';
import { createStreetLamp, createBench } from '../src/city/street.js';
import { createTrafficSignals } from '../src/city/traffic-signals.js';
import { isWalkable } from '../src/city/navigation.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {}, fillText() {} }) }) };

test('narrow street fixtures fade in the walking camera without changing other props or wall collisions', () => {
  const lamp = createStreetLamp(), bench = createBench(), shaders = [], materials = new Set();
  lamp.traverse((object) => { if (object.isMesh) materials.add(object.material); });
  bench.traverse((object) => { if (object.isMesh) assert.equal(materials.has(object.material), false, 'the lamp shares a fade material with a bench'); });
  const signalScene = new THREE.Scene(), signalObstacles = [];
  createTrafficSignals(signalScene, signalObstacles, []);
  const signalParts = signalScene.getObjectByName('city traffic signals').children.filter((part) => part.isInstancedMesh);
  assert.ok(signalParts.length >= 6, 'traffic signal bodies and bulbs were not created');
  for (const part of signalParts) materials.add(part.material);
  for (const material of materials) {
    const source = material.isMeshBasicMaterial ? THREE.ShaderLib.basic : THREE.ShaderLib.standard;
    const shader = { uniforms: {}, vertexShader: source.vertexShader, fragmentShader: source.fragmentShader };
    material.onBeforeCompile(shader, { getContext: () => ({ SAMPLES: 1, getParameter: () => 4 }) });
    assert.ok(shader.uniforms.cityTreeCameraEnabled, 'a lamp part does not follow the camera');
    shaders.push(shader);
  }
  const fixture = { minX: -0.28, maxX: 0.28, minZ: 2.72, maxZ: 3.28, kind: 'streetlight', cameraMaxY: 6.2 };
  const obstacles = [fixture], scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const vehicle = { group: new THREE.Group(), steeringAngle: 0 };
  const rig = createCameraRig(scene, camera, () => obstacles, 100, () => 0, vehicle);
  const position = new THREE.Vector3(0, 1.7, 0);
  const state = { view: 'third', mode: 'walk', yaw: 0, pitch: -0.15, bodyYaw: 0, followDistance: 6.5, observing: false };
  const update = () => rig.update(position, state, false, 0.05);
  const check = (enabled) => assert.ok(shaders.every((shader) => shader.uniforms.cityTreeCameraEnabled.value === enabled));
  for (const kind of ['streetlight', 'traffic-signal']) {
    fixture.kind = kind; rig.reset(); update(); check(1);
    assert.ok(camera.position.z > fixture.maxZ, `${kind} pulled the walking camera against the player`);
    assert.equal(scene.getObjectByName('city explorer').visible, true);
    assert.equal(isWalkable(0, 3, [fixture], 100), false, `the player can walk through ${kind}`);
  }

  const wall = { minX: -4, maxX: 4, minZ: 4.5, maxZ: 5, kind: 'building', cameraMaxY: 8 };
  obstacles.push(wall); rig.reset(); update();
  assert.ok(camera.position.z < wall.minZ - 0.34, 'fading a lamp let the camera pass through a wall');
  obstacles.pop();

  state.view = 'first'; update(); check(0);
  state.view = 'third'; state.observing = true; update(); check(0);
  state.observing = false; state.mode = 'fly'; position.y = 10; update(); check(0);
  state.mode = 'bike'; position.y = 1.7;
  Object.assign(state, { bicyclePitch: 0, bicycleRoll: 0, bicycleLean: 0, bicyclePhase: 0 });
  rig.reset(); update(); check(0);
  assert.ok(camera.position.z < fixture.minZ, 'cycling camera no longer avoids a fixture');
  state.mode = 'drive'; position.y = 1.25; vehicle.group.position.set(0, 0, 0);
  rig.reset(); update(); check(0);
  assert.ok(camera.position.z < fixture.minZ, 'driving camera no longer avoids a fixture');
});
