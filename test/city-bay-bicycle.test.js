import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createControls } from '../src/city/controls.js';
import { createPedestrians } from '../src/city/pedestrians.js';
import { createBicycle } from '../src/city/bicycle.js';
import { createBayPatrol } from '../src/city/bay-patrol.js';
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

function fixture() {
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(), start = new Surface(), canvas = new Surface();
  canvas.requestPointerLock = noop;
  camera.position.set(4, 1.7, 35);
  const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  return { scene, city, camera, controls };
}
function key(type, code) {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function ride(controls, city, camera, duration) {
  key('keydown', 'KeyW');
  for (let i = 0; i < duration / 0.05; i += 1) {
    controls.update(0.05);
    camera.position.copy(controls.position);
    city.update(i * 0.05, 0.05, controls.position, camera.position, camera, controls.position, false, 'bike');
    const bike = controls.bicycle.obstacle;
    for (const person of city.pedestrianObstacles) {
      assert.ok(person.maxX <= bike.minX || person.minX >= bike.maxX || person.maxZ <= bike.minZ || person.minZ >= bike.maxZ, 'a moving bicycle overlapped a pedestrian');
    }
  }
  key('keyup', 'KeyW');
}
function stopAndExit(controls) {
  assert.equal(controls.toggleDrive(), true);
  for (let i = 0; i < 120 && controls.state.mode === 'bike'; i += 1) controls.update(0.05);
  assert.equal(controls.state.mode, 'walk', controls.state.driveNotice);
}

test('the bay and plaza bicycles remain independent through riding, parking and returning', () => {
  const { scene, city, camera, controls } = fixture();
  const bikes = scene.children.filter((object) => object.name === 'player bicycle');
  assert.equal(bikes.length, 2);
  const home = bikes.find((object) => object.position.x < 100), bay = bikes.find((object) => object.position.x > 800);
  const initialHome = home.position.clone(), initialBay = bay.position.clone();
  const bikeBoxes = city.obstacles.filter((box) => box.role === 'bicycle');
  assert.equal(bikeBoxes.length, 2);
  for (const box of bikeBoxes) assert.equal(city.obstacles.filter((other) => other === box).length, 1);
  assert.equal(controls.travelTo(city.map.bayMobility.x, city.map.bayMobility.z), true);
  controls.state.yaw = 0;
  key('keydown', 'KeyD');
  for (let i = 0; i < 20 && Math.hypot(controls.position.x - bay.position.x, controls.position.z - bay.position.z) > 2; i += 1) controls.update(0.05);
  key('keyup', 'KeyD');
  assert.ok(Math.hypot(controls.position.x - bay.position.x, controls.position.z - bay.position.z) <= 2, 'the bike cannot be reached from the mapped entrance');
  assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
  assert.equal(controls.state.mode, 'bike');
  assert.equal(controls.bicycle.group, bay);
  const bayBox = controls.bicycle.obstacle;
  assert.equal(controls.toggleFlight(), false);
  assert.equal(controls.travelTo(0, 0), false);
  const player = controls.position.clone();
  assert.equal(controls.toggleObservation(), true);
  assert.equal(controls.toggleObservation(), true);
  assert.ok(controls.position.distanceTo(player) < 1e-7);
  ride(controls, city, camera, 4);
  assert.ok(bay.position.distanceTo(initialBay) > 8, 'the shared bike did not leave the station');
  assert.equal(controls.toggleObservation(), false, 'a moving rider entered observation');
  assert.ok(city.nearbyObstacles(bay.position.x, bay.position.z).includes(bayBox));
  stopAndExit(controls);
  const parkedBay = bay.position.clone();
  assert.equal(bayBox.parked, true);
  assert.equal(controls.toggleFlight(), true);
  assert.equal(controls.toggleFlight(), true);
  assert.ok(bay.position.distanceTo(parkedBay) < 1e-7, 'flight changed the parked bike');
  assert.ok(home.position.distanceTo(initialHome) < 1e-7, 'the plaza bicycle moved when the bay bicycle was ridden');
  assert.equal(controls.travelTo(home.position.x - 1.6, home.position.z), true);
  assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
  assert.equal(controls.bicycle.group, home);
  ride(controls, city, camera, 2);
  assert.ok(home.position.distanceTo(initialHome) > 1, 'the plaza bicycle did not move');
  stopAndExit(controls);
  const parkedHome = home.position.clone();
  assert.ok(bay.position.distanceTo(parkedBay) < 1e-7, 'the parked bay bike was reset');
  assert.equal(controls.travelTo(bay.position.x - 1.6, bay.position.z), true);
  assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
  assert.equal(controls.bicycle.group, bay);
  stopAndExit(controls);
  assert.ok(home.position.distanceTo(parkedHome) < 1e-7, 'the parked plaza bike was reset');
  for (const box of bikeBoxes) assert.equal(city.obstacles.filter((other) => other === box).length, 1);
});

test('a pedestrian approaching the parked bay bicycle does not walk through it', () => {
  const { scene, city } = fixture();
  const bay = scene.children.find((object) => object.name === 'player bicycle' && object.position.x > 800);
  const bike = city.obstacles.find((box) => box.role === 'bicycle' && box.minX > 800);
  const walkers = createPedestrians(new THREE.Scene(), {
    limit: city.limit, coastX: city.limit, groundHeight: city.groundHeight, obstaclesAt: city.nearbyObstacles,
    trafficAspect: () => 'red', canSpawn: () => true,
    routes: [{ points: [{ x: bay.position.x - 18, z: bay.position.z }, { x: bay.position.x + 18, z: bay.position.z }], capacity: 1 }],
  });
  const observer = new THREE.Vector3(bay.position.x, bay.position.y + 1.7, bay.position.z + 12);
  let person, approached = false, previous, waiting = 0, passed = false, closest = Infinity;
  for (let tick = 0; tick < 1000 && !passed && waiting < 20; tick += 1) {
    walkers.update(tick * 0.1, 0.1, observer);
    if (!person || !walkers.obstacles.includes(person)) person = walkers.obstacles.find((box) => {
      const x = (box.minX + box.maxX) / 2, z = (box.minZ + box.maxZ) / 2;
      return x > bay.position.x - 19 && x < bay.position.x + 19 && Math.abs(z - bay.position.z) < 0.3;
    });
    if (!person) continue;
    assert.ok(person.maxX <= bike.minX || person.minX >= bike.maxX || person.maxZ <= bike.minZ || person.minZ >= bike.maxZ, 'the pedestrian overlapped the bicycle');
    const x = (person.minX + person.maxX) / 2;
    closest = Math.min(closest, Math.abs(x - bay.position.x));
    if (Math.abs(x - bay.position.x) < 3) approached = true;
    if (approached && x > bay.position.x + 3) passed = true;
    waiting = approached && previous !== undefined && Math.abs(x - previous) < 0.001 ? waiting + 1 : 0;
    previous = x;
  }
  assert.ok(approached && (passed || waiting >= 20), `the pedestrian did not approach and yield to the bicycle; closest x distance ${closest}`);
});

test('the bridge patrol waits for a parked shared bicycle and resumes when it is ridden away', () => {
  const scene = new THREE.Scene(), obstacles = [], pedestrians = [];
  const city = { limit: 1079, obstacles, pedestrianObstacles: pedestrians, bicycleSpawns: [{ x: 560, z: -453.2, heading: 0 }],
    nearbyObstacles: () => obstacles, addDynamicObstacle(box) { obstacles.push(box); } };
  const ground = () => 0;
  const patrol = createBayPatrol(scene, { groundHeight: ground, obstaclesAt: city.nearbyObstacles, pedestrians, registerObstacle: city.addDynamicObstacle });
  const bicycle = createBicycle(scene, city, ground), observer = new THREE.Vector3(10000, 1.7, 10000);
  const shared = scene.children.find((object) => object.name === 'player bicycle' && object.position.x > 500);
  const sharedBox = obstacles.find((box) => box.role === 'bicycle' && box.minX > 500);
  let stopped = false;
  for (let tick = 0; tick < 1200 && !stopped; tick += 1) {
    patrol.update(0.05, observer);
    assert.ok(patrol.obstacle.maxX <= sharedBox.minX || patrol.obstacle.minX >= sharedBox.maxX || patrol.obstacle.maxZ <= sharedBox.minZ || patrol.obstacle.minZ >= sharedBox.maxZ, 'the patrol overlapped the parked bike');
    stopped = patrol.group.position.x > 540 && patrol.travelSpeed < 0.05;
  }
  assert.ok(stopped, 'the patrol did not stop behind the parked bike');
  assert.equal(bicycle.enter(new THREE.Vector3(560, 1.7, -451.5)).ok, true);
  assert.equal(bicycle.group, shared);
  for (let tick = 0; tick < 300 && patrol.group.position.x < 562; tick += 1) {
    bicycle.update(0.05, 1, 0, false);
    observer.set(shared.position.x, 1.7, shared.position.z);
    patrol.update(0.05, observer);
    assert.ok(patrol.obstacle.maxX <= sharedBox.minX || patrol.obstacle.minX >= sharedBox.maxX || patrol.obstacle.maxZ <= sharedBox.minZ || patrol.obstacle.minZ >= sharedBox.maxZ, 'the patrol overlapped the moving bike');
  }
  assert.ok(shared.position.z < -460 && patrol.group.position.x >= 562, 'the patrol did not resume after the bicycle left');
});
