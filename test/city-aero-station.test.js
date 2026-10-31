import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { SHELL_STATION } from '../src/city/shell-station.js';
import { AERO_STATION, AERO_NAVIGATION_ROUTES, AERO_ROOFS, AERO_ROTOR, createAeroStation, nearAeroControl } from '../src/city/aero-wind-station.js';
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
const local = (x, z) => [AERO_STATION.x - x, AERO_STATION.z - z];
const fixed = (city, x, z) => city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));

test('the wind demonstration is reachable and its rotor follows each simulated speed', () => {
  const { city, camera, controls } = fixture();
  const place = cityPlaces(city).find(([name]) => name === '滨海·AERO 风环境观测站入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  walkTo(controls, ...local(0, 4)); walkTo(controls, ...local(0, 2.5));
  assert.ok(nearAeroControl(controls.position));
  camera.position.copy(controls.position); city.update(0, 0.1, controls.position, camera.position, camera);
  assert.equal(city.aero.group.visible, true);
  const rotor = city.aero.group.getObjectByName('AERO rooftop demonstration rotor');
  const fan = city.aero.group.getObjectByName('AERO wind tunnel fan');
  assert.ok(rotor && fan);
  for (const [message, speed] of [['中风', 1.5], ['强风', 3], ['低风', 0.5]]) {
    assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, new RegExp(`${message}.*模拟`));
    const before = rotor.rotation.z, fanBefore = fan.rotation.z;
    city.update(1, 0.1, controls.position, camera.position, camera);
    assert.ok(Math.abs(rotor.rotation.z - before - speed * 0.1) < 1e-6);
    assert.ok(Math.abs(fan.rotation.z - fanBefore - speed * 0.2) < 1e-6);
  }
  walkTo(controls, AERO_STATION.entranceX, AERO_STATION.entranceZ);
});

test('the new building leaves its site and neighboring street furniture clear', () => {
  const { city } = fixture(), record = city.buildings.find((item) => item.type === 'aeroStation'), model = createAeroStation();
  assert.ok(record); assert.deepEqual([record.x, record.z, record.rotation, record.scaleX, record.scaleY, record.scaleZ], [382.5,517.5,Math.PI,1,1,1]);
  assert.ok(city.buildings.some((item) => item.type === 'shellStation' && item.x === SHELL_STATION.x && item.z === SHELL_STATION.z));
  model.group.updateMatrixWorld(true); const bounds = new THREE.Box3().setFromObject(model.group);
  assert.ok(bounds.min.x >= -10.001 && bounds.max.x <= 10.001 && bounds.min.z >= -10.501 && bounds.max.z <= 10.501 && bounds.max.y <= 14.551);
  assert.ok(fixed(city, 395.85, 481.5).some((box) => box.kind === 'streetlight' && box.minX < 395.85 && box.maxX > 395.85 && box.minZ < 481.5 && box.maxZ > 481.5));
});

test('SHELL and AERO connect both ways through the marked crossing', () => {
  const { city, controls } = fixture(), router = createRoadRouter(city);
  for (const path of AERO_NAVIGATION_ROUTES) for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1], b = path[i], count = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2);
    for (let step = 0; step <= count; step += 1) {
      const x = THREE.MathUtils.lerp(a.x, b.x, step / count), z = THREE.MathUtils.lerp(a.z, b.z, step / count);
      assert.ok(isWalkable(x, z, fixed(city, x, z), city.limit), `blocked path at ${x},${z}`);
    }
  }
  const shell = { x: SHELL_STATION.entranceX, z: SHELL_STATION.entranceZ }, aero = { x: AERO_STATION.entranceX, z: AERO_STATION.entranceZ };
  for (const [start, end] of [[shell, aero], [aero, shell]]) {
    const route = router.route(start, end, 'walk'); assert.equal(route.ok, true, route.reason);
    assert.ok(route.path.some(({ x, z }) => Math.abs(x - 396.5) < 0.15 && Math.abs(z - 495) <= 7), 'route missed crossing at z=495');
    assert.equal(controls.travelTo(start.x, start.z), true);
    for (const point of route.path) walkTo(controls, point.x, point.z);
  }
});

test('the roof shelters the hall while roof equipment and rotor keep safe flight selection', () => {
  const model = createAeroStation(); model.group.updateMatrixWorld(true);
  for (const [x, z] of [[0,0], [-5,3], [4,2]]) {
    const hit = new THREE.Raycaster(new THREE.Vector3(x, 15, z), new THREE.Vector3(0, -1, 0)).intersectObject(model.group, true)[0];
    const [wx, wz] = local(x, z), roof = AERO_ROOFS.find((box) => wx > box.minX && wx < box.maxX && wz > box.minZ && wz < box.maxZ);
    assert.ok(hit && roof && hit.point.y >= roof.minY && hit.point.y <= roof.maxY, `roof mismatch at ${x},${z}`);
  }
  const { city, camera, controls } = fixture(); city.toggleWeather();
  for (const [x, y, z, sheltered] of [[382.5,1.7,517.5,true], [382.5,1.7,507.8,true], [382.5,1.7,505,false], [382.5,8,517.5,false]]) {
    camera.position.set(x, y, z); city.update(0.5, 0.5, controls.position, camera.position, camera, camera.position);
    assert.equal(city.underRainRoof, sheltered, `incorrect rain cover at ${x},${y},${z}`);
  }
  assert.equal(controls.toggleFlight(), true);
  for (const [x, z, y, volume] of [[382.5,517.5,6.25,AERO_ROOFS[0]], [376.7,523,12.35,AERO_ROTOR]]) {
    assert.equal(controls.travelTo(x, z, y), true);
    assert.ok(!(controls.position.x > volume.minX && controls.position.x < volume.maxX && controls.position.z > volume.minZ && controls.position.z < volume.maxZ && controls.position.y > volume.minY && controls.position.y < volume.maxY));
  }
  city.aero.update(0, true); city.aero.group.updateMatrixWorld(true);
  const rotor = city.aero.group.getObjectByName('AERO rooftop demonstration rotor');
  for (const angle of [0, Math.PI / 6, Math.PI / 3, Math.PI / 2]) {
    rotor.rotation.z = angle; rotor.updateWorldMatrix(true, true); const bounds = new THREE.Box3().setFromObject(rotor);
    assert.ok(bounds.min.x >= AERO_ROTOR.minX && bounds.max.x <= AERO_ROTOR.maxX && bounds.min.z >= AERO_ROTOR.minZ && bounds.max.z <= AERO_ROTOR.maxZ && bounds.min.y >= AERO_ROTOR.minY && bounds.max.y <= AERO_ROTOR.maxY);
  }
});

test('observation and flight from above the roof do not move the player through it', () => {
  for (const mode of ['observation', 'flight']) {
    const { city, camera, controls } = fixture(), x = AERO_STATION.x, z = AERO_STATION.z - 4, roof = AERO_ROOFS[0];
    assert.ok(city.isLayeredArea(x, z));
    assert.equal(city.walkSurface(x, z, 0), 0);
    assert.equal(city.walkSurface(x, z, 30), null);
    if (mode === 'observation') {
      assert.equal(controls.toggleObservation(), true);
      camera.position.set(x, 30, z);
      assert.equal(controls.travelToObservation(), true);
    } else {
      assert.equal(controls.toggleFlight(), true);
      controls.position.set(x, 30, z);
      assert.equal(controls.toggleFlight(), true);
    }
    const p = controls.position;
    assert.ok(!(p.x > roof.minX && p.x < roof.maxX && p.z > roof.minZ && p.z < roof.maxZ && p.y < roof.minY),
      `${mode} moved through the roof to ${p.toArray()}`);
  }
});

test('the facade lights respond to day and night independently for each station model', () => {
  const day = createAeroStation(), other = createAeroStation();
  const light = (model) => model.group.children.find((item) => item.isInstancedMesh && item.material.emissiveIntensity === 0.06).material;
  const first = light(day), second = light(other);
  day.setNight(1); assert.ok(first.emissiveIntensity > 1); assert.equal(second.emissiveIntensity, 0.06);
  day.setNight(0); assert.equal(first.emissiveIntensity, 0.06);
});
