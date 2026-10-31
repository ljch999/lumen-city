import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { addArterial } from '../src/city/arterial.js';
import { createStreetLamp } from '../src/city/street.js';
import { createStreetLighting } from '../src/city/street-lighting.js';
import { setNarrowPropCameraFocus } from '../src/city/tree-camera-occlusion.js';

test('street lighting follows the actual height of an arterial lamp and turns off by day', () => {
  const scene = new THREE.Scene(), obstacles = [];
  addArterial(scene, obstacles, () => {}, new THREE.MeshStandardMaterial());
  const pole = obstacles[0], x = (pole.minX + pole.maxX) / 2, z = (pole.minZ + pole.maxZ) / 2;
  const lamp = scene.children.flatMap((child) => child.isGroup ? child.children : [])
    .find((child) => Math.abs(child.position.x - x) < 1e-6 && Math.abs(child.position.z - z) < 1e-6);
  assert.ok(lamp, 'the arterial streetlight is missing');
  const lens = lamp.children.find((part) => {
    part.geometry.computeBoundingBox();
    const bounds = part.geometry.boundingBox;
    return bounds.min.y > 5.95 && bounds.max.y < 6.04 && bounds.min.x > 0.9;
  });
  assert.ok(lens, 'the streetlight lens is missing');
  scene.updateMatrixWorld(true);
  const lensCenter = new THREE.Box3().setFromObject(lens).getCenter(new THREE.Vector3());
  const update = createStreetLighting(scene, obstacles);
  update({ x, z }, 1);
  const light = scene.children.find((object) => object.isPointLight && object.intensity > 0);
  assert.ok(light, 'the nearby raised lamp did not illuminate');
  assert.ok(Math.abs(light.position.y - lensCenter.y) < 0.05, `the light is not at the raised lamp head: ${light.position.y}`);
  assert.ok(lens.material.emissiveIntensity > 0, 'the lamp head did not illuminate at night');
  update({ x, z }, 0);
  assert.equal(light.visible, false, 'the street light stayed on during the day');
  assert.equal(lens.material.emissiveIntensity, 0, 'the lamp head kept emitting light during the day');
});

test('the lit lens still fades when it obstructs the walking camera', () => {
  const lamp = createStreetLamp();
  const lens = lamp.children.find((part) => {
    part.geometry.computeBoundingBox();
    const bounds = part.geometry.boundingBox;
    return bounds.min.y > 5.95 && bounds.max.y < 6.04 && bounds.min.x > 0.9;
  });
  assert.ok(lens, 'the streetlight lens is missing');
  const source = lens.material.isMeshBasicMaterial ? THREE.ShaderLib.basic : THREE.ShaderLib.standard;
  const shader = { uniforms: {}, vertexShader: source.vertexShader, fragmentShader: source.fragmentShader };
  lens.material.onBeforeCompile(shader, { getContext: () => ({ SAMPLES: 1, getParameter: () => 4 }) });
  setNarrowPropCameraFocus(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 6), 1);
  assert.equal(shader.uniforms.cityTreeCameraEnabled.value, 1, 'the lamp lens did not receive the walking-camera fade');
  setNarrowPropCameraFocus(null);
  assert.equal(shader.uniforms.cityTreeCameraEnabled.value, 0, 'the lens kept fading after the camera stopped tracking');
});
