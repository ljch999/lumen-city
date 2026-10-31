import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { AERO_STATION } from '../src/city/aero-wind-station.js';
import { RINSE_LAUNDRY, RINSE_NAVIGATION_ROUTES, RINSE_ROOFS, RINSE_ROOF_PLANTERS, createRinseLaundry, nearRinseMachine } from '../src/city/rinse-laundry.js';
import { createControls } from '../src/city/controls.js';
import { createCameraRig } from '../src/city/camera.js';
import { cityPlaces } from '../src/city/city-places.js';
import { isWalkable, PLAYER_RADIUS } from '../src/city/navigation.js';
import { CROSSWALK_DEPTH, roadWidth } from '../src/city/districts.js';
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
const local = (x, z) => [RINSE_LAUNDRY.x - x, RINSE_LAUNDRY.z - z];
const fixed = (city, x, z) => city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));

test('a visitor walks to the demonstration machine and starts and pauses its drum', () => {
  const { city, camera, controls } = fixture();
  const place = cityPlaces(city).find(([name]) => name === '滨海·RINSE 共享洗衣坊入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  for (const point of [[0, 6], [0, -5.3], [-6.2, -5.3]]) walkTo(controls, ...local(...point));
  assert.ok(nearRinseMachine(controls.position));
  camera.position.copy(controls.position); city.update(0, 0.1, controls.position, camera.position, camera);
  const drum = city.rinse.group.getObjectByName('RINSE demonstration drum');
  assert.ok(city.rinse.group.visible && drum);
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /演示运行.*模拟/);
  const before = drum.rotation.z; city.update(1, 0.25, controls.position, camera.position, camera);
  assert.ok(drum.rotation.z > before + 0.4);
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /演示暂停.*模拟/);
  const paused = drum.rotation.z; city.update(2, 0.25, controls.position, camera.position, camera);
  assert.equal(drum.rotation.z, paused);
  for (const point of [[0, -5.3], [0, 6]]) walkTo(controls, ...local(...point));
  walkTo(controls, RINSE_LAUNDRY.entranceX, RINSE_LAUNDRY.entranceZ);
});

test('the entrance and working aisle remain open while machines and furniture block walking', () => {
  const { city } = fixture(), record = city.buildings.find((item) => item.type === 'rinseLaundry'), model = createRinseLaundry();
  assert.ok(record); assert.deepEqual([record.x, record.z, record.rotation, record.scaleX, record.scaleY, record.scaleZ], [382.5,562.5,Math.PI,1,1,1]);
  model.group.updateMatrixWorld(true); const bounds = new THREE.Box3().setFromObject(model.group);
  assert.ok(bounds.min.x >= -10.001 && bounds.max.x <= 10.001 && bounds.min.z >= -10.501 && bounds.max.z <= 10.501 && bounds.max.y <= 7.551);
  for (const [x, z] of [[0, 9.2], [0, 3], [0, -5.3], [-6.2, -5.3]]) {
    const [wx, wz] = local(x, z); assert.equal(isWalkable(wx, wz, fixed(city, wx, wz), city.limit), true, `blocked aisle ${x},${z}`);
  }
  for (const [x, z] of [[-6.2, -7.8], [-6.2, -6.57], [-6.8, 9.7], [3.25, -1.55], [-5.1, 5], [8.2, -2]]) {
    const [wx, wz] = local(x, z); assert.equal(isWalkable(wx, wz, fixed(city, wx, wz), city.limit), false, `missing solid at ${x},${z}`);
  }
});

test('AERO and RINSE connect in both directions through the z=540 crossing', () => {
  const { city, controls } = fixture(), router = createRoadRouter(city);
  for (const path of RINSE_NAVIGATION_ROUTES) for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1], b = path[i], count = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2);
    for (let step = 0; step <= count; step += 1) {
      const x = THREE.MathUtils.lerp(a.x, b.x, step / count), z = THREE.MathUtils.lerp(a.z, b.z, step / count);
      const obstacles = fixed(city, x, z);
      assert.ok(isWalkable(x, z, obstacles, city.limit), `blocked path at ${x},${z}: ${JSON.stringify(obstacles.filter((box) => x > box.minX - 0.4 && x < box.maxX + 0.4 && z > box.minZ - 0.4 && z < box.maxZ + 0.4))}`);
    }
  }
  const aero = { x: AERO_STATION.entranceX, z: AERO_STATION.entranceZ }, rinse = { x: RINSE_LAUNDRY.entranceX, z: RINSE_LAUNDRY.entranceZ };
  for (const [start, end] of [[aero, rinse], [rinse, aero]]) {
    const route = router.route(start, end, 'walk'); assert.equal(route.ok, true, route.reason);
    assert.ok(route.path.some(({ x, z }) => Math.abs(x - 396.5) < 0.15 && Math.abs(z - 540) <= 7), 'route missed crossing at z=540');
    assert.equal(controls.travelTo(start.x, start.z), true);
    for (const point of route.path) walkTo(controls, point.x, point.z);
  }
});

test('walking directions approach the crossing on the sidewalk and use its marked width', () => {
  const { city } = fixture(), router = createRoadRouter(city);
  const aero = { x: AERO_STATION.entranceX, z: AERO_STATION.entranceZ };
  const rinse = { x: RINSE_LAUNDRY.entranceX, z: RINSE_LAUNDRY.entranceZ };
  for (const [start, end] of [[aero, rinse], [rinse, aero]]) {
    const route = router.route(start, end, 'walk'); assert.equal(route.ok, true, route.reason);
    for (let i = 1; i < route.path.length; i += 1) {
      const a = route.path[i - 1], b = route.path[i], count = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2);
      for (let step = 0; step <= count; step += 1) {
        const x = THREE.MathUtils.lerp(a.x, b.x, step / count), z = THREE.MathUtils.lerp(a.z, b.z, step / count);
        if (Math.abs(z - 540) < roadWidth(540) / 2 + PLAYER_RADIUS) {
          assert.ok(Math.abs(x - 396.5) + PLAYER_RADIUS <= CROSSWALK_DEPTH / 2 + 1e-6,
            `walking route enters the road outside its crossing at ${x},${z}`);
        }
      }
    }
  }
});

test('the sloped roof shelters the hall and is respected by flight placement and high returns', () => {
  const model = createRinseLaundry(), roofMesh = model.group.getObjectByName('RINSE sloped roof'); model.group.updateMatrixWorld(true);
  for (const [x, z] of [[-8,3], [-3,-1], [2,3], [8,0]]) {
    const hit = new THREE.Raycaster(new THREE.Vector3(x, 15, z), new THREE.Vector3(0, -1, 0)).intersectObject(roofMesh, true)[0];
    const [wx, wz] = local(x, z), roof = RINSE_ROOFS.find((box) => wx > box.minX && wx < box.maxX && wz > box.minZ && wz < box.maxZ);
    assert.ok(hit && roof && hit.point.y >= roof.minY && hit.point.y <= roof.maxY, `roof mismatch at ${x},${z}`);
  }
  for (const mode of ['observation', 'flight']) {
    const { city, camera, controls } = fixture(); city.toggleWeather();
    for (const [x, y, z, sheltered] of [[382.5,1.7,562.5,true], [382.5,1.7,552.8,true], [382.5,1.7,550,false], [382.5,9,562.5,false]]) {
      camera.position.set(x, y, z); city.update(0.5, 0.5, controls.position, camera.position, camera, camera.position);
      assert.equal(city.underRainRoof, sheltered, `incorrect rain cover at ${x},${y},${z}`);
    }
    const x = RINSE_LAUNDRY.x, z = RINSE_LAUNDRY.z - 4;
    assert.equal(city.walkSurface(x, z, 0), 0); assert.equal(city.walkSurface(x, z, 30), null);
    if (mode === 'observation') {
      assert.equal(controls.toggleObservation(), true); camera.position.set(x, 30, z); assert.equal(controls.travelToObservation(), true);
    } else {
      assert.equal(controls.toggleFlight(), true); controls.position.set(x, 30, z); assert.equal(controls.toggleFlight(), true);
    }
    const p = controls.position;
    assert.ok(!RINSE_ROOFS.some((roof) => p.x > roof.minX && p.x < roof.maxX && p.z > roof.minZ && p.z < roof.maxZ && p.y < roof.minY),
      `${mode} moved through the roof to ${p.toArray()}`);
  }
  const { controls } = fixture(); assert.equal(controls.toggleFlight(), true);
  for (const volume of [RINSE_ROOFS[3], RINSE_ROOFS[8], RINSE_ROOF_PLANTERS[0]]) {
    const x = (volume.minX + volume.maxX) / 2, z = (volume.minZ + volume.maxZ) / 2, y = (volume.minY + volume.maxY) / 2;
    assert.equal(controls.travelTo(x, z, y), true);
    const p = controls.position;
    assert.ok(!(p.x > volume.minX && p.x < volume.maxX && p.z > volume.minZ && p.z < volume.maxZ && p.y > volume.minY && p.y < volume.maxY));
  }
});

test('facade lights respond to night without changing another laundry model', () => {
  const first = createRinseLaundry(), second = createRinseLaundry();
  const light = (model) => model.group.children.find((item) => item.isInstancedMesh && item.material.emissiveIntensity === 0.06).material;
  const a = light(first), b = light(second); first.setNight(1); assert.ok(a.emissiveIntensity > 1); assert.equal(b.emissiveIntensity, 0.06);
  first.setNight(0); assert.equal(a.emissiveIntensity, 0.06);
});

test('the visible high window has height-limited collision across its face', () => {
  const model = createRinseLaundry(); model.group.updateMatrixWorld(true);
  const frontGlass = model.group.children.find((mesh) => mesh.isMesh && !mesh.isInstancedMesh &&
    mesh.position.z === 9.2 && mesh.geometry.getAttribute('position').count === 3);
  assert.ok(frontGlass, 'the sloping front glazing is missing');
  const { city } = fixture(), ray = new THREE.Raycaster(), direction = new THREE.Vector3(0, 0, -1);
  let covered = 0;
  for (let x = -8.8; x <= 8.8; x += 0.4) for (let y = 5.37; y <= 6.5; y += 0.04) {
    ray.set(new THREE.Vector3(x, y, 10), direction);
    const hit = ray.intersectObject(frontGlass)[0]; if (!hit) continue;
    const [wx, wz] = local(x, hit.point.z);
    const covering = city.nearbyLayerObstacles(wx, wz, y, y).filter((box) =>
      wx >= box.minX && wx <= box.maxX && wz >= box.minZ && wz <= box.maxZ && y >= box.minY && y <= box.maxY);
    assert.ok(covering.length, `visible high window lacks collision at ${x},${y}`); covered += 1;
  }
  assert.ok(covered > 100, 'the sample did not cover the window face');
});

test('the front high window blocks a third-person camera and preserves nearby clear air', () => {
  const { scene, city, camera } = fixture(), x = 7, y = 6;
  const [, wz] = local(x, 9.2), [px, pz] = local(x, 8);
  const obstaclesAt = (px, pz, minY, maxY) => city.nearbyObstacles(px, pz)
    .concat(city.nearbyLayerObstacles(px, pz, minY, maxY))
    .filter((box) => !['water', 'pedestrian', 'lift-moving', 'lift-empty-shaft'].includes(box.kind));
  const rig = createCameraRig(scene, camera, obstaclesAt, city.limit, city.groundHeight, undefined, city.cameraSlabs, city.walkSurface);
  const state = { view: 'third', mode: 'fly', yaw: Math.PI, pitch: 0, bodyYaw: Math.PI, followDistance: 5 };
  const player = new THREE.Vector3(px, y + 0.4, pz);
  rig.update(player, state, false, 0);
  assert.ok(camera.position.z >= wz + 0.3, `third-person camera crossed the high window to ${camera.position.toArray()}`);
  rig.reset(); player.y = 8.4; rig.update(player, state, false, 0);
  assert.ok(camera.position.z < wz - 1, 'the window blocked the camera in clear air above the roof');
});

test('flight placement avoids the high window but reaches nearby open air', () => {
  const { controls } = fixture(), x = 7, [wx, wz] = local(x, 9.2);
  assert.equal(controls.toggleFlight(), true);
  assert.equal(controls.travelTo(wx, wz, 7.2), true);
  assert.ok(Math.hypot(controls.position.x - wx, controls.position.z - wz) > 0.01, 'flight placement entered the glazing or roof');
  const [clearX, clearZ] = local(x, 10.5);
  assert.equal(controls.travelTo(clearX, clearZ, 7.2), true);
  assert.ok(Math.hypot(controls.position.x - clearX, controls.position.z - clearZ) < 1e-6, 'the wall blocked clear air outside');
});
