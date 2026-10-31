import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createCentralBusinessOffice } from '../src/city/buildings.js';
import { CENTRAL_BUSINESS_OFFICE } from '../src/city/central-business-office.js';
import { BUSINESS_WORKSPACE } from '../src/city/business-workspace.js';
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
function advance(city, camera, controls) {
  for (let i = 0; i < 240 && city.businessLift.phase !== 'open'; i += 1) {
    city.update(i * 0.05, 0.05, controls.position, camera.position, camera);
    controls.update(0);
  }
  assert.equal(city.businessLift.phase, 'open');
}

test('the lift shaft is visibly open through the building and the workspace has transparent windows', () => {
  const building = createCentralBusinessOffice(); building.group.updateMatrixWorld(true);
  const shaft = new THREE.Raycaster(new THREE.Vector3(0, 4.8, -4.3), new THREE.Vector3(0, 1, 0), 0.05, 13);
  assert.equal(shaft.intersectObject(building.group, true).length, 0, 'solid building geometry crosses the lift shaft');
  const side = new THREE.Raycaster(new THREE.Vector3(0, BUSINESS_WORKSPACE.floor + 1.65, 0), new THREE.Vector3(1, 0, 0));
  const hit = side.intersectObject(building.group, true)[0];
  assert.ok(hit && hit.distance > 7.5 && hit.object.material.transparent, 'the workspace has no clear outward window');
});

test('a visitor walks from the map entrance to both sides of the office, flies and returns by lift', () => {
  const { city, camera, controls } = fixture(), site = CENTRAL_BUSINESS_OFFICE;
  const place = cityPlaces(city).find(([name]) => name === '中央商务交流中心·入口');
  assert.ok(place);
  assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  controls.state.yaw = Math.PI;
  walkUntil(controls, 'KeyW', () => controls.position.z > site.z + 4.05);
  assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
  assert.equal(controls.state.mode, 'lift');
  advance(city, camera, controls);
  assert.equal(city.businessLift.height, site.bridgeHeight);
  assert.ok(Math.abs(controls.position.y - site.bridgeHeight - 1.7) < 1e-7);
  walkUntil(controls, 'KeyS', () => controls.state.mode === 'walk');
  walkUntil(controls, 'KeyA', () => controls.position.x > site.x + 5.8);
  assert.equal(city.walkSurface(controls.position.x, controls.position.z, site.bridgeHeight), site.bridgeHeight);
  walkUntil(controls, 'KeyD', () => controls.position.x < site.x - 5.8);
  assert.equal(city.walkSurface(controls.position.x, controls.position.z, site.bridgeHeight), site.bridgeHeight);
  walkUntil(controls, 'KeyA', () => controls.position.x > site.x - 0.15);
  walkUntil(controls, 'KeyS', () => controls.position.z < site.z);
  assert.equal(controls.toggleFlight(), true);
  controls.position.y += 0.4;
  assert.equal(controls.toggleFlight(), true, 'flight did not return to the workspace floor');
  assert.ok(Math.abs(controls.position.y - site.bridgeHeight - 1.7) < 1e-7);
  const jump = new Event('keydown', { cancelable: true }); Object.defineProperty(jump, 'code', { value: 'Space' });
  window.dispatchEvent(jump);
  assert.equal(controls.state.jumping, true);
  let peak = controls.position.y;
  for (let i = 0; i < 100 && controls.state.jumping; i += 1) { controls.update(0.025); peak = Math.max(peak, controls.position.y); }
  assert.ok(peak > site.bridgeHeight + 2 && peak + 0.13 < BUSINESS_WORKSPACE.ceiling);
  assert.equal(controls.state.jumping, false);
  assert.ok(Math.abs(controls.position.y - site.bridgeHeight - 1.7) < 1e-7);
  walkUntil(controls, 'KeyW', () => controls.position.z > site.z + 4.05);
  assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
  advance(city, camera, controls);
  assert.equal(city.businessLift.height, 0);
  walkUntil(controls, 'KeyS', () => controls.state.mode === 'walk');
  assert.ok(Math.abs(controls.position.y - 1.7) < 1e-7);
});

test('workspace furniture, glazing and an empty shaft have matching collision and floor support', () => {
  const { city } = fixture(), site = CENTRAL_BUSINESS_OFFICE, floor = site.bridgeHeight;
  const obstacles = (x, z) => city.nearbyLayerObstacles(x, z).filter((box) => floor < box.maxY - 0.02 && floor + 1.8 > box.minY + 0.02);
  for (const [x, z] of [[-2.5, -2.7], [2.5, -2.7], [0, 0], [0, 2]]) {
    const wx = site.x - x, wz = site.z - z;
    assert.equal(city.walkSurface(wx, wz, floor), floor, `missing support at ${x}, ${z}`);
    assert.equal(isWalkable(wx, wz, obstacles(wx, wz), 200), true, `blocked floor at ${x}, ${z}`);
  }
  for (const [x, z] of [[-4.7, -1.5], [4.7, 2], [0, 4.1], [7.9, 0], [0, -4.3]]) {
    const wx = site.x - x, wz = site.z - z;
    assert.equal(isWalkable(wx, wz, obstacles(wx, wz), 200), false, `missing obstacle at ${x}, ${z}`);
  }
  assert.equal(city.walkSurface(site.x, site.z, 8), null);
});

test('workspace furniture geometry remains inside its collision volumes', () => {
  const { city } = fixture(), site = CENTRAL_BUSINESS_OFFICE;
  const building = createCentralBusinessOffice(); building.group.updateMatrixWorld(true);
  const workspace = building.group.getObjectByName('Central exchange workspace');
  workspace.traverse((object) => {
    if (!object.isMesh || object.name.endsWith('carpet') || !/^workspace (desk|monitor|keyboard|notebook|coffee|chair|planter|plant|meeting)/.test(object.name)) return;
    const vertices = object.geometry.attributes.position;
    for (let i = 0; i < vertices.count; i += 1) {
      const point = new THREE.Vector3().fromBufferAttribute(vertices, i).applyMatrix4(object.matrixWorld);
      const x = site.x - point.x, z = site.z - point.z;
      assert.ok(city.nearbyLayerObstacles(x, z).some((box) => box.kind === 'landmark' &&
        x >= box.minX - 0.03 && x <= box.maxX + 0.03 && z >= box.minZ - 0.03 && z <= box.maxZ + 0.03 &&
        point.y >= box.minY - 0.03 && point.y <= box.maxY + 0.03), `${object.name} protrudes beyond its collision volume at ${point.toArray()}`);
    }
  });
});

test('the workspace lift sign is visible from inside the room', () => {
  const { city, scene } = fixture(), lift = city.businessLift;
  scene.updateMatrixWorld(true);
  const sign = lift.group.children.find((object) => object.name === 'Central exchange sky link sign' && object.position.y > BUSINESS_WORKSPACE.floor);
  assert.ok(sign);
  const origin = lift.group.localToWorld(new THREE.Vector3(sign.position.x, sign.position.y, sign.position.z + 2));
  const target = sign.getWorldPosition(new THREE.Vector3());
  const ray = new THREE.Raycaster(origin, target.clone().sub(origin).normalize(), 0, 2.1);
  assert.equal(ray.intersectObjects(scene.children, true)[0]?.object, sign, 'the lift sign is hidden behind building geometry');
});

test('flight cannot land through the tower roof into the workspace', () => {
  for (const feet of [25, 60]) {
    const { city, controls } = fixture(), site = CENTRAL_BUSINESS_OFFICE;
    assert.equal(controls.toggleFlight(), true);
    controls.position.set(site.x, feet + 1.7, site.z);
    const landed = controls.toggleFlight();
    assert.ok(!landed || Math.abs(controls.position.y - site.bridgeHeight - 1.7) > 0.01,
      `flight passed through the tower from ${feet} m and landed in the workspace`);
    assert.equal(city.walkSurface(site.x, site.z, feet), null);
  }
});

test('the travelling cabin and the occupied workspace are sheltered from rain', () => {
  const { scene, city, camera, controls } = fixture(), site = CENTRAL_BUSINESS_OFFICE;
  controls.position.set(site.x, 1.7, site.z + 4.3);
  controls.state.view = 'first'; city.toggleWeather();
  let time = 0;
  const step = () => {
    controls.update(0); scene.updateMatrixWorld(true);
    city.update(time, 0.1, controls.position, camera.position, camera); time += 0.1;
  };
  for (let i = 0; i < 10; i += 1) step();
  assert.equal(city.underRainRoof, true);
  assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
  for (const altitude of [6, 10, site.bridgeHeight]) {
    for (let i = 0; i < 120 && city.businessLift.height < altitude; i += 1) step();
    for (let i = 0; i < 6; i += 1) step();
    assert.equal(city.underRainRoof, true, `rain entered the cabin near ${altitude} m`);
  }
  camera.position.set(site.x + 2.5, site.bridgeHeight + 1.7, site.z + 2.7);
  city.update(time, 0.1, controls.position, camera.position, camera);
  assert.equal(city.underRainRoof, true, 'rain entered the workspace');
});
