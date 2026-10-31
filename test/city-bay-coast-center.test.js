import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createControls } from '../src/city/controls.js';
import { createRoadRouter } from '../src/city/road-routing.js';
import { cityPlaces } from '../src/city/city-places.js';
import { isWalkable } from '../src/city/navigation.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (value) => ({ width: value.length * 9 }) }, {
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
const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(), start = new Surface(), canvas = new Surface();
canvas.requestPointerLock = noop;
const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
start.dispatchEvent(new Event('click')); controls.update(0);
const fixed = (x, z) => city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));
function key(type, code) {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function walkUntil(code, arrived) {
  key('keydown', code);
  for (let i = 0; i < 350 && !arrived(); i += 1) {
    controls.update(0.05);
    assert.notEqual(city.groundHeight(controls.position.x, controls.position.z), null, 'the visitor stepped into water');
  }
  key('keyup', code);
  assert.ok(arrived(), `walk was blocked at ${controls.position.toArray()}`);
}

test('a visitor can enter from the west, reach the shore boardwalk and return through both doors', () => {
  const place = cityPlaces(city).find(([name]) => name === '海屿生态湾·海岸访客中心');
  assert.deepEqual(place.slice(1, 3), [858, -300]);
  assert.equal(controls.travelTo(place[1], place[2]), true);
  controls.state.yaw = -Math.PI / 2;
  walkUntil('KeyW', () => controls.position.x > 874);
  controls.state.yaw = 0;
  walkUntil('KeyS', () => controls.position.z > -268);
  walkUntil('KeyW', () => controls.position.z < -299);
  controls.state.yaw = -Math.PI / 2;
  walkUntil('KeyS', () => controls.position.x < 859);
  for (const [x, z] of [[861, -305], [875, -309], [889, -300], [869, -291]]) {
    assert.equal(isWalkable(x, z, fixed(x, z), city.limit), false, `the wall is passable at ${x},${z}`);
  }
  for (const [x, z] of [[861, -300], [875, -291], [875, -300]]) {
    assert.equal(isWalkable(x, z, fixed(x, z), city.limit), true, `the entrance is blocked at ${x},${z}`);
  }
});

test('the new paths, interior ground and shelter agree with real city navigation', () => {
  const router = createRoadRouter(city), entry = city.map.bayCoastCenter;
  const origin = { x: 405, z: -450 }, shore = city.map.baySouthShore;
  for (const [from, to] of [[origin, entry], [entry, origin], [shore, entry], [entry, shore]]) {
    const route = router.route(from, to, 'walk');
    assert.ok(route.ok, route.reason);
    assert.ok(route.start.distance < 0.1 && route.end.distance < 0.1, 'a waypoint snapped off its path');
    for (let i = 1; i < route.path.length; i += 1) {
      const a = route.path[i - 1], b = route.path[i], count = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.5));
      for (let j = 0; j <= count; j += 1) {
        const x = THREE.MathUtils.lerp(a.x, b.x, j / count), z = THREE.MathUtils.lerp(a.z, b.z, j / count);
        assert.notEqual(city.groundHeight(x, z), null, `route crossed water at ${x},${z}`);
        assert.ok(isWalkable(x, z, fixed(x, z), city.limit), `route crossed an obstacle at ${x},${z}`);
      }
    }
  }
  scene.updateMatrixWorld(true);
  const floor = scene.getObjectByName('Bay visitor center floor'), ray = new THREE.Raycaster();
  for (const [x, z] of [[864, -300], [875, -300], [885, -298]]) {
    ray.set(new THREE.Vector3(x, 100, z), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObject(floor)[0];
    assert.ok(hit && Math.abs(hit.point.y - city.groundHeight(x, z)) < 0.12, `floor and ground differ at ${x},${z}`);
  }
  const terrain = scene.getObjectByName('Bay Island walkable terrain');
  for (const [name, locations] of [
    ['Bay visitor center floor', [[863, -307], [870, -300], [875, -292], [885, -297], [888, -308]]],
    ['Bay visitor center west walk', [[825, -300], [840, -300], [857, -300]]],
    ['Bay visitor center shore walk', [[875, -287], [875, -278], [875, -268]]],
    ['Bay visitor center boardwalk extension', [[859, -265], [868, -265], [879, -265]]],
  ]) {
    const pavement = scene.getObjectByName(name);
    for (const [x, z] of locations) {
      ray.set(new THREE.Vector3(x, 100, z), new THREE.Vector3(0, -1, 0));
      const visible = ray.intersectObject(pavement)[0], land = ray.intersectObject(terrain)[0];
      assert.ok(visible && land && visible.point.y - land.point.y > 0.005 && visible.point.y - land.point.y < 0.12, `${name} intersects or floats above the terrain at ${x},${z}`);
    }
  }
  assert.equal(city.walkSurface(875, -300, city.groundHeight(875, -300) + 8), null, 'the visitor center roof became a walkable floor');
  const inside = new THREE.Vector3(875, city.groundHeight(875, -300) + 1.7, -300);
  camera.position.copy(inside); city.toggleWeather();
  for (let i = 0; i < 5; i += 1) city.update(i * 0.1, 0.1, inside, camera.position, camera);
  assert.equal(city.underRainRoof, true, 'the visitor center roof does not shelter visitors');
  const outside = new THREE.Vector3(851, city.groundHeight(851, -300) + 1.7, -300);
  camera.position.copy(outside); city.update(1, 0.1, outside, camera.position, camera);
  assert.equal(city.underRainRoof, false, 'the roof shelters the open approach');
});

test('visitors can reach the tidal exhibit and cycle the simulated water without blocking either entrance', () => {
  const place = cityPlaces(city).find(([name]) => name === '海屿生态湾·海岸访客中心');
  assert.equal(controls.travelTo(place[1], place[2]), true);
  controls.state.yaw = -Math.PI / 2;
  walkUntil('KeyW', () => controls.position.x > 881.5);
  controls.state.yaw = 0;
  walkUntil('KeyW', () => controls.position.z < -304.8);
  controls.state.yaw = -Math.PI / 2;
  walkUntil('KeyW', () => controls.position.x > 883.3);
  assert.match(city.bayCoastCenter.hint(controls.position), /潮汐沙盘/);
  const water = scene.getObjectByName('Tide exhibit water');
  const buoy = scene.getObjectByName('Tide exhibit floating buoy');
  const low = water.position.y;
  key('keydown', 'KeyE'); key('keyup', 'KeyE');
  assert.match(controls.state.driveNotice, /中潮/);
  const middle = water.position.y;
  assert.ok(middle > low);
  assert.ok(Math.abs(buoy.position.y - middle - 0.055) < 1e-8);
  key('keydown', 'KeyE'); key('keyup', 'KeyE');
  assert.match(controls.state.driveNotice, /高潮/);
  assert.ok(water.position.y > middle);
  assert.ok(Math.abs(buoy.position.y - water.position.y - 0.055) < 1e-8);
  key('keydown', 'KeyE'); key('keyup', 'KeyE');
  assert.match(controls.state.driveNotice, /低潮/);
  assert.equal(water.position.y, low);
  const exhibit = scene.getObjectByName('TIDELINE tidal landscape exhibit');
  scene.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(exhibit);
  assert.ok(bounds.min.x >= 884.9 && bounds.max.x <= 888.3 && bounds.min.z >= -306.65 && bounds.max.z <= -303.35, 'the exhibit extends beyond its collidable table');
  const target = buoy.localToWorld(new THREE.Vector3(0, 0.1, 0));
  const view = target.sub(controls.position).normalize();
  const firstOpaque = new THREE.Raycaster(controls.position, view).intersectObject(exhibit, true)
    .find((hit) => !hit.object.material.transparent);
  assert.equal(firstOpaque?.object.parent, buoy, 'the exhibit frame obscures the buoy from the walking position');
  controls.state.yaw = 0;
  walkUntil('KeyS', () => controls.position.z > -299.5);
  controls.state.yaw = -Math.PI / 2;
  walkUntil('KeyS', () => controls.position.x < 859);
});
