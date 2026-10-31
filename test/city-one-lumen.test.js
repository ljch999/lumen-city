import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createOneLumenBuilding } from '../src/city/buildings.js';
import { ONE_LUMEN } from '../src/city/one-lumen.js';
import { createOneLumenLift } from '../src/city/one-lumen-lift.js';
import { createControls } from '../src/city/controls.js';
import { cityPlaces } from '../src/city/city-places.js';
import { isWalkable } from '../src/city/navigation.js';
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
  camera.position.set(10.5, 1.7, 35);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  return { city, camera, controls, scene };
}
function walkUntil(controls, code, arrived) {
  const send = (type) => { const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event); };
  send('keydown');
  for (let i = 0; i < 400 && !arrived(); i += 1) controls.update(0.05);
  send('keyup');
  assert.ok(arrived(), `walking was blocked at ${controls.position.toArray()}`);
}
function advance(city, camera, controls, phase, limit = 12) {
  let elapsed = 0;
  while (city.oneLift.phase !== phase && elapsed < limit) {
    city.update(elapsed, 0.05, controls.position, camera.position, camera);
    controls.update(0);
    elapsed += 0.05;
  }
  assert.equal(city.oneLift.phase, phase, `lift failed to reach ${phase}`);
}

test('the exhibition entrance is open while glazing and displays block walking', () => {
  const building = createOneLumenBuilding(); building.group.updateMatrixWorld(true);
  const hit = new THREE.Raycaster(new THREE.Vector3(0, 1.7, 13), new THREE.Vector3(0, 0, -1)).intersectObject(building.group, true)[0];
  assert.ok(hit && hit.distance > 10, 'a visible surface closes the entrance');
  for (const [x, z] of [[0, 10.3], [0, 5], [0, -6]]) assert.equal(isWalkable(x, z, building.colliders, 100), true);
  for (const [x, z] of [[6, 10.3], [10.3, 0], [0, -10.3], [-5.45, -5.4], [-5.1, 1.8], [5.1, -2.4]]) assert.equal(isWalkable(x, z, building.colliders, 100), false);
});

test('a visitor walks from the mapped entrance, rides to the real skybridge, and returns', () => {
  const { city, camera, controls } = fixture(), site = ONE_LUMEN;
  const place = cityPlaces(city).find(([name]) => name === 'ONE LUMEN 创新展厅·入口');
  assert.deepEqual(place.slice(1, 3), [site.entranceX, site.entranceZ]);
  assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  controls.state.yaw = Math.PI;
  walkUntil(controls, 'KeyW', () => controls.position.z > site.z + 8.1);
  assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
  assert.equal(controls.state.mode, 'lift');
  let previous = 0;
  for (let i = 0; i < 200 && city.oneLift.phase !== 'opening'; i += 1) {
    city.update(i * 0.05, 0.05, controls.position, camera.position, camera);
    assert.ok(city.oneLift.height >= previous && city.oneLift.height - previous <= 0.3 + 1e-8, 'lift jumped upward');
    assert.ok(Math.abs(controls.position.y - city.oneLift.height - 1.7) < 1e-7, 'player did not travel with the cabin');
    previous = city.oneLift.height;
  }
  assert.equal(city.oneLift.height, site.bridgeHeight);
  advance(city, camera, controls, 'open');
  walkUntil(controls, 'KeyS', () => controls.state.mode === 'walk');
  assert.ok(Math.abs(controls.position.y - site.bridgeHeight - 1.7) < 1e-6);
  walkUntil(controls, 'KeyA', () => controls.position.x > site.x + 1.65);
  assert.equal(city.walkSurface(controls.position.x, controls.position.z, site.bridgeHeight), site.bridgeHeight);
  walkUntil(controls, 'KeyD', () => controls.position.x < site.x + 0.15);
  walkUntil(controls, 'KeyS', () => controls.position.z < site.z + 0.5);
  assert.equal(city.walkSurface(site.x, site.z, site.bridgeHeight), site.bridgeHeight);
  walkUntil(controls, 'KeyW', () => controls.position.z > site.z + 8.1);
  assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
  assert.equal(controls.state.mode, 'lift');
  advance(city, camera, controls, 'open');
  assert.equal(city.oneLift.height, 0);
  walkUntil(controls, 'KeyS', () => controls.state.mode === 'walk');
  assert.ok(Math.abs(controls.position.y - 1.7) < 1e-6);
});

test('an empty shaft is gated and a blocked landing reverses closing doors', () => {
  const lift = createOneLumenLift(), site = ONE_LUMEN;
  const rider = new THREE.Vector3(site.x, 1.7, site.z + 8.3);
  const bridgeLight = lift.group.getObjectByName('One Lumen bridge light');
  lift.update(0, rider, [], new THREE.Vector3(site.x, site.bridgeHeight + 1.7, site.z));
  assert.equal(bridgeLight.visible, true, 'the high walkway stayed dark while viewed from observation');
  lift.update(0, rider, []);
  assert.equal(bridgeLight.visible, false, 'the remote bridge light stayed active');
  assert.equal(lift.interact(rider).action, 'board');
  lift.update(0.2, rider, []);
  const blocker = new THREE.Vector3(site.x, 1.7, site.z + 7.1);
  lift.update(0.05, blocker, []);
  assert.equal(lift.phase, 'opening');
  for (let i = 0; i < 30 && lift.phase !== 'open'; i += 1) lift.update(0.05, rider, []);
  assert.equal(lift.height, 0);
  assert.equal(lift.interact(rider).action, 'wait');
  for (let i = 0; i < 200 && lift.phase !== 'open'; i += 1) lift.update(0.05, rider, []);
  assert.equal(lift.height, site.bridgeHeight);
  const closed = lift.layerObstacles().filter((item) => item.minY < 1.7 && item.maxY > 0);
  assert.equal(isWalkable(site.x, site.z + 7.1, closed, 200), false, 'empty shaft had no gate');
  assert.equal(lift.movePassenger(rider, 0, -1, () => false), false, 'a blocked landing allowed an exit');
});

test('the tower, elevated floors and visible lookout guards agree with collision and support', () => {
  const { city } = fixture(), site = ONE_LUMEN, building = createOneLumenBuilding();
  building.group.updateMatrixWorld(true);
  const instances = new THREE.Matrix4(), matrix = new THREE.Matrix4(), point = new THREE.Vector3();
  const shafts = building.group.children.filter((child) => child.isGroup && Math.abs(child.position.x) === 5.2);
  assert.equal(shafts.length, 2);
  for (const shaft of shafts) shaft.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const positions = mesh.geometry.getAttribute('position');
    for (let index = 0; index < (mesh.isInstancedMesh ? mesh.count : 1); index += 1) {
      if (mesh.isInstancedMesh) { mesh.getMatrixAt(index, instances); matrix.multiplyMatrices(mesh.matrixWorld, instances); }
      else matrix.copy(mesh.matrixWorld);
      for (let vertex = 0; vertex < positions.count; vertex += 1) {
        point.fromBufferAttribute(positions, vertex).applyMatrix4(matrix);
        const x = site.x - point.x, z = site.z - point.z;
        const covered = city.nearbyLayerObstacles(x, z).some((box) => point.y >= box.minY - 0.02 && point.y <= box.maxY + 0.02 &&
          x >= box.minX - 0.02 && x <= box.maxX + 0.02 && z >= box.minZ - 0.02 && z <= box.maxZ + 0.02);
        assert.ok(covered, `tower vertex has no collision at ${x}, ${point.y}, ${z}`);
      }
    }
  });
  const guards = [];
  building.group.traverse((mesh) => { if (mesh.isMesh && mesh.name.startsWith('One Lumen overlook') && mesh.name.endsWith('rail')) guards.push(mesh); });
  assert.ok(guards.length >= 6);
  for (const mesh of guards) {
    const positions = mesh.geometry.getAttribute('position');
    for (let vertex = 0; vertex < positions.count; vertex += 1) {
      point.fromBufferAttribute(positions, vertex).applyMatrix4(mesh.matrixWorld);
      const x = site.x - point.x, z = site.z - point.z;
      assert.ok(city.nearbyLayerObstacles(x, z).some((box) => point.y >= box.minY - 0.03 && point.y <= box.maxY + 0.03 &&
        x >= box.minX - 0.03 && x <= box.maxX + 0.03 && z >= box.minZ - 0.03 && z <= box.maxZ + 0.03),
      `visible overlook guard is outside collision at ${x}, ${point.y}, ${z}`);
    }
  }
  const panes = [];
  building.group.traverse((mesh) => {
    if (mesh.isMesh && ['One Lumen skywalk glazing', 'One Lumen skybridge side glazing', 'One Lumen skybridge window', 'One Lumen skybridge doorway glazing'].includes(mesh.name)) panes.push(mesh);
  });
  assert.equal(panes.length, 7);
  for (const mesh of panes) {
    const positions = mesh.geometry.getAttribute('position');
    for (let vertex = 0; vertex < positions.count; vertex += 1) {
      point.fromBufferAttribute(positions, vertex).applyMatrix4(mesh.matrixWorld);
      const x = site.x - point.x, z = site.z - point.z;
      assert.ok(city.nearbyLayerObstacles(x, z).some((box) => point.y >= box.minY - 0.03 && point.y <= box.maxY + 0.03 &&
        x >= box.minX - 0.03 && x <= box.maxX + 0.03 && z >= box.minZ - 0.03 && z <= box.maxZ + 0.03),
      `visible skywalk glass is outside collision at ${x}, ${point.y}, ${z}`);
    }
  }
  const floors = [];
  building.group.traverse((mesh) => {
    if (mesh.isMesh && ['One Lumen skywalk deck', 'One Lumen overlook deck', 'skybridge deck'].includes(mesh.name)) floors.push(new THREE.Box3().setFromObject(mesh));
  });
  for (const x of [-2.2, -1.6, 1.6, 2.2]) for (const z of [-9.1, -8, -7.4, -6.6]) {
    assert.ok(floors.some((box) => x >= box.min.x && x <= box.max.x && z >= box.min.z && z <= box.max.z && Math.abs(box.max.y - site.bridgeHeight) < 0.001), 'a platform support has no rendered floor');
    const wx = site.x - x, wz = site.z - z;
    assert.equal(city.walkSurface(wx, wz, site.bridgeHeight), site.bridgeHeight, `no platform support at ${x}, ${z}`);
    const boxes = city.nearbyObstacles(wx, wz).concat(city.nearbyLayerObstacles(wx, wz).filter((box) => site.bridgeHeight < box.maxY - 0.02 && site.bridgeHeight + 1.8 > box.minY + 0.02));
    assert.equal(isWalkable(wx, wz, boxes, 200), true, `platform floor blocked at ${x}, ${z}`);
  }
});

test('lobby and bridge are sheltered while upper tower volumes remain solid', () => {
  const { city, camera, controls } = fixture(), site = ONE_LUMEN;
  city.toggleWeather();
  for (const [x, y, z, sheltered] of [[0, 1.7, 0, true], [0, 1.7, -10.8, true], [0, 1.7, -12.5, false], [0, site.bridgeHeight + 1.7, 4, true], [2, site.bridgeHeight + 1.7, 8, true]]) {
    camera.position.set(site.x + x, y, site.z + z);
    city.update(0.5, 0.5, controls.position, camera.position, camera);
    assert.equal(city.underRainRoof, sheltered, `wrong rain shelter at ${x}, ${y}, ${z}`);
  }
  assert.equal(city.walkSurface(site.x, site.z, 0), 0);
  assert.equal(city.walkSurface(site.x + 5.2, site.z, 8), null);
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(site.x + 25, 8, site.z);
  assert.equal(controls.travelTo(site.x + 5.2, site.z), true);
  assert.ok(!city.nearbyLayerObstacles(controls.position.x, controls.position.z).some((box) => controls.position.x > box.minX && controls.position.x < box.maxX && controls.position.z > box.minZ && controls.position.z < box.maxZ && controls.position.y > box.minY && controls.position.y < box.maxY));
});

test('rain stays outside the sky link cabin at the lobby, during travel, and at the bridge', () => {
  const { scene, city, camera, controls } = fixture(), site = ONE_LUMEN;
  controls.position.set(site.x, 1.7, site.z + 8.3);
  controls.state.view = 'first';
  city.toggleWeather();
  let time = 0;
  const step = () => {
    controls.update(0);
    scene.updateMatrixWorld(true);
    city.update(time, 0.1, controls.position, camera.position, camera);
    time += 0.1;
  };
  for (let i = 0; i < 10; i += 1) step();
  assert.equal(city.underRainRoof, true, 'rain entered the stationary cabin at the lobby');
  assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
  for (const altitude of [8, 15, site.bridgeHeight]) {
    for (let i = 0; i < 120 && city.oneLift.height < altitude; i += 1) step();
    for (let i = 0; i < 6; i += 1) step();
    assert.equal(city.underRainRoof, true, `rain entered the cabin near ${altitude} m`);
  }
});
