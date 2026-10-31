import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { SWITCH_PAVILION, SWITCH_NAVIGATION_ROUTES, SWITCH_VOLUMES, createSwitchPavilion, createSwitchActivity, nearSwitchControl } from '../src/city/switch-rail-pavilion.js';
import { GRID_STATION } from '../src/city/grid-energy-station.js';
import { roadWidth } from '../src/city/districts.js';
import { PLAYER_RADIUS, isWalkable } from '../src/city/navigation.js';
import { PLAYER_HEAD_ABOVE_EYE } from '../src/city/flight-train-collision.js';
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
  camera.position.set(SWITCH_PAVILION.x - 3, 6, SWITCH_PAVILION.z - 18); camera.lookAt(SWITCH_PAVILION.x, 1, SWITCH_PAVILION.z);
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
const local = (x, z) => [SWITCH_PAVILION.x - x, SWITCH_PAVILION.z - z];
const fixed = (city, x, z) => city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));

test('the rail exhibit can be entered, paused, resumed and exited', () => {
  const { scene, city, camera, controls } = fixture();
  const place = cityPlaces(city).find(([name]) => name === '滨海·SWITCH 城市轨道体验馆入口');
  assert.ok(place); assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  const record = city.buildings.find((item) => item.type === 'switchPavilion');
  assert.deepEqual([record.x, record.z, record.rotation, record.scaleX, record.scaleY, record.scaleZ], [67.5, 832.5, Math.PI, 1, 1, 1]);
  walkTo(controls, ...local(0, 7.8)); walkTo(controls, ...local(0, 2.25));
  assert.ok(nearSwitchControl(controls.position));
  camera.position.copy(controls.position); city.update(0, 0.1, controls.position, camera.position, camera);
  const train = scene.getObjectByName('SWITCH miniature train'), red = scene.getObjectByName('SWITCH signal lamp 1'), green = scene.getObjectByName('SWITCH signal lamp 2');
  assert.ok(train && red && green);
  const before = train.position.x; city.update(0.1, 0.5, controls.position, camera.position, camera);
  assert.ok(train.position.x > before + 0.1, 'simulation did not advance');
  key('keydown', 'KeyE'); key('keyup', 'KeyE'); assert.match(controls.state.driveNotice, /暂停/);
  assert.equal(red.material.color.getHex(), 0xe35c53); assert.equal(green.material.color.getHex(), 0x245343);
  const wheel = train.getObjectByName('SWITCH train wheel'), pausedWheel = wheel.rotation.z;
  const paused = train.position.x; city.update(0.6, 1, controls.position, camera.position, camera);
  assert.equal(train.position.x, paused, 'paused train kept moving');
  assert.equal(wheel.rotation.z, pausedWheel, 'paused train wheels kept turning');
  key('keydown', 'KeyE'); key('keyup', 'KeyE'); assert.match(controls.state.driveNotice, /运行/);
  city.update(1.6, 0.5, controls.position, camera.position, camera);
  assert.ok(train.position.x > paused + 0.1, 'train did not resume');
  for (const point of [[4.2, 2.25], [4.2, -3.7], [-4.2, -3.7], [-4.2, 2.25], [0, 2.25], [0, 10.25]]) walkTo(controls, ...local(...point));
  assert.ok(Math.abs(controls.position.y - 1.7) < 0.02);
});

test('SWITCH and GRID connect both ways across the marked crossing', () => {
  const { scene, city, controls } = fixture(), router = createRoadRouter(city), marks = [], matrix = new THREE.Matrix4();
  scene.traverse((mesh) => {
    if (!mesh.isInstancedMesh || !mesh.userData.spatialChunk || mesh.geometry.type !== 'PlaneGeometry' || mesh.material.color.getHex() !== 0xd3ded9) return;
    for (let index = 0; index < mesh.count; index += 1) {
      mesh.getMatrixAt(index, matrix); const e = matrix.elements;
      marks.push({ x: e[12], z: e[14], width: Math.abs(e[0]), depth: Math.abs(e[10]) });
    }
  });
  assert.equal(roadWidth(90), 10);
  assert.ok(marks.some(({ x, z, width, depth }) => Math.abs(z - 818.5) < 0.01 && Math.abs(x - 90) < 5 && Math.abs(width - 0.8) < 0.01 && Math.abs(depth - 2.2) < 0.01), 'missing road marking');
  const inspect = (path) => {
    let crossed = false;
    for (let index = 1; index < path.length; index += 1) {
      const a = path[index - 1], b = path[index], steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
      for (let i = 0; i <= steps && steps; i += 1) {
        const x = THREE.MathUtils.lerp(a.x, b.x, i / steps), z = THREE.MathUtils.lerp(a.z, b.z, i / steps);
        assert.ok(isWalkable(x, z, fixed(city, x, z), city.limit), `static obstacle at ${x},${z}`);
        if (Math.abs(x - 90) <= roadWidth(90) / 2 + PLAYER_RADIUS) {
          crossed = true;
          assert.ok(Math.abs(z - 818.5) + PLAYER_RADIUS <= 1.1 + 1e-6, `player leaves the marked crossing at ${x},${z}`);
        }
      }
    }
    assert.ok(crossed, 'route did not cross x=90');
  };
  SWITCH_NAVIGATION_ROUTES.forEach(inspect);
  const station = { x: SWITCH_PAVILION.entranceX, z: SWITCH_PAVILION.entranceZ }, grid = { x: GRID_STATION.entranceX, z: GRID_STATION.entranceZ };
  for (const [start, end] of [[station, grid], [grid, station]]) {
    const route = router.route(start, end, 'walk'); assert.equal(route.ok, true, route.reason); inspect(route.path);
    assert.equal(controls.travelTo(start.x, start.z), true);
    for (const point of route.path) walkTo(controls, point.x, point.z);
  }
});

test('the simulated train stays supported on both rails throughout its travel', () => {
  const model = createSwitchPavilion(), activity = createSwitchActivity();
  activity.group.position.set(0, 0, 0); activity.group.rotation.set(0, 0, 0);
  model.group.updateMatrixWorld(true); activity.group.updateMatrixWorld(true);
  const bounds = (name) => {
    const obj = model.group.getObjectByName(`SWITCH ${name}`); assert.ok(obj, `missing ${name}`);
    return new THREE.Box3().setFromObject(obj);
  };
  const touch = (a, b) => assert.ok(bounds(a).expandByScalar(0.0001).intersectsBox(bounds(b)), `${a} does not touch ${b}`);
  touch('demonstration plinth', 'demonstration top');
  touch('signal pedestal', 'signal top'); touch('signal top', 'signal foot'); touch('signal foot', 'signal post'); touch('signal post', 'signal housing');
  touch('rail section pedestal', 'rail section top');
  const rails = [bounds('rail -1.93'), bounds('rail -1.47')], top = bounds('demonstration top'), sleepers = [], matrix = new THREE.Matrix4();
  model.group.traverse((object) => {
    if (!object.isInstancedMesh || object.material.color.getHex() !== 0x7e918f) return;
    object.geometry.computeBoundingBox();
    for (let index = 0; index < object.count; index += 1) {
      object.getMatrixAt(index, matrix); matrix.premultiply(object.matrixWorld);
      sleepers.push(object.geometry.boundingBox.clone().applyMatrix4(matrix));
    }
  });
  for (const rail of rails) assert.ok(sleepers.some((sleeper) => sleeper.clone().expandByScalar(0.0001).intersectsBox(top) && sleeper.clone().expandByScalar(0.0001).intersectsBox(rail)), 'rail lacks sleeper support');
  const train = activity.group.getObjectByName('SWITCH miniature train');
  const wheels = train.children.filter((child) => child.name === 'SWITCH train wheel'); assert.equal(wheels.length, 4);
  const body = train.getObjectByName('SWITCH train body'), roof = train.getObjectByName('SWITCH train roof');
  assert.ok(new THREE.Box3().setFromObject(body).expandByScalar(0.0001).intersectsBox(new THREE.Box3().setFromObject(roof)));
  let minX = Infinity, maxX = -Infinity;
  for (let frame = 0; frame <= 200; frame += 1) {
    activity.update(frame ? 0.1 : 0, true); activity.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(train); minX = Math.min(minX, box.min.x); maxX = Math.max(maxX, box.max.x);
    assert.ok(model.layerColliders.some((volume) => box.min.x >= volume.minX && box.max.x <= volume.maxX && box.min.z >= volume.minZ && box.max.z <= volume.maxZ && box.min.y >= volume.minY - 1e-5 && box.max.y <= volume.maxY), 'moving train lacks collision coverage');
    for (const wheel of wheels) {
      const wheelBox = new THREE.Box3().setFromObject(wheel, true);
      assert.ok(rails.some((rail) => wheelBox.min.x >= rail.min.x && wheelBox.max.x <= rail.max.x && Math.abs(wheelBox.min.y - rail.max.y) < 0.001 && wheelBox.max.z > rail.min.z && wheelBox.min.z < rail.max.z), `wheel leaves its rail at frame ${frame}`);
      wheel.geometry.computeBoundingBox();
      const radius = (wheel.geometry.boundingBox.max.y - wheel.geometry.boundingBox.min.y) * wheel.scale.y / 2;
      assert.ok(Math.abs(wheel.rotation.z * radius + train.position.x) < 1e-5, `wheel slips at frame ${frame}`);
    }
  }
  assert.ok(minX < -2.5 && maxX > 2.5, 'train did not traverse both ends of the rails');
});

test('the folded roof, glazing and canopy match flight and rain behavior', () => {
  const { city, camera, controls } = fixture(), site = SWITCH_PAVILION;
  assert.equal(controls.travelTo(site.entranceX, site.entranceZ), true);
  assert.equal(controls.toggleFlight(), true);
  function flyIn(localX) {
    const [x, z] = local(localX, 11); assert.equal(controls.travelTo(x, z, 2.5), true);
    controls.state.yaw = Math.PI; key('keydown', 'KeyW');
    for (let tick = 0; tick < 140; tick += 1) { controls.state.yaw = Math.PI; controls.update(0.02); }
    key('keyup', 'KeyW'); return controls.position.z;
  }
  assert.ok(flyIn(0) > site.z - 8, 'cannot fly through the open entrance');
  assert.ok(flyIn(5) < site.z - 9.1 - PLAYER_RADIUS + 0.03, 'flight crossed the glazing');
  const model = createSwitchPavilion(); model.group.position.set(site.x, 0, site.z); model.group.rotation.y = Math.PI; model.group.updateMatrixWorld(true);
  const roof = model.group.getObjectByName('SWITCH folded roof');
  for (const localX of [-6, -3, 0, 3, 6]) {
    const [x, z] = local(localX, 0), ray = new THREE.Raycaster(new THREE.Vector3(x, 16, z), new THREE.Vector3(0, -1, 0), 0, 20);
    const hit = ray.intersectObject(roof, true)[0]; assert.ok(hit, `no roof geometry at ${localX}`);
    assert.equal(controls.travelTo(x, z, 16), true);
    controls.state.flySpeed = 120; controls.setVertical(-1);
    for (let i = 0; i < 4; i += 1) controls.update(0.05);
    controls.setVertical(0);
    assert.ok(controls.position.y >= hit.point.y + 1.7 - 0.05 && controls.position.y < hit.point.y + 2.4, `flight crossed or stopped far above the roof at ${localX}: ${controls.position.y}`);
  }
  city.toggleWeather();
  for (const [px, y, pz, sheltered] of [[site.x, 1.7, site.z, true], [site.x, 1.7, site.z - 9.75, true], [site.x, 1.7, site.z - 12, false]]) {
    camera.position.set(px, y, pz); city.update(0.5, 0.5, controls.position, camera.position, camera, camera.position);
    assert.equal(city.underRainRoof, sheltered, `rain shelter at ${px},${y},${pz}`);
  }
});

test('the visible folded roof is covered by flight volumes and matches the far model', () => {
  const model = createSwitchPavilion(), roof = model.group.getObjectByName('SWITCH folded roof'); model.group.updateMatrixWorld(true);
  const position = roof.geometry.getAttribute('position'), point = new THREE.Vector3();
  for (let index = 0; index < position.count; index += 1) {
    point.fromBufferAttribute(position, index).applyMatrix4(roof.matrixWorld);
    assert.ok(model.layerColliders.some((box) => point.x >= box.minX - 1e-5 && point.x <= box.maxX + 1e-5 &&
      point.z >= box.minZ - 1e-5 && point.z <= box.maxZ + 1e-5 && point.y >= box.minY - 1e-5 && point.y <= box.maxY + 1e-5), `roof vertex lacks collision at ${point.toArray()}`);
  }
  const { scene, city, camera, controls } = fixture(), matrix = new THREE.Matrix4();
  const record = city.buildings.find((item) => item.type === 'switchPavilion'), part = record.proxyParts.find((item) => item.shape === 'switchRoof');
  assert.ok(part, 'missing far roof');
  controls.position.set(SWITCH_PAVILION.x, 1.7, SWITCH_PAVILION.entranceZ); camera.position.set(SWITCH_PAVILION.x, 6, SWITCH_PAVILION.entranceZ - 12);
  city.update(0, 0.1, controls.position, camera.position, camera); part.proxy.getMatrixAt(part.index, matrix); assert.equal(matrix.elements[13], -1000);
  controls.position.set(-300, 1.7, -300); camera.position.set(-300, 6, -310);
  city.update(0.1, 0.1, controls.position, camera.position, camera); part.proxy.getMatrixAt(part.index, matrix);
  part.proxy.geometry.computeBoundingBox();
  const farBox = part.proxy.geometry.boundingBox.clone().applyMatrix4(matrix);
  model.group.position.set(SWITCH_PAVILION.x, 0, SWITCH_PAVILION.z); model.group.rotation.y = Math.PI; model.group.updateMatrixWorld(true);
  const nearBox = new THREE.Box3().setFromObject(roof);
  assert.ok(farBox.min.distanceTo(nearBox.min) < 1e-4 && farBox.max.distanceTo(nearBox.max) < 1e-4, 'far roof differs from the detailed geometry');
  assert.equal(scene.getObjectByName('SWITCH rail operations pavilion'), undefined);
});


test('the SWITCH camera is blocked by glazing but sees through the open entrance', () => {
  const { camera, controls } = fixture(), site = SWITCH_PAVILION;
  assert.equal(controls.travelTo(site.entranceX, site.entranceZ), true);
  assert.equal(controls.toggleFlight(), true);
  controls.toggleView(); assert.equal(controls.state.view, 'third');
  function cameraAt(localX) {
    const [x, z] = local(localX, 10.5);
    assert.equal(controls.travelTo(x, z, 2.5), true);
    controls.state.yaw = 0; controls.state.pitch = 0; controls.update(0);
    return camera.position.clone();
  }
  const glass = cameraAt(5);
  assert.ok(glass.z < site.z - 9.1 - 0.1, `camera entered glazing: ${glass.toArray()}`);
  const door = cameraAt(0);
  assert.ok(door.z > site.z - 9.1 + 0.5, `camera cannot see through the door: ${door.toArray()}`);
});

test('roof beams stop ascending flight without blocking the gap between beams', () => {
  const { controls } = fixture(), model = createSwitchPavilion();
  model.group.position.set(SWITCH_PAVILION.x, 0, SWITCH_PAVILION.z); model.group.rotation.y = Math.PI; model.group.updateMatrixWorld(true);
  assert.equal(controls.toggleFlight(), true); controls.state.flySpeed = 120; controls.state.horizontalFlight = true;
  const [beamX, beamZ] = local(-1.7, 4.45), origin = new THREE.Vector3(beamX, 3.5, beamZ);
  const hit = new THREE.Raycaster(origin, new THREE.Vector3(0, 1, 0), 0, 10).intersectObject(model.group, true)[0];
  assert.ok(hit && hit.object.name === 'SWITCH architectural detail', 'missing visible roof beam');
  controls.position.copy(origin); controls.setVertical(1);
  for (let i = 0; i < 3; i += 1) controls.update(0.05);
  controls.setVertical(0);
  assert.ok(controls.position.y + PLAYER_HEAD_ABOVE_EYE <= hit.point.y + 0.001, `head entered roof beam at ${controls.position.y}`);

  for (const x of [-2.04, -1.7, -1.36]) for (const y of [4.16, 5.11, 6.059]) {
    const [wx, wz] = local(x, 1);
    assert.equal(new THREE.Raycaster(new THREE.Vector3(wx, y, wz), new THREE.Vector3(0, 0, -1), 0, 2.4).intersectObject(model.group, true).length, 0);
  }
  const [x, z] = local(-1.7, 1); controls.position.set(x, 5.86, z); controls.state.yaw = 0; controls.state.flySpeed = 16;
  key('keydown', 'KeyW'); for (let i = 0; i < 3; i += 1) controls.update(0.05); key('keyup', 'KeyW');
  assert.ok(SWITCH_PAVILION.z - controls.position.z > 3.35, `the space between roof beams was blocked at ${controls.position.toArray()}`);
});

test('signal foot and miniature train collisions follow the visible exhibits', () => {
  const { controls } = fixture(), model = createSwitchPavilion(), activity = createSwitchActivity();
  model.group.updateMatrixWorld(true); assert.equal(controls.toggleFlight(), true);
  model.group.position.set(SWITCH_PAVILION.x, 0, SWITCH_PAVILION.z); model.group.rotation.y = Math.PI; model.group.updateMatrixWorld(true);
  const [x, z] = local(-6, -3), origin = new THREE.Vector3(x, 1.12, z), direction = new THREE.Vector3(0, 0, 1);
  const hit = new THREE.Raycaster(origin, direction, 0, 4).intersectObject(model.group, true)[0];
  assert.equal(hit?.object.name, 'SWITCH signal foot');
  controls.position.set(x, 2.8, z); controls.state.yaw = Math.PI; controls.state.flySpeed = 20; controls.state.horizontalFlight = true;
  key('keydown', 'KeyW'); for (let i = 0; i < 3; i += 1) controls.update(0.05); key('keyup', 'KeyW');
  assert.ok(controls.position.z + PLAYER_RADIUS <= hit.point.z + 0.001, `flight entered the signal foot at ${controls.position.toArray()}`);

  activity.group.position.set(0, 0, 0); activity.group.rotation.set(0, 0, 0);
  const shapes = [...model.colliders, ...model.layerColliders], p = new THREE.Vector3();
  const covered = (point, box) => point.x >= box.minX - 1e-5 && point.x <= box.maxX + 1e-5 && point.z >= box.minZ - 1e-5 && point.z <= box.maxZ + 1e-5 &&
    point.y >= (box.minY ?? 0) - 1e-5 && point.y <= (box.maxY ?? box.flightMaxY) + 1e-5;
  function inspect() {
    activity.group.updateMatrixWorld(true);
    activity.group.traverse((object) => {
      if (!object.isMesh) return;
      const positions = object.geometry.getAttribute('position');
      for (let i = 0; i < positions.count; i += 1) {
        p.fromBufferAttribute(positions, i).applyMatrix4(object.matrixWorld);
        assert.ok(shapes.some((box) => covered(p, box)), `${object.name} left its collision volume at ${p.toArray()}`);
      }
    });
    return activity.group.getObjectByName('SWITCH miniature train').position.x;
  }
  activity.update(0, true); inspect();
  activity.update(Math.PI / 0.8, true); assert.ok(inspect() > 1.84);
  activity.update(Math.PI / 0.4, true); assert.ok(inspect() < -1.84);
  activity.interact(); const paused = inspect(); activity.update(10, true); assert.equal(inspect(), paused);
});

test('flight can cross clear air above the side of the display table', () => {
  const { controls } = fixture(), model = createSwitchPavilion();
  model.group.position.set(SWITCH_PAVILION.x, 0, SWITCH_PAVILION.z); model.group.rotation.y = Math.PI; model.group.updateMatrixWorld(true);
  for (const z of [-0.34, 0, 0.34]) for (const y of [1.3, 2.25, 3.199]) {
    const [x, worldZ] = local(-5, z);
    assert.equal(new THREE.Raycaster(new THREE.Vector3(x, y, worldZ), new THREE.Vector3(-1, 0, 0), 0, 10).intersectObject(model.group, true).length, 0);
  }
  assert.equal(controls.toggleFlight(), true); const [x, z] = local(-5, 0); controls.position.set(x, 3, z);
  controls.state.yaw = Math.PI / 2; controls.state.flySpeed = 100; controls.state.horizontalFlight = true;
  key('keydown', 'KeyW'); for (let i = 0; i < 2; i += 1) controls.update(0.05); key('keyup', 'KeyW');
  assert.ok(SWITCH_PAVILION.x - controls.position.x > 4.95, `clear air above the table was blocked at ${controls.position.toArray()}`);
});

test('actual roof beam samples are inside local flight and world camera volumes', () => {
  const model = createSwitchPavilion(), matrix = new THREE.Matrix4(), transform = new THREE.Matrix4(), quaternion = new THREE.Quaternion();
  const position = new THREE.Vector3(), scale = new THREE.Vector3(), point = new THREE.Vector3(), world = new THREE.Vector3();
  const contained = (p, box) => p.x >= box.minX - 1e-5 && p.x <= box.maxX + 1e-5 && p.y >= box.minY - 1e-5 && p.y <= box.maxY + 1e-5 &&
    p.z >= box.minZ - 1e-5 && p.z <= box.maxZ + 1e-5;
  model.group.updateMatrixWorld(true); let beams = 0;
  model.group.traverse((object) => {
    if (!object.isInstancedMesh) return;
    const vertices = object.geometry.getAttribute('position');
    for (let i = 0; i < object.count; i += 1) {
      object.getMatrixAt(i, matrix); matrix.decompose(position, quaternion, scale);
      if (Math.abs(quaternion.z) < 0.01 || position.y < 4) continue;
      beams += 1; transform.multiplyMatrices(object.matrixWorld, matrix);
      for (let j = 0; j < vertices.count; j += 1) {
        point.fromBufferAttribute(vertices, j).applyMatrix4(transform);
        world.set(SWITCH_PAVILION.x - point.x, point.y, SWITCH_PAVILION.z - point.z);
        assert.ok(model.layerColliders.some((box) => contained(point, box)), `roof beam is outside local collision at ${point.toArray()}`);
        assert.ok(SWITCH_VOLUMES.some((box) => contained(world, box)), `roof beam is outside world collision at ${world.toArray()}`);
      }
    }
  });
  assert.equal(beams, 20);
});

test('ceiling lights are suspended from the folded roof without closing the air between supports', () => {
  const model = createSwitchPavilion(), roof = model.group.getObjectByName('SWITCH folded roof');
  const matrix = new THREE.Matrix4(), position = new THREE.Vector3(), quaternion = new THREE.Quaternion(), scale = new THREE.Vector3();
  const point = new THREE.Vector3(), world = new THREE.Vector3();
  const contained = (p, box) => p.x >= box.minX - 1e-5 && p.x <= box.maxX + 1e-5 && p.y >= box.minY - 1e-5 && p.y <= box.maxY + 1e-5 &&
    p.z >= box.minZ - 1e-5 && p.z <= box.maxZ + 1e-5;
  model.group.updateMatrixWorld(true); let supports = 0;
  model.group.traverse((object) => {
    if (!object.isInstancedMesh) return;
    const vertices = object.geometry.getAttribute('position');
    for (let i = 0; i < object.count; i += 1) {
      object.getMatrixAt(i, matrix); matrix.decompose(position, quaternion, scale);
      if (Math.abs(scale.x - 0.04) > 1e-4 || Math.abs(scale.z - 0.04) > 1e-4 || position.y < 4.45) continue;
      supports += 1;
      assert.ok(position.y - scale.y / 2 <= 4.47 && position.y - scale.y / 2 > 4.4, 'support does not meet its light');
      const hit = new THREE.Raycaster(new THREE.Vector3(position.x, 4.48, position.z), new THREE.Vector3(0, 1, 0), 0, 10).intersectObject(roof, true)[0];
      assert.ok(hit && position.y + scale.y / 2 >= hit.point.y && position.y + scale.y / 2 <= hit.point.y + 0.04,
        `support does not meet the visible roof at ${position.toArray()}`);
      for (let j = 0; j < vertices.count; j += 1) {
        point.fromBufferAttribute(vertices, j).applyMatrix4(matrix);
        world.set(SWITCH_PAVILION.x - point.x, point.y, SWITCH_PAVILION.z - point.z);
        assert.ok(model.layerColliders.some((box) => contained(point, box)), 'support missing local collision');
        assert.ok(SWITCH_VOLUMES.some((box) => contained(world, box)), 'support missing world collision');
      }
    }
  });
  assert.equal(supports, 24);

  model.group.position.set(SWITCH_PAVILION.x, 0, SWITCH_PAVILION.z); model.group.rotation.y = Math.PI; model.group.updateMatrixWorld(true);
  for (const x of [-6.34, -6, -5.66]) for (const y of [4.5, 5.45, 6.399]) {
    const [worldX, worldZ] = local(x, -1);
    assert.equal(new THREE.Raycaster(new THREE.Vector3(worldX, y, worldZ), new THREE.Vector3(0, 0, -1), 0, 2).intersectObject(model.group, true).length, 0);
  }
  const { controls } = fixture(), [x, z] = local(-6, -1); assert.equal(controls.toggleFlight(), true);
  controls.position.set(x, 6.2, z); controls.state.yaw = 0; controls.state.flySpeed = 20; controls.state.horizontalFlight = true;
  key('keydown', 'KeyW'); for (let i = 0; i < 2; i += 1) controls.update(0.05); key('keyup', 'KeyW');
  assert.ok(SWITCH_PAVILION.z - controls.position.z > 0.95, `the space between supports was blocked at ${controls.position.toArray()}`);
});
