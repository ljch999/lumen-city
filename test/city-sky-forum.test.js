import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createSkyForum, skyForumGround } from '../src/city/sky-forum.js';
import { createDriving } from '../src/city/driving.js';
import { isWalkable, movePlayer } from '../src/city/navigation.js';
import { createPedestrians } from '../src/city/pedestrians.js';
import { createControls } from '../src/city/controls.js';
import { cityPlaces } from '../src/city/city-places.js';
import { preloadTestAvatar } from './character-fixture.js';
import { SKY_FORUM } from '../src/city/districts.js';
import { createRoadRouter, createNavigationTracker, roadGuidance } from '../src/city/road-routing.js';

const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop,
  set: (target, key, value) => (target[key] = value, true),
});
globalThis.document = { baseURI: new URL('../', import.meta.url).href, createElement: () => ({ getContext: () => context }) };
globalThis.window = {};
THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
GLTFLoader.prototype.loadAsync = async function (url) {
  const bytes = fs.readFileSync(fileURLToPath(url).replace('/city-assets/', '/public/city-assets/'));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
};

const route = [[-9, 16.2], [-9, 0], [-5, 0], [-5, -7], [-5, 0], [-1, 0], [-1, 12.5], [9, 12.5], [9, 0], [7, -6]];

function walkRoute(forum, position, originX = 0, originZ = 0, obstaclesAt = () => forum.colliders, groundAt = skyForumGround) {
  let previous = groundAt(position.x, position.z) ?? 0;
  for (const [localX, localZ] of route.slice(1)) {
    const x = localX + originX, z = localZ + originZ;
    const length = Math.hypot(x - position.x, z - position.z), steps = Math.ceil(length / 0.1);
    const dx = (x - position.x) / steps, dz = (z - position.z) / steps;
    for (let i = 0; i < steps; i += 1) {
      const before = { ...position };
      movePlayer(position, dx, dz, obstaclesAt(position.x, position.z), 1079);
      assert.ok(Math.hypot(position.x - before.x, position.z - before.z) > 0.05, `the walkway is blocked at ${position.x},${position.z}`);
      const height = groundAt(position.x, position.z) ?? 0;
      assert.ok(Math.abs(height - previous) < 0.06, `the walkway changes height abruptly at ${position.x},${position.z}`);
      previous = height;
    }
    assert.ok(Math.hypot(position.x - x, position.z - z) < 0.03, `the walkway cannot reach ${x},${z}`);
  }
  return previous;
}

test('the three visible ramps connect the street, gallery and high terrace without unsafe shortcuts', () => {
  const forum = createSkyForum();
  forum.group.updateMatrixWorld(true);
  assert.ok(walkRoute(forum, { x: -9, z: 16.2 }) > 7, 'the public route did not reach the viewing terrace');
  for (const [x, z] of [[-9, 8], [-9, 4], [-9, -7], [-1, 4], [-1, 8], [4, 12.5], [9, 8], [9, 4], [7, -6]]) {
    const height = skyForumGround(x, z);
    const ray = new THREE.Raycaster(new THREE.Vector3(x, height + 0.25, z), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObject(forum.group, true)[0];
    assert.ok(hit && Math.abs(hit.point.y - height) < 0.04, `the visible walkway differs from ground height at ${x},${z}`);
  }
  for (const [x, z] of [[-11.08, 4], [-7.08, 4], [-5, 1.08], [-3.08, 6], [1.08, 6], [4, 10.92], [4, 14.08], [7.08, 6], [11.08, 6], [3.08, -6], [11.08, -6], [7, -14.08], [5, 1.08]]) {
    assert.equal(isWalkable(x, z, forum.colliders, 100), false, `an exposed drop is unprotected at ${x},${z}`);
  }
});

test('the entry admits a pedestrian but the physical bollards stop a driven car', () => {
  const forum = createSkyForum(), scene = new THREE.Scene(), dynamic = [];
  const obstacles = forum.colliders.map((box) => ({ ...box, minX: box.minX + 16, maxX: box.maxX + 16, minZ: box.minZ + 15, maxZ: box.maxZ + 15 }));
  const city = { hour: 12, limit: 100, pedestrianObstacles: [], traffic: { vehicles: [] },
    nearbyObstacles: () => obstacles.concat(dynamic), addDynamicObstacle(box) { dynamic.push(box); } };
  const ground = (x, z) => skyForumGround(x - 16, z - 15) ?? 0;
  const driving = createDriving(scene, city, ground);
  assert.equal(driving.enter({ x: 4, y: 1.7, z: 35 }).ok, true);
  for (let tick = 0; tick < 400; tick += 1) driving.update(0.05, 1, 0, false);
  assert.ok(driving.group.position.z - 15 > 14.5, 'the car drove through the pedestrian gate');
  assert.ok(Math.abs(driving.speed) < 0.1, 'the car did not stop at the gate');
  assert.equal(isWalkable(-9, 12.7, forum.colliders, 100), true, 'the gate blocks the pedestrian path');
});

test('visitors actually walk into the gallery and up to the observation terrace', () => {
  const forum = createSkyForum(), scene = new THREE.Scene();
  const pedestrians = createPedestrians(scene, {
    limit: 100, coastX: 100, obstaclesAt: () => forum.colliders, trafficAspect: () => 'red', canSpawn: () => false,
    groundHeight: (x, z) => skyForumGround(x, z) ?? 0, routes: forum.routes,
  });
  const player = { x: -22, y: 1.7, z: 5 };
  let gallery = false, terrace = false;
  for (let tick = 0; tick < 6000 && !(gallery && terrace); tick += 1) {
    pedestrians.update(tick * 0.05, 0.05, player);
    for (const person of pedestrians.obstacles) {
      const x = (person.minX + person.maxX) / 2, z = (person.minZ + person.maxZ) / 2;
      gallery ||= x > -7 && x < -3 && z < -5 && skyForumGround(x, z) === 2.4;
      terrace ||= x > 5 && x < 10 && z < -3 && skyForumGround(x, z) === 7.2;
    }
  }
  assert.ok(gallery && terrace, `visitors did not reach the gallery and terrace: ${JSON.stringify({ gallery, terrace })}`);
});

test('flight map positioning avoids the ramp and terrace rails until the player is above them', async (t) => {
  await preloadTestAvatar();
  class Surface extends EventTarget {
    style = {};
    hidden = false;
    querySelector() { return { textContent: '' }; }
    setPointerCapture() {}
  }
  const previous = { document: globalThis.document, window: globalThis.window, matchMedia: globalThis.matchMedia };
  t.after(() => Object.assign(globalThis, previous));
  globalThis.window = new Surface(); window.innerHeight = 800;
  globalThis.document = { ...previous.document, pointerLockElement: null };
  globalThis.matchMedia = () => ({ matches: false });
  const forum = createSkyForum(), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const dynamic = [], canvas = new Surface(), start = new Surface(), joystick = new Surface();
  camera.position.set(4, 1.7, 35);
  joystick.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 });
  const city = { hour: 12, limit: 100, pedestrianObstacles: [], traffic: { vehicles: [] },
    railService: { tryBoard: () => null }, busService: { tryBoard: () => null }, lifts: [{ interact: () => null }], basketball: { interact: () => null, drop: () => {} }, lightArt: { interact: () => null }, arcade: { interact: () => null }, showroom: { interact: () => null }, library: { interact: () => null }, obstacles: forum.colliders,
    groundHeight: (x, z) => skyForumGround(x, z) ?? 0,
    nearbyObstacles: () => forum.colliders.concat(dynamic), addDynamicObstacle(box) { dynamic.push(box); } };
  const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick, knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  assert.equal(controls.toggleFlight(), true);
  for (const [x, z, ground] of [[-7.08, 6, 1.225], [3.08, -6, 7.2]]) {
    controls.position.set(x + 1, ground + 1.7, z);
    assert.equal(controls.travelTo(x, z), true);
    assert.ok(Math.hypot(controls.position.x - x, controls.position.z - z) > 0.35, 'flight positioning entered a railing');
    controls.position.set(x + 1, 20, z);
    assert.equal(controls.travelTo(x, z), true);
    assert.ok(Math.hypot(controls.position.x - x, controls.position.z - z) < 0.001, 'a railing blocked flight above its height');
  }
});

test('the forum is connected to the real city, streams its detail and shelters only the gallery', async () => {
  const { loadTreeModels } = await import('../src/city/realistic-trees.js');
  const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
  const { createCity } = await import('../src/city/world.js');
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera();
  const sites = city.buildings.filter((record) => record.type === 'skyForum');
  assert.equal(sites.length, 1);
  const site = sites[0], local = createSkyForum();
  assert.equal(city.districtAt(site.x, site.z), '云阶城市展望中心');
  assert.ok(walkRoute(local, { x: site.x - 9, z: site.z + 16.2 }, site.x, site.z,
    (x, z) => city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle'), (x, z) => city.groundHeight(x, z)) > 7);
  for (const box of local.colliders) assert.ok(Number.isFinite(box.flightMaxY) && box.flightMaxY > 0, 'a forum obstacle lacks a flight height');
  const offsetX = site.x - 16, offsetZ = site.z - 15, dynamic = [];
  const drivingCity = { hour: 12, limit: 100, pedestrianObstacles: [], traffic: { vehicles: [] },
    nearbyObstacles: (x, z) => city.nearbyObstacles(x + offsetX, z + offsetZ).filter((box) => box.kind !== 'vehicle').map((box) => ({
      ...box, minX: box.minX - offsetX, maxX: box.maxX - offsetX, minZ: box.minZ - offsetZ, maxZ: box.maxZ - offsetZ,
    })).concat(dynamic),
    addDynamicObstacle(box) { dynamic.push(box); } };
  const driving = createDriving(new THREE.Scene(), drivingCity, (x, z) => city.groundHeight(x + offsetX, z + offsetZ));
  assert.equal(driving.enter({ x: 4, y: 1.7, z: 35 }).ok, true);
  for (let tick = 0; tick < 400; tick += 1) driving.update(0.05, 1, 0, false);
  assert.ok(driving.group.position.z + offsetZ > site.z + 14.5 && Math.abs(driving.speed) < 0.1,
    'the real city gate did not stop a driven car');
  const player = new THREE.Vector3(site.x - 5, 4.1, site.z - 7);
  camera.position.copy(player); city.update(0.1, 0.1, player, camera.position, camera);
  assert.ok(scene.getObjectByName('sky forum lower ramp'), 'the detailed forum is missing nearby');
  city.toggleWeather(); city.update(0.2, 0.5, player, camera.position, camera);
  assert.equal(city.underRainRoof, true, 'the gallery is not sheltered');
  player.set(site.x + 7, 8.9, site.z - 6); camera.position.copy(player);
  city.update(0.7, 0.5, player, camera.position, camera);
  assert.equal(city.underRainRoof, false, 'the open viewing terrace is incorrectly sheltered');
  const matrix = new THREE.Matrix4(), proxy = site.proxyParts[0];
  proxy.proxy.getMatrixAt(proxy.index, matrix);
  assert.ok(matrix.elements[13] < -900, 'the far model overlaps the detailed forum');
  player.set(500, 2, 500); camera.position.copy(player); city.update(1.2, 0.1, player, camera.position, camera);
  proxy.proxy.getMatrixAt(proxy.index, matrix);
  assert.ok(matrix.elements[13] > 0, 'the forum disappears in the distance');
});

test('real walking guidance follows the three ramps between the street and the observation deck', async (t) => {
  await preloadTestAvatar();
  class Surface extends EventTarget {
    style = {};
    hidden = false;
    querySelector() { return { textContent: '' }; }
    setPointerCapture() {}
    getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
  }
  const previous = { document: globalThis.document, window: globalThis.window, matchMedia: globalThis.matchMedia };
  t.after(() => Object.assign(globalThis, previous));
  globalThis.window = new Surface(); window.innerHeight = 800;
  globalThis.document = { ...previous.document, pointerLockElement: null };
  globalThis.matchMedia = () => ({ matches: false });
  const [{ loadTreeModels }, { loadUrbanLandmarks }, { createCity }] = await Promise.all([
    import('../src/city/realistic-trees.js'), import('../src/city/urban-landmarks.js'), import('../src/city/world.js'),
  ]);
  await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera();
  const canvas = new Surface(), start = new Surface();
  canvas.requestPointerLock = noop; camera.position.set(4, 1.7, 35);
  const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  const site = city.buildings.find((record) => record.type === 'skyForum');
  const entry = { x: site.x - 9, z: site.z + 16.2 }, deck = { x: site.x + 7, z: site.z - 6, height: 7.2 };
  assert.equal(controls.travelTo(entry.x, entry.z), true);
  const router = createRoadRouter(city);
  const selectedDeck = cityPlaces(city).find(([name]) => name === '云阶展望中心·高位观景台');
  assert.deepEqual([selectedDeck[1], selectedDeck[2], selectedDeck[4]], [deck.x, deck.z, deck.height]);
  const street = { x: entry.x, z: site.z + 22.5 }, gallery = { x: site.x - 5, z: site.z - 7, height: 2.4 };
  for (const [from, to] of [[street, deck], [deck, street], [gallery, deck]]) {
    const route = router.route(from, to, 'walk');
    assert.ok(route.ok && route.start.distance < 0.1 && route.end.distance < 0.1, `forum does not connect to the street or gallery: ${JSON.stringify(route)}`);
    for (let segment = 1; segment < route.path.length; segment += 1) {
      const a = route.path[segment - 1], b = route.path[segment];
      const startHeight = a.height ?? city.groundHeight(a.x, a.z), endHeight = b.height ?? city.groundHeight(b.x, b.z);
      const count = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z, endHeight - startHeight) / 0.2));
      for (let i = 0; i <= count; i += 1) {
        const t = i / count, x = THREE.MathUtils.lerp(a.x, b.x, t), z = THREE.MathUtils.lerp(a.z, b.z, t), feet = THREE.MathUtils.lerp(startHeight, endHeight, t);
        const surface = city.walkSurface(x, z, feet);
        assert.ok(surface !== null && Math.abs(surface - feet) < 0.25, `forum route leaves the walking surface at ${x}, ${z}`);
        assert.ok(isWalkable(x, z, city.nearbyObstacles(x, z).filter((box) => box.kind !== 'vehicle'), city.limit), `forum route crosses an obstacle at ${x}, ${z}`);
      }
    }
  }
  for (const mode of ['drive', 'bike']) {
    const route = router.route(street, deck, mode);
    assert.ok(route.ok && route.path.every((point) => (point.height ?? 0) === 0), `${mode} was routed over a pedestrian ramp`);
  }
  const tracker = createNavigationTracker(router, city.districtAt);
  const areas = [city.map.reserve, city.map.cityGarden, city.map.market, city.map.waterfront, city.map.stadium, { ...SKY_FORUM, maxZ: SKY_FORUM.maxZ + 3 }];
  const key = (type) => { const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: 'KeyW' }); window.dispatchEvent(event); };
  for (const [destination, expectedHeight] of [[deck, 7.2], [entry, 0]]) {
    tracker.setDestination(destination); key('keydown');
    const ramps = new Set();
    let reached = false;
    for (let tick = 0; tick < 9000; tick += 1) {
      const { route } = tracker.update(controls.position, 'walk');
      assert.ok(route.ok && route.start.connected && route.end.connected, `forum route is not connected: ${JSON.stringify(route)}`);
      for (const x of [-9, -1, 9]) if (Math.hypot(controls.position.x - site.x - x, controls.position.z - site.z - 6) < 1) ramps.add(x);
      if (Math.hypot(controls.position.x - destination.x, controls.position.z - destination.z) < 0.7 && Math.abs(controls.position.y - 1.7 - expectedHeight) < 0.3) { reached = true; break; }
      const { target } = roadGuidance(controls.position, route.path, { mode: 'walk', areas, start: route.start, end: route.end });
      controls.state.yaw = Math.atan2(controls.position.x - target.x, controls.position.z - target.z);
      controls.update(0.02);
    }
    key('keyup');
    assert.ok(reached, `guidance did not reach ${JSON.stringify(destination)}: ${controls.position.toArray()}`);
    assert.deepEqual([...ramps].sort((a, b) => a - b), [-9, -1, 9], 'guidance skipped one of the physical ramps');
  }
});
