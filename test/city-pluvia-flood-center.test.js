import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PLUVIA_CENTER, PLUVIA_TANKS, PLUVIA_NAVIGATION_ROUTES, createPluviaCenter, createPluviaActivity, nearPluviaConsole } from '../src/city/pluvia-flood-center.js';
import { SWITCH_PAVILION } from '../src/city/switch-rail-pavilion.js';
import { ACCESS_CENTER } from '../src/city/access-center.js';
import { GRID_STATION } from '../src/city/grid-energy-station.js';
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
  camera.position.set(PLUVIA_CENTER.x - 3, 6, PLUVIA_CENTER.z + 18); camera.lookAt(PLUVIA_CENTER.x, 1, PLUVIA_CENTER.z);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start,
    hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  return { scene, city, camera, controls };
}
function key(type, code) {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function press(code) { key('keydown', code); key('keyup', code); }
function walkTo(controls, x, z) {
  key('keydown', 'KeyW');
  for (let tick = 0; tick < 1000 && Math.hypot(x - controls.position.x, z - controls.position.z) > 0.11; tick += 1) {
    controls.state.yaw = Math.atan2(controls.position.x - x, controls.position.z - z); controls.update(0.02);
  }
  key('keyup', 'KeyW');
  assert.ok(Math.hypot(x - controls.position.x, z - controls.position.z) <= 0.11, `walking to ${x},${z} blocked at ${controls.position.toArray()}`);
}
const local = (x, z) => [PLUVIA_CENTER.x - x, PLUVIA_CENTER.z - z];
const fixed = (city, x, z) => city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));

test('the entrance, water simulation and circulation work with real controls', () => {
  const { scene, city, camera, controls } = fixture();
  const place = cityPlaces(city).find(([name]) => name === '滨海·PLUVIA 城市防涝体验馆入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  const record = city.buildings.find((item) => item.type === 'pluviaCenter');
  assert.deepEqual([record.x, record.z, record.rotation, record.scaleX, record.scaleY, record.scaleZ], [67.5, 787.5, Math.PI, 1, 1, 1]);
  for (const point of [[0, -7.8], [0, -2.0]]) walkTo(controls, ...local(...point));
  assert.ok(nearPluviaConsole(controls.position)); assert.match(city.pluvia.hint(controls.position), /模拟水位/);
  city.update(0, 0.1, controls.position, camera.position, camera);
  const water = scene.getObjectByName('PLUVIA simulated water'), pump = scene.getObjectByName('PLUVIA pump housing');
  assert.ok(water && pump);
  const fixedPump = new THREE.Box3().setFromObject(pump, true), instances = [], matrix = new THREE.Matrix4(), world = new THREE.Matrix4();
  scene.updateMatrixWorld(true);
  scene.traverse((object) => {
    if (!object.isInstancedMesh) return;
    for (let index = 0; index < object.count; index += 1) {
      object.getMatrixAt(index, matrix); world.multiplyMatrices(object.matrixWorld, matrix);
      if (Math.abs(world.elements[12] - 73.15) < 2 && Math.abs(world.elements[14] - 783.2) < 2 && world.elements[13] < 3) {
        instances.push({ object, index, matrix: matrix.clone() });
      }
    }
  });
  assert.ok(instances.length, 'missing batched pump-area equipment');
  const obstacle = city.pluvia.waterObstacle;
  assert.ok(city.nearbyObstacles((obstacle.minX + obstacle.maxX) / 2, (obstacle.minZ + obstacle.maxZ) / 2).includes(obstacle));
  for (const [height, next] of [[0.10, /模拟水位：中/], [0.28, /模拟水位：高/], [0.46, /模拟水位：低/]]) {
    scene.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(water, true);
    assert.ok(Math.abs(box.min.y - 1.11) < 1e-6 && Math.abs(box.max.y - 1.11 - height) < 1e-6);
    assert.ok(Math.abs(obstacle.minY - box.min.y) < 1e-6 && Math.abs(obstacle.maxY - box.max.y) < 1e-6 &&
      Math.abs(obstacle.cameraMaxY - box.max.y) < 1e-6 && Math.abs(obstacle.flightMaxY - box.max.y) < 1e-6 && Math.abs(obstacle.walkMaxY - box.max.y) < 1e-6, 'water and collision disagree');
    press('KeyE'); assert.match(controls.state.driveNotice, next);
    scene.updateMatrixWorld(true); const switched = new THREE.Box3().setFromObject(water, true);
    assert.ok(Math.abs(obstacle.minY - switched.min.y) < 1e-6 && Math.abs(obstacle.maxY - switched.max.y) < 1e-6 &&
      Math.abs(obstacle.cameraMaxY - switched.max.y) < 1e-6 && Math.abs(obstacle.flightMaxY - switched.max.y) < 1e-6 && Math.abs(obstacle.walkMaxY - switched.max.y) < 1e-6,
    'water and its collision do not switch together');
    controls.update(0.02);
    assert.ok(new THREE.Box3().setFromObject(pump, true).equals(fixedPump), 'static pump moved during simulation');
    for (const item of instances) { item.object.getMatrixAt(item.index, matrix); assert.ok(matrix.equals(item.matrix), 'batched equipment moved during simulation'); }
    const inside = camera.position.x > obstacle.minX && camera.position.x < obstacle.maxX && camera.position.z > obstacle.minZ && camera.position.z < obstacle.maxZ && camera.position.y > obstacle.minY && camera.position.y < obstacle.maxY;
    assert.equal(inside, false, 'camera entered the changing water');
  }
  for (const point of [[4.2, -2], [4.2, 6.2], [0, 6.2], [4.2, 6.2], [4.2, -2], [0, -2], [0, -10.25]]) walkTo(controls, ...local(...point));
  assert.ok(Math.abs(controls.position.y - 1.7) < 0.02);
});

test('PLUVIA connects SWITCH, ACCESS and GRID both ways across the existing zebra crossings', () => {
  const { scene, city, controls } = fixture(), router = createRoadRouter(city), marks = [], matrix = new THREE.Matrix4();
  scene.traverse((mesh) => {
    if (!mesh.isInstancedMesh || !mesh.userData.spatialChunk || mesh.geometry.type !== 'PlaneGeometry' || mesh.material.color.getHex() !== 0xd3ded9) return;
    for (let index = 0; index < mesh.count; index += 1) {
      mesh.getMatrixAt(index, matrix); const e = matrix.elements;
      marks.push({ x: e[12], z: e[14], width: Math.abs(e[0]), depth: Math.abs(e[10]) });
    }
  });
  assert.equal(roadWidth(810), 16);
  assert.ok(marks.some(({ x, z, width, depth }) => Math.abs(x - 50.5) < 0.01 && Math.abs(z - 810) < 8 && Math.abs(width - 2.2) < 0.01 && Math.abs(depth - 0.8) < 0.01), 'missing road marking');
  const inspect = (path) => {
    let crossed = false;
    for (let index = 1; index < path.length; index += 1) {
      const a = path[index - 1], b = path[index], steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
      for (let i = 0; i <= steps && steps; i += 1) {
        const x = THREE.MathUtils.lerp(a.x, b.x, i / steps), z = THREE.MathUtils.lerp(a.z, b.z, i / steps);
        assert.ok(isWalkable(x, z, fixed(city, x, z), city.limit), `static obstacle at ${x},${z}`);
        if (Math.abs(z - 810) <= roadWidth(810) / 2 + PLAYER_RADIUS) {
          crossed = true;
          assert.ok(Math.abs(x - 50.5) + PLAYER_RADIUS <= 1.1 + 1e-6, `player leaves the marked crossing at ${x},${z}`);
        }
        for (const road of [45, 90]) if (Math.abs(x - road) <= roadWidth(road) / 2 + PLAYER_RADIUS) {
          assert.ok(Math.abs(z - 818.5) + PLAYER_RADIUS <= 1.1 + 1e-6, `player crosses x=${road} outside the zebra at ${x},${z}`);
        }
      }
    }
    assert.ok(crossed, 'route did not cross z=810');
  };
  PLUVIA_NAVIGATION_ROUTES.forEach(inspect);
  const pluvia = { x: PLUVIA_CENTER.entranceX, z: PLUVIA_CENTER.entranceZ };
  for (const target of [SWITCH_PAVILION, ACCESS_CENTER, GRID_STATION]) {
    const neighbor = { x: target.entranceX, z: target.entranceZ };
    for (const [start, end] of [[pluvia, neighbor], [neighbor, pluvia]]) {
      const route = router.route(start, end, 'walk'); assert.equal(route.ok, true, route.reason); inspect(route.path);
      assert.equal(controls.travelTo(start.x, start.z), true);
      for (const point of route.path) walkTo(controls, point.x, point.z);
    }
  }
});

test('tanks, canopy, flume and the complete pump pipe have physical supports', () => {
  const model = createPluviaCenter(), activity = createPluviaActivity();
  activity.group.position.set(0, 0, 0); activity.group.rotation.set(0, 0, 0); activity.update(0, true);
  model.group.updateMatrixWorld(true); activity.group.updateMatrixWorld(true);
  const bounds = (name) => {
    const object = model.group.getObjectByName(`PLUVIA ${name}`); assert.ok(object, `missing ${name}`);
    return new THREE.Box3().setFromObject(object, true);
  };
  const touch = (a, b) => assert.ok(bounds(a).expandByScalar(0.0001).intersectsBox(bounds(b)), `${a} does not touch ${b}`);
  for (const index of [0, 1]) {
    touch('roof slab', `tank ${index} base`); touch(`tank ${index} base`, `tank ${index} band`);
    touch(`tank ${index} band`, `tank ${index} upper`); touch(`tank ${index} upper`, `tank ${index} cap`);
    touch(`tank ${index} cap`, `tank ${index} mast`); touch(`tank ${index} mast`, `tank ${index} beacon`);
    touch(`tank ${index} band`, 'upper connecting pipe');
  }
  touch('entry canopy', 'canopy post -3.35'); touch('entry canopy', 'canopy post 3.35');
  touch('flume plinth', 'flume top'); touch('flume top', 'flume bed');
  for (const name of ['flume glass 0.2', 'flume glass 2.6', 'flume end -2.86', 'flume end 2.86', 'flood barrier', 'dry district']) touch('flume bed', name);
  touch('dry district', 'district road');
  for (const index of [0, 1, 2]) {
    touch('dry district', `district building ${index}`); touch(`district building ${index}`, `district roof ${index}`);
    touch(`district building ${index}`, `district window ${index}`);
  }
  touch('district roof 0', 'district solar panel'); touch('district roof 1', 'district tower setback'); touch('district roof 2', 'district pitched roof');
  touch('district road', 'district drain'); touch('district drain', 'drain grate');
  touch('district road', 'district car wheel'); touch('district car wheel', 'district car body'); touch('district car body', 'district car roof');
  touch('dry district', 'district streetlight post'); touch('district streetlight post', 'district streetlight lamp');
  for (const y of [1.22, 1.4, 1.58]) touch('flume glass 0.2', `water level mark ${y}`);
  touch('pump plinth', 'pump top'); touch('pump top', 'pump housing');
  for (const [a, b] of [['flume end -2.86', 'pump intake'], ['pump intake', 'pump elbow front'], ['pump elbow front', 'pump riser'],
    ['pump riser', 'pump elbow rear'], ['pump elbow rear', 'pump inlet'], ['pump inlet', 'pump housing'], ['pump housing', 'pump gauge foot'], ['pump gauge foot', 'pump gauge'], ['pump gauge', 'pump gauge face']]) touch(a, b);
  for (const z of [2, 3.7]) touch('pump riser', `pipe support ${z}`);
  const water = activity.group.getObjectByName('PLUVIA simulated water'), bed = bounds('flume bed');
  for (let state = 0; state < 3; state += 1) {
    activity.group.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(water, true);
    assert.ok(box.clone().expandByScalar(0.0001).intersectsBox(bed), 'water is detached from the flume bed');
    assert.ok(box.clone().expandByScalar(0.0001).intersectsBox(bounds('flood barrier')), 'water is detached from the barrier');
    activity.interact();
  }
  assert.equal(water.material.transparent, false, 'opaque water avoids transparent sorting');
  const glass = model.group.getObjectByName('PLUVIA flume glass 0.2');
  assert.equal(glass.material.transparent, true); assert.equal(glass.material.depthWrite, false);
  const lamps = []; model.group.traverse((object) => { if (object.isInstancedMesh && object.material.emissiveIntensity) lamps.push(object.material); });
  assert.ok(lamps.length); model.setNight(0); const day = lamps.map((material) => material.emissiveIntensity);
  model.setNight(1); assert.ok(lamps.some((material, index) => material.emissiveIntensity > day[index]));
});

test('static meshes and all water states are covered by their collision geometry', () => {
  const model = createPluviaCenter(), activity = createPluviaActivity();
  activity.group.position.set(0, 0, 0); activity.group.rotation.set(0, 0, 0);
  const volumes = [...model.colliders.map((box) => ({ ...box, minY: 0, maxY: box.flightMaxY })), ...model.layerColliders];
  const instance = new THREE.Matrix4(), transform = new THREE.Matrix4();
  const vertices = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], center = new THREE.Vector3();
  let samples = 0;
  function inspect(group, extra = []) {
    const contains = (point) => point.y <= 0.04 || [...volumes, ...extra].some((box) => point.x >= box.minX - 1e-5 && point.x <= box.maxX + 1e-5 &&
      point.y >= box.minY - 1e-5 && point.y <= box.maxY + 1e-5 && point.z >= box.minZ - 1e-5 && point.z <= box.maxZ + 1e-5);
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
  for (const height of [0.10, 0.28, 0.46]) {
    activity.update(0, true); const box = { minX: -2.82, maxX: -0.21, minZ: 0.24, maxZ: 2.56, minY: 1.11, maxY: 1.11 + height };
    inspect(activity.group, [box]); activity.interact();
  }
  assert.ok(samples > 1000);
});

test('flight follows each water height instead of a fixed maximum', () => {
  for (let state = 0; state < 3; state += 1) {
    const { city, controls } = fixture();
    assert.equal(controls.travelTo(PLUVIA_CENTER.entranceX, PLUVIA_CENTER.entranceZ), true);
    walkTo(controls, ...local(0, -2));
    for (let i = 0; i < state; i += 1) press('KeyE');
    const top = city.pluvia.waterObstacle.maxY;
    assert.equal(controls.toggleFlight(), true);
    const [x, z] = local(-1.515, 1.4); assert.equal(controls.travelTo(x, z, 3.7), true);
    assert.ok(Math.abs(controls.position.x - x) < 0.01 && Math.abs(controls.position.z - z) < 0.01);
    controls.state.flySpeed = 100; controls.setVertical(-1);
    for (let frame = 0; frame < 4; frame += 1) controls.update(0.05);
    controls.setVertical(0);
    assert.ok(controls.position.y >= top + 1.7 - 0.05 && controls.position.y < top + 1.7 + 0.12,
      `flight did not follow water height ${top}: ${controls.position.toArray()}`);
  }
});

test('flight and camera respect the facade, weather and open air between round towers', () => {
  const { city, camera, controls } = fixture(), site = PLUVIA_CENTER;
  assert.equal(controls.travelTo(site.entranceX, site.entranceZ), true);
  assert.equal(controls.toggleFlight(), true);
  function flyIn(localX) {
    const [x, z] = local(localX, -11); assert.equal(controls.travelTo(x, z, 2.5), true);
    controls.state.yaw = 0; key('keydown', 'KeyW');
    for (let tick = 0; tick < 140; tick += 1) { controls.state.yaw = 0; controls.update(0.02); }
    key('keyup', 'KeyW'); return controls.position.z;
  }
  assert.ok(flyIn(0) < site.z + 8, 'cannot fly through the open entrance');
  assert.ok(flyIn(5) > site.z + 9.05 + PLAYER_RADIUS - 0.03, 'flight crossed the glazing');
  const [x, z] = local(0, -4); assert.equal(controls.travelTo(x, z, 10), true);
  controls.state.flySpeed = 18; controls.state.yaw = 0; key('keydown', 'KeyW');
  for (let tick = 0; tick < 50; tick += 1) controls.update(0.02);
  key('keyup', 'KeyW');
  assert.ok(site.z - controls.position.z > 4, 'air between the towers was blocked');

  controls.toggleView(); assert.equal(controls.state.view, 'third');
  function cameraAt(localX) {
    const [cx, cz] = local(localX, -11); assert.equal(controls.travelTo(cx, cz, 2.5), true);
    controls.state.yaw = Math.PI; controls.state.pitch = 0; controls.update(0); return camera.position.clone();
  }
  assert.ok(cameraAt(5).z > site.z + 9.05 + 0.1, 'camera entered glazing');
  assert.ok(cameraAt(0).z < site.z + 9.05 - 0.5, 'camera cannot see through the door');
  city.toggleWeather();
  for (const [px, y, pz, sheltered] of [[site.x, 1.7, site.z, true], [site.x, 1.7, site.z + 9.75, true], [site.x, 1.7, site.z + 12, false]]) {
    camera.position.set(px, y, pz); city.update(0.5, 0.5, controls.position, camera.position, camera, camera.position);
    assert.equal(city.underRainRoof, sheltered, `rain shelter at ${px},${y},${pz}`);
  }
});

test('flight follows the round tower boundary and can pass through open corner air', () => {
  const { controls } = fixture(), model = createPluviaCenter().group;
  model.position.set(PLUVIA_CENTER.x, 0, PLUVIA_CENTER.z); model.rotation.y = Math.PI; model.updateMatrixWorld(true);
  assert.equal(controls.travelTo(PLUVIA_CENTER.entranceX, PLUVIA_CENTER.entranceZ), true);
  assert.equal(controls.toggleFlight(), true); controls.state.pitch = 0; controls.state.flySpeed = 40;
  for (const tank of PLUVIA_TANKS) for (const angle of Array.from({ length: 24 }, (_, index) => index * Math.PI / 12)) {
    const lx = tank.x + Math.sin(angle) * (tank.radius + 3), lz = tank.z + Math.cos(angle) * (tank.radius + 3);
    const [x, z] = local(lx, lz), start = new THREE.Vector3(x, 10, z), direction = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
    assert.equal(controls.travelTo(x, z, 10), true);
    assert.ok(controls.position.distanceTo(start) < 0.01, 'flight start was relocated');
    const hit = new THREE.Raycaster(start, direction, 0, 6).intersectObject(model, true)[0]; assert.ok(hit, 'no visible round tank');
    controls.state.yaw = Math.atan2(-direction.x, -direction.z); key('keydown', 'KeyW');
    let firstContact = null;
    for (let frame = 0; frame < 30; frame += 1) {
      const before = controls.position.clone(); controls.update(0.005);
      const lx = PLUVIA_CENTER.x - controls.position.x, lz = PLUVIA_CENTER.z - controls.position.z;
      assert.ok(Math.hypot(lx - tank.x, lz - tank.z) >= tank.radius + PLAYER_RADIUS - 0.04, 'flight entered the round tank');
      if (controls.position.clone().sub(before).dot(direction) < 0.199) {
        firstContact = -controls.position.clone().sub(hit.point).dot(direction);
        break;
      }
    }
    key('keyup', 'KeyW');
    assert.ok(firstContact !== null && firstContact >= PLAYER_RADIUS - 0.05 && firstContact < PLAYER_RADIUS + 0.15,
      `round tank at ${tank.x}, angle ${angle} was crossed or blocked early: ${firstContact}`);
  }
  const tank = PLUVIA_TANKS[0], [x, z] = local(tank.x + 2.2, tank.z + 1.8);
  assert.ok(Math.hypot(2.2, 1.8) > tank.radius + PLAYER_RADIUS + 0.1);
  controls.position.set(x, 10, z); controls.state.flySpeed = 12; controls.state.yaw = -Math.PI / 4;
  const start = controls.position.clone(); key('keydown', 'KeyW'); controls.update(0.05); key('keyup', 'KeyW');
  assert.ok(controls.position.distanceTo(start) > 0.55, 'open air near a round tank corner was blocked');
});

test('flight stops at the visible tank caps and roof beacons', () => {
  const { controls } = fixture(), model = createPluviaCenter().group;
  model.position.set(PLUVIA_CENTER.x, 0, PLUVIA_CENTER.z); model.rotation.y = Math.PI; model.updateMatrixWorld(true);
  assert.equal(controls.travelTo(PLUVIA_CENTER.entranceX, PLUVIA_CENTER.entranceZ), true);
  assert.equal(controls.toggleFlight(), true); controls.state.flySpeed = 120;
  for (const tank of PLUVIA_TANKS) for (const [lx, lz] of [[tank.x + tank.radius * 0.5, tank.z + 0.35], [tank.x, tank.z]]) {
    const [x, z] = local(lx, lz), start = new THREE.Vector3(x, tank.top + 5, z);
    const hit = new THREE.Raycaster(start, new THREE.Vector3(0, -1, 0), 0, 8).intersectObject(model, true)[0];
    assert.ok(hit, 'no visible tank roof equipment');
    assert.equal(controls.travelTo(x, z, start.y), true); controls.setVertical(-1);
    for (let frame = 0; frame < 4; frame += 1) controls.update(0.05);
    controls.setVertical(0);
    assert.ok(controls.position.y >= hit.point.y + 1.7 - 0.05 && controls.position.y < hit.point.y + 1.7 + 0.12,
      `roof equipment was crossed or blocked early at ${controls.position.toArray()}`);
  }
});

test('far tower bands match detailed geometry at both distances', () => {
  const model = createPluviaCenter(), { scene, city, camera, controls } = fixture(), matrix = new THREE.Matrix4();
  const record = city.buildings.find((item) => item.type === 'pluviaCenter');
  const parts = record.proxyParts.filter((item) => item.shape === 'pluviaCylinder' && item.palette === 'pluviaBand');
  assert.equal(parts.length, 2);
  controls.position.set(PLUVIA_CENTER.x, 1.7, PLUVIA_CENTER.entranceZ); camera.position.set(PLUVIA_CENTER.x, 6, PLUVIA_CENTER.entranceZ + 12);
  city.update(0, 0.1, controls.position, camera.position, camera); parts[0].proxy.getMatrixAt(parts[0].index, matrix); assert.equal(matrix.elements[13], -1000);
  controls.position.set(-300, 1.7, -300); camera.position.set(-300, 6, -310);
  city.update(0.1, 0.1, controls.position, camera.position, camera);
  model.group.position.set(PLUVIA_CENTER.x, 0, PLUVIA_CENTER.z); model.group.rotation.y = Math.PI; model.group.updateMatrixWorld(true);
  for (const [index, part] of parts.entries()) {
    part.proxy.getMatrixAt(part.index, matrix); part.proxy.geometry.computeBoundingBox();
    const farBox = part.proxy.geometry.boundingBox.clone().applyMatrix4(matrix);
    const nearBox = new THREE.Box3().setFromObject(model.group.getObjectByName(`PLUVIA tank ${index} band`));
    assert.ok(farBox.min.distanceTo(nearBox.min) < 1e-4 && farBox.max.distanceTo(nearBox.max) < 1e-4, 'far tower band differs from the detailed geometry');
  }
  assert.equal(scene.getObjectByName('PLUVIA flood resilience center'), undefined);
});
