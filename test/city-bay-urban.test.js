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
const center = (box) => ({ x: (box.minX + box.maxX) / 2, z: (box.minZ + box.maxZ) / 2 });
function key(type, code) {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function walkUntil(code, arrived) {
  key('keydown', code);
  for (let i = 0; i < 350 && !arrived(); i += 1) {
    controls.update(0.05);
    assert.notEqual(city.groundHeight(controls.position.x, controls.position.z), null, 'the player stepped into water');
  }
  key('keyup', code);
  assert.ok(arrived(), `walk was blocked at ${controls.position.toArray()}`);
}

test('both new places can be entered and left on foot, while their walls remain solid', () => {
  for (const [name, entry, innerZ, outerZ] of [
    ['海屿生态湾·微出行展厅', city.map.bayMobility, -400, -388],
    ['海屿生态湾·潮桌咖啡', city.map.bayCafe, -400, -386],
  ]) {
    const place = cityPlaces(city).find(([label]) => label === name);
    assert.deepEqual(place.slice(1, 3), [entry.x, entry.z]);
    assert.equal(controls.travelTo(entry.x, entry.z), true);
    controls.state.yaw = 0;
    walkUntil('KeyW', () => controls.position.z < innerZ);
    walkUntil('KeyS', () => controls.position.z > outerZ);
  }
  for (const [x, z] of [[853, -401], [857, -393], [887, -401], [891, -391]]) {
    assert.equal(isWalkable(x, z, fixed(x, z), city.limit), false, `wall is passable at ${x}, ${z}`);
  }
});

test('walking navigation joins the existing main path and reaches both shops and the coastal center', () => {
  const router = createRoadRouter(city), origin = { x: 405, z: -450 }, centerEntry = city.map.bayCoastCenter;
  for (const entry of [city.map.bayMobility, city.map.bayCafe]) for (const [from, to] of [[origin, entry], [entry, origin], [centerEntry, entry], [entry, centerEntry]]) {
    const route = router.route(from, to, 'walk');
    assert.ok(route.ok, route.reason);
    assert.ok(route.start.distance < 0.1 && route.end.distance < 0.1, 'a waypoint snapped off its path');
    assert.ok(route.path.some(({ x, z }) => Math.hypot(x - 820, z + 370) < 0.1), 'the route missed the shared main-path junction');
    for (let i = 1; i < route.path.length; i += 1) {
      const a = route.path[i - 1], b = route.path[i], count = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.5));
      for (let j = 0; j <= count; j += 1) {
        const x = THREE.MathUtils.lerp(a.x, b.x, j / count), z = THREE.MathUtils.lerp(a.z, b.z, j / count);
        assert.notEqual(city.groundHeight(x, z), null, `route crossed water at ${x}, ${z}`);
        assert.ok(isWalkable(x, z, fixed(x, z), city.limit), `route crossed an obstacle at ${x}, ${z}`);
      }
    }
  }
});

test('floors follow the terrain and roofs shelter each interior', () => {
  scene.updateMatrixWorld(true);
  const terrain = scene.getObjectByName('Bay Island walkable terrain'), ray = new THREE.Raycaster();
  for (const [name, locations] of [
    ['Bay mobility hub floor', [[854, -407], [860, -401], [869, -394]]],
    ['Bay terrace cafe floor', [[888, -407], [898, -401], [907, -394]]],
    ['Bay quarter central walk', [[825, -370], [850, -370], [880, -370], [900, -370]]],
    ['Bay quarter mobility approach', [[862, -375], [862, -385], [862, -392]]],
    ['Bay quarter cafe approach', [[898, -375], [898, -385], [898, -390]]],
  ]) {
    const pavement = scene.getObjectByName(name);
    for (const [x, z] of locations) {
      ray.set(new THREE.Vector3(x, 100, z), new THREE.Vector3(0, -1, 0));
      const visible = ray.intersectObject(pavement)[0], land = ray.intersectObject(terrain)[0];
      assert.ok(visible && land && visible.point.y - land.point.y > 0.005 && visible.point.y - land.point.y < 0.12, `${name} intersects or floats above terrain at ${x}, ${z}`);
    }
  }
  city.toggleWeather();
  for (const [x, z] of [[862, -400], [898, -400], [898, -388]]) {
    assert.equal(city.walkSurface(x, z, city.groundHeight(x, z) + 8), null, 'a roof became a walkable floor');
    const inside = new THREE.Vector3(x, city.groundHeight(x, z) + 1.7, z);
    camera.position.copy(inside);
    for (let i = 0; i < 5; i += 1) city.update(i * 0.1, 0.1, inside, camera.position, camera);
    assert.equal(city.underRainRoof, true, `roof did not shelter ${x}, ${z}`);
  }
  const outside = new THREE.Vector3(880, city.groundHeight(880, -370) + 1.7, -370);
  camera.position.copy(outside); city.update(1, 0.1, outside, camera.position, camera);
  assert.equal(city.underRainRoof, false, 'an open walk was sheltered');
});

test('real visitors reach and leave both shops and avoid the existing main-path visitors', () => {
  const visitorScene = new THREE.Scene(), visitorCity = createCity(visitorScene), view = new THREE.PerspectiveCamera();
  const observer = new THREE.Vector3(845, visitorCity.groundHeight(845, -377) + 1.7, -377);
  view.position.copy(observer);
  const endpoints = [[862, -400], [897, -401]], reached = [new Map(), new Map()], departed = [new Set(), new Set()];
  const oldVisitors = new Set(), shopVisitors = new Set();
  let closest = Infinity;
  for (let tick = 0; tick < 6000 && !(departed.every((visitors) => visitors.size) && closest < 5); tick += 1) {
    visitorCity.update(tick * 0.1, 0.1, observer, view.position, view);
    const local = visitorCity.pedestrianObstacles.filter((person) => {
      const { x, z } = center(person); return x > 814 && x < 914 && z > -412 && z < -348;
    });
    for (const person of local) {
      const { x, z } = center(person);
      assert.notEqual(visitorCity.groundHeight(x, z), null, 'visitor stepped into water');
      const obstacles = visitorCity.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));
      assert.ok(isWalkable(x, z, obstacles, visitorCity.limit), `visitor crossed a wall or fixture at ${x}, ${z}`);
      if (Math.abs(x - 820) < 1 && z > -360 && z < -348) oldVisitors.add(person);
      if (x > 835 && z > -373 && z < -367) shopVisitors.add(person);
      endpoints.forEach(([ex, ez], index) => {
        if (Math.hypot(x - ex, z - ez) < 0.15) reached[index].set(person, (reached[index].get(person) || 0) + 1);
        if (reached[index].has(person) && z > -389) departed[index].add(person);
      });
    }
    for (let i = 0; i < local.length; i += 1) for (let j = i + 1; j < local.length; j += 1) {
      const a = local[i], b = local[j], pa = center(a), pb = center(b);
      assert.ok(!(a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ), 'two pedestrians overlapped');
      if ((oldVisitors.has(a) && shopVisitors.has(b)) || (oldVisitors.has(b) && shopVisitors.has(a))) {
        if (Math.hypot(pa.x - 820, pa.z + 370) < 12 && Math.hypot(pb.x - 820, pb.z + 370) < 12) closest = Math.min(closest, Math.hypot(pa.x - pb.x, pa.z - pb.z));
      }
    }
  }
  for (let i = 0; i < endpoints.length; i += 1) {
    assert.ok([...reached[i].values()].some((ticks) => ticks >= 20), `no visitor paused at shop ${i}`);
    assert.ok(departed[i].size, `no visitor left shop ${i}`);
  }
  assert.ok(closest < 5, `new and existing visitors never met at the junction (closest ${closest})`);
});
