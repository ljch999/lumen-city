import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createAtmosphere } from '../src/city/atmosphere.js';
import { createCityWeather } from '../src/city/weather.js';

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

test('rain is sheltered by roofs, follows a distant camera, and clears when switched off', () => {
  const scene = new THREE.Scene(), weather = createCityWeather(scene, () => []);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(10, 0.2, 10), new THREE.MeshBasicMaterial());
  roof.position.y = 5;
  roof.castShadow = true;
  scene.add(roof);
  scene.updateMatrixWorld(true);
  const rain = scene.getObjectByName('city rainfall'), camera = new THREE.Vector3(20, 1.7, 0);
  weather.toggle();
  for (let i = 0; i < 40; i += 1) weather.update(0.1, camera);
  assert.ok(rain.visible && rain.material.opacity > 0.3, 'rain did not appear outdoors');
  assert.equal(weather.underRoof, false);
  camera.set(0, 1.7, 0);
  for (let i = 0; i < 20; i += 1) weather.update(0.1, camera);
  assert.equal(rain.visible, false, 'rain remained inside an opaque roof');
  assert.equal(weather.underRoof, true);
  roof.castShadow = false;
  roof.material.transparent = true;
  roof.material.opacity = 0.3;
  for (let i = 0; i < 10; i += 1) weather.update(0.1, camera);
  assert.equal(rain.visible, false, 'rain passed through a glass roof');
  roof.visible = false;
  camera.set(400, 120, -300);
  for (let i = 0; i < 20; i += 1) weather.update(0.1, camera);
  assert.ok(rain.visible && rain.material.opacity > 0.3, 'rain did not return after moving outside');
  assert.equal(weather.underRoof, false);
  const positions = rain.geometry.getAttribute('position');
  for (let i = 0; i < positions.count; i += 1) {
    assert.ok(Math.abs(positions.getX(i) - camera.x) < 28 && Math.abs(positions.getZ(i) - camera.z) < 28);
    assert.ok(positions.getY(i) > camera.y - 5.1 && positions.getY(i) < camera.y + 21);
  }
  weather.toggle();
  for (let i = 0; i < 100; i += 1) weather.update(0.1, camera);
  assert.equal(weather.raining, false);
  assert.equal(rain.visible, false);
  assert.equal(weather.strength, 0);
});

test('rain dims daytime light without disabling the city night cycle', () => {
  const scene = new THREE.Scene(), atmosphere = createAtmosphere(scene);
  while (atmosphere.hours !== 12) atmosphere.advance();
  atmosphere.update(0, 0);
  const sun = scene.children.find((object) => object.isDirectionalLight && object.castShadow);
  const clearSun = sun.intensity;
  atmosphere.update(0, 1);
  assert.ok(sun.intensity < clearSun * 0.5, 'overcast weather did not dim sunlight');
  atmosphere.advance(); atmosphere.advance();
  atmosphere.update(0, 1);
  assert.ok(atmosphere.night > 0.99, 'rain disabled night lighting');
  atmosphere.update(0, 0);
  assert.ok(atmosphere.night > 0.99);
});

test('rain stays outside the real hotel and glass-roofed arcade while remaining visible through openings', async () => {
  const { loadTreeModels } = await import('../src/city/realistic-trees.js');
  const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
  const { createCity } = await import('../src/city/world.js');
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera();
  const rain = scene.getObjectByName('city rainfall');
  city.toggleWeather();
  const checkInterior = (record) => {
    const vertices = rain.geometry.getAttribute('position');
    let blocked = 0, outside = 0;
    for (let i = 0; i < vertices.count; i += 2) {
      const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
      const length = Math.hypot(vertices.getX(i + 1) - x, vertices.getY(i + 1) - y, vertices.getZ(i + 1) - z);
      if (Math.abs(x - record.x) < 8 && Math.abs(z - record.z) < 8 && y < 5.8) {
        blocked += 1;
        assert.ok(length < 1e-5, 'rain is visible inside the building');
      } else if (length > 0.1) outside += 1;
    }
    assert.ok(rain.visible && blocked > 0 && outside > 0, 'rain did not remain visible outside the shelter');
  };
  const visit = (x, z) => {
    camera.position.set(x, 1.7, z);
    for (let i = 0; i < 25; i += 1) {
      city.update(i * 0.1, 0.1, camera.position, camera.position, camera);
      scene.updateMatrixWorld(true);
    }
  };
  visit(202.5, -185);
  assert.ok(rain.visible, 'rain was missing outside the hotel');
  visit(202.5, -202.5);
  checkInterior(city.buildings.find((building) => building.type === 'cityHotel'));
  assert.ok(city.underRainRoof && city.rainStrength > 0.9);
  visit(157.5, -202.5);
  checkInterior(city.buildings.find((building) => building.type === 'shoppingArcade'));
  visit(157.5, -185);
  assert.ok(rain.visible, 'rain did not return after leaving the arcade');
  assert.equal(city.underRainRoof, false);
});
