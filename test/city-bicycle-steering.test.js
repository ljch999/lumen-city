import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createBicycle } from '../src/city/bicycle.js';
import { createControls } from '../src/city/controls.js';
import { RIDE_RIGS } from '../src/standing-ride/ride-rig.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();

class Surface extends EventTarget {
  style = {};
  hidden = false;
  querySelector() { return { textContent: '' }; }
  setPointerCapture() {}
}

function cityFixture() {
  const scene = new THREE.Scene(), obstacles = [];
  const city = { hour: 12, limit: 1000, obstacles, pedestrianObstacles: [], traffic: { vehicles: [] },
    railService: { tryBoard: () => null }, busService: { tryBoard: () => null }, lifts: [{ interact: () => null }],
    basketball: { interact: () => null, drop: () => {} }, lightArt: { interact: () => null }, arcade: { interact: () => null }, showroom: { interact: () => null }, library: { interact: () => null },
    groundHeight: () => 0, addDynamicObstacle(box) { obstacles.push(box); } };
  return { scene, city };
}

function key(type, code) {
  const event = new Event(type, { cancelable: true });
  Object.defineProperty(event, 'code', { value: code });
  window.dispatchEvent(event);
}

test('the front wheel and handlebars steer together, including while stationary, and straighten after release', () => {
  const { scene, city } = cityFixture(), bike = createBicycle(scene, city, city.groundHeight);
  assert.equal(bike.enter({ x: 10, y: 1.7, z: 30 }).ok, true);
  const front = bike.group.getObjectByName('ride-bicycle-wheel-front');
  const rear = bike.group.getObjectByName('ride-bicycle-wheel-rear');
  const grips = bike.group.getObjectByName('ride-bicycle-grips');
  const axis = (object) => new THREE.Vector3(0, 0, 1).transformDirection(object.matrixWorld);
  bike.group.updateMatrixWorld(true);
  const axle = front.getWorldPosition(new THREE.Vector3());
  for (let i = 0; i < 20; i += 1) bike.update(0.05, 0, 1, false);
  bike.group.updateMatrixWorld(true);
  assert.ok(front.getWorldPosition(new THREE.Vector3()).distanceTo(axle) < 1e-6, 'steering moved the front axle off the fork axis');
  assert.ok(axis(front).dot(axis(rear)) < 0.97, 'the stationary front wheel did not steer');
  assert.ok(new THREE.Vector3().crossVectors(axis(rear), axis(front)).y < -0.1, 'the front wheel steered opposite to the right input');
  assert.ok(axis(front).dot(axis(grips)) > 0.999, 'the handlebars and front wheel point in different directions');
  for (let i = 0; i < 20; i += 1) bike.update(0.05, 1, -1, false);
  bike.group.updateMatrixWorld(true);
  assert.ok(new THREE.Vector3().crossVectors(axis(rear), axis(front)).y > 0.1, 'the front wheel did not follow left steering while riding');
  assert.ok(axis(front).dot(axis(grips)) > 0.999, 'the spinning front wheel drifted away from the handlebars');
  for (let i = 0; i < 80; i += 1) bike.update(0.05, 0, 0, false, true);
  bike.group.updateMatrixWorld(true);
  assert.ok(axis(front).dot(axis(rear)) > 0.999, 'the front wheel did not straighten after releasing steering');
  assert.equal(bike.park(), true);
});

test('the cyclist keeps both hands on the turning handlebars while riding across a slope', () => {
  globalThis.window = new Surface(); window.innerHeight = 800;
  globalThis.document = { pointerLockElement: null };
  globalThis.matchMedia = () => ({ matches: false });
  const { scene, city } = cityFixture(), camera = new THREE.PerspectiveCamera(), start = new Surface();
  const joystick = new Surface(); joystick.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 });
  camera.position.set(4, 1.7, 35);
  const controls = createControls({ canvas: new Surface(), camera, scene, city, intro: new Surface(), start, hud: new Surface(),
    touchControls: new Surface(), joystick, knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  const bike = controls.bicycle;
  controls.position.set(10.3, 1.7, 30);
  assert.equal(controls.toggleDrive(), true);
  city.groundHeight = (x, z) => 0.12 * (x - 11.5) + 0.16 * (30 - z);
  const avatar = scene.getObjectByName('city explorer'), grip = bike.group.getObjectByName('ride-bicycle-grips');
  const spec = RIDE_RIGS.tall.bike;
  let greatestGap = 0;
  key('keydown', 'KeyW');
  for (const direction of ['KeyD', 'KeyA']) {
    key('keydown', direction);
    for (let i = 0; i < 30; i += 1) {
      controls.update(0.05);
      scene.updateMatrixWorld(true);
      for (const [side, name] of [[-1, 'hand_l'], [1, 'hand_r']]) {
        const target = grip.localToWorld(new THREE.Vector3(...spec.grip.point, side * spec.grip.z));
        const hand = avatar.getObjectByName(name).getWorldPosition(new THREE.Vector3());
        greatestGap = Math.max(greatestGap, hand.distanceTo(target));
      }
    }
    key('keyup', direction);
  }
  key('keyup', 'KeyW');
  assert.ok(greatestGap < 0.08, `a hand left the moving grip by ${greatestGap.toFixed(3)} m`);
});
