import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createControls } from '../src/city/controls.js';
import { isWalkable } from '../src/city/navigation.js';
import { createCentralTowerLift } from '../src/city/central-tower-lift.js';
import { preloadTestAvatar } from './character-fixture.js';

await preloadTestAvatar();

class Surface extends EventTarget {
  style = {};
  hidden = false;
  querySelector() { return { textContent: '' }; }
  setPointerCapture() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
}

function key(type, code) {
  const event = new Event(type, { cancelable: true });
  Object.defineProperty(event, 'code', { value: code });
  window.dispatchEvent(event);
}

function fixture(roof = false, exitingLift = false) {
  globalThis.window = new Surface();
  window.innerHeight = 720;
  globalThis.document = { pointerLockElement: null, createElement: () => ({ getContext: () => ({ fillRect() {}, fillText() {} }) }) };
  globalThis.matchMedia = () => ({ matches: false });
  const lamp = exitingLift
    ? { minX: 2.62, maxX: 3.18, minZ: -6.28, maxZ: -5.72, kind: 'streetlight', cameraMaxY: 6.2 }
    : { minX: -0.28, maxX: 0.28, minZ: 2.72, maxZ: 3.28, kind: 'streetlight', cameraMaxY: 6.2 };
  const lift = exitingLift ? createCentralTowerLift(0, 0) : null;
  const city = {
    hour: 12, limit: 1000, obstacles: [lamp], pedestrianObstacles: [], traffic: { vehicles: [] },
    cameraSlabs: roof ? [{ minX: -10, maxX: 10, minZ: -10, maxZ: 10, minY: 3, maxY: 3.2 }] : [],
    railService: { tryBoard: () => null }, busService: { tryBoard: () => null },
    lifts: [lift || { interact: () => null }],
    basketball: { interact: () => null, drop: () => {} }, lightArt: { interact: () => null },
    arcade: { interact: () => null }, showroom: { interact: () => null }, library: { interact: () => null }, groundHeight: () => 0,
    addDynamicObstacle(box) { this.obstacles.push(box); },
  };
  const camera = new THREE.PerspectiveCamera(65, 16 / 9), start = new Surface(), scene = new THREE.Scene(), joystick = new Surface(), canvas = new Surface();
  camera.position.set(exitingLift ? 2.9 : 0, 1.7, exitingLift ? -9.2 : 0);
  const controls = createControls({ canvas, camera, scene, city,
    intro: new Surface(), start, hud: new Surface(), touchControls: new Surface(), joystick, knob: new Surface() });
  start.dispatchEvent(new Event('click'));
  controls.update(0);
  return { controls, camera, lamp, scene, joystick, lift, canvas };
}

test('manual look and zoom remain under player control near a wall', () => {
  for (const input of ['keyboard', 'mouse', 'touch', 'wheel']) {
    const { controls, camera, lamp, canvas } = fixture();
    Object.assign(lamp, { minX: -10, maxX: 10, minZ: 0.7, maxZ: 0.9, kind: 'building', cameraMaxY: 5 });
    controls.state.yaw = 0;
    controls.state.pitch = 0;
    if (input === 'keyboard') {
      key('keydown', 'KeyL');
      for (let frame = 0; frame < 5; frame += 1) controls.update(0.05);
      key('keyup', 'KeyL');
      assert.ok(Math.abs(controls.state.yaw + 0.35) < 1e-6, 'wall avoidance overrode keyboard look');
    } else if (input === 'wheel') {
      const event = new Event('wheel', { cancelable: true });
      Object.assign(event, { deltaY: 200, deltaX: 0, deltaMode: 0, shiftKey: false });
      canvas.dispatchEvent(event);
      controls.update(0.05);
      assert.ok(controls.state.followDistance > 6.5, 'zoom did not change the requested distance');
      assert.ok(Math.abs(controls.state.yaw) < 1e-6, 'wall avoidance overrode zoom');
    } else {
      const pointer = (target, type, x) => {
        const event = new Event(type, { cancelable: true });
        Object.assign(event, { pointerId: 8, pointerType: input, clientX: x, clientY: 50 });
        target.dispatchEvent(event);
      };
      pointer(canvas, 'pointerdown', 50);
      pointer(window, 'pointermove', 150);
      controls.update(0.05);
      pointer(window, 'pointerup', 150);
      assert.ok(Math.abs(controls.state.yaw + 0.24) < 1e-6, `wall avoidance overrode ${input} look`);
    }
    const yaw = controls.state.yaw;
    for (let frame = 0; frame < 20; frame += 1) controls.update(0.05);
    assert.ok(Math.abs(controls.state.yaw - yaw) < 1e-6, `${input} view changed after release`);
    assert.ok(camera.position.z < lamp.minZ - 0.33, 'manual look passed the camera through the wall');
    assert.ok(isWalkable(controls.position.x, controls.position.z, [lamp], 1000), 'manual look moved the player through the wall');
    if (input === 'keyboard') {
      key('keydown', 'KeyS');
      for (let frame = 0; frame < 5; frame += 1) controls.update(0.05);
      assert.ok(Math.abs(controls.state.yaw - yaw) < 1e-6, 'camera avoidance turned the player while walking');
      key('keyup', 'KeyS');
      for (let frame = 0; frame < 20; frame += 1) controls.update(0.05);
      assert.ok(Math.abs(controls.state.yaw - yaw) > 0.1, 'the view did not recover after movement stopped');
    }
  }
});

test('a camera moving around a lamp does not turn a held walking direction', () => {
  const { controls, camera, lamp, scene } = fixture();
  const initialDirection = camera.getWorldDirection(new THREE.Vector3());
  key('keydown', 'KeyS');
  for (let frame = 0; frame < 5; frame += 1) controls.update(0.05);
  assert.ok(Math.abs(controls.state.yaw) < 1e-7, 'the lamp rotated the view while a direction was held');
  assert.ok(Math.abs(controls.position.x) < 1e-7, 'held backward input veered as the camera moved');
  assert.ok(camera.getWorldDirection(new THREE.Vector3()).angleTo(initialDirection) < 0.2, 'the camera changed its vertical look');
  assert.ok(camera.position.z > lamp.maxZ, 'the lamp pulled the camera close to the player');
  assert.equal(scene.getObjectByName('city explorer').visible, true, 'the lamp hid the avatar');

  key('keydown', 'KeyJ');
  controls.update(0.05);
  key('keyup', 'KeyJ');
  assert.ok(controls.position.x > 0.01, 'manual camera rotation stopped steering a held input');

  const previousPitch = controls.state.pitch;
  key('keydown', 'KeyI');
  controls.update(0.05);
  key('keyup', 'KeyI');
  assert.ok(Math.abs(controls.state.pitch - previousPitch - 0.07) < 1e-6, 'manual tilt did not follow input');

  key('keyup', 'KeyS');
  const releasedYaw = controls.state.yaw;
  for (let frame = 0; frame < 10; frame += 1) controls.update(0.05);
  assert.ok(Math.abs(controls.state.yaw - releasedYaw) < 1e-6, 'the lamp turned the camera after movement stopped');
  assert.equal(scene.getObjectByName('city explorer').visible, true, 'the avatar stayed hidden after the camera recovered');
  const previous = controls.position.clone(), heading = controls.state.yaw;
  key('keydown', 'KeyS');
  controls.update(0.05);
  key('keyup', 'KeyS');
  assert.ok(Math.abs((controls.position.x - previous.x) - Math.sin(heading) * 5.2 * 0.05) < 1e-6,
    'a new input did not follow the current view');
});

test('an indoor ceiling keeps a walking camera below the roof while the player stops at an obstacle', () => {
  const { controls, camera, lamp } = fixture(true);
  lamp.kind = 'building';
  key('keydown', 'KeyS');
  for (let frame = 0; frame < 14; frame += 1) {
    controls.update(0.05);
    assert.ok(camera.position.y <= 2.901, 'the camera crossed the ceiling');
    assert.ok(Math.abs(controls.state.yaw) < 1e-7, 'the ceiling or lamp changed the walking direction');
    assert.ok(isWalkable(controls.position.x, controls.position.z, [lamp], 1000), 'the player passed through the lamp');
  }
  key('keyup', 'KeyS');
  const yaw = controls.state.yaw;
  for (let frame = 0; frame < 20; frame += 1) controls.update(0.05);
  assert.ok(Math.abs(controls.state.yaw - yaw) > 0.1, 'the camera did not recover after the player stopped');
});

test('opening the map near an obstacle does not turn the paused camera', () => {
  const { controls, lamp } = fixture();
  lamp.kind = 'building';
  key('keydown', 'KeyS');
  for (let frame = 0; frame < 5; frame += 1) controls.update(0.05);
  controls.state.started = false;
  controls.clearInput();
  for (let frame = 0; frame < 20; frame += 1) controls.update(0.05);
  assert.ok(Math.abs(controls.state.yaw) < 1e-7, 'the paused camera changed the movement direction');
  controls.state.started = true;
  key('keydown', 'KeyS');
  controls.update(0.05);
  key('keyup', 'KeyS');
  assert.ok(Math.abs(controls.state.yaw) < 1e-7, 'movement after the map resumed in another direction');
});

test('a held touch joystick also keeps its direction during camera avoidance', () => {
  const { controls, joystick } = fixture();
  const down = new Event('pointerdown', { cancelable: true });
  Object.assign(down, { pointerId: 1, clientX: 50, clientY: 85 });
  joystick.dispatchEvent(down);
  for (let frame = 0; frame < 5; frame += 1) controls.update(0.05);
  assert.ok(Math.abs(controls.position.x) < 1e-7 && Math.abs(controls.state.yaw) < 1e-7,
    'camera avoidance changed the joystick direction');
  const up = new Event('pointerup');
  Object.assign(up, { pointerId: 1 });
  joystick.dispatchEvent(up);
  assert.equal(controls.state.stickY, 0, 'releasing the joystick did not stop the input');
});

test('leaving a lift while moving does not turn the held walking direction', () => {
  const { controls, lift } = fixture(false, true);
  assert.equal(controls.toggleDrive(), true);
  assert.equal(controls.state.mode, 'lift');
  assert.equal(controls.toggleDrive(), true);
  lift.update(2, controls.position, []);
  assert.equal(lift.phase, 'open');
  key('keydown', 'KeyS');
  for (let frame = 0; frame < 5 && controls.state.mode === 'lift'; frame += 1) controls.update(0.05);
  key('keyup', 'KeyS');
  assert.equal(controls.state.mode, 'walk');
  assert.ok(Math.abs(controls.state.yaw) < 1e-7, 'the camera turned while stepping out of the lift');
});
