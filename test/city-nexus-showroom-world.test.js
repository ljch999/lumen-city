import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createNexusShowroom } from '../src/city/nexus-showroom.js';
import { createControls } from '../src/city/controls.js';
import { isWalkable } from '../src/city/navigation.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop,
  set: (target, key, value) => (target[key] = value, true),
});
class Surface extends EventTarget {
  style = {};
  hidden = false;
  querySelector() { return { textContent: '' }; }
  setPointerCapture() {}
  requestPointerLock() {}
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
const [{ loadTreeModels }, { loadUrbanLandmarks }, { createCity }] = await Promise.all([
  import('../src/city/realistic-trees.js'), import('../src/city/urban-landmarks.js'), import('../src/city/world.js'),
]);
await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);

function setup() {
  const scene = new THREE.Scene(), city = createCity(scene), model = createNexusShowroom();
  const sites = city.buildings.filter((record) => record.type === 'nexusShowroom');
  assert.equal(sites.length, 1, 'the city needs one distinct showroom');
  const site = sites[0];
  assert.ok(site.x === 67.5 && site.z === -157.5 && site.rotation === 0, 'the showroom is missing or does not face its street');
  return { scene, city, model, site };
}

test('the showroom connects to the real sidewalk and does not block transit stops', () => {
  const { city, model, site } = setup();
  for (const route of model.routes) for (let i = 1; i < route.points.length; i += 1) {
    const a = route.points[i - 1], b = route.points[i], steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
    for (let step = 0; step <= steps; step += 1) {
      const x = site.x + THREE.MathUtils.lerp(a.x, b.x, step / steps), z = site.z + THREE.MathUtils.lerp(a.z, b.z, step / steps);
      const fixed = city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle');
      assert.ok(isWalkable(x, z, fixed, city.limit), `showroom route blocked at ${x.toFixed(2)}, ${z.toFixed(2)}`);
      assert.notEqual(city.groundHeight(x, z), null);
    }
  }
  const passage = site.entrancePassages[0];
  assert.ok(city.obstacles.filter((box) => box.kind === 'transit-stop').every((box) =>
    box.maxX <= passage.minX || box.minX >= passage.maxX || box.maxZ <= passage.minZ || box.minZ >= passage.maxZ),
  'a transit shelter blocks the showroom entrance');
  assert.equal(city.walkSurface(site.x, site.z, 20), null);
  assert.equal(city.walkSurface(site.x, site.z + 10.25, 8), null);
  assert.equal(city.walkSurface(site.x, site.z, 0), 0);
});

test('real visitors reach both showroom displays, pause, and return outside', () => {
  const { city, model, site } = setup();
  const player = new THREE.Vector3(site.x + 14, 1.7, site.z + 7);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000); camera.position.copy(player);
  const reached = new Map(), dwell = new Map(), departed = new Set();
  for (let tick = 0; tick < 10000 && departed.size < model.routes.length; tick += 1) {
    city.update(tick * 0.1, 0.1, player, camera.position, camera);
    for (const person of city.pedestrianObstacles) {
      const x = (person.minX + person.maxX) / 2 - site.x, z = (person.minZ + person.maxZ) / 2 - site.z;
      for (const [index, route] of model.routes.entries()) {
        const end = route.points.at(-1);
        if (Math.hypot(x - end.x, z - end.z) < 0.08) {
          reached.set(index, person); dwell.set(index, (dwell.get(index) || 0) + 1);
        }
        if (reached.get(index) === person && z > 11.8) departed.add(index);
      }
    }
  }
  assert.equal(reached.size, model.routes.length, 'a display did not receive a visitor');
  assert.ok([...dwell.values()].every((ticks) => ticks >= 20), 'a visitor did not pause');
  assert.equal(departed.size, model.routes.length, 'a visitor could not return outside');
});

test('the real E key and interaction action both change the city model', () => {
  const { scene, city, site } = setup();
  const camera = new THREE.PerspectiveCamera(), start = new Surface(), canvas = new Surface();
  camera.position.set(site.x, 1.7, site.z + 14);
  const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  controls.position.set(site.x, 1.7, site.z + 2.5);
  assert.ok(isWalkable(controls.position.x, controls.position.z, city.nearbyObstacles(controls.position.x, controls.position.z), city.limit));
  const key = (type) => { const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: 'KeyE' }); window.dispatchEvent(event); };
  key('keydown'); key('keyup');
  assert.ok(city.showroom.group.getObjectByName('nexus energy model').visible);
  assert.match(controls.state.driveNotice, /清洁能源/);
  assert.equal(controls.toggleDrive(), true);
  assert.ok(city.showroom.group.getObjectByName('nexus garden model').visible);
  assert.match(controls.state.driveNotice, /绿色城市/);
  controls.position.set(site.x + 15, 1.7, site.z + 15);
  assert.equal(city.showroom.interact(controls.position), null);
});

test('the city model follows its building detail as nearby chunks load and unload', () => {
  const { scene, city, site } = setup();
  const player = new THREE.Vector3(site.x + 140, 1.7, site.z);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  camera.position.copy(player);
  city.update(0, 0.05, player, camera.position, camera);
  assert.equal(city.showroom.group.visible, false, 'a floating model remained while the building was distant');
  camera.position.set(site.x, 5, site.z + 10);
  city.update(0.05, 0.05, player, camera.position, camera);
  assert.equal(city.showroom.group.visible, true, 'the model was missing when the camera loaded the building');
  camera.position.copy(player);
  city.update(0.1, 0.05, player, camera.position, camera);
  assert.equal(city.showroom.group.visible, false, 'the model remained after the building detail unloaded');
});

test('the actual showroom roof and canopy shelter rain while the street stays exposed', () => {
  const { scene, city, site } = setup();
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), player = new THREE.Vector3(0, 1.7, 0);
  camera.position.set(site.x, 2.5, site.z + 7);
  city.toggleWeather();
  const samples = [0, 0, 0];
  for (let tick = 0; tick < 200; tick += 1) {
    city.update(tick * 0.05, 0.05, player, camera.position, camera, player);
    const rain = scene.getObjectByName('city rainfall');
    if (!rain.visible) continue;
    const positions = rain.geometry.attributes.position.array;
    for (let i = 0; i < positions.length; i += 6) {
      const x = positions[i] - site.x, y = positions[i + 1], z = positions[i + 2] - site.z;
      if (y < 0.3 || y > 4.2 || Math.abs(x) > 5.5) continue;
      const area = z > -9 && z < 9 ? 0 : z > 9.4 && z < 11.2 ? 1 : z > 12 && z < 14 ? 2 : -1;
      if (area < 0) continue;
      samples[area] += 1;
      const length = positions[i + 4] - y;
      assert.ok(area === 2 ? length > 0.7 : Math.abs(length) < 0.001, `incorrect rain at ${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}`);
    }
  }
  assert.ok(samples.every((count) => count > 0), `rain did not sample all areas: ${samples}`);
});

test('flight and map travel cannot place the player beneath the showroom roof', () => {
  const { scene, city, model, site } = setup();
  model.group.position.set(site.x, 0, site.z); model.group.updateMatrixWorld(true);
  const camera = new THREE.PerspectiveCamera(), start = new Surface(), canvas = new Surface();
  camera.position.set(site.x, 1.7, site.z + 14);
  const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  for (const [localZ, altitude] of [[0, 25], [10.25, 7]]) {
    assert.equal(controls.toggleFlight(), true);
    controls.position.set(site.x, altitude + 1.7, site.z + localZ);
    if (controls.toggleFlight()) {
      const feet = controls.position.y - 1.7;
      const hit = new THREE.Raycaster(new THREE.Vector3(controls.position.x, altitude, controls.position.z), new THREE.Vector3(0, -1, 0)).intersectObject(model.group, true)[0];
      assert.ok(!hit || feet >= hit.point.y - 0.03, 'the player landed beneath the showroom roof');
    } else assert.equal(controls.state.mode, 'fly');
    if (controls.state.mode === 'fly') {
      controls.position.set(site.x, 1.7, site.z + 16);
      assert.equal(controls.toggleFlight(), true);
    }
  }
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(site.x + 30, 7, site.z);
  assert.equal(controls.travelTo(site.x + 4, site.z - 6), true);
  assert.ok(Math.abs(controls.position.x - site.x - 4) > 0.1 || Math.abs(controls.position.z - site.z + 6) > 0.1,
    'flight map travel entered the solid upper structure');
});
