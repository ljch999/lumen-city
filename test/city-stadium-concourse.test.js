import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createControls } from '../src/city/controls.js';
import { cityPlaces } from '../src/city/city-places.js';
import { createRoadRouter, createNavigationTracker, roadGuidance } from '../src/city/road-routing.js';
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
const cx = -315, cz = 382.5;

function key(type, code) {
  const event = new Event(type, { cancelable: true });
  Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function fixture() {
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(), start = new Surface(), canvas = new Surface();
  canvas.requestPointerLock = noop; camera.position.set(cx - 5, 1.7, cz + 61.3);
  const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  return { scene, city, camera, controls };
}
function walkTo(controls, x, z) {
  key('keydown', 'KeyW');
  for (let i = 0; i < 1200 && Math.hypot(x - controls.position.x, z - controls.position.z) > 0.11; i += 1) {
    controls.state.yaw = Math.atan2(controls.position.x - x, controls.position.z - z);
    controls.update(0.02);
  }
  key('keyup', 'KeyW');
  assert.ok(Math.hypot(x - controls.position.x, z - controls.position.z) < 0.11,
    `walk stopped before ${x}, ${z}: ${controls.position.x}, ${controls.position.y}, ${controls.position.z}`);
}

test('a real player reaches the stadium viewing deck and returns along the ramp', () => {
  const { controls, city, scene } = fixture();
  const place = cityPlaces(city).find(([name]) => name === '体育中心·观赛步道入口');
  assert.deepEqual(place.slice(1, 3), [cx - 5, cz + 61.5]);
  const eastPlace = cityPlaces(city).find(([name]) => name === '体育中心·东侧观赛步道入口');
  assert.deepEqual(eastPlace.slice(1, 3), [cx + 42, cz + 61.5]);
  assert.deepEqual(city.map.stadiumConcourseRoutes.slice(0, 2).map((route) => [route[0].x, route[0].z]), [place.slice(1, 3), eastPlace.slice(1, 3)]);
  walkTo(controls, cx - 5, cz + 85.5);
  assert.ok(Math.abs(controls.position.y - 1.7 - 8.6) < 0.02, 'the ramp did not reach the raised deck');
  walkTo(controls, cx + 16, cz + 86.4);
  assert.ok(Math.abs(controls.position.y - 1.7 - 8.6) < 0.02);
  controls.state.yaw = Math.PI;
  key('keydown', 'KeyW');
  for (let i = 0; i < 100; i += 1) controls.update(0.02);
  key('keyup', 'KeyW');
  assert.ok(controls.position.z < cz + 87.5 && controls.position.y > 9.9, 'the player crossed the guardrail or fell from the deck');
  walkTo(controls, cx + 42, cz + 85.5);
  walkTo(controls, cx + 42, cz + 61.3);
  assert.ok(Math.abs(controls.position.y - 1.7) < 0.02, 'the second ramp did not reach the ground');
  walkTo(controls, cx + 42, cz + 85.5);
  walkTo(controls, cx + 42, cz + 86.4);
  walkTo(controls, cx - 5, cz + 86.4);
  walkTo(controls, cx - 5, cz + 85.4);
  walkTo(controls, cx - 5, cz + 61.3);
  assert.ok(Math.abs(controls.position.y - 1.7) < 0.02, 'the player did not return to ground level');

  const ramp = scene.getObjectByName('stadium viewing ramp');
  assert.ok(ramp);
  ramp.updateWorldMatrix(true, false);
  for (const z of [63, 68, 72, 78, 82]) {
    const support = city.walkSurface(cx - 5, cz + z, 20);
    const ray = new THREE.Raycaster(new THREE.Vector3(cx - 5, 20, cz + z), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObject(ramp)[0];
    assert.ok(hit && Math.abs(hit.point.y - support) < 0.02, `ramp geometry disagrees with the walking surface at ${z}`);
  }
});

test('a player below a ramp cannot walk through its low underside', () => {
  const { controls } = fixture();
  assert.equal(controls.travelTo(cx - 5, cz + 69), true);
  controls.state.yaw = 0;
  key('keydown', 'KeyW');
  for (let i = 0; i < 100; i += 1) controls.update(0.02);
  key('keyup', 'KeyW');
  assert.ok(controls.position.z > cz + 67, 'the player passed through the underside of the ramp');
  assert.ok(Math.abs(controls.position.y - 1.7) < 0.02, 'the player snapped through the ramp onto its top');
});

test('observation travel and flight landing select the correct stadium level', () => {
  const { controls, city, camera } = fixture();
  assert.equal(city.walkSurface(cx, cz + 85.5, 0), 0);
  assert.equal(city.walkSurface(cx, cz + 85.5, 8.6), 8.6);
  assert.equal(city.walkSurface(cx, cz + 85.5, -1), null);
  assert.equal(controls.toggleObservation(), true);
  camera.position.set(cx, 10.3, cz + 85.5);
  assert.equal(controls.travelToObservation(), true);
  assert.ok(Math.abs(controls.position.y - 1.7 - 8.6) < 0.02, 'observation travel missed the upper level');
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(cx, 12, cz + 85.5);
  assert.equal(controls.toggleFlight(), true);
  assert.ok(Math.abs(controls.position.y - 1.7 - 8.6) < 0.02, 'flight landing missed the upper level');
  assert.equal(controls.travelTo(cx, cz + 85.5), true);
  assert.ok(Math.abs(controls.position.y - 1.7) < 0.02, 'map travel did not choose the ground below the deck');
});

test('following real guidance goes between overlapping stadium levels via a ramp', () => {
  const { controls, city } = fixture();
  const place = cityPlaces(city).find(([name]) => name === '体育中心·高位观赛走廊');
  const [, x, z, , height] = place;
  assert.equal(controls.travelTo(x, z), true);
  const tracker = createNavigationTracker(createRoadRouter(city), city.districtAt);
  const areas = [city.map.reserve, city.map.cityGarden, city.map.market, city.map.waterfront, city.map.stadium];
  function follow(destination) {
    tracker.setDestination(destination);
    key('keydown', 'KeyW');
    let reached = false;
    for (let i = 0; i < 6000; i += 1) {
      const { route } = tracker.update(controls.position, 'walk');
      assert.equal(route.ok, true, route.reason);
      const goalHeight = destination.height ?? 0;
      if (Math.hypot(controls.position.x - destination.x, controls.position.z - destination.z) < 0.7 && Math.abs(controls.position.y - 1.7 - goalHeight) < 0.3) { reached = true; break; }
      const { target } = roadGuidance(controls.position, route.path, { mode: 'walk', areas, start: route.start, end: route.end });
      controls.state.yaw = Math.atan2(controls.position.x - target.x, controls.position.z - target.z);
      controls.update(0.02);
    }
    key('keyup', 'KeyW');
    assert.ok(reached, `guidance could not reach ${JSON.stringify(destination)} from ${controls.position.toArray()}`);
  }
  follow({ x, z, height });
  assert.ok(Math.abs(controls.position.y - 1.7 - height) < 0.3);
  follow({ x: cx - 62, z, height });
  follow({ x: cx + 62, z, height });
  follow({ x, z });
  assert.ok(Math.abs(controls.position.y - 1.7) < 0.3);
  assert.equal(controls.travelTo(x, z, height + 1.7), true);
  assert.ok(Math.abs(controls.position.y - 1.7 - height) < 0.3, 'the selected deck did not relocate to its upper level');
});

test('the viewing deck and ramp shelter the ground below without covering the open upper level', () => {
  const { city, camera } = fixture();
  city.toggleWeather();
  for (const [x, y, z, sheltered] of [
    [cx + 8, 1.7, cz + 85.5, true], [cx + 8, 10.3, cz + 85.5, false],
    [cx - 5, 1.0, cz + 70, true], [cx - 5, 6, cz + 70, false],
    [cx + 8, 1.7, cz + 90, false],
  ]) {
    camera.position.set(x, y, z);
    city.update(0.5, 0.5, camera.position, camera.position, camera);
    assert.equal(city.underRainRoof, sheltered, `incorrect stadium shelter at ${x},${y},${z}`);
  }
});
