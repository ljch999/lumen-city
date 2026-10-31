import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createPointLightStabilizer } from '../src/city/point-light-stability.js';

test('visible real lights remain intact while common light counts stay stable', () => {
  const original = THREE.ShaderChunk.lights_fragment_begin;
  try {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
    const update = createPointLightStabilizer(scene, camera);
    const real = Array.from({ length: 33 }, (_, index) => {
      const light = new THREE.PointLight(0xffddb0, index + 1, 18);
      light.position.set(index, 3, 0);
      scene.add(light);
      return light;
    });
    const visibleLights = () => {
      const result = [];
      scene.traverseVisible((object) => { if (object.isPointLight && object.layers.test(camera.layers)) result.push(object); });
      return result;
    };
    function setRealCount(count) {
      real.forEach((light, index) => { light.visible = index < count; });
      update();
      const active = visibleLights();
      for (let index = 0; index < count; index += 1) {
        assert.ok(active.includes(real[index]), 'a real light disappeared');
        assert.equal(real[index].intensity, index + 1);
        assert.equal(real[index].position.x, index);
      }
      return active.length;
    }
    const firstBucket = setRealCount(0);
    for (const count of [1, 15, 24]) assert.equal(setRealCount(count), firstBucket);
    const secondBucket = setRealCount(25);
    assert.ok(secondBucket > firstBucket);
    for (const count of [26, 32]) assert.equal(setRealCount(count), secondBucket);
    assert.ok(setRealCount(33) >= 33, 'real lights above the budget were dropped');
    assert.equal(setRealCount(0), firstBucket);

    const hidden = new THREE.Group();
    hidden.visible = false;
    hidden.add(new THREE.PointLight(0xffffff, 1, 18));
    scene.add(hidden);
    update();
    assert.equal(visibleLights().length, firstBucket, 'a hidden parent changed the rendered light count');
    camera.layers.set(1);
    real.slice(0, 3).forEach((light) => { light.visible = true; light.layers.enable(1); });
    update();
    assert.equal(visibleLights().length, firstBucket, 'the padding did not follow the camera layer');
    assert.ok(real.slice(0, 3).every((light) => visibleLights().includes(light)));
  } finally {
    THREE.ShaderChunk.lights_fragment_begin = original;
  }
});
