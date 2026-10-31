import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { preloadTestAvatar } from './character-fixture.js';
import { createCameraRig } from '../src/city/camera.js';
import { createDriving } from '../src/city/driving.js';
import { createTerracedParking, terracedParkingGround } from '../src/city/terraced-parking.js';

await preloadTestAvatar();

test('the driver keeps the same free-look direction relative to the cabin on slopes', () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const group = new THREE.Group(), vehicle = { group, heading: 0.7 };
  group.position.set(10, 3, 20);
  group.rotation.set(0, vehicle.heading, 0, 'YXZ');
  group.scale.set(0.94, 1.05, 0.88);
  scene.add(group);
  const rig = createCameraRig(scene, camera, () => [], 100, () => 0, vehicle);
  const position = new THREE.Vector3(10, 4.25, 20);
  const state = { mode: 'drive', view: 'first', yaw: 1.12, pitch: -0.18, bodyYaw: 0.7, observing: false };
  const localView = () => group.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(camera.quaternion);

  rig.update(position, state, false, 0);
  const flatView = localView();
  for (const [pitch, roll] of [[0.22, 0], [-0.17, 0.13], [0.08, -0.2]]) {
    group.rotation.set(pitch, vehicle.heading, roll, 'YXZ');
    rig.update(position, state, false, 0);
    assert.ok(localView().angleTo(flatView) < 1e-6, 'the driver view shifted relative to the cabin on a slope');
    const eye = group.worldToLocal(camera.position.clone());
    assert.ok(eye.distanceTo(new THREE.Vector3(-0.34, 1.25, 0.1)) < 1e-6, 'the camera moved away from the driver seat');
  }
  state.yaw += 0.35;
  state.pitch += 0.2;
  rig.update(position, state, false, 0);
  assert.ok(localView().angleTo(flatView) > 0.3, 'free look stopped responding while the vehicle was tilted');
});

test('the first-person view remains aligned while driving the parking ramp', (t) => {
  const originalDocument = globalThis.document;
  const context = new Proxy({}, { get: () => () => {}, set: () => true });
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  t.after(() => { if (originalDocument === undefined) delete globalThis.document; else globalThis.document = originalDocument; });
  const parking = createTerracedParking(), scene = new THREE.Scene();
  const obstacles = parking.colliders.map((box) => ({ ...box, minX: box.minX + 15, maxX: box.maxX + 15, minZ: box.minZ + 20, maxZ: box.maxZ + 20 }));
  const city = { hour: 12, limit: 100, obstacles, pedestrianObstacles: [], traffic: { vehicles: [] },
    nearbyObstacles: () => obstacles, addDynamicObstacle(box) { obstacles.push(box); } };
  const ground = (x, z) => terracedParkingGround(x - 15, z - 20) ?? 0;
  const driving = createDriving(scene, city, ground), camera = new THREE.PerspectiveCamera();
  assert.equal(driving.enter({ x: 4, y: 1.7, z: 35 }).ok, true);
  const rig = createCameraRig(scene, camera, () => [], 100, ground, driving);
  const state = { mode: 'drive', view: 'first', yaw: driving.heading, pitch: -0.18, bodyYaw: 0, observing: false };
  const localView = () => driving.group.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(camera.quaternion);
  const position = new THREE.Vector3().copy(driving.group.position).add(new THREE.Vector3(0, 1.25, 0));
  rig.update(position, state, false, 0);
  const initialView = localView();
  let greatestPitch = 0;
  for (let i = 0; i < 500 && driving.group.position.z - 20 > -7; i += 1) {
    driving.update(0.05, driving.speed < 2 ? 0.4 : 0, 0, false);
    position.copy(driving.group.position).add(new THREE.Vector3(0, 1.25, 0));
    state.yaw = driving.heading;
    rig.update(position, state, true, 0.05);
    greatestPitch = Math.max(greatestPitch, Math.abs(driving.group.rotation.x));
    assert.ok(localView().angleTo(initialView) < 1e-6, 'the camera drifted relative to the car while climbing');
  }
  assert.ok(greatestPitch > 0.1 && driving.group.position.y > 2.7, 'the test did not drive up the ramp');
  for (let i = 0; i < 100 && driving.heading > -1.45; i += 1) {
    state.yaw += driving.update(0.05, driving.speed < 2 ? 0.4 : 0, 1, false);
    position.copy(driving.group.position).add(new THREE.Vector3(0, 1.25, 0));
    rig.update(position, state, true, 0.05);
    assert.ok(localView().angleTo(initialView) < 1e-6, 'steering shifted the camera relative to the cabin');
  }
  assert.ok(driving.heading < -1.4, 'the test did not turn onto the upper deck');
});
