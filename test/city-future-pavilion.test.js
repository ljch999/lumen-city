import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createControls } from '../src/city/controls.js';
import { createFuturePavilion, futurePavilionSlabs, futurePavilionSurface } from '../src/city/future-pavilion.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();

const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) },
  { get: (target, key) => key in target ? target[key] : noop, set: () => true });
class Surface extends EventTarget {
  style = {};
  hidden = false;
  querySelector() { return { textContent: '' }; }
  setPointerCapture() {}
}

function fixture() {
  globalThis.window = new Surface(); window.innerHeight = 800;
  globalThis.document = { pointerLockElement: null, createElement: () => ({ getContext: () => context }) };
  globalThis.matchMedia = () => ({ matches: false });
  const pavilion = createFuturePavilion(), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const canvas = new Surface(), start = new Surface(), joystick = new Surface(), dynamic = [];
  canvas.requestPointerLock = noop;
  joystick.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 });
  scene.add(pavilion.group);
  camera.position.set(0, 1.7, 14);
  const isLayeredArea = (x, z) => Math.abs(x) <= 11.1 && Math.abs(z) <= 11.1;
  const city = {
    hour: 12, limit: 100, pedestrianObstacles: [], traffic: { vehicles: [] }, obstacles: pavilion.colliders,
    railService: { tryBoard: () => null }, busService: { tryBoard: () => null }, lifts: [{ interact: () => null }], basketball: { interact: () => null, drop: () => {} }, lightArt: { interact: () => null }, arcade: { interact: () => null }, showroom: { interact: () => null }, library: { interact: () => null },
    groundHeight: (x, z) => isLayeredArea(x, z) ? 0.08 : 0,
    walkSurface: (x, z, feet) => isLayeredArea(x, z) ? futurePavilionSurface(x, z, feet) : 0,
    isLayeredArea, cameraSlabs: futurePavilionSlabs(0, 0),
    nearbyObstacles: () => pavilion.colliders.concat(dynamic),
    nearbyLayerObstacles: () => pavilion.layerColliders,
    addDynamicObstacle(box) { dynamic.push(box); },
  };
  const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick, knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  return { pavilion, controls, camera, scene };
}

function key(type, code) {
  const event = new Event(type, { cancelable: true });
  Object.defineProperty(event, 'code', { value: code });
  window.dispatchEvent(event);
}

function walkTo(controls, x, z) {
  key('keydown', 'KeyW');
  for (let i = 0; i < 500 && Math.hypot(x - controls.position.x, z - controls.position.z) > 0.11; i += 1) {
    controls.state.yaw = Math.atan2(controls.position.x - x, controls.position.z - z);
    controls.update(0.02);
  }
  key('keyup', 'KeyW');
  assert.ok(Math.hypot(x - controls.position.x, z - controls.position.z) <= 0.11,
    `walk blocked before ${x}, ${z}: ${controls.position.x}, ${controls.position.y}, ${controls.position.z}`);
}

test('real treads connect two overlapping upper floors and return to the street', () => {
  const { controls, pavilion } = fixture();
  const path = [[0, 8], [-9.35, 8], [-9.35, -9.5], [-6.55, -9.5], [-6.55, 8], [0, 8],
    [-9.35, 8], [-9.35, -9.5], [-6.55, -9.5], [-6.55, 8], [0, 8]];
  const expected = [0.08, 4.28, 8.48];
  for (const [index, [x, z]] of path.entries()) {
    walkTo(controls, x, z);
    if (index === 0 || index === 5 || index === 10) assert.ok(Math.abs(controls.position.y - 1.7 - expected[index / 5]) < 0.01);
  }
  const reverse = [[-6.55, 8], [-6.55, -9.5], [-9.35, -9.5], [-9.35, 8], [0, 8],
    [-6.55, 8], [-6.55, -9.5], [-9.35, -9.5], [-9.35, 8], [0, 8], [0, 14]];
  for (const [x, z] of reverse) walkTo(controls, x, z);
  assert.ok(Math.abs(controls.position.y - 1.7) < 0.01, 'the visitor did not return to street height');
  pavilion.group.updateMatrixWorld(true);
  for (const [x, z, feet] of [[-9.35, 3.2, 0.6], [-9.35, -5.2, 1.8], [-6.55, -4.2, 3], [-6.55, 2.2, 4.28], [-9.35, 3.2, 4.8]]) {
    const height = futurePavilionSurface(x, z, feet);
    const ray = new THREE.Raycaster(new THREE.Vector3(x, height + 0.03, z), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObject(pavilion.group, true)[0];
    assert.ok(hit && Math.abs(hit.point.y - height) < 0.04, `stair geometry disagrees with walking support at ${x}, ${z}, ${feet}`);
  }
});

test('the lower floor, upper glazing, jumping, flight landing and map travel respect height', () => {
  const { controls } = fixture();
  assert.equal(futurePavilionSurface(0, 8, -1), null, 'a point below all surfaces must not yield an infinite height');
  assert.equal(futurePavilionSurface(0, 8, 0.08), 0.08);
  assert.equal(futurePavilionSurface(0, 8, 4.28), 4.28);
  assert.equal(futurePavilionSurface(0, 8, 8.48), 8.48);
  controls.position.set(0, 1.78, 8);
  assert.equal(controls.jump(), true);
  let highest = controls.position.y;
  for (let i = 0; i < 200 && controls.state.jumping; i += 1) {
    controls.update(0.02); highest = Math.max(highest, controls.position.y);
  }
  assert.equal(controls.state.jumping, false);
  assert.ok(highest < 4.1 && Math.abs(controls.position.y - 1.78) < 0.01, 'jumping went through or snapped to the upper floor');
  for (const [flightY, expected] of [[2.5, 0.08], [7, 4.28], [13, 8.48]]) {
    assert.equal(controls.toggleFlight(), true);
    controls.position.set(0, flightY, 8);
    assert.equal(controls.toggleFlight(), true);
    assert.ok(Math.abs(controls.position.y - 1.7 - expected) < 0.01, `flight landed on the wrong floor at ${flightY}`);
  }
  assert.equal(controls.travelTo(0, 8), true);
  assert.ok(Math.abs(controls.position.y - 1.78) < 0.01, 'map travel did not select the ground-floor entrance');
  assert.equal(controls.travelTo(0, -0.5), true);
  assert.ok(Math.hypot(controls.position.x, controls.position.z + 0.5) > 1, 'map travel placed the visitor inside an exhibit');
});

test('travelling to the observation camera lands on its floor and avoids furniture on that floor', () => {
  const { controls, camera } = fixture();
  for (const [cameraHeight, expected] of [[4, 0.08], [5.9, 4.28], [9, 8.48]]) {
    assert.equal(controls.toggleObservation(), true);
    camera.position.set(0, cameraHeight, 8);
    assert.equal(controls.travelToObservation(), true);
    assert.ok(Math.abs(controls.position.y - 1.7 - expected) < 0.01, `observation at ${cameraHeight} landed on the wrong floor`);
    assert.equal(controls.state.observing, false);
  }
  assert.equal(controls.toggleObservation(), true);
  camera.position.set(2.2, 5.9, 2);
  assert.equal(controls.travelToObservation(), true);
  assert.ok(Math.abs(controls.position.y - 1.7 - 4.28) < 0.01, 'avoiding upper-floor furniture changed storeys');
  assert.ok(Math.hypot(controls.position.x - 2.2, controls.position.z - 2) > 0.5, 'the player landed inside upper-floor furniture');
  assert.equal(controls.travelTo(0, 8), true);
  assert.ok(Math.abs(controls.position.y - 1.78) < 0.01, 'ordinary map travel no longer selects the ground floor');
});

test('maximum frame time and sprint speed cross every step in both directions', () => {
  const { controls } = fixture();
  controls.position.set(-9.35, 1.78, 6.2);
  controls.toggleView();
  controls.state.yaw = 0;
  key('keydown', 'ShiftLeft'); key('keydown', 'KeyW');
  for (let tick = 0; tick < 32; tick += 1) controls.update(0.05);
  assert.ok(controls.position.z < -9 && Math.abs(controls.position.y - 1.7 - 2.18) < 0.01, 'sprinting uphill stalled at a tread');
  controls.state.yaw = Math.PI;
  for (let tick = 0; tick < 32; tick += 1) controls.update(0.05);
  key('keyup', 'KeyW'); key('keyup', 'ShiftLeft');
  assert.ok(controls.position.z > 6 && Math.abs(controls.position.y - 1.78) < 0.01, `sprinting downhill stalled at ${controls.position.z}, ${controls.position.y}`);
});

test('a jump from the stairwell cannot pass through the upper floor edge', () => {
  const { controls } = fixture();
  const ground = futurePavilionSurface(-5.6, -5, 2.8);
  controls.position.set(-5.6, ground + 1.7, -5);
  controls.toggleView();
  assert.equal(controls.jump(), true);
  key('keydown', 'KeyD');
  let farthest = controls.position.x;
  for (let tick = 0; tick < 150 && controls.state.jumping; tick += 1) {
    controls.update(0.02); farthest = Math.max(farthest, controls.position.x);
  }
  key('keyup', 'KeyD');
  assert.ok(farthest < -5.4, 'the player crossed the stairwell wall into the slab');
  assert.ok(controls.position.y - 1.7 < 4.28, 'the jump attached the player to the upper floor through its edge');
});

test('the real city streams the pavilion, preserves its entrance, and shelters only its lower levels', async (t) => {
  const originalDocument = globalThis.document, originalWindow = globalThis.window, originalMedia = globalThis.matchMedia;
  const originalTextureLoad = THREE.TextureLoader.prototype.loadAsync, originalGltfLoad = GLTFLoader.prototype.loadAsync;
  t.after(() => {
    globalThis.document = originalDocument; globalThis.window = originalWindow; globalThis.matchMedia = originalMedia;
    THREE.TextureLoader.prototype.loadAsync = originalTextureLoad; GLTFLoader.prototype.loadAsync = originalGltfLoad;
  });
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
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera();
  const sites = city.buildings.filter((record) => record.type === 'futurePavilion');
  assert.equal(sites.length, 1);
  const site = sites[0];
  assert.equal(city.districtAt(site.x, site.z), '星枢城市未来馆');
  assert.equal(city.walkSurface(site.x, site.z + 8, 0.08), 0.08);
  assert.equal(city.walkSurface(site.x, site.z + 8, 4.28), 4.28);
  const player = new THREE.Vector3(site.x, 1.78, site.z + 8);
  camera.position.copy(player); city.update(0.1, 0.1, player, camera.position, camera);
  assert.ok(scene.getObjectByName('Nexus House public future pavilion'), 'nearby detail did not load');
  const canvas = new Surface(), start = new Surface(), joystick = new Surface();
  canvas.requestPointerLock = noop;
  joystick.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 });
  camera.position.set(site.x, 1.7, site.z + 14);
  const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick, knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  for (const [x, z] of [[0, 8], [-9.35, 8], [-9.35, -9.5], [-6.55, -9.5], [-6.55, 8],
    [-9.35, 8], [-9.35, -9.5], [-6.55, -9.5], [-6.55, 8], [0, 8]]) walkTo(controls, site.x + x, site.z + z);
  assert.ok(Math.abs(controls.position.y - 1.7 - 8.48) < 0.01, 'the real city route did not reach the rooftop');
  const matrix = new THREE.Matrix4(), proxy = site.proxyParts[0];
  proxy.proxy.getMatrixAt(proxy.index, matrix);
  assert.ok(matrix.elements[13] < -900, 'the far proxy overlaps the detailed model');
  camera.position.copy(player); city.toggleWeather(); city.update(0.2, 0.5, player, camera.position, camera);
  assert.equal(city.underRainRoof, true, 'the foyer is not protected from rain');
  player.y = 10.18; camera.position.copy(player); city.update(0.7, 0.5, player, camera.position, camera);
  assert.equal(city.underRainRoof, false, 'the outdoor roof deck is incorrectly protected from rain');
  player.set(500, 2, 500); camera.position.copy(player); city.update(1.2, 0.1, player, camera.position, camera);
  proxy.proxy.getMatrixAt(proxy.index, matrix);
  assert.ok(matrix.elements[13] > 0, 'the distant pavilion proxy disappeared');
});
