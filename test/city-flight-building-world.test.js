import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createControls } from '../src/city/controls.js';
import { PLAYER_RADIUS, isWalkable } from '../src/city/navigation.js';
import { MOSAIC_MARKET } from '../src/city/mosaic-market.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }),
  measureText: (text) => ({ width: text.length * 9 }) }, { get: (target, key) => key in target ? target[key] : noop, set: (target, key, value) => (target[key] = value, true) });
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
const scene = new THREE.Scene(), city = createCity(scene);
function fixture(theCity = city, theScene = scene) {
  globalThis.window = new Surface(); window.innerHeight = 800;
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), start = new Surface();
  camera.position.set(0, 1.7, 0);
  const controls = createControls({ canvas: new Surface(), camera, scene: theScene, city: theCity, intro: new Surface(), start,
    hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  assert.equal(controls.toggleFlight(), true);
  controls.state.horizontalFlight = true; controls.state.pitch = 0;
  return { controls, camera };
}
function key(type, code) {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function fly(controls, start, { yaw = 0, keys = [], vertical = 0, speed = 20, frames = 1, delta = 0.05 } = {}) {
  controls.clearInput(); controls.setVertical(vertical); controls.state.flySpeed = speed; controls.state.yaw = yaw;
  controls.position.set(...start);
  for (const code of keys) key('keydown', code);
  for (let i = 0; i < frames; i += 1) controls.update(delta);
  for (const code of keys) key('keyup', code);
  controls.setVertical(0);
  return controls.position.clone();
}
const local = (record, x, z) => {
  const direction = record.rotation === 0 ? 1 : -1;
  return [record.x + direction * x * record.scaleX, record.z + direction * z * record.scaleZ];
};
const worldFixture = fixture();
const worldWindow = window;

test('three styles of residential and hotel entrances remain open while facade walls block flight', () => {
  const { controls } = worldFixture;
  for (const type of ['residential', 'residentialGarden', 'residentialRiver', 'hotel', 'hotelHarbor', 'hotelPark']) {
    for (const rotation of [0, Math.PI]) {
      const record = city.buildings.find((item) => item.type === type && item.rotation === rotation && Math.abs(item.x) < 950 && Math.abs(item.z) < 950);
      assert.ok(record, `missing ${type} orientation ${rotation}`);
      const direction = rotation === 0 ? 1 : -1, y = 1.8;
      const entrance = local(record, 0, 12), expected = local(record, 0, 8);
      const through = fly(controls, [entrance[0], y, entrance[1]], { yaw: direction === 1 ? 0 : Math.PI, keys: ['KeyW'], frames: 4 });
      assert.ok(Math.hypot(through.x - expected[0], through.z - expected[1]) < 0.1, `${type} entrance blocked at ${through.toArray()}`);
      const wallStart = local(record, 5.5, 12);
      const blocked = fly(controls, [wallStart[0], y, wallStart[1]], { yaw: direction === 1 ? 0 : Math.PI, keys: ['KeyW'], frames: 4 });
      const localZ = (blocked.z - record.z) * direction / record.scaleZ;
      assert.ok(localZ > 9.5 + PLAYER_RADIUS / record.scaleZ, `${type} facade crossed at ${blocked.toArray()}`);
    }
  }
});

test('flight clears ordinary apartment furniture but does not pass through the apartment roof', () => {
  const { controls } = worldFixture;
  for (const type of ['residential', 'residentialGarden', 'residentialRiver']) for (const rotation of [0, Math.PI]) {
    const record = city.buildings.find((item) => item.type === type && item.rotation === rotation && Math.abs(item.x) < 950 && Math.abs(item.z) < 950);
    assert.ok(record);
    const direction = rotation === 0 ? 1 : -1, benchX = type === 'residentialRiver' ? -6.7 : 6.7;
    const start = local(record, benchX, -3), end = local(record, benchX, 1);
    const y = 1.7 + 1.43 * record.scaleY + 0.2;
    const above = fly(controls, [start[0], y, start[1]], { yaw: direction === 1 ? Math.PI : 0, keys: ['KeyW'], frames: 4 });
    assert.ok(Math.hypot(above.x - end[0], above.z - end[1]) < 0.1, `${type} clear air above bench blocked at ${above.toArray()}`);
    const down = fly(controls, [record.x, 60, record.z], { vertical: -1, speed: 120, frames: 8 });
    assert.ok(down.y >= 41.35 * record.scaleY + 1.7, `${type} crossed roof at ${down.y}`);
  }
});

test('flight passes AERO and RINSE doorways and blocks their glazing and roof', () => {
  const { controls } = worldFixture;
  for (const z of [517.5, 562.5]) {
    const entrance = fly(controls, [382.5, 2, z - 12.5], { yaw: Math.PI, keys: ['KeyW'], frames: 4 });
    assert.ok(Math.abs(entrance.z - (z - 8.5)) < 0.1, `entrance blocked at ${entrance.toArray()}`);
    const wall = fly(controls, [378, 2, z - 12.5], { yaw: Math.PI, keys: ['KeyW'], frames: 4 });
    assert.ok(wall.z < z - 9.2 - PLAYER_RADIUS, `glazing crossed at ${wall.toArray()}`);
    const roof = fly(controls, [382.5, 10, z], { vertical: -1, speed: 120, frames: 1 });
    assert.ok(roof.y > 7, `roof crossed at ${roof.toArray()}`);
  }
});

test('COURT entrance remains open while its glazed wall, roof and upper floor stop flight', () => {
  const { controls } = worldFixture;
  const entrance = fly(controls, [382.5,2,595], { yaw: Math.PI, keys: ['KeyW'], frames: 4 });
  assert.ok(Math.abs(entrance.z - 599) < 0.1, `entrance blocked at ${entrance.toArray()}`);
  const wall = fly(controls, [378,2,595], { yaw: Math.PI, keys: ['KeyW'], frames: 4 });
  assert.ok(wall.z < 607.5 - 9.2 - PLAYER_RADIUS, `glazing crossed at ${wall.toArray()}`);
  const roof = fly(controls, [382.5,30,607.5], { vertical: -1, speed: 120, frames: 2 });
  assert.ok(roof.y > 25.8, `residential tower roof crossed at ${roof.toArray()}`);
  const floor = fly(controls, [382.5,2,607.5], { vertical: 1, speed: 120, frames: 1 });
  assert.ok(floor.y < 3, `shared lounge floor crossed at ${floor.toArray()}`);
});

test('ordinary hotel balcony gaps remain usable while the railing still blocks flight', () => {
  const { controls } = worldFixture;
  for (const rotation of [0, Math.PI]) {
    const record = city.buildings.find((item) => item.type === 'hotelHarbor' && item.rotation === rotation && item.scaleX === 1 && Math.abs(item.x) < 950 && Math.abs(item.z) < 950);
    assert.ok(record);
    const direction = rotation === 0 ? 1 : -1, eye = 8.24 * record.scaleY + 1.85;
    const start = local(record, 4.6, -8.65);
    const along = fly(controls, [start[0], eye, start[1]], { yaw: direction === 1 ? -Math.PI / 2 : Math.PI / 2, keys: ['KeyW'], speed: 3 });
    assert.ok(Math.abs(along.x - (start[0] + direction * 0.15)) < 0.01, `open balcony blocked at ${along.toArray()}`);
    const towardRail = fly(controls, [start[0], eye, start[1]], { yaw: direction === 1 ? 0 : Math.PI, keys: ['KeyW'], speed: 20 });
    const localZ = (towardRail.z - record.z) * direction / record.scaleZ;
    assert.ok(localZ > -9.2 + PLAYER_RADIUS, `balcony railing crossed at ${towardRail.toArray()}`);
  }
});

test('raising first-person flight under a low ceiling rejects the third-person switch', () => {
  const ceiling = { minX: -5, maxX: 5, minZ: -5, maxZ: 5, minY: 1.2, maxY: 1.25, cameraMinY: 1.2, cameraMaxY: 1.25,
    flightMaxY: 1.25, kind: 'building', flightSweep: true };
  const boxes = [], simpleScene = new THREE.Scene();
  const simpleCity = { hour: 12, limit: 1079, obstacles: boxes, pedestrianObstacles: [], traffic: { vehicles: [] },
    railService: { tryBoard: () => null }, busService: { tryBoard: () => null }, lifts: [{ interact: () => null }],
    basketball: { interact: () => null, drop: noop }, lightArt: { interact: () => null }, arcade: { interact: () => null },
    showroom: { interact: () => null }, library: { interact: () => null }, groundHeight: () => 0,
    nearbyObstacles: () => boxes, nearbyLayerObstacles: () => [ceiling], addDynamicObstacle: (box) => boxes.push(box) };
  const { controls } = fixture(simpleCity, simpleScene);
  controls.position.set(0, 0.5, 0);
  assert.equal(controls.toggleView(), false);
  assert.equal(controls.state.view, 'first');
  assert.equal(controls.position.y, 0.5);
  assert.match(controls.state.driveNotice, /空间不足/);
  controls.position.set(6, 0.5, 0);
  controls.toggleView();
  assert.equal(controls.state.view, 'third');
  assert.ok(controls.position.y >= 1.7);
  assert.equal(controls.state.driveNotice, '');
});

const mosaicWorld = (x, y, z) => [MOSAIC_MARKET.x - x, y, MOSAIC_MARKET.z - z];
const mosaicLocal = (position) => ({ x: MOSAIC_MARKET.x - position.x, y: position.y, z: MOSAIC_MARKET.z - position.z });
const mosaicFly = (controls, start, options) => mosaicLocal(fly(controls, mosaicWorld(...start), options));

test('MOSAIC flight preserves the doorway while blocking its posts, glazing and shelf edges', () => {
  globalThis.window = worldWindow;
  const { controls } = worldFixture;
  const entry = mosaicFly(controls, [2.1, 2, 10.5], { yaw: Math.PI, keys: ['KeyW'], frames: 4 });
  assert.ok(Math.abs(entry.z - 6.5) < 0.02, `doorway blocked: ${JSON.stringify(entry)}`);
  const exit = mosaicFly(controls, [2.1, 2, 6.5], { yaw: 0, keys: ['KeyW'], frames: 4 });
  assert.ok(Math.abs(exit.z - 10.5) < 0.02, `doorway exit blocked: ${JSON.stringify(exit)}`);
  const post = mosaicFly(controls, [2.25, 2, 10.5], { yaw: Math.PI, keys: ['KeyW'], speed: 30 });
  assert.ok(post.x < 2.2 && post.z < 10 && isWalkable(post.x, post.z, [{ minX: 2.54, maxX: 2.66, minZ: 9.1, maxZ: 9.3 }], 100), `door post crossed: ${JSON.stringify(post)}`);
  const glass = mosaicFly(controls, [5.9, 2, 10.5], { yaw: Math.PI, keys: ['KeyW'], speed: 50 });
  assert.ok(glass.z > 9.7, `glazing crossed: ${JSON.stringify(glass)}`);
  const cold = mosaicFly(controls, [-5.1, 2, -6], { yaw: Math.PI, keys: ['KeyW'], speed: 30 });
  assert.ok(cold.z > -6.74 && isWalkable(cold.x, cold.z, [{ minX: -5.135, maxX: -5.065, minZ: -7.15, maxZ: -7.07 }], 100), `chilled bar crossed: ${JSON.stringify(cold)}`);
  const grow = mosaicFly(controls, [2.95, 2, -6], { yaw: Math.PI, keys: ['KeyW'], speed: 30 });
  assert.ok(grow.z > -6.71, `growing rack bar crossed: ${JSON.stringify(grow)}`);
  const shelf = mosaicFly(controls, [6.5, 2, -1.5], { yaw: Math.PI / 2, keys: ['KeyW'] });
  assert.ok(shelf.x < 6.75 && isWalkable(shelf.x, shelf.z, [{ minX: 7.09, maxX: 7.15, minZ: -6.75, maxZ: 3.75 }], 100), `shelf trim crossed: ${JSON.stringify(shelf)}`);
});

test('MOSAIC flight blocks ceiling lights and roof while leaving aisles and open air usable', () => {
  globalThis.window = worldWindow;
  const { controls } = worldFixture;
  for (const x of [-6, -2, 2, 6]) for (const z of [-5.8, 0, 5.8]) {
    const light = mosaicFly(controls, [x, 4.8, z], { vertical: 1 });
    assert.ok(light.y > 5.08 && light.y + 0.2 <= 5.2925, `ceiling light crossed at ${x},${z}: ${light.y}`);
  }
  const gap = mosaicFly(controls, [0, 4.8, 5.8], { vertical: 1, speed: 8 });
  assert.ok(Math.abs(gap.y - 5.2) < 0.01, `gap between lights blocked: ${gap.y}`);
  const canopy = mosaicFly(controls, [0, 3.2, 9.75], { vertical: 1 });
  assert.ok(canopy.y + 0.2 <= 3.6225 && canopy.y > 3.4, `canopy light crossed: ${canopy.y}`);
  const roof = mosaicFly(controls, [0, 10, -8], { vertical: -1, speed: 120 });
  assert.ok(roof.y > 7.63 && roof.y < 7.64, `roof crossed: ${roof.y}`);
  const above = mosaicFly(controls, [-1, 3.2, -2.5], { yaw: Math.PI / 2, keys: ['KeyW'], frames: 2 });
  assert.ok(Math.abs(above.x - 1) < 0.02, `space over produce island blocked: ${JSON.stringify(above)}`);
  for (const x of [-3.8, 3.8]) {
    const aisle = mosaicFly(controls, [x, 2, 0], { yaw: Math.PI, keys: ['KeyW'], frames: 6 });
    assert.ok(Math.abs(aisle.z + 6) < 0.02, `aisle ${x} blocked: ${JSON.stringify(aisle)}`);
  }
});

test('MOSAIC flight map placement and third-person camera respect obstacles and openings', () => {
  globalThis.window = worldWindow;
  const { controls, camera } = worldFixture;
  for (const [x, y, z, blocked] of [[0, 2, 8, false], [2.56, 2, 9.2, true], [-6, 5.12, 5.8, true], [0, 3.3, -2.5, false]]) {
    const [wx, , wz] = mosaicWorld(x, y, z);
    assert.equal(controls.travelTo(wx, wz, y), true);
    const distance = Math.hypot(controls.position.x - wx, controls.position.z - wz);
    assert.ok(blocked ? distance > 0.1 : distance < 0.02, `map position ${x},${y},${z}: ${distance}`);
  }
  controls.position.set(...mosaicWorld(-5.9, 2.5, 7));
  controls.state.yaw = Math.PI; controls.state.pitch = 0; controls.state.followDistance = 5;
  controls.toggleView(); controls.update(0);
  assert.equal(controls.state.view, 'third');
  assert.ok(camera.position.z >= MOSAIC_MARKET.z - 9.2 + 0.3, `camera crossed glass: ${camera.position.toArray()}`);
  controls.toggleView();
});
