import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createControls } from '../src/city/controls.js';
import { createCameraRig } from '../src/city/camera.js';
import { createLandmark } from '../src/city/landmarks.js';
import { createKiosk, createStreetLamp, createPalm } from '../src/city/street.js';
import { TOWER_DECK_HEIGHT } from '../src/city/central-tower-lift.js';
import { isWalkable } from '../src/city/navigation.js';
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

const towerX = -22.5, towerZ = -22.5;
function key(type, code) {
  const event = new Event(type, { cancelable: true });
  Object.defineProperty(event, 'code', { value: code });
  window.dispatchEvent(event);
}

function fixture() {
  globalThis.window = new Surface(); window.innerHeight = 800;
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
  const canvas = new Surface(), start = new Surface(), joystick = new Surface();
  canvas.requestPointerLock = noop;
  joystick.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 });
  camera.position.set(towerX + 2.9, 1.7, towerZ - 7.2);
  const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick, knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  let time = 0;
  return { scene, city, camera, controls, step(delta = 0.05) {
    time += delta;
    controls.update(delta);
    scene.updateMatrixWorld(true);
    city.update(time, delta, controls.position, camera.position, camera, controls.focusPosition);
    controls.syncPassengerCamera(delta);
  } };
}

test('manual look at the fitness center glass facade is not overridden by camera avoidance', () => {
  const { city, controls, camera, step } = fixture();
  const site = city.buildings.find((record) => record.type === 'pulseFitness');
  const x = site.x - 4, z = site.z + 7.15;
  const facade = city.nearbyObstacles(x, z).find((box) => box.kind === 'building' &&
    box.minX < x && box.maxX > x && box.minZ > z && box.minZ - z < 1);
  assert.ok(facade, 'the real fitness center facade was not found');
  assert.ok(isWalkable(x, z, city.nearbyObstacles(x, z), city.limit), 'the test player position is obstructed');
  controls.position.set(x, 1.7, z);
  controls.state.yaw = 0;
  controls.state.pitch = 0;
  key('keydown', 'KeyL');
  for (let frame = 0; frame < 5; frame += 1) step();
  key('keyup', 'KeyL');
  assert.ok(Math.abs(controls.state.yaw + 0.35) < 1e-6, 'the real facade changed the requested look direction');
  const yaw = controls.state.yaw;
  for (let frame = 0; frame < 20; frame += 1) step();
  assert.ok(Math.abs(controls.state.yaw - yaw) < 1e-6, 'the camera turned after manual look ended');
  assert.ok(camera.position.z < facade.minZ - 0.33, 'the camera crossed the glass facade');
});

test('walking into the real tower lift rides to the deck and back with safe controls', () => {
  const { city, camera, controls, step } = fixture();
  key('keydown', 'KeyW');
  for (let i = 0; i < 9; i += 1) step();
  key('keyup', 'KeyW');
  assert.ok(controls.position.z < towerZ - 9, `the entrance did not allow walking inside: ${controls.position.z}`);
  controls.state.pitch = -0.65;
  controls.state.followDistance = 11;
  controls.toggleFlightOverview();
  const before = controls.position.clone();
  key('keydown', 'KeyE'); key('keyup', 'KeyE');
  assert.equal(controls.state.mode, 'lift', 'E inside the cabin did not start the lift');
  assert.equal(controls.state.groundOverview, false, 'boarding left the walking overview active');
  assert.ok(controls.position.distanceTo(before) < 1e-8, 'boarding teleported the passenger');
  assert.equal(controls.toggleFlight(), false, 'flight was allowed during a ride');
  assert.equal(controls.toggleObservation(), false, 'observation was allowed during a ride');
  assert.equal(controls.travelTo(0, 0), false, 'map travel was allowed during a ride');
  let last = city.towerLift.height;
  for (let i = 0; i < 250 && (city.towerLift.height < TOWER_DECK_HEIGHT || city.towerLift.phase !== 'open'); i += 1) {
    step();
    assert.ok(city.towerLift.height >= last && city.towerLift.height - last < 0.36, 'the cabin jumped instead of moving');
    assert.ok(Math.abs(controls.position.y - city.towerLift.height - 1.7) < 1e-6, 'the passenger lost the moving floor');
    assert.ok(Math.abs(camera.position.y - controls.position.y) < 1e-6, 'the first-person camera did not follow the cabin');
    last = city.towerLift.height;
  }
  assert.equal(city.towerLift.phase, 'open');
  assert.equal(city.towerLift.height, TOWER_DECK_HEIGHT);
  key('keydown', 'KeyS');
  for (let i = 0; i < 8; i += 1) step();
  key('keyup', 'KeyS');
  assert.equal(controls.state.mode, 'walk', 'the passenger could not walk out at the deck');
  assert.equal(controls.state.pitch, -0.65, 'lift exit did not restore the walking view');
  assert.equal(controls.state.followDistance, 11, 'lift exit did not restore the walking distance');
  assert.ok(Math.abs(controls.position.y - TOWER_DECK_HEIGHT - 1.7) < 1e-6);
  const cameraSolids = city.nearbyLayerObstacles(camera.position.x, camera.position.z)
    .filter((box) => box.kind === 'building' && camera.position.y >= box.minY && camera.position.y <= box.maxY);
  assert.ok(isWalkable(camera.position.x, camera.position.z, cameraSolids, city.limit), 'the third-person camera entered the solid tower');
  key('keydown', 'KeyW');
  for (let i = 0; i < 8; i += 1) step();
  key('keyup', 'KeyW');
  key('keydown', 'KeyE'); key('keyup', 'KeyE');
  assert.equal(controls.state.mode, 'lift', 'the visitor could not board the return lift');
  for (let i = 0; i < 250 && (city.towerLift.height > 0 || city.towerLift.phase !== 'open'); i += 1) step();
  assert.equal(city.towerLift.height, 0);
  assert.equal(city.towerLift.phase, 'open');
  key('keydown', 'KeyS');
  for (let i = 0; i < 8; i += 1) step();
  key('keyup', 'KeyS');
  assert.equal(controls.state.mode, 'walk', 'the visitor could not return to the lobby');
  assert.ok(Math.abs(controls.position.y - 1.7) < 1e-6);
});

test('empty shafts and a moving cabin remain unsafe for map, flight and observation destinations', () => {
  const { city, camera, controls, step } = fixture();
  controls.position.set(towerX + 2.9, 1.7, towerZ - 9.5);
  assert.equal(controls.toggleDrive(), true);
  for (let i = 0; i < 250 && (city.towerLift.height < TOWER_DECK_HEIGHT || city.towerLift.phase !== 'open'); i += 1) step();
  key('keydown', 'KeyS');
  for (let i = 0; i < 6; i += 1) step();
  key('keyup', 'KeyS');
  assert.equal(controls.state.mode, 'walk');
  assert.equal(controls.travelTo(towerX + 2.9, towerZ - 9.5), true);
  assert.ok(isWalkable(controls.position.x, controls.position.z,
    city.nearbyLayerObstacles(controls.position.x, controls.position.z).filter((box) => box.kind === 'lift-empty-shaft'), city.limit),
    'map travel placed the player in the empty ground shaft');

  assert.equal(controls.toggleFlight(), true);
  controls.position.set(towerX + 2.9, 8, towerZ - 9.5);
  assert.equal(controls.toggleFlight(), true);
  assert.ok(isWalkable(controls.position.x, controls.position.z,
    city.nearbyLayerObstacles(controls.position.x, controls.position.z).filter((box) => box.kind === 'lift-empty-shaft'), city.limit),
  'flight landed the player in the empty ground shaft');

  controls.position.set(towerX + 2.9, 1.7, towerZ - 7.5);
  assert.equal(controls.toggleDrive(), true);
  for (let i = 0; i < 100 && city.towerLift.height > 30; i += 1) step();
  assert.ok(city.towerLift.height < TOWER_DECK_HEIGHT && city.towerLift.height > 0);
  assert.equal(controls.toggleFlight(), true);
  assert.equal(controls.toggleObservation(), true);
  camera.position.set(towerX + 2.9, city.towerLift.height + 1.7, towerZ - 9.5);
  assert.equal(controls.travelToObservation(), true);
  const moving = city.nearbyLayerObstacles(controls.position.x, controls.position.z).filter((box) => box.kind === 'lift-moving');
  assert.ok(moving.length, 'the moving cabin lost its dynamic collision');
  const bounded = city.nearbyLayerObstacles(controls.position.x, controls.position.z, -100, -99).filter((box) => box.kind === 'lift-moving');
  assert.deepEqual(bounded, moving, 'height-limited queries dropped the dynamic cabin collision');
  assert.ok(isWalkable(controls.position.x, controls.position.z, moving, city.limit), 'G placed the flying player inside the moving cabin');
});

test('the deck clears the tower structure, prevents a fall, and remains open to rain', () => {
  const { scene, city, camera, controls, step } = fixture();
  const deckPoint = new THREE.Vector3(towerX + 2.9, TOWER_DECK_HEIGHT + 1.7, towerZ - 7.5);
  controls.position.copy(deckPoint);
  const tower = city.buildings.find((record) => Array.isArray(record) && record[0] === towerX && record[1] === towerZ);
  assert.ok(tower, 'the existing tower disappeared');
  camera.position.copy(deckPoint);
  camera.lookAt(towerX + 2.9, TOWER_DECK_HEIGHT + 1.7, towerZ - 8.5);
  const towerGroup = scene.getObjectByName('Lumen Tower building');
  assert.ok(towerGroup, 'the existing tower model disappeared');
  scene.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(new THREE.Vector3(deckPoint.x, TOWER_DECK_HEIGHT + 0.05, deckPoint.z), new THREE.Vector3(0, 1, 0), 0, 1.8);
  assert.equal(ray.intersectObject(towerGroup, true).length, 0, 'the deck is inside the existing tower geometry');
  for (const [x, z] of [[-7.2, -7], [7.2, -7], [0, -4.8], [-3, -8.6]]) {
    const boxes = city.nearbyLayerObstacles(towerX + x, towerZ + z).filter((box) => box.minY <= TOWER_DECK_HEIGHT && box.maxY > TOWER_DECK_HEIGHT);
    assert.equal(isWalkable(towerX + x, towerZ + z, boxes, city.limit), false, 'an exposed deck edge has no railing');
  }
  city.toggleWeather();
  controls.state.view = 'first';
  step();
  assert.equal(city.underRainRoof, false, 'the open observation deck is incorrectly sheltered from rain');
});

test('the deck camera can see above the shorter building across the street', () => {
  const { city, camera, controls, step } = fixture();
  controls.position.set(towerX + 6.3, TOWER_DECK_HEIGHT + 1.7, towerZ - 7.5);
  controls.state.yaw = Math.PI / 2;
  controls.state.pitch = -0.05;
  controls.state.followDistance = 50;
  step();
  const sightlineZ = towerZ - 7.5;
  const neighbor = city.nearbyLayerObstacles(22.5, sightlineZ).find((box) => box.kind === 'building' &&
    box.minX <= 22.5 && box.maxX >= 22.5 && box.minZ <= sightlineZ && box.maxZ >= sightlineZ);
  assert.ok(neighbor && neighbor.maxY < TOWER_DECK_HEIGHT, 'the shorter building is missing from the sightline');
  assert.ok(camera.position.x > neighbor.maxX + 2, `the lower building blocked the deck camera at x=${camera.position.x}`);
});

test('the deck camera can look over a streetlight without being pulled toward the player', () => {
  const { city, camera, controls, step } = fixture();
  const lamp = city.nearbyObstacles(-10.3, -20).find((box) => box.kind === 'streetlight' && Math.abs((box.minX + box.maxX) / 2 + 10.3) < 0.01 && Math.abs((box.minZ + box.maxZ) / 2 + 20) < 0.01);
  assert.ok(lamp, 'the streetlight below the deck is missing');
  controls.position.set(towerX + 6.3, TOWER_DECK_HEIGHT + 1.7, towerZ - 7.5);
  controls.state.yaw = Math.atan2(-10.3 - controls.position.x, -20 - controls.position.z);
  controls.state.pitch = -0.05;
  controls.state.followDistance = 32;
  step();
  assert.ok(camera.position.distanceTo(controls.position) > 28, `the streetlight below the deck pulled the camera to ${camera.position.distanceTo(controls.position).toFixed(2)} m`);
});

test('the deck camera and aerial travel can pass above a real street tree and information kiosk', () => {
  const { city, camera, controls, step } = fixture();
  const x = -10.3, z = -33;
  const tree = city.nearbyObstacles(x, z).find((box) => box.kind === 'prop' && Math.abs((box.minX + box.maxX) / 2 - x) < 0.01 && Math.abs((box.minZ + box.maxZ) / 2 - z) < 0.01);
  assert.ok(tree, 'the street tree is missing');
  controls.position.set(towerX + 6.3, TOWER_DECK_HEIGHT + 1.7, towerZ - 7.5);
  controls.state.yaw = Math.atan2(x - controls.position.x, z - controls.position.z);
  controls.state.pitch = -0.05;
  controls.state.followDistance = 32;
  step();
  assert.ok(camera.position.distanceTo(controls.position) > 28, 'the street tree below the deck pulled in the camera');

  const groundCamera = new THREE.PerspectiveCamera(), rig = createCameraRig(new THREE.Scene(), groundCamera, () => [tree], city.limit, city.groundHeight);
  rig.update(new THREE.Vector3(x, 1.7, z - 4), { mode: 'walk', view: 'third', yaw: 0, pitch: 0, bodyYaw: 0, followDistance: 6.5 }, false, 0);
  assert.ok(groundCamera.position.z < tree.minZ - 0.34, 'the camera crossed the tree near ground level');
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(0, 20, 0);
  assert.equal(controls.travelTo(x, z), true);
  assert.ok(Math.hypot(controls.position.x - x, controls.position.z - z) < 0.01, 'the tree shifted the high-altitude map destination');

  const kiosk = city.nearbyObstacles(13, -35).find((box) => box.kind === 'prop' && Math.abs((box.minX + box.maxX) / 2 - 13) < 0.01 && Math.abs((box.minZ + box.maxZ) / 2 + 35) < 0.01);
  const kioskTop = new THREE.Box3().setFromObject(createKiosk()).max.y;
  assert.ok(kiosk && kiosk.cameraMaxY >= kioskTop && kiosk.cameraMaxY < kioskTop + 0.1, 'the information kiosk is not bounded by its model height');
});

test('park trees and coastal palms keep their actual scaled model heights', () => {
  const { scene, city } = fixture();
  const park = createLandmark('park'), models = park.group.children.filter((object) => object.name === 'city broadleaf tree');
  models.sort((a, b) => a.scale.y - b.scale.y);
  assert.ok(models.length > 1 && models.at(-1).scale.y - models[0].scale.y > 0.2, 'the park lacks varied tree sizes');
  for (const tree of [models[0], models.at(-1)]) {
    const x = -292.5 + tree.position.x, z = -67.5 + tree.position.z;
    const box = city.nearbyObstacles(x, z).find((item) => item.kind === 'landmark' && Math.abs((item.minX + item.maxX) / 2 - x) < 1e-5 && Math.abs((item.minZ + item.maxZ) / 2 - z) < 1e-5);
    const top = new THREE.Box3().setFromObject(tree).max.y;
    assert.ok(box && box.cameraMaxY >= top - 1e-6 && box.cameraMaxY < top + 0.1, 'the park tree collider ignored its scale');
  }
  const waterfront = scene.getObjectByName('waterfront promenade');
  const palm = waterfront.children.find((object) => object.name === 'city palm tree');
  assert.ok(palm, 'the coastal palm is missing');
  const x = waterfront.position.x + palm.position.x, z = waterfront.position.z + palm.position.z;
  const box = city.nearbyObstacles(x, z).find((item) => item.kind === 'landmark' && Math.abs((item.minX + item.maxX) / 2 - x) < 1e-5 && Math.abs((item.minZ + item.maxZ) / 2 - z) < 1e-5);
  const reference = createPalm();
  reference.position.copy(palm.position); reference.quaternion.copy(palm.quaternion); reference.scale.copy(palm.scale);
  reference.updateMatrixWorld(true); scene.updateMatrixWorld(true);
  const meshes = [];
  waterfront.traverse((object) => { if (object.isMesh) meshes.push(object); });
  const instance = new THREE.Matrix4(), actual = new THREE.Matrix4(), expected = new THREE.Matrix4(), vertex = new THREE.Vector3();
  let top = -Infinity, matched = 0;
  reference.traverse((part) => {
    if (!part.isMesh) return;
    expected.multiplyMatrices(waterfront.matrixWorld, part.matrixWorld);
    let found = false;
    for (const mesh of meshes) {
      if (mesh.geometry !== part.geometry || mesh.material !== part.material) continue;
      for (let index = 0; index < (mesh.isInstancedMesh ? mesh.count : 1); index += 1) {
        if (mesh.isInstancedMesh) { mesh.getMatrixAt(index, instance); actual.multiplyMatrices(mesh.matrixWorld, instance); }
        else actual.copy(mesh.matrixWorld);
        if (!actual.elements.every((value, i) => Math.abs(value - expected.elements[i]) < 1e-4)) continue;
        const positions = mesh.geometry.getAttribute('position');
        for (let i = 0; i < positions.count; i += 1) top = Math.max(top, vertex.fromBufferAttribute(positions, i).applyMatrix4(actual).y);
        found = true;
      }
    }
    assert.ok(found, 'a coastal palm mesh is missing from the rendered scene');
    matched += 1;
  });
  assert.ok(matched > 0 && Number.isFinite(top), 'the coastal palm rendered no measurable geometry');
  assert.ok(box && box.cameraMaxY >= top - 1e-6 && box.cameraMaxY < top + 0.1, 'the coastal palm collider ignored its raised, scaled model');
});

test('a forest pine collider covers its actual scaled geometry on raised terrain', () => {
  const { scene, city } = fixture(), forest = scene.getObjectByName('forest nature reserve');
  const box = city.obstacles.find((item) => item.kind === 'reserve' && Math.abs(item.maxX - item.minX - 0.62) < 1e-5);
  assert.ok(box, 'the forest has no pine trunk collider');
  const x = (box.minX + box.maxX) / 2 - forest.position.x, z = (box.minZ + box.maxZ) / 2 - forest.position.z;
  const matrix = new THREE.Matrix4();
  let top = -Infinity;
  forest.traverse((mesh) => {
    if (!mesh.isInstancedMesh || mesh.geometry.type !== 'ConeGeometry') return;
    for (let i = 0; i < mesh.count; i += 1) {
      mesh.getMatrixAt(i, matrix);
      if (Math.abs(matrix.elements[12] - x) < 1e-4 && Math.abs(matrix.elements[14] - z) < 1e-4) top = Math.max(top, matrix.elements[13] + matrix.elements[5] / 2);
    }
  });
  assert.ok(Number.isFinite(top), 'the pine model for the obstacle was not found');
  assert.ok(box.cameraMaxY >= top - 1e-5 && box.cameraMaxY < top + 1, 'the forest collider ignored the tree scale or terrain elevation');
});

test('a streetlight clears the walking view while blocking the player and other following cameras', () => {
  const { city, controls } = fixture();
  const x = -10.3, z = -20;
  const lamp = city.nearbyObstacles(x, z).find((box) => box.kind === 'streetlight' && Math.abs((box.minX + box.maxX) / 2 - x) < 0.01 && Math.abs((box.minZ + box.maxZ) / 2 - z) < 0.01);
  assert.ok(lamp, 'the streetlight is missing');
  const camera = new THREE.PerspectiveCamera(), rig = createCameraRig(new THREE.Scene(), camera, () => [lamp], city.limit, city.groundHeight);
  const position = new THREE.Vector3(x, 1.7, z - 3);
  const state = { mode: 'walk', view: 'third', yaw: 0, pitch: 0, bodyYaw: 0, followDistance: 6.5 };
  rig.update(position, state, false, 0);
  assert.ok(camera.position.z > lamp.maxZ, 'the streetlight pulled in the walking camera');
  assert.equal(isWalkable(x, z, [lamp], city.limit), false, 'the player can walk through the streetlight');
  state.mode = 'train'; rig.reset(); rig.update(position, state, false, 0);
  assert.ok(camera.position.z < lamp.minZ - 0.34, 'a passenger camera crossed the streetlight');
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(0, 20, 0);
  assert.equal(controls.travelTo(x, z), true);
  assert.ok(Math.hypot(controls.position.x - x, controls.position.z - z) < 0.01, 'a streetlight shifted the high-altitude map destination');
});

test('the coastal streetlight collision height follows its raised model', () => {
  const { scene, city } = fixture();
  const waterfront = scene.getObjectByName('waterfront promenade');
  const model = waterfront.children.find((child) => child.isGroup && child.position.x === 15 && child.position.z === -78);
  assert.ok(model, 'the coastal streetlight model is missing');
  const x = waterfront.position.x + model.position.x, z = waterfront.position.z + model.position.z;
  const lamp = city.nearbyObstacles(x, z).find((box) => box.kind === 'streetlight' && Math.abs((box.minX + box.maxX) / 2 - x) < 0.01 && Math.abs((box.minZ + box.maxZ) / 2 - z) < 0.01);
  assert.ok(lamp, 'the coastal streetlight obstacle is missing');
  const parts = new Set();
  createStreetLamp().traverse((part) => { if (part.isMesh) parts.add(part.geometry); });
  const instance = new THREE.Matrix4(), worldMatrix = new THREE.Matrix4();
  let modelTop = -Infinity;
  scene.updateMatrixWorld(true);
  waterfront.traverse((mesh) => {
    if (!mesh.isInstancedMesh || !parts.has(mesh.geometry)) return;
    mesh.geometry.computeBoundingBox();
    for (let i = 0; i < mesh.count; i += 1) {
      mesh.getMatrixAt(i, instance);
      if (Math.abs(instance.elements[12] - model.position.x) > 1e-5 || Math.abs(instance.elements[14] - model.position.z) > 1e-5) continue;
      worldMatrix.multiplyMatrices(mesh.matrixWorld, instance);
      modelTop = Math.max(modelTop, mesh.geometry.boundingBox.clone().applyMatrix4(worldMatrix).max.y);
    }
  });
  assert.ok(Number.isFinite(modelTop), 'the batched coastal streetlight geometry is missing');
  assert.ok(lamp.cameraMaxY >= modelTop && lamp.cameraMaxY < modelTop + 0.1, 'the collision height does not cover the raised coastal lamp');

  const camera = new THREE.PerspectiveCamera(), rig = createCameraRig(new THREE.Scene(), camera, () => [lamp], city.limit, city.groundHeight);
  rig.update(new THREE.Vector3(x, modelTop + 0.35, z - 3), { mode: 'train', view: 'third', yaw: 0, pitch: 0, bodyYaw: 0, followDistance: 6.5 }, false, 0);
  assert.ok(camera.position.z < lamp.minZ - 0.34, 'the camera crossed the top of the coastal streetlight');
});

test('rain stays outside the enclosed lift while it is stopped and moving', () => {
  const { city, controls, step } = fixture();
  controls.position.set(towerX + 2.9, 1.7, towerZ - 9.5);
  controls.state.view = 'first';
  city.toggleWeather();
  for (let i = 0; i < 12; i += 1) step();
  assert.equal(city.underRainRoof, true, 'rain entered the stationary cabin');
  assert.equal(controls.toggleDrive(), true);
  for (const altitude of [10, 30, TOWER_DECK_HEIGHT]) {
    for (let i = 0; i < 250 && city.towerLift.height < altitude; i += 1) step();
    for (let i = 0; i < 12; i += 1) step();
    assert.equal(city.underRainRoof, true, `rain entered the cabin near ${altitude} m`);
  }
});

test('the third-person passenger walks inside the lift instead of sliding in a static pose', () => {
  const { scene, controls, step } = fixture();
  controls.position.set(towerX + 2.9, 1.7, towerZ - 9.5);
  assert.equal(controls.toggleDrive(), true);
  controls.toggleView();
  step();
  const avatar = scene.getObjectByName('city explorer'), thigh = avatar.getObjectByName('thigh_l');
  assert.ok(thigh, 'the passenger has no animated leg');
  const standing = thigh.quaternion.clone();
  key('keydown', 'KeyA');
  for (let i = 0; i < 3; i += 1) step();
  key('keyup', 'KeyA');
  assert.ok(standing.angleTo(thigh.quaternion) > 0.02, 'the passenger slid without moving their legs');
});
