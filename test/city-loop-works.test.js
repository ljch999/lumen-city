import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { LOOP_WORKS, LOOP_ROOFS, createLoopActivity, createLoopWorks, nearLoopConsole } from '../src/city/loop-works.js';
import { createControls } from '../src/city/controls.js';
import { cityPlaces } from '../src/city/city-places.js';
import { isWalkable } from '../src/city/navigation.js';
import { createRoadRouter, createNavigationTracker } from '../src/city/road-routing.js';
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
function walkUntil(controls, code, arrived) {
  key('keydown', code);
  for (let tick = 0; tick < 400 && !arrived(); tick += 1) controls.update(0.05);
  key('keyup', code);
  assert.ok(arrived(), `walking was blocked at ${controls.position.toArray()}`);
}
function inRoof(x, z, roof) {
  return x >= roof.minX && x <= roof.maxX && z >= roof.minZ && z <= roof.maxZ;
}

test('mapped entrance leads into the workshop and its demonstration pauses and resumes', () => {
  const { city, camera, controls } = fixture(), site = LOOP_WORKS;
  const place = cityPlaces(city).find(([name]) => name === '西港·LOOP 材料循环工坊入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1, 3)), true); controls.state.yaw = Math.PI;
  walkUntil(controls, 'KeyW', () => controls.position.z > site.z + 2.2);
  walkUntil(controls, 'KeyD', () => controls.position.x < site.x - 1.1);
  assert.ok(nearLoopConsole(controls.position));
  camera.position.copy(controls.position); city.update(0, 0, controls.position, camera.position, camera);
  const table = city.loopWorks.group.getObjectByName('Loop Works rotating sample table');
  const spindle = city.loopWorks.group.getObjectByName('Loop Works machining spindle');
  const sample = city.loopWorks.group.getObjectByName('Loop Works sorting sample');
  assert.equal(city.loopWorks.group.visible, true);
  const initialSpindle = spindle.position.y, initialSample = sample.position.z;
  city.update(0.5, 0.5, controls.position, camera.position, camera);
  const beforePause = table.rotation.y, spindleBeforePause = spindle.position.y, sampleBeforePause = sample.position.z;
  assert.ok(beforePause > 0);
  assert.notEqual(spindleBeforePause, initialSpindle, 'machining spindle did not move');
  assert.notEqual(sampleBeforePause, initialSample, 'sorting sample did not move');
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /暂停/);
  city.update(1, 0.5, controls.position, camera.position, camera);
  assert.equal(table.rotation.y, beforePause);
  assert.equal(spindle.position.y, spindleBeforePause);
  assert.equal(sample.position.z, sampleBeforePause);
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /继续/);
  city.update(1.5, 0.5, controls.position, camera.position, camera);
  assert.ok(table.rotation.y > beforePause);
  assert.notEqual(spindle.position.y, spindleBeforePause);
  assert.notEqual(sample.position.z, sampleBeforePause);
  walkUntil(controls, 'KeyA', () => controls.position.x > site.x - 0.1);
  walkUntil(controls, 'KeyS', () => controls.position.z < site.entranceZ);
});

test('the independent plot, visible doors and equipment match static collision', () => {
  const { city } = fixture(), site = LOOP_WORKS, model = createLoopWorks();
  const record = city.buildings.find((item) => item.type === 'loopWorks');
  assert.ok(record); assert.equal(record.rotation, Math.PI);
  assert.equal(record.x, site.x); assert.equal(record.z, site.z);
  assert.ok(record.obstacle.maxX < -630, 'the workshop overlaps the freight center');
  model.group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model.group);
  assert.ok(bounds.min.x >= -13 && bounds.max.x <= 13 && bounds.min.z >= -13 && bounds.max.z <= 13 && bounds.max.y <= model.height);
  const door = new THREE.Raycaster(new THREE.Vector3(0, 1.7, 12), new THREE.Vector3(0, 0, -1)).intersectObject(model.group, true)[0];
  assert.ok(door && door.distance > 12, 'visible entrance is obstructed');
  const fixed = (x, z) => city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));
  for (let z = site.entranceZ; z <= site.z + 2.4; z += 0.15) assert.ok(isWalkable(site.x, z, fixed(site.x, z), city.limit), `entry aisle blocked at ${z}`);
  for (const [x, z] of [[site.x - 6.8, site.z - 5.85], [site.x + 6.8, site.z + 3.5], [site.x - 6.7, site.z + 4]]) {
    assert.equal(isWalkable(x, z, fixed(x, z), city.limit), false, `missing collision at ${x}, ${z}`);
  }
  const ray = new THREE.Raycaster(new THREE.Vector3(2, 2, 0), new THREE.Vector3(0, -1, 0));
  for (const z of [0, 9]) {
    ray.ray.origin.z = z;
    const floor = ray.intersectObject(model.group, true)[0];
    assert.ok(floor && Math.abs(floor.point.y - city.groundHeight(site.x - 2, site.z - z)) < 0.005, 'visible floor differs from walking height');
  }
});

test('glass prevents entry away from the actual doorway', () => {
  const { controls } = fixture(), site = LOOP_WORKS;
  controls.toggleView(); controls.state.yaw = Math.PI;
  controls.position.set(site.x - 6.8, 1.7, site.entranceZ);
  key('keydown', 'KeyW'); for (let tick = 0; tick < 80; tick += 1) controls.update(0.05); key('keyup', 'KeyW');
  assert.ok(controls.position.z < site.z - 6.1, 'walked through front glass');
});

test('the fabrication machine is visible behind its glass instead of an opaque solid block', () => {
  const model = createLoopWorks(); model.group.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(new THREE.Vector3(6.3, 2.65, 3), new THREE.Vector3(0, 0, -1));
  const hits = ray.intersectObject(model.group, true);
  assert.ok(hits[0]?.object.material.transparent, 'fabrication window is not visible from the aisle');
  const firstOpaque = hits.find((hit) => !hit.object.material.transparent);
  assert.ok(firstOpaque && firstOpaque.distance > 5.5 && firstOpaque.distance < 9.3, 'machining equipment is hidden behind opaque geometry');
});

test('sorting samples remain visible from the visitor aisle behind the safety guard', () => {
  const model = createLoopWorks(), activity = createLoopActivity();
  activity.group.position.set(0, 0, 0); activity.group.rotation.y = 0; activity.update(0, true);
  model.group.add(activity.group); model.group.updateMatrixWorld(true);
  const sample = activity.group.getObjectByName('Loop Works sorting sample');
  const ray = new THREE.Raycaster(new THREE.Vector3(0, 1.8, -3.3), new THREE.Vector3(-1, 0, 0));
  const hits = ray.intersectObject(model.group, true);
  assert.ok(hits[0]?.object.material.transparent, 'the sorting guard blocks the aisle view');
  assert.equal(hits.find((hit) => !hit.object.material.transparent)?.object, sample, 'the moving sample is hidden from the aisle');
});

test('roof and canopy prevent drop-through and flight map travel into their volumes', () => {
  const site = LOOP_WORKS;
  for (const [x, z, feet] of [[site.x, site.z, 6.6], [site.x, site.z - 7, 3.85]]) {
    const { controls } = fixture(); controls.toggleFlight(); controls.position.set(x, feet + 1.7, z);
    assert.equal(controls.toggleFlight(), true);
    assert.ok(!LOOP_ROOFS.some((roof) => inRoof(controls.position.x, controls.position.z, roof) && roof.minY < feet + 1.83),
      `landed through roof from ${x}, ${z}, feet ${feet} to ${controls.position.toArray()}`);
  }
  for (const [x, z, eye] of [[site.x, site.z, 6.6], [site.x, site.z - 7, 3.85]]) {
    const { controls } = fixture(); controls.toggleFlight(); controls.position.set(site.x - 20, eye, z);
    assert.equal(controls.travelTo(x, z), true);
    assert.ok(!LOOP_ROOFS.some((roof) => inRoof(controls.position.x, controls.position.z, roof) && eye >= roof.minY && eye <= roof.maxY), 'flight entered a roof volume');
  }
  const { controls } = fixture(); controls.toggleFlight(); controls.position.set(site.x, 3.2, site.z + 2);
  assert.equal(controls.toggleFlight(), true); assert.ok(Math.hypot(controls.position.x - site.x, controls.position.z - site.z - 2) < 0.1, 'indoor low flight did not land inside');
});

test('landing beside the canopy cannot move the flying body through the entrance beam', () => {
  const { city, controls } = fixture();
  assert.equal(controls.toggleFlight(), true);
  const start = new THREE.Vector3(LOOP_WORKS.x, 5.55, LOOP_WORKS.z - 7);
  controls.position.copy(start);
  assert.equal(controls.toggleFlight(), true, 'a clear route away from the canopy should remain available');
  const beam = LOOP_ROOFS[3];
  assert.ok(start.y - 1.7 < beam.maxY && start.y + 0.13 > beam.minY);
  const distance = Math.hypot(controls.position.x - start.x, controls.position.z - start.z);
  const steps = Math.max(1, Math.ceil(distance / 0.05));
  for (let step = 0; step <= steps; step += 1) {
    const x = THREE.MathUtils.lerp(start.x, controls.position.x, step / steps);
    const z = THREE.MathUtils.lerp(start.z, controls.position.z, step / steps);
    assert.ok(isWalkable(x, z, [beam], city.limit), `landing crossed the entrance beam at (${x}, ${z})`);
  }
});

test('the neighboring freight warehouse aisles remain connected to their loading yards', () => {
  const { city } = fixture();
  const warehouses = city.buildings.filter((item) => item.type === 'westFreightWarehouse' || item.type === 'westColdWarehouse');
  assert.equal(warehouses.length, 2);
  for (const record of warehouses) for (const localX of [-6.2, 6.2]) for (let localZ = 20; localZ >= -9; localZ -= 0.2) {
    const x = record.x - localX, z = record.z - localZ;
    const fixed = city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));
    assert.ok(isWalkable(x, z, fixed, city.limit), `${record.type} loading route blocked at ${x}, ${z}`);
  }
});

test('rain shelter matches the roof and canopy, and detail unloads when far away', () => {
  const { city, camera, controls } = fixture(), site = LOOP_WORKS; city.toggleWeather();
  for (const [x, z, sheltered] of [[site.x, site.z + 2, true], [site.x, site.z - 7, true], [site.x, site.z - 11, false]]) {
    camera.position.set(x, 1.7, z); city.update(0.5, 0.5, controls.position, camera.position, camera, camera.position);
    assert.equal(city.underRainRoof, sheltered, `wrong shelter at ${x}, ${z}`);
  }
  camera.position.set(site.x, 1.7, site.z + 2); city.update(1, 0.5, controls.position, camera.position, camera, camera.position);
  assert.equal(city.loopWorks.group.visible, true);
  camera.position.set(10.5, 1.7, 35); city.update(2, 0.5, controls.position, camera.position, camera, camera.position);
  assert.equal(city.loopWorks.group.visible, false);
});

test('walking navigation reaches the entrance without crossing fixed obstacles', () => {
  const { city } = fixture(), site = LOOP_WORKS;
  const tracker = createNavigationTracker(createRoadRouter(city), city.districtAt);
  const destination = { x: site.entranceX, z: site.entranceZ }; tracker.setDestination(destination);
  const route = tracker.update(new THREE.Vector3(-675, 1.7, 675), 'walk').route;
  assert.equal(route.ok, true, route.reason);
  assert.ok(Math.hypot(route.path.at(-1).x - destination.x, route.path.at(-1).z - destination.z) < 0.01);
  for (let i = 1; i < route.path.length; i += 1) {
    const a = route.path[i - 1], b = route.path[i], count = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25));
    for (let step = 0; step <= count; step += 1) {
      const x = THREE.MathUtils.lerp(a.x, b.x, step / count), z = THREE.MathUtils.lerp(a.z, b.z, step / count);
      const fixed = city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));
      assert.ok(isWalkable(x, z, fixed, city.limit), `route intersects a building at ${x}, ${z}`);
    }
  }
});
