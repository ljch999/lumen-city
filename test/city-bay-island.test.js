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
canvas.requestPointerLock = noop; camera.position.set(430, 1.7, -450);
const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
start.dispatchEvent(new Event('click')); controls.update(0);
const fixed = (x, z) => city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));
function key(type, code) {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function walk(code, steps) {
  key('keydown', code);
  for (let i = 0; i < steps; i += 1) {
    controls.update(0.05);
    assert.notEqual(city.groundHeight(controls.position.x, controls.position.z), null, 'walk entered water');
  }
  key('keyup', code);
}

test('terrain and bridge have real surfaces, safe shores, and matching height', () => {
  scene.updateMatrixWorld(true);
  const island = scene.getObjectByName('Bay Island coastal district');
  const terrain = island.getObjectByName('Bay Island walkable terrain');
  const bridge = island.getObjectByName('Bay Island bridge deck');
  const ray = new THREE.Raycaster();
  for (const [x, z, mesh] of [[500, -450, bridge], [610, -450, bridge], [710, -380, terrain], [820, -450, terrain], [950, -350, terrain], [650, -500, terrain], [990, -540, terrain], [650, -300, terrain]]) {
    ray.set(new THREE.Vector3(x, 100, z), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObject(mesh)[0];
    assert.ok(hit, `missing visible ground at ${x},${z}`);
    assert.ok(Math.abs(hit.point.y - city.groundHeight(x, z)) < 0.1, `physical and visible ground differ at ${x},${z}`);
  }
  for (const [x, z] of [[500, -470], [620, -470], [632, -598], [1008, -598], [1020, -450]]) {
    assert.equal(city.groundHeight(x, z), null, `sea became land at ${x},${z}`);
  }
  for (const [x, z] of [[1008, -590], [632, -250]]) {
    ray.set(new THREE.Vector3(x, 100, z), new THREE.Vector3(0, -1, 0));
    assert.equal(city.groundHeight(x, z), null);
    assert.equal(ray.intersectObject(terrain).length, 0, `visible land extends into water at ${x},${z}`);
  }
  ray.set(new THREE.Vector3(500, 100, -460.3), new THREE.Vector3(0, -1, 0));
  const sidewalk = ray.intersectObject(island, true)[0];
  assert.ok(sidewalk && Math.abs(sidewalk.point.y - city.groundHeight(500, -460.3)) < 0.1, 'a bridge support protrudes into the sidewalk');
  assert.ok(isWalkable(500, -450, fixed(500, -450), city.limit));
  assert.equal(isWalkable(500, -461.7, fixed(500, -461.7), city.limit), false, 'bridge rail has no collision');
});

test('the coast on the map, terrain and actual footing agree around the island', () => {
  scene.updateMatrixWorld(true);
  const island = scene.getObjectByName('Bay Island coastal district');
  const terrain = island.getObjectByName('Bay Island walkable terrain');
  const ray = new THREE.Raycaster();
  const coast = city.map.bayCoast;
  for (let i = 0; i < coast.length; i += 4) {
    const a = coast[i], b = coast[(i + 1) % coast.length], dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
    const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, nx = -dz / length, nz = dx / length;
    if (x < 634 && Math.abs(z + 450) < 15) continue; // The bridge meets the coast here.
    for (const [side, expected] of [[1, true], [-1, false]]) {
      const px = x + nx * side * 0.5, pz = z + nz * side * 0.5;
      ray.set(new THREE.Vector3(px, 100, pz), new THREE.Vector3(0, -1, 0));
      const hit = ray.intersectObject(terrain)[0], height = city.groundHeight(px, pz);
      assert.equal(height !== null, expected, `footing differs from the map at ${px},${pz}`);
      assert.equal(Boolean(hit), expected, `terrain differs from the map at ${px},${pz}`);
      if (hit) assert.ok(Math.abs(hit.point.y - height) < 0.1, `terrain height differs at ${px},${pz}`);
    }
  }
  const trees = island.children.find((object) => object.name === 'Bay Island broadleaf trees');
  assert.ok(trees, 'island trees are missing');
  const matrix = new THREE.Matrix4(), ungrounded = [];
  for (let i = 0; i < trees.count; i += 1) {
    trees.getMatrixAt(i, matrix);
    if (city.groundHeight(matrix.elements[12], matrix.elements[14]) === null) ungrounded.push([matrix.elements[12], matrix.elements[14]]);
  }
  assert.deepEqual(ungrounded, [], 'island trees must have ground beneath them');
});

test('the bridge joins the island continuously for both lanes and their wheel tracks', () => {
  const bridge = scene.getObjectByName('Bay Island bridge deck'), ray = new THREE.Raycaster();
  scene.updateMatrixWorld(true);
  for (const z of [-460.5, -454.3, -453.2, -446.8, -445.7, -439.5]) {
    let previous;
    for (let i = 0; i <= 420; i += 1) {
      const x = 629.9 + i * 0.01, height = city.groundHeight(x, z);
      assert.notEqual(height, null, `bridge has a gap at ${x},${z}`);
      if (previous !== undefined) assert.ok(Math.abs(height - previous) < 0.01, `bridge height jumps at ${x},${z}`);
      if (i % 100 === 0) {
        ray.set(new THREE.Vector3(x, 100, z), new THREE.Vector3(0, -1, 0));
        const hit = ray.intersectObject(bridge)[0];
        assert.ok(hit && Math.abs(hit.point.y - height) < 0.1, `bridge surface differs from its support at ${x},${z}`);
      }
      previous = height;
    }
  }
  for (const [x, z] of [[630.0000943526604, -446.8], [630.000785370054, -453.2]]) {
    assert.notEqual(city.groundHeight(x, z), null, `the reported bridge gap remains at ${x},${z}`);
  }
});

test('walking follows the bridge out and back and cannot cross its side rail', () => {
  assert.equal(controls.travelTo(430, -450), true);
  controls.state.yaw = -Math.PI / 2;
  walk('KeyW', 1030);
  assert.ok(controls.position.x > 680, `outbound walk stopped at ${controls.position.x}`);
  walk('KeyS', 1030);
  assert.ok(controls.position.x < 435, `return walk stopped at ${controls.position.x}`);
  assert.equal(controls.travelTo(500, -450), true);
  controls.state.yaw = 0;
  walk('KeyW', 100);
  assert.ok(controls.position.z > -462 && controls.position.z < -459, `bridge guardrail failed at ${controls.position.z}`);
  const coast = city.map.bayCoast, a = coast[129], b = coast[130];
  const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz), nx = -dz / length, nz = dx / length;
  const edge = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
  const start = { x: edge.x + nx * 4, z: edge.z + nz * 4 };
  assert.equal(controls.travelTo(start.x, start.z), true);
  assert.ok(Math.hypot(controls.position.x - start.x, controls.position.z - start.z) < 0.1, 'shore start moved away from its visible ground');
  controls.state.yaw = Math.atan2(nx, nz);
  walk('KeyW', 30);
  const inland = (controls.position.x - edge.x) * nx + (controls.position.z - edge.z) * nz;
  assert.ok(inland > 0 && inland < 1, `player did not stop at the coastline: ${inland}`);
});

test('the player car can drive out and reverse across the bridge', () => {
  const vehicle = controls.vehicle;
  vehicle.group.position.set(430, city.groundHeight(430, -450), -450);
  vehicle.group.rotation.y = -Math.PI / 2;
  assert.equal(vehicle.enter({ x: 430, y: 1.7, z: -449 }).ok, true);
  for (let i = 0; i < 400 && vehicle.group.position.x < 685; i += 1) vehicle.update(0.05, 1, 0, false);
  assert.ok(vehicle.group.position.x > 680, `outbound drive stopped at ${vehicle.group.position.x}`);
  for (let i = 0; i < 1000 && vehicle.group.position.x > 435; i += 1) vehicle.update(0.05, -1, 0, false);
  assert.ok(vehicle.group.position.x < 440, `return drive stopped at ${vehicle.group.position.x}`);
  vehicle.park();
  vehicle.group.position.set(500, city.groundHeight(500, -450), -450);
  vehicle.group.rotation.y = 0;
  assert.equal(vehicle.enter({ x: 500, y: city.groundHeight(500, -450) + 1.7, z: -449 }).ok, true);
  for (let i = 0; i < 120; i += 1) vehicle.update(0.05, 1, 0, false);
  assert.ok(vehicle.group.position.z > -461 && vehicle.group.position.z < -458, `vehicle crossed the bridge rail at ${vehicle.group.position.z}`);
  vehicle.park();

  const coast = city.map.bayCoast, a = coast[129], b = coast[130];
  const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz), nx = -dz / length, nz = dx / length;
  const edge = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
  const start = { x: edge.x + nx * 10, z: edge.z + nz * 10 };
  vehicle.group.position.set(start.x, city.groundHeight(start.x, start.z), start.z);
  vehicle.group.rotation.y = Math.atan2(nx, nz);
  assert.equal(vehicle.enter({ x: start.x, y: city.groundHeight(start.x, start.z) + 1.7, z: start.z }).ok, true);
  const wheels = [], wheelPosition = new THREE.Vector3();
  vehicle.group.traverse((wheel) => { if (wheel.isGroup && wheel.name.startsWith('wheel-')) wheels.push(wheel); });
  assert.equal(wheels.length, 4, 'the player car must have four wheels');
  for (let i = 0; i < 160; i += 1) {
    vehicle.update(0.05, 1, 0, false);
    for (const wheel of wheels) {
      wheel.getWorldPosition(wheelPosition);
      assert.notEqual(city.groundHeight(wheelPosition.x, wheelPosition.z), null, 'a wheel drove into the sea');
    }
  }
  const inland = (vehicle.group.position.x - edge.x) * nx + (vehicle.group.position.z - edge.z) * nz;
  assert.ok(inland > 0 && inland < 7, `vehicle did not stop at the coastline: ${inland}`);
  vehicle.park();
});

test('walking and driving routes connect to the real bridge and station entrance', () => {
  const router = createRoadRouter(city), origin = { x: 405, z: -450 }, road = { x: 820, z: -340 }, entry = city.map.bayEntry;
  const place = cityPlaces(city).find(([name]) => name === '海屿生态湾·研究中心入口');
  assert.deepEqual(place.slice(1, 3), [entry.x, entry.z]);
  for (const [from, to, mode] of [[origin, road, 'drive'], [road, origin, 'drive'], [origin, entry, 'walk'], [entry, origin, 'walk'], [origin, city.map.baySouthShore, 'walk'], [city.map.bayEastLookout, origin, 'walk']]) {
    const result = router.route(from, to, mode);
    assert.ok(result.ok, `${mode}: ${result.reason}`);
    assert.ok(result.start.distance < 0.1 && result.end.distance < 0.1, `${mode} snapped away from its destination`);
    assert.ok(result.path.some(({ x, z }) => x === 450 && Math.abs(z + 450) < 0.1), `${mode} did not use the bridge`);
    for (let i = 1; i < result.path.length; i += 1) {
      const a = result.path[i - 1], b = result.path[i], steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.5);
      for (let j = 0; j <= steps; j += 1) {
        const x = THREE.MathUtils.lerp(a.x, b.x, j / steps), z = THREE.MathUtils.lerp(a.z, b.z, j / steps);
        assert.notEqual(city.groundHeight(x, z), null, `${mode} route crosses water at ${x},${z}`);
        assert.ok(isWalkable(x, z, fixed(x, z), city.limit), `${mode} route crosses an obstacle at ${x},${z}`);
      }
    }
  }
  assert.equal(router.route(origin, { x: 500, z: -480 }, 'walk').ok, false, 'water accepted as a destination');
});

test('station entrance works for walking, observation travel and weather shelter', () => {
  assert.equal(controls.travelTo(city.map.bayEntry.x, city.map.bayEntry.z), true);
  controls.state.yaw = 0;
  walk('KeyW', 50);
  assert.ok(controls.position.z < -440, `could not enter the station: ${controls.position.z}`);
  assert.equal(city.walkSurface(820, -450, city.groundHeight(820, -450) + 8), null, 'roof became a walkable interior floor');
  camera.position.set(820, city.groundHeight(820, -450) + 1.7, -450); city.toggleWeather();
  for (let i = 0; i < 5; i += 1) city.update(i * 0.1, 0.1, camera.position, camera.position, camera);
  assert.equal(city.underRainRoof, true);
  assert.equal(controls.toggleFlight(), true);
  controls.position.y = 30;
  assert.equal(controls.travelTo(900, -400), true);
  assert.ok(Math.hypot(controls.position.x - 900, controls.position.z + 400) < 1, 'flight travel missed the island');
});
