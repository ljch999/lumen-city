import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRIFT_ROBOTICS, DRIFT_ROOFS, createDriftRobotics, createDriftActivity, nearDriftConsole } from '../src/city/drift-robotics.js';
import { HARBOR_STATION } from '../src/city/harbor-station.js';
import { createControls } from '../src/city/controls.js';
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

test('the ROV stays within its workbench collision and its rotating blades clear the fixed ducts and guards', () => {
  const building = createDriftRobotics(), activity = createDriftActivity();
  const bench = building.colliders.find((box) => Math.abs(box.minX + 9) < 0.001 && Math.abs(box.maxX + 2.4) < 0.001 && Math.abs(box.minZ + 5.9) < 0.001 && Math.abs(box.maxZ + 1.7) < 0.001);
  assert.ok(bench, 'missing workbench collision');
  activity.group.position.set(0, 0, 0); activity.group.rotation.set(0, 0, 0);
  activity.group.updateMatrixWorld(true);
  const rov = activity.group.getObjectByName('DRIFT inspection ROV');
  const bounds = new THREE.Box3().setFromObject(rov);
  assert.ok(bounds.min.x >= bench.minX && bounds.max.x <= bench.maxX && bounds.min.z >= bench.minZ && bounds.max.z <= bench.maxZ && bounds.max.y <= bench.walkMaxY,
    `robot extends beyond its solid workbench: ${bounds.min.toArray()} / ${bounds.max.toArray()}`);
  const rims = rov.getObjectByName('DRIFT ROV thruster rims'), guards = rov.getObjectByName('DRIFT ROV thruster guards');
  const rimPositions = rims.geometry.attributes.position, guardMatrix = new THREE.Matrix4();
  let rimOpening = Infinity;
  for (let i = 0; i < rimPositions.count; i += 1) rimOpening = Math.min(rimOpening, Math.hypot(rimPositions.getX(i), rimPositions.getY(i)));
  const rotors = [];
  rov.traverse((object) => { if (object.name === 'DRIFT ROV thruster') rotors.push(object); });
  assert.equal(rotors.length, 4);
  for (const rotor of rotors) {
    const blades = rotor.getObjectByName('DRIFT ROV thruster blades'), bladeMatrix = new THREE.Matrix4();
    assert.equal(blades.count, 3);
    for (let blade = 0; blade < blades.count; blade += 1) {
      blades.getMatrixAt(blade, bladeMatrix);
      const vertices = blades.geometry.attributes.position, point = new THREE.Vector3();
      for (let i = 0; i < vertices.count; i += 1) {
        point.fromBufferAttribute(vertices, i).applyMatrix4(bladeMatrix);
        assert.ok(Math.hypot(point.x, point.y) < rimOpening - 0.01, 'rotating blade touches its duct');
      }
    }
    let guardCount = 0;
    for (let i = 0; i < guards.count; i += 1) {
      guards.getMatrixAt(i, guardMatrix);
      if (Math.abs(guardMatrix.elements[12] - rotor.position.x) > 0.01 || Math.abs(guardMatrix.elements[14] - rotor.position.z - 0.18) > 0.01) continue;
      assert.ok(guardMatrix.elements[14] - Math.abs(guardMatrix.elements[10]) / 2 > rotor.position.z + 0.08, 'fixed guard intersects the spinning hub');
      guardCount += 1;
    }
    assert.equal(guardCount, 2, 'the thruster lacks fixed guards');
  }
});

test('the mapped workshop opens to its control console and pauses and resumes the ROV', () => {
  const { city, camera, controls } = fixture(), site = DRIFT_ROBOTICS;
  const place = cityPlaces(city).find(([name]) => name === '滨海·DRIFT 海洋机器人工作室入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1, 3)), true); controls.state.yaw = Math.PI;
  walkUntil(controls, 'KeyW', () => controls.position.z > site.z - 2.3);
  walkUntil(controls, 'KeyD', () => controls.position.x < site.x - 0.8);
  assert.ok(nearDriftConsole(controls.position));
  camera.position.copy(controls.position); city.update(0, 0, controls.position, camera.position, camera);
  assert.equal(city.drift.group.visible, true);
  const rotor = city.drift.group.getObjectByName('DRIFT ROV thruster');
  city.update(0.5, 0.5, controls.position, camera.position, camera); const runningAngle = rotor.rotation.z;
  assert.ok(runningAngle > 0);
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /已暂停/);
  city.update(1, 0.5, controls.position, camera.position, camera); assert.equal(rotor.rotation.z, runningAngle);
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /继续运行/);
  city.update(1.5, 0.5, controls.position, camera.position, camera); assert.ok(rotor.rotation.z > runningAngle);
  walkUntil(controls, 'KeyA', () => controls.position.x > site.x - 0.2);
  walkUntil(controls, 'KeyS', () => controls.position.z < site.entranceZ);
});

test('the workshop replaces only its designated plot and has solid glazing and a clear door', () => {
  const { city, controls } = fixture(), site = DRIFT_ROBOTICS, model = createDriftRobotics();
  const record = city.buildings.find((item) => item.type === 'driftRobotics');
  assert.ok(record); assert.equal(record.x, site.x); assert.equal(record.z, site.z); assert.equal(record.rotation, Math.PI);
  assert.ok(city.buildings.some((item) => item.type === 'harborStation' && item.x === HARBOR_STATION.x && item.z === HARBOR_STATION.z));
  assert.ok(city.buildings.some((item) => item.x === 423.5 && item.z === 202.5 && item.type.startsWith('rowhouse')));
  model.group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model.group);
  assert.ok(bounds.min.x >= -model.width / 2 - 0.001 && bounds.max.x <= model.width / 2 + 0.001 && bounds.min.z >= -model.depth / 2 - 0.001 && bounds.max.z <= model.depth / 2 + 0.001 && bounds.max.y <= model.height + 0.001, `model bounds ${bounds.min.toArray()} / ${bounds.max.toArray()}`);
  for (let z = site.entranceZ; z <= site.z - 2.3; z += 0.15) assert.ok(isWalkable(site.x, z, fixed(city, site.x, z), city.limit), `entrance blocked at ${z}`);
  controls.position.set(site.x + 6.5, 1.7, site.entranceZ); controls.state.yaw = Math.PI;
  key('keydown', 'KeyW'); for (let i = 0; i < 40; i += 1) controls.update(0.05); key('keyup', 'KeyW');
  assert.ok(controls.position.z < site.z - 9.4, 'walked through the front glazing');
  controls.position.set(site.x - 2.18, 1.7, site.entranceZ);
  key('keydown', 'KeyW'); for (let i = 0; i < 40; i += 1) controls.update(0.05); key('keyup', 'KeyW');
  assert.ok(controls.position.z < site.z - 9.4, 'walked through the doorway frame');
});

test('rain shelter and flight landing respect the workshop roof and tower', () => {
  const { city, camera, controls } = fixture(), site = DRIFT_ROBOTICS; city.toggleWeather();
  for (const [x, z, sheltered] of [[site.x, site.z, true], [site.x, site.z - 10, true], [site.x, site.z - 12.5, false]]) {
    camera.position.set(x, 1.7, z); city.update(0.5, 0.5, controls.position, camera.position, camera, camera.position);
    assert.equal(city.underRainRoof, sheltered, `incorrect rain shelter at ${x}, ${z}`);
  }
  assert.equal(controls.toggleFlight(), true); controls.position.set(site.x, 3.2, site.z);
  assert.equal(controls.toggleFlight(), true);
  assert.ok(Math.hypot(controls.position.x - site.x, controls.position.z - site.z) < 0.1, 'indoor landing moved away');
  assert.equal(controls.toggleFlight(), true); controls.position.set(site.x, 8.7, site.z);
  assert.equal(controls.toggleFlight(), true);
  assert.ok(!DRIFT_ROOFS.some((roof) => controls.position.x >= roof.minX && controls.position.x <= roof.maxX && controls.position.z >= roof.minZ && controls.position.z <= roof.maxZ && roof.minY < 7.2), 'flight landed through roof');
  controls.toggleFlight(); controls.position.set(site.x - 20, 14, site.z + 4);
  assert.equal(controls.travelTo(site.x - 6, site.z + 4), true);
  assert.ok(Math.abs(controls.position.x - (site.x - 6)) > 3 || Math.abs(controls.position.z - (site.z + 4)) > 3, 'flight map travel entered the tower');
});

test('a walking player is stopped by a workshop stool', () => {
  const { controls } = fixture(), site = DRIFT_ROBOTICS;
  controls.position.set(site.x + 4.5, 1.7, site.z - 1.7); controls.state.yaw = Math.PI;
  key('keydown', 'KeyW'); for (let i = 0; i < 30; i += 1) controls.update(0.05); key('keyup', 'KeyW');
  assert.ok(controls.position.z < site.z - 1.15, 'walked through the stool');
});

test('the workshop entrance and harbor station connect on the walkable street network', () => {
  const { city } = fixture(), site = DRIFT_ROBOTICS, router = createRoadRouter(city);
  const route = router.route({ x: HARBOR_STATION.entranceX, z: HARBOR_STATION.entranceZ }, { x: site.entranceX, z: site.entranceZ }, 'walk');
  assert.equal(route.ok, true, route.reason);
  for (let i = 1; i < route.path.length; i += 1) {
    const a = route.path[i - 1], b = route.path[i], count = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25));
    for (let step = 0; step <= count; step += 1) {
      const x = THREE.MathUtils.lerp(a.x, b.x, step / count), z = THREE.MathUtils.lerp(a.z, b.z, step / count);
      assert.ok(isWalkable(x, z, fixed(city, x, z), city.limit), `route intersects a fixed obstacle at ${x}, ${z}`);
    }
  }
});
