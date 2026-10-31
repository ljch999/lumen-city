import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { SPOKE_CYCLE } from '../src/city/spoke-cycle.js';
import { VIA_HALL, VIA_NAVIGATION_ROUTES, VIA_ROOFS, createViaHall, nearViaLight } from '../src/city/via-rest-hall.js';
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
function local(x, z) { return [VIA_HALL.x - x, VIA_HALL.z - z]; }

test('VIA flight respects the active lighting screen while the adjacent approach stays open', () => {
  const { city, controls } = fixture();
  assert.equal(controls.toggleFlight(), true);
  controls.state.horizontalFlight = true; controls.state.pitch = 0; controls.state.flySpeed = 30;
  city.via.update(true); city.via.group.updateMatrixWorld(true);
  const direction = new THREE.Vector3(0, 0, 1);
  for (let mode = 0; mode < 3; mode += 1) {
    const hit = new THREE.Raycaster(new THREE.Vector3(333.2, 2.03, 344), direction, 0, 5).intersectObject(city.via.group, true)[0];
    assert.ok(hit, `lighting screen is not visible in mode ${mode}`);
    controls.clearInput(); controls.position.set(333.2, 3.1, 344); controls.state.yaw = Math.PI;
    key('keydown', 'KeyW'); for (let i = 0; i < 4; i += 1) controls.update(0.05); key('keyup', 'KeyW');
    const clearance = hit.point.z - controls.position.z;
    assert.ok(clearance >= 0.33 && clearance <= 0.38, `screen clearance in mode ${mode} was ${clearance}`);
    city.via.interact();
  }
  const model = createViaHall().group;
  model.position.set(VIA_HALL.x, 0, VIA_HALL.z); model.rotation.y = Math.PI; model.updateMatrixWorld(true);
  const rear = new THREE.Raycaster(new THREE.Vector3(335.6, 2, 344), direction, 0, 5).intersectObject(model, true)[0];
  assert.ok(rear, 'the rear wall was not found beside the panel');
  controls.clearInput(); controls.position.set(335.6, 2.8, 344); controls.state.yaw = Math.PI;
  key('keydown', 'KeyW'); for (let i = 0; i < 4; i += 1) controls.update(0.05); key('keyup', 'KeyW');
  const clearance = rear.point.z - controls.position.z;
  assert.ok(clearance >= 0.33 && clearance <= 0.38, `side approach was blocked or crossed the wall: ${clearance}`);
});

test('VIA flight remains below all ceiling lamps in each lighting mode', () => {
  const { city, controls } = fixture();
  assert.equal(controls.toggleFlight(), true);
  controls.state.horizontalFlight = true; controls.state.pitch = 0; controls.state.flySpeed = 120;
  city.via.update(true); city.via.group.updateMatrixWorld(true);
  for (let mode = 0; mode < 3; mode += 1) {
    for (const x of [-5, 0, 5]) for (const z of [-4, 1, 6]) {
      const origin = new THREE.Vector3(VIA_HALL.x - x, 3, VIA_HALL.z - z);
      const hit = new THREE.Raycaster(origin, new THREE.Vector3(0, 1, 0), 0, 6).intersectObject(city.via.group, true)[0];
      assert.ok(hit, `missing lamp at ${x},${z} in mode ${mode}`);
      controls.clearInput(); controls.position.copy(origin);
      key('keydown', 'Space'); for (let i = 0; i < 2; i += 1) controls.update(0.05); key('keyup', 'Space');
      const headClearance = hit.point.y - (controls.position.y + 0.2);
      assert.ok(headClearance >= 0 && headClearance < 0.04, `lamp ${x},${z} in mode ${mode}: ${headClearance}`);
    }
    city.via.interact();
  }
});

test('a visitor enters from the map and changes the actual interior lighting', () => {
  const { city, camera, controls } = fixture();
  const place = cityPlaces(city).find(([name]) => name === '滨海·VIA 步行休息厅入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  walkTo(controls, ...local(3, -1)); assert.ok(nearViaLight(controls.position));
  camera.position.copy(controls.position); city.update(0, 0, controls.position, camera.position, camera);
  assert.equal(city.via.group.visible, true);
  const lamps = []; city.via.group.traverse((object) => { if (object.isPointLight) lamps.push(object); });
  assert.equal(lamps.length, 2); assert.ok(lamps.every((light) => light.intensity === 45));
  for (const [name, intensity] of [['明亮', 90], ['关闭', 0], ['柔光', 45]]) {
    assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, new RegExp(name));
    assert.ok(lamps.every((light) => light.intensity === intensity), `${name} did not change the actual lights`);
  }
  walkTo(controls, VIA_HALL.entranceX, VIA_HALL.entranceZ);
});

test('the player can enter and change the lighting while a guest watches the guide', () => {
  const { city, camera, controls, scene } = fixture(), site = VIA_HALL;
  assert.equal(controls.travelTo(site.x + 3, site.entranceZ - 1.4), true);
  camera.position.copy(controls.position);
  const hips = scene.getObjectByName('pedestrians hips'), matrix = new THREE.Matrix4(), index = hips.count - 8;
  let time = 0, reached = false;
  for (let tick = 0; tick < 1200 && !reached; tick += 1) {
    city.update(time, 0.1, controls.position, camera.position, camera, camera.position); time += 0.1;
    if (hips.geometry.getAttribute('instanceFade').getX(index) < 0.02) continue;
    hips.getMatrixAt(index, matrix);
    reached = Math.hypot(matrix.elements[12] - 339.5, matrix.elements[14] - 341.7) < 0.1;
  }
  assert.ok(reached, 'the guest did not reach the walking guide');
  key('keydown', 'KeyW');
  for (const [x, z] of [[site.x, site.entranceZ - 1.4], [site.x, 333.8], [site.x - 3, site.z + 1]]) {
    for (let tick = 0; tick < 800 && Math.hypot(x - controls.position.x, z - controls.position.z) > 0.11; tick += 1) {
      controls.state.yaw = Math.atan2(controls.position.x - x, controls.position.z - z);
      controls.update(0.02); city.update(time, 0.02, controls.position, camera.position, camera, camera.position); time += 0.02;
      hips.getMatrixAt(index, matrix);
      assert.ok(Math.hypot(controls.position.x - matrix.elements[12], controls.position.z - matrix.elements[14]) >= 0.79, 'player and guest overlapped');
    }
    assert.ok(Math.hypot(x - controls.position.x, z - controls.position.z) <= 0.11, `walking was blocked at ${controls.position.toArray()}`);
  }
  key('keyup', 'KeyW');
  assert.ok(nearViaLight(controls.position));
  assert.ok(Math.hypot(matrix.elements[12] - 339.5, matrix.elements[14] - 341.7) < 0.2, 'guest left before the interaction');
  const lamps = []; city.via.group.traverse((object) => { if (object.isPointLight) lamps.push(object); });
  assert.equal(controls.toggleDrive(), true);
  assert.ok(lamps.every((light) => light.intensity === 90), 'the lighting did not change');
});

test('the hall fits its site and preserves the adjacent street furniture and shelter', () => {
  const { city } = fixture(), model = createViaHall(), site = VIA_HALL;
  const record = city.buildings.find((item) => item.type === 'viaHall');
  assert.ok(record); assert.equal(record.x, site.x); assert.equal(record.z, site.z); assert.equal(record.rotation, Math.PI);
  assert.deepEqual([record.scaleX, record.scaleY, record.scaleZ], [1, 1, 1]);
  assert.deepEqual([record.obstacle.minX, record.obstacle.maxX, record.obstacle.minZ, record.obstacle.maxZ], [327.5,347.5,327.5,347.5]);
  model.group.updateMatrixWorld(true); const bounds = new THREE.Box3().setFromObject(model.group);
  assert.ok(bounds.min.x >= -10.001 && bounds.max.x <= 10.001 && bounds.min.z >= -10.001 && bounds.max.z <= 10.001 && bounds.max.y <= model.height + 0.001,
    `model out of plot: ${bounds.min.toArray()} / ${bounds.max.toArray()}`);
  for (const [x, z] of [[321.15,328.5], [353.85,346.5]]) assert.ok(fixed(city, x, z).some((box) => box.kind === 'streetlight' && box.minX < x && box.maxX > x));
  assert.ok(fixed(city, 351.47, 337.5).some((box) => box.kind === 'transit-stop' && Math.abs(box.minX - 351.4) < 0.01 && box.minZ < 336 && box.maxZ > 339));
  assert.equal(city.map.busStops.some((stop) => stop.road === 360), false, 'a served bus stop was unexpectedly introduced');
  assert.ok(city.buildings.some((item) => item.type === 'spokeCycle' && item.x === SPOKE_CYCLE.x && item.z === SPOKE_CYCLE.z));
});

test('the side door reaches the front of the existing shelter around its back panel', () => {
  const { city, controls } = fixture();
  const points = [[337.5,333.8],[VIA_HALL.sideX,VIA_HALL.sideZ],[350.5,333.8],[353.5,333.8],[353.5,337.5]];
  assert.equal(controls.travelTo(VIA_HALL.entranceX, VIA_HALL.entranceZ), true);
  for (const [x, z] of points) walkTo(controls, x, z);
  for (const [x, z] of points.slice(0, -1).reverse().concat([[VIA_HALL.entranceX,VIA_HALL.entranceZ]])) walkTo(controls, x, z);
  assert.ok(fixed(city, 351.47, 337.5).some((box) => box.kind === 'transit-stop'));
});

test('the mapped path to SPOKE uses the marked crossing and remains walkable in both directions', () => {
  const { city, controls } = fixture(), router = createRoadRouter(city);
  for (const path of VIA_NAVIGATION_ROUTES) for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1], b = path[i], count = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2));
    for (let step = 0; step <= count; step += 1) {
      const x = THREE.MathUtils.lerp(a.x, b.x, step / count), z = THREE.MathUtils.lerp(a.z, b.z, step / count);
      assert.ok(isWalkable(x, z, fixed(city, x, z), city.limit), `fixed obstacle at ${x}, ${z}`);
    }
  }
  const forward = router.route({ x: VIA_HALL.entranceX, z: VIA_HALL.entranceZ }, { x: SPOKE_CYCLE.entranceX, z: SPOKE_CYCLE.entranceZ }, 'walk');
  const reverse = router.route({ x: SPOKE_CYCLE.entranceX, z: SPOKE_CYCLE.entranceZ }, { x: VIA_HALL.entranceX, z: VIA_HALL.entranceZ }, 'walk');
  for (const route of [forward, reverse]) {
    assert.equal(route.ok, true, route.reason);
    assert.ok(route.path.some(({ x, z }) => Math.abs(x - 354.5) < 0.1 && z >= 308.4 && z <= 321.6), `route missed crossing: ${JSON.stringify(route.path)}`);
  }
  assert.equal(controls.travelTo(VIA_HALL.entranceX, VIA_HALL.entranceZ), true);
  for (const point of forward.path) walkTo(controls, point.x, point.z);
  for (const point of reverse.path) walkTo(controls, point.x, point.z);
});

test('both canopies shelter their entrances and roof volumes protect flight positioning', () => {
  const { city, camera, controls } = fixture(), site = VIA_HALL; city.toggleWeather();
  for (const [x, z, sheltered] of [[site.x,site.z,true], [site.x,site.z-9.45,true], [site.x+9.5,site.z-3.7,true], [site.x,site.z-11.5,false]]) {
    camera.position.set(x, 1.7, z); city.update(0.5, 0.5, controls.position, camera.position, camera, camera.position);
    assert.equal(city.underRainRoof, sheltered, `incorrect shelter at ${x}, ${z}`);
  }
  const tower = VIA_ROOFS[3], x = (tower.minX + tower.maxX) / 2, z = (tower.minZ + tower.maxZ) / 2;
  assert.equal(controls.toggleFlight(), true); assert.equal(controls.travelTo(x, z, 9), true);
  assert.ok(controls.position.x < tower.minX - 0.3 || controls.position.x > tower.maxX + 0.3 ||
    controls.position.z < tower.minZ - 0.3 || controls.position.z > tower.maxZ + 0.3,
  `map placed the player inside the raised tower: ${controls.position.toArray()}`);
});

test('the light control panel is unobstructed from its interaction area', () => {
  const model = createViaHall(); model.group.updateMatrixWorld(true);
  for (const [eyeX, eyeZ] of [[3,-1], [2.4,-1], [3.6,-1], [3,-0.4], [3,-1.6]]) {
    const eye = new THREE.Vector3(eyeX, 1.7, eyeZ);
    for (const x of [2.7, 4.3, 5.9]) for (const y of [1.5, 2, 2.7]) {
      const target = new THREE.Vector3(x, y, -8.90), direction = target.clone().sub(eye);
      const ray = new THREE.Raycaster(eye, direction.clone().normalize(), 0, direction.length());
      const blockers = ray.intersectObject(model.group, true).filter((hit) => !hit.object.material.transparent);
      assert.equal(blockers.length, 0, `panel obscured from ${eyeX}, ${eyeZ} at ${x}, ${y}`);
    }
  }
});
