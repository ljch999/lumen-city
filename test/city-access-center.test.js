import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ACCESS_CENTER, ACCESS_NAVIGATION_ROUTES, createAccessCenter, createAccessActivity, nearAccessConsole } from '../src/city/access-center.js';
import { SWITCH_PAVILION } from '../src/city/switch-rail-pavilion.js';
import { roadWidth } from '../src/city/districts.js';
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
  camera.position.set(ACCESS_CENTER.x - 3, 6, ACCESS_CENTER.z - 18); camera.lookAt(ACCESS_CENTER.x, 1, ACCESS_CENTER.z);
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
const local = (x, z) => [ACCESS_CENTER.x - x, ACCESS_CENTER.z - z];
const fixed = (city, x, z) => city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));

test('ACCESS entrance, visual demonstration and circulation work with the real controller', () => {
  const { scene, city, camera, controls } = fixture();
  const place = cityPlaces(city).find(([name]) => name === '滨海·ACCESS 无障碍导览中心入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  const record = city.buildings.find((item) => item.type === 'accessCenter');
  assert.deepEqual([record.x, record.z, record.rotation, record.scaleX, record.scaleY, record.scaleZ], [22.5, 832.5, Math.PI, 1, 1, 1]);
  for (const point of [[0, 7.8], [0, 2.5], [-4.5, 2.5], [-6, 1.5], [-6, -2.5]]) walkTo(controls, ...local(...point));
  assert.ok(nearAccessConsole(controls.position));
  camera.position.copy(controls.position); city.update(0, 0.1, controls.position, camera.position, camera);
  const dots = []; scene.traverse((object) => { if (object.name === 'ACCESS simulated braille dot') dots.push(object); });
  assert.equal(dots.length, 6); assert.deepEqual(dots.map((dot) => dot.position.y), [1.14, 1.02, 1.02, 1.02, 1.02, 1.02]);
  assert.match(city.access.hint(controls.position), /视觉模拟/);
  key('keydown', 'KeyE'); key('keyup', 'KeyE'); assert.match(controls.state.driveNotice, /视觉模拟：状态 2/);
  assert.deepEqual(dots.map((dot) => dot.position.y), [1.14, 1.14, 1.02, 1.02, 1.02, 1.02]);
  key('keydown', 'KeyE'); key('keyup', 'KeyE'); assert.match(controls.state.driveNotice, /视觉模拟：状态 3/);
  assert.deepEqual(dots.map((dot) => dot.position.y), [1.14, 1.02, 1.02, 1.14, 1.02, 1.02]);
  for (const point of [[-4.2, -2.5], [-4.2, 1.5], [4.2, 1.5], [4.2, -6.6], [-4.2, -6.6], [-4.2, 1.5], [0, 1.5], [0, 10.25]]) walkTo(controls, ...local(...point));
  assert.ok(Math.abs(controls.position.y - 1.7) < 0.02);
});

test('ACCESS and SWITCH connect both ways across the marked crossing', () => {
  const { scene, city, controls } = fixture(), router = createRoadRouter(city), marks = [], matrix = new THREE.Matrix4();
  scene.traverse((mesh) => {
    if (!mesh.isInstancedMesh || !mesh.userData.spatialChunk || mesh.geometry.type !== 'PlaneGeometry' || mesh.material.color.getHex() !== 0xd3ded9) return;
    for (let index = 0; index < mesh.count; index += 1) {
      mesh.getMatrixAt(index, matrix); const e = matrix.elements;
      marks.push({ x: e[12], z: e[14], width: Math.abs(e[0]), depth: Math.abs(e[10]) });
    }
  });
  assert.equal(roadWidth(45), 10);
  assert.ok(marks.some(({ x, z, width, depth }) => Math.abs(z - 818.5) < 0.01 && Math.abs(x - 45) < 5 && Math.abs(width - 0.8) < 0.01 && Math.abs(depth - 2.2) < 0.01), 'missing road marking');
  const inspect = (path) => {
    let crossed = false;
    for (let index = 1; index < path.length; index += 1) {
      const a = path[index - 1], b = path[index], steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
      for (let i = 0; i <= steps && steps; i += 1) {
        const x = THREE.MathUtils.lerp(a.x, b.x, i / steps), z = THREE.MathUtils.lerp(a.z, b.z, i / steps);
        assert.ok(isWalkable(x, z, fixed(city, x, z), city.limit), `static obstacle at ${x},${z}`);
        if (Math.abs(x - 45) <= roadWidth(45) / 2 + PLAYER_RADIUS) {
          crossed = true;
          assert.ok(Math.abs(z - 818.5) + PLAYER_RADIUS <= 1.1 + 1e-6, `player leaves the marked crossing at ${x},${z}`);
        }
      }
    }
    assert.ok(crossed, 'route did not cross x=45');
  };
  ACCESS_NAVIGATION_ROUTES.forEach(inspect);
  const access = { x: ACCESS_CENTER.entranceX, z: ACCESS_CENTER.entranceZ }, pavilion = { x: SWITCH_PAVILION.entranceX, z: SWITCH_PAVILION.entranceZ };
  for (const [start, end] of [[access, pavilion], [pavilion, access]]) {
    const route = router.route(start, end, 'walk'); assert.equal(route.ok, true, route.reason); inspect(route.path);
    assert.equal(controls.travelTo(start.x, start.z), true);
    for (const point of route.path) walkTo(controls, point.x, point.z);
  }
});

test('exhibits, facade and lighting have physical supports', () => {
  const model = createAccessCenter(), activity = createAccessActivity();
  activity.group.position.set(0, 0, 0); activity.group.rotation.set(0, 0, 0); activity.update(0, true);
  model.group.updateMatrixWorld(true); activity.group.updateMatrixWorld(true);
  const bounds = (name) => {
    const object = model.group.getObjectByName(`ACCESS ${name}`); assert.ok(object, `missing ${name}`);
    return new THREE.Box3().setFromObject(object, true);
  };
  const touch = (a, b) => assert.ok(bounds(a).expandByScalar(0.0001).intersectsBox(bounds(b)), `${a} does not touch ${b}`);
  touch('upper floor slab', 'upper service volume');
  touch('entry canopy', 'canopy post -3.35'); touch('entry canopy', 'canopy post 3.35');
  touch('map plinth', 'map top'); touch('map top', 'map board');
  for (const name of ['water', 'far quay', 'near quay', 'main road', 'bridge road', 'terrace base', 'tower body', 'pavilion body', 'rotunda body']) touch('map board', `map ${name}`);
  touch('map main road', 'map bridge road');
  touch('map main road', 'map main road line'); touch('map bridge road', 'map bridge road line');
  touch('map bridge road', 'map bridge deck'); touch('map near quay', 'map bridge deck'); touch('map far quay', 'map bridge deck');
  for (const x of [1.3, 1.5]) { touch('map board', `map bridge pier ${x}`); touch('map bridge deck', `map bridge pier ${x}`); }
  for (const x of [1.195, 1.605]) touch('map bridge deck', `map bridge rail ${x}`);
  touch('map terrace base', 'map terrace middle'); touch('map terrace middle', 'map terrace top'); touch('map terrace top', 'map terrace roof');
  touch('map terrace base', 'map terrace window'); touch('map terrace middle', 'map terrace upper window');
  touch('map tower body', 'map tower roof'); touch('map tower roof', 'map tower antenna');
  for (const y of [1.25, 1.5, 1.75]) touch('map tower body', `map tower window ${y}`);
  touch('map pavilion body', 'map pavilion door'); touch('map pavilion body', 'map pavilion pitched roof');
  touch('map rotunda body', 'map rotunda dome');
  touch('braille plinth', 'braille panel'); touch('information counter', 'counter top');
  touch('counter top', 'screen foot'); touch('screen foot', 'screen post'); touch('screen post', 'screen body');
  const trees = [], crowns = [], board = bounds('map board');
  model.group.traverse((object) => {
    if (object.name === 'ACCESS map tree trunk') trees.push(new THREE.Box3().setFromObject(object, true));
    if (object.name === 'ACCESS map tree crown') crowns.push(new THREE.Box3().setFromObject(object, true));
  });
  assert.equal(trees.length, 4); assert.equal(crowns.length, 4);
  for (const trunk of trees) {
    assert.ok(trunk.clone().expandByScalar(0.0001).intersectsBox(board), 'tree trunk floats above map');
    assert.ok(crowns.some((crown) => trunk.clone().expandByScalar(0.0001).intersectsBox(crown)), 'tree crown has no trunk');
  }
  const buildings = ['terrace base', 'tower body', 'pavilion body', 'rotunda body'].map((name) => bounds(`map ${name}`));
  for (let i = 0; i < buildings.length; i += 1) for (let j = i + 1; j < buildings.length; j += 1) {
    assert.ok(!buildings[i].intersectsBox(buildings[j]), 'separate map buildings overlap');
  }
  for (const building of buildings) for (const road of [bounds('map main road'), bounds('map bridge road')]) {
    assert.ok(!building.intersectsBox(road), 'a map building overlaps a road');
  }
  const overlapsVolume = (a, b) => Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x) > 1e-5 &&
    Math.min(a.max.y, b.max.y) - Math.max(a.min.y, b.min.y) > 1e-5 && Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z) > 1e-5;
  for (const [a, b] of [['main road', 'bridge road'], ['main road', 'main road line'], ['bridge road', 'bridge road line'],
    ['bridge deck', 'near quay'], ['bridge deck', 'far quay'], ['bridge deck', 'bridge road'], ['bridge deck', 'bridge pier 1.3'],
    ['bridge deck', 'bridge pier 1.5'], ['bridge deck', 'bridge rail 1.195'], ['bridge deck', 'bridge rail 1.605'],
    ['terrace base', 'terrace middle'], ['terrace middle', 'terrace top'], ['terrace top', 'terrace roof'],
    ['tower body', 'tower roof'], ['tower roof', 'tower antenna'], ['pavilion body', 'pavilion pitched roof'], ['rotunda body', 'rotunda dome']]) {
    assert.ok(!overlapsVolume(bounds(`map ${a}`), bounds(`map ${b}`)), `map ${a} penetrates ${b}`);
  }
  const waters = [];
  model.group.traverse((object) => { if (object.name === 'ACCESS map water') waters.push(new THREE.Box3().setFromObject(object, true)); });
  assert.equal(waters.length, 5);
  for (const water of waters) for (const x of [1.3, 1.5]) {
    assert.ok(!overlapsVolume(water, bounds(`map bridge pier ${x}`)), 'a bridge pier intersects the water surface');
  }
  const panel = bounds('braille panel');
  activity.group.traverse((object) => {
    if (object.name !== 'ACCESS simulated braille dot') return;
    const box = new THREE.Box3().setFromObject(object, true);
    assert.ok(box.min.y <= panel.max.y && box.max.y >= panel.max.y, 'display dot floats above its panel');
    assert.ok(model.layerColliders.some((volume) => box.min.x >= volume.minX && box.max.x <= volume.maxX && box.min.z >= volume.minZ && box.max.z <= volume.maxZ && box.max.y <= volume.maxY), 'display dot lacks collision coverage');
  });
  const lamps = []; model.group.traverse((object) => {
    if (object.isInstancedMesh && object.material.emissiveIntensity) lamps.push(object.material);
  });
  assert.ok(lamps.length); model.setNight(0); const day = lamps.map((material) => material.emissiveIntensity);
  model.setNight(1); assert.ok(lamps.some((material, index) => material.emissiveIntensity > day[index]));
  assert.ok(model.group.children.some((object) => object.isPointLight && object.intensity > 0));
});

test('visible model vertices and face centers are covered in each display state', () => {
  const model = createAccessCenter(), activity = createAccessActivity();
  activity.group.position.set(0, 0, 0); activity.group.rotation.set(0, 0, 0);
  const volumes = [...model.colliders.map((box) => ({ ...box, minY: 0, maxY: box.flightMaxY })), ...model.layerColliders];
  const contains = (point) => point.y <= 0.04 || volumes.some((box) => point.x >= box.minX - 1e-5 && point.x <= box.maxX + 1e-5 &&
    point.y >= box.minY - 1e-5 && point.y <= box.maxY + 1e-5 && point.z >= box.minZ - 1e-5 && point.z <= box.maxZ + 1e-5);
  const instance = new THREE.Matrix4(), transform = new THREE.Matrix4();
  const vertices = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], center = new THREE.Vector3();
  let samples = 0;
  function inspect(group) {
    group.updateMatrixWorld(true);
    group.traverse((object) => {
      if (!object.isMesh) return;
      const geometry = object.geometry, position = geometry.getAttribute('position'), indices = geometry.index;
      const count = indices ? indices.count : position.count;
      for (let copy = 0; copy < (object.isInstancedMesh ? object.count : 1); copy += 1) {
        if (object.isInstancedMesh) object.getMatrixAt(copy, instance); else instance.identity();
        transform.multiplyMatrices(object.matrixWorld, instance);
        for (let i = 0; i < count; i += 3) {
          for (let j = 0; j < 3; j += 1) {
            vertices[j].fromBufferAttribute(position, indices ? indices.getX(i + j) : i + j).applyMatrix4(transform);
            assert.ok(contains(vertices[j]), `${object.name || geometry.type} vertex lacks coverage at ${vertices[j].toArray()}`);
          }
          center.copy(vertices[0]).add(vertices[1]).add(vertices[2]).multiplyScalar(1 / 3);
          assert.ok(contains(center), `${object.name || geometry.type} face lacks coverage at ${center.toArray()}`);
          samples += 1;
        }
      }
    });
  }
  inspect(model.group);
  for (let state = 0; state < 3; state += 1) { activity.update(0, true); inspect(activity.group); activity.interact(); }
  assert.ok(samples > 1000);
});

test('the ACCESS roof, entrance and glass match flight, camera and rain behavior', () => {
  const { city, camera, controls } = fixture(), site = ACCESS_CENTER;
  assert.equal(controls.travelTo(site.entranceX, site.entranceZ), true);
  assert.equal(controls.toggleFlight(), true);
  function flyIn(localX) {
    const [x, z] = local(localX, 11); assert.equal(controls.travelTo(x, z, 2.5), true);
    controls.state.yaw = Math.PI; key('keydown', 'KeyW');
    for (let tick = 0; tick < 140; tick += 1) { controls.state.yaw = Math.PI; controls.update(0.02); }
    key('keyup', 'KeyW'); return controls.position.z;
  }
  assert.ok(flyIn(0) > site.z - 8, 'cannot fly through the open entrance');
  assert.ok(flyIn(5) < site.z - 9.05 - PLAYER_RADIUS + 0.03, 'flight crossed the glazing');
  const [x, z] = local(0, 0); assert.equal(controls.travelTo(x, z, 18), true);
  controls.state.flySpeed = 120; controls.setVertical(-1);
  for (let i = 0; i < 4; i += 1) controls.update(0.05);
  controls.setVertical(0);
  assert.ok(controls.position.y >= 11.4 + 1.7 - 0.05 && controls.position.y < 11.56 + 2.4, 'flight crossed or stopped far above the roof');
  controls.toggleView(); assert.equal(controls.state.view, 'third');
  function cameraAt(localX) {
    const [cx, cz] = local(localX, 11); assert.equal(controls.travelTo(cx, cz, 2.5), true);
    controls.state.yaw = 0; controls.state.pitch = 0; controls.update(0); return camera.position.clone();
  }
  assert.ok(cameraAt(5).z < site.z - 9.05 - 0.1, 'camera entered glazing');
  assert.ok(cameraAt(0).z > site.z - 9.05 + 0.5, 'camera cannot see through the door');
  city.toggleWeather();
  for (const [px, y, pz, sheltered] of [[site.x, 1.7, site.z, true], [site.x, 1.7, site.z - 9.75, true], [site.x, 1.7, site.z - 12, false]]) {
    camera.position.set(px, y, pz); city.update(0.5, 0.5, controls.position, camera.position, camera, camera.position);
    assert.equal(city.underRainRoof, sheltered, `rain shelter at ${px},${y},${pz}`);
  }
});

test('flight stays clear above the displays and stops at the illuminated counter screen', () => {
  const { controls } = fixture();
  assert.equal(controls.travelTo(ACCESS_CENTER.entranceX, ACCESS_CENTER.entranceZ), true);
  assert.equal(controls.toggleFlight(), true); controls.state.pitch = 0; controls.state.flySpeed = 6;
  let [x, z] = local(-4.5, -0.22); assert.equal(controls.travelTo(x, z, 2.86), true);
  assert.ok(Math.abs(controls.position.x - x) < 0.01 && Math.abs(controls.position.z - z) < 0.01);
  controls.state.yaw = Math.PI / 2; key('keydown', 'KeyW');
  for (let frame = 0; frame < 100; frame += 1) controls.update(0.02);
  key('keyup', 'KeyW');
  assert.ok(ACCESS_CENTER.x - controls.position.x > 5.5, 'clear air above the raised map line was blocked');

  [x, z] = local(6, -2.5); assert.equal(controls.travelTo(x, z, 3.0), true);
  assert.ok(Math.abs(controls.position.x - x) < 0.01 && Math.abs(controls.position.z - z) < 0.01);
  controls.state.yaw = Math.PI; key('keydown', 'KeyW');
  for (let frame = 0; frame < 50; frame += 1) controls.update(0.02);
  key('keyup', 'KeyW');
  const localZ = ACCESS_CENTER.z - controls.position.z;
  assert.ok(localZ >= -4.42 + PLAYER_RADIUS - 0.04 && localZ < -3.7, `screen was crossed or blocked too early at ${localZ}`);

  [x, z] = local(4.0, -4.5); assert.equal(controls.travelTo(x, z, 3.75), true);
  assert.ok(Math.abs(controls.position.x - x) < 0.01 && Math.abs(controls.position.z - z) < 0.01);
  controls.state.yaw = Math.PI / 2; key('keydown', 'KeyW');
  for (let frame = 0; frame < 32; frame += 1) controls.update(0.02);
  key('keyup', 'KeyW');
  assert.ok(ACCESS_CENTER.x - controls.position.x > 7.5, 'clear air above the counter screen was blocked');
});

test('flight approaches upper windows and fins at their actual front and side surfaces', () => {
  const { controls } = fixture(), model = createAccessCenter().group;
  model.position.set(ACCESS_CENTER.x, 0, ACCESS_CENTER.z); model.rotation.y = Math.PI; model.updateMatrixWorld(true);
  assert.equal(controls.travelTo(ACCESS_CENTER.entranceX, ACCESS_CENTER.entranceZ), true);
  assert.equal(controls.toggleFlight(), true); controls.state.pitch = 0; controls.state.flySpeed = 40;
  function approach(localX, localZ, direction, yaw) {
    const [x, z] = local(localX, localZ), start = new THREE.Vector3(x, 7.2, z);
    assert.equal(controls.travelTo(x, z, start.y), true);
    const hit = new THREE.Raycaster(start, direction, 0, 8).intersectObject(model, true)[0];
    assert.ok(hit, `no facade geometry from ${start.toArray()}`);
    controls.state.yaw = yaw; key('keydown', 'KeyW');
    for (let frame = 0; frame < 8; frame += 1) controls.update(0.05);
    key('keyup', 'KeyW');
    const gap = -controls.position.clone().sub(hit.point).dot(direction);
    assert.ok(gap >= PLAYER_RADIUS - 0.04 && gap < PLAYER_RADIUS + 0.07,
      `flight stopped too early or crossed the facade: gap ${gap}, surface ${hit.point.toArray()}`);
    return [ACCESS_CENTER.x - controls.position.x, ACCESS_CENTER.z - controls.position.z];
  }
  const frontWindow = approach(-2.4, 10.8, new THREE.Vector3(0, 0, 1), Math.PI);
  const frontFin = approach(-1.47, 10.8, new THREE.Vector3(0, 0, 1), Math.PI);
  assert.ok(frontFin[1] > frontWindow[1] + 0.12, 'front fin did not block beyond the window');
  const sideWindow = approach(-11, -4, new THREE.Vector3(-1, 0, 0), Math.PI / 2);
  const sideFin = approach(-11, -3.01, new THREE.Vector3(-1, 0, 0), Math.PI / 2);
  assert.ok(sideFin[0] < sideWindow[0] - 0.12, 'side fin did not block beyond the window');
});

test('the far upper volume matches the detailed model', () => {
  const model = createAccessCenter(), { scene, city, camera, controls } = fixture(), matrix = new THREE.Matrix4();
  const record = city.buildings.find((item) => item.type === 'accessCenter');
  const part = record.proxyParts.find((item) => item.shape === 'box' && item.w === 16.4 && item.h === 6.25);
  assert.ok(part, 'missing far upper volume');
  controls.position.set(ACCESS_CENTER.x, 1.7, ACCESS_CENTER.entranceZ); camera.position.set(ACCESS_CENTER.x, 6, ACCESS_CENTER.entranceZ - 12);
  city.update(0, 0.1, controls.position, camera.position, camera); part.proxy.getMatrixAt(part.index, matrix); assert.equal(matrix.elements[13], -1000);
  controls.position.set(-300, 1.7, -300); camera.position.set(-300, 6, -310);
  city.update(0.1, 0.1, controls.position, camera.position, camera); part.proxy.getMatrixAt(part.index, matrix);
  part.proxy.geometry.computeBoundingBox(); const farBox = part.proxy.geometry.boundingBox.clone().applyMatrix4(matrix);
  model.group.position.set(ACCESS_CENTER.x, 0, ACCESS_CENTER.z); model.group.rotation.y = Math.PI; model.group.updateMatrixWorld(true);
  const nearBox = new THREE.Box3().setFromObject(model.group.getObjectByName('ACCESS upper service volume'));
  assert.ok(farBox.min.distanceTo(nearBox.min) < 1e-4 && farBox.max.distanceTo(nearBox.max) < 1e-4, 'far upper volume differs from the detailed geometry');
  const nearWindows = [], instance = new THREE.Matrix4(), world = new THREE.Matrix4();
  model.group.traverse((object) => {
    if (!object.isInstancedMesh || object.material.color.getHex() !== 0x365b62) return;
    object.geometry.computeBoundingBox();
    for (let index = 0; index < object.count; index += 1) {
      object.getMatrixAt(index, instance); world.multiplyMatrices(object.matrixWorld, instance);
      nearWindows.push(object.geometry.boundingBox.clone().applyMatrix4(world));
    }
  });
  const farWindows = record.proxyParts.filter((item) => item.palette === 'accessWindow');
  assert.equal(farWindows.length, nearWindows.length);
  for (const window of farWindows) {
    window.proxy.getMatrixAt(window.index, matrix); window.proxy.geometry.computeBoundingBox();
    const box = window.proxy.geometry.boundingBox.clone().applyMatrix4(matrix);
    assert.ok(nearWindows.some((candidate) => candidate.min.distanceTo(box.min) < 1e-4 && candidate.max.distanceTo(box.max) < 1e-4), 'far window differs from the detailed facade');
  }
  assert.equal(scene.getObjectByName('ACCESS inclusive navigation center'), undefined);
});
