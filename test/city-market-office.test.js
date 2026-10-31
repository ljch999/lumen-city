import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MARKET } from '../src/city/districts.js';
import { createControls } from '../src/city/controls.js';
import { cityPlaces } from '../src/city/city-places.js';
import { createRoadRouter } from '../src/city/road-routing.js';
import { isWalkable } from '../src/city/navigation.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (value) => ({ width: value.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop,
  set: (target, key, value) => (target[key] = value, true),
});
class Surface extends EventTarget {
  style = {};
  hidden = false;
  querySelector() { return { textContent: '' }; }
  setPointerCapture() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
}
globalThis.document = { baseURI: new URL('../', import.meta.url).href, pointerLockElement: null, createElement: () => ({ getContext: () => context }) };
globalThis.window = new Surface(); window.innerHeight = 800;
globalThis.matchMedia = () => ({ matches: false });
THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
GLTFLoader.prototype.loadAsync = async function (url) {
  const bytes = fs.readFileSync(fileURLToPath(url).replace('/city-assets/', '/public/city-assets/'));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
};
const [{ loadTreeModels }, { loadUrbanLandmarks }, { createCity }, { createMarketDistrict }] = await Promise.all([
  import('../src/city/realistic-trees.js'), import('../src/city/urban-landmarks.js'),
  import('../src/city/world.js'), import('../src/city/market-district.js'),
]);
await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
const cx = (MARKET.minX + MARKET.maxX) / 2, cz = (MARKET.minZ + MARKET.maxZ) / 2;

function key(type, code) {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function fixture() {
  globalThis.window = new Surface(); window.innerHeight = 800;
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(), start = new Surface(), canvas = new Surface();
  canvas.requestPointerLock = noop; camera.position.set(cx + 41, 1.7, cz - 24);
  const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  return { scene, city, camera, controls };
}

test('the market studio has a real open entrance, a solid interior, and a walkable visitor route', () => {
  const { scene, city, controls } = fixture(), market = createMarketDistrict();
  const fixed = (x, z) => city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle');
  for (const route of market.officeRoutes) for (let index = 1; index < route.points.length; index += 1) {
    const a = route.points[index - 1], b = route.points[index], count = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
    for (let i = 0; i <= count; i += 1) {
      const x = cx + THREE.MathUtils.lerp(a.x, b.x, i / count), z = cz + THREE.MathUtils.lerp(a.z, b.z, i / count);
      assert.ok(isWalkable(x, z, fixed(x, z), city.limit), `studio visitor route blocked at ${x},${z}`);
    }
  }
  assert.ok(isWalkable(cx + 41, cz - 27, fixed(cx + 41, cz - 27), city.limit));
  for (const x of [33, 49]) assert.equal(isWalkable(cx + x, cz - 27, fixed(cx + x, cz - 27), city.limit), false, 'front glass has no collision');
  for (const [x, z] of [[33.5, -38], [32, -44], [50, -44], [49.5, -50]]) {
    assert.equal(isWalkable(cx + x, cz + z, fixed(cx + x, cz + z), city.limit), false, 'workspace furniture has no collision');
  }
  const place = cityPlaces(city).find(([name]) => name === '云廊里·NOVA LAB 工作室入口');
  assert.deepEqual(place.slice(1, 3), [cx + 41, cz - 24]);
  const route = createRoadRouter(city).route({ x: cx, z: cz }, { x: place[1], z: place[2] }, 'walk');
  assert.ok(route.ok && route.end.distance < 0.05, 'walking navigation does not reach the studio entrance');
  scene.updateMatrixWorld(true);
  const hit = new THREE.Raycaster(new THREE.Vector3(cx + 41, 1.7, cz - 23), new THREE.Vector3(0, 0, -1)).intersectObject(scene.getObjectByName('Lumen Market neighborhood'), true)[0];
  assert.ok(hit && hit.distance > 10, `the doorway is visually obstructed: ${hit?.object.name}`);
  controls.state.yaw = 0;
  key('keydown', 'KeyW');
  for (let i = 0; i < 140; i += 1) controls.update(0.02);
  key('keyup', 'KeyW');
  assert.ok(controls.position.z < cz - 34, `player could not enter the studio: ${controls.position.z - cz}`);
  key('keydown', 'KeyS');
  for (let i = 0; i < 180; i += 1) controls.update(0.02);
  key('keyup', 'KeyS');
  assert.ok(controls.position.z > cz - 25, 'player could not exit the studio');
});

test('the studio blocks upper floors, shelters its interior, and limits indoor overview', () => {
  const { scene, city, camera, controls } = fixture();
  assert.equal(city.isLayeredArea(cx + 41, cz - 35), true);
  assert.equal(city.walkSurface(cx + 41, cz - 35, 0), 0);
  assert.equal(city.walkSurface(cx + 41, cz - 35, 10), null);
  assert.equal(controls.travelTo(cx + 41, cz - 35), true);
  controls.state.yaw = 0;
  assert.equal(controls.toggleFlightOverview(), true);
  for (let i = 0; i < 40; i += 1) controls.update(0.05);
  assert.ok(camera.position.y < 5.85, `camera passed through the studio ceiling: ${camera.position.y}`);
  const light = scene.getObjectByName('nova studio interior light');
  const inside = new THREE.Vector3(cx + 41, 1.7, cz - 35);
  camera.position.copy(inside); city.toggleWeather();
  for (let i = 0; i < 8; i += 1) city.update(i * 0.1, 0.1, inside, camera.position, camera);
  assert.equal(city.underRainRoof, true, 'rain enters the workspace');
  assert.ok(light.visible && light.intensity > 0, 'the workspace is not lit');
  camera.position.set(cx + 41, 1.7, cz - 19);
  city.update(1, 0.5, camera.position, camera.position, camera);
  assert.equal(city.underRainRoof, false, 'the canopy shelters an open plaza');
  camera.position.set(cx + 41, 32, cz - 40);
  city.update(2, 0.5, camera.position, camera.position, camera);
  assert.equal(city.underRainRoof, false, 'the roof shelters above the building');
  assert.equal(controls.toggleFlightOverview(), true);
  assert.equal(controls.toggleFlight(), true);
  controls.position.y = 10;
  assert.equal(controls.travelTo(cx + 41, cz - 40), true);
  assert.ok(Math.abs(controls.position.x - (cx + 41)) > 13.5 || Math.abs(controls.position.z - (cz - 40.5)) > 13,
    'flight map travel placed the player inside the solid upper office');
});

test('a studio visitor enters, pauses near reception, and returns to the plaza', () => {
  const { city, camera } = fixture(), player = new THREE.Vector3(cx + 46, 1.7, cz - 25);
  camera.position.copy(player); camera.lookAt(cx + 41, 1.7, cz - 35);
  let visitor, paused = 0, departed = false;
  for (let tick = 0; tick < 4500 && !departed; tick += 1) {
    city.update(tick * 0.1, 0.1, player, camera.position, camera);
    for (const box of city.pedestrianObstacles) {
      const x = (box.minX + box.maxX) / 2, z = (box.minZ + box.maxZ) / 2;
      if (!visitor && Math.hypot(x - (cx + 33.5), z - (cz - 35.9)) < 0.03) visitor = box;
      if (box !== visitor) continue;
      if (Math.hypot(x - (cx + 33.5), z - (cz - 35.9)) < 0.03) paused += 1;
      if (paused >= 20 && z > cz - 27) departed = true;
      assert.ok(Math.hypot(x - player.x, z - player.z) >= 0.59, 'visitor crossed the player');
      for (const obstacle of city.nearbyObstacles(x, z).filter((item) => item.kind !== 'vehicle')) {
        const nearestX = Math.max(obstacle.minX, Math.min(x, obstacle.maxX));
        const nearestZ = Math.max(obstacle.minZ, Math.min(z, obstacle.maxZ));
        assert.ok(Math.hypot(x - nearestX, z - nearestZ) >= 0.25 - 1e-6, 'visitor crossed a studio obstacle');
      }
    }
  }
  assert.ok(visitor && paused >= 20 && departed, `visitor did not complete the reception visit: ${paused}`);
});
