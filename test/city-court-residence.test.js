import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { COURT_RESIDENCE, COURT_NAVIGATION_ROUTES, COURT_SLABS, COURT_TOWER, createCourtResidence, courtSurface, nearCourtDispenser } from '../src/city/court-residence.js';
import { roadWidth, CROSSWALK_DEPTH, CROSSWALK_OFFSET } from '../src/city/districts.js';
import { PLAYER_RADIUS } from '../src/city/navigation.js';
import { RINSE_LAUNDRY } from '../src/city/rinse-laundry.js';
import { AERO_STATION } from '../src/city/aero-wind-station.js';
import { createControls } from '../src/city/controls.js';
import { createCameraRig } from '../src/city/camera.js';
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
  return { scene, city, camera, controls };
}
function key(type, code) {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function walkTo(controls, x, z) {
  key('keydown', 'KeyW');
  for (let tick = 0; tick < 800 && Math.hypot(x - controls.position.x, z - controls.position.z) > 0.11; tick += 1) {
    controls.state.yaw = Math.atan2(controls.position.x - x, controls.position.z - z); controls.update(0.02);
  }
  key('keyup', 'KeyW');
  assert.ok(Math.hypot(x - controls.position.x, z - controls.position.z) <= 0.11,
    `walking to ${x}, ${z} was blocked at ${controls.position.toArray()}`);
}
const local = (x, z) => [COURT_RESIDENCE.x - x, COURT_RESIDENCE.z - z];
const fixed = (city, x, z) => city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));

test('the communal kitchen is reachable and its water demonstration completes', () => {
  const { city, camera, controls } = fixture();
  const place = cityPlaces(city).find(([name]) => name === '滨海·COURT 邻里公寓入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  for (const point of [[0, 6], [0, -4], [3, -4]]) walkTo(controls, ...local(...point));
  assert.ok(nearCourtDispenser(controls.position));
  camera.position.copy(controls.position); city.update(0, 0, controls.position, camera.position, camera);
  const water = city.court.group.getObjectByName('COURT cup water level'), stream = city.court.group.getObjectByName('COURT water stream');
  assert.ok(city.court.group.visible && water && stream && !stream.visible);
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /注水演示开始.*模拟/);
  assert.equal(stream.visible, true);
  for (let tick = 0; tick < 15; tick += 1) city.update(tick * 0.1, 0.1, controls.position, camera.position, camera);
  assert.ok(water.scale.y > 0.1 && water.scale.y < 0.2);
  for (let tick = 15; tick < 32; tick += 1) city.update(tick * 0.1, 0.1, controls.position, camera.position, camera);
  assert.equal(stream.visible, false); assert.ok(Math.abs(water.scale.y - 0.28) < 1e-6);
  assert.equal(controls.toggleDrive(), true); assert.equal(stream.visible, true);
  for (const point of [[0, -4], [0, 6], [0, 10.25]]) walkTo(controls, ...local(...point));
});

test('both stair flights reach the shared lounge and return to the entrance', () => {
  const { controls } = fixture(); assert.equal(controls.travelTo(COURT_RESIDENCE.entranceX, COURT_RESIDENCE.entranceZ), true);
  const forward = [[0,7], [-7.9,7], [-7.9,-4], [-5.3,-4], [-5.3,6.3], [0,6.3], [0,-5]];
  for (const point of forward) walkTo(controls, ...local(...point));
  assert.ok(Math.abs(controls.position.y - 4.9) < 0.02, `lounge height: ${controls.position.y}`);
  const reverse = [[0,6.3], [-5.3,6.3], [-5.3,-4], [-7.9,-4], [-7.9,7], [0,7], [0,10.25]];
  for (const point of reverse) walkTo(controls, ...local(...point));
  assert.ok(Math.abs(controls.position.y - 1.7) < 0.02, `return height: ${controls.position.y}`);
});

test('the stairs support the player and the original site retains its streetlight', () => {
  const { city } = fixture(), model = createCourtResidence(), site = COURT_RESIDENCE;
  const record = city.buildings.find((item) => item.type === 'courtResidence');
  assert.ok(record); assert.deepEqual([record.x, record.z, record.rotation, record.scaleX, record.scaleY, record.scaleZ], [382.5,607.5,Math.PI,1,1,1]);
  model.group.updateMatrixWorld(true); const bounds = new THREE.Box3().setFromObject(model.group);
  assert.ok(bounds.min.x >= -10.001 && bounds.max.x <= 10.001 && bounds.min.z >= -10.501 && bounds.max.z <= 10.501 && bounds.max.y <= model.height + 0.001,
    `building outside its plot: ${bounds.min.toArray()} / ${bounds.max.toArray()}`);
  for (const [x, z, reference] of [[-7.9,4.1,0.35], [-7.9,-2.3,1.6], [-5.3,-4,1.6], [-5.3,0.1,2.24], [0,6.5,3.2]]) {
    const height = courtSurface(x, z, reference);
    const hit = new THREE.Raycaster(new THREE.Vector3(x, height + 0.03, z), new THREE.Vector3(0, -1, 0)).intersectObject(model.group, true)[0];
    assert.ok(hit && Math.abs(hit.point.y - height) < 0.04, `support mismatch at ${x},${z}`);
  }
  assert.ok(fixed(city, 395.85, 571.5).some((box) => box.kind === 'streetlight' && box.minX < 395.85 && box.maxX > 395.85));
});

test('RINSE and COURT connect both ways without walking along the z=585 vehicle lanes', () => {
  const { city, controls } = fixture(), router = createRoadRouter(city), crossingX = 405 - roadWidth(405) / 2 - CROSSWALK_OFFSET;
  const roadMin = 585 - roadWidth(585) / 2 - PLAYER_RADIUS, roadMax = 585 + roadWidth(585) / 2 + PLAYER_RADIUS;
  function inspectPath(path) {
    for (let i = 1; i < path.length; i += 1) {
      const a = path[i - 1], b = path[i], count = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
      if (count === 0) continue;
      for (let step = 0; step <= count; step += 1) {
        const x = THREE.MathUtils.lerp(a.x, b.x, step / count), z = THREE.MathUtils.lerp(a.z, b.z, step / count);
        const obstacles = fixed(city, x, z);
        assert.ok(isWalkable(x, z, obstacles, city.limit), `blocked path at ${x},${z}: ${JSON.stringify(obstacles.filter((box) => !isWalkable(x, z, [box], city.limit)))}`);
        if (z >= roadMin && z <= roadMax) assert.ok(Math.abs(x - crossingX) + PLAYER_RADIUS <= CROSSWALK_DEPTH / 2 + 1e-6,
          `outside the marked crossing while in the road at ${x},${z}`);
      }
    }
  }
  for (const path of COURT_NAVIGATION_ROUTES) inspectPath(path);
  const rinse = { x: RINSE_LAUNDRY.entranceX, z: RINSE_LAUNDRY.entranceZ }, court = { x: COURT_RESIDENCE.entranceX, z: COURT_RESIDENCE.entranceZ };
  for (const [start, end] of [[rinse, court], [court, rinse]]) {
    const route = router.route(start, end, 'walk'); assert.equal(route.ok, true, route.reason);
    assert.ok(route.path.some(({ x, z }) => Math.abs(x - crossingX) < 0.15 && Math.abs(z - 585) <= 6.5), 'route missed the crossing');
    inspectPath(route.path);
    assert.equal(controls.travelTo(start.x, start.z), true);
    for (const point of route.path) walkTo(controls, point.x, point.z);
  }
});

test('players cross the local zebra in both directions while a nearby car moves', () => {
  for (const direction of [-1, 1]) {
    const { city, camera, controls } = fixture();
    const car = city.traffic.vehicles.find((item) => item.axis === 'z' && item.road === 405 && item.direction === 1);
    assert.ok(car);
    city.traffic.vehicles.splice(0, city.traffic.vehicles.length, car);
    car.along = 575; car.travelSpeed = 0;
    const width = 1.1 * car.size.x, length = 2.3 * car.size.z;
    Object.assign(car.obstacle, { minX: car.fixed - width, maxX: car.fixed + width, minZ: car.along - length, maxZ: car.along + length });
    const startZ = direction < 0 ? 591.5 : 579, endZ = direction < 0 ? 579 : 591.5;
    assert.equal(controls.travelTo(396.5, startZ), true);
    controls.state.yaw = direction < 0 ? 0 : Math.PI;
    key('keydown', 'KeyW');
    for (let tick = 0; tick < 400 && Math.abs(controls.position.z - endZ) > 0.11; tick += 1) {
      controls.update(0.02); city.update(tick * 0.02, 0.02, controls.position, camera.position, camera);
      assert.ok(isWalkable(controls.position.x, controls.position.z, [car.obstacle], city.limit), 'the moving car reached the player');
    }
    key('keyup', 'KeyW');
    assert.ok(Math.abs(controls.position.z - endZ) <= 0.11, 'the player could not complete the crossing');
    assert.ok(car.along > 580, `the car did not move through the area: ${car.along}`);
  }
});

test('AERO and COURT connect in both directions through both marked crossings', () => {
  const { city, controls } = fixture(), router = createRoadRouter(city);
  const crossingX = 405 - roadWidth(405) / 2 - CROSSWALK_OFFSET;
  const aero = { x: AERO_STATION.entranceX, z: AERO_STATION.entranceZ };
  const court = { x: COURT_RESIDENCE.entranceX, z: COURT_RESIDENCE.entranceZ };
  for (const [start, end] of [[aero, court], [court, aero]]) {
    const route = router.route(start, end, 'walk'); assert.equal(route.ok, true, route.reason);
    const crossed = new Set();
    for (let i = 1; i < route.path.length; i += 1) {
      const a = route.path[i - 1], b = route.path[i], count = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2);
      if (count === 0) continue;
      for (let step = 0; step <= count; step += 1) {
        const x = THREE.MathUtils.lerp(a.x, b.x, step / count), z = THREE.MathUtils.lerp(a.z, b.z, step / count);
        assert.ok(isWalkable(x, z, fixed(city, x, z), city.limit), `blocked route at ${x},${z}`);
        for (const road of [540, 585]) if (Math.abs(z - road) < roadWidth(road) / 2 + PLAYER_RADIUS) {
          assert.ok(Math.abs(x - crossingX) + PLAYER_RADIUS <= CROSSWALK_DEPTH / 2 + 1e-6,
            `route enters the ${road} road outside its crossing at ${x},${z}`);
          if (Math.abs(z - road) < 0.2) crossed.add(road);
        }
      }
    }
    assert.deepEqual([...crossed].sort((a, b) => a - b), [540, 585]);
    assert.equal(controls.travelTo(start.x, start.z), true);
    for (const point of route.path) walkTo(controls, point.x, point.z);
  }
});

test('the kitchen sink is recessed and the lounge table objects are supported and collidable', () => {
  const model = createCourtResidence(), { city } = fixture(); model.group.updateMatrixWorld(true);
  const down = (x, y, z) => new THREE.Raycaster(new THREE.Vector3(x, y, z), new THREE.Vector3(0, -1, 0)).intersectObject(model.group, true)[0];
  const counter = down(2, 1.5, -6.3), basin = down(1.15, 1.5, -6.3);
  assert.ok(counter && basin && counter.point.y > basin.point.y + 0.06, 'the sink is not recessed into the counter');
  const page = down(3.04, 4.5, 1.2), table = down(3.04, 4.115, 1.2);
  assert.ok(page && table && page.point.y > table.point.y && page.point.y - table.point.y < 0.08, 'the book is floating above the table');
  for (const x of [2, 5.2]) {
    const hit = down(x, 4.9, 1.2); assert.ok(hit);
    const [wx, wz] = local(hit.point.x, hit.point.z);
    assert.ok(city.nearbyLayerObstacles(wx, wz, hit.point.y - 0.01, hit.point.y + 0.01).some((box) => box.kind === 'landmark' &&
      wx >= box.minX && wx <= box.maxX && wz >= box.minZ && wz <= box.maxZ && hit.point.y >= box.minY && hit.point.y <= box.maxY),
    `the table object at ${x} lacks collision`);
  }
});

test('visible facade, balcony, roof and planting have corresponding collision', () => {
  const model = createCourtResidence(), { city } = fixture(); model.group.updateMatrixWorld(true);
  const cases = [
    [[0, 5.1, 10.5], [0, 0, -1]],
    [[1, 11.32, 9.0], [0, 0, -1]],
    [[1, 12.0, 9.0], [0, 0, -1]],
    [[9.5, 12.0, -1.1], [-1, 0, 0]],
    [[-6.4, 15, -10], [0, 0, 1]],
    [[5.8, 30, -4.4], [0, -1, 0]],
    [[0, 30, 1.0], [0, -1, 0]],
  ];
  for (const [origin, direction] of cases) {
    const hit = new THREE.Raycaster(new THREE.Vector3(...origin), new THREE.Vector3(...direction)).intersectObject(model.group, true)[0];
    assert.ok(hit, `no visible geometry for ${origin}`);
    const [x, z] = local(hit.point.x, hit.point.z), y = hit.point.y;
    const boxes = [...city.nearbyObstacles(x, z), ...city.nearbyLayerObstacles(x, z, y - 0.02, y + 0.02)];
    assert.ok(boxes.some((box) => box.kind === 'building' && x >= box.minX - 1e-4 && x <= box.maxX + 1e-4 && z >= box.minZ - 1e-4 && z <= box.maxZ + 1e-4 &&
      y >= (box.minY ?? -Infinity) - 1e-4 && y <= (box.maxY ?? box.flightMaxY ?? Infinity) + 1e-4), `geometry without collision at ${hit.point.toArray()}`);
  }
});

test('balcony glass stops the third-person camera while air above remains open', () => {
  const { scene, city, camera } = fixture(), [px, pz] = local(1, 6), [, railZ] = local(1, 7.55);
  const obstaclesAt = (x, z, minY, maxY) => city.nearbyObstacles(x, z).concat(city.nearbyLayerObstacles(x, z, minY, maxY))
    .filter((box) => !['water', 'pedestrian', 'lift-moving', 'lift-empty-shaft'].includes(box.kind));
  const rig = createCameraRig(scene, camera, obstaclesAt, city.limit, city.groundHeight, undefined, city.cameraSlabs, city.walkSurface);
  const state = { view: 'third', mode: 'fly', yaw: Math.PI, pitch: 0, bodyYaw: Math.PI, followDistance: 5 };
  const player = new THREE.Vector3(px, 11.72, pz); rig.update(player, state, false, 0);
  assert.ok(camera.position.z >= railZ + 0.3, `camera crossed balcony glass: ${camera.position.toArray()}`);
  rig.reset(); player.y = 13; rig.update(player, state, false, 0);
  assert.ok(camera.position.z < railZ - 1, 'the balcony blocked clear air between storeys');
});

test('rain, upper-floor landing and high flight placement respect the actual building', () => {
  const { city, camera, controls } = fixture(), site = COURT_RESIDENCE; city.toggleWeather();
  for (const [x, y, z, sheltered] of [[site.x,1.7,site.z,true], [site.x,4.9,site.z,true], [site.x,1.7,site.z-9.5,true], [site.x,1.7,site.z-11.5,false]]) {
    camera.position.set(x, y, z); city.update(0.5, 0.5, controls.position, camera.position, camera, camera.position);
    assert.equal(city.underRainRoof, sheltered, `incorrect shelter at ${x},${y},${z}`);
  }
  assert.equal(controls.toggleFlight(), true);
  const [ux, uz] = local(0,6.3); controls.position.set(ux,5.4,uz);
  assert.equal(controls.toggleFlight(), true); assert.ok(Math.abs(controls.position.y - 4.9) < 0.02);
  assert.equal(controls.toggleFlight(), true);
  for (const [x, z, y] of [[1,-1,15], [1,7.55,11.32], [5.8,-4.4,24.5]]) {
    const [wx, wz] = local(x,z); assert.equal(controls.travelTo(wx,wz,y), true);
    assert.ok(Math.hypot(controls.position.x - wx, controls.position.z - wz) > 0.01, `flight selection entered the building at ${x},${y},${z}`);
  }
  controls.position.set(site.x,30,site.z); assert.equal(controls.toggleFlight(), true);
  assert.ok(!(Math.abs(controls.position.x - site.x) < 9 && Math.abs(controls.position.z - site.z) < 9 && controls.position.y < 7.2), 'landed through the roof');
  assert.ok(COURT_SLABS.length > 0 && COURT_TOWER.length > 0);
});
