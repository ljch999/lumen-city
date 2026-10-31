import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { WEAVE_WORKSHOP } from '../src/city/weave-workshop.js';
import { SPOKE_CYCLE, SPOKE_NAVIGATION_ROUTES, SPOKE_ROOFS, createSpokeCycle, nearSpokeCheck } from '../src/city/spoke-cycle.js';
import { createControls } from '../src/city/controls.js';
import { cityPlaces } from '../src/city/city-places.js';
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
  return { city, camera, controls, scene };
}
function key(type, code) {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function fixed(city, x, z) {
  return city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));
}


function walkTo(controls, x, z) {
  key('keydown', 'KeyW');
  for (let tick = 0; tick < 800 && Math.hypot(x - controls.position.x, z - controls.position.z) > 0.11; tick += 1) {
    controls.state.yaw = Math.atan2(controls.position.x - x, controls.position.z - z);
    controls.update(0.02);
  }
  key('keyup', 'KeyW');
  assert.ok(Math.hypot(x - controls.position.x, z - controls.position.z) <= 0.11,
    `walking to ${x}, ${z} was blocked at ${controls.position.toArray()}`);
}
function local(x, z) { return [SPOKE_CYCLE.x - x, SPOKE_CYCLE.z - z]; }

test('the open entrance reaches the marker and the controller cycles three simulated checks', () => {
  const { city, camera, controls } = fixture();
  const place = cityPlaces(city).find(([name]) => name === '滨海·SPOKE 单车服务所入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  walkTo(controls, ...local(0, 0.5)); assert.ok(nearSpokeCheck(controls.position));
  camera.position.copy(controls.position); city.update(0, 0, controls.position, camera.position, camera);
  assert.equal(city.spoke.group.visible, true);
  for (const [name, mode] of [['SPOKE BRAKE', '刹车检查'], ['SPOKE LIGHTS', '车灯检查'], ['SPOKE TIRE', '轮胎检查']]) {
    assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, new RegExp(mode));
    assert.equal(city.spoke.group.getObjectByName(name).visible, true);
  }
  walkTo(controls, SPOKE_CYCLE.entranceX, SPOKE_CYCLE.entranceZ);
});

test('the player can reach the check display while a guest watches the repair bike', () => {
  const { city, camera, controls, scene } = fixture(), site = SPOKE_CYCLE;
  assert.equal(controls.travelTo(site.x + 3, site.entranceZ - 1.4), true);
  camera.position.copy(controls.position);
  const hips = scene.getObjectByName('pedestrians hips'), matrix = new THREE.Matrix4(), index = hips.count - 9;
  let time = 0, reached = false;
  for (let tick = 0; tick < 1200 && !reached; tick += 1) {
    city.update(time, 0.1, controls.position, camera.position, camera, camera.position); time += 0.1;
    if (hips.geometry.getAttribute('instanceFade').getX(index) < 0.02) continue;
    hips.getMatrixAt(index, matrix);
    reached = Math.hypot(matrix.elements[12] - 342.8, matrix.elements[14] - 293.3) < 0.1;
  }
  assert.ok(reached, 'the guest did not reach the repair bike');
  key('keydown', 'KeyW');
  for (const [x, z] of [[site.x, site.entranceZ - 1.4], [site.x, site.z - 0.5]]) {
    for (let tick = 0; tick < 800 && Math.hypot(x - controls.position.x, z - controls.position.z) > 0.11; tick += 1) {
      controls.state.yaw = Math.atan2(controls.position.x - x, controls.position.z - z);
      controls.update(0.02); city.update(time, 0.02, controls.position, camera.position, camera, camera.position); time += 0.02;
      hips.getMatrixAt(index, matrix);
      assert.ok(Math.hypot(controls.position.x - matrix.elements[12], controls.position.z - matrix.elements[14]) >= 0.79, 'player and guest overlapped');
    }
    assert.ok(Math.hypot(x - controls.position.x, z - controls.position.z) <= 0.11, `walking was blocked at ${controls.position.toArray()}`);
  }
  key('keyup', 'KeyW');
  assert.ok(nearSpokeCheck(controls.position));
  assert.ok(Math.hypot(matrix.elements[12] - 342.8, matrix.elements[14] - 293.3) < 0.2, 'guest left before the interaction');
  assert.equal(controls.toggleDrive(), true);
  assert.match(controls.state.driveNotice, /模拟/);
});

test('the detailed building stays in its site and preserves street fixtures', () => {
  const { city } = fixture(), model = createSpokeCycle(), site = SPOKE_CYCLE;
  const record = city.buildings.find((item) => item.type === 'spokeCycle');
  assert.ok(record); assert.equal(record.x, site.x); assert.equal(record.z, site.z); assert.equal(record.rotation, Math.PI);
  assert.deepEqual([record.scaleX, record.scaleY, record.scaleZ], [1, 1, 1]);
  assert.deepEqual([record.obstacle.minX, record.obstacle.maxX, record.obstacle.minZ, record.obstacle.maxZ], [327.5,347.5,282.5,302.5]);
  model.group.updateMatrixWorld(true); const bounds = new THREE.Box3().setFromObject(model.group);
  assert.ok(bounds.min.x >= -10.001 && bounds.max.x <= 10.001 && bounds.min.z >= -10.001 && bounds.max.z <= 10.001 && bounds.max.y <= model.height + 0.001,
    `model out of plot: ${bounds.min.toArray()} / ${bounds.max.toArray()}`);
  for (const [x, z] of [[321.15,283.5], [353.85,301.5]]) assert.ok(fixed(city, x, z).some((box) => box.kind === 'streetlight' && box.minX < x && box.maxX > x));
  assert.ok(city.buildings.some((record) => record.type === 'weaveWorkshop' && record.x === WEAVE_WORKSHOP.x && record.z === WEAVE_WORKSHOP.z));
});

test('the cycle and workbench stop walking while the central aisle remains open', () => {
  const { city, camera, controls } = fixture();
  for (const [startX, startZ, targetX, targetZ, check] of [
    [-1, -2.7, -5.3, -2.7, (x) => x > -3.85],
    [1, -3.3, 5.1, -3.3, (x) => x < 2.4],
  ]) {
    const [startWorldX, startWorldZ] = local(startX, startZ), [targetWorldX, targetWorldZ] = local(targetX, targetZ);
    controls.position.set(startWorldX, 1.7, startWorldZ); camera.position.copy(controls.position);
    city.update(0, 0, controls.position, camera.position, camera);
    controls.state.yaw = Math.atan2(startWorldX - targetWorldX, startWorldZ - targetWorldZ);
    key('keydown', 'KeyW'); for (let tick = 0; tick < 100; tick += 1) controls.update(0.02); key('keyup', 'KeyW');
    assert.ok(check(SPOKE_CYCLE.x - controls.position.x), `passed through equipment at ${controls.position.toArray()}`);
  }
  assert.equal(controls.travelTo(SPOKE_CYCLE.entranceX, SPOKE_CYCLE.entranceZ), true);
  walkTo(controls, ...local(0, -5));
});

test('the roof and entry canopy shelter a visitor in rain', () => {
  const { city, camera, controls } = fixture(), site = SPOKE_CYCLE; city.toggleWeather();
  for (const [x, y, z, sheltered] of [[site.x,1.7,site.z,true], [site.x,1.7,site.z-9.45,true], [site.x,1.7,site.z-11.5,false]]) {
    camera.position.set(x, y, z); city.update(0.5, 0.5, controls.position, camera.position, camera, camera.position);
    assert.equal(city.underRainRoof, sheltered, `incorrect rain shelter at ${x}, ${y}, ${z}`);
  }
});

test('flight map placement and landing avoid the solid raised roof volume', () => {
  const { controls } = fixture(), upper = SPOKE_ROOFS[2];
  const x = (upper.minX + upper.maxX) / 2, z = (upper.minZ + upper.maxZ) / 2;
  assert.equal(controls.toggleFlight(), true);
  assert.equal(controls.travelTo(x, z, 8.6), true);
  assert.ok(controls.position.x < upper.minX - 0.3 || controls.position.x > upper.maxX + 0.3 ||
    controls.position.z < upper.minZ - 0.3 || controls.position.z > upper.maxZ + 0.3,
  `map placed the player inside the raised roof: ${controls.position.toArray()}`);
  controls.position.set(x, 8.6, z);
  if (controls.toggleFlight()) {
    assert.ok(controls.position.x < upper.minX || controls.position.x > upper.maxX ||
      controls.position.z < upper.minZ || controls.position.z > upper.maxZ,
    `landed inside the raised roof: ${controls.position.toArray()}`);
  } else assert.equal(controls.state.landingBlocked, true);
});

test('parts rack exposes the circular spares toward the visitor', () => {
  const model = createSpokeCycle(); model.group.updateMatrixWorld(true);
  for (const z of [2.85, 4, 5.15]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(-6.8, 1.31 + 0.277, z), new THREE.Vector3(-1, 0, 0), 0, 2);
    const hit = ray.intersectObject(model.group, true)[0];
    assert.ok(hit && hit.object.material.color.getHex() === 0x17272e, `spare ring not visible at ${z}`);
  }
});

test('the walk to WEAVE follows the marked crossing and avoids fixtures in both directions', () => {
  const { city, controls } = fixture(), site = SPOKE_CYCLE, router = createRoadRouter(city);
  for (const path of SPOKE_NAVIGATION_ROUTES) for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1], b = path[i], count = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2));
    for (let step = 0; step <= count; step += 1) {
      const x = THREE.MathUtils.lerp(a.x, b.x, step / count), z = THREE.MathUtils.lerp(a.z, b.z, step / count);
      assert.ok(isWalkable(x, z, fixed(city, x, z), city.limit), `fixed obstacle at ${x}, ${z}`);
    }
  }
  const route = router.route({ x: site.entranceX, z: site.entranceZ }, { x: WEAVE_WORKSHOP.entranceX, z: WEAVE_WORKSHOP.entranceZ }, 'walk');
  assert.equal(route.ok, true, route.reason);
  assert.ok(route.path.some(({ x, z }) => Math.abs(x - 354.5) < 0.1 && z >= 259.4 && z <= 280.6), `route missed the crossing: ${JSON.stringify(route.path)}`);
  const reverse = router.route({ x: WEAVE_WORKSHOP.entranceX, z: WEAVE_WORKSHOP.entranceZ }, { x: site.entranceX, z: site.entranceZ }, 'walk');
  assert.equal(reverse.ok, true, reverse.reason);
  assert.ok(reverse.path.some(({ x, z }) => Math.abs(x - 354.5) < 0.1 && z >= 259.4 && z <= 280.6), `return route missed the crossing: ${JSON.stringify(reverse.path)}`);
  const path = [[337.5,280.5],[354.5,280.5],[354.5,259.5],[350.2,259.5],[350.2,230.5],[337.5,230.5],[WEAVE_WORKSHOP.entranceX,WEAVE_WORKSHOP.entranceZ]];
  assert.equal(controls.travelTo(site.entranceX, site.entranceZ), true);
  for (const [x, z] of path) walkTo(controls, x, z);
  for (const [x, z] of path.slice(0, -1).reverse().concat([[site.entranceX, site.entranceZ]])) walkTo(controls, x, z);
  for (const point of route.path) walkTo(controls, point.x, point.z);
  for (const point of reverse.path) walkTo(controls, point.x, point.z);
});

test('the check display is visible from the interaction area', () => {
  const model = createSpokeCycle(); model.group.updateMatrixWorld(true);
  for (const [eyeX, eyeZ] of [[0,0.5], [-0.6,0.5], [0.6,0.5], [0,0], [0,1.1]]) {
    const eye = new THREE.Vector3(eyeX, 1.7, eyeZ);
    for (const x of [-2.2, 0, 2.2]) for (const y of [1.55, 2.1, 2.65]) {
      const target = new THREE.Vector3(x, y, -8.94), direction = target.clone().sub(eye);
      const ray = new THREE.Raycaster(eye, direction.clone().normalize(), 0, direction.length());
      const blockers = ray.intersectObject(model.group, true).filter((hit) => !hit.object.material.transparent);
      assert.equal(blockers.length, 0, `display obscured from ${eyeX}, ${eyeZ} at ${x}, ${y}`);
    }
  }
});
