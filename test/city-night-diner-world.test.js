import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createNightDiner } from '../src/city/night-diner.js';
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
  const scene = new THREE.Scene(), city = createCity(scene), model = createNightDiner();
  const sites = city.buildings.filter((record) => record.type === 'nightDiner');
  assert.equal(sites.length, 1, 'the city needs one distinct diner');
  const site = sites[0];
  assert.ok(site.x === -22.5 && site.z === -202.5 && site.rotation === 0, 'the diner is missing or does not face its street');
  return { scene, city, model, site };
}

test('the diner and its seating routes connect to the real sidewalk without blocking transit', () => {
  const { city, model, site } = setup();
  for (const route of model.routes) for (let i = 1; i < route.points.length; i += 1) {
    const a = route.points[i - 1], b = route.points[i];
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
    for (let step = 0; step <= steps; step += 1) {
      const x = site.x + THREE.MathUtils.lerp(a.x, b.x, step / steps), z = site.z + THREE.MathUtils.lerp(a.z, b.z, step / steps);
      const fixed = city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle');
      assert.ok(isWalkable(x, z, fixed, city.limit), `diner route blocked at ${x.toFixed(2)}, ${z.toFixed(2)}`);
      assert.notEqual(city.groundHeight(x, z), null);
    }
  }
  for (let z = site.z + 13.5; z <= -186; z += 0.1) {
    assert.ok(isWalkable(site.x, z, city.nearbyObstacles(site.x, z).filter((box) => box.kind !== 'vehicle'), city.limit), `street approach blocked at ${z.toFixed(2)}`);
  }
  const passage = site.entrancePassages[0];
  assert.ok(city.obstacles.filter((box) => box.kind === 'transit-stop').every((box) =>
    box.maxX <= passage.minX || box.minX >= passage.maxX || box.maxZ <= passage.minZ || box.minZ >= passage.maxZ),
  'a transit shelter blocks the diner entrance');
  assert.equal(city.walkSurface(site.x, site.z, 20), null);
  assert.equal(city.walkSurface(site.x, site.z + 10, 8), null);
  assert.equal(city.walkSurface(site.x, site.z, 0), 0);
});

test('real diners reach the counter and both booth seats, pause and return to the street', () => {
  const { scene, city, model, site } = setup();
  const player = new THREE.Vector3(site.x + 14, 1.7, site.z + 7);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000); camera.position.copy(player);
  const reached = new Map(), dwell = new Map(), departed = new Set(), seated = new Set();
  const hips = scene.getObjectByName('pedestrians hips'), nose = scene.getObjectByName('pedestrians nose'), matrix = new THREE.Matrix4();
  for (let tick = 0; tick < 9000 && departed.size < model.routes.length; tick += 1) {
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
    for (let i = 0; i < hips.count; i += 1) {
      if (hips.geometry.getAttribute('instanceFade').getX(i) < 0.9) continue;
      hips.getMatrixAt(i, matrix);
      const x = matrix.elements[12] - site.x, y = matrix.elements[13], z = matrix.elements[14] - site.z;
      if (y < 0.68 && Math.abs(z - 4.56) < 0.16 && Math.abs(Math.abs(x) - 6.8) < 0.12) {
        nose.getMatrixAt(i, matrix);
        assert.ok(matrix.elements[14] - site.z > z + 0.05, 'a seated diner faces away from the table');
        seated.add(x < 0 ? 0 : 1);
      }
    }
  }
  assert.equal(reached.size, model.routes.length, 'a diner destination did not receive a visitor');
  assert.ok([...dwell.values()].every((ticks) => ticks >= 20), 'a diner visitor did not pause');
  assert.equal(seated.size, 2, 'visitors did not sit on both booths');
  assert.equal(departed.size, model.routes.length, 'a diner visitor did not return to the street');
});

test('rain stays outside the diner and entrance canopy while the street remains exposed', () => {
  const { scene, city, site } = setup();
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000); camera.position.set(site.x, 2.5, site.z + 8);
  city.toggleWeather();
  const samples = [0, 0, 0];
  for (let tick = 0; tick < 200; tick += 1) {
    city.update(tick * 0.05, 0.05, camera.position, camera.position, camera);
    const rain = scene.getObjectByName('city rainfall');
    if (!rain.visible) continue;
    const positions = rain.geometry.attributes.position.array;
    for (let i = 0; i < positions.length; i += 6) {
      const x = positions[i] - site.x, y = positions[i + 1], z = positions[i + 2] - site.z;
      if (y < 0.3 || y > 3.7 || Math.abs(x) > 5.5) continue;
      const area = z > -9 && z < 8.5 ? 0 : z > 9.1 && z < 10.8 ? 1 : z > 11.6 && z < 13.6 ? 2 : -1;
      if (area < 0) continue;
      samples[area] += 1;
      const length = positions[i + 4] - y;
      assert.ok(area === 2 ? length > 0.7 : Math.abs(length) < 0.001, `incorrect rain at ${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}`);
    }
  }
  assert.ok(samples.every((count) => count > 0), `rain did not sample all areas: ${samples}`);
});

test('flight landing and map travel cannot place the player beneath the diner roof', () => {
  const { scene, city, model, site } = setup();
  model.group.position.set(site.x, 0, site.z); model.group.updateMatrixWorld(true);
  const camera = new THREE.PerspectiveCamera(), start = new Surface(), canvas = new Surface();
  camera.position.set(site.x, 1.7, site.z + 14);
  const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  for (const [localZ, altitude] of [[0, 25], [10, 7]]) {
    assert.equal(controls.toggleFlight(), true);
    controls.position.set(site.x, altitude + 1.7, site.z + localZ);
    if (controls.toggleFlight()) {
      const feet = controls.position.y - 1.7;
      const hit = new THREE.Raycaster(new THREE.Vector3(controls.position.x, altitude, controls.position.z), new THREE.Vector3(0, -1, 0)).intersectObject(model.group, true)[0];
      assert.ok(!hit || feet >= hit.point.y - 0.03, 'the player landed beneath the diner roof');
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

test('indoor overview widens the view without passing the ceiling and returns to overhead outside', () => {
  const { scene, city, site } = setup();
  const camera = new THREE.PerspectiveCamera(65, 16 / 9, 0.1, 3000), start = new Surface();
  camera.position.set(site.x, 1.7, site.z + 1.5);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  controls.state.pitch = -0.25;
  controls.state.followDistance = 8;
  controls.toggleFlightOverview();
  for (let frame = 0; frame < 30; frame += 1) controls.update(0.05);
  const target = controls.position.clone(); target.y -= 0.4;
  assert.ok(camera.position.distanceTo(target) > 7, 'the indoor overview stayed too close to show the room');
  assert.ok(camera.position.y < 4.66, 'the overview camera crossed the ceiling');
  const indoorDirection = camera.getWorldDirection(new THREE.Vector3());
  assert.ok(indoorDirection.y < -0.2 && indoorDirection.y > -0.95, 'the indoor view did not adapt to the roof');
  const beforeCamera = camera.clone(); beforeCamera.updateMatrixWorld(true);
  const before = controls.position.clone(), screen = before.clone().project(beforeCamera);
  const key = (type, code) => { const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event); };
  key('keydown', 'KeyW');
  for (let frame = 0; frame < 5; frame += 1) controls.update(0.05);
  key('keyup', 'KeyW');
  assert.ok(controls.position.clone().project(beforeCamera).y > screen.y, 'forward did not move upward on screen');
  controls.toggleFlightOverview();
  assert.equal(controls.state.pitch, -0.25, 'leaving overview lost the previous pitch');
  assert.equal(controls.state.followDistance, 8, 'leaving overview lost the previous distance');
  controls.toggleFlightOverview();
  for (let frame = 0; frame < 30; frame += 1) controls.update(0.05);
  const previousPitch = controls.state.pitch;
  key('keydown', 'KeyI'); controls.update(0.05); key('keyup', 'KeyI');
  assert.equal(controls.state.groundOverview, false, 'manual tilt did not leave overview');
  assert.ok(Math.abs(controls.state.pitch - previousPitch - 0.07) < 1e-6, 'manual tilt did not continue from the visible angle');
  controls.toggleFlightOverview();
  let previousCamera = camera.position.clone(), maxCameraStep = 0;
  key('keydown', 'KeyS');
  for (let frame = 0; frame < 80; frame += 1) {
    controls.update(0.05);
    maxCameraStep = Math.max(maxCameraStep, camera.position.distanceTo(previousCamera));
    previousCamera.copy(camera.position);
    if (controls.position.z < site.z + 9 && Math.abs(camera.position.x - site.x) < 10.45 &&
        camera.position.z > site.z - 9.4 && camera.position.z < site.z + 9.2) {
      assert.ok(camera.position.y < 4.66, 'the moving overview entered the diner roof');
    }
  }
  key('keyup', 'KeyS');
  assert.ok(maxCameraStep < 1.3, 'the view jumped while emerging from beneath the roof');
  assert.ok(controls.position.z > site.z + 13, 'the player could not walk outside');
  assert.ok(camera.getWorldDirection(new THREE.Vector3()).y < -0.995, 'the camera did not return to overhead outside');
  assert.ok(camera.position.distanceTo(controls.position) > 40, 'the outdoor view did not recover its wide distance');
});
