import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VIA_HALL } from '../src/city/via-rest-hall.js';
import { VEIL_PAVILION, VEIL_NAVIGATION_ROUTES, VEIL_ROOFS, VEIL_VOLUMES, createVeilPavilion, createVeilActivity, nearVeilControl } from '../src/city/veil-pavilion.js';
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
function fixed(city, x, z) {
  return city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));
}


function walkTo(controls, x, z) {
  key('keydown', 'KeyW');
  for (let tick = 0; tick < 800 && Math.hypot(x - controls.position.x, z - controls.position.z) > 0.11; tick += 1) {
    controls.state.yaw = Math.atan2(controls.position.x - x, controls.position.z - z);
    controls.update(0.02);
  }
  key('keyup', 'KeyW');
  assert.ok(Math.hypot(x - controls.position.x, z - controls.position.z) <= 0.11,
    `walking to ${x}, ${z} was blocked at ${controls.position.toArray()}`);
}

test('the mapped entrance reaches a visible glazing exhibit and cycles the actual pane', () => {
  const { city, camera, controls } = fixture();
  const place = cityPlaces(city).find(([name]) => name === '滨海·VEIL 光控材料馆入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  walkTo(controls, VEIL_PAVILION.x, VEIL_PAVILION.z + 0.5); assert.ok(nearVeilControl(controls.position));
  camera.position.copy(controls.position); city.update(0, 0, controls.position, camera.position, camera);
  assert.equal(city.veil.group.visible, true);
  const pane = city.veil.group.getObjectByName('VEIL simulated glazing'); assert.ok(pane);
  assert.equal(pane.material.opacity, 0.12);
  for (const [name, opacity] of [['遮阳', 0.62], ['隐私', 0.84], ['透光', 0.12]]) {
    assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, new RegExp(name)); assert.equal(pane.material.opacity, opacity);
  }
  walkTo(controls, VEIL_PAVILION.entranceX, VEIL_PAVILION.entranceZ);
});

test('the pavilion leaves the street fixtures, existing shelters and pedestrian clearance intact', () => {
  const { city } = fixture(), model = createVeilPavilion(), site = VEIL_PAVILION;
  const record = city.buildings.find((item) => item.type === 'veilPavilion');
  assert.ok(record); assert.deepEqual([record.x, record.z, record.rotation, record.scaleX, record.scaleY, record.scaleZ], [site.x, site.z, Math.PI, 1, 1, 1]);
  model.group.updateMatrixWorld(true); const bounds = new THREE.Box3().setFromObject(model.group);
  assert.ok(bounds.min.x >= -10.001 && bounds.max.x <= 10.001 && bounds.min.z >= -10.001 && bounds.max.z <= 10.001 && bounds.max.y <= 9.801,
    `model exceeds its plot: ${bounds.min.toArray()} / ${bounds.max.toArray()}`);
  for (const [x, z, kind] of [[366.15, 328.5, 'prop'], [395.85, 346.5, 'streetlight'], [351.47, 337.5, 'transit-stop'], [368.53, 337.5, 'transit-stop']]) {
    assert.ok(fixed(city, x, z).some((box) => box.kind === kind && box.minX < x && box.maxX > x && box.minZ < z && box.maxZ > z), `${kind} absent near ${x},${z}`);
  }
  for (const path of VEIL_NAVIGATION_ROUTES) for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1], b = path[i], count = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2);
    for (let step = 0; step <= count; step += 1) {
      const x = THREE.MathUtils.lerp(a.x, b.x, step / count), z = THREE.MathUtils.lerp(a.z, b.z, step / count);
      assert.ok(isWalkable(x, z, fixed(city, x, z), city.limit), `blocked at ${x}, ${z}`);
    }
  }
});

test('VIA and VEIL are connected in both directions by the marked crossing', () => {
  const { city, controls } = fixture(), router = createRoadRouter(city);
  const forward = router.route({ x: VIA_HALL.entranceX, z: VIA_HALL.entranceZ }, { x: VEIL_PAVILION.entranceX, z: VEIL_PAVILION.entranceZ }, 'walk');
  const reverse = router.route({ x: VEIL_PAVILION.entranceX, z: VEIL_PAVILION.entranceZ }, { x: VIA_HALL.entranceX, z: VIA_HALL.entranceZ }, 'walk');
  for (const route of [forward, reverse]) {
    assert.equal(route.ok, true, route.reason);
    assert.ok(route.path.some(({ x, z }) => x >= 354.4 && x <= 365.6 && Math.abs(z - 320.5) < 0.15), `route missed crossing: ${JSON.stringify(route.path)}`);
  }
  assert.equal(controls.travelTo(VIA_HALL.entranceX, VIA_HALL.entranceZ), true);
  for (const point of forward.path) walkTo(controls, point.x, point.z);
  for (const point of reverse.path) walkTo(controls, point.x, point.z);
});

test('the controller stops at the glazed side wall and the central exhibit', () => {
  const { controls } = fixture();
  assert.equal(controls.travelTo(VEIL_PAVILION.entranceX, VEIL_PAVILION.entranceZ), true);
  walkTo(controls, 382.5, 333.5);
  key('keydown', 'KeyW');
  for (let tick = 0; tick < 250; tick += 1) { controls.state.yaw = Math.PI / 2; controls.update(0.02); }
  key('keyup', 'KeyW');
  assert.ok(controls.position.x > 373.6 && controls.position.x < 374.3, `side glazing did not stop the player: ${controls.position.toArray()}`);
  assert.equal(controls.travelTo(VEIL_PAVILION.entranceX, VEIL_PAVILION.entranceZ), true);
  walkTo(controls, 382.5, 338);
  key('keydown', 'KeyW');
  for (let tick = 0; tick < 250; tick += 1) { controls.state.yaw = Math.PI; controls.update(0.02); }
  key('keyup', 'KeyW');
  assert.ok(controls.position.z > 341 && controls.position.z < 342, `sample stand did not stop the player: ${controls.position.toArray()}`);
});

test('a hall visitor and a player walking to VEIL pass without blocking each other', () => {
  const { city, camera, controls, scene } = fixture();
  assert.equal(controls.travelTo(VIA_HALL.x - 3, VIA_HALL.z + 1), true);
  camera.position.copy(controls.position);
  const hips = scene.getObjectByName('pedestrians hips'), matrix = new THREE.Matrix4(), index = hips.count - 8;
  let time = 0, approaching = false, closest = Infinity;
  const update = (delta) => {
    controls.update(delta);
    city.update(time, delta, controls.position, camera.position, camera, camera.position);
    time += delta;
    if (hips.geometry.getAttribute('instanceFade').getX(index) < 0.02) return null;
    hips.getMatrixAt(index, matrix);
    const x = matrix.elements[12], z = matrix.elements[14];
    const box = city.pedestrianObstacles.find((item) => Math.abs((item.minX + item.maxX) / 2 - x) < 0.001 && Math.abs((item.minZ + item.maxZ) / 2 - z) < 0.001);
    assert.ok(box, 'the visible hall visitor lost their collision');
    return { x, z, box };
  };
  for (let i = 0; i < 1200 && !approaching; i += 1) {
    const guest = update(0.1);
    approaching = Boolean(guest && Math.abs(guest.x - VIA_HALL.x) < 0.2 && guest.z > 324 && guest.z < 325);
  }
  assert.ok(approaching, 'the hall visitor did not approach the entrance');
  const route = createRoadRouter(city).route(
    { x: VIA_HALL.entranceX, z: VIA_HALL.entranceZ },
    { x: VEIL_PAVILION.entranceX, z: VEIL_PAVILION.entranceZ }, 'walk',
  );
  assert.equal(route.ok, true, route.reason);
  key('keydown', 'KeyW');
  for (const point of [{ x: VIA_HALL.x, z: 333.8 }, ...route.path]) {
    for (let i = 0; i < 1200 && Math.hypot(point.x - controls.position.x, point.z - controls.position.z) > 0.11; i += 1) {
      controls.state.yaw = Math.atan2(controls.position.x - point.x, controls.position.z - point.z);
      const guest = update(0.02);
      if (guest) {
        const distance = Math.hypot(controls.position.x - guest.x, controls.position.z - guest.z);
        closest = Math.min(closest, distance);
        assert.ok(isWalkable(controls.position.x, controls.position.z, [guest.box], city.limit),
          `the player and hall visitor overlapped at ${distance.toFixed(3)} m`);
      }
    }
    assert.ok(Math.hypot(point.x - controls.position.x, point.z - controls.position.z) <= 0.11,
      `walking to VEIL was blocked at ${controls.position.toArray()}`);
  }
  key('keyup', 'KeyW');
  assert.ok(closest < 2.5, 'the player and visitor did not meet on the route');
  let reachedGuide = false;
  for (let i = 0; i < 1000 && !reachedGuide; i += 1) {
    const guest = update(0.1);
    reachedGuide = Boolean(guest && Math.hypot(guest.x - 339.5, guest.z - 341.7) < 0.15);
  }
  assert.ok(reachedGuide, 'the visitor did not resume toward the guide');
});

test('the curved roof geometry agrees with collision slices and shelters the interior', () => {
  const { city, camera, controls } = fixture(), model = createVeilPavilion(); model.group.updateMatrixWorld(true);
  const roof = model.group.getObjectByName('VEIL vaulted roof'); assert.ok(roof);
  for (const x of [-8, -6, -3, 0, 3, 6, 8]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, 15, 0), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObject(roof)[0]; assert.ok(hit, `missing roof at ${x}`);
    const wx = VEIL_PAVILION.x - x, wz = VEIL_PAVILION.z;
    assert.ok(VEIL_ROOFS.some((box) => wx >= box.minX && wx <= box.maxX && wz >= box.minZ && wz <= box.maxZ && hit.point.y >= box.minY && hit.point.y <= box.maxY + 0.001), `roof slice misses ${x}, ${hit.point.y}`);
  }
  city.toggleWeather();
  for (const [x, z, sheltered] of [[382.5,337.5,true], [390.5,337.5,true], [374.5,337.5,true], [382.5,328,true], [382.5,326,false]]) {
    camera.position.set(x, 1.7, z); city.update(0.5, 0.5, controls.position, camera.position, camera, camera.position);
    assert.equal(city.underRainRoof, sheltered, `incorrect rain protection at ${x},${z}`);
  }
  assert.equal(controls.toggleFlight(), true); assert.equal(controls.travelTo(382.5, 337.5, 9.7), true);
  assert.ok(!VEIL_VOLUMES.some((box) => controls.position.x > box.minX && controls.position.x < box.maxX && controls.position.z > box.minZ && controls.position.z < box.maxZ && controls.position.y > box.minY && controls.position.y < box.maxY), 'flight placement entered roof geometry');
  assert.equal(controls.travelTo(382.5, 328.32, 6), true);
  assert.ok(!VEIL_VOLUMES.some((box) => controls.position.x > box.minX && controls.position.x < box.maxX && controls.position.z > box.minZ && controls.position.z < box.maxZ && controls.position.y > box.minY && controls.position.y < box.maxY), 'flight placement entered gable glazing');
});

test('the glass panel remains visible from the interaction area', () => {
  const model = createVeilPavilion(); model.group.updateMatrixWorld(true);
  for (const [x, z] of [[0,-0.5], [-0.6,-0.5], [0.6,-0.5], [0,0.1], [0,-1.1]]) {
    const eye = new THREE.Vector3(x, 1.7, z);
    for (const tx of [-1.6, 0, 1.6]) for (const y of [1.2, 2.1, 3.0, 3.6]) {
      const target = new THREE.Vector3(tx, y, -5.05), direction = target.clone().sub(eye);
      const ray = new THREE.Raycaster(eye, direction.clone().normalize(), 0, direction.length());
      assert.equal(ray.intersectObject(model.group, true).filter((hit) => !hit.object.material.transparent).length, 0, `sample hidden from ${x},${z} at ${tx},${y}`);
    }
  }
});

test('the miniature city fits the exhibit collision and its buildings are visible behind the glazing', () => {
  const pavilion = createVeilPavilion(), activity = createVeilActivity();
  activity.group.position.set(0, 0, 0); activity.group.rotation.y = 0;
  pavilion.group.updateMatrixWorld(true); activity.group.updateMatrixWorld(true);
  const miniature = activity.group.getObjectByName('VEIL miniature city'); assert.ok(miniature);
  const bounds = new THREE.Box3().setFromObject(miniature);
  assert.ok(bounds.min.x >= -2.8 && bounds.max.x <= 2.8 && bounds.min.z >= -5.9 && bounds.max.z <= -4.5 && bounds.min.y >= 0 && bounds.max.y <= 4.45,
    `miniature exceeds the existing exhibit collision: ${bounds.min.toArray()} / ${bounds.max.toArray()}`);
  assert.ok(bounds.max.z - bounds.min.z > 0.5, 'miniature has no meaningful depth');
  for (const x of [-1.73, -0.95, -0.12, 0.75, 1.67]) {
    const eye = new THREE.Vector3(0, 1.7, -0.5), target = new THREE.Vector3(x, 1.55, -5.6), direction = target.clone().sub(eye);
    const ray = new THREE.Raycaster(eye, direction.clone().normalize(), 0, direction.length() + 0.2);
    const blockers = ray.intersectObject(pavilion.group, true).filter((hit) => !hit.object.material.transparent);
    assert.equal(blockers.length, 0, `pavilion obscures the miniature at ${x}`);
    const hit = ray.intersectObject(miniature, true)[0];
    assert.ok(hit && hit.point.z > -5.65, `building facade is not visible at ${x}`);
  }
  const pane = activity.group.getObjectByName('VEIL simulated glazing');
  for (const opacity of [0.12, 0.62, 0.84, 0.12]) {
    assert.equal(pane.material.opacity, opacity);
    assert.equal(activity.group.getObjectByName('VEIL miniature city'), miniature);
    activity.interact();
  }
});
