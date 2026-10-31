import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createBuilding, createPrismOffice } from '../src/city/buildings.js';
import { PRISM_LAB, createPrismActivity } from '../src/city/prism-lab.js';
import { createControls } from '../src/city/controls.js';
import { cityPlaces } from '../src/city/city-places.js';
import { isWalkable } from '../src/city/navigation.js';
import { createRoadRouter, createNavigationTracker, roadGuidance, walkingNavigationAreas } from '../src/city/road-routing.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();
const noop = () => {};
const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (text) => ({ width: text.length * 9 }) }, {
  get: (target, key) => key in target ? target[key] : noop,
  set: (target, key, value) => (target[key] = value, true),
});
class Surface extends EventTarget {
  style = {};
  hidden = false;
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
  camera.position.set(4, 1.7, 35);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click')); controls.update(0);
  return { scene, city, camera, controls };
}
function key(type, code) {
  const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'code', { value: code }); window.dispatchEvent(event);
}
function walkUntil(controls, code, arrived) {
  key('keydown', code);
  for (let i = 0; i < 250 && !arrived(); i += 1) controls.update(0.05);
  key('keyup', code);
  assert.ok(arrived(), `walk was blocked at ${controls.position.toArray()}`);
}

test('the former office tower keeps its upper structure while the street entrance is actually open', () => {
  const model = createPrismOffice(), original = createBuilding('office');
  model.group.updateMatrixWorld(true); original.group.updateMatrixWorld(true);
  const oldFins = original.group.getObjectByName('vertical sun fins'), newFins = model.group.getObjectByName('vertical sun fins');
  assert.ok(oldFins && newFins && oldFins.count === newFins.count, 'the office tower fins disappeared');
  const oldMatrix = new THREE.Matrix4(), newMatrix = new THREE.Matrix4();
  for (let i = 0; i < oldFins.count; i += 1) {
    oldFins.getMatrixAt(i, oldMatrix); newFins.getMatrixAt(i, newMatrix);
    assert.deepEqual(newMatrix.elements, oldMatrix.elements, 'the office tower upper structure moved');
  }
  for (const x of [-1.2, 0, 1.2]) {
    const hit = new THREE.Raycaster(new THREE.Vector3(x, 1.7, 10.5), new THREE.Vector3(0, 0, -1)).intersectObject(model.group, true)[0];
    assert.ok(hit && hit.distance > 15, 'the entrance is visually blocked');
  }
  for (const [x, z] of [[0, 8], [0, 5], [0, 0], [0, -5]]) assert.equal(isWalkable(x, z, model.colliders, 100), true);
  for (const [x, z] of [[5, 7.8], [9.5, 0], [0, -6.95], [-3.8, -0.9], [5.8, -0.6], [6.4, 4.1]]) {
    assert.equal(isWalkable(x, z, model.colliders, 100), false, `visible wall or exhibit has no collision at ${x}, ${z}`);
  }
});

test('the actual city contains the preserved office tower and the player can enter and leave from the map', () => {
  const { city, controls } = fixture(), site = PRISM_LAB;
  const record = city.buildings.find((item) => item.type === 'prismLab');
  assert.ok(record, 'Prism is missing from the city');
  assert.deepEqual([record.x, record.z, record.scaleY], [site.x, site.z, site.scaleY]);
  const place = cityPlaces(city).find(([name]) => name === 'PRISM 城市科技中心·入口');
  assert.deepEqual(place.slice(1, 3), [site.x, site.z + 9.6]);
  assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  controls.state.yaw = 0;
  walkUntil(controls, 'KeyW', () => controls.position.z < site.z - 4.5);
  walkUntil(controls, 'KeyS', () => controls.position.z > site.z + 9.6);
  assert.equal(city.walkSurface(site.x, site.z, 0), 0);
  assert.equal(city.walkSurface(site.x, site.z, 8), null);
});

test('walking navigation from the adjacent intersection connects to the mapped entrance', () => {
  const { city } = fixture(), site = PRISM_LAB;
  const destination = { x: site.x, z: site.z + 9.6 };
  const tracker = createNavigationTracker(createRoadRouter(city), city.districtAt);
  tracker.setDestination(destination);
  const result = tracker.update(new THREE.Vector3(-135, 1.7, -135), 'walk').route;
  assert.equal(result.ok, true, result.reason);
  const last = result.path.at(-1);
  assert.ok(Math.hypot(last.x - destination.x, last.z - destination.z) < 0.01,
    `walking route ends away from the entrance at ${last.x}, ${last.z}`);
  for (let i = 1; i < result.path.length; i += 1) {
    const a = result.path[i - 1], b = result.path[i], steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25);
    for (let step = 0; step <= steps; step += 1) {
      const x = THREE.MathUtils.lerp(a.x, b.x, step / steps), z = THREE.MathUtils.lerp(a.z, b.z, step / steps);
      const fixed = city.nearbyObstacles(x, z).filter((box) => !['vehicle', 'player-vehicle', 'pedestrian'].includes(box.kind));
      assert.ok(isWalkable(x, z, fixed, city.limit), `walking route intersects an obstacle at ${x}, ${z}`);
    }
  }
  const barrier = { minX: site.x - 3, maxX: site.x + 3, minZ: site.z + 11.0, maxZ: site.z + 11.6, kind: 'building' };
  const obstructed = createRoadRouter({ ...city, obstacles: [...city.obstacles, barrier] }).route({ x: -135, z: -135 }, destination, 'walk');
  assert.ok(!obstructed.ok || Math.hypot(obstructed.path.at(-1).x - destination.x, obstructed.path.at(-1).z - destination.z) > 0.1,
    'walking route passes through a new static barrier to claim the entrance is reached');
});

test('a walker deviating from the Prism connector is guided back while driving keeps road behavior', () => {
  const { city } = fixture(), site = PRISM_LAB;
  const start = { x: site.x, z: site.z + 9.6 }, destination = { x: -22.5, z: -13.7 };
  const router = createRoadRouter(city), route = router.route(start, destination, 'walk');
  assert.equal(route.ok, true, route.reason);
  const displaced = { x: site.x + 2.5, y: 1.7, z: site.z + 12.5 };
  const context = { areas: walkingNavigationAreas(city.map), start: route.start, end: route.end };
  const walk = roadGuidance(displaced, route.path, { ...context, mode: 'walk' });
  assert.equal(walk.inWalkArea, true, 'the connector is missing from the walking guidance areas');
  assert.equal(walk.rejoining, true, 'a walker was not guided back to the connector');
  assert.deepEqual(walk.target, walk.road.point);
  const drivingRoute = router.route(start, destination, 'drive');
  assert.equal(drivingRoute.ok, true, drivingRoute.reason);
  const drive = roadGuidance(displaced, drivingRoute.path, { ...context, start: drivingRoute.start, end: drivingRoute.end, mode: 'drive' });
  assert.equal(drive.inWalkArea, false, 'driving used the walking-area threshold');
  assert.equal(drive.rejoining, false, 'driving treated a short deviation as off-road');
});

test('the lobby and entry canopy shelter rain while map travel avoids the real upper tower', () => {
  const { city, camera, controls } = fixture(), site = PRISM_LAB;
  city.toggleWeather();
  for (const [x, z, sheltered] of [[0, 0, true], [0, 8.35, true], [0, 11, false]]) {
    camera.position.set(site.x + x, 1.7, site.z + z);
    city.update(0.5, 0.5, controls.position, camera.position, camera);
    assert.equal(city.underRainRoof, sheltered, `wrong rain shelter at ${x}, ${z}`);
  }
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(site.x + 25, 8, site.z);
  assert.equal(controls.travelTo(site.x, site.z), true);
  const flightBoxes = city.nearbyLayerObstacles(controls.position.x, controls.position.z).filter((box) => box.kind === 'building' && box.minY < 8 && box.maxY > 8);
  assert.ok(isWalkable(controls.position.x, controls.position.z, flightBoxes, city.limit), 'flight map travel entered the tower');
  assert.equal(controls.toggleObservation(), true);
  camera.position.y = 15;
  assert.equal(controls.travelTo(site.x, site.z), true);
  const upper = city.nearbyLayerObstacles(camera.position.x, camera.position.z).filter((box) => box.kind === 'building' && box.minY < 15 && box.maxY > 15);
  assert.ok(isWalkable(camera.position.x, camera.position.z, upper, city.limit), 'observer map travel entered the tower');
});

test('the displayed tram moves only while the nearby building detail is present', () => {
  const activity = createPrismActivity(), tram = activity.group.getObjectByName('Prism miniature electric tram');
  assert.equal(activity.group.visible, false);
  activity.update(1, true);
  assert.equal(activity.group.visible, true);
  const x = tram.position.x;
  activity.update(1, true);
  assert.notEqual(tram.position.x, x, 'the miniature tram does not move');
  const beforeHide = tram.position.x;
  activity.update(1, false);
  assert.equal(activity.group.visible, false);
  assert.equal(tram.position.x, beforeHide, 'the hidden tram kept moving');
  activity.update(0, true);
  activity.group.updateMatrixWorld(true);
  const wheels = tram.children.filter((part) => part.name === 'Prism tram wheel');
  assert.equal(wheels.length, 4);
  for (const wheel of wheels) {
    const bounds = new THREE.Box3().setFromObject(wheel);
    assert.ok(Math.abs(bounds.min.y - 1.16 * PRISM_LAB.scaleY) < 0.001, 'the wheel is not resting on the rail');
    assert.ok([-0.82, -0.36].some((z) => Math.abs((bounds.min.z + bounds.max.z) / 2 - PRISM_LAB.z - z) < 0.02), 'the wheel is not aligned with a rail');
  }
  for (let i = 0; i < 40; i += 1) {
    activity.update(0.25, true);
    assert.ok(Math.abs(tram.position.x + 3.8) + 0.4 <= 2.1, 'the moving tram ran past the rail ends');
  }
});

test('the walkable consoles pause the miniature tram, switch its lights, and reset after leaving', () => {
  globalThis.window = new Surface(); window.innerHeight = 800;
  const { scene, city, camera, controls } = fixture(), site = PRISM_LAB;
  const place = cityPlaces(city).find(([name]) => name === 'PRISM 城市科技中心·入口');
  assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  controls.state.yaw = 0;
  walkUntil(controls, 'KeyW', () => controls.position.z < site.z + 1.95);
  walkUntil(controls, 'KeyD', () => controls.position.x > site.x + 4.35);
  const tram = scene.getObjectByName('Prism miniature electric tram');
  const lamps = scene.getObjectByName('Prism model illumination');
  assert.ok(tram && lamps && city.prism.hint(controls.position), 'the reachable model controls are missing');
  let time = 0;
  const step = (delta) => {
    controls.update(0);
    city.update(time, delta, controls.position, camera.position, camera);
    time += delta;
  };
  step(0.2);
  const movingStart = tram.position.x;
  step(0.5);
  assert.notEqual(tram.position.x, movingStart, 'the tram did not move before interaction');
  key('keydown', 'KeyE'); key('keyup', 'KeyE');
  const paused = tram.position.x;
  step(0.5);
  assert.equal(tram.position.x, paused, 'the tram did not pause');
  walkUntil(controls, 'KeyD', () => controls.position.x > site.x + 5.7);
  assert.equal(controls.toggleDrive(), true);
  assert.equal(lamps.visible, false, 'the model lights did not switch off');

  assert.equal(controls.travelTo(0, 35), true);
  step(0.2);
  assert.equal(city.prism.group.visible, false, 'the remote model stayed visible');
  assert.equal(controls.travelTo(...place.slice(1, 3)), true);
  step(0.2);
  assert.equal(city.prism.group.visible, true, 'the model did not return with the district');
  assert.equal(lamps.visible, false, 'leaving the district lost the light setting');
  assert.equal(tram.position.x, paused, 'leaving the district lost the paused tram');
  walkUntil(controls, 'KeyW', () => controls.position.z < site.z + 1.95);
  walkUntil(controls, 'KeyD', () => controls.position.x > site.x + 7.0);
  assert.equal(controls.toggleDrive(), true);
  assert.equal(lamps.visible, true, 'reset did not restore model lights');
  const reset = tram.position.x;
  step(0.5);
  assert.notEqual(tram.position.x, reset, 'reset did not restart the tram');

  walkUntil(controls, 'KeyA', () => controls.position.x < site.x + 4.6);
  controls.state.started = false;
  assert.equal(controls.toggleDrive(), false);
  controls.state.started = true;
  assert.equal(controls.toggleObservation(), true);
  assert.equal(controls.toggleDrive(), false);
  assert.equal(controls.toggleObservation(), true);
  assert.equal(controls.toggleFlight(), true);
  assert.equal(controls.toggleDrive(), false);
  const before = tram.position.x;
  step(0.5);
  assert.notEqual(tram.position.x, before, 'a paused, observing or flying control changed the model');
});

test('every upper-tower vertex is within its height-layered collision volume', () => {
  const model = createPrismOffice(); model.group.updateMatrixWorld(true);
  const instance = new THREE.Matrix4(), matrix = new THREE.Matrix4(), point = new THREE.Vector3();
  let checked = 0;
  for (const part of model.group.children.slice(1)) part.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const positions = mesh.geometry.getAttribute('position');
    for (let index = 0; index < (mesh.isInstancedMesh ? mesh.count : 1); index += 1) {
      if (mesh.isInstancedMesh) { mesh.getMatrixAt(index, instance); matrix.multiplyMatrices(mesh.matrixWorld, instance); }
      else matrix.copy(mesh.matrixWorld);
      for (let vertex = 0; vertex < positions.count; vertex += 1) {
        point.fromBufferAttribute(positions, vertex).applyMatrix4(matrix);
        if (point.y < 4.74) continue;
        checked += 1;
        assert.ok(model.layerColliders.some((box) => point.y >= box.minY - 0.02 && point.y <= box.maxY + 0.02 &&
          point.x >= box.minX - 0.02 && point.x <= box.maxX + 0.02 && point.z >= box.minZ - 0.02 && point.z <= box.maxZ + 0.02),
        `upper tower vertex has no collision at ${point.x}, ${point.y}, ${point.z}`);
      }
    }
  });
  assert.ok(checked > 100, 'the upper-tower geometry was not checked');
});

test('PRISM flight stops at actual facades, ceiling, miniature tower and console', () => {
  const { controls } = fixture(), model = createPrismOffice().group;
  model.position.set(PRISM_LAB.x, 0, PRISM_LAB.z); model.scale.y = PRISM_LAB.scaleY; model.updateMatrixWorld(true);
  model.traverse((object) => {
    if (object.isMesh) for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.side = THREE.DoubleSide;
  });
  assert.equal(controls.toggleFlight(), true);
  controls.state.horizontalFlight = true; controls.state.pitch = 0; controls.state.flySpeed = 120;
  const cases = [
    { name: 'front glazing', x: 5, y: 2.2, z: 14, direction: [0, 0, -1], yaw: 0, key: 'KeyW' },
    { name: 'side glazing', x: 14, y: 2.2, z: 0, direction: [-1, 0, 0], yaw: Math.PI / 2, key: 'KeyW' },
    { name: 'upper facade', x: 0, y: 20, z: 14, direction: [0, 0, -1], yaw: 0, key: 'KeyW' },
    { name: 'ceiling', x: 0, y: 2.2, z: 3, direction: [0, 1, 0], yaw: 0, key: 'Space' },
    { name: 'miniature tower', x: -2.37, y: 3.4, z: 2.5, rayY: 1.75, direction: [0, 0, -1], yaw: 0, key: 'KeyW' },
    { name: 'console screen', x: 5.8, y: 3.45, z: 2.5, rayY: 1.785, direction: [0, 0, -1], yaw: 0, key: 'KeyW' },
  ];
  for (const item of cases) {
    const start = new THREE.Vector3(PRISM_LAB.x + item.x, item.y, PRISM_LAB.z + item.z), direction = new THREE.Vector3(...item.direction);
    const ray = start.clone(); if (item.rayY) ray.y = item.rayY;
    const hit = new THREE.Raycaster(ray, direction, 0, 25).intersectObject(model, true)[0];
    assert.ok(hit, `${item.name} has no visible surface`);
    controls.clearInput(); controls.position.copy(start); controls.state.yaw = item.yaw;
    key('keydown', item.key); for (let i = 0; i < 2; i += 1) controls.update(0.05); key('keyup', item.key);
    const moved = controls.position.clone().sub(start).dot(direction), clearance = hit.distance - moved;
    const minimum = item.key === 'Space' ? 0.2 : 0.34;
    const tolerance = item.name === 'front glazing' ? 0.03 : 0.15;
    assert.ok(clearance >= minimum - 0.002 && clearance <= minimum + tolerance, `${item.name}: clearance ${clearance}`);
  }
});

test('PRISM upper facade blocks the third-person flight camera', () => {
  const { camera, controls } = fixture(); assert.equal(controls.toggleFlight(), true);
  controls.state.view = 'third'; controls.state.yaw = Math.PI; controls.state.pitch = 0; controls.state.followDistance = 6.5;
  controls.position.set(PRISM_LAB.x, 20, PRISM_LAB.z + 8); controls.update(0);
  assert.ok(camera.position.z > PRISM_LAB.z + 6.81, `camera entered the upper facade at ${camera.position.toArray()}`);
});

test('PRISM flight preserves the entrance and clear tower-side air', () => {
  const { controls } = fixture(); assert.equal(controls.toggleFlight(), true);
  controls.state.horizontalFlight = true; controls.state.pitch = 0; controls.state.flySpeed = 120; controls.state.yaw = 0;
  for (const [x, y, z, steps] of [[0, 1.7, 14, 2], [8.35, 20, 10.5, 3], [-8.35, 20, 10.5, 3]]) {
    const start = new THREE.Vector3(PRISM_LAB.x + x, y, PRISM_LAB.z + z);
    controls.clearInput(); controls.position.copy(start);
    key('keydown', 'KeyW'); for (let i = 0; i < steps; i += 1) controls.update(0.05); key('keyup', 'KeyW');
    assert.ok(Math.abs(controls.position.x - start.x) < 0.01 && start.z - controls.position.z >= steps * 6 - 0.01,
      `clear flight path was blocked at ${controls.position.toArray()}`);
  }
});

test('PRISM animated tram, lights and control screens remain within flight collisions', () => {
  const model = createPrismOffice(), activity = createPrismActivity(), root = activity.group;
  const boxes = [...model.colliders.map((box) => ({ ...box, minY: 0, maxY: box.flightMaxY })), ...model.layerColliders];
  const instance = new THREE.Matrix4(), matrix = new THREE.Matrix4(), point = new THREE.Vector3();
  let checked = 0;
  for (let sample = 0; sample < 16; sample += 1) {
    activity.update(sample ? 0.6545 : 0, true); root.updateMatrixWorld(true);
    root.traverse((mesh) => {
      if (!mesh.isMesh || !mesh.visible) return;
      const positions = mesh.geometry.getAttribute('position');
      for (let index = 0; index < (mesh.isInstancedMesh ? mesh.count : 1); index += 1) {
        if (mesh.isInstancedMesh) mesh.getMatrixAt(index, instance); else instance.identity();
        matrix.multiplyMatrices(mesh.matrixWorld, instance);
        for (let vertex = 0; vertex < positions.count; vertex += 1) {
          root.worldToLocal(point.fromBufferAttribute(positions, vertex).applyMatrix4(matrix)); checked += 1;
          assert.ok(boxes.some((box) => point.x >= box.minX - 1e-4 && point.x <= box.maxX + 1e-4 &&
            point.y >= box.minY - 1e-4 && point.y <= box.maxY + 1e-4 && point.z >= box.minZ - 1e-4 && point.z <= box.maxZ + 1e-4),
          `animated exhibit escaped collision at ${point.toArray()}`);
        }
      }
    });
  }
  assert.ok(checked > 10000);
});
