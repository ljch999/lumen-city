import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { preloadTestAvatar } from './character-fixture.js';
import { createControls } from '../src/city/controls.js';
import { createRailLandmark } from '../src/city/rail-landmark.js';
import { createRailService } from '../src/city/rail-service.js';
import { createBusService } from '../src/city/bus-service.js';
import { createTraffic } from '../src/city/traffic.js';
import { isWalkable } from '../src/city/navigation.js';

await preloadTestAvatar();

class Surface extends EventTarget {
  style = {};
  hidden = false;
  querySelector() { return { textContent: '' }; }
  setPointerCapture() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
}

function fixture({ scene = new THREE.Scene(), railService = { tryBoard: () => null }, busService = { tryBoard: () => null }, traffic = { vehicles: [] }, obstacles = [], nearby = () => obstacles, coarse = false } = {}) {
  globalThis.window = new Surface();
  window.innerHeight = 800;
  globalThis.document = { pointerLockElement: null };
  globalThis.matchMedia = () => ({ matches: coarse });
  const camera = new THREE.PerspectiveCamera(), canvas = new Surface(), start = new Surface();
  camera.position.set(4, 1.7, 35);
  const city = { hour: 12, limit: 1000, obstacles, pedestrianObstacles: [], traffic, railService,
    busService, lifts: [{ interact: () => null }], basketball: { interact: () => null, drop: () => {} }, lightArt: { interact: () => null }, arcade: { interact: () => null }, showroom: { interact: () => null }, library: { interact: () => null }, groundHeight: () => 0, nearbyObstacles: nearby,
    addDynamicObstacle(box) { obstacles.push(box); } };
  const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  controls.update(0.05);
  return { controls, camera, canvas, scene, city };
}
function key(type, code) {
  const event = new Event(type, { cancelable: true });
  Object.defineProperty(event, 'code', { value: code });
  window.dispatchEvent(event);
  return event;
}
function pointer(target, type, pointerId, clientX, clientY) {
  const event = new Event(type);
  Object.assign(event, { pointerId, pointerType: 'touch', clientX, clientY });
  target.dispatchEvent(event);
}

test('map travel keeps an independent observer outside solid volumes without moving the player', () => {
  const building = { minX: 90, maxX: 110, minZ: 90, maxZ: 110, kind: 'building', flightMaxY: 60 };
  const unknown = { minX: 190, maxX: 210, minZ: 90, maxZ: 110, kind: 'building' };
  const { controls, camera, city } = fixture({ obstacles: [building, unknown] });
  city.cameraSlabs = [{ minX: 290, maxX: 310, minZ: 90, maxZ: 110, minY: 10, maxY: 12 }];
  controls.state.yaw = 0.4; controls.state.pitch = -0.3; controls.update(0.05);
  const player = controls.position.clone();
  controls.toggleObservation();
  const yaw = controls.state.yaw, pitch = controls.state.pitch;
  camera.position.y = 30;
  assert.equal(controls.travelTo(100, 100), true);
  assert.equal(camera.position.y, 30);
  assert.ok(isWalkable(camera.position.x, camera.position.z, [building], city.limit), 'observer was placed inside the tower');
  assert.ok(Math.hypot(camera.position.x - 100, camera.position.z - 100) < 32, 'the observer moved too far from the selected tower');
  assert.equal(controls.travelTo(200, 100), true);
  assert.ok(isWalkable(camera.position.x, camera.position.z, [unknown], city.limit), 'unknown building height was treated as clear');
  camera.position.y = 100;
  assert.equal(controls.travelTo(100, 100), true);
  assert.deepEqual(camera.position.toArray(), [100, 100, 100], 'clear air above the building was shifted');
  camera.position.y = 11;
  assert.equal(controls.travelTo(300, 100), true);
  assert.ok(isWalkable(camera.position.x, camera.position.z, city.cameraSlabs, city.limit), 'observer was placed in a slab');
  camera.position.y = 5;
  assert.equal(controls.travelTo(300, 100), true);
  assert.deepEqual(camera.position.toArray(), [300, 5, 100], 'open space below a slab was blocked');
  city.obstacles.push({ minX: 300, maxX: 700, minZ: 300, maxZ: 700, kind: 'building' });
  const previous = camera.position.clone();
  assert.equal(controls.travelTo(500, 500), false);
  assert.ok(camera.position.distanceTo(previous) < 1e-8, 'failed relocation moved the observer');
  assert.match(controls.state.travelNotice, /镜头位置/);
  assert.ok(controls.position.distanceTo(player) < 1e-8, 'map travel moved the player');
  assert.deepEqual([controls.state.yaw, controls.state.pitch], [yaw, pitch]);
  assert.equal(controls.toggleObservation(), true);
  assert.ok(controls.position.distanceTo(player) < 1e-8, 'returning moved the player');
});

test('an occupied map target remains in view without a nearby foreground wall', () => {
  const tower = { minX: 90, maxX: 110, minZ: 90, maxZ: 110, kind: 'building', flightMaxY: 60 };
  const wall = { minX: 95, maxX: 105, minZ: 112, maxZ: 114, kind: 'building', flightMaxY: 60 };
  const { controls, camera, scene } = fixture({ obstacles: [tower, wall] });
  camera.fov = 65; camera.aspect = 1;
  const makeMesh = (box) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(box.maxX - box.minX, 60, box.maxZ - box.minZ), new THREE.MeshBasicMaterial());
    mesh.position.set((box.minX + box.maxX) / 2, 30, (box.minZ + box.maxZ) / 2);
    scene.add(mesh); return mesh;
  };
  const towerMesh = makeMesh(tower), wallMesh = makeMesh(wall);
  const player = controls.position.clone();
  controls.toggleObservation(); controls.state.yaw = 0; controls.state.pitch = 0; camera.position.y = 28;
  assert.equal(controls.travelTo(100, 100), true);
  assert.equal(camera.position.y, 28);
  assert.equal(controls.state.yaw, 0); assert.equal(controls.state.pitch, 0);
  assert.ok(controls.position.distanceTo(player) < 1e-8);
  const target = new THREE.Vector3(100, 28, 100), direction = target.clone().sub(camera.position).normalize();
  assert.ok(direction.dot(new THREE.Vector3(0, 0, -1)) >= Math.cos(THREE.MathUtils.degToRad(camera.fov / 2)), 'target left the camera view');
  scene.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(camera.position, direction, 0, 64);
  const hit = ray.intersectObjects([towerMesh, wallMesh])[0];
  assert.ok(hit && hit.object === towerMesh && hit.distance >= 10, 'another wall hid the selected tower or the camera remained too close');
  const centerRay = new THREE.Raycaster(camera.position, new THREE.Vector3(0, 0, -1), 0, 8);
  assert.equal(centerRay.intersectObjects([towerMesh, wallMesh]).length, 0, 'the original camera direction faces a nearby wall');
});

test('map framing falls back safely in a narrow street and at the world edge', () => {
  const { controls, camera, city } = fixture();
  controls.toggleObservation(); controls.state.yaw = 0; controls.state.pitch = 0; camera.position.y = 20;
  const lane = [
    { minX: -100, maxX: 100, minZ: -100, maxZ: -1.6, kind: 'building' },
    { minX: -100, maxX: 100, minZ: 1.6, maxZ: 100, kind: 'building' },
    { minX: -1, maxX: 1, minZ: -1.4, maxZ: 1.4, kind: 'building' },
  ];
  city.obstacles.push(...lane);
  assert.equal(controls.travelTo(0, 0), true);
  assert.ok(isWalkable(camera.position.x, camera.position.z, lane, city.limit), 'narrow street fallback entered a building');
  assert.ok(Math.hypot(camera.position.x, camera.position.z) < 5, 'narrow street fallback moved to a distant area');
  city.obstacles.splice(city.obstacles.indexOf(lane[0]), lane.length);
  const edge = { minX: 995, maxX: 1001, minZ: 90, maxZ: 110, kind: 'building' };
  city.obstacles.push(edge); controls.state.yaw = Math.PI / 2;
  assert.equal(controls.travelTo(998, 100), true);
  assert.ok(Math.abs(camera.position.x) <= city.limit && Math.abs(camera.position.z) <= city.limit);
  assert.ok(isWalkable(camera.position.x, camera.position.z, [edge], city.limit), 'boundary fallback entered the building');
  city.obstacles.splice(city.obstacles.indexOf(edge), 1);
  city.groundHeight = (x) => x > 300 ? null : 0;
  camera.position.y = 3;
  assert.equal(controls.travelTo(500, 500), true);
  assert.deepEqual(camera.position.toArray(), [500, 3, 500], 'an open sea target was shifted');
});

test('observation moves and relocates the camera while preserving and restoring the walking player', () => {
  const { controls, camera, scene, canvas } = fixture({ coarse: true });
  controls.state.yaw = 0.4; controls.state.pitch = -0.3; controls.update(0.05);
  const start = controls.position.clone(), beforeCamera = camera.position.clone();
  const original = { yaw: controls.state.yaw, pitch: controls.state.pitch, view: controls.state.view, distance: controls.state.followDistance, speed: controls.state.flySpeed };
  assert.equal(key('keydown', 'KeyO').defaultPrevented, true);
  assert.equal(controls.state.observing, true);
  assert.equal(controls.focusPosition, camera.position);
  key('keydown', 'KeyW'); key('keydown', 'KeyE'); key('keydown', 'KeyJ');
  for (let i = 0; i < 20; i += 1) controls.update(0.05);
  assert.ok(camera.position.distanceTo(beforeCamera) > 10, 'the free camera did not move');
  assert.ok(camera.position.y > beforeCamera.y + 8, 'E did not raise the free camera');
  assert.ok(controls.position.distanceTo(start) < 1e-8, 'observing moved the player');
  assert.equal(scene.getObjectByName('city explorer').visible, true, 'the waiting player disappeared');
  assert.equal(controls.toggleDrive(), false, 'the remote player entered a vehicle');
  assert.equal(controls.toggleFlight(), false, 'the remote player changed flight mode');
  const wheel = new Event('wheel', { cancelable: true });
  Object.assign(wheel, { deltaY: -500, deltaMode: 0, shiftKey: false });
  canvas.dispatchEvent(wheel);
  assert.ok(controls.state.observeSpeed > 18, 'wheel did not adjust camera speed');
  assert.equal(controls.state.flySpeed, original.speed, 'observer speed changed flight speed');
  pointer(canvas, 'pointerdown', 1, 0, 0); pointer(canvas, 'pointerdown', 2, 100, 0);
  const oldSpeed = controls.state.observeSpeed;
  pointer(window, 'pointermove', 2, 150, 0);
  assert.ok(controls.state.observeSpeed > oldSpeed, 'pinch did not adjust camera speed');
  pointer(window, 'pointerup', 1, 0, 0); pointer(window, 'pointerup', 2, 150, 0);
  assert.equal(controls.travelTo(400, -300), true);
  assert.deepEqual([camera.position.x, camera.position.z], [400, -300]);
  assert.ok(controls.position.distanceTo(start) < 1e-8, 'map moved the player while observing');
  const mapPosition = camera.position.clone();
  controls.clearInput(); controls.state.started = false; controls.update(0.2);
  assert.ok(camera.position.distanceTo(mapPosition) < 1e-8, 'camera moved while the map was open');
  controls.state.started = true;
  key('keydown', 'KeyO'); controls.update(0.05);
  assert.equal(controls.state.observing, false);
  assert.equal(controls.focusPosition, controls.position);
  assert.equal(controls.state.mode, 'walk');
  assert.deepEqual([controls.state.yaw, controls.state.pitch, controls.state.view, controls.state.followDistance], [original.yaw, original.pitch, original.view, original.distance]);
  assert.ok(controls.position.distanceTo(start) < 1e-8, 'returning moved the player');
  assert.ok(camera.position.distanceTo(controls.position) < 10, 'return did not restore the player camera');
  controls.update(0.5);
  assert.ok(controls.position.distanceTo(start) < 1e-8, 'held input leaked into the player after returning');
});

for (const mode of ['walk', 'fly', 'drive', 'bike']) test(`first-person ${mode} observation hides the nearby player until the camera moves away`, () => {
  const { controls, camera, scene } = fixture();
  if (mode === 'fly') {
    controls.toggleFlight();
    controls.position.y = 50;
  } else {
    if (mode === 'drive' || mode === 'bike') {
      const vehicle = mode === 'drive' ? controls.vehicle : controls.bicycle;
      controls.position.set(vehicle.group.position.x + 1.5, 1.7, vehicle.group.position.z);
      assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
      assert.equal(controls.state.mode, mode);
    }
    controls.toggleView();
  }
  controls.update(0);
  assert.ok(camera.position.distanceTo(controls.position) < 2.2);
  controls.toggleObservation();
  controls.update(0);
  const avatar = scene.getObjectByName('city explorer');
  assert.equal(avatar.visible, false, 'the observer looked through the inside of the player');
  key('keydown', 'KeyW');
  controls.update(1);
  key('keyup', 'KeyW');
  assert.ok(camera.position.distanceTo(controls.position) > 10);
  assert.equal(avatar.visible, true, 'the player stayed hidden after the observer moved away');
  controls.toggleObservation();
  controls.update(0);
  assert.equal(avatar.visible, false, 'first-person view showed the player after returning');
});

test('observing during flight preserves the existing overhead view and its previous pitch', () => {
  const { controls } = fixture();
  controls.toggleFlight();
  controls.state.pitch = 0.31;
  controls.toggleFlightOverview();
  controls.update(0.05);
  const player = controls.position.clone(), yaw = controls.state.yaw, overviewPitch = controls.state.pitch;
  key('keydown', 'KeyO');
  controls.toggleFlightOverview();
  controls.toggleHorizontalFlight();
  controls.adjustPerspective(2);
  key('keydown', 'KeyO');
  assert.equal(controls.state.mode, 'fly');
  assert.equal(controls.state.flightOverview, true);
  assert.equal(controls.state.horizontalFlight, true);
  assert.equal(controls.state.yaw, yaw);
  assert.equal(controls.state.pitch, overviewPitch);
  assert.ok(controls.position.distanceTo(player) < 1e-8);
  controls.toggleFlightOverview();
  assert.equal(controls.state.pitch, 0.31, 'the original flight pitch was lost');
  assert.equal(controls.state.horizontalFlight, false, 'the original flight direction was lost');
});

test('travelling to the observer finds safe walking ground and restores the player view mode', () => {
  const wall = { minX: 90, maxX: 110, minZ: 90, maxZ: 110, kind: 'building' };
  const { controls, camera, city } = fixture({ obstacles: [wall] });
  controls.state.yaw = 0.4; controls.state.pitch = -0.3;
  controls.update(0.05);
  const player = controls.position.clone();
  assert.equal(controls.toggleObservation(), true);
  const observedYaw = controls.state.yaw, observedPitch = controls.state.pitch;
  assert.equal(controls.travelTo(100, 100), true);
  controls.state.started = false;
  assert.equal(key('keydown', 'KeyG').defaultPrevented, false, 'the map did not suppress the shortcut');
  assert.ok(controls.position.distanceTo(player) < 1e-8);
  controls.state.started = true;
  assert.equal(key('keydown', 'KeyG').defaultPrevented, true);
  assert.equal(controls.state.observing, false);
  assert.equal(controls.state.mode, 'walk');
  assert.deepEqual([controls.state.yaw, controls.state.pitch, controls.state.view], [observedYaw, observedPitch, 'third']);
  assert.ok(Math.hypot(controls.position.x - 100, controls.position.z - 100) < 16);
  assert.equal(isWalkable(controls.position.x, controls.position.z, city.nearbyObstacles(controls.position.x, controls.position.z), city.limit), true, 'the player appeared inside the building');
  controls.update(0.05);
  assert.ok(camera.position.distanceTo(controls.position) < 10, 'the normal camera did not return to the player');
});

for (const mode of ['walk', 'fly']) test(`travelling to the observer keeps the viewing direction for ${mode} movement`, () => {
  const { controls } = fixture();
  controls.state.yaw = 0.2;
  controls.state.pitch = -0.3;
  if (mode === 'fly') {
    controls.toggleFlight();
    controls.position.y = 50;
  }
  controls.update(0.05);
  const view = controls.state.view, pitch = controls.state.pitch, distance = controls.state.followDistance;
  assert.equal(controls.toggleObservation(), true);
  key('keydown', 'KeyJ'); key('keydown', 'KeyK');
  controls.update(0.5);
  key('keyup', 'KeyJ'); key('keyup', 'KeyK');
  const observedYaw = controls.state.yaw, observedPitch = controls.state.pitch;
  assert.ok(Math.abs(observedYaw - 0.2) > 0.5, 'the observer did not turn away from the original direction');
  assert.ok(Math.abs(observedPitch - pitch) > 0.5, 'the observer did not change its pitch');
  assert.equal(controls.travelTo(100, 100), true);
  key('keydown', 'KeyG');
  assert.equal(controls.state.observing, false);
  assert.ok(Math.abs(controls.state.yaw - observedYaw) < 1e-8, 'moving to the observer restored the old heading');
  assert.ok(Math.abs(controls.state.pitch - observedPitch) < 1e-8, 'moving to the observer restored the old pitch');
  assert.deepEqual([controls.state.mode, controls.state.view, controls.state.followDistance], [mode, view, distance]);
  controls.update(0.05);
  const before = controls.position.clone();
  key('keydown', 'KeyW');
  controls.update(0.5);
  key('keyup', 'KeyW');
  const movement = controls.position.clone().sub(before);
  const observedForward = new THREE.Vector3(-Math.sin(observedYaw), 0, -Math.cos(observedYaw));
  if (mode === 'fly') {
    observedForward.multiplyScalar(Math.cos(observedPitch));
    observedForward.y = Math.sin(observedPitch);
  } else movement.y = 0;
  movement.normalize();
  assert.ok(movement.dot(observedForward) > 0.99, 'forward movement changed direction after relocation');
});

test('observer travel preserves or exits flight overview according to the observed pitch', () => {
  for (const tilted of [false, true]) {
    const { controls } = fixture();
    controls.toggleFlight();
    controls.position.set(0, 50, 0);
    controls.state.pitch = 0.31;
    controls.toggleFlightOverview();
    controls.update(0);
    controls.toggleObservation();
    if (tilted) {
      key('keydown', 'KeyI'); controls.update(0.5); key('keyup', 'KeyI');
    }
    const observedPitch = controls.state.pitch;
    assert.equal(controls.travelToObservation(), true);
    assert.ok(Math.abs(controls.state.pitch - observedPitch) < 1e-8, 'observer pitch changed after relocation');
    assert.equal(controls.state.flightOverview, !tilted);
    assert.equal(controls.state.horizontalFlight, true);
    controls.toggleFlightOverview();
    if (tilted) controls.toggleFlightOverview();
    assert.ok(Math.abs(controls.state.pitch - (tilted ? observedPitch : 0.31)) < 1e-8);
    assert.equal(controls.state.horizontalFlight, tilted);
  }
});

test('moving the flyer to an observer in overview keeps horizontal movement and the previous view', () => {
  for (const horizontalBeforeOverview of [false, true]) {
    const { controls } = fixture();
    controls.toggleFlight();
    controls.position.set(0, 100, 0);
    controls.state.pitch = 0.24;
    controls.update(0.05);
    controls.toggleObservation();
    if (!horizontalBeforeOverview) controls.toggleHorizontalFlight();
    const priorPitch = controls.state.pitch;
    controls.toggleFlightOverview();
    assert.equal(controls.state.flightOverview, true);
    assert.equal(controls.travelToObservation(), true);
    assert.equal(controls.state.flightOverview, true, 'the overhead camera silently left overview');
    assert.equal(controls.state.horizontalFlight, true, 'the overhead camera stopped moving horizontally');
    const before = controls.position.clone();
    key('keydown', 'KeyW'); controls.update(0.5); key('keyup', 'KeyW');
    assert.ok(Math.abs(controls.position.y - before.y) < 1e-8, 'forward movement dove toward the ground');
    assert.ok(Math.hypot(controls.position.x - before.x, controls.position.z - before.z) > 5, 'forward movement did not cross the city');
    controls.toggleFlightOverview();
    assert.ok(Math.abs(controls.state.pitch - priorPitch) < 1e-8, 'leaving overview lost the observer’s previous pitch');
    assert.equal(controls.state.horizontalFlight, horizontalBeforeOverview, 'leaving overview lost the observer’s previous movement mode');
  }
});

test('travelling to the observer retains an explicitly selected flight movement mode', () => {
  for (const [originalHorizontal, toggles, expectedHorizontal] of [[true, 1, false], [false, 2, true]]) {
    const { controls } = fixture();
    controls.toggleFlight();
    controls.position.set(0, 100, 0);
    controls.state.pitch = -0.65;
    if (originalHorizontal) controls.toggleHorizontalFlight();
    controls.update(0);
    controls.toggleObservation();
    for (let i = 0; i < toggles; i += 1) controls.toggleHorizontalFlight();
    assert.equal(controls.state.horizontalFlight, expectedHorizontal);
    assert.equal(controls.travelToObservation(), true);
    assert.equal(controls.state.horizontalFlight, expectedHorizontal, 'the flight mode selected in observation was discarded');
    const before = controls.position.clone();
    key('keydown', 'KeyW'); controls.update(0.5); key('keyup', 'KeyW');
    if (expectedHorizontal) assert.ok(Math.abs(controls.position.y - before.y) < 1e-8, 'horizontal movement unexpectedly descended');
    else assert.ok(controls.position.y < before.y - 2, 'view-directed movement unexpectedly stayed level');
  }
});

test('leaving observer overview by tilting retains horizontal flight after travelling', () => {
  const { controls } = fixture();
  controls.toggleFlight();
  controls.position.set(0, 100, 0);
  controls.update(0);
  controls.toggleObservation();
  controls.toggleFlightOverview();
  key('keydown', 'KeyI'); controls.update(0.5); key('keyup', 'KeyI');
  assert.equal(controls.state.flightOverview, false);
  assert.equal(controls.state.horizontalFlight, true);
  assert.equal(controls.travelToObservation(), true);
  assert.equal(controls.state.flightOverview, false);
  const before = controls.position.clone();
  key('keydown', 'KeyW'); controls.update(0.5); key('keyup', 'KeyW');
  assert.ok(Math.abs(controls.position.y - before.y) < 1e-8, 'the flyer descended after leaving observer overview');
  assert.ok(Math.hypot(controls.position.x - before.x, controls.position.z - before.z) > 5);
});

test('observer travel avoids water and keeps the observer when no safe ground exists nearby', () => {
  const { controls, camera, city } = fixture();
  city.groundHeight = (x, z) => Math.hypot(x - 200, z - 200) < 10 ? null : 0;
  assert.equal(controls.toggleObservation(), true);
  assert.equal(controls.travelTo(200, 200), true);
  assert.equal(controls.travelToObservation(), true);
  for (const [dx, dz] of [[0, 0], [-0.38, 0], [0.38, 0], [0, -0.38], [0, 0.38]]) {
    assert.notEqual(city.groundHeight(controls.position.x + dx, controls.position.z + dz), null, 'the player appeared over water');
  }
  assert.ok(Math.hypot(controls.position.x - 200, controls.position.z - 200) <= 64);
  const player = controls.position.clone();
  assert.equal(controls.toggleObservation(), true);
  city.groundHeight = (x, z) => Math.hypot(x - player.x, z - player.z) < 2 ? 0 : null;
  assert.equal(controls.travelTo(400, 400), true);
  const observer = camera.position.clone();
  key('keydown', 'KeyJ'); controls.update(0.2); key('keyup', 'KeyJ');
  const observerYaw = controls.state.yaw;
  assert.equal(controls.travelToObservation(), false);
  assert.equal(controls.state.observing, true);
  assert.equal(controls.state.yaw, observerYaw, 'a failed relocation changed the observation heading');
  assert.match(controls.state.driveNotice, /安全的步行位置/);
  assert.ok(controls.position.distanceTo(player) < 1e-8);
  assert.ok(camera.position.distanceTo(observer) < 1e-8);
});

test('observer travel uses the camera height and avoids solid building volumes', () => {
  const { controls, camera, city } = fixture();
  city.flightTravelExclusions = [{ minX: 90, maxX: 110, minZ: 90, maxZ: 110, minY: 4, maxY: 63 }];
  controls.toggleFlight();
  controls.position.set(50, 20, 50);
  controls.state.pitch = 0.31;
  controls.toggleFlightOverview();
  controls.update(0.05);
  assert.equal(controls.toggleObservation(), true);
  assert.equal(controls.travelTo(100, 100), true);
  camera.position.y = 55;
  assert.equal(controls.travelToObservation(), true);
  const { x, y, z } = controls.position;
  assert.equal(y, 55);
  assert.ok(x < 90 || x > 110 || z < 90 || z > 110, 'the flying player appeared in a building');
  assert.equal(controls.state.mode, 'fly');
  assert.equal(controls.state.flightOverview, true);
  controls.toggleFlightOverview();
  assert.equal(controls.state.pitch, 0.31, 'the original flight view was lost');
  controls.update(0.05);
  assert.equal(controls.toggleObservation(), true);
  assert.equal(controls.travelTo(100, 100), true);
  camera.position.y = 300;
  assert.equal(controls.travelToObservation(), true);
  assert.deepEqual(controls.position.toArray(), [100, 300, 100], 'high observation did not move the player to the camera');
});

test('observer flight clamps its height before checking solid volumes', () => {
  const { controls, camera, city } = fixture();
  city.flightTravelExclusions = [{ minX: 90, maxX: 110, minZ: 90, maxZ: 110, minY: 100, maxY: 900 }];
  controls.toggleFlight();
  controls.position.set(50, 20, 50);
  controls.update(0.05);
  controls.toggleObservation();
  controls.travelTo(100, 100);
  camera.position.y = 1000;
  assert.equal(controls.travelToObservation(), true);
  assert.equal(controls.position.y, 850, 'the player exceeded the flight ceiling');
  assert.ok(controls.position.x < 90 || controls.position.x > 110 || controls.position.z < 90 || controls.position.z > 110,
    'height clamping placed the player inside a building');
});

test('observer flight avoids trains and remains above the ground at the destination', () => {
  const train = { minX: 90, maxX: 110, minZ: 90, maxZ: 110, minY: 0, maxY: 5, kind: 'vehicle', role: 'train' };
  const { controls, camera, city } = fixture({ obstacles: [train] });
  controls.toggleFlight();
  controls.position.set(50, 300, 50);
  controls.update(0.05);
  controls.toggleObservation();
  controls.travelTo(100, 100);
  camera.position.y = 3;
  assert.equal(controls.travelToObservation(), true);
  assert.equal(controls.position.y, 3);
  assert.equal(isWalkable(controls.position.x, controls.position.z, [train], city.limit), true, 'the player appeared inside a train');
  controls.toggleObservation();
  city.groundHeight = (x, z) => Math.hypot(x - 200, z - 200) < 15 ? 20 : 0;
  controls.travelTo(200, 200);
  camera.position.y = 20.3;
  assert.equal(controls.travelToObservation(), true);
  assert.ok(controls.position.y - 1.7 >= city.groundHeight(controls.position.x, controls.position.z), 'the player appeared below the ground');
  controls.toggleObservation();
  city.groundHeight = () => null;
  controls.travelTo(300, 300);
  camera.position.y = 0.3;
  assert.equal(controls.travelToObservation(), true);
  assert.ok(controls.position.y - 1.7 >= 0.1 - 1e-8, 'the player appeared below the water surface');
});

test('a blocked observer flight keeps the player and camera in place', () => {
  const { controls, camera, city } = fixture();
  controls.toggleFlight();
  controls.position.set(-300, 20, -300);
  controls.update(0.05);
  controls.toggleObservation();
  controls.travelTo(100, 100);
  camera.position.y = 50;
  city.flightTravelExclusions = [{ minX: 0, maxX: 200, minZ: 0, maxZ: 200, minY: 0, maxY: 900 }];
  const player = controls.position.clone(), observer = camera.position.clone();
  assert.equal(controls.travelToObservation(), false);
  assert.equal(controls.state.observing, true);
  assert.equal(controls.state.mode, 'fly');
  assert.ok(controls.position.distanceTo(player) < 1e-8);
  assert.ok(camera.position.distanceTo(observer) < 1e-8);
  assert.match(controls.state.driveNotice, /安全的飞行位置/);
});

test('observer travel keeps a rider on a bicycle until they return and dismount', () => {
  const { controls, camera } = fixture();
  controls.position.set(controls.bicycle.group.position.x + 1.5, 1.7, controls.bicycle.group.position.z);
  assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
  assert.equal(controls.state.mode, 'bike');
  assert.equal(controls.toggleObservation(), true);
  controls.travelTo(200, 200);
  const player = controls.position.clone(), observer = camera.position.clone();
  assert.equal(controls.travelToObservation(), false);
  assert.equal(controls.state.mode, 'bike');
  assert.equal(controls.state.observing, true);
  assert.match(controls.state.driveNotice, /返回角色并下车/);
  assert.ok(controls.position.distanceTo(player) < 1e-8);
  assert.ok(camera.position.distanceTo(observer) < 1e-8);
  assert.equal(controls.toggleObservation(), true);
  assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
  assert.equal(controls.state.mode, 'walk');
});

test('flight map travel avoids an upper building volume but allows its lobby and rooftop', () => {
  const { controls, city } = fixture();
  city.flightTravelExclusions = [{ minX: 90, maxX: 110, minZ: 90, maxZ: 110, minY: 4.39, maxY: 63.15 }];
  controls.toggleFlight();
  for (const height of [4.3, 10]) {
    controls.position.set(50, height, 50);
    assert.equal(controls.travelTo(100, 100), true);
    const { x, z } = controls.position;
    assert.ok(x < 90 || x > 110 || z < 90 || z > 110, `map placed the player inside the upper floors at height ${height}`);
  }
  for (const height of [2, 70]) {
    controls.position.set(50, height, 50);
    assert.equal(controls.travelTo(100, 100), true);
    assert.deepEqual([controls.position.x, controls.position.z], [100, 100], `map displaced a safe position at height ${height}`);
  }
});

test('a moving car cannot enter observation; a stopped car stays put and can be driven after returning', () => {
  const { controls, camera } = fixture();
  controls.position.set(controls.vehicle.group.position.x + 1.5, 1.7, controls.vehicle.group.position.z);
  assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
  key('keydown', 'KeyW');
  for (let i = 0; i < 20; i += 1) controls.update(0.05);
  key('keyup', 'KeyW');
  assert.ok(controls.vehicle.speed > 0.05);
  assert.equal(controls.toggleObservation(), false);
  assert.match(controls.state.driveNotice, /停稳/);
  for (let i = 0; i < 100; i += 1) controls.update(0.05);
  assert.ok(Math.abs(controls.vehicle.speed) < 0.05);
  const player = controls.position.clone(), vehicle = controls.vehicle.group.position.clone();
  assert.equal(controls.toggleObservation(), true);
  const oldCamera = camera.position.clone();
  key('keydown', 'KeyW');
  for (let i = 0; i < 20; i += 1) controls.update(0.05);
  assert.ok(camera.position.distanceTo(oldCamera) > 10);
  assert.ok(controls.position.distanceTo(player) < 1e-8);
  assert.ok(controls.vehicle.group.position.distanceTo(vehicle) < 1e-8);
  assert.equal(controls.travelToObservation(), false);
  assert.equal(controls.state.observing, true);
  assert.match(controls.state.driveNotice, /返回角色并下车/);
  assert.ok(controls.position.distanceTo(player) < 1e-8);
  assert.equal(controls.toggleDrive(), false);
  assert.equal(controls.toggleObservation(), true);
  assert.equal(controls.state.mode, 'drive');
  controls.update(0.05);
  assert.ok(controls.vehicle.group.position.distanceTo(vehicle) < 1e-8);
  key('keydown', 'KeyW');
  for (let i = 0; i < 20; i += 1) controls.update(0.05);
  assert.ok(controls.vehicle.group.position.distanceTo(vehicle) > 0.5, 'the car did not resume after returning');
});

test('a train passenger follows the moving train while the observation camera stays independent', () => {
  const scene = new THREE.Scene(), vehicles = [], model = createRailLandmark().train;
  const train = createRailService(scene, model, { stationX: -360, stationZ: -585, fixedAt: () => [], vehicles, pedestrians: [], registerObstacle(box) { vehicles.push(box); } });
  const { controls, camera } = fixture({ scene, railService: train, obstacles: vehicles });
  controls.position.set(-366.9, 1.7, -616.8);
  train.update(1, controls.position);
  assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
  assert.equal(controls.state.mode, 'train');
  assert.equal(controls.toggleObservation(), true);
  assert.equal(controls.toggleDrive(), false);
  assert.equal(controls.toggleObservation(), true);
  assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
  assert.equal(controls.state.mode, 'walk');
  assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
  assert.equal(controls.state.mode, 'train');
  const wall = { minX: controls.position.x - 5, maxX: controls.position.x + 5, minZ: controls.position.z + 3, maxZ: controls.position.z + 4, kind: 'building' };
  vehicles.push(wall);
  controls.toggleView();
  controls.state.yaw = 0;
  controls.state.pitch = 0;
  controls.update(0.05);
  assert.ok(camera.position.z < wall.minZ - 0.33, 'the train passenger camera passed through a wall');
  assert.ok(camera.position.distanceTo(controls.position) > 1, 'the train blocked its own passenger camera');
  vehicles.splice(vehicles.indexOf(wall), 1);
  controls.toggleView();
  controls.update(0.05);
  assert.equal(controls.toggleObservation(), true);
  const observer = camera.position.clone(), passenger = controls.position.clone();
  for (let i = 0; i < 400; i += 1) {
    controls.update(0.05);
    train.update(0.05, controls.position, camera.position);
    controls.syncPassengerCamera(0.05);
  }
  assert.ok(controls.position.x > passenger.x + 20, 'passenger stopped following the train');
  assert.ok(camera.position.distanceTo(observer) < 1e-8, 'camera followed the train while observing');
  const onTrain = controls.position.clone();
  assert.equal(controls.travelToObservation(), false);
  assert.equal(controls.state.observing, true);
  assert.match(controls.state.driveNotice, /返回角色并下车/);
  assert.ok(controls.position.distanceTo(onTrain) < 1e-8);
  assert.ok(camera.position.distanceTo(observer) < 1e-8);
  assert.equal(controls.toggleObservation(), true);
  controls.update(0.05); controls.syncPassengerCamera(0.05);
  assert.equal(controls.state.mode, 'train');
  assert.ok(camera.position.distanceTo(controls.position) < 1e-8, 'return did not follow the passenger');
  assert.equal(controls.toggleDrive(), false, 'passenger exited a moving train');
});

test('train visibility follows the observer without affecting collision with the player', () => {
  const scene = new THREE.Scene(), vehicles = [], model = createRailLandmark().train;
  const train = createRailService(scene, model, { stationX: -360, stationZ: -585, fixedAt: () => [], vehicles, pedestrians: [], registerObstacle(box) { vehicles.push(box); } });
  const player = new THREE.Vector3(2000, 1.7, 2000), observer = new THREE.Vector3(-360, 4, -615);
  train.update(0.05, player, observer);
  assert.equal(model.group.visible, true, 'train near the camera was hidden by the player location');
  observer.set(2000, 1.7, 2000);
  train.update(0.05, player, observer);
  assert.equal(model.group.visible, false, 'distant train stayed visible');
  train.update(10, player, observer);
  player.set(vehicles[0].maxX + 5, 1.7, -619);
  for (let i = 0; i < 120; i += 1) {
    train.update(0.05, player, observer);
    assert.ok(vehicles[0].maxX <= player.x - 0.5, 'the train crossed the player while the camera was elsewhere');
  }
});

test('a bus passenger follows the moving bus while observing and can return safely', () => {
  const noop = () => {}, context = new Proxy({}, { get: () => noop, set: () => true });
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  const scene = new THREE.Scene(), obstacles = [], pedestrians = [];
  const traffic = createTraffic(scene, obstacles, { limit: 1000, coastX: 450 });
  traffic.setPedestrianObstacles(pedestrians);
  const nearby = () => traffic.vehicles.map((car) => car.obstacle).concat(obstacles);
  const stops = [-472.5, -22.5, 382.5].flatMap((z, index) => [-1, 1].map((side) => ({ road: 135, side, x: 135 + side * 10.8, z, name: ['NORTH', 'CENTRAL', 'SOUTH'][index] })));
  const service = createBusService(scene, { traffic, stops, obstaclesAt: nearby, pedestrians, groundHeight: () => 0 });
  traffic.vehicles.splice(0, traffic.vehicles.length, ...service.buses.map((bus) => bus.car));
  const { controls, camera } = fixture({ scene, busService: service, traffic, obstacles, nearby });
  controls.position.set(500, 1.7, 500);
  const bus = service.buses.find((item) => item.car.direction > 0);
  const step = () => { controls.update(0.05); traffic.update(0.05, controls.position, camera); service.update(0.05, controls.position, camera); controls.syncPassengerCamera(0.05); };
  for (let i = 0; i < 12000 && !(bus.phase === 'dwell' && bus.target !== bus.stops.at(-1) && bus.doors >= 0.95); i += 1) step();
  assert.equal(bus.phase, 'dwell', 'bus did not reach a boardable stop');
  bus.model.group.updateWorldMatrix(true, false);
  const outside = bus.model.group.localToWorld(new THREE.Vector3(2.4, 0, -3.4));
  controls.position.set(outside.x, 1.7, outside.z);
  assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
  assert.equal(controls.state.mode, 'bus');
  controls.update(0.05);
  assert.equal(controls.toggleObservation(), true);
  assert.equal(controls.toggleDrive(), false, 'observing allowed the passenger to exit');
  const observer = camera.position.clone(), passenger = controls.position.clone();
  for (let i = 0; i < 1200 && controls.position.distanceTo(passenger) < 10; i += 1) step();
  assert.ok(controls.position.distanceTo(passenger) >= 10, 'the passenger did not follow the departing bus');
  assert.ok(camera.position.distanceTo(observer) < 1e-8, 'the observer camera moved with the bus');
  const onBus = controls.position.clone();
  assert.equal(controls.travelToObservation(), false);
  assert.equal(controls.state.observing, true);
  assert.match(controls.state.driveNotice, /返回角色并下车/);
  assert.ok(controls.position.distanceTo(onBus) < 1e-8);
  assert.ok(camera.position.distanceTo(observer) < 1e-8);
  assert.equal(controls.toggleObservation(), true);
  controls.update(0.05); controls.syncPassengerCamera(0.05);
  assert.equal(controls.state.mode, 'bus');
  assert.ok(camera.position.distanceTo(controls.position) < 1e-8, 'return did not follow the bus passenger');
  assert.equal(controls.toggleDrive(), false, 'passenger exited a moving bus');
});

test('the real city loads detail around the observer and a distant follow camera', async (t) => {
  const noop = () => {};
  const context = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), measureText: (value) => ({ width: value.length * 9 }) }, {
    get: (target, key) => key in target ? target[key] : noop, set: (target, key, value) => (target[key] = value, true),
  });
  globalThis.document = { baseURI: new URL('../', import.meta.url).href, createElement: () => ({ getContext: () => context }) };
  const originalTexture = THREE.TextureLoader.prototype.loadAsync, originalGLTF = GLTFLoader.prototype.loadAsync;
  THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
  GLTFLoader.prototype.loadAsync = async function (url) {
    const bytes = fs.readFileSync(fileURLToPath(url).replace('/city-assets/', '/public/city-assets/'));
    const loader = new GLTFLoader();
    loader.register(() => ({ name: 'skip-images', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
    return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  };
  try {
    const { loadTreeModels } = await import('../src/city/realistic-trees.js');
    const { loadUrbanLandmarks } = await import('../src/city/urban-landmarks.js');
    const { createCity } = await import('../src/city/world.js');
    await Promise.all([loadTreeModels(), loadUrbanLandmarks()]);
    const scene = new THREE.Scene(), city = createCity(scene), player = new THREE.Vector3(4, 1.7, 35);
    globalThis.window = new Surface(); window.innerHeight = 800;
    globalThis.matchMedia = () => ({ matches: false });
    const observerCamera = new THREE.PerspectiveCamera(), start = new Surface();
    observerCamera.position.copy(player);
    const observer = createControls({ canvas: new Surface(), camera: observerCamera, scene, city, intro: new Surface(), start,
      hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
    start.dispatchEvent(new Event('click')); observer.update(0);
    const savedPlayer = observer.position.clone();
    observer.toggleObservation(); observer.state.yaw = 0; observer.state.pitch = 0; observerCamera.position.y = 22;
    const tower = city.nearbyLayerObstacles(-22.5, -25.25).find((box) => box.kind === 'building' && box.minY < 22 && box.maxY > 22 && box.minX < -22.5 && box.maxX > -22.5 && box.minZ < -25.25 && box.maxZ > -25.25);
    assert.ok(tower, 'the real tower has no occupied volume at the selected height');
    assert.equal(observer.travelTo(-22.5, -25.25), true);
    assert.ok(isWalkable(observerCamera.position.x, observerCamera.position.z, [tower], city.limit), 'map travel placed the observer inside the real tower');
    assert.equal(observerCamera.position.y, 22);
    assert.ok(observer.position.distanceTo(savedPlayer) < 1e-8, 'observing moved the real player');
    const towerRoot = scene.getObjectByName('Lumen Tower building');
    assert.ok(towerRoot, 'the real tower mesh is missing');
    scene.updateMatrixWorld(true);
    const ray = new THREE.Raycaster(observerCamera.position, new THREE.Vector3(0, 0, -1), 0, 64);
    const towerHit = ray.intersectObject(towerRoot, true)[0];
    assert.ok(towerHit && towerHit.distance >= 10, 'the real tower is hidden or fills the near view');
    const impossible = { minX: 300, maxX: 700, minZ: 300, maxZ: 700, minY: 0, maxY: 100 };
    city.cameraSlabs.push(impossible);
    const began = performance.now(), oldCamera = observerCamera.position.clone();
    assert.equal(observer.travelTo(500, 500), false);
    const elapsed = performance.now() - began;
    city.cameraSlabs.pop();
    t.diagnostic(`blocked real-city observer search: ${elapsed.toFixed(1)} ms`);
    assert.ok(observerCamera.position.distanceTo(oldCamera) < 1e-8, 'failed real-city search moved the camera');
    const record = city.buildings.find((item) => item.kind === 'building' && item.proxyParts.length && Math.hypot(item.x - player.x, item.z - player.z) > 600);
    assert.ok(record, 'no distant building was available');
    const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000);
    camera.position.set(record.x, 20, record.z);
    const matrix = new THREE.Matrix4(), scale = new THREE.Vector3();
    const proxyScale = (building) => {
      const part = building.proxyParts[0];
      part.proxy.getMatrixAt(part.index, matrix);
      return scale.setFromMatrixScale(matrix).length();
    };
    assert.ok(proxyScale(record) > 0.01, 'the distant proxy was not initially visible');
    city.update(0.05, 0.05, player, camera.position, camera, camera.position);
    assert.ok(proxyScale(record) < 0.001, 'the observer did not load the nearby detailed building');
    assert.deepEqual(player.toArray(), [4, 1.7, 35], 'visual loading moved the physical player');
    camera.position.copy(player);
    city.update(0.1, 0.05, player, camera.position, camera, player);
    assert.ok(proxyScale(record) > 0.01, 'the old detail did not unload after returning');

    const hotel = city.buildings.find((item) => item.type === 'cityHotel');
    const serviceStation = city.buildings.find((item) => item.type === 'novaServiceStation');
    player.set(89, 200, hotel.z);
    camera.position.set(hotel.x, 200, -240);
    const chunk = (coordinate) => Math.floor((coordinate + 1080) / 90);
    const playerSide = city.buildings.find((item) => item.kind === 'building' && item.proxyParts.length &&
      chunk(item.x) === chunk(player.x) - 1 && Math.abs(chunk(item.z) - chunk(player.z)) <= 1);
    assert.ok(playerSide, 'no building was available on the player side');
    city.update(0.15, 0.05, player, camera.position, camera, player);
    assert.ok(proxyScale(playerSide) < 0.001, 'the player side lost its detail');
    assert.ok(proxyScale(hotel) < 0.001, 'the distant follow camera did not load its nearby building');
    camera.position.z = hotel.z;
    city.update(0.18, 0.05, player, camera.position, camera, player);
    assert.ok(proxyScale(serviceStation) < 0.001, 'an adjacent chunk did not load as the camera approached it');
    camera.position.copy(player);
    city.update(0.2, 0.05, player, camera.position, camera, player);
    assert.ok(proxyScale(hotel) > 0.01, 'detail near the old camera did not unload');
    assert.ok(proxyScale(playerSide) < 0.001, 'the player side unloaded after the camera returned');

    player.set(270, 7, 0);
    camera.position.set(150, 6.6, 0);
    city.update(0.25, 0.05, player, camera.position, camera, player);
    const courtActivity = scene.getObjectByName('basketball activity');
    assert.equal(courtActivity.visible, true, 'the basketball and scoreboard disappeared near the follow camera');
    camera.position.copy(player);
    city.update(0.3, 0.05, player, camera.position, camera, player);
    assert.equal(courtActivity.visible, false, 'the distant basketball activity stayed visible');

    player.set(430, 120, -800);
    camera.position.set(535, 120, -800);
    city.update(1, 0, player, camera.position, camera, player);
    city.update(1, 0, player, camera.position, camera, player);
    camera.position.x = 545;
    assert.equal(city.update(1, 0, player, camera.position, camera, player), false,
      'crossing an empty camera chunk needlessly refreshed shadows');
  } finally {
    THREE.TextureLoader.prototype.loadAsync = originalTexture;
    GLTFLoader.prototype.loadAsync = originalGLTF;
  }
});
