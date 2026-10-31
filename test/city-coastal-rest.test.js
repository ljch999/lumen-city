import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createControls } from '../src/city/controls.js';
import { COASTAL_REFILL, createCoastalRest, nearCoastalRefill } from '../src/city/coastal-rest.js';
import { isWalkable } from '../src/city/navigation.js';
import { createRoadRouter } from '../src/city/road-routing.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop,
  set: (target, key, value) => (target[key] = value, true),
});
class Surface extends EventTarget {
  style = {}; hidden = false;
  querySelector() { return { textContent: '' }; }
  setPointerCapture() {}
  requestPointerLock() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
}
globalThis.document = { baseURI: new URL('../', import.meta.url).href, pointerLockElement: null, createElement: () => ({ getContext: () => context }) };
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

function fixture() {
  globalThis.window = new Surface(); window.innerHeight = 800;
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), start = new Surface();
  camera.position.set(10.5, 1.7, 35);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  return { scene, city, camera, controls };
}
function key(type, code) {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function walkUntil(controls, code, arrived) {
  key('keydown', code);
  for (let tick = 0; tick < 500 && !arrived(); tick += 1) controls.update(0.05);
  key('keyup', code);
  assert.ok(arrived(), `walking was blocked at ${controls.position.toArray()}`);
}
function fixed(city, x, z) {
  return city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));
}
function same(a, b) { return a.minX === b.minX && a.maxX === b.maxX && a.minZ === b.minZ && a.maxZ === b.maxZ; }
function overlap(a, b) { return a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ; }

test('coastal rest fixtures stay on land, match their collision bounds and leave existing scenery clear', () => {
  const { city } = fixture(), model = createCoastalRest(); model.group.updateMatrixWorld(true);
  for (const [name, indexes] of [['Coastal bottle refill', [0]], ['Coastal recycling bins', [1, 2]], ['Coastal sea-facing bench', [3]], ['Coastal low light', [4]]]) {
    const bounds = new THREE.Box3().setFromObject(model.group.getObjectByName(name));
    const boxes = indexes.map((index) => model.colliders[index]);
    assert.ok(bounds.min.x >= Math.min(...boxes.map((box) => box.minX)) - 0.001 && bounds.max.x <= Math.max(...boxes.map((box) => box.maxX)) + 0.001 &&
      bounds.min.z >= Math.min(...boxes.map((box) => box.minZ)) - 0.001 && bounds.max.z <= Math.max(...boxes.map((box) => box.maxZ)) + 0.001 &&
      bounds.max.y <= Math.max(...boxes.map((box) => box.cameraMaxY)) + 0.001, `${name} extends beyond its collision`);
  }
  for (const box of model.colliders) {
    const x = (box.minX + box.maxX) / 2, z = (box.minZ + box.maxZ) / 2, nearby = fixed(city, x, z);
    assert.notEqual(city.groundHeight(x, z), null, 'a fixture is not on walkable ground');
    assert.equal(nearby.filter((other) => same(box, other)).length, 1, 'fixture is missing its city collision');
    for (const other of nearby.filter((item) => !model.colliders.some((part) => same(part, item)))) {
      assert.ok(!overlap(box, other), `fixture overlaps ${other.kind} at ${x},${z}`);
    }
    assert.ok(box.minX > 440.5 && box.maxX < 449.1, 'fixture blocks the coastal route or touches the shore rail');
  }
});

test('the coastal path between the cafe and pier remains walkable in both directions', () => {
  const { city, controls } = fixture(), router = createRoadRouter(city);
  for (const [from, to] of [[{ x: 440, z: 230.5 }, { x: 440, z: 244.5 }], [{ x: 440, z: 244.5 }, { x: 440, z: 230.5 }]]) {
    const route = router.route(from, to, 'walk');
    assert.ok(route.ok && route.start.connected && route.end.connected, route.reason);
    for (let i = 1; i < route.path.length; i += 1) {
      const a = route.path[i - 1], b = route.path[i], count = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2));
      for (let j = 0; j <= count; j += 1) {
        const x = THREE.MathUtils.lerp(a.x, b.x, j / count), z = THREE.MathUtils.lerp(a.z, b.z, j / count);
        assert.ok(city.groundHeight(x, z) !== null && isWalkable(x, z, fixed(city, x, z), city.limit), `path blocked at ${x},${z}`);
      }
    }
  }
  assert.equal(controls.travelTo(440, 230.5), true); controls.state.yaw = Math.PI;
  walkUntil(controls, 'KeyW', () => controls.position.z > 244.4);
  walkUntil(controls, 'KeyS', () => controls.position.z < 230.6);
});

test('a player operates the refill demonstration and can start it again', () => {
  const { city, camera, controls } = fixture();
  assert.equal(controls.travelTo(443.1, COASTAL_REFILL.z), true); controls.state.yaw = -Math.PI / 2;
  walkUntil(controls, 'KeyW', () => controls.position.x > 443.8);
  assert.ok(nearCoastalRefill(controls.position));
  const water = city.coastalRest.group.getObjectByName('Coastal refill water level');
  const stream = city.coastalRest.group.getObjectByName('Coastal refill water stream');
  assert.ok(city.coastalRest.hint(controls.position));
  assert.equal(stream.visible, false);
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /补水示意开始/);
  assert.equal(stream.visible, true); const initial = water.scale.y;
  city.update(1, 1, controls.position, camera.position, camera); assert.ok(water.scale.y > initial);
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /进行中/);
  city.update(3, 2, controls.position, camera.position, camera);
  assert.equal(stream.visible, false); assert.ok(water.scale.y > initial + 0.3);
  assert.equal(controls.toggleDrive(), true); assert.equal(stream.visible, true); assert.equal(water.scale.y, initial);
  controls.position.set(443.1, 1.7, 235.05); controls.state.yaw = -Math.PI / 2;
  key('keydown', 'KeyW'); for (let i = 0; i < 40; i += 1) controls.update(0.05); key('keyup', 'KeyW');
  assert.ok(controls.position.x < 444.7, 'the player walked through a recycling bin');
});

test('the low coastal light follows the day-night cycle', () => {
  const { scene, city, controls, camera } = fixture();
  const light = scene.getObjectByName('Coastal low light source'); assert.ok(light);
  city.update(0, 0, controls.position, camera.position, camera); const day = light.intensity;
  city.advanceTime(); city.update(0, 0, controls.position, camera.position, camera);
  assert.ok(light.intensity > day + 1, 'coastal light did not brighten at night');
  city.advanceTime(); city.update(0, 0, controls.position, camera.position, camera);
  assert.ok(light.intensity < 0.1, 'coastal light did not dim after sunrise');
});
