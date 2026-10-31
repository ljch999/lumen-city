import { preloadTestAvatar, shoeSamples } from './character-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createControls } from '../src/city/controls.js';
import { createCameraRig, renderCityScene } from '../src/city/camera.js';
import { isWalkable } from '../src/city/navigation.js';
import { createSpatialIndex } from '../src/city/spatial.js';
import { createTraffic } from '../src/city/traffic.js';
import { createTrafficVehicle } from '../src/city/traffic-vehicles.js';
import { RIDE_RIGS } from '../src/standing-ride/ride-rig.js';

await preloadTestAvatar();

class Surface extends EventTarget {
  style = {};
  hidden = false;
  querySelector() { return { textContent: '' }; }
  setPointerCapture() {}
}

function wheel(canvas, deltaY, deltaMode = 0, shiftKey = false) {
  const event = new Event('wheel', { cancelable: true });
  Object.assign(event, { deltaY, deltaMode, shiftKey });
  canvas.dispatchEvent(event);
  assert.equal(event.defaultPrevented, true);
}

function controlFixture(coarse = false) {
  globalThis.window = new Surface();
  window.innerHeight = 800;
  globalThis.document = { pointerLockElement: null };
  globalThis.matchMedia = () => ({ matches: coarse });
  const canvas = new Surface(), start = new Surface(), joystick = new Surface(), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  joystick.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 });
  camera.position.set(4, 1.7, 35);
  const city = { hour: 12, limit: 1000, obstacles: [], pedestrianObstacles: [], traffic: { vehicles: [] }, railService: { tryBoard: () => null }, busService: { tryBoard: () => null }, lifts: [{ interact: () => null }], basketball: { interact: () => null, drop: () => {} }, lightArt: { interact: () => null }, arcade: { interact: () => null }, showroom: { interact: () => null }, library: { interact: () => null }, groundHeight: () => 0,
    addDynamicObstacle(box) { this.obstacles.push(box); } };
  const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick, knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  return { canvas, controls, camera, scene, city, joystick };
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

test('keyboard look continues while moving, stops on release or blur, and is frame-rate independent', () => {
  function turn(step, count) {
    const { controls, camera } = controlFixture();
    const start = controls.position.clone();
    assert.equal(key('keydown', 'KeyW').defaultPrevented, true);
    assert.equal(key('keydown', 'KeyJ').defaultPrevented, true);
    assert.equal(key('keydown', 'KeyI').defaultPrevented, true);
    for (let i = 0; i < count; i += 1) controls.update(step);
    assert.ok(controls.position.distanceTo(start) > 3, 'moving stopped during keyboard look');
    assert.ok(controls.state.yaw > 0.5 && controls.state.pitch > 0.3, 'J and I did not turn the view left and up');
    const direction = camera.getWorldDirection(new THREE.Vector3());
    assert.ok(direction.y > 0.2, 'the rendered camera did not follow keyboard pitch');
    assert.ok(direction.x < -0.15, 'the rendered camera did not turn left with the keyboard');
    key('keyup', 'KeyJ'); key('keyup', 'KeyI'); key('keyup', 'KeyW');
    const released = { yaw: controls.state.yaw, pitch: controls.state.pitch, position: controls.position.clone() };
    controls.update(0.2);
    assert.equal(controls.state.yaw, released.yaw, 'released look key kept turning');
    assert.equal(controls.state.pitch, released.pitch, 'released look key kept pitching');
    assert.ok(controls.position.distanceTo(released.position) < 1e-6, 'released movement key kept moving');
    key('keydown', 'KeyL'); key('keydown', 'KeyK');
    controls.update(0.1);
    assert.ok(controls.state.yaw < released.yaw && controls.state.pitch < released.pitch, 'L and K did not turn right and down');
    window.dispatchEvent(new Event('blur'));
    const blurred = { yaw: controls.state.yaw, pitch: controls.state.pitch };
    controls.update(0.2);
    assert.equal(controls.state.yaw, blurred.yaw, 'look continued after losing focus');
    assert.equal(controls.state.pitch, blurred.pitch, 'pitch continued after losing focus');
    key('keydown', 'KeyJ'); key('keydown', 'KeyW');
    controls.clearInput();
    controls.state.started = false;
    controls.update(0.2);
    controls.state.started = true;
    controls.update(0.2);
    assert.equal(controls.state.yaw, blurred.yaw, 'look resumed after closing the map');
    assert.ok(controls.position.distanceTo(released.position) < 1e-6, 'movement resumed after closing the map');
    return released;
  }
  const at20fps = turn(0.05, 20), at50fps = turn(0.02, 50);
  assert.ok(Math.abs(at20fps.yaw - at50fps.yaw) < 1e-8, 'look speed depends on frame rate');
  assert.ok(Math.abs(at20fps.pitch - at50fps.pitch) < 1e-8, 'pitch speed depends on frame rate');
});

test('Alt allows careful walking and releasing it restores normal speed', () => {
  const { controls } = controlFixture();
  const advance = () => {
    const start = controls.position.clone();
    for (let i = 0; i < 10; i += 1) controls.update(0.05);
    return controls.position.distanceTo(start);
  };
  key('keydown', 'KeyW');
  const normal = advance();
  key('keydown', 'AltLeft');
  const careful = advance();
  assert.ok(careful > 0.5 && careful < normal * 0.5, 'Alt did not reduce walking speed');
  key('keydown', 'ShiftLeft');
  assert.ok(advance() < normal * 0.5, 'sprinting overrode careful movement');
  key('keyup', 'AltLeft');
  key('keyup', 'ShiftLeft');
  assert.ok(Math.abs(advance() - normal) < 1e-5, 'releasing Alt did not restore walking speed');
  key('keyup', 'KeyW');
});

test('keyboard look respects pitch limits and keeps flight overview during horizontal turns', () => {
  const { controls, camera } = controlFixture();
  controls.toggleFlight();
  controls.position.set(0, 100, 0);
  controls.toggleFlightOverview();
  key('keydown', 'KeyW'); key('keydown', 'KeyJ'); key('keydown', 'KeyK');
  for (let i = 0; i < 20; i += 1) controls.update(0.05);
  key('keyup', 'KeyW'); key('keyup', 'KeyJ'); key('keyup', 'KeyK');
  assert.ok(controls.state.yaw > 0.5, 'overview could not rotate horizontally');
  assert.equal(controls.state.flightOverview, true, 'horizontal turn or clamped pitch exited overview');
  assert.equal(controls.position.y, 100, 'overview flight changed altitude during keyboard look');
  assert.ok(controls.state.pitch > -Math.PI / 2 && controls.state.pitch < -1.5, 'keyboard look exceeded the lower pitch limit');
  key('keydown', 'KeyI');
  controls.update(0.05);
  assert.equal(controls.state.flightOverview, false, 'changing pitch did not exit overview');
  assert.equal(controls.state.horizontalFlight, true, 'leaving overview unexpectedly changed the movement mode');
  for (let i = 0; i < 80; i += 1) controls.update(0.05);
  key('keyup', 'KeyI');
  assert.ok(controls.state.pitch < Math.PI / 2 && controls.state.pitch > 1.5, 'keyboard look exceeded the upper pitch limit');
  assert.ok(camera.quaternion.toArray().every(Number.isFinite), 'the camera orientation became invalid');
});

test('walking and flight can zoom out while preserving walking distance and flight speed', () => {
  const { controls, canvas, camera, city } = controlFixture(true);
  wheel(canvas, 4000);
  controls.state.pitch = -1;
  controls.update(0);
  assert.ok(camera.position.distanceTo(controls.position) > 290, 'walking camera cannot reach a wide view');
  wheel(canvas, -1100);
  const walkingDistance = controls.state.followDistance;
  controls.toggleFlight(); controls.toggleView();
  controls.position.set(0, 80, 0);
  controls.state.yaw = Math.PI / 2;
  controls.state.pitch = 0;
  const speed = controls.state.flySpeed;
  wheel(canvas, 4000, 0, true);
  assert.equal(controls.state.followDistance, 300, 'flight zoom stopped before the wide view');
  assert.equal(controls.state.flySpeed, speed, 'flight camera zoom changed speed');
  pointer(canvas, 'pointerdown', 1, 0, 0);
  pointer(canvas, 'pointerdown', 2, 100, 0);
  pointer(window, 'pointermove', 2, 200, 0);
  assert.ok(controls.state.followDistance < 300, 'pinching could not zoom back in');
  pointer(window, 'pointermove', 2, 10, 0);
  assert.equal(controls.state.followDistance, 300, 'pinching could not reach the wide flight view');
  pointer(window, 'pointerup', 1, 0, 0);
  pointer(window, 'pointerup', 2, 10, 0);
  controls.update(0);
  assert.ok(camera.position.x > 299, 'the wide third-person camera did not move away from the player');
  const wall = { minX: 70, maxX: 75, minZ: -5, maxZ: 5, kind: 'building', flightMaxY: 50 };
  city.nearbyObstacles = createSpatialIndex([wall]);
  controls.position.y = 10;
  controls.update(0.05);
  assert.ok(camera.position.x < wall.minX - 0.34, 'the long camera passed through a distant building');
  controls.position.set(999, 80, 0);
  controls.update(0.05);
  assert.ok(camera.position.x <= city.limit, 'the long camera escaped the city boundary');
  wheel(canvas, -100, 0, true);
  assert.ok(controls.state.followDistance < 300, 'shift-wheel could not zoom back in');
  assert.equal(controls.state.flySpeed, speed);
  assert.equal(controls.toggleFlight(), true);
  assert.equal(controls.state.followDistance, walkingDistance, 'landing did not restore walking distance');
  wheel(canvas, 4000);
  assert.ok(controls.state.followDistance > 290, 'walking camera cannot zoom back out after landing');
});

test('a wide camera follows driving and cycling without losing the walking view on exit', () => {
  for (const mode of ['drive', 'bike']) {
    const { controls, canvas, camera } = controlFixture();
    if (mode === 'bike') controls.position.set(10.3, 1.7, 30);
    wheel(canvas, 4000);
    const walkingDistance = controls.state.followDistance;
    assert.equal(controls.toggleDrive(), true);
    assert.equal(controls.state.mode, mode);
    wheel(canvas, 4000);
    controls.state.pitch = -1;
    controls.update(0);
    assert.ok(camera.position.distanceTo(controls.position) > 290, `${mode} camera did not zoom out`);
    const start = controls.position.clone();
    key('keydown', 'KeyW');
    for (let i = 0; i < 20; i += 1) controls.update(0.05);
    key('keyup', 'KeyW');
    assert.ok(controls.position.distanceTo(start) > 1, `${mode} stopped moving at a wide view`);
    controls.toggleDrive();
    for (let i = 0; i < 60 && controls.state.mode !== 'walk'; i += 1) controls.update(0.05);
    assert.equal(controls.state.mode, 'walk', `${mode} could not be exited`);
    assert.equal(controls.state.followDistance, walkingDistance, `${mode} did not restore walking distance`);
  }
});

test('a cyclist can mount, pedal with both views, stop and safely dismount', () => {
  const { controls, camera, city, scene } = controlFixture();
  const bicycle = controls.bicycle;
  controls.position.set(bicycle.group.position.x - 1.2, 1.7, bicycle.group.position.z);
  assert.equal(controls.toggleDrive(), true, controls.state.driveNotice);
  assert.equal(controls.state.mode, 'bike');
  assert.equal(bicycle.obstacle.parked, false);
  assert.equal(controls.jump(), false);
  assert.equal(controls.toggleFlight(), false);
  assert.equal(controls.travelTo(0, 0), false);
  const wheel = scene.getObjectByName('ride-bicycle-wheel-front');
  const oldWheel = wheel.rotation.z, oldZ = controls.position.z;
  const avatar = scene.getObjectByName('city explorer');
  const hip = avatar.getObjectByName('thigh_l');
  controls.update(0.05);
  const oldHip = hip.quaternion.clone();
  key('keydown', 'KeyW');
  for (let i = 0; i < 30; i += 1) controls.update(0.05);
  key('keyup', 'KeyW');
  assert.ok(controls.position.z < oldZ - 1);
  assert.notEqual(wheel.rotation.z, oldWheel);
  assert.ok(hip.quaternion.angleTo(oldHip) > 0.01, 'rider legs did not follow the pedals');
  assert.equal(avatar.visible, true);
  assert.ok(camera.position.distanceTo(controls.position) > 2, 'the bicycle blocked its own camera');
  controls.toggleView();
  controls.update(0.05);
  assert.equal(avatar.visible, false);
  assert.ok(camera.position.distanceTo(controls.position) < 0.2);
  assert.equal(controls.toggleDrive(), true, 'moving bicycle did not begin stopping');
  assert.equal(controls.state.mode, 'bike');
  for (let i = 0; i < 60 && controls.state.mode === 'bike'; i += 1) controls.update(0.05);
  assert.equal(controls.state.mode, 'walk');
  assert.equal(bicycle.obstacle.parked, true);
  assert.ok(isWalkable(controls.position.x, controls.position.z, city.obstacles.concat(city.pedestrianObstacles), city.limit));
  assert.equal(controls.state.view, 'third');
});

test('a wet city road gives the player a longer braking distance', () => {
  function brakeDistance(rainStrength) {
    const { controls, city } = controlFixture();
    city.rainStrength = rainStrength;
    assert.equal(controls.toggleDrive(), true);
    key('keydown', 'KeyW');
    for (let tick = 0; tick < 300 && controls.vehicle.speed < 15; tick += 1) controls.update(0.02);
    key('keyup', 'KeyW');
    assert.ok(controls.vehicle.speed >= 15, 'the car did not reach the test speed');
    const start = controls.position.clone();
    key('keydown', 'KeyS');
    for (let tick = 0; tick < 300 && controls.vehicle.speed > 0; tick += 1) controls.update(0.02);
    key('keyup', 'KeyS');
    assert.ok(controls.vehicle.speed <= 0, 'the car did not stop');
    return controls.position.distanceTo(start);
  }
  const dry = brakeDistance(0), damp = brakeDistance(0.5), wet = brakeDistance(1);
  assert.ok(damp > dry * 1.08 && wet > damp * 1.08,
    `braking did not change gradually: dry ${dry.toFixed(2)}m, damp ${damp.toFixed(2)}m, wet ${wet.toFixed(2)}m`);
});

test('leaving a vehicle restores the walking view while keeping the last horizontal heading', () => {
  for (const mode of ['drive', 'bike']) {
    const { controls, camera } = controlFixture();
    controls.toggleView();
    controls.state.pitch = -0.85;
    controls.state.followDistance = 8;
    if (mode === 'bike') controls.position.set(10.3, 1.7, 30);
    assert.equal(controls.toggleDrive(), true, `${mode} could not be entered`);
    assert.equal(controls.state.mode, mode);
    controls.state.pitch = 0.3;
    controls.state.yaw = 0.7;
    assert.equal(controls.toggleDrive(), true, `${mode} could not be exited`);
    assert.equal(controls.state.mode, 'walk');
    assert.equal(controls.state.view, 'first');
    assert.equal(controls.state.followDistance, 8);
    assert.equal(controls.state.pitch, -0.85, `${mode} discarded the walking pitch`);
    assert.equal(controls.state.yaw, 0.7, `${mode} discarded the last horizontal heading`);
    controls.update(0);
    assert.ok(Math.abs(camera.getWorldDirection(new THREE.Vector3()).y - Math.sin(-0.85)) < 0.01);
  }
});

test('the driving camera stays behind the steering wheel in every car and follows a sloped, scaled body', () => {
  for (const [index, type] of [null, 'sedan', 'hatchback', 'service', 'suv', 'taxi'].entries()) {
    const scene = new THREE.Scene(), obstacles = [];
    const traffic = createTraffic(scene, obstacles, { limit: 1079, coastX: 450 });
    traffic.setPedestrianObstacles([]);
    const car = index ? traffic.vehicles.find((item) => item.axis === 'z' && item.vehicleType === index - 1) : null;
    traffic.vehicles.splice(0, traffic.vehicles.length, ...(car ? [car] : []));
    obstacles.splice(0, obstacles.length, ...(car ? [car.obstacle] : []));
    if (car) {
      car.along = 100;
      car.travelSpeed = 0;
      const width = 1.1 * car.size.x, length = 2.3 * car.size.z;
      Object.assign(car.obstacle, { minX: car.fixed - width, maxX: car.fixed + width, minZ: car.along - length, maxZ: car.along + length });
    }
    globalThis.window = new Surface();
    window.innerHeight = 800;
    globalThis.document = { pointerLockElement: null };
    globalThis.matchMedia = () => ({ matches: false });
    const camera = new THREE.PerspectiveCamera(), start = new Surface();
    camera.position.set(4, 1.7, 35);
    const city = { hour: 12, limit: 1079, obstacles, pedestrianObstacles: [], traffic,
      railService: { tryBoard: () => null }, busService: { tryBoard: () => null }, lifts: [{ interact: () => null }], basketball: { interact: () => null, drop: () => {} }, lightArt: { interact: () => null }, arcade: { interact: () => null }, showroom: { interact: () => null }, library: { interact: () => null }, groundHeight: () => 0,
      nearbyObstacles: () => obstacles, addDynamicObstacle(box) { obstacles.push(box); traffic.addObstacle(box); } };
    const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
    start.dispatchEvent(new Event('click'));
    if (car) controls.position.set(car.fixed + 1.8, 1.7, 100);
    assert.equal(controls.toggleDrive(), true, `${type || 'personal'}: ${controls.state.driveNotice}`);
    controls.toggleView();
    const group = controls.vehicle.group;
    group.rotation.x = -0.08;
    group.rotation.z = 0.06;
    controls.update(0.05);
    const wheel = scene.getObjectByName('steering wheel');
    const wheelPosition = group.worldToLocal(wheel.getWorldPosition(new THREE.Vector3()));
    const eye = group.worldToLocal(camera.position.clone());
    assert.ok(eye.z - wheelPosition.z > 0.45, `${type || 'personal'}: eye too close to the wheel`);
    assert.ok(Math.abs(eye.x - wheelPosition.x) < 0.04, `${type || 'personal'}: eye is not aligned with the wheel`);
    assert.ok(eye.y - wheelPosition.y > 0.1 && eye.y - wheelPosition.y < 0.4, `${type || 'personal'}: eye height is outside the cabin`);
    const model = car ? createTrafficVehicle(type).body : group;
    if (car) {
      model.position.copy(group.position);
      model.quaternion.copy(group.quaternion);
      model.scale.copy(group.scale);
      model.updateMatrixWorld(true);
    }
    const direction = new THREE.Vector3(0, 0, -1).applyQuaternion(group.quaternion).normalize();
    const hits = new THREE.Raycaster(camera.position, direction, 0, 3).intersectObject(model, true)
      .filter((hit) => !hit.object.material.userData.vehicleGlass);
    assert.equal(hits.length, 0, `${type || 'personal'}: solid body blocks the forward view`);
    if (car) {
      assert.equal(car.interiorView, true, `${type}: own glass was not hidden in first person`);
      controls.toggleObservation(); controls.update(0);
      assert.equal(car.interiorView, false, `${type}: observation did not restore glass`);
      controls.toggleObservation(); controls.update(0);
      assert.equal(car.interiorView, true, `${type}: returning did not hide own glass`);
      controls.toggleView(); controls.update(0);
      assert.equal(car.interiorView, false, `${type}: third person did not restore glass`);
      assert.equal(controls.toggleDrive(), true, `${type}: could not leave the car`);
      controls.update(0);
      assert.equal(car.interiorView, false, `${type}: exit did not restore glass`);
    }
  }
});

test('the rider and first-person camera follow the bicycle on a sloping surface', () => {
  const { controls, camera, city, scene } = controlFixture();
  const bike = controls.bicycle;
  controls.position.set(10.3, 1.7, 30);
  assert.equal(controls.toggleDrive(), true);
  controls.update(0);
  const avatar = scene.getObjectByName('city explorer');
  const soles = shoeSamples(avatar);
  const pedals = ['far', 'near'].map((side) => bike.group.getObjectByName(`ride-bicycle-pedal-${side}`));
  const footGaps = () => {
    scene.updateMatrixWorld(true);
    return pedals.map((pedal, side) => {
      const top = pedal.localToWorld(new THREE.Vector3(0, RIDE_RIGS.tall.bike.pedalHalfThickness, 0));
      return soles.nearestSoleSampleDistanceTo(top, side);
    });
  };
  assert.ok(footGaps().every((gap) => gap < 0.02), 'no shoe sole sample was close to the pedal on flat ground');
  city.groundHeight = (x, z) => 0.3 * (x - 11.5) + 0.2 * (30 - z);
  controls.update(0);
  assert.ok(Math.abs(bike.group.rotation.x) > 0.1 && Math.abs(bike.group.rotation.z) > 0.1);
  assert.ok(footGaps().every((gap) => gap < 0.02), 'no shoe sole sample was close to the pedal on a slope');
  const riderBounds = new THREE.Box3().setFromObject(avatar, true), box = bike.obstacle;
  assert.ok(riderBounds.min.x >= box.minX && riderBounds.max.x <= box.maxX && riderBounds.min.z >= box.minZ && riderBounds.max.z <= box.maxZ, 'sloping rider escaped the bicycle collision envelope');
  const model = bike.group.getObjectByName('ride-bicycle');
  for (const name of ['frontAxle', 'rearAxle']) {
    const axle = RIDE_RIGS.tall.bike[name];
    const contact = model.localToWorld(new THREE.Vector3(axle[0], axle[1] - RIDE_RIGS.tall.bike.tyreOuter, 0));
    assert.ok(Math.abs(contact.y - city.groundHeight(contact.x, contact.z)) < 0.03, `${name} lifted away from the slope`);
  }
  city.groundHeight = (x) => 0.8 * (x - 11.5);
  controls.update(0);
  assert.ok(Math.abs(bike.group.rotation.z) > 0.6, 'the steep cross slope was not reached');
  assert.ok(footGaps().every((gap) => gap < 0.02), 'no shoe sole sample was close to the pedal on a steep cross slope');
  const steepBounds = new THREE.Box3().setFromObject(avatar, true);
  assert.ok(steepBounds.min.x >= box.minX && steepBounds.max.x <= box.maxX && steepBounds.min.z >= box.minZ && steepBounds.max.z <= box.maxZ, 'steeply tilted rider escaped the collision envelope');
  controls.toggleView();
  controls.update(0);
  scene.updateMatrixWorld(true);
  const head = avatar.getObjectByName('head').getWorldPosition(new THREE.Vector3());
  assert.ok(camera.position.distanceTo(head) < 0.35, 'first-person camera did not follow the rider on the slope');
  assert.equal(controls.toggleDrive(), true);
  controls.update(0);
  assert.equal(controls.state.mode, 'walk');
  assert.ok(Math.abs(avatar.rotation.x) < 1e-9 && Math.abs(avatar.rotation.z) < 1e-9, 'the rider stayed tilted after dismounting');
});

test('each shoe keeps a sole sample near its moving pedal while riding across a slope', () => {
  const { controls, city, scene } = controlFixture();
  const bike = controls.bicycle;
  controls.position.set(10.3, 1.7, 30);
  assert.equal(controls.toggleDrive(), true);
  city.groundHeight = (x, z) => 0.12 * (x - 11.5) + 0.2 * (30 - z);
  controls.update(0);
  const avatar = scene.getObjectByName('city explorer'), samples = shoeSamples(avatar);
  const pedals = ['far', 'near'].map((side) => bike.group.getObjectByName(`ride-bicycle-pedal-${side}`));
  key('keydown', 'KeyW'); key('keydown', 'KeyD');
  let maxGap = 0;
  for (let i = 0; i < 60; i += 1) {
    controls.update(0.05);
    scene.updateMatrixWorld(true);
    pedals.forEach((pedal, side) => {
      const top = pedal.localToWorld(new THREE.Vector3(0, RIDE_RIGS.tall.bike.pedalHalfThickness, 0));
      maxGap = Math.max(maxGap, samples.nearestSoleSampleDistanceTo(top, side));
    });
  }
  key('keyup', 'KeyW'); key('keyup', 'KeyD');
  assert.ok(Math.abs(bike.group.rotation.x) > 0.05 && Math.abs(bike.group.rotation.z) > 0.05, 'the bicycle did not pitch and roll on the slope');
  assert.ok(maxGap < 0.02, `the closest sole sample left its pedal by ${maxGap} m`);
});

test('a steeply tilted rider stops before an obstacle beside the bicycle', () => {
  const { controls, city } = controlFixture();
  const bike = controls.bicycle;
  controls.position.set(10.3, 1.7, 30);
  assert.equal(controls.toggleDrive(), true);
  city.groundHeight = (x) => 0.8 * (x - 11.5);
  controls.update(0);
  const wall = { minX: 12.45, maxX: 12.65, minZ: 27.7, maxZ: 27.8, kind: 'building' };
  city.obstacles.push(wall);
  key('keydown', 'KeyW');
  for (let i = 0; i < 40; i += 1) controls.update(0.05);
  key('keyup', 'KeyW');
  assert.ok(bike.group.position.z > wall.maxZ + 1.12, 'the tilted rider crossed the obstacle beside the bike');
  assert.equal(bike.speed, 0);
});

test('bicycle banking follows a turn, stays within the collision envelope and levels after stopping', () => {
  const { controls, scene } = controlFixture();
  const bike = controls.bicycle;
  controls.position.set(10.3, 1.7, 30);
  assert.equal(controls.toggleDrive(), true);
  key('keydown', 'KeyW'); key('keydown', 'KeyD');
  for (let i = 0; i < 30; i += 1) controls.update(0.05);
  key('keyup', 'KeyW'); key('keyup', 'KeyD');
  assert.ok(bike.lean < -0.05, 'the bicycle did not lean into the right turn');
  const avatar = scene.getObjectByName('city explorer');
  scene.updateMatrixWorld(true);
  const bikeBounds = new THREE.Box3().setFromObject(bike.group), riderBounds = new THREE.Box3().setFromObject(avatar, true), box = bike.obstacle;
  for (const bounds of [bikeBounds, riderBounds]) {
    assert.ok(bounds.min.x >= box.minX && bounds.max.x <= box.maxX && bounds.min.z >= box.minZ && bounds.max.z <= box.maxZ, 'turning escaped the collision envelope');
  }
  assert.equal(controls.toggleDrive(), true);
  for (let i = 0; i < 60 && controls.state.mode === 'bike'; i += 1) controls.update(0.05);
  assert.equal(controls.state.mode, 'walk');
  assert.equal(bike.lean, 0);
});

test('walking jump follows an arc while moving and the avatar shadow stays on the ground', () => {
  const { controls, scene } = controlFixture();
  controls.position.set(0, 1.7, 0);
  key('keydown', 'KeyW'); key('keydown', 'Space');
  for (let i = 0; i < 7; i += 1) controls.update(0.05);
  assert.ok(controls.position.y > 2.8 && controls.position.z < -1.5);
  assert.equal(controls.state.jumping, true);
  assert.equal(controls.toggleDrive(), false, 'boarding while airborne must be rejected');
  const avatar = scene.getObjectByName('city explorer'), shadow = avatar.getObjectByName('contact shadow');
  assert.ok(Math.abs(avatar.position.y + shadow.position.y - 0.035) < 0.001);
  key('keydown', 'Space');
  for (let i = 0; i < 13; i += 1) controls.update(0.05);
  key('keyup', 'Space'); key('keyup', 'KeyW');
  assert.equal(controls.state.jumping, false);
  assert.ok(Math.abs(controls.position.y - 1.7) < 1e-6);
  assert.ok(controls.position.z < -3, 'walking stopped during the jump');
});

test('first-person walking keeps the hidden character producing footsteps', () => {
  const { controls, scene } = controlFixture();
  const avatar = scene.getObjectByName('city explorer'), steps = [];
  avatar.addEventListener('footstep', (event) => steps.push(event));
  controls.toggleView();
  key('keydown', 'KeyW');
  for (let i = 0; i < 60; i += 1) controls.update(0.05);
  key('keyup', 'KeyW');
  assert.equal(avatar.visible, false);
  assert.ok(steps.length >= 2 && steps.every((event) => event.mode === 'walk'), 'hidden first-person walking lost footstep events');
});

test('a low rail can be crossed only when the far side is safe and unknown walls remain solid', () => {
  for (const scenario of ['safe rail', 'water', 'building']) {
    const { controls, city } = controlFixture();
    controls.position.set(0, 1.7, 0);
    const rail = { minX: -2, maxX: 2, minZ: -2.05, maxZ: -1.95, kind: scenario === 'building' ? 'building' : 'landmark', cameraMaxY: 0.6 };
    city.obstacles.push(rail);
    if (scenario === 'water') city.groundHeight = (_x, z) => z < -2.05 ? null : 0;
    key('keydown', 'KeyW'); key('keydown', 'Space');
    for (let i = 0; i < 20; i += 1) controls.update(0.05);
    key('keyup', 'Space'); key('keyup', 'KeyW');
    if (scenario === 'safe rail') assert.ok(controls.position.z < -2.4, 'safe low rail was not crossed');
    else assert.ok(controls.position.z > -1.61, `${scenario} was crossed`);
    assert.ok(isWalkable(controls.position.x, controls.position.z, city.obstacles, city.limit));
    assert.equal(controls.position.y, 1.7);
  }
});

test('stopping above a low rail returns to a safe side before landing', () => {
  const { controls, city } = controlFixture();
  controls.position.set(0, 1.7, 0);
  const rail = { minX: -2, maxX: 2, minZ: -2.05, maxZ: -1.95, kind: 'landmark', cameraMaxY: 0.6 };
  city.obstacles.push(rail);
  key('keydown', 'KeyW'); key('keydown', 'Space');
  for (let i = 0; i < 16 && isWalkable(controls.position.x, controls.position.z, [rail], city.limit); i += 1) controls.update(0.025);
  assert.equal(isWalkable(controls.position.x, controls.position.z, [rail], city.limit), false, 'did not reach the rail while airborne');
  key('keyup', 'KeyW'); key('keyup', 'Space');
  for (let i = 0; i < 30; i += 1) controls.update(0.05);
  assert.ok(isWalkable(controls.position.x, controls.position.z, [rail], city.limit));
  assert.equal(controls.state.jumping, false);
  assert.equal(controls.position.y, 1.7);
});

test('a low ceiling shortens a jump instead of letting the avatar pass through it', () => {
  const { controls, scene } = controlFixture();
  controls.position.set(0, 1.7, 0);
  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(4, 0.1, 4), new THREE.MeshBasicMaterial());
  ceiling.position.set(0, 2.5, 0);
  scene.add(ceiling);
  key('keydown', 'Space');
  let highest = 0;
  for (let i = 0; i < 20; i += 1) { controls.update(0.05); highest = Math.max(highest, controls.position.y); }
  key('keyup', 'Space');
  assert.ok(highest > 2 && highest + 0.13 < 2.45);
  assert.equal(controls.position.y, 1.7);
});

test('flight and map travel can safely interrupt a jump, and Space still rises in flight', () => {
  const { controls } = controlFixture();
  controls.position.set(0, 1.7, 0);
  assert.ok(controls.jump());
  controls.update(0.15);
  const height = controls.position.y;
  assert.ok(controls.toggleFlight());
  assert.equal(controls.state.jumping, false);
  assert.equal(controls.position.y, height);
  key('keydown', 'Space');
  controls.update(0.1);
  key('keyup', 'Space');
  assert.ok(controls.position.y > height);
  assert.equal(controls.jump(), false);
  assert.ok(controls.toggleFlight());
  assert.ok(controls.jump());
  controls.update(0.1);
  assert.ok(controls.travelTo(50, 50));
  assert.equal(controls.state.jumping, false);
  assert.equal(controls.position.y, 1.7);
});

test('third-person flight stays above the surface while first-person can inspect it closely', () => {
  for (const ground of [0, 3, null]) {
    const { controls, city, scene, camera } = controlFixture();
    city.groundHeight = () => ground;
    const surface = ground ?? 0;
    controls.position.set(0, surface + 1.7, 0);
    controls.state.pitch = -0.3;
    controls.state.followDistance = 8;
    assert.equal(controls.toggleFlight(), true);
    key('keydown', 'KeyC');
    for (let i = 0; i < 20; i += 1) controls.update(0.05);
    key('keyup', 'KeyC');
    assert.ok(controls.position.y - surface < 1, 'first-person flight could not approach the surface');
    controls.toggleView();
    controls.update(0);
    const avatar = scene.getObjectByName('city explorer');
    assert.ok(avatar.visible, 'the third-person avatar disappeared');
    assert.ok(avatar.position.y >= surface - 0.01, 'the third-person avatar sank into the surface');
    assert.ok(camera.position.y > surface, 'the follow camera sank into the surface');

    city.groundHeight = (x) => x > 5 ? 5 : ground;
    assert.equal(controls.travelTo(10, 0), true);
    controls.update(0);
    assert.ok(avatar.position.y >= 5 - 0.01, 'map travel placed the avatar below higher ground');
    controls.toggleView();
    key('keydown', 'KeyC');
    for (let i = 0; i < 20; i += 1) controls.update(0.05);
    key('keyup', 'KeyC');
    assert.ok(controls.position.y - 5 < 1, 'first-person close-up was lost after switching views');
    assert.equal(controls.toggleFlight(), true);
    assert.equal(controls.state.view, 'third');
    assert.equal(controls.state.pitch, -0.3);
    assert.equal(controls.state.followDistance, 8);
  }
});

test('flight map travel keeps an exact overhead position while avoiding obstacles at the same height', () => {
  const { controls, city } = controlFixture();
  city.obstacles.push({ minX: 70, maxX: 130, minZ: 70, maxZ: 130, kind: 'building', flightMaxY: 60 });
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(0, 100, 0);
  assert.equal(controls.travelTo(100, 100), true);
  assert.deepEqual(controls.position.toArray(), [100, 100, 100], 'a building below the player moved the aerial viewpoint away from the selection');

  controls.position.set(0, 40, 0);
  assert.equal(controls.travelTo(100, 100), true);
  assert.ok(isWalkable(controls.position.x, controls.position.z, city.obstacles, city.limit), 'low-altitude travel entered a building');
  assert.equal(controls.position.y, 40);

  city.obstacles.push({ minX: 170, maxX: 230, minZ: 70, maxZ: 130, kind: 'building' });
  controls.position.set(0, 100, 0);
  assert.equal(controls.travelTo(200, 100), true);
  assert.ok(isWalkable(controls.position.x, controls.position.z, city.obstacles, city.limit), 'a building of unknown height was treated as clear');
});

test('flight map travel uses the moving train height without entering it', () => {
  const { controls, city } = controlFixture();
  const train = { minX: 70, maxX: 130, minZ: 70, maxZ: 130, minY: 0, maxY: 5, kind: 'vehicle', role: 'train' };
  city.obstacles.push(train);
  assert.equal(controls.toggleFlight(), true);
  controls.position.set(0, 20, 0);
  assert.equal(controls.travelTo(100, 100), true);
  assert.deepEqual(controls.position.toArray(), [100, 20, 100]);
  controls.position.set(0, 6, 0);
  assert.equal(controls.travelTo(100, 100), true);
  assert.ok(isWalkable(controls.position.x, controls.position.z, [train], city.limit), 'map travel put the player inside the train');
});

test('landing restores the walking camera after an overhead flight without undoing its heading', () => {
  for (const view of ['first', 'third']) {
    const { controls, camera, city, canvas } = controlFixture(true);
    if (view === 'first') controls.toggleView();
    controls.state.pitch = -0.25;
    controls.state.followDistance = 8;
    assert.equal(controls.toggleFlight(), true);
    controls.position.set(0, 100, 0);
    controls.toggleView();
    wheel(canvas, 1100, 0, true);
    assert.ok(controls.state.followDistance > 20);
    pointer(canvas, 'pointerdown', 1, 100, 100);
    pointer(window, 'pointermove', 1, 350, 900);
    pointer(window, 'pointerup', 1, 350, 900);
    assert.ok(controls.state.pitch < -1.5);
    const heading = controls.state.yaw, flightDistance = controls.state.followDistance;

    city.groundHeight = () => null;
    assert.equal(controls.toggleFlight(), false);
    assert.equal(controls.state.mode, 'fly');
    assert.ok(controls.state.pitch < -1.5 && controls.state.followDistance === flightDistance);

    city.groundHeight = () => 0;
    assert.equal(controls.toggleFlight(), true);
    assert.equal(controls.state.view, view);
    assert.equal(controls.state.pitch, -0.25);
    assert.equal(controls.state.followDistance, 8);
    assert.equal(controls.state.yaw, heading);
    controls.update(0);
    assert.ok(Math.abs(camera.getWorldDirection(new THREE.Vector3()).y - Math.sin(-0.25)) < 0.01, 'landing left the camera pointing down');
  }
});

test('high-altitude rendering separates road depth while preserving close scenery and the player', () => {
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 3000), scene = new THREE.Scene();
  camera.position.set(0, 850, 0);
  camera.up.set(0, 0, -1);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);
  const ground = new THREE.Vector3(0, -0.025, 0), road = new THREE.Vector3(0, 0.005, 0);
  const closeWall = new THREE.Vector3(0, 849.8, 0), player = new THREE.Vector3(0, 832, 0);
  let storedDepth = Infinity, roadGap = 0, closeVisible = false, playerVisible = false;
  const depth = (point, view) => Math.round((point.clone().project(view).z * 0.5 + 0.5) * (2 ** 24 - 1));
  const renderer = {
    autoClear: true,
    clearDepth() { storedDepth = Infinity; },
    render(_scene, view) {
      if (this.autoClear) storedDepth = Infinity;
      const matrix = new THREE.Matrix4().multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse);
      const frustum = new THREE.Frustum().setFromProjectionMatrix(matrix);
      if (frustum.containsPoint(ground) && frustum.containsPoint(road)) {
        const groundDepth = depth(ground, view), roadDepth = depth(road, view);
        roadGap = groundDepth - roadDepth;
        storedDepth = Math.min(storedDepth, roadDepth);
      }
      if (frustum.containsPoint(player) && depth(player, view) <= storedDepth) playerVisible = true;
      if (frustum.containsPoint(closeWall) && depth(closeWall, view) <= storedDepth) closeVisible = true;
    },
  };
  renderCityScene(renderer, scene, camera);
  assert.ok(roadGap > 1, 'high-altitude road and pavement have indistinguishable depth');
  assert.ok(closeVisible, 'a nearby surface was clipped at high altitude');
  assert.ok(playerVisible, 'a third-person player was hidden by the far depth buffer');
  assert.equal(camera.near, 0.1);
  assert.equal(camera.far, 3000);
  assert.equal(renderer.autoClear, true);
  camera.position.set(0, 1.7, 0);
  camera.up.set(0, 1, 0);
  camera.lookAt(0, 1.7, -1);
  camera.updateMatrixWorld(true);
  const nearWall = new THREE.Vector3(0, 1.7, -0.2);
  let nearWallVisible = false;
  const groundRenderer = { autoClear: true, render(_scene, view) {
    const matrix = new THREE.Matrix4().multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse);
    nearWallVisible = new THREE.Frustum().setFromProjectionMatrix(matrix).containsPoint(nearWall);
  } };
  renderCityScene(groundRenderer, scene, camera);
  assert.ok(nearWallVisible, 'near-ground or indoor detail was clipped');
});

test('small trackpad scrolls adjust camera distance and flight speed gradually', () => {
  globalThis.window = new Surface();
  window.innerHeight = 800;
  globalThis.document = { pointerLockElement: null };
  globalThis.matchMedia = () => ({ matches: false });
  const canvas = new Surface(), start = new Surface(), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  camera.position.set(4, 1.7, 35);
  const city = { hour: 12, limit: 1000, obstacles: [], pedestrianObstacles: [], traffic: { vehicles: [] }, railService: { tryBoard: () => null }, busService: { tryBoard: () => null }, lifts: [{ interact: () => null }], basketball: { interact: () => null, drop: () => {} }, lightArt: { interact: () => null }, arcade: { interact: () => null }, showroom: { interact: () => null }, library: { interact: () => null }, groundHeight: () => 0,
    addDynamicObstacle(box) { this.obstacles.push(box); } };
  const controls = createControls({ canvas, camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  const initialDistance = controls.state.followDistance;
  wheel(canvas, 1);
  assert.ok(controls.state.followDistance > initialDistance && controls.state.followDistance < initialDistance + 0.05);
  for (let i = 0; i < 99; i += 1) wheel(canvas, 1);
  const smoothDistance = controls.state.followDistance;
  controls.state.followDistance = initialDistance;
  wheel(canvas, 100);
  assert.ok(Math.abs(controls.state.followDistance - smoothDistance) < 0.001);
  controls.toggleFlight();
  const initialSpeed = controls.state.flySpeed;
  wheel(canvas, -1);
  assert.ok(controls.state.flySpeed > initialSpeed && controls.state.flySpeed < initialSpeed * 1.02);
  for (let i = 0; i < 99; i += 1) wheel(canvas, -1);
  const smoothSpeed = controls.state.flySpeed;
  controls.state.flySpeed = initialSpeed;
  wheel(canvas, -100);
  assert.ok(Math.abs(controls.state.flySpeed - smoothSpeed) < 0.001);
});

test('flight supports careful close-up movement and fast travel without changing the chosen speed for Alt', () => {
  const { canvas, controls } = controlFixture();
  controls.toggleFlight();
  controls.state.pitch = 0;
  for (let i = 0; i < 20; i += 1) wheel(canvas, 100);
  const slowStart = controls.position.z;
  key('keydown', 'KeyW');
  for (let i = 0; i < 20; i += 1) controls.update(0.05);
  key('keyup', 'KeyW');
  const slowTravel = slowStart - controls.position.z;
  assert.ok(slowTravel > 0.1 && slowTravel < 1, `close-up flight moved ${slowTravel} metres in one second`);
  for (let i = 0; i < 22; i += 1) wheel(canvas, -100);
  const chosenSpeed = controls.state.flySpeed;
  const fastStart = controls.position.z;
  key('keydown', 'KeyW'); key('keydown', 'AltLeft');
  for (let i = 0; i < 10; i += 1) controls.update(0.05);
  key('keyup', 'AltLeft');
  const carefulTravel = fastStart - controls.position.z;
  const normalStart = controls.position.z;
  for (let i = 0; i < 10; i += 1) controls.update(0.05);
  key('keyup', 'KeyW');
  const fastTravel = normalStart - controls.position.z;
  assert.ok(fastTravel > 40 && carefulTravel > 0 && carefulTravel < fastTravel / 3);
  assert.equal(controls.state.flySpeed, chosenSpeed, 'temporary precision altered the selected flight speed');
  key('keydown', 'Space'); key('keydown', 'ShiftLeft');
  for (let i = 0; i < 200; i += 1) controls.update(0.05);
  key('keyup', 'Space'); key('keyup', 'ShiftLeft');
  assert.ok(controls.position.y > 600 && controls.position.y < 1000, 'flight cannot reach an overview or exceeded its altitude bound');
});

test('horizontal flight lets an overhead camera pan independently of altitude', () => {
  const { controls, joystick } = controlFixture(true);
  controls.toggleFlight();
  controls.position.set(0, 100, 0);
  controls.state.pitch = -Math.PI / 2 + 0.01;
  key('keydown', 'KeyH'); key('keyup', 'KeyH');
  key('keydown', 'KeyW');
  for (let i = 0; i < 20; i += 1) controls.update(0.05);
  key('keyup', 'KeyW');
  assert.ok(controls.position.z < -17, 'looking down prevented horizontal forward movement');
  assert.ok(Math.abs(controls.position.y - 100) < 1e-6, 'horizontal flight changed altitude while panning');
  pointer(joystick, 'pointerdown', 5, 50, 15);
  controls.setVertical(1);
  const before = controls.position.clone();
  controls.update(0.5);
  pointer(joystick, 'pointerup', 5, 50, 15);
  controls.setVertical(0);
  assert.ok(controls.position.z < before.z - 5 && controls.position.y > before.y + 5, 'touch movement cancelled the climb');
  key('keydown', 'KeyH'); key('keyup', 'KeyH');
  controls.position.set(0, 100, 0);
  key('keydown', 'KeyW');
  for (let i = 0; i < 20; i += 1) controls.update(0.05);
  key('keyup', 'KeyW');
  assert.ok(controls.position.y < 83 && Math.abs(controls.position.z) < 0.3, 'view-directed flight did not return');
});

test('flight overview pans at a fixed height and restores the earlier view and movement mode', () => {
  for (const [view, horizontal] of [['first', false], ['third', true]]) {
    const { controls, camera, city } = controlFixture();
    controls.state.pitch = -0.25;
    controls.state.horizontalFlight = horizontal;
    controls.toggleView();
    assert.equal(controls.toggleFlightOverview(), false, 'first-person walking should not start an overhead follow camera');
    controls.toggleView();
    assert.equal(controls.toggleFlight(), true);
    if (view === 'third') controls.toggleView();
    controls.position.set(0, 120, 0);
    controls.state.pitch = 0.2;
    key('keydown', 'KeyB'); key('keyup', 'KeyB');
    assert.equal(controls.state.flightOverview, true);
    assert.equal(controls.state.horizontalFlight, true);
    controls.update(0);
    assert.ok(camera.getWorldDirection(new THREE.Vector3()).y < -0.999, `${view} did not look down`);
    key('keydown', 'KeyW');
    for (let i = 0; i < 20; i += 1) controls.update(0.05);
    key('keyup', 'KeyW');
    assert.ok(controls.position.z < -17);
    assert.equal(controls.position.y, 120, 'overview movement changed altitude');
    controls.state.yaw = 0.7;
    key('keydown', 'KeyB'); key('keyup', 'KeyB');
    assert.equal(controls.state.flightOverview, false);
    assert.equal(controls.state.pitch, 0.2);
    assert.equal(controls.state.horizontalFlight, horizontal);
    assert.equal(controls.state.yaw, 0.7, 'leaving overview reset the horizontal heading');

    controls.toggleFlightOverview();
    city.groundHeight = () => null;
    assert.equal(controls.toggleFlight(), false);
    assert.equal(controls.state.flightOverview, true, 'blocked landing left overview mode');
    assert.equal(controls.state.horizontalFlight, true);
    city.groundHeight = () => 0;
    assert.equal(controls.toggleFlight(), true);
    assert.equal(controls.state.flightOverview, false);
    assert.equal(controls.state.horizontalFlight, horizontal, 'landing kept overview movement mode');
    assert.equal(controls.state.pitch, -0.25, 'landing did not restore the walking view');
    assert.equal(controls.toggleFlight(), true);
    assert.equal(controls.state.flightOverview, false);
    assert.equal(controls.state.horizontalFlight, horizontal);
  }
});

test('ground overview lets walking follow the screen and restores the previous camera', () => {
  for (const yaw of [0, Math.PI / 2, -0.7]) {
    const { controls, camera, canvas } = controlFixture();
    controls.state.pitch = -0.28;
    controls.state.yaw = yaw;
    const previous = { pitch: controls.state.pitch, distance: controls.state.followDistance, view: controls.state.view };
    key('keydown', 'KeyB'); key('keyup', 'KeyB');
    controls.update(0);
    assert.equal(controls.state.groundOverview, true);
    assert.equal(controls.state.followDistance, 45);
    assert.ok(camera.getWorldDirection(new THREE.Vector3()).y < -0.999, 'overview camera did not look down');
    camera.updateMatrixWorld(true);
    const start = controls.position.clone(), beforeCamera = camera.clone();
    beforeCamera.updateMatrixWorld(true);
    const projection = start.clone().project(beforeCamera);
    key('keydown', 'KeyW');
    for (let i = 0; i < 10; i += 1) controls.update(0.05);
    key('keyup', 'KeyW');
    assert.ok(controls.position.distanceTo(start) > 2, 'walking stopped in overhead view');
    assert.ok(controls.position.clone().project(beforeCamera).y > projection.y, 'forward did not move upward on screen');
    wheel(canvas, 600);
    assert.ok(controls.state.followDistance > 45, 'overview could not zoom further');
    key('keydown', 'KeyB'); key('keyup', 'KeyB');
    assert.equal(controls.state.groundOverview, false);
    assert.equal(controls.state.pitch, previous.pitch);
    assert.equal(controls.state.followDistance, previous.distance);
    assert.equal(controls.state.view, previous.view);
  }
});

test('ground overview survives observation and restores the walking camera for flight or vehicles', () => {
  for (const next of ['flight', 'drive', 'bike']) {
    const { controls, camera } = controlFixture();
    controls.state.pitch = -0.31;
    controls.state.followDistance = 11;
    if (next === 'bike') controls.position.set(10.3, 1.7, 30);
    assert.equal(controls.toggleFlightOverview(), true);
    controls.update(0);
    assert.equal(controls.toggleObservation(), true);
    controls.update(0);
    assert.equal(controls.toggleObservation(), true);
    assert.equal(controls.state.groundOverview, true, 'returning from observation lost the overhead view');
    controls.update(0);
    assert.ok(camera.getWorldDirection(new THREE.Vector3()).y < -0.999);
    if (next === 'flight') {
      assert.equal(controls.toggleFlight(), true);
      assert.equal(controls.state.groundOverview, false);
      assert.equal(controls.state.pitch, -0.31);
      assert.equal(controls.state.followDistance, 11);
      assert.equal(controls.toggleFlight(), true);
    } else {
      assert.equal(controls.toggleDrive(), true);
      assert.equal(controls.state.mode, next);
      assert.equal(controls.state.groundOverview, false);
      assert.equal(controls.toggleFlightOverview(), true);
      assert.equal(controls.state.groundOverview, true);
      controls.toggleDrive();
      for (let i = 0; i < 60 && controls.state.mode !== 'walk'; i += 1) controls.update(0.05);
    }
    assert.equal(controls.state.mode, 'walk');
    assert.equal(controls.state.groundOverview, false);
    assert.equal(controls.state.pitch, -0.31);
    assert.equal(controls.state.followDistance, 11);
    assert.equal(controls.state.view, 'third');
  }
});

test('ground overview keeps wide distances and restores the view when switching to first person', () => {
  const { controls } = controlFixture();
  controls.state.pitch = -0.42;
  controls.state.followDistance = 72;
  controls.toggleFlightOverview();
  assert.equal(controls.state.followDistance, 72);
  controls.toggleView();
  assert.equal(controls.state.groundOverview, false);
  assert.equal(controls.state.pitch, -0.42);
  assert.equal(controls.state.followDistance, 72);
  assert.equal(controls.state.view, 'first');
});

test('walking observation travel preserves or replaces the ground overview as appropriate', () => {
  for (const changedPitch of [false, true]) {
    const { controls } = controlFixture();
    controls.state.pitch = -0.31;
    controls.state.followDistance = 11;
    controls.toggleFlightOverview();
    controls.update(0);
    controls.toggleObservation();
    if (changedPitch) {
      key('keydown', 'KeyI'); controls.update(0.05); key('keyup', 'KeyI');
    }
    const observerPitch = controls.state.pitch;
    assert.equal(controls.travelToObservation(), true);
    assert.equal(controls.state.groundOverview, !changedPitch);
    assert.equal(controls.state.pitch, observerPitch);
    if (!changedPitch) controls.toggleFlightOverview();
    else { controls.toggleFlightOverview(); controls.toggleFlightOverview(); }
    assert.equal(controls.state.pitch, changedPitch ? observerPitch : -0.31);
    assert.equal(controls.state.followDistance, changedPitch ? 45 : 11);
  }
});

test('manual tilt exits ground overview without overriding the chosen angle', () => {
  const { controls } = controlFixture();
  controls.toggleFlightOverview();
  key('keydown', 'KeyI'); controls.update(0.05); key('keyup', 'KeyI');
  assert.equal(controls.state.groundOverview, false);
  const pitch = controls.state.pitch, distance = controls.state.followDistance;
  controls.toggleFlightOverview(); controls.toggleFlightOverview();
  assert.equal(controls.state.pitch, pitch);
  assert.equal(controls.state.followDistance, distance);
});

test('manual camera movement or flight mode selection exits overview without discarding the new choice', () => {
  for (const pointerType of ['mouse', 'touch']) {
    const { canvas, controls } = controlFixture(pointerType === 'touch');
    const point = (target, type, x, y) => {
      const event = new Event(type);
      Object.assign(event, { pointerId: 1, pointerType, clientX: x, clientY: y });
      target.dispatchEvent(event);
    };
    controls.toggleFlight();
    controls.toggleFlightOverview();
    point(canvas, 'pointerdown', 100, 100);
    point(window, 'pointermove', 140, 100);
    assert.equal(controls.state.flightOverview, true, 'turning horizontally exited overview');
    point(window, 'pointermove', 140, 110);
    assert.equal(controls.state.flightOverview, true, 'movement clamped at the lower pitch exited overview');
    point(window, 'pointermove', 140, 50);
    point(window, 'pointerup', 140, 50);
    assert.equal(controls.state.flightOverview, false, `${pointerType} pitch change left overview selected`);
    assert.equal(controls.state.horizontalFlight, true, 'manual pitch change discarded horizontal movement');
    const chosenPitch = controls.state.pitch;
    controls.toggleFlightOverview();
    controls.toggleFlightOverview();
    assert.equal(controls.state.pitch, chosenPitch, 'overview did not restore the manually chosen pitch');
    assert.equal(controls.state.horizontalFlight, true);

    controls.toggleFlightOverview();
    key('keydown', 'KeyH'); key('keyup', 'KeyH');
    assert.equal(controls.state.flightOverview, false, 'flight mode change left overview selected');
    assert.equal(controls.state.horizontalFlight, false, 'explicit flight mode change was discarded');
    const selectedPitch = controls.state.pitch;
    controls.toggleFlightOverview();
    controls.toggleFlightOverview();
    assert.equal(controls.state.pitch, selectedPitch);
    assert.equal(controls.state.horizontalFlight, false);
  }
});

test('flight speed and third-person distance can be adjusted independently with mouse and touch', () => {
  const { canvas, controls } = controlFixture(true);
  controls.toggleFlight();
  controls.toggleView();
  const initialSpeed = controls.state.flySpeed, initialDistance = controls.state.followDistance;
  wheel(canvas, 100, 0, true);
  assert.ok(controls.state.followDistance > initialDistance);
  assert.equal(controls.state.flySpeed, initialSpeed);
  const horizontal = new Event('wheel', { cancelable: true });
  Object.assign(horizontal, { deltaX: 100, deltaY: 0, deltaMode: 0, shiftKey: true });
  const beforeHorizontal = controls.state.followDistance;
  canvas.dispatchEvent(horizontal);
  assert.ok(controls.state.followDistance > beforeHorizontal, 'shifted horizontal wheel input did not zoom the camera');
  assert.equal(controls.state.flySpeed, initialSpeed);
  const distance = controls.state.followDistance;
  pointer(canvas, 'pointerdown', 1, 0, 0);
  pointer(canvas, 'pointerdown', 2, 100, 0);
  pointer(window, 'pointermove', 2, 200, 0);
  assert.ok(controls.state.followDistance < distance);
  assert.equal(controls.state.flySpeed, initialSpeed);
  pointer(window, 'pointerup', 1, 0, 0);
  pointer(window, 'pointerup', 2, 200, 0);
  controls.adjustPerspective(1);
  assert.ok(controls.state.flySpeed > initialSpeed, 'touch speed buttons stopped changing flight speed');
  controls.toggleView();
  const speed = controls.state.flySpeed;
  pointer(canvas, 'pointerdown', 3, 0, 0);
  pointer(canvas, 'pointerdown', 4, 100, 0);
  pointer(window, 'pointermove', 4, 200, 0);
  assert.ok(controls.state.flySpeed > speed, 'pinching in first-person flight did not adjust speed');
  pointer(window, 'pointerup', 3, 0, 0);
  pointer(window, 'pointerup', 4, 200, 0);
});

test('keyboard adjusts camera distance and flight speed independently while moving', () => {
  const { controls, camera } = controlFixture();
  const walkDistance = controls.state.followDistance, walkStart = controls.position.clone();
  key('keydown', 'KeyW');
  assert.equal(key('keydown', 'BracketRight').defaultPrevented, true);
  controls.update(0.1);
  key('keyup', 'KeyW');
  assert.ok(controls.state.followDistance > walkDistance, 'the keyboard did not widen the walking view');
  assert.ok(controls.position.distanceTo(walkStart) > 0.4, 'zoom stopped walking');

  controls.toggleFlight(); controls.toggleView();
  controls.position.set(0, 50, 0); controls.state.pitch = 0;
  const flightDistance = controls.state.followDistance, speed = controls.state.flySpeed;
  key('keydown', 'KeyW'); controls.update(0.1);
  const firstStep = -controls.position.z;
  assert.equal(key('keydown', 'Equal').defaultPrevented, true);
  controls.update(0.1);
  const secondStep = -controls.position.z - firstStep;
  key('keyup', 'KeyW');
  assert.ok(secondStep > firstStep * 1.2, 'keyboard speed adjustment did not affect flight');
  assert.equal(controls.state.followDistance, flightDistance, 'speed adjustment changed camera distance');
  const faster = controls.state.flySpeed;
  key('keydown', 'BracketLeft');
  assert.ok(controls.state.followDistance < flightDistance, 'keyboard did not move the flight camera closer');
  assert.equal(controls.state.flySpeed, faster, 'camera adjustment changed flight speed');
  const browserShortcut = new Event('keydown', { cancelable: true });
  Object.assign(browserShortcut, { code: 'BracketLeft', metaKey: true });
  const beforeShortcut = controls.state.followDistance;
  window.dispatchEvent(browserShortcut);
  assert.equal(browserShortcut.defaultPrevented, false, 'a browser shortcut was intercepted');
  assert.equal(controls.state.followDistance, beforeShortcut);
  key('keydown', 'NumpadSubtract');
  assert.ok(Math.abs(controls.state.flySpeed - speed) < 1e-8, 'numeric keypad did not reduce flight speed');

  controls.update(0); controls.toggleObservation();
  const observedPosition = camera.position.clone(), observerSpeed = controls.state.observeSpeed;
  assert.equal(key('keydown', 'BracketRight').defaultPrevented, false, 'observation consumed a follow-camera shortcut');
  key('keydown', 'NumpadAdd');
  assert.ok(controls.state.observeSpeed > observerSpeed, 'numeric keypad did not increase observation speed');
  assert.ok(Math.abs(controls.state.flySpeed - speed) < 1e-8, 'observation changed the saved flight speed');
  assert.ok(camera.position.distanceTo(observedPosition) < 1e-8, 'adjusting speed moved the observer');
  controls.clearInput(); controls.state.started = false;
  const pausedSpeed = controls.state.observeSpeed;
  assert.equal(key('keydown', 'Minus').defaultPrevented, false);
  assert.equal(controls.state.observeSpeed, pausedSpeed, 'a map or dialog changed the camera speed');
});

test('mouse look reaches a near-vertical overhead view without invalid camera orientation', () => {
  const { canvas, camera, controls } = controlFixture();
  const down = new Event('pointerdown');
  Object.assign(down, { pointerId: 1, pointerType: 'mouse', clientX: 0, clientY: 0 });
  canvas.dispatchEvent(down);
  const move = new Event('pointermove');
  Object.assign(move, { pointerId: 1, pointerType: 'mouse', clientX: 0, clientY: 2000 });
  window.dispatchEvent(move);
  assert.ok(controls.state.pitch < -1.54, 'the camera could not look nearly straight down');
  controls.update(0.05);
  assert.ok(camera.quaternion.toArray().every(Number.isFinite));
  controls.toggleView();
  controls.update(0.05);
  assert.ok(camera.quaternion.toArray().every(Number.isFinite));
});

test('water and pedestrians do not pull the third-person camera close while still blocking the player', () => {
  for (const kind of ['water', 'pedestrian']) {
    globalThis.window = new Surface();
    window.innerHeight = 800;
    globalThis.document = { pointerLockElement: null };
    globalThis.matchMedia = () => ({ matches: false });
    const block = { minX: 1, maxX: 10, minZ: -10, maxZ: 10, kind };
    const city = { hour: 12, limit: 1000, obstacles: kind === 'water' ? [block] : [], pedestrianObstacles: kind === 'pedestrian' ? [block] : [],
      traffic: { vehicles: [] }, railService: { tryBoard: () => null }, busService: { tryBoard: () => null }, lifts: [{ interact: () => null }], basketball: { interact: () => null, drop: () => {} }, lightArt: { interact: () => null }, arcade: { interact: () => null }, showroom: { interact: () => null }, library: { interact: () => null }, groundHeight: () => 0,
      addDynamicObstacle(box) { this.obstacles.push(box); } };
    const camera = new THREE.PerspectiveCamera(), start = new Surface(), scene = new THREE.Scene();
    camera.position.set(4, 1.7, 35);
    const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
    start.dispatchEvent(new Event('click'));
    controls.position.set(0, 1.7, 0);
    controls.state.yaw = Math.PI / 2;
    controls.update(0);
    assert.ok(camera.position.x > 6, `${kind} unnecessarily clipped the camera`);
    const down = new Event('keydown');
    Object.defineProperty(down, 'code', { value: 'KeyS' });
    window.dispatchEvent(down);
    for (let i = 0; i < 20; i += 1) controls.update(0.05);
    assert.ok(controls.position.x <= 0.66 + 1e-8, `${kind} stopped blocking the player`);
  }
});

test('solid walls and other vehicles continue to block the third-person camera', () => {
  for (const kind of ['building', 'vehicle']) {
    globalThis.window = new Surface();
    window.innerHeight = 800;
    globalThis.document = { pointerLockElement: null };
    globalThis.matchMedia = () => ({ matches: false });
    const block = { minX: 1, maxX: 10, minZ: -10, maxZ: 10, kind };
    const city = { hour: 12, limit: 1000, obstacles: [block], pedestrianObstacles: [], traffic: { vehicles: [] },
      railService: { tryBoard: () => null }, busService: { tryBoard: () => null }, lifts: [{ interact: () => null }], basketball: { interact: () => null, drop: () => {} }, lightArt: { interact: () => null }, arcade: { interact: () => null }, showroom: { interact: () => null }, library: { interact: () => null }, groundHeight: () => 0,
      addDynamicObstacle(box) { this.obstacles.push(box); } };
    const camera = new THREE.PerspectiveCamera(), start = new Surface(), scene = new THREE.Scene();
    camera.position.set(4, 1.7, 35);
    const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick: new Surface(), knob: new Surface() });
    start.dispatchEvent(new Event('click'));
    controls.position.set(0, 1.7, 0);
    controls.state.yaw = Math.PI / 2;
    controls.update(0);
    assert.ok(camera.position.x < 0.67, `${kind} did not clip the camera`);
    Object.assign(block, { minX: 9.5, maxX: 11, minZ: 30, maxZ: 40 });
    controls.position.set(4, 1.7, 35);
    assert.equal(controls.toggleDrive(), true, 'could not enter the parked player car');
    controls.state.yaw = Math.PI / 2;
    controls.update(0);
    assert.ok(camera.position.x < 9.17, `${kind} did not clip the driving camera`);
  }
});

function sightIsClear(camera, target, obstacles, limit = 100) {
  const distance = Math.hypot(camera.position.x - target.x, camera.position.z - target.z);
  const steps = Math.max(1, Math.ceil(distance / 0.005));
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    if (!isWalkable(target.x + (camera.position.x - target.x) * t, target.z + (camera.position.z - target.z) * t, obstacles, limit)) return false;
  }
  return true;
}

test('a car stopping close behind a stationary player keeps a clear third-person view', () => {
  for (const gap of [0.8, 1.8]) {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
    const obstacles = [], rig = createCameraRig(scene, camera, () => obstacles, 100, () => 0);
    const player = new THREE.Vector3(0, 1.7, 0);
    const state = { view: 'third', mode: 'walk', yaw: 0, pitch: -0.15, bodyYaw: 0, followDistance: 6.5 };
    rig.update(player, state, false, 1 / 60);
    obstacles.push({ minX: -1.1, maxX: 1.1, minZ: gap, maxZ: 5, kind: 'vehicle' });
    for (let frame = 0; frame < 60; frame += 1) {
      rig.update(player, state, false, 1 / 60);
      assert.ok(sightIsClear(camera, player, obstacles), `camera crossed the car at frame ${frame}`);
    }
    const avatar = scene.getObjectByName('city explorer');
    assert.equal(avatar.visible, true, 'the stopped car made the avatar disappear');
    assert.ok(camera.position.distanceTo(player) > 2, 'the camera remained uncomfortably close to the player');
    const expected = new THREE.Vector3(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
    const direction = camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
    assert.ok(direction.dot(expected) > 0.99, 'movement direction no longer matches the visible camera');
  }
});

test('a confined camera stays clear and does not rotate endlessly without a useful view', () => {
  const walls = [
    { minX: -5, maxX: 5, minZ: 0.65, maxZ: 2 },
    { minX: -5, maxX: 5, minZ: -2, maxZ: -0.65 },
    { minX: 0.65, maxX: 2, minZ: -5, maxZ: 5 },
    { minX: -2, maxX: -0.65, minZ: -5, maxZ: 5 },
  ];
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const rig = createCameraRig(scene, camera, () => walls, 100, () => 0);
  const player = new THREE.Vector3(0, 1.7, 0);
  const state = { view: 'third', mode: 'walk', yaw: 0, pitch: -0.15, bodyYaw: 0, followDistance: 6.5 };
  for (let frame = 0; frame < 60; frame += 1) {
    rig.update(player, state, false, 1 / 60);
    assert.ok(sightIsClear(camera, player, walls), `camera crossed a wall at frame ${frame}`);
    assert.ok(Math.abs(state.yaw) < 1e-6, 'camera turned despite all alternate views being blocked');
  }
});

test('a smoothly turning third-person camera keeps sight of the player around a corner', () => {
  const wall = { minX: 1.9, maxX: 3.1, minZ: 1.9, maxZ: 3.1 };
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const rig = createCameraRig(scene, camera, () => [wall], 100, () => 0);
  const player = new THREE.Vector3(0, 1.7, 0);
  const state = { view: 'third', mode: 'walk', yaw: 0, pitch: -0.15, bodyYaw: 0, followDistance: 6.5 };
  rig.update(player, state, false, 1 / 60);
  state.yaw = Math.PI / 2;
  for (let frame = 0; frame < 30; frame += 1) {
    rig.update(player, state, false, 1 / 60);
    assert.ok(sightIsClear(camera, player, [wall]), `view crosses a wall on frame ${frame}`);
  }
});

test('a new obstacle moves the camera in front of it immediately', () => {
  const obstacles = [], scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const rig = createCameraRig(scene, camera, () => obstacles, 100, () => 0);
  const player = new THREE.Vector3(0, 1.7, 0);
  const state = { view: 'third', mode: 'walk', yaw: 0, pitch: -0.15, bodyYaw: 0, followDistance: 6.5 };
  rig.update(player, state, false, 1 / 60);
  obstacles.push({ minX: -2, maxX: 2, minZ: 2, maxZ: 3 });
  rig.update(player, state, false, 1 / 60);
  assert.ok(sightIsClear(camera, player, obstacles));
});

test('a far third-person camera does not pass through a wall outside the player spatial cell', () => {
  const wall = { minX: 230, maxX: 231, minZ: -2, maxZ: 2 };
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const rig = createCameraRig(scene, camera, createSpatialIndex([wall]), 1000, () => 0);
  const player = new THREE.Vector3(20, 1.7, 0);
  const state = { view: 'third', mode: 'walk', yaw: Math.PI / 2, pitch: -0.15, bodyYaw: 0, followDistance: 300 };
  rig.update(player, state, false, 0);
  assert.ok(camera.position.x < wall.minX - 0.34, 'long camera passed through a wall outside the local query');
  assert.ok(camera.position.x > 200 && sightIsClear(camera, player, [wall], 1000), 'the camera did not reach the remote wall');
});

test('third-person flight keeps its camera within the map at the boundary', () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const rig = createCameraRig(scene, camera, () => [], 100, () => 0);
  const player = new THREE.Vector3(99, 10, 0);
  const state = { view: 'third', mode: 'fly', yaw: Math.PI / 2, pitch: 0, bodyYaw: 0, followDistance: 32 };
  rig.update(player, state, false, 0);
  assert.ok(camera.position.x <= 100 && camera.position.x >= -100);
});

test('the camera can look over a low railing while a full-height wall still occludes it', () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const rail = { minX: 2.85, maxX: 3.15, minZ: -10, maxZ: 10, kind: 'landmark', cameraMaxY: 1.2 };
  const obstacles = [rail], rig = createCameraRig(scene, camera, () => obstacles, 100, () => 0);
  const player = new THREE.Vector3(0, 1.86, 0);
  const state = { view: 'third', mode: 'walk', yaw: Math.PI / 2, pitch: -0.15, bodyYaw: 0, followDistance: 6.5 };
  rig.update(player, state, false, 0);
  assert.ok(camera.position.x > 6, 'low rail unnecessarily moved the camera towards the player');
  assert.equal(isWalkable(3, 0, obstacles, 100), false, 'low rail must still block the player');
  delete rail.cameraMaxY;
  rig.reset();
  rig.update(player, state, false, 0);
  assert.ok(camera.position.x < 2.52, 'full-height wall did not block the camera');
});

test('a descending camera still stops when it reaches the height of a low railing', () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const rail = { minX: 2.2, maxX: 4, minZ: -10, maxZ: 10, kind: 'landmark', cameraMaxY: 1.2 };
  const rig = createCameraRig(scene, camera, () => [rail], 100, () => 0);
  const player = new THREE.Vector3(0, 3.6, 0);
  const state = { view: 'third', mode: 'walk', yaw: Math.PI / 2, pitch: 0.5, bodyYaw: 0, followDistance: 6.5 };
  rig.update(player, state, false, 0);
  assert.ok(camera.position.x > 2.2 && camera.position.x < 4.34, 'camera passed through the rail while descending');
  assert.ok(camera.position.y >= 1.2 + 0.1 - 0.01, 'camera clipped into the low rail');
});

test('the camera does not see through a narrowly grazed building corner', () => {
  const wall = { minX: 1.3731669, maxX: 5.38094696, minZ: -8.59041286, maxZ: -4.70479498 };
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const rig = createCameraRig(scene, camera, () => [wall], 100, () => 0);
  const player = new THREE.Vector3(0, 1.7, 0);
  const state = { view: 'third', mode: 'walk', yaw: 2.24194156, pitch: -0.15, bodyYaw: 0, followDistance: 18 };
  rig.update(player, state, false, 1 / 60);
  assert.ok(sightIsClear(camera, player, [wall]));
});

test('the camera remains usable when a wall is very close behind the player', () => {
  const wall = { minX: -1, maxX: 1, minZ: 0.36, maxZ: 2 };
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const rig = createCameraRig(scene, camera, () => [wall], 100, () => 0);
  const player = new THREE.Vector3(0, 1.7, 0);
  const state = { view: 'third', mode: 'walk', yaw: 0, pitch: -0.15, bodyYaw: 0, followDistance: 6.5 };
  rig.update(player, state, false, 1 / 60);
  assert.ok(isWalkable(camera.position.x, camera.position.z, [wall], 100));
  assert.ok(camera.quaternion.toArray().every(Number.isFinite));
  assert.ok(sightIsClear(camera, player, [wall]));
});

test('smoothing does not move the camera beneath rising terrain', () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const groundAt = (x) => x > 1 ? 4 : 0;
  const rig = createCameraRig(scene, camera, () => [], 100, groundAt);
  const player = new THREE.Vector3(0, 1.7, 0);
  const state = { view: 'third', mode: 'walk', yaw: 0, pitch: -0.15, bodyYaw: 0, followDistance: 6.5 };
  rig.update(player, state, false, 1 / 60);
  state.yaw = Math.PI / 2;
  for (let frame = 0; frame < 20; frame += 1) {
    rig.update(player, state, false, 1 / 60);
    assert.ok(camera.position.y >= groundAt(camera.position.x) + 0.3);
  }
});

test('a walker blocked by a vehicle receives a hint that clears after retreat or departure', () => {
  function blocked(kind, notice = '') {
    const fixture = controlFixture();
    fixture.controls.position.set(0, 1.7, -0.15);
    fixture.controls.state.yaw = 0;
    fixture.controls.state.driveNotice = notice;
    fixture.city.obstacles.push({ minX: -1, maxX: 1, minZ: -5, maxZ: -0.5, kind });
    key('keydown', 'KeyW');
    for (let frame = 0; frame < 10; frame += 1) fixture.controls.update(0.05);
    assert.equal(fixture.controls.state.driveNotice, notice, 'a brief obstruction should not interrupt the player');
    for (let frame = 0; frame < 20; frame += 1) fixture.controls.update(0.05);
    key('keyup', 'KeyW');
    return fixture;
  }
  const vehicle = blocked('vehicle');
  assert.ok(vehicle.controls.state.driveNotice, 'the player received no guidance while blocked by a vehicle');
  vehicle.controls.update(0.05);
  assert.ok(vehicle.controls.state.driveNotice, 'the guidance disappeared as soon as the player released movement');
  key('keydown', 'KeyS'); vehicle.controls.update(0.2); key('keyup', 'KeyS');
  assert.equal(vehicle.controls.state.driveNotice, '', 'the guidance did not clear after the player retreated');

  const departing = blocked('vehicle');
  assert.ok(departing.controls.state.driveNotice);
  departing.city.obstacles.splice(0, departing.city.obstacles.length);
  departing.controls.update(0.05);
  assert.equal(departing.controls.state.driveNotice, '', 'the guidance did not clear after the vehicle departed');

  const wall = blocked('building');
  assert.equal(wall.controls.state.driveNotice, '', 'a wall was mistaken for traffic');
  const feedback = blocked('vehicle', 'existing interaction');
  assert.equal(feedback.controls.state.driveNotice, 'existing interaction', 'traffic guidance replaced an existing interaction');
});

for (const reason of ['wall', 'lower vehicle', 'missing ground']) {
  test(`traffic guidance is not shown when ${reason} prevents walking`, () => {
    const { controls, city } = controlFixture();
    controls.position.set(0, reason === 'lower vehicle' ? 6.7 : 1.7, -0.15);
    controls.state.yaw = 0;
    city.groundHeight = (_x, z) => reason === 'lower vehicle' ? 5 : reason === 'missing ground' && z < -0.3 ? null : 0;
    city.obstacles.push({ minX: -1, maxX: 1, minZ: -5, maxZ: -0.5, kind: 'vehicle', walkMaxY: reason === 'lower vehicle' ? 2 : 8 });
    if (reason !== 'missing ground') city.obstacles.push({ minX: -1, maxX: 1, minZ: -5, maxZ: -0.5, kind: 'building' });
    key('keydown', 'KeyW');
    for (let frame = 0; frame < 30; frame += 1) controls.update(0.05);
    key('keyup', 'KeyW');
    assert.equal(controls.state.driveNotice, '', `${reason} incorrectly produced vehicle guidance`);
  });
}
