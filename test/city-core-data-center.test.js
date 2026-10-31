import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CORE_CENTER, CORE_NAVIGATION_ROUTES, createCoreCenter, createCoreActivity, nearCoreConsole } from '../src/city/core-data-center.js';
import { RELAY_CENTER } from '../src/city/relay-center.js';
import { PLAYER_RADIUS, isWalkable } from '../src/city/navigation.js';
import { createControls } from '../src/city/controls.js';
import { createRoadRouter } from '../src/city/road-routing.js';
import { cityPlaces } from '../src/city/city-places.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop, set: (target, key, value) => (target[key] = value, true),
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
  const loader = new GLTFLoader(); loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
};
const [{ loadTreeModels }, { loadUrbanLandmarks }, { createCity }] = await Promise.all([
  import('../src/city/realistic-trees.js'), import('../src/city/urban-landmarks.js'), import('../src/city/world.js'),
]);
await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);

function fixture() {
  globalThis.window = new Surface(); window.innerHeight = 800;
  const scene = new THREE.Scene(), city = createCity(scene), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), start = new Surface();
  camera.position.set(CORE_CENTER.x - 3, 6, CORE_CENTER.z - 18); camera.lookAt(CORE_CENTER.x, 1, CORE_CENTER.z);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start,
    hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  return { scene, city, camera, controls };
}
function key(type, code) {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function walkTo(controls, x, z) {
  key('keydown', 'KeyW');
  for (let tick = 0; tick < 1000 && Math.hypot(x - controls.position.x, z - controls.position.z) > 0.11; tick += 1) {
    controls.state.yaw = Math.atan2(controls.position.x - x, controls.position.z - z); controls.update(0.02);
  }
  key('keyup', 'KeyW');
  assert.ok(Math.hypot(x - controls.position.x, z - controls.position.z) <= 0.11, `walking to ${x},${z} blocked at ${controls.position.toArray()}`);
}
const local = (x, z) => [CORE_CENTER.x - x, CORE_CENTER.z - z];
const fixed = (city, x, z) => city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));
function coloredParts(root, colors) {
  const pipes = [], matrix = new THREE.Matrix4();
  root.traverse((object) => {
    if (!object.isMesh || !colors.includes(object.material.color.getHex())) return;
    object.geometry.computeBoundingBox();
    const count = object.isInstancedMesh ? object.count : 1;
    for (let index = 0; index < count; index += 1) {
      if (object.isInstancedMesh) object.getMatrixAt(index, matrix); else matrix.identity();
      matrix.premultiply(object.matrixWorld);
      pipes.push({ object, box: object.geometry.boundingBox.clone().applyMatrix4(matrix) });
    }
  });
  return pipes;
}


test('the console, server aisles and cooling plant can be reached and controlled', () => {
  const { scene, city, camera, controls } = fixture();
  const place = cityPlaces(city).find(([name]) => name === '滨海·CORE 城市算力中心入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  const record = city.buildings.find((item) => item.type === 'coreCenter');
  assert.deepEqual([record.x, record.z, record.rotation, record.scaleX, record.scaleY, record.scaleZ], [157.5, 832.5, Math.PI, 1, 1, 1]);
  for (const point of [[0, 7.8], [0.75, 5.7]]) walkTo(controls, ...local(...point));
  assert.ok(nearCoreConsole(controls.position));
  camera.position.copy(controls.position); city.update(0, 0.1, controls.position, camera.position, camera);
  const rotor = scene.getObjectByName('CORE rooftop fan -2');
  const pulse = scene.getObjectByName('CORE coolant flow indicator');
  assert.ok(rotor && pulse);
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /增强模式/);
  const before = rotor.rotation.y; city.update(0.1, 0.5, controls.position, camera.position, camera);
  assert.ok(rotor.rotation.y - before > 1, 'enhanced fan did not advance');
  assert.equal(controls.toggleDrive(), true); assert.match(controls.state.driveNotice, /节能模式/);
  const slow = rotor.rotation.y; city.update(0.6, 0.5, controls.position, camera.position, camera);
  assert.ok(rotor.rotation.y - slow > 0.35 && rotor.rotation.y - slow < 0.45, 'eco fan speed did not change');
  for (const point of [[0.5, 4.7], [4.2, 4.7], [4.2, -4.8], [-4.2, -4.8], [-4.2, 4.7], [0, 7.8], [0, 10.25]]) walkTo(controls, ...local(...point));
  assert.ok(Math.abs(controls.position.y - 1.7) < 0.02);
});

test('CORE and RELAY connect both ways across the actual marked crossing', () => {
  const { scene, city, controls } = fixture(), router = createRoadRouter(city), marks = [], matrix = new THREE.Matrix4();
  scene.traverse((mesh) => {
    if (!mesh.isInstancedMesh || !mesh.userData.spatialChunk || mesh.geometry.type !== 'PlaneGeometry' || mesh.material.color.getHex() !== 0xd3ded9) return;
    for (let index = 0; index < mesh.count; index += 1) {
      mesh.getMatrixAt(index, matrix); const e = matrix.elements;
      marks.push({ x: e[12], z: e[14], width: Math.abs(e[0]), depth: Math.abs(e[10]) });
    }
  });
  assert.ok(marks.some(({ x, z, width, depth }) => Math.abs(z - 818.5) < 0.01 && Math.abs(x - 180) < 5 && Math.abs(width - 0.8) < 0.01 && Math.abs(depth - 2.2) < 0.01), 'missing road marking');
  const inspect = (path) => {
    let crossed = false;
    for (let index = 1; index < path.length; index += 1) {
      const a = path[index - 1], b = path[index], steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
      for (let i = 0; i <= steps && steps; i += 1) {
        const x = THREE.MathUtils.lerp(a.x, b.x, i / steps), z = THREE.MathUtils.lerp(a.z, b.z, i / steps);
        assert.ok(isWalkable(x, z, fixed(city, x, z), city.limit), `static obstacle at ${x},${z}`);
        if (Math.abs(x - 180) <= 5 + PLAYER_RADIUS) {
          crossed = true;
          assert.ok(Math.abs(z - 818.5) + PLAYER_RADIUS <= 1.1 + 1e-6, `player leaves the marked crossing at ${x},${z}`);
        }
      }
    }
    assert.ok(crossed, 'route did not cross x=180');
  };
  CORE_NAVIGATION_ROUTES.forEach(inspect);
  const core = { x: CORE_CENTER.entranceX, z: CORE_CENTER.entranceZ }, relay = { x: RELAY_CENTER.entranceX, z: RELAY_CENTER.entranceZ };
  for (const [start, end] of [[core, relay], [relay, core]]) {
    const route = router.route(start, end, 'walk'); assert.equal(route.ok, true, route.reason); inspect(route.path);
    assert.equal(controls.travelTo(start.x, start.z), true);
    for (const point of route.path) walkTo(controls, point.x, point.z);
  }
});

test('the towers, coolers, vessels, pipes and desk have structural contact', () => {
  const model = createCoreCenter(); model.group.updateMatrixWorld(true);
  const bounds = (name) => {
    const obj = model.group.getObjectByName(`CORE ${name}`); assert.ok(obj, `missing ${name}`);
    return new THREE.Box3().setFromObject(obj);
  };
  const touch = (a, b, tolerance = 0.0001) => assert.ok(bounds(a).expandByScalar(tolerance).intersectsBox(bounds(b)), `${a} does not touch ${b}`);
  touch('podium roof', 'tower tier 1'); touch('tower tier 1', 'tower tier 2');
  for (const i of [1, 2, 3]) touch('tower tier 2', `roof cooler ${i}`);
  for (const x of [-1.4, 1.4]) {
    touch('cooling base', `coolant vessel ${x}`); touch(`coolant vessel ${x}`, `coolant inlet ${x}`);
    touch(`coolant inlet ${x}`, 'coolant header'); touch(`coolant vessel ${x}`, 'return manifold');
  }
  touch('cooling base', 'coolant pump'); touch('coolant pump', 'pump conduit'); touch('pump conduit', 'return manifold');
  touch('operator desk', 'operator top'); touch('operator top', 'screen support'); touch('screen support', 'screen housing');
  const building = new THREE.Box3().setFromObject(model.group);
  assert.ok(building.max.y <= model.height + 1e-5 && building.min.x >= -model.width / 2 - 1e-5 && building.max.x <= model.width / 2 + 1e-5);
});

test('each server cabinet connects to both coolant circuits through modeled pipes', () => {
  const model = createCoreCenter();
  model.group.updateMatrixWorld(true);
  const cabinets = model.group.children.filter((object) => object.name.startsWith('CORE server cabinet '));
  assert.equal(cabinets.length, 8);
  const networks = [];
  for (const [name, color] of [['coolant header', 0x4bacae], ['return manifold', 0xdb9a64]]) {
    const start = model.group.getObjectByName(`CORE ${name}`), pipes = coloredParts(model.group, [color]);
    assert.ok(start, `missing ${name}`);
    const reached = new Set(pipes.flatMap((pipe, index) => pipe.object === start ? [index] : []));
    for (const index of reached) {
      const box = pipes[index].box.clone().expandByScalar(0.001);
      pipes.forEach((pipe, next) => { if (box.intersectsBox(pipe.box)) reached.add(next); });
    }
    for (const cabinet of cabinets) {
      const box = new THREE.Box3().setFromObject(cabinet).expandByScalar(0.001);
      assert.ok([...reached].some((index) => pipes[index].box.intersectsBox(box)), `${name} does not reach ${cabinet.name}`);
    }
    const boxes = [...reached].map((index) => pipes[index].box);
    for (const box of boxes) {
      assert.ok([...model.colliders, ...model.layerColliders].some((volume) =>
        box.min.x >= volume.minX - 1e-5 && box.max.x <= volume.maxX + 1e-5 &&
        box.min.z >= volume.minZ - 1e-5 && box.max.z <= volume.maxZ + 1e-5 &&
        box.min.y >= (volume.minY ?? 0) - 1e-5 && box.max.y <= volume.flightMaxY + 1e-5), `${name} contains a pipe without flight collision`);
    }
    networks.push(boxes);
  }
  for (const supply of networks[0]) for (const result of networks[1]) {
    assert.equal(supply.intersectsBox(result), false, 'separate supply and return pipes intersect');
  }
});

test('the moving coolant indicator stays clear of the pipes through a full cycle', () => {
  const model = createCoreCenter(), activity = createCoreActivity(), scene = new THREE.Group();
  model.group.position.set(CORE_CENTER.x, 0, CORE_CENTER.z); model.group.rotation.y = Math.PI;
  scene.add(model.group, activity.group); scene.updateMatrixWorld(true);
  const pipes = coloredParts(model.group, [0x4bacae, 0xdb9a64]);
  const pulse = activity.group.getObjectByName('CORE coolant flow indicator');
  assert.ok(pulse);
  for (let frame = 0; frame <= 260; frame += 1) {
    activity.update(frame ? 0.0125 : 0, true);
    pulse.updateWorldMatrix(true, false);
    const box = new THREE.Box3().setFromObject(pulse);
    for (const pipe of pipes) {
      const a = box, b = pipe.box, epsilon = 1e-5;
      const overlap = a.min.x < b.max.x - epsilon && a.max.x > b.min.x + epsilon &&
        a.min.y < b.max.y - epsilon && a.max.y > b.min.y + epsilon &&
        a.min.z < b.max.z - epsilon && a.max.z > b.min.z + epsilon;
      assert.equal(overlap, false, `flow indicator intersects piping at frame ${frame}`);
    }
  }
});

test('flight stops at an overhead coolant line while the aisle remains walkable', () => {
  const { controls } = fixture(), [x, z] = local(4.2, -4.8);
  assert.equal(controls.travelTo(x, z), true);
  walkTo(controls, ...local(4.2, -6.8));
  walkTo(controls, x, z);
  assert.equal(controls.toggleFlight(), true);
  assert.equal(controls.travelTo(x, z, 3.4), true);
  controls.state.horizontalFlight = true; controls.state.yaw = Math.PI; controls.state.flySpeed = 36;
  key('keydown', 'KeyW');
  for (let tick = 0; tick < 20; tick += 1) controls.update(0.05);
  key('keyup', 'KeyW');
  const localZ = CORE_CENTER.z - controls.position.z;
  assert.ok(localZ < -5.5 && localZ > -5.85, `flight did not stop at the coolant line: ${localZ}`);
});

test('glazing, rooftop equipment and canopy match flight and rain behavior', () => {
  const { city, camera, controls } = fixture(), site = CORE_CENTER;
  assert.equal(controls.travelTo(site.entranceX, site.entranceZ), true);
  assert.equal(controls.toggleFlight(), true);
  function flyIn(localX) {
    const [x,z] = local(localX, 11); assert.equal(controls.travelTo(x, z, 2.5), true);
    controls.state.yaw = Math.PI; key('keydown', 'KeyW');
    for (let tick = 0; tick < 140; tick += 1) { controls.state.yaw = Math.PI; controls.update(0.02); }
    key('keyup', 'KeyW'); return controls.position.z;
  }
  assert.ok(flyIn(0) > site.z - 8, 'cannot fly through the open entrance');
  assert.ok(flyIn(5) < site.z - 9 - PLAYER_RADIUS + 0.02, 'flight crossed the glazing');
  const [x,z] = local(1, -1.5);
  assert.equal(controls.travelTo(x, z, 38), true);
  controls.state.flySpeed = 120; controls.setVertical(-1);
  for (let i = 0; i < 4; i += 1) controls.update(0.05);
  controls.setVertical(0);
  assert.ok(controls.position.y > 30.7, `flight crossed rooftop cooler at ${controls.position.y}`);
  city.toggleWeather();
  for (const [px, y, pz, sheltered] of [[site.x, 1.7, site.z, true], [site.x, 1.7, site.z - 9.65, true], [site.x, 1.7, site.z - 12, false]]) {
    camera.position.set(px, y, pz); city.update(0.5, 0.5, controls.position, camera.position, camera, camera.position);
    assert.equal(city.underRainRoof, sheltered, `rain shelter at ${px},${y},${pz}`);
  }
});

test('upper visible geometry lies within flight collision and near/far models do not overlap', () => {
  const model = createCoreCenter(), matrix = new THREE.Matrix4();
  model.group.updateMatrixWorld(true);
  const contained = (box) => model.layerColliders.some((volume) =>
    box.min.x >= volume.minX - 1e-5 && box.max.x <= volume.maxX + 1e-5 &&
    box.min.z >= volume.minZ - 1e-5 && box.max.z <= volume.maxZ + 1e-5 &&
    box.min.y >= volume.minY - 1e-5 && box.max.y <= volume.maxY + 1e-5);
  model.group.traverse((object) => {
    if (!object.isMesh) return;
    object.geometry.computeBoundingBox();
    const count = object.isInstancedMesh ? object.count : 1;
    for (let i = 0; i < count; i += 1) {
      if (object.isInstancedMesh) object.getMatrixAt(i, matrix); else matrix.identity();
      matrix.premultiply(object.matrixWorld);
      const box = object.geometry.boundingBox.clone().applyMatrix4(matrix);
      if (box.min.y >= 5.5 - 1e-5 && box.max.y > 5.5 + 1e-5) assert.ok(contained(box), `${object.name} has uncovered collision at ${box.min.toArray()} to ${box.max.toArray()}`);
    }
  });
  const { scene, city, camera, controls } = fixture();
  const record = city.buildings.find((item) => item.type === 'coreCenter'); assert.ok(record.proxyParts.length >= 7);
  controls.position.set(CORE_CENTER.x, 1.7, CORE_CENTER.entranceZ); camera.position.set(CORE_CENTER.x, 6, CORE_CENTER.entranceZ - 12);
  city.update(0, 0.1, controls.position, camera.position, camera);
  for (const part of record.proxyParts) { part.proxy.getMatrixAt(part.index, matrix); assert.equal(matrix.elements[13], -1000); }
  controls.position.set(-300, 1.7, -300); camera.position.set(-300, 6, -310);
  city.update(0.1, 0.1, controls.position, camera.position, camera);
  for (const part of record.proxyParts) { part.proxy.getMatrixAt(part.index, matrix); assert.ok(Math.abs(matrix.elements[13] - part.y) < 1e-4); }
  assert.equal(scene.getObjectByName('CORE urban data center'), undefined);
});
