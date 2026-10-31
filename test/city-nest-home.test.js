import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { NEST_HOME, NEST_FLOORS, NEST_ROOF, NEST_CANOPY, createNestHome, nearNestSwitch } from '../src/city/nest-home.js';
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
function under(x, z, volume) { return x >= volume.minX && x <= volume.maxX && z >= volume.minZ && z <= volume.maxZ; }
function staticAt(city, x, z) {
  return city.nearbyObstacles(x, z).filter((box) => !['pedestrian', 'vehicle', 'player-vehicle'].includes(box.kind));
}

test('mapped entrance leads to the home switch and lighting modes affect only this home', () => {
  const { city, camera, controls } = fixture(), site = NEST_HOME;
  const place = cityPlaces(city).find(([name]) => name === '栖林社区·NEST 智慧住宅入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  controls.state.yaw = 0;
  walkUntil(controls, 'KeyW', () => controls.position.z < site.z - 0.65);
  walkUntil(controls, 'KeyA', () => controls.position.x < site.x - 2.1);
  assert.ok(nearNestSwitch(controls.position));
  camera.position.copy(controls.position); city.update(0, 0, controls.position, camera.position, camera);
  assert.equal(city.nestHome.group.visible, true);
  const ground = city.nestHome.group.getObjectByName('Nest ground lighting');
  const upper = city.nestHome.group.getObjectByName('Nest upper lighting');
  const lights = []; city.nestHome.group.traverse((object) => { if (object.isPointLight) lights.push(object); });
  assert.equal(lights.length, 4);
  assert.ok(lights.every((light) => light.position.x - light.distance > -5.1), 'home lighting reaches the neighboring house');
  const aqua = city.aqua.group.getObjectByName('Aqua water level'), aquaHeight = aqua.scale.y;
  const initial = [ground.intensity, upper.intensity];
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /柔光/);
  assert.ok(ground.intensity < initial[0] && upper.intensity < initial[1]);
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /关闭/);
  assert.equal(ground.intensity, 0); assert.equal(upper.intensity, 0);
  assert.ok(lights.every((light) => light.intensity === 0));
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /暖光/);
  assert.deepEqual([ground.intensity, upper.intensity], initial); assert.equal(aqua.scale.y, aquaHeight);
  walkUntil(controls, 'KeyD', () => controls.position.x > site.x - 0.1);
  walkUntil(controls, 'KeyS', () => controls.position.z > site.entranceZ);
});

for (const [label, modifier] of [['normal', null], ['slow', 'AltLeft'], ['sprint', 'ShiftLeft']]) {
  test(`a visitor walks both ways on the stair and crosses the upper landing at ${label} speed`, () => {
    const { controls } = fixture(), site = NEST_HOME;
    assert.equal(controls.travelTo(site.entranceX, site.entranceZ), true); controls.state.yaw = 0;
    if (modifier) key('keydown', modifier);
    walkUntil(controls, 'KeyW', () => controls.position.z < site.z - 0.65);
    walkUntil(controls, 'KeyD', () => controls.position.x > site.x + 2.95);
    walkUntil(controls, 'KeyW', () => controls.position.z < site.z - 10.45);
    assert.ok(Math.abs(controls.position.y - 1.7 - site.level) < 0.02, 'the upper landing has the wrong height');
    walkUntil(controls, 'KeyA', () => controls.position.x < site.x + 1.55);
    walkUntil(controls, 'KeyS', () => controls.position.z > site.z - 5.5);
    assert.ok(Math.abs(controls.position.y - 1.7 - site.level) < 0.02, 'the upper room has no support');
    walkUntil(controls, 'KeyW', () => controls.position.z < site.z - 10.45);
    walkUntil(controls, 'KeyD', () => controls.position.x > site.x + 2.95);
    walkUntil(controls, 'KeyS', () => controls.position.z > site.z - 0.7);
    assert.ok(Math.abs(controls.position.y - 1.7) < 0.02, 'descending the stair did not reach ground');
    walkUntil(controls, 'KeyA', () => controls.position.x < site.x + 0.1);
    walkUntil(controls, 'KeyS', () => controls.position.z > site.entranceZ);
    if (modifier) key('keyup', modifier);
  });
}

for (const [label, modifier] of [['normal', null], ['sprint', 'ShiftLeft']]) {
  test(`the stair remains traversable close to the wall at ${label} speed`, () => {
    const { controls } = fixture(), site = NEST_HOME;
    assert.equal(controls.travelTo(site.entranceX, site.entranceZ), true); controls.state.yaw = 0;
    walkUntil(controls, 'KeyW', () => controls.position.z < site.z - 0.65);
    walkUntil(controls, 'KeyD', () => controls.position.x > site.x + 3.36);
    const x = controls.position.x;
    if (modifier) key('keydown', modifier);
    walkUntil(controls, 'KeyW', () => controls.position.z < site.z - 10.45);
    assert.ok(Math.abs(controls.position.y - 1.7 - site.level) < 0.02);
    walkUntil(controls, 'KeyS', () => controls.position.z > site.z - 0.7);
    if (modifier) key('keyup', modifier);
    assert.ok(Math.abs(controls.position.x - x) < 0.02, 'wall handrail displaced the player sideways');
    assert.ok(Math.abs(controls.position.y - 1.7) < 0.02);
  });
}

test('visible doorway, stairs, walls and upper floor match walkable surfaces', () => {
  const { city } = fixture(), site = NEST_HOME, model = createNestHome();
  model.group.updateMatrixWorld(true);
  const entry = new THREE.Raycaster(new THREE.Vector3(0, 1.7, 3), new THREE.Vector3(0, 0, -1)).intersectObject(model.group, true)[0];
  assert.ok(entry && entry.distance > 12, `the visible doorway is blocked by ${entry?.object.name}`);
  for (const index of [0, 6, 12, 19]) {
    const x = 3.05, z = -1 - (index + 0.5) * 0.45, height = (index + 1) * 0.16;
    assert.ok(Math.abs(city.walkSurface(site.x + x, site.z + z, height) - height) < 0.001);
    const hit = new THREE.Raycaster(new THREE.Vector3(x, height + 0.05, z), new THREE.Vector3(0, -1, 0)).intersectObject(model.group, true)[0];
    assert.ok(hit && Math.abs(hit.point.y - height) < 0.015, `the visible step differs from the standing height at ${z}`);
  }
  for (const [x, z] of [[3.9, -5], [-3.9, -5], [0, -11.9]]) {
    assert.equal(isWalkable(site.x + x, site.z + z, staticAt(city, site.x + x, site.z + z), city.limit), false, 'a home wall is missing collision');
  }
  const x = site.x - 0.65, z = site.z - 7.9, feet = site.level;
  const obstacles = staticAt(city, x, z).filter((box) => box.walkMaxY === undefined || feet < box.walkMaxY - 0.02)
    .concat(city.nearbyLayerObstacles(x, z).filter((box) => feet < box.maxY - 0.02 && feet + 1.83 > box.minY + 0.02));
  assert.equal(isWalkable(x, z, obstacles, city.limit), true, 'ground floor furniture blocked the upper room');
  assert.equal(city.walkSurface(x, z, feet), feet);
});

test('sofa and chair legs meet their seats and the floors', () => {
  const model = createNestHome(); model.group.updateMatrixWorld(true);
  for (const [seatName, legName, floor] of [['Nest sofa seat', 'Nest sofa foot', 0],
    ['Nest dining chair seat', 'Nest dining chair leg', 0], ['Nest study chair seat', 'Nest study chair leg', 3.2]]) {
    const seat = new THREE.Box3().setFromObject(model.group.getObjectByName(seatName));
    const leg = new THREE.Box3().setFromObject(model.group.getObjectByName(legName));
    assert.ok(Math.abs(leg.min.y - floor) < 0.001 && Math.abs(leg.max.y - seat.min.y) < 0.001, `${seatName} has floating supports`);
  }
});

test('the kitchen sink is recessed below the surrounding counter', () => {
  const model = createNestHome(); model.group.updateMatrixWorld(true);
  const down = new THREE.Vector3(0, -1, 0);
  const sink = new THREE.Raycaster(new THREE.Vector3(-2.95, 1.6, -7.6), down).intersectObject(model.group, true)[0];
  const counter = new THREE.Raycaster(new THREE.Vector3(-2.6, 1.6, -7.6), down).intersectObject(model.group, true)[0];
  assert.equal(sink.object.name, 'Nest sink basin bottom');
  assert.equal(counter.object.name, 'Nest kitchen counter');
  assert.ok(counter.point.y - sink.point.y > 0.2, 'the basin is not visibly recessed');
});

test('jumps on both floors and the stair land without crossing the ceiling', () => {
  for (const [x, z, feet, ceiling] of [[0.4, -2, 0, 3.02], [0.8, -6, 3.2, 6.92], [3.05, -5.275, 1.6, 6.92]]) {
    const { city, camera, controls } = fixture(), site = NEST_HOME;
    controls.position.set(site.x + x, feet + 1.7, site.z + z);
    camera.position.copy(controls.position); city.update(0, 0, controls.position, camera.position, camera);
    const cx = controls.position.x, cz = controls.position.z;
    assert.equal(controls.jump(), true);
    let highestHead = controls.position.y + 0.13;
    for (let tick = 0; tick < 150 && controls.state.jumping; tick += 1) {
      controls.update(0.02); highestHead = Math.max(highestHead, controls.position.y + 0.13);
    }
    assert.equal(controls.state.jumping, false);
    assert.ok(Math.hypot(controls.position.x - cx, controls.position.z - cz) < 0.02, `jump shifted the player at ${x}, ${z}: ${controls.position.toArray()}`);
    assert.ok(Math.abs(controls.position.y - 1.7 - feet) < 0.02, `jump ended on the wrong floor at ${x}, ${z}: ${controls.position.toArray()}`);
    assert.ok(highestHead < ceiling, `jump crossed the ceiling at ${x}, ${z}`);
  }
});

test('jumping from the staircase cannot pass through the upper floor edge', () => {
  const { city, camera, controls } = fixture(), site = NEST_HOME;
  controls.position.set(site.x + 3.05, 3.3, site.z - 5.275);
  camera.position.copy(controls.position); city.update(0, 0, controls.position, camera.position, camera);
  assert.equal(controls.jump(), true); key('keydown', 'KeyA');
  let leftmost = controls.position.x;
  for (let tick = 0; tick < 150 && controls.state.jumping; tick += 1) {
    controls.update(0.02); leftmost = Math.min(leftmost, controls.position.x);
  }
  key('keyup', 'KeyA');
  assert.ok(leftmost > site.x + 2.5, 'jump crossed the stair guard into the upper floor edge');
  assert.ok(controls.position.y - 1.7 < site.level, 'jump snapped onto the upper floor from below');
});

test('a jump toward furniture cannot land inside its solid footprint', () => {
  const { city, camera, controls } = fixture(), site = NEST_HOME;
  controls.position.set(site.x, 1.7, site.z - 3.5);
  camera.position.copy(controls.position); city.update(0, 0, controls.position, camera.position, camera);
  assert.equal(controls.jump(), true); key('keydown', 'KeyA');
  for (let tick = 0; tick < 150 && controls.state.jumping; tick += 1) controls.update(0.02);
  key('keyup', 'KeyA');
  assert.equal(controls.state.jumping, false);
  assert.ok(isWalkable(controls.position.x, controls.position.z, staticAt(city, controls.position.x, controls.position.z), city.limit),
    'jump ended inside solid furniture');
});

test('flight can land indoors but cannot descend through the roof or entrance canopy', () => {
  const site = NEST_HOME;
  for (const [x, z, feet, expected] of [[0.4, -2, 0.5, 0], [0.8, -6, 3.7, site.level], [3.05, -5.275, 3.7, 1.6]]) {
    const { controls } = fixture(); assert.equal(controls.toggleFlight(), true);
    controls.position.set(site.x + x, feet + 1.7, site.z + z);
    assert.equal(controls.toggleFlight(), true);
    assert.ok(Math.abs(controls.position.y - 1.7 - expected) < 0.02);
    assert.ok(Math.hypot(controls.position.x - site.x - x, controls.position.z - site.z - z) < 0.02);
  }
  for (const [x, z, feet, volume] of [[0, -6, 7.4, NEST_ROOF], [0, 0.6, 3.3, NEST_CANOPY]]) {
    const { controls } = fixture(); assert.equal(controls.toggleFlight(), true);
    controls.position.set(site.x + x, feet + 1.7, site.z + z);
    const landed = controls.toggleFlight();
    if (!landed) { assert.equal(controls.state.mode, 'fly'); continue; }
    assert.ok(!under(controls.position.x, controls.position.z, volume) || controls.position.y - 1.7 >= volume.maxY - 0.02,
      'flight passed through the roof before landing');
  }
});

test('flight map travel avoids roof and floor volumes while allowing the upper room', () => {
  const { controls } = fixture(), site = NEST_HOME;
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(site.x + 10, 5.2, site.z - 6);
  assert.equal(controls.travelTo(site.x + 0.8, site.z - 6), true);
  assert.ok(Math.hypot(controls.position.x - site.x - 0.8, controls.position.z - site.z + 6) < 0.02);
  controls.position.set(site.x + 10, 7.1, site.z - 6);
  assert.equal(controls.travelTo(site.x, site.z - 6), true);
  assert.equal(under(controls.position.x, controls.position.z, NEST_ROOF), false, 'map travel entered the roof');
  controls.position.set(site.x + 10, 4.8, site.z - 6);
  assert.equal(controls.travelTo(site.x, site.z - 6), true);
  assert.ok(!NEST_FLOORS.some((floor) => under(controls.position.x, controls.position.z, floor)), 'map travel entered the upper floor slab');
});

test('the third-person camera stays outside the home walls and floor slabs', () => {
  const { city, camera, controls } = fixture(), site = NEST_HOME;
  controls.position.set(site.x + 0.8, 4.9, site.z - 6);
  camera.position.copy(controls.position); city.update(0, 0, controls.position, camera.position, camera);
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    controls.state.yaw = yaw; controls.update(0.05);
    for (const volume of [...NEST_FLOORS, NEST_ROOF]) {
      assert.ok(!under(camera.position.x, camera.position.z, volume) || camera.position.y <= volume.minY || camera.position.y >= volume.maxY,
        `camera entered a floor or roof slab at ${camera.position.toArray()}`);
    }
    for (const box of staticAt(city, camera.position.x, camera.position.z)) {
      const inside = camera.position.x > box.minX && camera.position.x < box.maxX && camera.position.z > box.minZ && camera.position.z < box.maxZ;
      assert.ok(!inside || camera.position.y > (box.cameraMaxY ?? Infinity), `camera entered a solid wall at ${camera.position.toArray()}`);
    }
  }
});

test('the home and entrance canopy shelter rain and the map route reaches the door', () => {
  const { city, camera, controls } = fixture(), site = NEST_HOME;
  city.toggleWeather();
  for (const [x, y, z, expected] of [[0, 1.7, -6, true], [0.8, 4.9, -6, true], [0, 1.7, 0.6, true], [0, 1.7, 3, false]]) {
    camera.position.set(site.x + x, y, site.z + z); city.update(0.5, 0.5, controls.position, camera.position, camera, camera.position);
    assert.equal(city.underRainRoof, expected, `wrong rain shelter at ${x}, ${y}, ${z}`);
  }
  const tracker = createNavigationTracker(createRoadRouter(city), city.districtAt);
  const destination = { x: site.entranceX, z: site.entranceZ }; tracker.setDestination(destination);
  const route = tracker.update(new THREE.Vector3(-585, 1.7, -855), 'walk').route;
  assert.equal(route.ok, true, route.reason);
  assert.ok(Math.hypot(route.path.at(-1).x - destination.x, route.path.at(-1).z - destination.z) < 0.01);
  for (let i = 1; i < route.path.length; i += 1) {
    const a = route.path[i - 1], b = route.path[i], count = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25));
    for (let step = 0; step <= count; step += 1) {
      const x = THREE.MathUtils.lerp(a.x, b.x, step / count), z = THREE.MathUtils.lerp(a.z, b.z, step / count);
      assert.ok(isWalkable(x, z, staticAt(city, x, z), city.limit), `route intersects a fixed obstacle at ${x}, ${z}`);
    }
  }
});
