import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { AQUA_HOUSE, AQUA_ROOFS, createAquaHouse, nearAquaConsole } from '../src/city/aqua-house.js';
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
function underRoof(x, z, roof) {
  return x >= roof.minX && x <= roof.maxX && z >= roof.minZ && z <= roof.maxZ;
}

test('the visible entrance leads to the console and back to the street', () => {
  const { city, camera, controls } = fixture(), site = AQUA_HOUSE;
  const place = cityPlaces(city).find(([name]) => name === '栖林社区·AQUA 雨水循环站入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1, 3)), true); controls.state.yaw = 0;
  walkUntil(controls, 'KeyW', () => controls.position.z < site.z - 4.1);
  walkUntil(controls, 'KeyD', () => controls.position.x > site.x + 1.15);
  assert.ok(nearAquaConsole(controls.position));
  camera.position.copy(controls.position); city.update(0, 0, controls.position, camera.position, camera);
  assert.equal(city.aqua.group.visible, true);
  const fills = []; city.aqua.group.traverse((object) => { if (object.name === 'Aqua water level') fills.push(object); });
  assert.equal(fills.length, 3); const initial = fills.map((mesh) => mesh.scale.y);
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /过滤/);
  assert.notDeepEqual(fills.map((mesh) => mesh.scale.y), initial);
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /灌溉/);
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /集水/);
  assert.deepEqual(fills.map((mesh) => mesh.scale.y), initial);
  walkUntil(controls, 'KeyA', () => controls.position.x < site.x + 0.1);
  walkUntil(controls, 'KeyS', () => controls.position.z > site.entranceZ);
  assert.ok(Math.abs(controls.position.y - 1.7) < 0.01);
});

test('the facade, equipment and adjacent home have matching collisions', () => {
  const { city } = fixture(), site = AQUA_HOUSE, building = createAquaHouse();
  building.group.updateMatrixWorld(true);
  const entrance = new THREE.Raycaster(new THREE.Vector3(0, 1.7, 3), new THREE.Vector3(0, 0, -1)).intersectObject(building.group, true)[0];
  assert.ok(entrance && entrance.distance > 8, `visible entrance blocked by ${entrance?.object.name}`);
  const windowHit = new THREE.Raycaster(new THREE.Vector3(2.2, 1.7, 3), new THREE.Vector3(0, 0, -1)).intersectObject(building.group, true)[0];
  assert.equal(windowHit?.object.name, 'Aqua front glass');
  for (const y of [3.05, 3.45]) {
    const origin = new THREE.Vector3(0, 1.7, -4.3), target = new THREE.Vector3(0, y, -9.1);
    const hit = new THREE.Raycaster(origin, target.sub(origin).normalize()).intersectObject(building.group, true)[0];
    assert.equal(hit?.object.name, 'Aqua process diagram', `process sign is obscured by ${hit?.object.name}`);
  }
  const obstacles = (x, z) => city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'pedestrian'].includes(box.kind));
  assert.equal(isWalkable(site.x, site.z, obstacles(site.x, site.z), city.limit), true);
  assert.equal(isWalkable(site.x + 2.6, site.z, obstacles(site.x + 2.6, site.z), city.limit), false);
  assert.equal(isWalkable(site.x + 3.05, site.z - 5.1, obstacles(site.x + 3.05, site.z - 5.1), city.limit), false);
  assert.equal(isWalkable(site.x + 18, site.z - 6, obstacles(site.x + 18, site.z - 6), city.limit), true);
  assert.equal(isWalkable(site.x + 21.9, site.z - 6, obstacles(site.x + 21.9, site.z - 6), city.limit), false);
});

test('a walking player cannot pass through the glass or the side wall', () => {
  const { controls } = fixture(), site = AQUA_HOUSE;
  controls.toggleView(); controls.state.yaw = 0;
  controls.position.set(site.x + 2.6, 1.7, site.z + 3);
  key('keydown', 'KeyW');
  for (let tick = 0; tick < 30; tick += 1) controls.update(0.05);
  key('keyup', 'KeyW');
  assert.ok(controls.position.z > site.z + 0.35, 'walked through the front glass');
  controls.position.set(site.x, 1.7, site.z - 2);
  key('keydown', 'KeyD');
  for (let tick = 0; tick < 30; tick += 1) controls.update(0.05);
  key('keyup', 'KeyD');
  assert.ok(controls.position.x < site.x + 3.6, 'walked through the side wall');
});

test('closing flight with the body across either roof cannot drop through it', () => {
  for (const [dx, dz, feet] of [[0, -5, 2], [0, 0.7, 1.42], [0, -5, 3.75], [0, -5, 8]]) {
    const { controls } = fixture(), site = AQUA_HOUSE;
    assert.equal(controls.toggleFlight(), true);
    controls.position.set(site.x + dx, feet + 1.7, site.z + dz);
    const landed = controls.toggleFlight();
    if (!landed && feet === 3.75) { assert.equal(controls.state.mode, 'fly'); continue; }
    assert.equal(landed, true);
    const fromBelow = AQUA_ROOFS.some((roof) => underRoof(site.x + dx, site.z + dz, roof) && feet + 0.915 < roof.minY && feet + 1.83 > roof.minY);
    if (fromBelow) {
      assert.ok(Math.hypot(controls.position.x - site.x - dx, controls.position.z - site.z - dz) < 1e-6, 'head should move down out of the ceiling in place');
      assert.ok(Math.abs(controls.position.y - 1.7) < 1e-6);
    } else {
      assert.ok(!AQUA_ROOFS.some((roof) => underRoof(controls.position.x, controls.position.z, roof)),
        `flight dropped through a roof to ${controls.position.toArray()}`);
    }
  }
});

test('flight map travel cannot place the player inside the roof enclosure', () => {
  const { controls } = fixture(), site = AQUA_HOUSE;
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(site.x + 15, 5, site.z - 5);
  assert.equal(controls.travelTo(site.x, site.z - 5), true);
  assert.ok(!AQUA_ROOFS.some((roof) => underRoof(controls.position.x, controls.position.z, roof)));
  assert.equal(controls.position.y, 5);
  controls.position.set(site.x + 15, 5.75, site.z + 1.48);
  assert.equal(controls.travelTo(site.x, site.z + 1.48), true);
  assert.equal(underRoof(controls.position.x, controls.position.z, AQUA_ROOFS[2]), false, 'flight entered the entrance sign');
});

test('normal indoor jumps land safely under the ceiling', () => {
  const { city, camera, controls } = fixture(), site = AQUA_HOUSE;
  controls.position.set(site.x, 1.7, site.z - 4); controls.toggleView();
  camera.position.copy(controls.position); city.update(0, 0, controls.position, camera.position, camera);
  assert.equal(controls.jump(), true); let highest = 0;
  for (let tick = 0; tick < 150 && controls.state.jumping; tick += 1) {
    controls.update(0.02); highest = Math.max(highest, controls.position.y + 0.13);
  }
  assert.equal(controls.state.jumping, false);
  assert.ok(Math.abs(controls.position.y - 1.7) < 0.01 && highest < 3.8);
});

test('the station shelters rain and its activity follows district loading', () => {
  const { city, camera, controls } = fixture(), site = AQUA_HOUSE; city.toggleWeather();
  for (const [x, z, sheltered] of [[site.x, site.z - 4, true], [site.x, site.z + 0.7, true], [site.x, site.z + 4, false]]) {
    camera.position.set(x, 1.7, z); city.update(0.5, 0.5, controls.position, camera.position, camera, camera.position);
    assert.equal(city.underRainRoof, sheltered, `wrong shelter at ${x}, ${z}`);
  }
  camera.position.set(site.x, 1.7, site.z - 4); city.update(1, 0.5, controls.position, camera.position, camera, camera.position);
  assert.equal(city.aqua.group.visible, true);
  camera.position.set(10.5, 1.7, 35); city.update(2, 0.5, controls.position, camera.position, camera, camera.position);
  assert.equal(city.aqua.group.visible, false);
});

test('the mapped entrance connects to the street without crossing buildings', () => {
  const { city } = fixture(), site = AQUA_HOUSE;
  const tracker = createNavigationTracker(createRoadRouter(city), city.districtAt);
  const destination = { x: site.entranceX, z: site.entranceZ }; tracker.setDestination(destination);
  const route = tracker.update(new THREE.Vector3(-585, 1.7, -855), 'walk').route;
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
