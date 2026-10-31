import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { preloadTestAvatar } from './character-fixture.js';
import { createCameraRig } from '../src/city/camera.js';
import { createTrafficDriver, createTrafficDrivers } from '../src/city/vehicle-driver.js';
import { createTrafficVehicle } from '../src/city/traffic-vehicles.js';

await preloadTestAvatar();

for (const serviceVan of [false, true]) test(`the player occupies the ${serviceVan ? 'service van' : 'car'} seat and returns to walking`, () => {
  const scene = new THREE.Scene(), group = new THREE.Group(), camera = new THREE.PerspectiveCamera(65, 1, 0.1, 300);
  group.position.set(10, 3, 20); group.rotation.set(0.2, 0.7, -0.1, 'YXZ'); group.scale.set(0.94, 1.05, 0.88);
  group.userData.serviceVan = serviceVan; scene.add(group);
  const vehicle = { group, heading: 0.7, steeringAngle: 0 };
  const rig = createCameraRig(scene, camera, () => [], 100, () => 0, vehicle);
  const state = { mode: 'drive', view: 'third', yaw: 0.7, pitch: -0.18, bodyYaw: 0, observing: false, followDistance: 6.5 };
  const position = group.localToWorld(new THREE.Vector3(0, 1.25, 0));
  rig.update(position, state, false, 0.05); scene.updateMatrixWorld(true);
  const avatar = scene.getObjectByName('city explorer'), y = serviceVan ? 0.1 : 0, z = serviceVan ? -0.6 : 0;
  assert.ok(avatar.visible, 'the third-person driver disappeared');
  assert.ok(group.worldToLocal(avatar.position.clone()).distanceTo(new THREE.Vector3(-0.34, y, 0.1 + z)) < 1e-6, 'the driver left the vehicle seat');
  assert.ok(avatar.getWorldQuaternion(new THREE.Quaternion()).angleTo(group.getWorldQuaternion(new THREE.Quaternion())) < 1e-6, 'the driver did not follow the vehicle tilt');
  const hands = ['hand_l', 'hand_r'].map((name) => group.worldToLocal(avatar.getObjectByName(name).getWorldPosition(new THREE.Vector3())));
  for (let index = 0; index < 2; index += 1) {
    const wheel = new THREE.Vector3(-0.34 + (index ? 0.11 : -0.11), 1.1 + y, -0.46 + z);
    assert.ok(hands[index].distanceTo(wheel) < 0.05, 'the driver hand missed the steering wheel');
  }
  for (const angle of [-0.9, 0.9]) {
    vehicle.steeringAngle = angle;
    rig.update(position, state, false, 0.05); scene.updateMatrixWorld(true);
    for (const [index, name] of ['hand_l', 'hand_r'].entries()) {
      const grip = new THREE.Vector3(index ? 0.11 : -0.11, 0, 0).applyEuler(new THREE.Euler(-0.18, 0, angle));
      grip.add(new THREE.Vector3(-0.34, 1.1 + y, -0.46 + z));
      const hand = group.worldToLocal(avatar.getObjectByName(name).getWorldPosition(new THREE.Vector3()));
      assert.ok(hand.distanceTo(grip) < 0.05, `the ${name} did not follow the steering wheel`);
    }
  }
  for (const name of ['skin', 'short01']) {
    const mesh = avatar.getObjectByName(name), vertex = new THREE.Vector3();
    let top = -Infinity;
    for (let i = 0; i < mesh.geometry.attributes.position.count; i += 1) {
      mesh.getVertexPosition(i, vertex).applyMatrix4(mesh.matrixWorld);
      group.worldToLocal(vertex);
      top = Math.max(top, vertex.y);
    }
    assert.ok(top < (serviceVan ? 1.54 : 1.46), `${name} pierced the roof: ${top}`);
  }
  state.view = 'first'; rig.update(position, state, false, 0.05);
  assert.equal(avatar.visible, false, 'the driver model obstructed first-person view');
  assert.ok(group.worldToLocal(camera.position.clone()).distanceTo(new THREE.Vector3(-0.34, 1.25 + y, 0.1 + z)) < 1e-6);
  state.observing = true; rig.update(position, state, false, 0.05);
  scene.updateMatrixWorld(true);
  const headPosition = avatar.getObjectByName('head').getWorldPosition(new THREE.Vector3());
  assert.ok(camera.position.distanceTo(headPosition) < 0.2, 'the test camera was not close to the driver');
  assert.equal(avatar.visible, false, 'the driver obstructed the nearby observer');
  camera.position.copy(group.localToWorld(new THREE.Vector3(-0.34, 1.25 + y, 6.1 + z)));
  rig.update(position, state, false, 0.05);
  assert.equal(avatar.visible, true, 'the driver did not reappear when the observer moved outside the vehicle');
  assert.ok(group.worldToLocal(avatar.position.clone()).distanceTo(new THREE.Vector3(-0.34, y, 0.1 + z)) < 1e-6, 'the observing driver left the vehicle seat');
  state.observing = false; state.mode = 'walk'; state.view = 'third';
  const walking = new THREE.Vector3(12, 1.7, 20);
  rig.update(walking, state, false, 0.05); scene.updateMatrixWorld(true);
  assert.ok(avatar.position.distanceTo(new THREE.Vector3(12, 0, 20)) < 1e-6);
  assert.ok(avatar.scale.distanceTo(new THREE.Vector3(1, 1, 1)) < 1e-6, 'vehicle scale carried into walking');
  assert.ok(avatar.getObjectByName('pelvis').getWorldPosition(new THREE.Vector3()).y > 0.8, 'the player remained seated after leaving the car');
});

test('one nearby driver batch follows cars and excludes parked, controlled and distant vehicles', () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 1.5, 0);
  function car(id, x, type = 0) {
    const model = new THREE.Object3D(); model.position.set(x, 0, 0); model.rotation.set(0.15, 0.4, -0.08, 'YXZ'); model.scale.set(0.94, 1.05, 0.88); model.updateMatrix();
    return { id, vehicleType: type, model, visualFade: 1, wheelSteer: 0, parked: false, controlled: false };
  }
  const moving = car(1, 10), van = car(2, 20, 2), distant = car(3, 60), parked = car(4, 8), controlled = car(5, 9), bus = car(6, 11);
  parked.parked = true; controlled.parked = controlled.controlled = true; bus.role = 'bus';
  const drivers = createTrafficDrivers(scene, [moving, van, distant, parked, controlled, bus]);
  const mesh = scene.getObjectByName('traffic drivers');
  drivers.update(camera);
  assert.equal(mesh.count, 2, 'unoccupied or far-away vehicles displayed a driver');
  const matrix = new THREE.Matrix4(), expected = new THREE.Matrix4();
  mesh.getMatrixAt(0, matrix); assert.ok(matrix.elements.every((value, i) => Math.abs(value - moving.model.matrix.elements[i]) < 1e-6));
  mesh.getMatrixAt(1, matrix); expected.multiplyMatrices(van.model.matrix, new THREE.Matrix4().makeTranslation(0, 0.1, -0.6));
  assert.ok(matrix.elements.every((value, i) => Math.abs(value - expected.elements[i]) < 1e-6), 'van driver did not follow the cabin offset');
  moving.parked = moving.controlled = true; van.parked = true; drivers.update(camera);
  assert.equal(mesh.count, 0, 'a parked or player-controlled vehicle retained an NPC driver');
  moving.parked = moving.controlled = false; moving.model.position.x = 42; moving.model.updateMatrix(); drivers.update(camera);
  const fade = mesh.geometry.getAttribute('instanceFade').getX(0);
  assert.equal(mesh.count, 1); assert.ok(fade > 0 && fade < 1, 'a distant driver did not fade gradually');
});

for (const type of ['sedan', 'hatchback', 'service', 'suv', 'taxi']) test(`${type} has a visible driver through its front and side windows`, () => {
  const { body } = createTrafficVehicle(type), driver = createTrafficDriver(), scene = new THREE.Scene();
  const windows = body.children.find((part) => part.material.userData.vehicleGlass);
  assert.ok(windows && windows.material.transparent && windows.material.opacity > 0 && windows.material.opacity < 1, 'the driver is hidden behind opaque windows');
  const height = type === 'service' ? 0.1 : 0, shift = type === 'service' ? -0.6 : 0;
  driver.position.set(0, height, shift); scene.add(body, driver); scene.updateMatrixWorld(true);
  for (const [origin, direction] of [
    [new THREE.Vector3(-0.34, 1.31 + height, -3), new THREE.Vector3(0, 0, 1)],
    [new THREE.Vector3(-3, 1.31 + height, -0.02 + shift), new THREE.Vector3(1, 0, 0)],
  ]) {
    const ray = new THREE.Raycaster(origin, direction, 0, 4);
    const hits = ray.intersectObjects([body, driver], true).filter((hit) => hit.object === driver || hit.object.userData.vehiclePaint);
    assert.equal(hits[0]?.object, driver, `the ${type} body hides the driver behind a window`);
  }
});
