import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createBuilding, createWestMaterialOffice } from '../src/city/buildings.js';
import { WEST_MATERIAL_LAB, WEST_MATERIAL_ROOFS, nearWestMaterialConsole } from '../src/city/west-material-lab.js';
import { createControls } from '../src/city/controls.js';
import { cityPlaces } from '../src/city/city-places.js';
import { isWalkable } from '../src/city/navigation.js';
import { createRoadRouter, createNavigationTracker } from '../src/city/road-routing.js';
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
function underRoof(x, z, roof) { return x >= roof.minX && x <= roof.maxX && z >= roof.minZ && z <= roof.maxZ; }

test('the original office tower remains above the new research lobby', () => {
  const { city } = fixture(), old = createBuilding('office'), updated = createWestMaterialOffice();
  const record = city.buildings.find((item) => item.type === 'materialResearch');
  assert.ok(record); assert.equal(record.x, WEST_MATERIAL_LAB.x); assert.equal(record.z, WEST_MATERIAL_LAB.z);
  assert.equal(record.rotation, Math.PI); assert.equal(record.scaleY, WEST_MATERIAL_LAB.scaleY);
  assert.equal(record.height, old.height * record.scaleY);
  function upperBounds(model) {
    model.group.updateMatrixWorld(true);
    return model.group.children.map((child) => new THREE.Box3().setFromObject(child))
      .filter((bounds) => !bounds.isEmpty() && bounds.min.y >= 4.74)
      .map((bounds) => [...bounds.min.toArray(), ...bounds.max.toArray()].map((value) => Math.round(value * 10000) / 10000))
      .sort((a, b) => a.join(',').localeCompare(b.join(',')));
  }
  assert.deepEqual(upperBounds(updated), upperBounds(old), 'the upper office tower changed during the lobby conversion');
});

test('the mapped entrance leads to the sample station, cycles three samples, and returns outside', () => {
  const { city, camera, controls } = fixture(), site = WEST_MATERIAL_LAB;
  const place = cityPlaces(city).find(([name]) => name === '西港·LATTICE 精密材料研究中心入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1, 3)), true); controls.state.yaw = Math.PI;
  walkUntil(controls, 'KeyW', () => controls.position.z > site.z - 1.5);
  walkUntil(controls, 'KeyD', () => controls.position.x < site.x - 7.2);
  assert.ok(nearWestMaterialConsole(controls.position));
  camera.position.copy(controls.position); city.update(0, 0, controls.position, camera.position, camera);
  const samples = [1, 2, 3].map((index) => city.westMaterial.group.getObjectByName(`Lattice material sample ${index}`));
  assert.ok(samples.every(Boolean)); assert.deepEqual(samples.map((sample) => sample.visible), [true, false, false]);
  city.westMaterial.group.updateMatrixWorld(true);
  const platterTop = new THREE.Box3().setFromObject(city.westMaterial.group.getObjectByName('Lattice sample platter')).max.y;
  for (const sample of samples) {
    const bottom = new THREE.Box3().setFromObject(sample).min.y;
    assert.ok(Math.abs(bottom - platterTop) < 0.001, `${sample.name} floats above or sinks into the platter`);
  }
  for (const [index, label] of [[1, /陶瓷/], [2, /再生/], [0, /合金/]]) {
    assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, label);
    assert.deepEqual(samples.map((sample) => sample.visible), samples.map((_, current) => current === index));
  }
  walkUntil(controls, 'KeyA', () => controls.position.x > site.x - 0.1);
  walkUntil(controls, 'KeyS', () => controls.position.z < site.entranceZ);
  assert.ok(Math.abs(controls.position.y - 1.7) < 0.01);
});

test('the facade and research furniture have visible openings and matching collisions', () => {
  const { city } = fixture(), site = WEST_MATERIAL_LAB, model = createWestMaterialOffice();
  model.group.updateMatrixWorld(true);
  const entry = new THREE.Raycaster(new THREE.Vector3(0, 1.7, 12), new THREE.Vector3(0, 0, -1)).intersectObject(model.group, true)[0];
  assert.ok(entry && entry.distance > 12, `entrance is visually blocked by ${entry?.object.name}`);
  const window = new THREE.Raycaster(new THREE.Vector3(5.8, 1.7, 12), new THREE.Vector3(0, 0, -1)).intersectObject(model.group, true)[0];
  assert.equal(window?.object.name, 'Lattice facade glazing');
  const fixed = (x, z) => city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));
  for (const [x, z] of [[site.x + 5, site.z + 1.55], [site.x - 4.5, site.z + 2.3], [site.x - 7.5, site.z + 0.4]]) {
    assert.equal(isWalkable(x, z, fixed(x, z), city.limit), false, `research furniture lacks collision at ${x}, ${z}`);
  }
  assert.ok(isWalkable(site.x, site.z, fixed(site.x, site.z), city.limit));
  assert.equal(isWalkable(site.x - 5.8, site.z - 7.8, fixed(site.x - 5.8, site.z - 7.8), city.limit), false);
});

test('flight avoids the roof and canopy but can descend inside the lobby', () => {
  const site = WEST_MATERIAL_LAB;
  for (const [x, z, feet] of [[site.x, site.z, WEST_MATERIAL_ROOFS[0].maxY + 0.3], [site.x, site.z, WEST_MATERIAL_ROOFS[0].minY - 0.05],
    [site.x, site.z - 8.32, WEST_MATERIAL_ROOFS[1].minY - 0.05]]) {
    const { controls } = fixture(); assert.equal(controls.toggleFlight(), true);
    controls.position.set(x, feet + 1.7, z);
    const landed = controls.toggleFlight();
    if (!landed) { assert.equal(controls.state.mode, 'fly'); continue; }
    assert.ok(!WEST_MATERIAL_ROOFS.some((roof) => underRoof(controls.position.x, controls.position.z, roof) && roof.minY > controls.position.y - 1.7 && roof.minY <= feet + 0.915),
      `landing passed through a roof at ${controls.position.toArray()}`);
  }
  const { controls } = fixture(); assert.equal(controls.toggleFlight(), true);
  controls.position.set(site.x, 2.5, site.z); assert.equal(controls.toggleFlight(), true);
  assert.ok(Math.hypot(controls.position.x - site.x, controls.position.z - site.z) < 0.01);
  assert.ok(Math.abs(controls.position.y - 1.7) < 0.01);
});

test('flight map travel avoids the solid tower and rain stops under the entrance', () => {
  const { city, camera, controls } = fixture(), site = WEST_MATERIAL_LAB;
  assert.equal(controls.toggleFlight(), true); controls.position.set(site.x + 20, 15, site.z);
  assert.equal(controls.travelTo(site.x, site.z), true);
  assert.ok(Math.abs(controls.position.x - site.x) > 8.1 || Math.abs(controls.position.z - site.z) > 6.9, 'flight entered the upper tower');
  city.toggleWeather();
  for (const [z, expected] of [[site.z, true], [site.z - 8.32, true], [site.z - 12, false]]) {
    camera.position.set(site.x, 1.7, z); city.update(0.5, 0.5, controls.position, camera.position, camera, camera.position);
    assert.equal(city.underRainRoof, expected, `wrong rain shelter at ${z}`);
  }
});

test('the entrance joins a walkable route to nearby streets', () => {
  const { city } = fixture(), site = WEST_MATERIAL_LAB;
  const tracker = createNavigationTracker(createRoadRouter(city), city.districtAt);
  const destination = { x: site.entranceX, z: site.entranceZ }; tracker.setDestination(destination);
  const route = tracker.update(new THREE.Vector3(-495, 1.7, 630), 'walk').route;
  assert.equal(route.ok, true, route.reason);
  assert.ok(Math.hypot(route.path.at(-1).x - destination.x, route.path.at(-1).z - destination.z) < 0.01);
  for (let i = 1; i < route.path.length; i += 1) {
    const a = route.path[i - 1], b = route.path[i], count = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25));
    for (let step = 0; step <= count; step += 1) {
      const x = THREE.MathUtils.lerp(a.x, b.x, step / count), z = THREE.MathUtils.lerp(a.z, b.z, step / count);
      const fixed = city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));
      assert.ok(isWalkable(x, z, fixed, city.limit), `route intersects a fixed obstacle at ${x}, ${z}`);
    }
  }
});
