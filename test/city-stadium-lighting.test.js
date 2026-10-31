import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createStadiumLighting } from '../src/city/stadium-lighting.js';

function visibleInScene(object) {
  for (let current = object; current; current = current.parent) if (!current.visible) return false;
  return true;
}

test('the pitch lights follow night and fade out when the viewer moves away', () => {
  const group = new THREE.Group(), update = createStadiumLighting(group);
  const lights = group.children.filter((child) => child.isLight);
  assert.ok(lights.length > 0 && lights.length <= 2, 'the pitch has no lights or too many active lights');
  assert.ok(lights.every((light) => !light.castShadow), 'the pitch lights created expensive shadow maps');
  update({ x: 0, y: 2, z: 0 }, 0);
  assert.ok(lights.every((light) => !light.visible), 'the lights stayed on in daylight');
  update({ x: 0, y: 2, z: 0 }, 1);
  assert.ok(lights.every((light) => light.visible && light.intensity > 0), 'the pitch stayed dark at night');
  const full = lights[0].intensity;
  update({ x: 0, y: 2, z: 0 }, 0.5);
  assert.ok(lights[0].intensity > 0 && lights[0].intensity < full, 'the lights did not follow dusk');
  update({ x: 190, y: 2, z: 0 }, 1);
  assert.ok(lights[0].intensity > 0 && lights[0].intensity < full, 'the lights snapped off at the viewing boundary');
  update({ x: 400, y: 2, z: 0 }, 1);
  assert.ok(lights.every((light) => !light.visible), 'distant viewers still pay for pitch lights');
  update({ x: 0, y: 300, z: 0 }, 1);
  assert.ok(lights.every((light) => !light.visible), 'a distant overhead view kept the pitch lights active');
  update({ x: 0, y: 2, z: 0 }, 1);
  assert.ok(lights.every((light) => light.visible && light.intensity > 0), 'the pitch stayed dark after returning');
});

test('the real city lights the pitch for a nearby observer and disables it at a distance or by day', async () => {
  const noop = () => {};
  const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
    get: (target, key) => key in target ? target[key] : noop, set: (target, key, value) => (target[key] = value, true),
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
  const { loadTreeModels } = await import('../src/city/realistic-trees.js');
  const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
  const { createCity } = await import('../src/city/world.js');
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  const player = new THREE.Vector3(0, 1.7, 0), viewer = new THREE.Vector3(-315, 2, 382.5);
  const lights = [];
  scene.traverse((object) => { if (object.name === 'stadium pitch light') lights.push(object); });
  assert.ok(lights.length > 0 && lights.length <= 2, 'the stadium lights were not connected to the city');
  city.advanceTime();
  city.update(0, 0.05, player, viewer, camera, viewer);
  assert.ok(lights.every((light) => visibleInScene(light) && light.intensity > 0), 'the remote observer did not light the nearby pitch');
  viewer.set(0, 2, 0);
  city.update(0.05, 0.05, player, viewer, camera, viewer);
  assert.ok(lights.every((light) => !visibleInScene(light)), 'the lights stayed active after leaving the stadium');
  city.advanceTime(); city.advanceTime();
  viewer.set(-315, 2, 382.5);
  city.update(0.1, 0.05, player, viewer, camera, viewer);
  assert.ok(lights.every((light) => !visibleInScene(light)), 'the pitch lights stayed active in daylight');
});
