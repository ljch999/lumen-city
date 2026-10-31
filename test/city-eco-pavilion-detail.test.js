import { preloadTestAvatar } from './character-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createEcoPavilion, ecoPavilionGround } from '../src/city/eco-pavilion.js';
import { createCameraRig } from '../src/city/camera.js';
import { createCityWeather } from '../src/city/weather.js';
import { isWalkable } from '../src/city/navigation.js';

await preloadTestAvatar();

globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {}, fillText() {} }) }) };

test('both entrance signs are in front of the door posts', () => {
  const pavilion = createEcoPavilion();
  pavilion.group.updateMatrixWorld(true);
  for (const side of [-1, 1]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(2.4, 5.52, side * 14), new THREE.Vector3(0, 0, -side));
    const first = ray.intersectObject(pavilion.group, true)[0];
    assert.equal(first.object.name, 'eco pavilion sign', 'a door post obscures the entrance sign');
  }
});

test('a flying camera can see over the exhibit while it still blocks a low view', () => {
  const pavilion = createEcoPavilion(), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const rig = createCameraRig(scene, camera, () => pavilion.colliders, 100, () => 0);
  const state = { view: 'third', mode: 'fly', yaw: Math.PI / 2, pitch: -0.15, bodyYaw: 0, followDistance: 6.5 };
  pavilion.group.updateMatrixWorld(true);
  rig.update(new THREE.Vector3(2, 4, 5.2), state, false, 0);
  assert.ok(camera.position.x > 8, 'a low exhibit blocked a camera above it');

  const target = new THREE.Vector3(2, 1.3, 5.2);
  const direct = new THREE.Vector3(Math.cos(0.15), Math.sin(0.15), 0);
  const ray = new THREE.Raycaster(target, direct, 0.001, 6.5);
  assert.ok(ray.intersectObject(pavilion.group, true).length > 0, 'the original low view did not reach the exhibit');
  state.mode = 'walk';
  rig.reset();
  rig.update(new THREE.Vector3(2, 1.7, 5.2), state, false, 0);
  const path = camera.position.clone().sub(target);
  ray.set(target, path.clone().normalize());
  ray.far = path.length() - 0.001;
  assert.equal(ray.intersectObject(pavilion.group, true).length, 0, 'the camera view crosses exhibit geometry');
  const steps = Math.ceil(path.length() / 0.01);
  for (let i = 0; i <= steps; i += 1) {
    const point = target.clone().addScaledVector(path, i / steps);
    const blockers = pavilion.colliders.filter((box) => point.y <= box.cameraMaxY);
    assert.ok(isWalkable(point.x, point.z, blockers, 100), 'the camera path crosses an exhibit collider');
  }
});

test('rain remains under the sloped glass roof but is visible above the eaves', () => {
  const pavilion = createEcoPavilion();
  const roofs = pavilion.shelters.map((part) => ({ minX: part.x - part.w / 2, maxX: part.x + part.w / 2,
    minZ: part.z - part.d / 2, maxZ: part.z + part.d / 2, flightMaxY: part.y + part.h / 2 }));
  const scene = new THREE.Scene(), weather = createCityWeather(scene, () => roofs);
  weather.toggle();
  weather.update(0.4, new THREE.Vector3(10, 9, 0));
  const positions = scene.getObjectByName('city rainfall').geometry.attributes.position.array;
  let inside = 0, above = 0;
  for (let i = 0; i < positions.length; i += 6) {
    const x = positions[i], y = positions[i + 1], z = positions[i + 2];
    if (Math.abs(x) >= 10.8 || Math.abs(z) >= 10.8) continue;
    const roof = 11.65 - 5 * Math.abs(x) / 10.8;
    const visible = Math.hypot(positions[i + 3] - x, positions[i + 4] - y, positions[i + 5] - z) > 0.1;
    if (y < roof - 0.1) { inside += 1; assert.equal(visible, false, 'rain passed through the roof'); }
    if (y > roof + 0.4 && y < 11.5) { above += 1; assert.equal(visible, true, 'rain disappeared above the roof'); }
  }
  assert.ok(inside > 0 && above > 0, 'the rain sample missed the pavilion');
});

test('the walkway and interior floor support the player at their visible surfaces', () => {
  const pavilion = createEcoPavilion();
  pavilion.group.updateMatrixWorld(true);
  for (const [x, z] of [[0.5, 0.5], [11.5, 0.5]]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, 0.4, z), new THREE.Vector3(0, -1, 0));
    const surface = ray.intersectObject(pavilion.group, true)[0].point.y;
    assert.ok(Math.abs(ecoPavilionGround(x, z) - surface) < 0.001, 'feet sink into the visible floor');
  }
  let last = 0;
  for (let z = 12.6; z >= 10.6; z -= 0.01) {
    const height = ecoPavilionGround(0, z) ?? 0;
    assert.ok(Math.abs(height - last) <= 0.056, 'the entrance has an unnatural height jump');
    last = height;
  }
});
