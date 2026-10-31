import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RELAY_CENTER, RELAY_NAVIGATION_ROUTES, createRelayCenter, createRelayActivity, nearRelayConsole } from '../src/city/relay-center.js';
import { FORM_STUDIO } from '../src/city/form-maker-studio.js';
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
  camera.position.set(RELAY_CENTER.x - 3, 6, RELAY_CENTER.z - 18); camera.lookAt(RELAY_CENTER.x, 1, RELAY_CENTER.z);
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
const local = (x, z) => [RELAY_CENTER.x - x, RELAY_CENTER.z - z];
const fixed = (city, x, z) => city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));

test('the entrance and console can be reached and three simulated coverage ranges can be selected', () => {
  const { scene, city, camera, controls } = fixture();
  const place = cityPlaces(city).find(([name]) => name === '滨海·RELAY 城市通信中心入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  const record = city.buildings.find((item) => item.type === 'relayCenter');
  assert.deepEqual([record.x, record.z, record.rotation, record.scaleX, record.scaleY, record.scaleZ], [202.5, 832.5, Math.PI, 1, 1, 1]);
  for (const point of [[0, 7.5], [2.65, 4.5]]) walkTo(controls, ...local(...point));
  assert.ok(nearRelayConsole(controls.position));
  camera.position.copy(controls.position); city.update(0, 0.1, controls.position, camera.position, camera);
  const display = scene.getObjectByName('RELAY simulated coverage display');
  const rings = [1, 2, 3].map((i) => display.getObjectByName(`RELAY coverage ring ${i}`));
  assert.deepEqual(rings.map((ring) => ring.visible), [false, false, true]);
  for (const [message, expected] of [['中频平衡', [false, true, false]], ['高频短距', [true, false, false]], ['低频广覆盖', [false, false, true]]]) {
    assert.equal(controls.toggleDrive(), true); assert.ok(controls.state.driveNotice.includes(message));
    city.update(0.1, 0.1, controls.position, camera.position, camera);
    assert.deepEqual(rings.map((ring) => ring.visible), expected);
  }
  walkTo(controls, ...local(0, 10.25));
  assert.ok(Math.abs(controls.position.y - 1.7) < 0.02);
});

test('RELAY and FORM connect in both directions over the actual marked crossing', () => {
  const { scene, city, controls } = fixture(), router = createRoadRouter(city), marks = [], matrix = new THREE.Matrix4();
  scene.traverse((mesh) => {
    if (!mesh.isInstancedMesh || !mesh.userData.spatialChunk || mesh.geometry.type !== 'PlaneGeometry' || mesh.material.color.getHex() !== 0xd3ded9) return;
    for (let index = 0; index < mesh.count; index += 1) {
      mesh.getMatrixAt(index, matrix); const e = matrix.elements;
      marks.push({ x: e[12], z: e[14], width: Math.abs(e[0]), depth: Math.abs(e[10]) });
    }
  });
  assert.ok(marks.some(({ x, z, width, depth }) => Math.abs(z - 818.5) < 0.01 && Math.abs(x - 225) < 5 && Math.abs(width - 0.8) < 0.01 && Math.abs(depth - 2.2) < 0.01), 'missing road marking');
  const inspect = (path) => {
    let crossed = false;
    for (let index = 1; index < path.length; index += 1) {
      const a = path[index - 1], b = path[index], steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
      for (let i = 0; i <= steps && steps; i += 1) {
        const x = THREE.MathUtils.lerp(a.x, b.x, i / steps), z = THREE.MathUtils.lerp(a.z, b.z, i / steps);
        assert.ok(isWalkable(x, z, fixed(city, x, z), city.limit), `static obstacle at ${x},${z}`);
        if (Math.abs(x - 225) <= 5 + PLAYER_RADIUS) {
          crossed = true;
          assert.ok(Math.abs(z - 818.5) + PLAYER_RADIUS <= 1.1 + 1e-6, `player leaves the marked crossing at ${x},${z}`);
        }
      }
    }
    assert.ok(crossed, 'route did not cross x=225');
  };
  RELAY_NAVIGATION_ROUTES.forEach(inspect);
  const relay = { x: RELAY_CENTER.entranceX, z: RELAY_CENTER.entranceZ }, form = { x: FORM_STUDIO.entranceX, z: FORM_STUDIO.entranceZ };
  for (const [start, end] of [[relay, form], [form, relay]]) {
    const route = router.route(start, end, 'walk'); assert.equal(route.ok, true, route.reason); inspect(route.path);
    assert.equal(controls.travelTo(start.x, start.z), true);
    for (const point of route.path) walkTo(controls, point.x, point.z);
  }
});

test('towers, bridges, antenna, display and desk fixtures are physically supported', () => {
  const model = createRelayCenter(); model.group.updateMatrixWorld(true);
  const bounds = (name) => {
    const obj = model.group.getObjectByName(`RELAY ${name}`); assert.ok(obj, `missing ${name}`);
    return new THREE.Box3().setFromObject(obj);
  };
  const touch = (a, b, tolerance = 0.0001) => assert.ok(bounds(a).expandByScalar(tolerance).intersectsBox(bounds(b)), `${a} does not touch ${b}`);
  for (const name of ['tower core 1', 'tower core 2']) touch('podium roof', name);
  for (const bridge of ['sky bridge 1', 'sky bridge 2']) for (const tower of ['tower core 1', 'tower core 2']) touch(bridge, tower);
  touch('tower core 1', 'tower crown 1');
  touch('tower core 2', 'tower crown 2');
  touch('tower crown 2', 'antenna foot');
  touch('antenna foot', 'antenna mast');
  touch('tower crown 2', 'dish stand');
  touch('dish stand', 'dish');
  touch('dish', 'dish feed');
  touch('coverage panel frame', 'coverage panel screen');
  touch('exhibit pedestal', 'exhibit top');
  touch('exhibit top', 'exhibit mast');
  touch('control desk', 'desk top');
  touch('desk top', 'monitor stand');
  touch('monitor stand', 'monitor');
  const building = new THREE.Box3().setFromObject(model.group);
  assert.ok(building.max.y <= model.height + 1e-5);
  assert.ok(building.min.x >= -model.width / 2 - 1e-5 && building.max.x <= model.width / 2 + 1e-5);
});

test('glazing, roof, tower and canopy support walking, flight and rain behavior', () => {
  const { scene, city, camera, controls } = fixture(), site = RELAY_CENTER;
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
  const [towerX, towerZ] = local(5.8, 3);
  assert.equal(controls.travelTo(towerX, towerZ, 52), true);
  controls.state.flySpeed = 120; controls.setVertical(-1);
  for (let i = 0; i < 4; i += 1) controls.update(0.05);
  controls.setVertical(0);
  assert.ok(controls.position.y > 43.5, `flight crossed the upper tower roof at ${controls.position.y}`);
  city.toggleWeather();
  for (const [x, y, z, sheltered] of [[site.x, 1.7, site.z, true], [site.x, 1.7, site.z - 9.65, true], [site.x, 1.7, site.z - 12, false]]) {
    camera.position.set(x, y, z); city.update(0.5, 0.5, controls.position, camera.position, camera, camera.position);
    assert.equal(city.underRainRoof, sheltered, `rain shelter at ${x},${y},${z}`);
  }
});

test('the visible upper facade and roof equipment lie within their flight collision volumes', () => {
  const model = createRelayCenter(), matrix = new THREE.Matrix4();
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
      if (box.min.y >= 5.7 - 1e-5 && box.max.y > 5.7 + 1e-5) assert.ok(contained(box), `${object.name} has an uncovered upper collision at ${box.min.toArray()} to ${box.max.toArray()}`);
    }
  });
});

test('the simplified distant model is hidden while the detailed chunk is loaded', () => {
  const { scene, city, camera, controls } = fixture();
  const record = city.buildings.find((item) => item.type === 'relayCenter'), matrix = new THREE.Matrix4();
  assert.ok(record.proxyParts.length >= 6);
  controls.position.set(RELAY_CENTER.x, 1.7, RELAY_CENTER.entranceZ);
  camera.position.set(RELAY_CENTER.x, 6, RELAY_CENTER.entranceZ - 12);
  city.update(0, 0.1, controls.position, camera.position, camera);
  for (const part of record.proxyParts) {
    part.proxy.getMatrixAt(part.index, matrix);
    assert.equal(matrix.elements[13], -1000, 'distant proxy overlaps the detailed model');
  }
  controls.position.set(-300, 1.7, -300); camera.position.set(-300, 6, -310);
  city.update(0.1, 0.1, controls.position, camera.position, camera);
  for (const part of record.proxyParts) {
    part.proxy.getMatrixAt(part.index, matrix);
    assert.ok(Math.abs(matrix.elements[13] - part.y) < 1e-4, 'distant proxy did not return');
  }
  assert.equal(scene.getObjectByName('RELAY urban communications center'), undefined);
});
