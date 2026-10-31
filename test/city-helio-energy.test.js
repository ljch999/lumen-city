import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createHelioTower } from '../src/city/buildings.js';
import { HELIO_ENERGY, createHelioActivity, nearHelioConsole } from '../src/city/helio-energy.js';
import { createControls } from '../src/city/controls.js';
import { cityPlaces } from '../src/city/city-places.js';
import { isWalkable } from '../src/city/navigation.js';
import { createRoadRouter, createNavigationTracker, roadGuidance, walkingNavigationAreas } from '../src/city/road-routing.js';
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

function fixture() {
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), start = new Surface();
  camera.position.set(4, 1.7, 35);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  return { scene, city, camera, controls };
}
function key(type, code) {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function walkUntil(controls, code, arrived) {
  key('keydown', code);
  for (let i = 0; i < 250 && !arrived(); i += 1) controls.update(0.05);
  key('keyup', code);
  assert.ok(arrived(), `walk was blocked at ${controls.position.toArray()}`);
}

test('gallery doorway is visibly open and physical walls and energy exhibits block walking', () => {
  const model = createHelioTower(); model.group.updateMatrixWorld(true);
  for (const x of [-1.2, 0, 1.2]) {
    const hit = new THREE.Raycaster(new THREE.Vector3(x, 1.7, 13), new THREE.Vector3(0, 0, -1)).intersectObject(model.group, true)[0];
    assert.ok(hit && hit.distance > 18, 'the street entrance is visually blocked');
  }
  for (const [x, z] of [[0, 11.7], [0, 8], [0, 0], [0, -4]]) assert.equal(isWalkable(x, z, model.colliders, 100), true);
  for (const [x, z] of [[5, 10.3], [10.3, 0], [0, -10.3], [-5.4, -1.8], [5.4, -1.8], [0, -6.2]]) {
    assert.equal(isWalkable(x, z, model.colliders, 100), false, `visible wall or exhibit has no collision at ${x}, ${z}`);
  }
  for (const name of ['Helio solar panel', 'Helio battery cell', 'Helio control cabinet']) assert.ok(model.group.getObjectByName(name));
});

test('actual player travels to the entrance, reaches the console, changes its simulation and walks back out', () => {
  const { city, controls } = fixture(), site = HELIO_ENERGY;
  const record = city.buildings.find((item) => item.type === 'helioEnergy');
  assert.ok(record); assert.deepEqual([record.x, record.z, record.scaleY, record.rotation], [site.x, site.z, 1, 0]);
  const place = cityPlaces(city).find(([name]) => name === 'HELIO 城市能源体验中心·入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  controls.state.yaw = 0;
  walkUntil(controls, 'KeyW', () => nearHelioConsole(controls.position));
  assert.match(city.helio.hint(controls.position), /模拟/);
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /储能电池/);
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /太阳能/);
  walkUntil(controls, 'KeyS', () => controls.position.z > site.entranceZ);
  assert.equal(city.walkSurface(site.x, site.z, 0), 0);
  assert.equal(city.walkSurface(site.x, site.z, 8), null);
});

test('navigation reaches the entrance without crossing obstacles and recognizes its walking connector', () => {
  const { city } = fixture(), site = HELIO_ENERGY, destination = { x: site.entranceX, z: site.entranceZ };
  const tracker = createNavigationTracker(createRoadRouter(city), city.districtAt); tracker.setDestination(destination);
  const result = tracker.update(new THREE.Vector3(135, 1.7, -135), 'walk').route;
  assert.equal(result.ok, true, result.reason);
  assert.ok(Math.hypot(result.path.at(-1).x - destination.x, result.path.at(-1).z - destination.z) < 0.01);
  for (let i = 1; i < result.path.length; i += 1) {
    const a = result.path[i - 1], b = result.path[i], steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25);
    for (let step = 0; step <= steps; step += 1) {
      const x = THREE.MathUtils.lerp(a.x, b.x, step / steps), z = THREE.MathUtils.lerp(a.z, b.z, step / steps);
      const fixed = city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));
      assert.ok(isWalkable(x, z, fixed, city.limit), `route intersects obstacle at ${x}, ${z}`);
    }
  }
  const barrier = { minX: site.x - 3, maxX: site.x + 3, minZ: site.z + 12.1, maxZ: site.z + 12.7, kind: 'building' };
  const blocked = createRoadRouter({ ...city, obstacles: [...city.obstacles, barrier] }).route({ x: 135, z: -135 }, destination, 'walk');
  assert.ok(!blocked.ok || Math.hypot(blocked.path.at(-1).x - destination.x, blocked.path.at(-1).z - destination.z) > 0.1);
  const displaced = { x: site.x + 2.5, y: 1.7, z: site.z + 13 }, context = { areas: walkingNavigationAreas(city.map), start: result.start, end: result.end };
  const walk = roadGuidance(displaced, result.path, { ...context, mode: 'walk' });
  assert.equal(walk.inWalkArea, true); assert.equal(walk.rejoining, true);
  assert.equal(roadGuidance(displaced, result.path, { ...context, mode: 'drive' }).inWalkArea, false);
});

test('lobby and canopy shelter rain and map travel avoids the actual upper tower', () => {
  const { city, camera, controls } = fixture(), site = HELIO_ENERGY; city.toggleWeather();
  for (const [x, z, sheltered] of [[0, 0, true], [0, 10.8, true], [0, 13, false]]) {
    camera.position.set(site.x + x, 1.7, site.z + z); city.update(0.5, 0.5, controls.position, camera.position, camera);
    assert.equal(city.underRainRoof, sheltered, `wrong rain shelter at ${x}, ${z}`);
  }
  assert.equal(controls.toggleFlight(), true); controls.position.set(site.x + 25, 8, site.z);
  assert.equal(controls.travelTo(site.x, site.z), true);
  const flight = city.nearbyLayerObstacles(controls.position.x, controls.position.z).filter((box) => box.kind === 'building' && box.minY < 8 && box.maxY > 8);
  assert.ok(isWalkable(controls.position.x, controls.position.z, flight, city.limit));
  assert.equal(controls.toggleObservation(), true); camera.position.y = 15;
  assert.equal(controls.travelTo(site.x, site.z), true);
  const upper = city.nearbyLayerObstacles(camera.position.x, camera.position.z).filter((box) => box.kind === 'building' && box.minY < 15 && box.maxY > 15);
  assert.ok(isWalkable(camera.position.x, camera.position.z, upper, city.limit));
});

test('simulation screen and animation change with the selected source and stop when streamed out', () => {
  const activity = createHelioActivity(), pulse = activity.group.getObjectByName('Helio energy pulse');
  const display = activity.group.getObjectByName('Helio interactive display'), before = display.material.map.version;
  activity.update(1, true); const first = pulse.position.x;
  activity.update(1, true); assert.notEqual(pulse.position.x, first);
  activity.advance(); assert.ok(display.material.map.version > before);
  activity.update(0, true); assert.ok(pulse.position.x > 0);
  const hidden = pulse.position.x; activity.update(5, false);
  assert.equal(activity.group.visible, false); assert.equal(pulse.position.x, hidden);
});

test('upper-tower geometry is covered by its actual layered collision volumes', () => {
  const model = createHelioTower(); model.group.updateMatrixWorld(true);
  const instance = new THREE.Matrix4(), matrix = new THREE.Matrix4(), point = new THREE.Vector3(); let checked = 0;
  for (const part of model.group.children.slice(1)) part.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const positions = mesh.geometry.getAttribute('position');
    for (let index = 0; index < (mesh.isInstancedMesh ? mesh.count : 1); index += 1) {
      if (mesh.isInstancedMesh) { mesh.getMatrixAt(index, instance); matrix.multiplyMatrices(mesh.matrixWorld, instance); }
      else matrix.copy(mesh.matrixWorld);
      for (let vertex = 0; vertex < positions.count; vertex += 1) {
        point.fromBufferAttribute(positions, vertex).applyMatrix4(matrix);
        if (point.y < 4.74) continue;
        checked += 1;
        assert.ok(model.layerColliders.some((box) => point.y >= box.minY - 0.02 && point.y <= box.maxY + 0.02 &&
          point.x >= box.minX - 0.02 && point.x <= box.maxX + 0.02 && point.z >= box.minZ - 0.02 && point.z <= box.maxZ + 0.02),
        `upper tower vertex has no collision at ${point.x}, ${point.y}, ${point.z}`);
      }
    }
  });
  assert.ok(checked > 100);
});
