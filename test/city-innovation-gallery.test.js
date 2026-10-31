import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createInnovationCenter } from '../src/city/innovation-center.js';
import { createControls } from '../src/city/controls.js';
import { cityPlaces } from '../src/city/city-places.js';
import { isWalkable } from '../src/city/navigation.js';
import { createPedestrians } from '../src/city/pedestrians.js';
import { createWestportFreight } from '../src/city/westport-freight.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop,
  set: (target, key, value) => (target[key] = value, true),
});
class Surface extends EventTarget {
  style = {};
  hidden = false;
  querySelector() { return { textContent: '' }; }
  setPointerCapture() {}
  requestPointerLock() {}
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

function setup() {
  const scene = new THREE.Scene(), city = createCity(scene), model = createInnovationCenter();
  const sites = city.buildings.filter((record) => record.type === 'innovationCenter');
  assert.equal(sites.length, 1);
  const site = sites[0];
  assert.deepEqual([site.x, site.z, site.rotation], [112.5, -112.5, 0]);
  return { scene, city, model, site };
}

function controlsFor(scene, city, x, z) {
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), start = new Surface();
  camera.position.set(x, 1.7, z);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  return { camera, controls };
}

test('the map entrance leads from the sidewalk to the displays without crossing obstacles', () => {
  const { scene, city, site } = setup();
  const place = cityPlaces(city).find(([name]) => name === '灵枢创新中心·入口');
  assert.ok(place);
  const { controls } = controlsFor(scene, city, 4, 35);
  assert.equal(controls.travelTo(place[1], place[2]), true);
  assert.ok(Math.hypot(controls.position.x - place[1], controls.position.z - place[2]) < 0.1);
  const path = [{ x: 0, z: 13.5 }, { x: 0, z: 5.5 }, { x: -6.3, z: 5.5 }, { x: -6.3, z: 3.5 }];
  for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1], b = path[i], steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
    for (let step = 0; step <= steps; step += 1) {
      const x = site.x + THREE.MathUtils.lerp(a.x, b.x, step / steps), z = site.z + THREE.MathUtils.lerp(a.z, b.z, step / steps);
      const obstacles = city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle');
      assert.ok(isWalkable(x, z, obstacles, city.limit), `route blocked at ${x.toFixed(2)}, ${z.toFixed(2)}`);
    }
  }
  for (const [x, z] of [[-6.3, 1.8], [5.8, -5.5]])
    assert.equal(isWalkable(site.x + x, site.z + z, city.nearbyObstacles(site.x + x, site.z + z), city.limit), false);
  const key = (type) => { const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: 'KeyW' }); window.dispatchEvent(event); };
  key('keydown');
  for (let i = 0; i < 30; i += 1) controls.update(0.05);
  key('keyup');
  assert.ok(controls.position.z < site.z + 8.8, 'the player could not walk from the selected entrance into the lobby');
});

test('named public entrances lead from the map into their buildings', () => {
  const { scene, city } = setup();
  const { controls } = controlsFor(scene, city, 4, 35);
  const key = (type) => { const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: 'KeyW' }); window.dispatchEvent(event); };
  for (const [name, district, direction] of [
    ['警察局·入口', '霓光警察局', -1], ['消防站·入口', '霓光消防站', -1],
    ['医疗中心·入口', '霓光医疗中心', -1], ['灵枢创新中心·入口', '灵枢创新中心', -1],
    ['霓光影城·入口', '霓光影城', 1], ['西港货运中心·分拣仓入口', '西港货运中心', 1],
  ]) {
    const place = cityPlaces(city).find(([label]) => label === name);
    assert.ok(place, `missing map entrance: ${name}`);
    assert.equal(controls.travelTo(place[1], place[2]), true, `cannot travel to ${name}`);
    assert.ok(Math.hypot(controls.position.x - place[1], controls.position.z - place[2]) < 0.1, `${name} was moved away from the entrance`);
    controls.state.yaw = direction < 0 ? 0 : Math.PI;
    key('keydown');
    for (let frame = 0; frame < 20; frame += 1) controls.update(0.05);
    key('keyup');
    assert.ok(direction * (controls.position.z - place[2]) > 2.5, `${name} did not lead through the doorway`);
    assert.equal(city.districtAt(controls.position.x, controls.position.z), district, `${name} led to the wrong place`);
  }
});

test('the freight entrance leaves room for a worker to pass an arriving player', () => {
  const { scene, city } = setup();
  const warehouse = city.buildings.find((record) => record.type === 'westFreightWarehouse');
  const place = cityPlaces(city).find(([name]) => name === '西港货运中心·分拣仓入口');
  const transform = new THREE.Object3D();
  transform.position.set(warehouse.x, 0, warehouse.z);
  transform.rotation.y = warehouse.rotation;
  transform.scale.set(warehouse.scaleX, warehouse.scaleY, warehouse.scaleZ);
  transform.updateMatrixWorld(true);
  const route = createWestportFreight('westFreightWarehouse').routes[0];
  const points = route.points.map(({ x, z }) => {
    const point = transform.localToWorld(new THREE.Vector3(x, 0, z));
    return { x: point.x, z: point.z };
  });
  const workers = createPedestrians(scene, { limit: city.limit, coastX: city.map.coastX,
    obstaclesAt: city.nearbyObstacles, groundHeight: city.groundHeight, trafficAspect: () => 'red',
    canSpawn: () => false, routes: [{ ...route, points }] });
  city.pedestrianObstacles = workers.obstacles;
  const { controls } = controlsFor(scene, city, 4, 35);
  assert.equal(controls.travelTo(place[1], place[2]), true);
  controls.state.yaw = Math.PI;
  const workerZ = () => workers.obstacles.length ? (workers.obstacles[0].minZ + workers.obstacles[0].maxZ) / 2 : null;
  let time = 0;
  const step = () => { controls.update(0.05); time += 0.05; workers.update(time, 0.05, controls.position); };
  let previous = workerZ(), approaching = false;
  for (let frame = 0; frame < 5000; frame += 1) {
    step();
    const z = workerZ();
    if (z !== null && previous !== null && z - place[2] >= 2 && z - place[2] <= 3.5 && z < previous - 0.001) { approaching = true; break; }
    previous = z;
  }
  assert.ok(approaching, 'a worker did not approach the entrance');
  const key = (type) => { const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: 'KeyW' }); window.dispatchEvent(event); };
  let crossed = false, minimumClearance = Infinity, lastZ = workerZ();
  const observeWorker = () => {
    const box = workers.obstacles[0];
    if (!box) { lastZ = null; return; }
    const dx = Math.max(box.minX - controls.position.x, 0, controls.position.x - box.maxX);
    const dz = Math.max(box.minZ - controls.position.z, 0, controls.position.z - box.maxZ);
    minimumClearance = Math.min(minimumClearance, Math.hypot(dx, dz) - 0.34);
    const z = workerZ();
    if (lastZ !== null && lastZ >= warehouse.z && z < warehouse.z) crossed = true;
    lastZ = z;
  };
  key('keydown');
  for (let frame = 0; frame < 20; frame += 1) { step(); observeWorker(); }
  key('keyup');
  assert.ok(controls.position.z - place[2] > 5, 'the arriving player was blocked by the worker');
  for (let frame = 0; frame < 120; frame += 1) { step(); observeWorker(); }
  assert.ok(minimumClearance > 0 && crossed, 'the worker could not safely pass through the doorway');
});

test('the lobby and canopy shelter rain while open air remains exposed', () => {
  const { city, site } = setup(), player = new THREE.Vector3(0, 1.7, 0), camera = new THREE.PerspectiveCamera();
  city.toggleWeather();
  for (const [dx, y, dz, sheltered] of [[0, 2, 0, true], [0, 2, 10, true], [6, 2, 10, false], [0, 2, 13.5, false],
    [10, 20, 0, false], [0, 20, 0, true], [1.8, 69.6, -2.4, true]]) {
    camera.position.set(site.x + dx, y, site.z + dz);
    city.update(0.5, 0.5, player, camera.position, camera);
    assert.equal(city.underRainRoof, sheltered, `incorrect shelter at ${dx}, ${y}, ${dz}`);
  }
});

test('indoor overview keeps a clear sightline and flight travel avoids only the actual tower', () => {
  const { scene, city, model, site } = setup();
  const { camera, controls } = controlsFor(scene, city, site.x, site.z + 3);
  controls.toggleFlightOverview();
  for (let frame = 0; frame < 30; frame += 1) controls.update(0.05);
  model.group.position.set(site.x, 0, site.z); model.group.updateMatrixWorld(true);
  const target = controls.position.clone().add(new THREE.Vector3(0, -0.4, 0));
  const vector = camera.position.clone().sub(target);
  const ray = new THREE.Raycaster(target, vector.clone().normalize(), 0, vector.length() - 0.05);
  const solid = ray.intersectObject(model.group, true).find((hit) => !hit.object.material.transparent);
  assert.equal(solid, undefined, `the indoor camera line crossed the building at ${solid?.point.toArray()}`);
  assert.equal(city.walkSurface(site.x, site.z, 0), 0);
  assert.equal(city.walkSurface(site.x, site.z, 20), null);
  assert.equal(city.walkSurface(site.x, site.z + 10, 6), null);
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(site.x + 30, 20, site.z);
  assert.equal(controls.travelTo(site.x, site.z), true);
  assert.ok(Math.hypot(controls.position.x - site.x, controls.position.z - site.z) > 1, 'flight entered the upper tower');
  controls.position.set(site.x + 30, 20, site.z);
  assert.equal(controls.travelTo(site.x + 10, site.z), true);
  assert.ok(Math.abs(controls.position.x - site.x - 10) < 0.01 && Math.abs(controls.position.z - site.z) < 0.01,
    'flight avoided open air beside the tower');
  controls.position.set(site.x + 30, 71.4, site.z);
  assert.equal(controls.travelTo(site.x + 1.8, site.z - 2.4), true);
  assert.ok(Math.hypot(controls.position.x - site.x - 1.8, controls.position.z - site.z + 2.4) > 1,
    'flight entered the rooftop cap');
});
