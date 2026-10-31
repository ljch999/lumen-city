import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createLibraryLandmark } from '../src/city/library-landmark.js';
import { createControls } from '../src/city/controls.js';
import { createCameraRig } from '../src/city/camera.js';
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

test('the real library entrance, visitor paths and roofs match the rotated building', () => {
  const scene = new THREE.Scene(), city = createCity(scene), library = createLibraryLandmark();
  const site = city.buildings.find((record) => record.type === 'library');
  assert.ok(site && site.rotation === Math.PI, 'the library is missing or no longer faces the street');
  for (const route of library.routes) for (let index = 1; index < route.points.length; index += 1) {
    const a = route.points[index - 1], b = route.points[index];
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
    for (let step = 0; step <= steps; step += 1) {
      const x = site.x - THREE.MathUtils.lerp(a.x, b.x, step / steps), z = site.z - THREE.MathUtils.lerp(a.z, b.z, step / steps);
      const fixed = city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle');
      assert.ok(isWalkable(x, z, fixed, city.limit), `visitor path blocked at ${x.toFixed(2)}, ${z.toFixed(2)}`);
      assert.notEqual(city.groundHeight(x, z), null);
    }
  }
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  city.toggleWeather();
  for (const [x, y, z, sheltered] of [[0, 1.7, 0, true], [0, 1.7, 10.5, true], [0, 1.7, 13.8, false], [0, 10, 0, false]]) {
    camera.position.set(site.x - x, y, site.z - z);
    city.update(y, 0.5, camera.position, camera.position, camera);
    assert.equal(city.underRainRoof, sheltered, `incorrect rain cover at (${x}, ${y}, ${z})`);
  }
  const desk = city.nearbyObstacles(site.x - 6.15, site.z - 4.95).find((box) => site.x - 6.15 >= box.minX && site.x - 6.15 <= box.maxX && site.z - 4.95 >= box.minZ && site.z - 4.95 <= box.maxZ);
  assert.ok(desk && desk.cameraMaxY < 2 && desk.flightMaxY < 2, 'the low counter incorrectly blocks a high camera');
});

test('city visitors enter the library, pause and return to the sidewalk', () => {
  const scene = new THREE.Scene(), city = createCity(scene), library = createLibraryLandmark();
  const site = city.buildings.find((record) => record.type === 'library');
  const viewer = new THREE.Vector3(site.x + 13, 1.7, site.z - 8);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000); camera.position.copy(viewer);
  const outside = new Set(), entered = new Set(), reached = new Map(), dwell = new Map(), departed = new Set();
  for (let tick = 0; tick < 6000 && departed.size < library.routes.length; tick += 1) {
    city.update(tick * 0.1, 0.1, viewer, camera.position, camera);
    for (const person of city.pedestrianObstacles) {
      const x = site.x - (person.minX + person.maxX) / 2, z = site.z - (person.minZ + person.maxZ) / 2;
      if (Math.abs(x) > 12 || z < -11 || z > 18) continue;
      if (Math.abs(x) < 1.5 && z > 11.8 && z < 15) outside.add(person);
      if (outside.has(person) && Math.abs(x) < 1.5 && z < 8.8) entered.add(person);
      for (const [index, route] of library.routes.entries()) {
        const end = route.points.at(-1);
        if (entered.has(person) && Math.hypot(x - end.x, z - end.z) < 0.08) {
          reached.set(index, person);
          dwell.set(index, (dwell.get(index) || 0) + 1);
        }
        if (reached.get(index) === person && z > 11.8) departed.add(index);
      }
    }
  }
  assert.equal(reached.size, library.routes.length, 'not every library destination received a visitor from the street');
  assert.ok([...dwell.values()].every((ticks) => ticks >= 20), 'a library visitor did not pause');
  assert.equal(departed.size, library.routes.length, 'a library visitor did not return to the street');
});

test('rain is suppressed under the actual library roof and canopy while falling in the street', () => {
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  const site = city.buildings.find((record) => record.type === 'library');
  camera.position.set(site.x, 2.5, site.z - 8);
  city.toggleWeather();
  const samples = [0, 0, 0];
  for (let tick = 0; tick < 200; tick += 1) {
    city.update(tick * 0.05, 0.05, camera.position, camera.position, camera);
    const rain = scene.getObjectByName('city rainfall');
    if (!rain.visible) continue;
    const positions = rain.geometry.attributes.position.array;
    for (let i = 0; i < positions.length; i += 6) {
      const x = site.x - positions[i], y = positions[i + 1], z = site.z - positions[i + 2];
      if (y < 0.3 || y > 4 || Math.abs(x) > 9.8) continue;
      const area = z > -10.4 && z < 8.7 ? 0 : z > 9.5 && z < 10.8 ? 1 : Math.abs(x) < 2 && z > 11.5 && z < 13.5 ? 2 : -1;
      if (area < 0) continue;
      samples[area] += 1;
      const length = positions[i + 4] - y;
      assert.ok(area === 2 ? length > 0.7 : Math.abs(length) < 0.001, `rain had incorrect coverage at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)})`);
    }
  }
  assert.ok(samples.every((count) => count > 0), `rain did not sample each library region: ${samples}`);
});

test('a library visitor can pass a player in the reading aisle', () => {
  const scene = new THREE.Scene(), city = createCity(scene);
  const site = city.buildings.find((record) => record.type === 'library');
  const player = new THREE.Vector3(site.x + 13, 1.7, site.z - 8);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000); camera.position.copy(player);
  const outside = new Set();
  let visitor, passed = false;
  for (let tick = 0; tick < 6000 && !passed; tick += 1) {
    city.update(tick * 0.1, 0.1, player, camera.position, camera);
    for (const person of city.pedestrianObstacles) {
      const x = site.x - (person.minX + person.maxX) / 2, z = site.z - (person.minZ + person.maxZ) / 2;
      if (!visitor && Math.abs(x + 0.75) < 0.15 && z > 11.8 && z < 14) outside.add(person);
      if (!visitor && outside.has(person) && Math.abs(x + 0.75) < 0.15 && z > 7.8 && z < 8.8) {
        visitor = person;
        player.set(site.x + 0.75, 1.7, site.z - 5);
      }
      if (person !== visitor) continue;
      if (z < 7.5 && z > 3) assert.ok(Math.hypot(x + 0.75, z - 5) >= 0.8 - 1e-6, 'the visitor walked into the player');
      if (x < -2 && z < 4) passed = true;
    }
  }
  assert.ok(visitor && passed, 'no library visitor got past the player');
});

test('the library camera respects real furniture, clerestory and roof heights', () => {
  const library = createLibraryLandmark();
  const desk = library.colliders.find((box) => box.minX < 6.15 && box.maxX > 6.15 && box.minZ < 4.95 && box.maxZ > 4.95);
  const camera = new THREE.PerspectiveCamera();
  const rig = createCameraRig(new THREE.Scene(), camera, () => [desk], 100, () => 0);
  const state = { mode: 'walk', view: 'third', yaw: 0, pitch: 0, bodyYaw: 0, followDistance: 6.5 };
  rig.update(new THREE.Vector3(6.15, 1.7, 1.5), state, false, 0);
  assert.ok(camera.position.z < 4.0, 'the camera passed through the counter at ground height');
  rig.reset();
  rig.update(new THREE.Vector3(6.15, 12, 1.5), state, false, 0);
  assert.ok(camera.position.z > 7.8, 'the counter blocked a high camera');

  const upperCamera = new THREE.PerspectiveCamera();
  const upperRig = createCameraRig(new THREE.Scene(), upperCamera, () => library.layerColliders, 100, () => 0);
  upperRig.update(new THREE.Vector3(0, 7, 5), state, false, 0);
  assert.ok(upperCamera.position.z < 8.0, 'the camera crossed the clerestory glass');
  upperRig.reset();
  upperRig.update(new THREE.Vector3(0, 12, 5), state, false, 0);
  assert.ok(upperCamera.position.z > 11, 'the upper glass blocked a camera above the building');
});

test('ending flight over the library cannot put the player below a roof', () => {
  const scene = new THREE.Scene(), city = createCity(scene), library = createLibraryLandmark();
  const site = city.buildings.find((record) => record.type === 'library');
  library.group.position.set(site.x, 0, site.z); library.group.rotation.y = Math.PI; library.group.updateMatrixWorld(true);
  const camera = new THREE.PerspectiveCamera(), start = new Surface(), canvas = new Surface();
  canvas.requestPointerLock = noop; camera.position.set(site.x, 1.7, site.z - 14);
  const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  for (const [localZ, altitude] of [[0, 70], [10.5, 7]]) {
    assert.equal(controls.toggleFlight(), true);
    controls.position.set(site.x, altitude + 1.7, site.z - localZ);
    if (controls.toggleFlight()) {
      const feet = controls.position.y - 1.7;
      const ray = new THREE.Raycaster(new THREE.Vector3(controls.position.x, altitude, controls.position.z), new THREE.Vector3(0, -1, 0));
      const hit = ray.intersectObjects([library.group], true)[0];
      assert.ok(!hit || feet >= hit.point.y - 0.03, `the player landed at (${controls.position.x.toFixed(2)}, ${feet.toFixed(2)}, ${controls.position.z.toFixed(2)}) beneath geometry at ${hit?.point.y.toFixed(2)}`);
    } else assert.equal(controls.state.mode, 'fly');
    if (controls.state.mode === 'fly') {
      controls.position.set(site.x, 1.7, site.z - 15);
      assert.equal(controls.toggleFlight(), true);
    }
  }
});
