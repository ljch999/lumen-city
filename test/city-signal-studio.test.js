import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRIFT_ROBOTICS } from '../src/city/drift-robotics.js';
import { SIGNAL_STUDIO, SIGNAL_ROOFS, SIGNAL_NAVIGATION_ROUTES, createSignalStudio, nearSignalConsole } from '../src/city/signal-studio.js';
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
function fixed(city, x, z) {
  return city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));
}

test('the street entrance reaches the audio console and cycles simulated modes', () => {
  const { city, camera, controls } = fixture(), site = SIGNAL_STUDIO;
  const place = cityPlaces(city).find(([name]) => name === '滨海·SIGNAL 声音工作室入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1, 3)), true); controls.state.yaw = Math.PI;
  walkUntil(controls, 'KeyW', () => controls.position.z > site.z + 1.5);
  assert.ok(nearSignalConsole(controls.position));
  camera.position.copy(controls.position); city.update(0, 0, controls.position, camera.position, camera);
  assert.equal(city.signalStudio.group.visible, true);
  const display = city.signalStudio.group.getObjectByName('Signal simulated waveform display');
  const meter = city.signalStudio.group.getObjectByName('Signal simulated level meter');
  const faders = city.signalStudio.group.getObjectByName('Signal simulated faders'), matrix = new THREE.Matrix4();
  assert.ok(faders && faders.count === 11, 'the desk does not have eleven moving faders');
  const positions = () => Array.from({ length: faders.count }, (_, i) => { faders.getMatrixAt(i, matrix); return matrix.elements[14]; });
  const version = display.material.map.version, initial = meter.scale.y;
  city.update(0.3, 0.3, controls.position, camera.position, camera); assert.notEqual(meter.scale.y, initial);
  const voice = positions(); let music;
  for (const mode of ['音乐节拍', '静音', '语音波形']) {
    assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, new RegExp(mode));
    city.update(0.6, 0.3, controls.position, camera.position, camera);
    if (mode === '静音') assert.equal(meter.scale.y, 0.03);
    else assert.ok(meter.scale.y > 0.03);
    if (mode === '语音波形') city.update(1, 0.4, controls.position, camera.position, camera);
    const current = positions();
    assert.ok(current.every((z) => z >= -3.8 && z <= -3.0), 'a fader left its track');
    if (mode === '音乐节拍') {
      music = current;
      assert.ok(current.some((z, i) => Math.abs(z - voice[i]) > 0.1), 'music did not move the faders');
    } else if (mode === '静音') {
      assert.ok(current.every((z, i) => z > music[i] + 0.2), 'mute did not lower the faders');
    } else {
      assert.ok(current.every((z, i) => Math.abs(z - voice[i]) < 0.03), 'voice settings were not restored');
    }
  }
  assert.ok(display.material.map.version > version);
  walkUntil(controls, 'KeyS', () => controls.position.z < site.entranceZ);
});

test('the player can use the console while a guest pauses in the recording room', () => {
  const { city, camera, controls, scene } = fixture(), site = SIGNAL_STUDIO;
  assert.equal(controls.travelTo(site.x - 0.8, site.z + 2), true);
  camera.position.set(333, 6, 196); camera.lookAt(site.x, 1, site.z);
  const hips = scene.getObjectByName('pedestrians hips'), matrix = new THREE.Matrix4(), index = hips.count - 11;
  let reached = false;
  for (let tick = 0; tick < 1000 && !reached; tick += 1) {
    city.update(tick * 0.1, 0.1, controls.position, camera.position, camera, camera.position);
    if (hips.geometry.getAttribute('instanceFade').getX(index) < 0.02) continue;
    hips.getMatrixAt(index, matrix);
    reached = Math.hypot(matrix.elements[12] - site.x - 3.5, matrix.elements[14] - site.z - 0.8) < 0.1;
  }
  assert.ok(reached, 'the guest did not reach the recording room');
  assert.equal(controls.travelTo(site.entranceX, site.entranceZ), true); controls.state.yaw = Math.PI;
  walkUntil(controls, 'KeyW', () => controls.position.z > site.z + 1.5);
  assert.ok(nearSignalConsole(controls.position));
  assert.ok(Math.hypot(controls.position.x - matrix.elements[12], controls.position.z - matrix.elements[14]) > 2);
  assert.equal(controls.toggleDrive(), true);
  assert.match(controls.state.driveNotice, /模拟/);
});

test('the recording booth opens to the public aisle while its glazed partition remains solid', () => {
  const { controls } = fixture(), site = SIGNAL_STUDIO;
  controls.position.set(site.x, 1.7, site.z - 2.85); controls.state.yaw = Math.PI;
  walkUntil(controls, 'KeyA', () => controls.position.x > site.x + 4);
  walkUntil(controls, 'KeyW', () => controls.position.z > site.z - 0.4);
  walkUntil(controls, 'KeyS', () => controls.position.z < site.z - 2.8);
  walkUntil(controls, 'KeyD', () => controls.position.x < site.x + 0.2);
  controls.position.set(site.x, 1.7, site.z + 3); controls.state.yaw = -Math.PI / 2;
  key('keydown', 'KeyW'); for (let i = 0; i < 40; i += 1) controls.update(0.05); key('keyup', 'KeyW');
  assert.ok(controls.position.x < site.x + 1.45, 'walked through the booth glazing');
});

test('the new studio keeps neighboring sites and the existing palm and lamp clear', () => {
  const { city } = fixture(), site = SIGNAL_STUDIO, model = createSignalStudio();
  const record = city.buildings.find((item) => item.type === 'signalStudio');
  assert.ok(record); assert.equal(record.x, site.x); assert.equal(record.z, site.z); assert.equal(record.rotation, Math.PI);
  assert.equal(record.scaleX, 1); assert.equal(record.scaleZ, 1);
  assert.deepEqual([record.obstacle.minX, record.obstacle.maxX, record.obstacle.minZ, record.obstacle.maxZ], [326.5, 348.5, 191.5, 213.5]);
  assert.ok(city.buildings.some((item) => item.type === 'harborStation' && item.x === HARBOR_STATION.x && item.z === HARBOR_STATION.z));
  assert.ok(city.buildings.some((item) => item.type === 'driftRobotics' && item.x === DRIFT_ROBOTICS.x && item.z === DRIFT_ROBOTICS.z));
  model.group.updateMatrixWorld(true); const bounds = new THREE.Box3().setFromObject(model.group);
  assert.ok(bounds.min.x >= -model.width / 2 - 0.001 && bounds.max.x <= model.width / 2 + 0.001 && bounds.min.z >= -model.depth / 2 - 0.001 && bounds.max.z <= model.depth / 2 + 0.001 && bounds.max.y <= model.height + 0.001, `model bounds ${bounds.min.toArray()} / ${bounds.max.toArray()}`);
  assert.ok(fixed(city, 321.15, 193.5).some((box) => box.kind === 'prop' && box.minX < 321.15 && box.maxX > 321.15));
  assert.ok(fixed(city, 353.85, 211.5).some((box) => box.kind === 'streetlight' && box.minX < 353.85 && box.maxX > 353.85));
});

test('the roof shelters the rooms and prevents landing through the equipment tower', () => {
  const { city, camera, controls } = fixture(), site = SIGNAL_STUDIO; city.toggleWeather();
  for (const [x, z, sheltered] of [[site.x, site.z, true], [site.x, site.z - 10, true], [site.x, site.z - 12.5, false]]) {
    camera.position.set(x, 1.7, z); city.update(0.5, 0.5, controls.position, camera.position, camera, camera.position);
    assert.equal(city.underRainRoof, sheltered, `incorrect rain shelter at ${x}, ${z}`);
  }
  assert.equal(controls.toggleFlight(), true); controls.position.set(site.x, 3.2, site.z);
  assert.equal(controls.toggleFlight(), true); assert.ok(Math.hypot(controls.position.x - site.x, controls.position.z - site.z) < 0.1);
  assert.equal(controls.toggleFlight(), true); controls.position.set(site.x, 7.8, site.z);
  assert.equal(controls.toggleFlight(), true);
  assert.ok(!SIGNAL_ROOFS.some((roof) => controls.position.x >= roof.minX && controls.position.x <= roof.maxX && controls.position.z >= roof.minZ && controls.position.z <= roof.maxZ && roof.minY < 6.35), 'flight landed through the studio roof');
  controls.toggleFlight(); controls.position.set(site.x - 20, 14, site.z + 4);
  assert.equal(controls.travelTo(site.x - 6.2, site.z + 4), true);
  assert.ok(Math.abs(controls.position.x - (site.x - 6.2)) > 3 || Math.abs(controls.position.z - (site.z + 4)) > 3, 'flight map travel entered the equipment tower');
});

test('the studio and harbor connect along the existing pavement and crossing', () => {
  const { city } = fixture(), site = SIGNAL_STUDIO, router = createRoadRouter(city);
  for (const path of SIGNAL_NAVIGATION_ROUTES) for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1], b = path[i], count = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2));
    for (let step = 0; step <= count; step += 1) {
      const x = THREE.MathUtils.lerp(a.x, b.x, step / count), z = THREE.MathUtils.lerp(a.z, b.z, step / count);
      assert.ok(isWalkable(x, z, fixed(city, x, z), city.limit), `route intersects a fixed obstacle at ${x}, ${z}`);
    }
  }
  const route = router.route({ x: site.entranceX, z: site.entranceZ }, { x: HARBOR_STATION.entranceX, z: HARBOR_STATION.entranceZ }, 'walk');
  assert.equal(route.ok, true, route.reason);
  assert.ok(route.path.some((point) => Math.hypot(point.x - 360, point.z - 185.5) < 0.1), 'route missed the sidewalk crossing');
});

test('low-altitude map travel clears the lowered monitors and avoids the microphones', () => {
  const { controls } = fixture(), site = SIGNAL_STUDIO;
  assert.equal(controls.toggleFlight(), true);
  for (const [x, z] of [[site.x - 2.6, site.z + 4.28], [site.x - 5.6, site.z + 4.28]]) {
    controls.position.set(site.x - 16, 3.82, site.z);
    assert.equal(controls.travelTo(x, z), true);
    assert.ok(Math.hypot(controls.position.x - x, controls.position.z - z) < 0.1, 'lower monitor blocked space above it');
  }
  for (const [x, z] of [[site.x + 7, site.z + 3], [site.x + 5, site.z + 3]]) {
    controls.position.set(site.x - 16, 3.82, site.z);
    assert.equal(controls.travelTo(x, z), true);
    assert.ok(Math.hypot(controls.position.x - x, controls.position.z - z) > 0.3, 'map travel placed the player in a microphone');
  }
  controls.position.set(site.x - 16, 3.82, site.z);
  assert.equal(controls.travelTo(site.x, site.z), true);
  assert.ok(Math.hypot(controls.position.x - site.x, controls.position.z - site.z) < 0.1, 'equipment collision blocked the aisle');
});

test('a visitor can walk the pavement and crossing between SIGNAL and HARBOR in both directions', () => {
  const { controls } = fixture(), site = SIGNAL_STUDIO;
  assert.equal(controls.travelTo(site.entranceX, site.entranceZ), true);
  controls.state.yaw = 0;
  walkUntil(controls, 'KeyW', () => controls.position.z < 185.6);
  controls.state.yaw = -Math.PI / 2;
  walkUntil(controls, 'KeyW', () => controls.position.x > HARBOR_STATION.x - 0.1);
  controls.state.yaw = Math.PI;
  walkUntil(controls, 'KeyW', () => controls.position.z > HARBOR_STATION.entranceZ - 0.1);
  walkUntil(controls, 'KeyS', () => controls.position.z < 185.6);
  controls.state.yaw = Math.PI / 2;
  walkUntil(controls, 'KeyW', () => controls.position.x < site.x + 0.1);
  controls.state.yaw = Math.PI;
  walkUntil(controls, 'KeyW', () => controls.position.z > site.entranceZ - 0.1);
});

test('the waveform remains visible above the desk from the interaction marker', () => {
  const model = createSignalStudio(); model.group.updateMatrixWorld(true);
  const eye = new THREE.Vector3(0.8, 1.7, -2.0);
  for (const x of [1.5, 2.8, 4.2, 5.8, 6.9]) for (const y of [2.62, 2.95, 3.3]) {
    const target = new THREE.Vector3(x, y, -8.95), direction = target.clone().sub(eye);
    const ray = new THREE.Raycaster(eye, direction.clone().normalize(), 0, direction.length());
    const blockers = ray.intersectObject(model.group, true).filter((hit) => !hit.object.material.transparent);
    assert.equal(blockers.length, 0, `waveform is obscured at ${x}, ${y}`);
  }
});
