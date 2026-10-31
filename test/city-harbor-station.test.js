import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HARBOR_STATION, HARBOR_ROOFS, createHarborStation, nearHarborConsole } from '../src/city/harbor-station.js';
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
  return { city, camera, controls };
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
function fixed(city, x, z) {
  return city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));
}
function inRoof(x, z, roof) {
  return x >= roof.minX && x <= roof.maxX && z >= roof.minZ && z <= roof.maxZ;
}

test('the mapped front entrance leads to the console and changes the simulated display', () => {
  const { city, camera, controls } = fixture(), site = HARBOR_STATION;
  const place = cityPlaces(city).find(([name]) => name === '滨海·HARBOR 海港公共服务站入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1, 3)), true); controls.state.yaw = Math.PI;
  walkUntil(controls, 'KeyW', () => controls.position.z > site.z - 1);
  walkUntil(controls, 'KeyD', () => controls.position.x < site.x - 2.5);
  assert.ok(nearHarborConsole(controls.position));
  camera.position.copy(controls.position); city.update(0, 0, controls.position, camera.position, camera);
  assert.equal(city.harbor.group.visible, true);
  const display = city.harbor.group.getObjectByName('Harbor conditions display');
  const version = display.material.map.version;
  for (const mode of ['风向示意', '航道示意', '潮位示意']) {
    assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, new RegExp(mode));
  }
  assert.ok(display.material.map.version > version);
  walkUntil(controls, 'KeyA', () => controls.position.x > site.x - 0.2);
  walkUntil(controls, 'KeyS', () => controls.position.z < site.entranceZ);
});

test('the nearby plot remains and both visible entrances have walkable corridors', () => {
  const { city } = fixture(), site = HARBOR_STATION, model = createHarborStation();
  const record = city.buildings.find((item) => item.type === 'harborStation');
  assert.ok(record); assert.equal(record.x, site.x); assert.equal(record.z, site.z); assert.equal(record.rotation, Math.PI);
  assert.ok(city.buildings.some((item) => item.x === 423.5 && item.z === 202.5 && item.type.startsWith('rowhouse')));
  assert.ok(record.obstacle.maxX < 397 && record.obstacle.minX > 365);
  model.group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model.group);
  assert.ok(bounds.min.x >= -model.width / 2 - 0.0001 && bounds.max.x <= model.width / 2 + 0.0001 && bounds.min.z >= -model.depth / 2 - 0.0001 && bounds.max.z <= model.depth / 2 + 0.0001 && bounds.max.y <= model.height + 0.0001, `model bounds ${bounds.min.toArray()} / ${bounds.max.toArray()}`);
  for (let z = site.entranceZ; z <= site.z; z += 0.15) assert.ok(isWalkable(site.x, z, fixed(city, site.x, z), city.limit), `front path blocked at ${z}`);
  for (let x = site.x; x <= site.x + 11.2; x += 0.15) assert.ok(isWalkable(x, site.z, fixed(city, x, site.z), city.limit), `side path blocked at ${x}`);
  for (const [x, z] of [[site.x + 6.5, site.z - 9.2], [site.x + 10.3, site.z + 5.8], [site.x + 5.5, site.z + 4]]) {
    assert.equal(isWalkable(x, z, fixed(city, x, z), city.limit), false, `missing collision at ${x}, ${z}`);
  }
});

test('the glass beside each entrance is solid while each opening is actually traversable', () => {
  const front = fixture(), site = HARBOR_STATION;
  front.controls.position.set(site.x + 6.5, 1.7, site.entranceZ); front.controls.state.yaw = Math.PI;
  key('keydown', 'KeyW'); for (let i = 0; i < 40; i += 1) front.controls.update(0.05); key('keyup', 'KeyW');
  assert.ok(front.controls.position.z < site.z - 9.4, 'walked through front glazing');
  const side = fixture(); side.controls.position.set(site.x + 11.2, 1.7, site.z); side.controls.state.yaw = Math.PI / 2;
  walkUntil(side.controls, 'KeyW', () => side.controls.position.x < site.x + 3);
  assert.ok(Math.abs(side.controls.position.z - site.z) < 0.1);
});

test('a walking player cannot clip through the front doorway frame', () => {
  const site = HARBOR_STATION;
  const front = fixture();
  front.controls.position.set(site.x - 2.2, 1.7, site.entranceZ); front.controls.state.yaw = Math.PI;
  key('keydown', 'KeyW'); for (let i = 0; i < 40; i += 1) front.controls.update(0.05); key('keyup', 'KeyW');
  assert.ok(front.controls.position.z < site.z - 9.4, 'walked through the front doorway frame');
});

test('a walking player cannot clip through the side doorway frame', () => {
  const site = HARBOR_STATION;
  const side = fixture();
  side.controls.position.set(site.x + 11.2, 1.7, site.z - 2.08); side.controls.state.yaw = Math.PI / 2;
  key('keydown', 'KeyW'); for (let i = 0; i < 40; i += 1) side.controls.update(0.05); key('keyup', 'KeyW');
  assert.ok(side.controls.position.x > site.x + 10.5, 'walked through the side doorway frame');
});

test('jumping respects the visible bench back', () => {
  const site = HARBOR_STATION;
  const bench = fixture();
  bench.controls.position.set(site.x - 5.8, 1.7, site.z - 6.6); bench.controls.state.yaw = Math.PI;
  assert.equal(bench.controls.jump(), true);
  for (let i = 0; i < 3; i += 1) bench.controls.update(0.05);
  key('keydown', 'KeyW'); bench.controls.update(0.05); key('keyup', 'KeyW');
  assert.ok(bench.controls.position.y - 1.7 > 0.95 && bench.controls.position.y - 1.7 < 1.15);
  assert.ok(bench.controls.position.z < site.z - 6.55, 'jumped through the bench back');
});

test('jumping respects raised miniature buildings', () => {
  const site = HARBOR_STATION;
  const model = fixture();
  model.controls.toggleView();
  model.controls.position.set(site.x + 8.61, 1.7, site.z + 3.7); model.controls.state.yaw = Math.PI / 2;
  assert.equal(model.controls.jump(), true);
  for (let i = 0; i < 5; i += 1) model.controls.update(0.05);
  key('keydown', 'KeyW'); for (let i = 0; i < 4; i += 1) model.controls.update(0.05); key('keyup', 'KeyW');
  assert.ok(model.controls.position.y - 1.7 > 1.2);
  assert.ok(model.controls.position.x > site.x + 7.9, 'jumped through a raised miniature building');
});

test('rain and flight landing respect the station roof while indoor flight can land', () => {
  const { city, camera, controls } = fixture(), site = HARBOR_STATION; city.toggleWeather();
  for (const [x, z, sheltered] of [[site.x, site.z, true], [site.x, site.z - 10, true], [site.x, site.z - 12.5, false]]) {
    camera.position.set(x, 1.7, z); city.update(0.5, 0.5, controls.position, camera.position, camera, camera.position);
    assert.equal(city.underRainRoof, sheltered, `incorrect rain shelter at ${x}, ${z}`);
  }
  assert.equal(controls.toggleFlight(), true); controls.position.set(site.x, 3.2, site.z);
  assert.equal(controls.toggleFlight(), true);
  assert.ok(Math.hypot(controls.position.x - site.x, controls.position.z - site.z) < 0.1, 'indoor landing moved away');
  assert.equal(controls.toggleFlight(), true); controls.position.set(site.x, 6.1 + 1.7, site.z);
  assert.equal(controls.toggleFlight(), true);
  assert.ok(!HARBOR_ROOFS.some((roof) => inRoof(controls.position.x, controls.position.z, roof) && roof.minY < 6.1 + 0.13), 'flight landed through roof');
});

test('flight map travel avoids the roof finish, side door beam and roof aerial', () => {
  const site = HARBOR_STATION, model = createHarborStation(); model.group.updateMatrixWorld(true);
  const roofRay = new THREE.Raycaster(new THREE.Vector3(3.7, 12, 0), new THREE.Vector3(0, -1, 0));
  const roofTop = roofRay.intersectObject(model.group, true)[0];
  assert.ok(roofTop && roofTop.point.y <= HARBOR_ROOFS[0].maxY + 0.001, 'roof collision does not reach its visible finish');
  for (const [x, z, eye] of [[site.x, site.z, 6.4], [site.x + 10.35, site.z, 5.5], [site.x - 7.9, site.z + 7, 8.6]]) {
    const { controls } = fixture(); controls.toggleFlight(); controls.position.set(site.x - 25, eye, z);
    assert.equal(controls.travelTo(x, z), true);
    assert.ok(!HARBOR_ROOFS.some((roof) => inRoof(controls.position.x, controls.position.z, roof) && eye + 0.13 >= roof.minY && eye - 1.7 <= roof.maxY), `flight entered roof structure at ${x}, ${z}`);
  }
});

test('walking navigation connects a nearby street to the station entrance', () => {
  const { city } = fixture(), site = HARBOR_STATION;
  const tracker = createNavigationTracker(createRoadRouter(city), city.districtAt);
  const destination = { x: site.entranceX, z: site.entranceZ }; tracker.setDestination(destination);
  const route = tracker.update(new THREE.Vector3(360, 1.7, 180), 'walk').route;
  assert.equal(route.ok, true, route.reason);
  assert.ok(Math.hypot(route.path.at(-1).x - destination.x, route.path.at(-1).z - destination.z) < 0.01);
  for (let i = 1; i < route.path.length; i += 1) {
    const a = route.path[i - 1], b = route.path[i], count = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25));
    for (let step = 0; step <= count; step += 1) {
      const x = THREE.MathUtils.lerp(a.x, b.x, step / count), z = THREE.MathUtils.lerp(a.z, b.z, step / count);
      assert.ok(isWalkable(x, z, fixed(city, x, z), city.limit), `route intersects a building at ${x}, ${z}`);
    }
  }
});

test('the coastal shop across from the harbor can be entered and exited while its door frame and furniture remain solid', () => {
  const { city, controls } = fixture();
  const shop = city.buildings.find((record) => record.x === 423.5 && record.z === 202.5 && record.type.startsWith('rowhouse'));
  assert.ok(shop, 'the coastal shop is missing');
  assert.equal(controls.travelTo(422.45, 191), true);
  assert.ok(Math.hypot(controls.position.x - 422.45, controls.position.z - 191) < 0.01, 'shop approach moved to a different location');
  controls.state.yaw = Math.PI;
  walkUntil(controls, 'KeyW', () => controls.position.z > 205.5);
  assert.ok(Math.abs(controls.position.x - 422.45) < 0.02, 'the center route drifted inside the shop');
  walkUntil(controls, 'KeyS', () => controls.position.z < 191.5);
  for (const x of [422.2, 422.75]) {
    controls.position.set(x, 1.7, 192); controls.state.yaw = Math.PI;
    key('keydown', 'KeyW'); for (let i = 0; i < 40; i += 1) controls.update(0.05); key('keyup', 'KeyW');
    assert.ok(controls.position.z < 193.5, `walked through the shop door frame at x=${x}`);
  }
  assert.equal(isWalkable(423.5, 200, fixed(city, 423.5, 200), city.limit), false, 'the shop counter is not solid');
});
