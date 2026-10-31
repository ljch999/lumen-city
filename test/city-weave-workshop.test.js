import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRIFT_ROBOTICS } from '../src/city/drift-robotics.js';
import { WEAVE_WORKSHOP, WEAVE_NAVIGATION_ROUTES, createWeaveWorkshop, nearWeaveSample, weaveSurface } from '../src/city/weave-workshop.js';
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
function local(x, z) { return [WEAVE_WORKSHOP.x - x, WEAVE_WORKSHOP.z - z]; }

test('WEAVE flight approaches the real facade without crossing its sign or shading', () => {
  const { controls } = fixture();
  assert.equal(controls.toggleFlight(), true);
  controls.state.horizontalFlight = true; controls.state.pitch = 0; controls.state.flySpeed = 30;
  const model = createWeaveWorkshop().group;
  model.position.set(WEAVE_WORKSHOP.x, 0, WEAVE_WORKSHOP.z); model.rotation.y = Math.PI; model.updateMatrixWorld(true);
  const direction = new THREE.Vector3(0, 0, 1);
  for (const sample of [
    { name: 'lower wall at body height', x: 337.5, eyeY: 5.3, rayY: 3.8 },
    { name: 'shading slat', x: 344, eyeY: 5.3, rayY: 5.3 },
    { name: 'facade sign', x: 337.5, eyeY: 7.2, rayY: 7.2 },
  ]) {
    const start = new THREE.Vector3(sample.x, sample.eyeY, 236);
    const hit = new THREE.Raycaster(new THREE.Vector3(sample.x, sample.rayY, 236), direction, 0, 5).intersectObject(model, true)[0];
    assert.ok(hit, `${sample.name} has no visible surface`);
    controls.clearInput(); controls.position.copy(start); controls.state.yaw = Math.PI;
    key('keydown', 'KeyW'); for (let i = 0; i < 4; i += 1) controls.update(0.05); key('keyup', 'KeyW');
    const clearance = hit.point.z - controls.position.z;
    assert.ok(clearance >= 0.33 && clearance <= 0.38, `${sample.name} has incorrect flight clearance ${clearance}`);
  }
});

test('WEAVE flight respects its stairwell divider and upper gallery guardrail', () => {
  const { controls } = fixture();
  assert.equal(controls.toggleFlight(), true);
  controls.state.horizontalFlight = true; controls.state.pitch = 0; controls.state.flySpeed = 60;
  const model = createWeaveWorkshop().group;
  model.position.set(WEAVE_WORKSHOP.x, 0, WEAVE_WORKSHOP.z); model.rotation.y = Math.PI; model.updateMatrixWorld(true);
  const direction = new THREE.Vector3(1, 0, 0);
  for (const sample of [
    { name: 'divider', x: 343, rayY: 4.9 },
    { name: 'guardrail', x: 340.5, rayY: 4.0 },
  ]) {
    const start = new THREE.Vector3(sample.x, 4.9, 247.5);
    const hit = new THREE.Raycaster(new THREE.Vector3(sample.x, sample.rayY, 247.5), direction, 0, 3).intersectObject(model, true)[0];
    assert.ok(hit, `${sample.name} has no visible surface`);
    controls.clearInput(); controls.position.copy(start); controls.state.yaw = -Math.PI / 2;
    key('keydown', 'KeyW'); for (let i = 0; i < 3; i += 1) controls.update(0.05); key('keyup', 'KeyW');
    const clearance = hit.point.x - controls.position.x;
    assert.ok(clearance >= 0.33 && clearance <= 0.39, `${sample.name} has incorrect flight clearance ${clearance}`);
  }
});

test('WEAVE flight ascends through the stairwell and between ground-floor lights', () => {
  const { controls } = fixture();
  assert.equal(controls.toggleFlight(), true);
  controls.state.horizontalFlight = true; controls.state.pitch = 0; controls.state.flySpeed = 120;
  const model = createWeaveWorkshop().group;
  model.position.set(WEAVE_WORKSHOP.x, 0, WEAVE_WORKSHOP.z); model.rotation.y = Math.PI; model.updateMatrixWorld(true);
  for (const sample of [
    { name: 'stairwell', start: [345.4, 3, 247.5], minHead: 7.3 },
    { name: 'light gap', start: [338.5, 1.7, 249.5], minHead: 3.0 },
  ]) {
    const start = new THREE.Vector3(...sample.start);
    const hit = new THREE.Raycaster(start, new THREE.Vector3(0, 1, 0), 0, 12).intersectObject(model, true)[0];
    assert.ok(hit, `${sample.name} has no overhead surface`);
    controls.clearInput(); controls.position.copy(start);
    key('keydown', 'Space'); for (let i = 0; i < 2; i += 1) controls.update(0.05); key('keyup', 'Space');
    const headY = controls.position.y + 0.2;
    assert.ok(headY >= sample.minHead && hit.point.y - headY >= 0 && hit.point.y - headY < 0.04,
      `${sample.name} blocked or crossed its real surface: head ${headY}, surface ${hit.point.y}`);
  }
});

test('WEAVE flight stays outside each active repair display', () => {
  const { city, controls } = fixture();
  assert.equal(controls.toggleFlight(), true);
  controls.state.horizontalFlight = true; controls.state.pitch = 0; controls.state.flySpeed = 120;
  city.weave.update(true); city.weave.group.updateMatrixWorld(true);
  for (const name of ['Seam repair sample', 'Woven repair sample', 'Visible patch sample']) {
    const sample = city.weave.group.getObjectByName(name);
    assert.equal(sample.visible, true, `${name} is not the active display`);
    const origin = new THREE.Vector3(339, 1.2, 252);
    const hit = new THREE.Raycaster(origin, new THREE.Vector3(0, 0, 1), 0, 12).intersectObject(sample, true)[0];
    assert.ok(hit, `${name} has no visible surface`);
    controls.clearInput(); controls.position.set(339, 1.7, 252); controls.state.yaw = Math.PI;
    key('keydown', 'KeyW'); for (let i = 0; i < 2; i += 1) controls.update(0.05); key('keyup', 'KeyW');
    const clearance = hit.point.z - controls.position.z;
    assert.ok(clearance >= 0.33 && clearance <= 0.45, `${name} has incorrect flight clearance ${clearance}`);
    city.weave.interact();
  }
});

test('the open entry reaches the repair display and cycles three truthful demonstrations', () => {
  const { city, camera, controls } = fixture(), site = WEAVE_WORKSHOP;
  const place = cityPlaces(city).find(([name]) => name === '滨海·WEAVE 织补工坊入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  walkTo(controls, ...local(0.1, -1.2)); assert.ok(nearWeaveSample(controls.position));
  camera.position.copy(controls.position); city.update(0, 0, controls.position, camera.position, camera);
  assert.equal(city.weave.group.visible, true);
  for (const [name, mode] of [['Woven repair sample', '网格织补'], ['Visible patch sample', '可见补丁'], ['Seam repair sample', '直线补缝']]) {
    assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, new RegExp(mode));
    assert.equal(city.weave.group.getObjectByName(name).visible, true);
  }
  walkTo(controls, site.entranceX, site.entranceZ);
});

test('the player can reach the repair demonstration while a guest watches the material shelf', () => {
  const { city, camera, controls, scene } = fixture(), site = WEAVE_WORKSHOP;
  assert.equal(controls.travelTo(site.x + 3, site.entranceZ - 1.4), true);
  camera.position.copy(controls.position);
  const hips = scene.getObjectByName('pedestrians hips'), matrix = new THREE.Matrix4(), index = hips.count - 10;
  let time = 0, reached = false;
  for (let tick = 0; tick < 1200 && !reached; tick += 1) {
    city.update(time, 0.1, controls.position, camera.position, camera, camera.position); time += 0.1;
    if (hips.geometry.getAttribute('instanceFade').getX(index) < 0.02) continue;
    hips.getMatrixAt(index, matrix);
    reached = Math.hypot(matrix.elements[12] - 331.3, matrix.elements[14] - 243.4) < 0.1;
  }
  assert.ok(reached, 'the guest did not reach the material shelf');
  key('keydown', 'KeyW');
  for (const [x, z] of [[site.x, site.entranceZ - 1.4], [site.x, 243.4], [site.x - 0.1, site.z + 1.2]]) {
    for (let tick = 0; tick < 800 && Math.hypot(x - controls.position.x, z - controls.position.z) > 0.11; tick += 1) {
      controls.state.yaw = Math.atan2(controls.position.x - x, controls.position.z - z);
      controls.update(0.02); city.update(time, 0.02, controls.position, camera.position, camera, camera.position); time += 0.02;
      hips.getMatrixAt(index, matrix);
      assert.ok(Math.hypot(controls.position.x - matrix.elements[12], controls.position.z - matrix.elements[14]) >= 0.79, 'player and guest overlapped');
    }
    assert.ok(Math.hypot(x - controls.position.x, z - controls.position.z) <= 0.11, `walking was blocked at ${controls.position.toArray()}`);
  }
  key('keyup', 'KeyW');
  assert.ok(nearWeaveSample(controls.position));
  assert.ok(Math.hypot(matrix.elements[12] - 331.3, matrix.elements[14] - 243.4) < 0.2, 'guest left before the interaction');
  assert.equal(controls.toggleDrive(), true);
  assert.match(controls.state.driveNotice, /模拟/);
});

test('a visitor can walk both stair flights to the upper gallery and return', () => {
  const { city, controls } = fixture(), site = WEAVE_WORKSHOP;
  assert.equal(controls.travelTo(site.entranceX, site.entranceZ), true);
  const forward = [[0,7], [-7.9,7], [-7.9,-4], [-5.3,-4], [-5.3,6.3], [0,6.3], [0,-5]];
  for (const [x, z] of forward) walkTo(controls, ...local(x, z));
  assert.ok(Math.abs(controls.position.y - 4.9) < 0.01, `upper gallery height ${controls.position.y}`);
  const reverse = [[0,6.3], [-5.3,6.3], [-5.3,-4], [-7.9,-4], [-7.9,7], [0,7], [0,9.6]];
  for (const [x, z] of reverse) walkTo(controls, ...local(x, z));
  assert.ok(Math.abs(controls.position.y - 1.7) < 0.01, `return height ${controls.position.y}`);
  assert.ok(city.buildings.some((record) => record.type === 'driftRobotics' && record.x === DRIFT_ROBOTICS.x));
});

test('stair support matches the visible tread geometry and the raised floor', () => {
  const model = createWeaveWorkshop(); model.group.updateMatrixWorld(true);
  for (const [x, z, reference] of [[-7.9,4.1,0.35], [-7.9,-2.3,1.6], [-5.3,-4,1.6], [-5.3,0.1,2.24], [0,6.5,3.2]]) {
    const height = weaveSurface(x, z, reference);
    const ray = new THREE.Raycaster(new THREE.Vector3(x, height + 0.03, z), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObject(model.group, true)[0];
    assert.ok(hit && Math.abs(hit.point.y - height) < 0.04, `support mismatch at ${x}, ${z}, ${height}`);
  }
});

test('the original site stays clear of neighboring buildings and street fixtures', () => {
  const { city } = fixture(), model = createWeaveWorkshop(), site = WEAVE_WORKSHOP;
  const record = city.buildings.find((item) => item.type === 'weaveWorkshop');
  assert.ok(record); assert.equal(record.x, site.x); assert.equal(record.z, site.z); assert.equal(record.rotation, Math.PI);
  assert.deepEqual([record.scaleX, record.scaleY, record.scaleZ], [1, 1, 1]);
  assert.deepEqual([record.obstacle.minX, record.obstacle.maxX, record.obstacle.minZ, record.obstacle.maxZ], [327.5,347.5,237.5,257.5]);
  model.group.updateMatrixWorld(true); const bounds = new THREE.Box3().setFromObject(model.group);
  assert.ok(bounds.min.x >= -10.001 && bounds.max.x <= 10.001 && bounds.min.z >= -10.001 && bounds.max.z <= 10.001 && bounds.max.y <= model.height + 0.001,
    `model out of plot: ${bounds.min.toArray()} / ${bounds.max.toArray()}`);
  for (const [x, z] of [[321.15,238.5], [353.85,256.5]]) assert.ok(fixed(city, x, z).some((box) => box.kind === 'streetlight' && box.minX < x && box.maxX > x));
});

test('the roof shelters both floors and flight landing can reach the gallery', () => {
  const { city, camera, controls } = fixture(), site = WEAVE_WORKSHOP; city.toggleWeather();
  for (const [x, y, z, sheltered] of [[site.x,1.7,site.z,true], [site.x,4.9,site.z,true], [site.x,1.7,site.z-9.5,true], [site.x,1.7,site.z-11.5,false]]) {
    camera.position.set(x, y, z); city.update(0.5, 0.5, controls.position, camera.position, camera, camera.position);
    assert.equal(city.underRainRoof, sheltered, `incorrect rain shelter at ${x}, ${y}, ${z}`);
  }
  const [upperX, upperZ] = local(0, 6.3);
  assert.equal(controls.toggleFlight(), true); controls.position.set(upperX, 5.4, upperZ);
  assert.equal(controls.toggleFlight(), true); assert.ok(Math.abs(controls.position.y - 4.9) < 0.01, `upper landing height ${controls.position.y}`);
});

test('the walkway connects the new entrance to DRIFT without fixed obstructions', () => {
  const { city, controls } = fixture(), site = WEAVE_WORKSHOP, router = createRoadRouter(city);
  for (const path of WEAVE_NAVIGATION_ROUTES) for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1], b = path[i], count = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2));
    for (let step = 0; step <= count; step += 1) {
      const x = THREE.MathUtils.lerp(a.x, b.x, step / count), z = THREE.MathUtils.lerp(a.z, b.z, step / count);
      assert.ok(isWalkable(x, z, fixed(city, x, z), city.limit), `fixed obstacle at ${x}, ${z}`);
    }
  }
  const route = router.route({ x: site.entranceX, z: site.entranceZ }, { x: DRIFT_ROBOTICS.entranceX, z: DRIFT_ROBOTICS.entranceZ }, 'walk');
  assert.equal(route.ok, true, route.reason);
  assert.ok(route.path.some((point) => Math.hypot(point.x - 360, point.z - 230.5) < 0.1), 'route missed the crossing');
  assert.equal(controls.travelTo(site.entranceX, site.entranceZ), true);
  for (const [x, z] of [[337.5,230.5],[360,230.5],[382.5,230.5],[DRIFT_ROBOTICS.entranceX,DRIFT_ROBOTICS.entranceZ],
    [382.5,230.5],[360,230.5],[337.5,230.5],[site.entranceX,site.entranceZ]]) walkTo(controls, x, z);
});

test('the three repair samples remain in view from the interaction marker', () => {
  const model = createWeaveWorkshop(); model.group.updateMatrixWorld(true);
  for (const [eyeX, eyeZ] of [[0.1,-1.2], [-0.5,-1.2], [0.7,-1.2], [0.1,-0.6], [0.1,-1.8]]) {
    const eye = new THREE.Vector3(eyeX, 1.7, eyeZ);
    for (const x of [-3.1, -1.5, 0.1]) for (const y of [0.75, 1.2, 1.7]) {
      const target = new THREE.Vector3(x, y, -8.88), direction = target.clone().sub(eye);
      const ray = new THREE.Raycaster(eye, direction.clone().normalize(), 0, direction.length());
      const blockers = ray.intersectObject(model.group, true).filter((hit) => !hit.object.material.transparent);
      assert.equal(blockers.length, 0, `sample obscured from ${eyeX}, ${eyeZ} at ${x}, ${y}`);
    }
  }
});

test('upper guardrails and the staircase divider block the player at their edges', () => {
  const { city, camera, controls } = fixture();
  for (const [startX, startZ, feet, targetX, targetZ, check] of [
    [-2.8, 0, 3.2, -5.3, 0, (x) => x > -3.7],
    [-7.9, -6, 3.2, -7.9, -3.5, (x, z) => z < -5.3],
    [-7.9, 6.4, 3.2, -7.9, 3.5, (x, z) => z > 5.3],
    [-7.9, 1, weaveSurface(-7.9, 1, 1), -5.3, 1, (x) => x < -6.95],
  ]) {
    const [startWorldX, startWorldZ] = local(startX, startZ), [targetWorldX, targetWorldZ] = local(targetX, targetZ);
    controls.position.set(startWorldX, feet + 1.7, startWorldZ); camera.position.copy(controls.position);
    city.update(0, 0, controls.position, camera.position, camera);
    controls.state.yaw = Math.atan2(startWorldX - targetWorldX, startWorldZ - targetWorldZ);
    key('keydown', 'KeyW'); for (let tick = 0; tick < 100; tick += 1) controls.update(0.02); key('keyup', 'KeyW');
    assert.ok(check(WEAVE_WORKSHOP.x - controls.position.x, WEAVE_WORKSHOP.z - controls.position.z), `crossed a guard at ${controls.position.toArray()}`);
    assert.ok(Math.abs(controls.position.y - feet - 1.7) < 0.02, 'fell through a guard edge');
  }
});

test('jumping in place on each stair flight returns to the same tread', () => {
  const { city, camera, controls } = fixture();
  for (const [x, z, reference] of [[-7.9, 1, 1], [-5.3, 1, 2.6], [-7.9, -4, 1.6]]) {
    const feet = weaveSurface(x, z, reference), [worldX, worldZ] = local(x, z);
    controls.position.set(worldX, feet + 1.7, worldZ); camera.position.copy(controls.position);
    city.update(0, 0, controls.position, camera.position, camera);
    assert.equal(controls.jump(), true, `jump failed to start on the stair at ${x}, ${z}`);
    for (let tick = 0; tick < 200 && controls.state.jumping; tick += 1) controls.update(0.02);
    assert.equal(controls.state.jumping, false, 'jump did not end');
    assert.ok(Math.hypot(controls.position.x - worldX, controls.position.z - worldZ) < 0.05, 'jump changed horizontal position');
    assert.ok(Math.abs(controls.position.y - feet - 1.7) < 0.03, `jump landed at the wrong height ${controls.position.y}`);
  }
});

test('the upper cabinet exposes the fabric samples to a visitor', () => {
  const model = createWeaveWorkshop(); model.group.updateMatrixWorld(true);
  for (const [z, color] of [[-7.45, 0x4c7d78], [-6.6, 0xc27b5d], [-5.75, 0x3d5970]]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(5, 4.08, z), new THREE.Vector3(1, 0, 0), 0, 4);
    const hit = ray.intersectObject(model.group, true)[0];
    assert.ok(hit && hit.object.material.color.getHex() === color, `cabinet blocks the fabric at ${z}`);
  }
});
